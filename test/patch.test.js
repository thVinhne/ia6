// R9 — Changing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import {
  addItem, assertError, assertItem, assertValidation, getItem,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

const fresh = (over = {}) => addItem(api, { title: 'Original title', place: 'Original place', category: 'phone', ...over });

test('R9 one field: 200 with the whole item after the change; fields not sent keep their value', async () => {
  const item = await fresh();
  const res = await api.patch(`/api/items/${item.id}`, { title: 'Changed title' });
  assert.equal(res.status, 200);
  assertItem(res.body);
  assert.deepEqual(res.body, { ...item, title: 'Changed title' });
  assert.deepEqual(await getItem(api, item.id), res.body);
});

test('R9 each of the four fields can be changed on its own, and GET shows it', async () => {
  const item = await fresh();
  const place = await api.patch(`/api/items/${item.id}`, { place: 'New place' });
  assert.equal(place.status, 200);
  assert.deepEqual(place.body, { ...item, place: 'New place' });
  const category = await api.patch(`/api/items/${item.id}`, { category: 'wallet' });
  assert.equal(category.status, 200);
  assert.deepEqual(category.body, { ...item, place: 'New place', category: 'wallet' });
  const status = await api.patch(`/api/items/${item.id}`, { status: 'returned' });
  assert.equal(status.status, 200);
  assert.equal(status.body.status, 'returned');
  const back = await api.patch(`/api/items/${item.id}`, { status: 'waiting' });
  assert.equal(back.status, 200);
  assert.equal(back.body.status, 'waiting');
  assert.deepEqual(await getItem(api, item.id), back.body);
});

test('R9 several fields at once; title and place are trimmed like in R7', async () => {
  const item = await fresh();
  const res = await api.patch(`/api/items/${item.id}`, {
    title: '  Both changed  ', place: '  Both place ', category: 'bottle', status: 'returned',
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.title, 'Both changed');
  assert.equal(res.body.place, 'Both place');
  assert.equal(res.body.category, 'bottle');
  assert.equal(res.body.status, 'returned');
  assert.equal(res.body.id, item.id);
  assert.equal(res.body.createdAt, item.createdAt);
  assert.deepEqual(await getItem(api, item.id), res.body);
});

test('R9 the rules of R7 apply: title 3 to 80, place 1 to 60, category one of six; boundaries', async () => {
  const item = await fresh();
  for (const body of [
    { title: 'ab' }, { title: '  ab  ' }, { title: 'x'.repeat(81) }, { title: '' },
    { place: '' }, { place: '   ' }, { place: 'p'.repeat(61) },
    { category: 'Phone' }, { category: 'laptop' }, { category: '' },
  ]) {
    const res = await api.patch(`/api/items/${item.id}`, body);
    assertValidation(res, Object.keys(body));
  }
  assert.deepEqual(await getItem(api, item.id), item, 'nothing changed');
  const good = await api.patch(`/api/items/${item.id}`, { title: 'x'.repeat(80), place: 'p'.repeat(60) });
  assert.equal(good.status, 200);
  const small = await api.patch(`/api/items/${item.id}`, { title: 'abc', place: 'p' });
  assert.equal(small.status, 200);
  assert.equal(small.body.title, 'abc');
  assert.equal(small.body.place, 'p');
});

test('R9 fields that are not strings are 400 with that field, nothing changes', async () => {
  const item = await fresh();
  for (const body of [{ title: 123 }, { title: ['Valid title'] }, { place: ['x'] }, { place: 5 }, { category: 3 }, { status: 1 }, { status: true }]) {
    assertValidation(await api.patch(`/api/items/${item.id}`, body), Object.keys(body));
  }
  assert.deepEqual(await getItem(api, item.id), item);
  assert.equal((await api.patch(`/api/items/${item.id}`, { title: 'Valid now' })).status, 200);
});

test('R9 status must be "waiting" or "returned": anything else is 400 with fields.status', async () => {
  const item = await fresh();
  for (const status of ['done', 'Waiting', 'RETURNED', '', 'lost']) {
    assertValidation(await api.patch(`/api/items/${item.id}`, { status }), ['status']);
  }
  assert.equal((await getItem(api, item.id)).status, 'waiting');
  assert.equal((await api.patch(`/api/items/${item.id}`, { status: 'returned' })).status, 200);
});

test('R9 if any field sent breaks its rule nothing changes, not even the valid fields of the same request', async () => {
  const item = await fresh();
  const bad = await api.patch(`/api/items/${item.id}`, { title: 'Valid new title', place: 'Valid new place', category: 'nothing' });
  assertValidation(bad, ['category']);
  assert.deepEqual(await getItem(api, item.id), item);
  const bad2 = await api.patch(`/api/items/${item.id}`, { status: 'returned', title: 'x' });
  assertValidation(bad2, ['title']);
  assert.deepEqual(await getItem(api, item.id), item);
  const good = await api.patch(`/api/items/${item.id}`, { title: 'Valid new title', place: 'Valid new place' });
  assert.equal(good.status, 200);
  assert.equal(good.body.title, 'Valid new title');
  assert.equal(good.body.place, 'Valid new place');
});

test('R9 every invalid field is in fields, not only the first; a valid field has no entry', async () => {
  const item = await fresh();
  const res = await api.patch(`/api/items/${item.id}`, { title: 'a', place: '', category: 'x', status: 'y' });
  assertValidation(res, ['title', 'place', 'category', 'status']);
  const some = await api.patch(`/api/items/${item.id}`, { title: 'Fine title', place: '', status: 'y' });
  assertValidation(some, ['place', 'status']);
  assert.deepEqual(await getItem(api, item.id), item);
  assert.equal((await api.patch(`/api/items/${item.id}`, { title: 'Fine title' })).status, 200);
});

test('R9 the item must exist before the fields are looked at: an unknown id is 404 NOT_FOUND, even with an invalid body', async () => {
  assertError(await api.patch('/api/items/does-not-exist', { title: 'Valid title' }), 404, 'NOT_FOUND');
  assertError(await api.patch('/api/items/does-not-exist', { title: 'a', category: 'x' }), 404, 'NOT_FOUND');
  const item = await fresh();
  assert.equal((await api.patch(`/api/items/${item.id}`, { title: 'Valid title' })).status, 200);
});

test('R9 the key is checked first: no key is 401 even for an unknown id or an invalid body, and nothing changes', async () => {
  const item = await fresh();
  for (const key of [null, 'wrong']) {
    assertError(await api.patch(`/api/items/${item.id}`, { title: 'Valid title' }, { key }), 401, 'UNAUTHORIZED');
    assertError(await api.patch(`/api/items/${item.id}`, { title: 'a' }, { key }), 401, 'UNAUTHORIZED');
    assertError(await api.patch('/api/items/does-not-exist', { title: 'Valid title' }, { key }), 401, 'UNAUTHORIZED');
  }
  assert.deepEqual(await getItem(api, item.id), item);
  assert.equal((await api.patch(`/api/items/${item.id}`, { title: 'Valid title' })).status, 200);
});

test('R9 id, photo, createdAt and any other field in the body are ignored', async () => {
  const item = await fresh();
  const res = await api.patch(`/api/items/${item.id}`, {
    id: 'i1', photo: '/uploads/evil.png', createdAt: 'yesterday', owner: 'someone', title: 'Changed with extras',
  });
  assert.equal(res.status, 200);
  assertItem(res.body);
  assert.deepEqual(res.body, { ...item, title: 'Changed with extras' });
  assert.deepEqual(await getItem(api, item.id), res.body);
  assert.equal((await getItem(api, 'i1')).title, 'Black phone, cracked screen', 'the seed item i1 is untouched');
});

test('R9 a body with none of the four fields changes nothing and answers 200 with the item', async () => {
  const item = await fresh();
  const empty = await api.patch(`/api/items/${item.id}`, {});
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body, item);
  const others = await api.patch(`/api/items/${item.id}`, { id: 'zzz', photo: null, createdAt: 'x', note: 'hello' });
  assert.equal(others.status, 200);
  assert.deepEqual(others.body, item);
  assert.deepEqual(await getItem(api, item.id), item);
  assertError(await api.patch('/api/items/does-not-exist', {}), 404, 'NOT_FOUND');
});

test('R9 a change is seen in the list too, and other items are not touched', async () => {
  const a = await fresh({ title: 'Item A title' });
  const b = await fresh({ title: 'Item B title' });
  const res = await api.patch(`/api/items/${a.id}`, { status: 'returned', title: 'Item A changed' });
  assert.equal(res.status, 200);
  const list = (await api.get('/api/items')).body.items;
  assert.deepEqual(list.find((i) => i.id === a.id), res.body);
  assert.deepEqual(list.find((i) => i.id === b.id), b);
});
