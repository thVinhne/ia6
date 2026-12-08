// R6 — The desk key.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, fixture, TEST_KEY } from './helpers.js';
import {
  addItem, assertError, getItem, jpgOfSize, listIds, MAX_PHOTO, pngOfSize, photoUrl, storedName, uploadPhoto, validBody,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// No key, an empty key, and keys that are not exactly DESK_KEY.
const BAD_KEYS = [null, '', 'wrong', `${TEST_KEY}x`, TEST_KEY.slice(0, -1), TEST_KEY.toUpperCase()];

test('R6 POST /api/items without the exact key is 401 UNAUTHORIZED and adds nothing; with the key it is 201', async () => {
  const idsBefore = await listIds(api);
  for (const key of BAD_KEYS) {
    assertError(await api.post('/api/items', validBody(), { key }), 401, 'UNAUTHORIZED');
  }
  assert.deepEqual(await listIds(api), idsBefore, 'nothing added');
  assert.equal((await api.post('/api/items', validBody())).status, 201);
});

test('R6 PATCH without the exact key is 401 UNAUTHORIZED and changes nothing; with the key it is 200', async () => {
  const item = await addItem(api);
  for (const key of BAD_KEYS) {
    assertError(await api.patch(`/api/items/${item.id}`, { title: 'Changed by a stranger', status: 'returned' }, { key }), 401, 'UNAUTHORIZED');
  }
  assert.deepEqual(await getItem(api, item.id), item);
  assert.equal((await api.patch(`/api/items/${item.id}`, { title: 'Changed by the desk' })).status, 200);
});

test('R6 DELETE without the exact key is 401 UNAUTHORIZED and removes nothing; with the key it is 204', async () => {
  const item = await addItem(api);
  for (const key of BAD_KEYS) {
    assertError(await api.del(`/api/items/${item.id}`, { key }), 401, 'UNAUTHORIZED');
  }
  assert.deepEqual(await getItem(api, item.id), item);
  assert.equal((await api.del(`/api/items/${item.id}`)).status, 204);
});

test('R6 the photo upload without the exact key is 401 UNAUTHORIZED, stores no file and leaves photo as it was; with the key it is 200', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  for (const key of BAD_KEYS) {
    assertError(await uploadPhoto(api, item.id, fixture('key-tag.png'), { key }), 401, 'UNAUTHORIZED');
  }
  assert.deepEqual(api.stored(), storedBefore, 'no file stored');
  assert.equal((await getItem(api, item.id)).photo, null);
  const ok = await uploadPhoto(api, item.id, fixture('key-tag.png'));
  assert.equal(ok.status, 200);
  assert.equal(api.stored().length, storedBefore.length + 1);
});

test('R6 a photo refused for the key does not replace or remove the photo the item has', async () => {
  const item = await addItem(api);
  const first = await uploadPhoto(api, item.id, fixture('key-tag.png'));
  assert.equal(first.status, 200);
  const storedBefore = api.stored();
  assertError(await uploadPhoto(api, item.id, fixture('bottle.jpg'), { key: 'wrong', filename: 'b.jpg', type: 'image/jpeg' }), 401, 'UNAUTHORIZED');
  assert.deepEqual(api.stored(), storedBefore);
  assert.equal((await getItem(api, item.id)).photo, first.body.photo);
  assert.equal((await api.get(first.body.photo)).status, 200);
});

test('R6 the key is checked first: an unknown id without the key is 401, with the key it is 404', async () => {
  for (const key of [null, 'wrong']) {
    assertError(await api.patch('/api/items/does-not-exist', { title: 'Valid title' }, { key }), 401, 'UNAUTHORIZED');
    assertError(await api.del('/api/items/does-not-exist', { key }), 401, 'UNAUTHORIZED');
    assertError(await uploadPhoto(api, 'does-not-exist', fixture('key-tag.png'), { key }), 401, 'UNAUTHORIZED');
  }
  assertError(await api.patch('/api/items/does-not-exist', { title: 'Valid title' }), 404, 'NOT_FOUND');
  assertError(await api.del('/api/items/does-not-exist'), 404, 'NOT_FOUND');
  assertError(await uploadPhoto(api, 'does-not-exist', fixture('key-tag.png')), 404, 'NOT_FOUND');
});

test('R6 the key is checked first: an invalid body without the key is 401, with the key it is 400', async () => {
  const item = await addItem(api);
  const idsBefore = await listIds(api);
  for (const key of [null, 'wrong']) {
    assertError(await api.post('/api/items', { title: 'a', place: '', category: 'x' }, { key }), 401, 'UNAUTHORIZED');
    assertError(await api.patch(`/api/items/${item.id}`, { title: 'a', status: 'done' }, { key }), 401, 'UNAUTHORIZED');
  }
  assert.deepEqual(await listIds(api), idsBefore);
  assert.equal((await api.post('/api/items', { title: 'a', place: '', category: 'x' })).status, 400);
  assert.equal((await api.patch(`/api/items/${item.id}`, { title: 'a', status: 'done' })).status, 400);
});

test('R6 the key is checked first: an invalid or too large file without the key is 401, stores nothing', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  const bodies = [
    { bytes: fixture('not-a-photo.html'), filename: 'photo.png', type: 'image/png' },
    { bytes: pngOfSize(MAX_PHOTO + 1), filename: 'big.png', type: 'image/png' },
    { bytes: jpgOfSize(MAX_PHOTO + 1000), filename: 'big.jpg', type: 'image/jpeg' },
  ];
  for (const file of bodies) {
    for (const key of [null, 'wrong']) {
      assertError(await api.upload(photoUrl(item.id), file, { key }), 401, 'UNAUTHORIZED');
    }
  }
  assert.deepEqual(api.stored(), storedBefore, 'no file stored');
  assert.equal(api.stored().length, storedBefore.length);
  assert.equal((await api.upload(photoUrl(item.id), bodies[0])).status, 400);
  assert.equal((await api.upload(photoUrl(item.id), bodies[1])).status, 413);
  assert.equal((await getItem(api, item.id)).photo, null);
});

test('R6 the GET requests need no key: list, one item, health and a stored photo', async () => {
  const item = await addItem(api);
  const up = await uploadPhoto(api, item.id, fixture('key-tag.png'));
  assert.equal(up.status, 200);
  for (const key of [null, 'wrong']) {
    const list = await api.get('/api/items', { key });
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.body.items));
    const one = await api.get('/api/items/i1', { key });
    assert.equal(one.status, 200);
    assert.equal(one.body.id, 'i1');
    assert.equal((await api.get('/api/items?status=waiting', { key })).status, 200);
    assert.equal((await api.get('/api/health', { key })).status, 200);
    const photo = await api.get(up.body.photo, { key });
    assert.equal(photo.status, 200);
    assert.deepEqual(photo.bytes, fixture('key-tag.png'));
  }
  assert.ok(api.stored().includes(storedName(up.body.photo)));
});
