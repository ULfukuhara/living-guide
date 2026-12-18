import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeFields, publicProperty, propertyPayload, assertPublic, selectGuides, listEntry } from '../v4-data-lib.mjs';

test('decodes Firestore REST values', () => {
  assert.deepEqual(decodeFields({ a: { stringValue: 'x' }, b: { booleanValue: true }, c: { integerValue: '3' }, d: { mapValue: { fields: { e: { arrayValue: { values: [{ stringValue: 'y' }] } } } } } }),
    { a: 'x', b: true, c: 3, d: { e: ['y'] } });
});

test('keeps allowed fields exactly, including empty strings', () => {
  assert.deepEqual(publicProperty({ trash_collection_type: '', address: '大阪', internal_memo: '社内', updated_at: '2026' }), { address: '大阪', trash_collection_type: '' });
});

const raw = {
  guides_master: [{ id: 'g1', data: { section_key: 'key', bodies: { base: 'B', v4_other: 'O' }, updated_at: 't' } }],
  guides_master_raw: [{ id: 'r1', data: { section_key: 'key', variant_key: 'v4_other', body_text: 'O' } }],
  content_blocks: [
    { id: 'b1', data: { section_key: 'key', variant_key: 'base', enabled: true } },
    { id: 'b2', data: { section_key: 'key', variant_key: 'v4_other', enabled: true } }
  ]
};

test('payload carries only the property variants', () => {
  const p = propertyPayload('99900', { shiori_enabled: true, key: 'base' }, raw, 'now');
  assert.deepEqual(p.blocks.map(b => b.id), ['b1']);
  assert.deepEqual(p.guides, [{ id: 'g1', data: { section_key: 'key', bodies: { base: 'B' } } }]);
  assert.deepEqual(p.guidesRaw, []);
});

test('unpublished payload carries the title only', () => {
  const p = propertyPayload('99900', { shiori_enabled: 'FALSE', propertyName: '非公開', key: 'base' }, raw, 'now');
  assert.deepEqual(p.property, { canonicalName: undefined, propertyName: '非公開', shiori_enabled: false });
  assert.equal(p.blocks, undefined);
});

test('assertPublic rejects room values and unmanaged fields', () => {
  assert.throws(() => assertPublic({ property: { internal_memo: 'x' } }), /unmanaged/);
  assert.throws(() => assertPublic({ property: {}, blocks: [{ id: 'x', data: { postdial: '1234' } }] }), /room field/);
  assert.throws(() => assertPublic({ property: {}, blocks: [{ id: 'x', data: { content: 'https://guide.univ-life.com/?token=abcdefghijklmnop' } }] }), /room token/);
  assert.doesNotThrow(() => assertPublic({ property: { wifi_router_provided: true, address: '大阪' } }));
});

test('guide body_text is dropped for other variants', () => {
  assert.deepEqual(selectGuides([{ id: 'g', data: { variant_key: 'x', body_text: 't' } }], new Set(['base'])), []);
});

test('list entry', () => {
  assert.deepEqual(listEntry('10100', { canonicalName: 'A', address: '大阪', variant_key: 'osaka' }), { no: '10100', name: 'A', address: '大阪', variant_key: 'osaka' });
});
