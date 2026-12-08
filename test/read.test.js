// R3 — An item. R4 — Listing. R5 — One item.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import { SEED_ITEMS } from '../src/data.js';
import {
  addItem, assertError, assertItem, assertValidation, getItem, listIds, validBody,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

test('R3 a seed item has exactly the seven fields of an item, with the values of the seed', async () => {
  for (const seed of SEED_ITEMS) {
    const res = await api.get(`/api/items/${seed.id}`);
    assert.equal(res.status, 200);
    assertItem(res.body);
    assert.deepEqual(res.body, seed);
  }
});

test('R3 an added item has exactly the seven fields: waiting, no photo, createdAt the time it was added', async () => {
  const t0 = Date.now();
  const res = await api.post('/api/items', validBody({ category: 'bag' }));
  const t1 = Date.now();
  assert.equal(res.status, 201);
  assertItem(res.body);
  assert.equal(res.body.status, 'waiting');
  assert.equal(res.body.photo, null);
  assert.equal(res.body.category, 'bag');
  const created = Date.parse(res.body.createdAt);
  assert.ok(created >= t0 - 5000 && created <= t1 + 5000, `createdAt ${res.body.createdAt} is the time of the request`);
  assert.deepEqual(await getItem(api, res.body.id), res.body);
});

test('R4 the list is {"items": [...]} with every item, the seed items last in the order i3, i2, i1', async () => {
  const res = await api.get('/api/items');
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['items']);
  assert.ok(Array.isArray(res.body.items));
  for (const item of res.body.items) assertItem(item);
  const ids = res.body.items.map((i) => i.id);
  assert.deepEqual(ids.slice(-3), ['i3', 'i2', 'i1']);
  assert.equal(new Set(ids).size, ids.length);
});

test('R4 the item added last comes first', async () => {
  const a = await addItem(api, { title: 'First of the two' });
  const b = await addItem(api, { title: 'Second of the two' });
  const c = await addItem(api, { title: 'Third of the three' });
  const ids = await listIds(api);
  assert.deepEqual(ids.slice(0, 3), [c.id, b.id, a.id]);
  assert.deepEqual(ids.slice(-3), ['i3', 'i2', 'i1']);
});

test('R4 ?status=waiting keeps the waiting items, ?status=returned the returned ones, in the same order', async () => {
  const w = await addItem(api, { title: 'Stays waiting' });
  const r = await addItem(api, { title: 'Goes returned' });
  assert.equal((await api.patch(`/api/items/${r.id}`, { status: 'returned' })).status, 200);

  const all = (await api.get('/api/items')).body.items;
  const waiting = await api.get('/api/items?status=waiting');
  const returned = await api.get('/api/items?status=returned');
  assert.equal(waiting.status, 200);
  assert.equal(returned.status, 200);
  assert.deepEqual(waiting.body.items, all.filter((i) => i.status === 'waiting'));
  assert.deepEqual(returned.body.items, all.filter((i) => i.status === 'returned'));
  const waitingIds = waiting.body.items.map((i) => i.id);
  const returnedIds = returned.body.items.map((i) => i.id);
  assert.ok(waitingIds.includes(w.id) && waitingIds.includes('i1') && waitingIds.includes('i3'));
  assert.ok(!waitingIds.includes(r.id) && !waitingIds.includes('i2'));
  assert.ok(returnedIds.includes(r.id) && returnedIds.includes('i2'));
  assert.ok(!returnedIds.includes(w.id) && !returnedIds.includes('i1'));
  assert.equal(waitingIds[0], w.id, 'newest waiting item first');
  assert.equal(returnedIds[0], r.id, 'newest returned item first');
});

test('R4 any other value of status, the empty one included, is 400 VALIDATION with fields.status; valid values are 200', async () => {
  for (const value of ['', 'lost', 'WAITING', 'Returned', 'all', 'waiting%20', '1']) {
    const res = await api.get(`/api/items?status=${value}`);
    assertValidation(res, ['status']);
  }
  assert.equal((await api.get('/api/items?status=waiting')).status, 200);
  assert.equal((await api.get('/api/items?status=returned')).status, 200);
});

test('R4 other query parameters are ignored', async () => {
  const plain = await api.get('/api/items');
  assert.equal(plain.status, 200);
  const withOther = await api.get('/api/items?foo=bar&limit=1&page=2');
  assert.equal(withOther.status, 200);
  assert.deepEqual(withOther.body, plain.body);
  const filtered = await api.get('/api/items?status=waiting');
  const filteredPlus = await api.get('/api/items?foo=bar&status=waiting&limit=1');
  assert.equal(filteredPlus.status, 200);
  assert.deepEqual(filteredPlus.body, filtered.body);
});

test('R5 one item: 200 with the item; an id that does not exist is 404 NOT_FOUND', async () => {
  const ok = await api.get('/api/items/i2');
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body, SEED_ITEMS[1]);
  assertError(await api.get('/api/items/does-not-exist'), 404, 'NOT_FOUND');
  assertError(await api.get('/api/items/i999'), 404, 'NOT_FOUND');
});

test('R5 an item added by the desk is found by its id', async () => {
  const item = await addItem(api, { title: 'Found by id' });
  const res = await api.get(`/api/items/${item.id}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, item);
  assert.equal(res.body.title, 'Found by id');
});
