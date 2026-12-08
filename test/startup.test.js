// R1 — Starting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startApi, fixture } from './helpers.js';
import { SEED_ITEMS } from '../src/data.js';
import { assertItem, uploadPhoto } from './support.js';

async function assertDoesNotStart(env) {
  let started = null;
  let failure = null;
  try {
    started = await startApi({ env });
  } catch (e) {
    failure = e;
  } finally {
    if (started) await started.stop();
  }
  assert.ok(failure, 'the server must stop instead of answering requests');
  assert.equal(typeof failure.exitCode, 'number', `the server must exit by itself, got: ${failure.message}`);
  assert.notEqual(failure.exitCode, 0, 'exit code other than 0');
  assert.ok(String(failure.stderr).trim().length > 0, 'a message on stderr');
}

test('R1 DESK_KEY missing: the server does not start, prints on stderr and exits with a code other than 0', async () => {
  await assertDoesNotStart({ DESK_KEY: undefined });
});

test('R1 DESK_KEY empty: the server does not start, prints on stderr and exits with a code other than 0', async () => {
  await assertDoesNotStart({ DESK_KEY: '' });
});

test('R1 with a DESK_KEY the server starts and every start begins with the three seed items i1, i2, i3, none with a photo', async () => {
  const api = await startApi();
  try {
    const list = await api.get('/api/items');
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.items.map((i) => i.id), ['i3', 'i2', 'i1']);
    for (const seed of SEED_ITEMS) {
      const res = await api.get(`/api/items/${seed.id}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, seed);
      assert.equal(res.body.photo, null);
    }
    assert.deepEqual(api.stored(), []);
  } finally {
    await api.stop();
  }
});

test('R1 items live in memory: a new server starts again from the three seed items, without what the previous one had', async () => {
  const first = await startApi();
  let addedId;
  try {
    const res = await first.post('/api/items', { title: 'Only in first', place: 'Hall E', category: 'bag' });
    assert.equal(res.status, 201);
    addedId = res.body.id;
    assert.equal((await first.get(`/api/items/${addedId}`)).status, 200);
    assert.equal((await first.del('/api/items/i1')).status, 204);
  } finally {
    await first.stop();
  }
  const second = await startApi();
  try {
    const list = await second.get('/api/items');
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.items.map((i) => i.id), ['i3', 'i2', 'i1']);
    assert.equal((await second.get(`/api/items/${addedId}`)).status, 404);
  } finally {
    await second.stop();
  }
});

test('R1 UPLOAD_DIR that does not exist yet is created: a photo is stored in it', async () => {
  const parent = mkdtempSync(path.join(tmpdir(), 'ia6-parent-'));
  const missing = path.join(parent, 'photos-not-yet');
  const api = await startApi({ env: { UPLOAD_DIR: missing } });
  try {
    const res = await uploadPhoto(api, 'i1', fixture('key-tag.png'));
    assert.equal(res.status, 200);
    assert.ok(existsSync(missing), 'UPLOAD_DIR was created');
    assert.equal(readdirSync(missing).length, 1);
    assertItem(res.body);
    const served = await api.get(res.body.photo);
    assert.equal(served.status, 200);
    assert.deepEqual(served.bytes, fixture('key-tag.png'));
  } finally {
    await api.stop();
    rmSync(parent, { recursive: true, force: true });
  }
});
