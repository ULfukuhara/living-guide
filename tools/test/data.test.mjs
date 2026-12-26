import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGuide } from '../../v4/data.js';

const shared = { masters: [{ id: 'key', data: { label_ja: '鍵' } }], styles: [] };
const payload = { property: { canonicalName: 'テスト荘', shiori_enabled: true, key: 'base', address: '大阪' }, guides: [], guidesRaw: [],
  blocks: [{ id: 'k1', data: { section_key: 'key', variant_key: 'base', block_order: 1, block_type: 'text', content: '鍵', enabled: true } }] };
const files = { '/v4/data/shared.json': shared, '/v4/data/p/99900.json': payload };
const fetchJson = async path => (path in files ? files[path] : null);
const room = { propertyNo: '99900', room: '101', postdial: '1234' };
const offline = async () => { const e = new Error('Quota exceeded'); e.code = 'resource-exhausted'; throw e; };
const never = async () => assert.fail('room must not be read');

test('property URL reads no room data', async () => {
  const guide = await loadGuide('?propertyNo=99900', { fetchJson, readRoom: never });
  assert.equal(guide.title, 'テスト荘');
  assert.equal(guide.roomInfo, null);
  assert.deepEqual(Object.keys(guide.sections), ['key']);
});

test('token with property number shows room details', async () => {
  const guide = await loadGuide('?token=abc&propertyNo=99900', { fetchJson, readRoom: async () => room });
  assert.equal(guide.room, '101');
  assert.equal(guide.roomInfo.propertyNo, '99900');
  assert.doesNotMatch(JSON.stringify(guide), /1234/); // the mailbox code never reaches the guide
  assert.equal(guide.roomUnavailable, undefined);
});

test('token only resolves the property from the room', async () => {
  assert.equal((await loadGuide('?token=abc', { fetchJson, readRoom: async () => room })).propertyNo, '99900');
});

test('room outage with property number still shows the guide', async () => {
  const guide = await loadGuide('?token=abc&propertyNo=99900', { fetchJson, readRoom: offline });
  assert.equal(guide.roomUnavailable, true);
  assert.equal(guide.roomInfo, null);
  assert.equal(guide.title, 'テスト荘');
});

test('room outage with token only explains the outage', async () => {
  await assert.rejects(loadGuide('?token=abc', { fetchJson, readRoom: offline }), /現在お部屋の情報を表示できません/);
});

test('property mismatch is rejected', async () => {
  await assert.rejects(loadGuide('?token=abc&propertyNo=11111', { fetchJson, readRoom: async () => room }), /このURLは無効です/);
});

test('invalid token keeps its own message', async () => {
  await assert.rejects(loadGuide('?token=abc&propertyNo=99900', { fetchJson, readRoom: async () => null }), /無効か、有効期限が切れています/);
});

test('non-numeric property number is rejected before fetching', async () => {
  await assert.rejects(loadGuide('?propertyNo=../x', { fetchJson: never, readRoom: never }), /物件番号を確認できません/);
});

test('unknown property', async () => {
  await assert.rejects(loadGuide('?propertyNo=12345', { fetchJson, readRoom: never }), /設定が登録されていません/);
});

test('no parameters', async () => {
  await assert.rejects(loadGuide('', { fetchJson, readRoom: never }), /QRコード/);
});
