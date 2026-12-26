import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readRoomRecord, ROOM_CARD_FIELDS, ROOM_PROPERTY_FIELDS } from '../../assets/room-record.js';

const db = { app: { options: { projectId: 'demo', apiKey: 'dummy' } } };
const token = 'dummy_token_0000000000';
const reply = (status, body = {}) => async () => ({ status, ok: status === 200, json: async () => body });
const LOCK_FIELD = /postdial|post_dial|mailbox|unlock|開錠|解錠|ポスト/i;

test('requests only listed fields and never the mailbox code', async () => {
  for (const fields of [ROOM_CARD_FIELDS, ROOM_PROPERTY_FIELDS]) {
    let request;
    await readRoomRecord(db, token, fields, async (url, options) => { request = { url: new URL(url), options }; return reply(200)(); });
    const mask = request.url.searchParams.getAll('mask.fieldPaths');
    assert.deepEqual(mask, ['tokenIsActive', 'tokenExpiresAt', ...fields].map(name => '`' + name + '`'));
    assert.ok(mask.every(name => !LOCK_FIELD.test(name)));
    assert.equal(request.options.cache, 'no-store');
  }
});

test('decodes Firestore values', async () => {
  const record = await readRoomRecord(db, token, ROOM_CARD_FIELDS, reply(200, { fields: {
    propertyNo: { stringValue: '99900' }, room: { integerValue: '101' }, tokenIsActive: { booleanValue: false },
    tokenExpiresAt: { timestampValue: '2020-01-01T00:00:00Z' }, bicycleParking: { nullValue: null }
  } }));
  assert.equal(record.propertyNo, '99900');
  assert.equal(record.room, 101);
  assert.equal(record.tokenIsActive, false);
  assert.equal(record.tokenExpiresAt.toDate().getUTCFullYear(), 2020);
  assert.equal(record.bicycleParking, null);
});

test('malformed tokens are not requested, and errors do not contain the token', async () => {
  const never = async () => assert.fail('must not request');
  for (const bad of ['', 'short', '..', 'a/b'.repeat(10), token + '?x=1']) assert.equal(await readRoomRecord(db, bad, ROOM_CARD_FIELDS, never), null);
  assert.equal(await readRoomRecord(db, token, ROOM_CARD_FIELDS, reply(404)), null);
  await assert.rejects(readRoomRecord(db, token, ROOM_CARD_FIELDS, reply(403)), error => /403/.test(error.message) && !error.message.includes(token));
});

test('no page reads whole room records or uses the mailbox code', () => {
  for (const file of ['index.html', 'kurasapo/index.html', 'v2/data.js', 'v4/data.js', 'v4/content.js', 'v4/home.js', 'v4/app.js']) {
    const html = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /doc\(db,\s*["']postdials["']/);
    assert.doesNotMatch(html, /\.postdial|'postdial'|mailboxCode|roomMailboxValue|(?:info|roomInfo\??)\.mailbox/);
  }
});
