// R7 — Adding. R8 — Ids.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import {
  addItem, assertItem, assertValidation, CATEGORIES, getItem, listIds, validBody,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

/** A refused body: 400 VALIDATION with exactly these fields, nothing added; then a valid body is 201. */
async function refused(body, fields) {
  const idsBefore = await listIds(api);
  assertValidation(await api.post('/api/items', body), fields);
  assert.deepEqual(await listIds(api), idsBefore, 'nothing added');
}

test('R7 a valid body: 201 with the new item as the whole body, then GET and the list show it', async () => {
  const res = await api.post('/api/items', { title: 'Silver key ring', place: 'Library', category: 'other' });
  assert.equal(res.status, 201);
  assertItem(res.body);
  assert.equal(res.body.title, 'Silver key ring');
  assert.equal(res.body.place, 'Library');
  assert.equal(res.body.category, 'other');
  assert.equal(res.body.status, 'waiting');
  assert.equal(res.body.photo, null);
  assert.deepEqual(await getItem(api, res.body.id), res.body);
  const list = (await api.get('/api/items')).body.items;
  assert.deepEqual(list[0], res.body);
});

test('R7 spaces at the start and the end of title and place are removed and stored without them', async () => {
  const res = await api.post('/api/items', { title: '   Grey umbrella  ', place: '  Hall E   ', category: 'other' });
  assert.equal(res.status, 201);
  assert.equal(res.body.title, 'Grey umbrella');
  assert.equal(res.body.place, 'Hall E');
  const again = await getItem(api, res.body.id);
  assert.equal(again.title, 'Grey umbrella');
  assert.equal(again.place, 'Hall E');
});

test('R7 title: two characters after trimming is 400 with fields.title, nothing added; three is 201', async () => {
  await refused(validBody({ title: 'ab' }), ['title']);
  await refused(validBody({ title: '  ab  ' }), ['title']);
  await refused(validBody({ title: '' }), ['title']);
  await refused(validBody({ title: '      ' }), ['title']);
  const ok = await api.post('/api/items', validBody({ title: '  abc ' }));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.title, 'abc');
});

test('R7 title: 80 characters is 201, 81 characters is 400 with fields.title, nothing added', async () => {
  await refused(validBody({ title: 'x'.repeat(81) }), ['title']);
  await refused(validBody({ title: `  ${'x'.repeat(81)}  ` }), ['title']);
  const ok = await api.post('/api/items', validBody({ title: 'x'.repeat(80) }));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.title, 'x'.repeat(80));
  const spaced = await api.post('/api/items', validBody({ title: `  ${'y'.repeat(80)}  ` }));
  assert.equal(spaced.status, 201);
  assert.equal(spaced.body.title, 'y'.repeat(80));
});

test('R7 place: empty or only spaces is 400 with fields.place, nothing added; one character is 201', async () => {
  await refused(validBody({ place: '' }), ['place']);
  await refused(validBody({ place: '     ' }), ['place']);
  const ok = await api.post('/api/items', validBody({ place: ' E ' }));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.place, 'E');
});

test('R7 place: 60 characters is 201, 61 characters is 400 with fields.place, nothing added', async () => {
  await refused(validBody({ place: 'p'.repeat(61) }), ['place']);
  const ok = await api.post('/api/items', validBody({ place: 'p'.repeat(60) }));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.place, 'p'.repeat(60));
});

test('R7 a field that is missing is 400 with that field in fields, nothing added', async () => {
  await refused({ place: 'Hall E', category: 'bag' }, ['title']);
  await refused({ title: 'Grey umbrella', category: 'bag' }, ['place']);
  await refused({ title: 'Grey umbrella', place: 'Hall E' }, ['category']);
  const ok = await api.post('/api/items', { title: 'Grey umbrella', place: 'Hall E', category: 'bag' });
  assert.equal(ok.status, 201);
});

test('R7 a field that is not a string is 400 with that field in fields, nothing added', async () => {
  await refused(validBody({ title: 12345 }), ['title']);
  await refused(validBody({ title: null }), ['title']);
  await refused(validBody({ title: ['Grey umbrella'] }), ['title']);
  await refused(validBody({ title: { text: 'Grey umbrella' } }), ['title']);
  await refused(validBody({ place: 42 }), ['place']);
  await refused(validBody({ place: true }), ['place']);
  await refused(validBody({ category: 7 }), ['category']);
  await refused(validBody({ category: ['bag'] }), ['category']);
  assert.equal((await api.post('/api/items', validBody())).status, 201);
});

test('R7 category: only the six values written exactly so; anything else is 400 with fields.category', async () => {
  for (const category of ['Phone', 'PHONE', 'laptop', '', ' bag', 'bag ', 'keys']) {
    await refused(validBody({ category }), ['category']);
  }
  for (const category of CATEGORIES) {
    const res = await api.post('/api/items', validBody({ category }));
    assert.equal(res.status, 201, `category ${category}`);
    assert.equal(res.body.category, category);
  }
});

test('R7 every field that breaks a rule is in fields, not only the first; a valid field has no entry', async () => {
  await refused({}, ['title', 'place', 'category']);
  await refused({ title: 'a', place: '', category: 'nothing' }, ['title', 'place', 'category']);
  await refused({ title: 'a', place: 'Hall E', category: 'bag' }, ['title']);
  await refused({ title: 'Grey umbrella', place: '', category: 'nothing' }, ['place', 'category']);
  await refused({ title: 5, place: 6, category: 7 }, ['title', 'place', 'category']);
  assert.equal((await api.post('/api/items', validBody())).status, 201);
});

test('R7 any other field in the body is ignored: not stored, not in the answer', async () => {
  const res = await api.post('/api/items', {
    ...validBody(),
    id: 'i1',
    status: 'returned',
    photo: '/uploads/evil.png',
    createdAt: '2000-01-01T00:00:00.000Z',
    owner: 'someone',
    extra: { a: 1 },
  });
  assert.equal(res.status, 201);
  assertItem(res.body);
  assert.notEqual(res.body.id, 'i1');
  assert.equal(res.body.status, 'waiting');
  assert.equal(res.body.photo, null);
  assert.notEqual(res.body.createdAt, '2000-01-01T00:00:00.000Z');
  assert.ok(Date.parse(res.body.createdAt) > Date.parse('2020-01-01T00:00:00.000Z'));
  assert.deepEqual(await getItem(api, res.body.id), res.body);
  const i1 = await getItem(api, 'i1');
  assert.equal(i1.title, 'Black phone, cracked screen', 'the seed item i1 is untouched');
});

test('R7 an invalid body together with other fields is still 400, and the other fields change nothing', async () => {
  await refused({ ...validBody({ title: 'ab' }), id: 'zzz', status: 'returned' }, ['title']);
  assert.equal((await api.post('/api/items', { ...validBody(), status: 'returned' })).body.status, 'waiting');
});

test('R8 every new item gets an id that no item has, and ids differ from each other', async () => {
  const ids = [];
  for (let n = 0; n < 6; n += 1) ids.push((await addItem(api, { title: `Numbered item ${n}` })).id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    assert.equal(typeof id, 'string');
    assert.ok(!['i1', 'i2', 'i3'].includes(id));
  }
});

test('R8 an id is never given twice, not even after its item is removed', async () => {
  const seen = new Set(['i1', 'i2', 'i3']);
  const a = await addItem(api, { title: 'Removed at once' });
  assert.equal((await api.del(`/api/items/${a.id}`)).status, 204);
  const b = await addItem(api, { title: 'After the removal' });
  assert.notEqual(b.id, a.id, 'the id of the removed (last) item is not given again');
  assert.equal((await api.del(`/api/items/${b.id}`)).status, 204);
  const c = await addItem(api, { title: 'After the second removal' });
  const d = await addItem(api, { title: 'Another one' });
  const e = await addItem(api, { title: 'And another' });
  assert.equal((await api.del(`/api/items/${c.id}`)).status, 204);
  const f = await addItem(api, { title: 'After removing a middle one' });
  for (const item of [a, b, c, d, e, f]) {
    assert.ok(!seen.has(item.id), `id ${item.id} was given twice`);
    seen.add(item.id);
  }
  assert.equal((await api.get(`/api/items/${a.id}`)).status, 404, 'a removed item stays removed');
  assert.deepEqual(await getItem(api, d.id), d);
});
