// R2 — One error shape. R13 — Malformed JSON, unknown paths, errors.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, fixture } from './helpers.js';
import {
  addItem, assertError, assertValidation, getItem, listIds, pngOfSize, MAX_PHOTO, uploadPhoto, validBody,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

test('R2 VALIDATION is 400 with fields only for the invalid field; the valid body is 201', async () => {
  const bad = await api.post('/api/items', validBody({ title: 'ab' }));
  assertValidation(bad, ['title']);
  const good = await api.post('/api/items', validBody());
  assert.equal(good.status, 201);
});

test('R2 VALIDATION has one non-empty string per invalid field and no entry for a valid field', async () => {
  const bad = await api.post('/api/items', { title: 'x', place: 'Hall E', category: 'laptop' });
  assertValidation(bad, ['title', 'category']);
  assert.equal('place' in bad.body.error.fields, false);
  const good = await api.post('/api/items', validBody());
  assert.equal(good.status, 201);
});

test('R2 UNAUTHORIZED is 401 in the error shape without fields; with the key it works', async () => {
  const refused = await api.post('/api/items', validBody(), { key: null });
  assertError(refused, 401, 'UNAUTHORIZED');
  const wrong = await api.post('/api/items', validBody(), { key: 'wrong' });
  assertError(wrong, 401, 'UNAUTHORIZED');
  const ok = await api.post('/api/items', validBody());
  assert.equal(ok.status, 201);
});

test('R2 NOT_FOUND is 404 in the error shape without fields; an existing id is 200', async () => {
  assertError(await api.get('/api/items/does-not-exist'), 404, 'NOT_FOUND');
  assertError(await api.patch('/api/items/does-not-exist', { title: 'Something' }), 404, 'NOT_FOUND');
  assertError(await api.del('/api/items/does-not-exist'), 404, 'NOT_FOUND');
  assert.equal((await api.get('/api/items/i1')).status, 200);
});

test('R2 INVALID_JSON is 400 in the error shape without fields; valid JSON is 201', async () => {
  assertError(await api.post('/api/items', '{"title": "broken'), 400, 'INVALID_JSON');
  assert.equal((await api.post('/api/items', validBody())).status, 201);
});

test('R2 TOO_LARGE is 413 in the error shape without fields; a file of the maximum size is 200', async () => {
  const item = await addItem(api);
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO + 1)), 413, 'TOO_LARGE');
  const ok = await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO));
  assert.equal(ok.status, 200);
});

test('R2 answers under /api are JSON: list, one item, add, change, photo and health (the 204 of a removal has no body)', async () => {
  const list = await api.get('/api/items');
  assert.equal(list.status, 200);
  assert.match(list.type, /^application\/json/i);
  const one = await api.get('/api/items/i1');
  assert.equal(one.status, 200);
  assert.match(one.type, /^application\/json/i);
  const added = await api.post('/api/items', validBody());
  assert.equal(added.status, 201);
  assert.match(added.type, /^application\/json/i);
  const changed = await api.patch(`/api/items/${added.body.id}`, { status: 'returned' });
  assert.equal(changed.status, 200);
  assert.match(changed.type, /^application\/json/i);
  const photo = await uploadPhoto(api, added.body.id, fixture('key-tag.png'));
  assert.equal(photo.status, 200);
  assert.match(photo.type, /^application\/json/i);
  const health = await api.get('/api/health');
  assert.equal(health.status, 200);
  assert.match(health.type, /^application\/json/i);
  const removed = await api.del(`/api/items/${added.body.id}`);
  assert.equal(removed.status, 204);
  assert.equal(removed.text, '');
});

test('R13 a body sent as application/json that is not valid JSON: 400 INVALID_JSON with the key and without it, nothing changes', async () => {
  const item = await addItem(api, { title: 'Before the broken body' });
  const idsBefore = await listIds(api);
  const broken = ['{"title": "x"', '{bad', 'not json at all', "{'title': 'x'}"];
  for (const body of broken) {
    for (const key of [undefined, null, 'wrong']) {
      const opts = key === undefined ? {} : { key };
      assertError(await api.post('/api/items', body, opts), 400, 'INVALID_JSON');
      assertError(await api.patch(`/api/items/${item.id}`, body, opts), 400, 'INVALID_JSON');
    }
  }
  assert.deepEqual(await listIds(api), idsBefore);
  assert.deepEqual(await getItem(api, item.id), item);
  const ok = await api.post('/api/items', validBody());
  assert.equal(ok.status, 201);
});

test('R13 a body that is not valid JSON is INVALID_JSON on every path: photo path and unknown path too', async () => {
  const item = await addItem(api);
  for (const key of [undefined, null]) {
    const opts = key === undefined ? {} : { key };
    assertError(await api.post(`/api/items/${item.id}/photo`, '{bad', opts), 400, 'INVALID_JSON');
    assertError(await api.post('/api/nope', '{bad', opts), 400, 'INVALID_JSON');
  }
  assert.equal((await api.post('/api/items', validBody())).status, 201);
});

test('R13 any other path under /api answers 404 NOT_FOUND in the error shape, never an HTML page', async () => {
  for (const url of ['/api/nope', '/api/nope/deeper', '/api/items/i1/unknown']) {
    const res = await api.get(url);
    assertError(res, 404, 'NOT_FOUND');
    assert.ok(!res.text.includes('<html') && !res.text.includes('<!DOCTYPE'), 'not an HTML page');
  }
  assertError(await api.post('/api/nope', {}), 404, 'NOT_FOUND');
  assertError(await api.del('/api/nope'), 404, 'NOT_FOUND');
  const health = await api.get('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { ok: true });
});
