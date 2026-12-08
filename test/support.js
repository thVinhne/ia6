// Shared helpers for the test files (not a test file itself: it does not end in .test.js).
import assert from 'node:assert/strict';

export const CATEGORIES = ['phone', 'wallet', 'card', 'bottle', 'bag', 'other'];
export const MAX_PHOTO = 262144; // 256 KB, R11

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const JPG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

/** A buffer of exactly `size` bytes that starts like a PNG. */
export function pngOfSize(size) {
  const b = Buffer.alloc(size, 0x41);
  PNG_SIGNATURE.copy(b);
  return b;
}

/** A buffer of exactly `size` bytes that starts like a JPEG. */
export function jpgOfSize(size) {
  const b = Buffer.alloc(size, 0x42);
  JPG_SIGNATURE.copy(b);
  b[3] = 0xe0;
  return b;
}

export const validBody = (over = {}) => ({ title: 'Grey umbrella', place: 'Hall E', category: 'other', ...over });

/** "image/png; charset=x" -> "image/png" */
export const mediaType = (res) => res.type.split(';')[0].trim().toLowerCase();

const short = (res) => `${res.status} ${res.text.slice(0, 160)}`;

/** R2: the status, the one shape, and `fields` only with VALIDATION. */
export function assertError(res, status, code) {
  assert.equal(res.status, status, `expected ${status} ${code}, got ${short(res)}`);
  assert.match(res.type, /^application\/json/i, `error answers are JSON, got Content-Type "${res.type}"`);
  assert.ok(res.body !== null && typeof res.body === 'object' && !Array.isArray(res.body), `body is a JSON object: ${short(res)}`);
  assert.deepEqual(Object.keys(res.body), ['error'], 'nothing next to "error"');
  const e = res.body.error;
  assert.ok(e !== null && typeof e === 'object', '"error" is an object');
  assert.equal(e.code, code);
  assert.equal(typeof e.message, 'string');
  assert.ok(e.message.length > 0, 'message is non-empty');
  if (code === 'VALIDATION') {
    assert.ok(e.fields !== null && typeof e.fields === 'object' && !Array.isArray(e.fields), 'VALIDATION has an object "fields"');
    for (const [name, msg] of Object.entries(e.fields)) {
      assert.equal(typeof msg, 'string', `fields.${name} is a string`);
      assert.ok(msg.length > 0, `fields.${name} is non-empty`);
    }
  } else {
    assert.equal('fields' in e, false, `"fields" only appears with VALIDATION (code ${code})`);
  }
}

/** 400 VALIDATION with exactly these invalid fields (R2, R7). */
export function assertValidation(res, fieldNames) {
  assertError(res, 400, 'VALIDATION');
  assert.deepEqual(Object.keys(res.body.error.fields).sort(), [...fieldNames].sort(), 'fields has exactly the invalid fields');
}

/** R3: exactly seven fields with the right types. */
export function assertItem(item) {
  assert.ok(item !== null && typeof item === 'object' && !Array.isArray(item), 'an item is a JSON object');
  assert.deepEqual(Object.keys(item).sort(), ['category', 'createdAt', 'id', 'photo', 'place', 'status', 'title']);
  assert.equal(typeof item.id, 'string');
  assert.ok(item.id.length > 0);
  assert.equal(typeof item.title, 'string');
  assert.equal(typeof item.place, 'string');
  assert.ok(CATEGORIES.includes(item.category), `category ${item.category}`);
  assert.ok(['waiting', 'returned'].includes(item.status), `status ${item.status}`);
  assert.ok(item.photo === null || /^\/uploads\/.+/.test(item.photo), `photo ${item.photo}`);
  assert.equal(typeof item.createdAt, 'string');
  assert.match(item.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, 'createdAt is an ISO 8601 UTC string');
  assert.ok(!Number.isNaN(Date.parse(item.createdAt)));
}

/** Adds an item through the API and returns it (asserts 201). */
export async function addItem(api, over = {}) {
  const res = await api.post('/api/items', validBody(over));
  assert.equal(res.status, 201, `adding an item: ${short(res)}`);
  return res.body;
}

/** Ids of the list, in order (asserts 200). */
export async function listIds(api, query = '') {
  const res = await api.get(`/api/items${query}`);
  assert.equal(res.status, 200, `listing: ${short(res)}`);
  assert.ok(Array.isArray(res.body?.items), 'list has "items"');
  return res.body.items.map((i) => i.id);
}

export async function getItem(api, id) {
  const res = await api.get(`/api/items/${id}`);
  assert.equal(res.status, 200, `getting ${id}: ${short(res)}`);
  return res.body;
}

export const photoUrl = (id) => `/api/items/${id}/photo`;
export const storedName = (photoPath) => photoPath.slice('/uploads/'.length);

/** Uploads one file in the field "photo". */
export function uploadPhoto(api, id, bytes, { filename = 'photo.png', type = 'image/png', ...opts } = {}) {
  return api.upload(photoUrl(id), { bytes, filename, type }, opts);
}
