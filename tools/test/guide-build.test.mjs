import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide, propertyVariantSet } from '../../v4/guide-build.js';

const masters = [{ id: 'key', data: { label_ja: '鍵' } }, { id: 'trash', data: { label_ja: 'ゴミ' } }];
const blocks = [
  { id: 'k1', data: { block_id: 'k1', section_key: 'key', variant_key: 'base', block_order: 10, block_type: 'text', content: '鍵の案内', enabled: true } },
  { id: 'k2', data: { block_id: 'k2', section_key: 'key', variant_key: 'v4_other', block_order: 10, block_type: 'text', content: '別物件', enabled: true } }
];
const input = property => ({ propertyNo: '99900', property, masters, guides: [], guidesRaw: [], blocks, styles: [], failed: {} });

test('published property builds title, policy and selected sections', () => {
  const guide = buildGuide(input({ canonicalName: 'テスト荘', shiori_enabled: true, key: 'base', address: '大阪府大阪市1-1' }));
  assert.equal(guide.title, 'テスト荘');
  assert.equal(guide.propertyNo, '99900');
  assert.ok(guide.policy);
  assert.deepEqual(Object.keys(guide.sections), ['key']);
  assert.equal(guide.sections.key.blocks[0].content, '鍵の案内');
  assert.equal(guide.partial, false);
});

test('unpublished property returns only the title', () => {
  assert.deepEqual(buildGuide(input({ propertyName: '非公開', shiori_enabled: 'FALSE' })), { title: '非公開', sections: {}, unpublished: true });
});

test('failed collections mark the guide partial', () => {
  assert.equal(buildGuide({ ...input({ shiori_enabled: true, key: 'base' }), failed: { guides: true } }).partial, true);
});

test('missing masters is an error, as today', () => {
  assert.throws(() => buildGuide({ ...input({ shiori_enabled: true }), failed: { masters: true } }), /案内を読み込めませんでした/);
});

test('variant set flattens the query groups', () => {
  const set = propertyVariantSet({ key: 'v4_eq_property_1', trash: 'osaka' });
  assert.ok(set.has('base') && set.has('v4_eq_property_1') && set.has('v4_eq_common') && set.has('osaka'));
});
