// R11 — A photo, accepted. R12 — A photo, refused.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, fixture } from './helpers.js';
import {
  addItem, assertError, assertItem, assertValidation, getItem, jpgOfSize, MAX_PHOTO, mediaType, photoUrl, pngOfSize,
  storedName, uploadPhoto,
} from './support.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

const PNG = () => fixture('key-tag.png');
const JPG = () => fixture('bottle.jpg');
const asJpg = { filename: 'photo.jpg', type: 'image/jpeg' };

/** A refused upload leaves what was stored and the item's photo as they were. */
async function assertUntouched(itemId, expectedPhoto, storedBefore) {
  assert.deepEqual(api.stored(), storedBefore, 'no file stored or removed');
  assert.equal((await getItem(api, itemId)).photo, expectedPhoto);
}

// ---------- R11 ----------

test('R11 a PNG is accepted: 200 with the whole item, photo "/uploads/<name>.png", served with the same bytes, image/png and nosniff, and stored', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  const res = await uploadPhoto(api, item.id, PNG());
  assert.equal(res.status, 200);
  assertItem(res.body);
  assert.equal(res.body.id, item.id);
  assert.match(res.body.photo, /^\/uploads\/[^/]+\.png$/);
  assert.deepEqual(res.body, { ...item, photo: res.body.photo });
  assert.deepEqual(await getItem(api, item.id), res.body);

  const served = await api.get(res.body.photo, { key: null });
  assert.equal(served.status, 200);
  assert.deepEqual(served.bytes, PNG());
  assert.equal(mediaType(served), 'image/png');
  assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
  const name = storedName(res.body.photo);
  assert.ok(api.stored().includes(name), 'the file is in UPLOAD_DIR');
  assert.equal(api.stored().length, storedBefore.length + 1);
});

test('R11 a JPEG is accepted: photo "/uploads/<name>.jpg", served with the same bytes, image/jpeg and nosniff, and stored', async () => {
  const item = await addItem(api);
  const res = await uploadPhoto(api, item.id, JPG(), asJpg);
  assert.equal(res.status, 200);
  assertItem(res.body);
  assert.match(res.body.photo, /^\/uploads\/[^/]+\.jpg$/);
  const served = await api.get(res.body.photo);
  assert.equal(served.status, 200);
  assert.deepEqual(served.bytes, JPG());
  assert.equal(mediaType(served), 'image/jpeg');
  assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(api.stored().includes(storedName(res.body.photo)));
});

test('R11 the first bytes decide, not the file name or the declared type: a real PNG named photo.jpg declared image/jpeg is a .png', async () => {
  const item = await addItem(api);
  const res = await uploadPhoto(api, item.id, PNG(), { filename: 'photo.jpg', type: 'image/jpeg' });
  assert.equal(res.status, 200);
  assert.match(res.body.photo, /\.png$/);
  const served = await api.get(res.body.photo);
  assert.equal(served.status, 200);
  assert.equal(mediaType(served), 'image/png');
  assert.deepEqual(served.bytes, PNG());
});

test('R11 the first bytes decide: a real JPEG named shop.html declared text/html is accepted as a .jpg', async () => {
  const item = await addItem(api);
  const res = await uploadPhoto(api, item.id, JPG(), { filename: 'shop.html', type: 'text/html' });
  assert.equal(res.status, 200);
  assert.match(res.body.photo, /\.jpg$/);
  const served = await api.get(res.body.photo);
  assert.equal(mediaType(served), 'image/jpeg');
  assert.deepEqual(served.bytes, JPG());
});

test('R11 a file with only the signature and nothing else is still accepted (PNG 8 bytes, JPEG 3 bytes)', async () => {
  const a = await addItem(api);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const resPng = await uploadPhoto(api, a.id, png);
  assert.equal(resPng.status, 200);
  assert.match(resPng.body.photo, /\.png$/);
  const b = await addItem(api);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const resJpg = await uploadPhoto(api, b.id, jpg, asJpg);
  assert.equal(resJpg.status, 200);
  assert.match(resJpg.body.photo, /\.jpg$/);
});

test('R11 no part of the name comes from the client\'s file name', async () => {
  const item = await addItem(api);
  const res = await uploadPhoto(api, item.id, PNG(), { filename: '../../zebra-secret-name.png' });
  assert.equal(res.status, 200);
  assert.match(res.body.photo, /^\/uploads\/[^/]+\.png$/);
  assert.ok(!res.body.photo.includes('zebra'), `photo ${res.body.photo} contains the client name`);
  assert.ok(!res.body.photo.includes('..'));
  const names = api.stored();
  assert.ok(names.includes(storedName(res.body.photo)));
  assert.ok(names.every((n) => !n.includes('zebra') && !n.includes('/') && !n.includes('\\')));
  assert.equal((await api.get(res.body.photo)).status, 200);
});

test('R11 two photos for two items get two different paths and both are served', async () => {
  const a = await addItem(api);
  const b = await addItem(api);
  const upA = await uploadPhoto(api, a.id, PNG(), { filename: 'same.png' });
  const upB = await uploadPhoto(api, b.id, PNG(), { filename: 'same.png' });
  assert.equal(upA.status, 200);
  assert.equal(upB.status, 200);
  assert.notEqual(upA.body.photo, upB.body.photo);
  assert.equal((await api.get(upA.body.photo)).status, 200);
  assert.equal((await api.get(upB.body.photo)).status, 200);
});

test('R11 a file of exactly 262,144 bytes is accepted and served whole', async () => {
  const item = await addItem(api);
  const bytes = pngOfSize(MAX_PHOTO);
  const res = await uploadPhoto(api, item.id, bytes);
  assert.equal(res.status, 200);
  const served = await api.get(res.body.photo);
  assert.equal(served.status, 200);
  assert.equal(served.bytes.length, MAX_PHOTO);
  assert.deepEqual(served.bytes, bytes);
  const jpgItem = await addItem(api);
  const jpgRes = await uploadPhoto(api, jpgItem.id, jpgOfSize(MAX_PHOTO), asJpg);
  assert.equal(jpgRes.status, 200);
  assert.equal((await api.get(jpgRes.body.photo)).bytes.length, MAX_PHOTO);
});

test('R11 a second accepted photo replaces the first: new path, the old path is 404 and the old file is no longer in UPLOAD_DIR', async () => {
  const item = await addItem(api);
  const first = await uploadPhoto(api, item.id, PNG());
  assert.equal(first.status, 200);
  const oldPath = first.body.photo;
  const storedAfterFirst = api.stored();
  assert.ok(storedAfterFirst.includes(storedName(oldPath)));

  const second = await uploadPhoto(api, item.id, JPG(), asJpg);
  assert.equal(second.status, 200);
  const newPath = second.body.photo;
  assert.notEqual(newPath, oldPath);
  assert.match(newPath, /\.jpg$/);
  assert.deepEqual(await getItem(api, item.id), second.body);
  assert.equal((await api.get(oldPath)).status, 404);
  const served = await api.get(newPath);
  assert.equal(served.status, 200);
  assert.deepEqual(served.bytes, JPG());
  const stored = api.stored();
  assert.ok(!stored.includes(storedName(oldPath)), 'the old file is gone');
  assert.ok(stored.includes(storedName(newPath)), 'the new file is stored');
  assert.equal(stored.length, storedAfterFirst.length, 'one file for the item, not two');

  const third = await uploadPhoto(api, item.id, PNG());
  assert.equal(third.status, 200);
  assert.notEqual(third.body.photo, newPath);
  assert.equal((await api.get(newPath)).status, 404);
  assert.equal(api.stored().length, storedAfterFirst.length);
});

test('R11 replacing the photo of one item leaves the photo of another item alone', async () => {
  const a = await addItem(api);
  const b = await addItem(api);
  const upA = await uploadPhoto(api, a.id, PNG());
  const upB = await uploadPhoto(api, b.id, PNG());
  assert.equal(upA.status, 200);
  assert.equal(upB.status, 200);
  assert.equal((await uploadPhoto(api, a.id, JPG(), asJpg)).status, 200);
  assert.equal((await api.get(upA.body.photo)).status, 404);
  assert.equal((await api.get(upB.body.photo)).status, 200);
  assert.ok(api.stored().includes(storedName(upB.body.photo)));
  assert.equal((await getItem(api, b.id)).photo, upB.body.photo);
});

// ---------- R12 ----------

test('R12 an unknown item is 404 NOT_FOUND and stores no file; a known item is 200', async () => {
  const storedBefore = api.stored();
  assertError(await uploadPhoto(api, 'does-not-exist', PNG()), 404, 'NOT_FOUND');
  assertError(await uploadPhoto(api, 'does-not-exist', pngOfSize(MAX_PHOTO + 1)), 404, 'NOT_FOUND');
  assertError(await uploadPhoto(api, 'does-not-exist', fixture('not-a-photo.html')), 404, 'NOT_FOUND');
  assert.deepEqual(api.stored(), storedBefore);
  const item = await addItem(api);
  assert.equal((await uploadPhoto(api, item.id, PNG())).status, 200);
});

test('R12 a file over 262,144 bytes is 413 TOO_LARGE, stores no file and leaves photo as it was; 262,144 is 200', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO + 1)), 413, 'TOO_LARGE');
  assertError(await uploadPhoto(api, item.id, jpgOfSize(MAX_PHOTO + 1), asJpg), 413, 'TOO_LARGE');
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO * 3)), 413, 'TOO_LARGE');
  await assertUntouched(item.id, null, storedBefore);
  const ok = await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO));
  assert.equal(ok.status, 200);
});

test('R12 a file too large for an item that has a photo keeps the photo it has: path served, file stored', async () => {
  const item = await addItem(api);
  const first = await uploadPhoto(api, item.id, PNG());
  assert.equal(first.status, 200);
  const storedBefore = api.stored();
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO + 1)), 413, 'TOO_LARGE');
  await assertUntouched(item.id, first.body.photo, storedBefore);
  const still = await api.get(first.body.photo);
  assert.equal(still.status, 200);
  assert.deepEqual(still.bytes, PNG());
  const replaced = await uploadPhoto(api, item.id, JPG(), asJpg);
  assert.equal(replaced.status, 200);
});

test('R12 no file in the field photo is 400 VALIDATION with fields.photo, nothing stored; one file is 200', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  assertValidation(await api.upload(photoUrl(item.id), null), ['photo']);
  assertValidation(await api.upload(photoUrl(item.id), []), ['photo']);
  await assertUntouched(item.id, null, storedBefore);
  assert.equal((await uploadPhoto(api, item.id, PNG())).status, 200);
});

test('R12 two files in the field photo is 400 VALIDATION with fields.photo, nothing stored (not even the first file)', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  const two = await api.upload(photoUrl(item.id), [
    { bytes: PNG(), filename: 'a.png', type: 'image/png' },
    { bytes: JPG(), filename: 'b.jpg', type: 'image/jpeg' },
  ]);
  assertValidation(two, ['photo']);
  const twoPng = await api.upload(photoUrl(item.id), [
    { bytes: PNG(), filename: 'a.png', type: 'image/png' },
    { bytes: PNG(), filename: 'b.png', type: 'image/png' },
  ]);
  assertValidation(twoPng, ['photo']);
  await assertUntouched(item.id, null, storedBefore);
  assert.equal((await uploadPhoto(api, item.id, PNG())).status, 200);
});

test('R12 a file in another field than photo is 400 VALIDATION with fields.photo, nothing stored', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  assertValidation(await api.upload(photoUrl(item.id), { bytes: PNG(), filename: 'a.png', type: 'image/png', field: 'image' }), ['photo']);
  assertValidation(await api.upload(photoUrl(item.id), { bytes: PNG(), filename: 'a.png', type: 'image/png', field: 'file' }), ['photo']);
  await assertUntouched(item.id, null, storedBefore);
  assert.equal((await uploadPhoto(api, item.id, PNG())).status, 200);
});

test('R12 a web page named photo.png and declared image/png is 400 VALIDATION with fields.photo: the first bytes decide', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  const page = fixture('not-a-photo.html');
  assertValidation(await uploadPhoto(api, item.id, page, { filename: 'photo.png', type: 'image/png' }), ['photo']);
  assertValidation(await uploadPhoto(api, item.id, page, { filename: 'photo.jpg', type: 'image/jpeg' }), ['photo']);
  assertValidation(await uploadPhoto(api, item.id, Buffer.from('GIF89a......'), { filename: 'cat.png', type: 'image/png' }), ['photo']);
  await assertUntouched(item.id, null, storedBefore);
  assert.equal((await uploadPhoto(api, item.id, PNG(), { filename: 'photo.html', type: 'text/html' })).status, 200);
});

test('R12 a file that only starts like a PNG or a JPEG is refused: the whole signature is needed', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  const almost = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47]), // PNG, first four bytes only
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a]), // PNG, one byte short
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b, 0x00]), // PNG, last byte wrong
    Buffer.from([0xff, 0xd8]), // JPEG, two bytes
    Buffer.from([0xff, 0xd8, 0x00, 0xe0, 0x00]), // JPEG, third byte wrong
    Buffer.from([0x00, 0xff, 0xd8, 0xff, 0xe0]), // JPEG signature at the wrong place
    Buffer.alloc(0), // empty file
  ];
  for (const bytes of almost) {
    assertValidation(await uploadPhoto(api, item.id, bytes), ['photo']);
  }
  await assertUntouched(item.id, null, storedBefore);
  assert.equal((await uploadPhoto(api, item.id, PNG())).status, 200);
});

test('R12 a refused file keeps the photo the item has: path still served, file still stored, nothing new stored', async () => {
  const item = await addItem(api);
  const first = await uploadPhoto(api, item.id, PNG());
  assert.equal(first.status, 200);
  const storedBefore = api.stored();
  assertValidation(await uploadPhoto(api, item.id, fixture('not-a-photo.html'), { filename: 'x.png', type: 'image/png' }), ['photo']);
  assertValidation(await api.upload(photoUrl(item.id), null), ['photo']);
  assertValidation(await api.upload(photoUrl(item.id), [
    { bytes: PNG(), filename: 'a.png', type: 'image/png' },
    { bytes: JPG(), filename: 'b.jpg', type: 'image/jpeg' },
  ]), ['photo']);
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO + 1)), 413, 'TOO_LARGE');
  assertError(await uploadPhoto(api, item.id, PNG(), { key: null }), 401, 'UNAUTHORIZED');
  await assertUntouched(item.id, first.body.photo, storedBefore);
  const still = await api.get(first.body.photo);
  assert.equal(still.status, 200);
  assert.deepEqual(still.bytes, PNG());
  const ok = await uploadPhoto(api, item.id, JPG(), asJpg);
  assert.equal(ok.status, 200);
  assert.notEqual(ok.body.photo, first.body.photo);
});

test('R12 the checks are in order, key then item then file: 401 before 404, 404 before 413 and before 400', async () => {
  const item = await addItem(api);
  const storedBefore = api.stored();
  assertError(await uploadPhoto(api, 'does-not-exist', pngOfSize(MAX_PHOTO + 1), { key: null }), 401, 'UNAUTHORIZED');
  assertError(await uploadPhoto(api, 'does-not-exist', fixture('not-a-photo.html'), { key: 'wrong' }), 401, 'UNAUTHORIZED');
  assertError(await uploadPhoto(api, 'does-not-exist', pngOfSize(MAX_PHOTO + 1)), 404, 'NOT_FOUND');
  assertError(await api.upload(photoUrl('does-not-exist'), null), 404, 'NOT_FOUND');
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO + 1), { key: null }), 401, 'UNAUTHORIZED');
  assert.deepEqual(api.stored(), storedBefore);
  assertError(await uploadPhoto(api, item.id, pngOfSize(MAX_PHOTO + 1)), 413, 'TOO_LARGE');
  assert.equal((await uploadPhoto(api, item.id, PNG())).status, 200);
});
