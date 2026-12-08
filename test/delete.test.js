// R10 — Removing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, fixture } from './helpers.js';
import {
  addItem, assertError, getItem, listIds, storedName, uploadPhoto,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

test('R10 DELETE answers 204 with no body; then GET is 404, the list no longer has the item, a second DELETE is 404 NOT_FOUND', async () => {
  const item = await addItem(api, { title: 'To be removed' });
  const keep = await addItem(api, { title: 'To be kept' });
  const res = await api.del(`/api/items/${item.id}`);
  assert.equal(res.status, 204);
  assert.equal(res.text, '');
  assert.equal(res.bytes.length, 0);
  assertError(await api.get(`/api/items/${item.id}`), 404, 'NOT_FOUND');
  const ids = await listIds(api);
  assert.ok(!ids.includes(item.id), 'the list no longer has the item');
  assert.ok(ids.includes(keep.id), 'the other items stay');
  assertError(await api.del(`/api/items/${item.id}`), 404, 'NOT_FOUND');
  assert.deepEqual(await getItem(api, keep.id), keep);
});

test('R10 an unknown id is 404 NOT_FOUND and removes nothing; a seed item can be removed', async () => {
  const idsBefore = await listIds(api);
  assertError(await api.del('/api/items/does-not-exist'), 404, 'NOT_FOUND');
  assert.deepEqual(await listIds(api), idsBefore);
  assert.equal((await api.del('/api/items/i2')).status, 204);
  assertError(await api.get('/api/items/i2'), 404, 'NOT_FOUND');
  assert.ok(!(await listIds(api)).includes('i2'));
});

test('R10 the key is needed: without it 401 UNAUTHORIZED and the item stays; with it 204', async () => {
  const item = await addItem(api, { title: 'Needs the key' });
  assertError(await api.del(`/api/items/${item.id}`, { key: null }), 401, 'UNAUTHORIZED');
  assertError(await api.del(`/api/items/${item.id}`, { key: 'wrong' }), 401, 'UNAUTHORIZED');
  assert.deepEqual(await getItem(api, item.id), item);
  assert.equal((await api.del(`/api/items/${item.id}`)).status, 204);
});

test('R10 removing an item with a photo: its /uploads path is 404 and its file is no longer in UPLOAD_DIR', async () => {
  const item = await addItem(api, { title: 'With a photo' });
  const up = await uploadPhoto(api, item.id, fixture('key-tag.png'));
  assert.equal(up.status, 200);
  const photo = up.body.photo;
  assert.equal((await api.get(photo)).status, 200);
  assert.ok(api.stored().includes(storedName(photo)), 'the file is stored');
  assert.equal((await api.del(`/api/items/${item.id}`)).status, 204);
  assert.equal((await api.get(photo)).status, 404);
  assert.ok(!api.stored().includes(storedName(photo)), 'the file is gone');
});

test('R10 removing an item removes only its own photo, the photo of another item stays', async () => {
  const a = await addItem(api, { title: 'Photo A' });
  const b = await addItem(api, { title: 'Photo B' });
  const upA = await uploadPhoto(api, a.id, fixture('key-tag.png'));
  const upB = await uploadPhoto(api, b.id, fixture('bottle.jpg'), { filename: 'b.jpg', type: 'image/jpeg' });
  assert.equal(upA.status, 200);
  assert.equal(upB.status, 200);
  assert.equal((await api.del(`/api/items/${a.id}`)).status, 204);
  assert.equal((await api.get(upA.body.photo)).status, 404);
  const still = await api.get(upB.body.photo);
  assert.equal(still.status, 200);
  assert.deepEqual(still.bytes, fixture('bottle.jpg'));
  assert.ok(api.stored().includes(storedName(upB.body.photo)));
  assert.ok(!api.stored().includes(storedName(upA.body.photo)));
});

test('R10 removing an item without a photo stores or removes no file', async () => {
  const withPhoto = await addItem(api, { title: 'Holds a file' });
  const up = await uploadPhoto(api, withPhoto.id, fixture('key-tag.png'));
  assert.equal(up.status, 200);
  const storedBefore = api.stored();
  const plain = await addItem(api, { title: 'No photo here' });
  assert.equal((await api.del(`/api/items/${plain.id}`)).status, 204);
  assert.deepEqual(api.stored(), storedBefore);
});
