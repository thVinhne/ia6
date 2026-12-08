// The Express app: the lost-and-found desk API (brief-ia6.md, rules R1-R13).
import express from 'express';
import multer from 'multer';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CATEGORIES, SEED_ITEMS } from './data.js';

const MAX_PHOTO = 262144;
const STATUSES = ['waiting', 'returned'];
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
const validation = (fields) => new ApiError(400, 'VALIDATION', 'Some fields are not valid.', fields);
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Not found.');

const sha = (s) => createHash('sha256').update(s).digest();

function checkText(value, min, max, label) {
  if (typeof value !== 'string') return { error: `${label} must be a string.` };
  const v = value.trim();
  if (v.length < min || v.length > max) return { error: `${min} to ${max} characters.` };
  return { value: v };
}

/** Validates the fields of `body` named in `names`; returns { values, fields }. */
function validate(body, names) {
  const values = {};
  const fields = {};
  const rules = {
    title: (v) => checkText(v, 3, 80, 'title'),
    place: (v) => checkText(v, 1, 60, 'place'),
    category: (v) => (CATEGORIES.includes(v) ? { value: v } : { error: `One of: ${CATEGORIES.join(', ')}.` }),
    status: (v) => (STATUSES.includes(v) ? { value: v } : { error: `One of: ${STATUSES.join(', ')}.` }),
  };
  for (const name of names) {
    const r = rules[name](Object.hasOwn(body, name) ? body[name] : undefined);
    if (r.error) fields[name] = r.error;
    else values[name] = r.value;
  }
  return { values, fields };
}

function sniff(bytes) {
  if (bytes.length >= PNG_SIGNATURE.length && bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) return 'png';
  if (bytes.length >= JPG_SIGNATURE.length && bytes.subarray(0, JPG_SIGNATURE.length).equals(JPG_SIGNATURE)) return 'jpg';
  return null;
}

export function createApp({ deskKey, uploadDir }) {
  const app = express();
  const dir = path.resolve(uploadDir);
  mkdirSync(dir, { recursive: true });

  const items = SEED_ITEMS.map((i) => ({ ...i })); // insertion order; listed newest first
  const keyHash = sha(String(deskKey));

  const find = (id) => items.find((i) => i.id === id);
  const bodyOf = (req) => (req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

  const requireKey = (req, res, next) => {
    const sent = req.get('X-Desk-Key');
    if (typeof sent !== 'string' || !timingSafeEqual(sha(sent), keyHash)) {
      return next(new ApiError(401, 'UNAUTHORIZED', 'A valid X-Desk-Key header is needed.'));
    }
    return next();
  };

  const requireItem = (req, res, next) => {
    const item = find(req.params.id);
    if (!item) return next(notFound());
    req.item = item;
    return next();
  };

  app.disable('x-powered-by');

  app.use('/uploads', express.static(dir, {
    index: false,
    dotfiles: 'ignore',
    fallthrough: false,
    setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff'),
  }));

  app.use('/api', express.json({ strict: false }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/items', (req, res) => {
    let list = [...items].reverse();
    if (Object.hasOwn(req.query, 'status')) {
      const s = req.query.status;
      if (typeof s !== 'string' || !STATUSES.includes(s)) {
        throw validation({ status: `One of: ${STATUSES.join(', ')}.` });
      }
      list = list.filter((i) => i.status === s);
    }
    res.json({ items: list });
  });

  app.get('/api/items/:id', requireItem, (req, res) => {
    res.json(req.item);
  });

  app.post('/api/items', requireKey, (req, res) => {
    const { values, fields } = validate(bodyOf(req), ['title', 'place', 'category']);
    if (Object.keys(fields).length) throw validation(fields);
    const item = {
      id: randomUUID(),
      title: values.title,
      place: values.place,
      category: values.category,
      status: 'waiting',
      photo: null,
      createdAt: new Date().toISOString(),
    };
    items.push(item);
    res.status(201).json(item);
  });

  app.patch('/api/items/:id', requireKey, requireItem, (req, res) => {
    const body = bodyOf(req);
    const sent = ['title', 'place', 'category', 'status'].filter((n) => Object.hasOwn(body, n));
    const { values, fields } = validate(body, sent);
    if (Object.keys(fields).length) throw validation(fields);
    Object.assign(req.item, values);
    res.json(req.item);
  });

  app.delete('/api/items/:id', requireKey, requireItem, async (req, res) => {
    const item = req.item;
    items.splice(items.indexOf(item), 1);
    if (item.photo) await unlink(path.join(dir, path.basename(item.photo))).catch(() => {});
    res.status(204).end();
  });

  const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO } }).any();

  app.post('/api/items/:id/photo', requireKey, requireItem, (req, res, next) => {
    receive(req, res, (err) => {
      if (err) return next(err);
      return next();
    });
  }, async (req, res) => {
    const files = req.files ?? [];
    if (files.length !== 1 || files[0].fieldname !== 'photo') {
      throw validation({ photo: 'Send exactly one file in the field "photo".' });
    }
    const bytes = files[0].buffer;
    const kind = sniff(bytes);
    if (!kind) throw validation({ photo: 'The file must be a PNG or a JPEG.' });
    const item = find(req.item.id);
    if (!item) throw notFound();
    const name = `${randomUUID()}.${kind}`;
    await writeFile(path.join(dir, name), bytes);
    const old = item.photo;
    item.photo = `/uploads/${name}`;
    if (old) await unlink(path.join(dir, path.basename(old))).catch(() => {});
    res.json(item);
  });

  app.use('/api', (req, res, next) => next(notFound()));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = 500;
    let code = 'INTERNAL';
    let message = 'Something went wrong.';
    let fields;
    if (err instanceof ApiError) {
      ({ status, code, message, fields } = err);
    } else if (err?.type === 'entity.parse.failed') {
      status = 400; code = 'INVALID_JSON'; message = 'The body is not valid JSON.';
    } else if (err?.type === 'entity.too.large' || err?.code === 'LIMIT_FILE_SIZE') {
      status = 413; code = 'TOO_LARGE'; message = 'The request is too large.';
    } else if (err instanceof multer.MulterError || err?.status === 404) {
      if (err.status === 404) { status = 404; code = 'NOT_FOUND'; message = 'Not found.'; }
      else { status = 400; code = 'VALIDATION'; message = 'Some fields are not valid.'; fields = { photo: 'Send exactly one file in the field "photo".' }; }
    } else {
      console.error(err);
    }
    if (res.headersSent) return res.destroy();
    const error = { code, message };
    if (fields) error.fields = fields;
    return res.status(status).json({ error });
  });

  return app;
}
