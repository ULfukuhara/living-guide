import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, compare, mergeVariants, readExport, sortKeys } from '../v4-export.mjs';

async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'v4-export-'));
  const write = (name, value) => fs.writeFile(path.join(dir, name + '.json'), JSON.stringify(value));
  await write('_meta', { fetchedAt: '2026-12-18T08:00:00.000Z' });
  await write('properties_shiori', []);
  await write('sections_master', [{ id: 'key', data: { label_ja: '鍵', updated_at: 'x' } }, { id: 'internal', data: {} }]);
  await write('block_styles_master', []);
  await write('guides_master', [{ id: 'g', data: { section_key: 'trash', bodies: { osaka: '大阪のゴミ', kyoto: '京都のゴミ' } } }]);
  await write('guides_master_raw', []);
  await write('content_blocks', [
    { id: 'a', data: { section_key: 'key', variant_key: 'base', block_order: 1, block_type: 'text', content: '鍵', enabled: true, updated_at: 't' } },
    { id: 'b', data: { section_key: 'key', variant_key: 'v4_x', block_order: 1, block_type: 'text', content: '別', enabled: true } }
  ]);
  await fs.writeFile(path.join(dir, 'sections_master.json'), JSON.stringify([{ id: 'key', data: { label_ja: '鍵' } }, { id: 'trash', data: { label_ja: 'ゴミ' } }, { id: 'internal', data: {} }]));
  return dir;
}
const properties = [
  { no: '10100', property: { canonicalName: 'A荘', address: '大阪', shiori_enabled: true, key: 'base', trash: 'osaka', variant_key: 'osaka' } },
  { no: '10200', property: { canonicalName: 'B荘', shiori_enabled: false, key: 'base' } }
];

test('build writes shared, per-property and list files', async () => {
  const dir = await fixture(), outDir = path.join(dir, 'out');
  assert.deepEqual(await build(dir, { outDir, properties }), { properties: 2, listed: 1 });
  assert.deepEqual((await fs.readdir(path.join(outDir, 'p'))).sort(), ['10100.json', '10200.json']);
  const list = JSON.parse(await fs.readFile(path.join(outDir, 'list.json'), 'utf8'));
  assert.deepEqual(list.properties, [{ no: '10100', name: 'A荘', address: '大阪', variant_key: 'osaka' }]);
  const p = JSON.parse(await fs.readFile(path.join(outDir, 'p', '10100.json'), 'utf8'));
  assert.deepEqual(p.blocks.map(b => b.id), ['a']);
  assert.deepEqual(p.guides[0].data.bodies, { osaka: '大阪のゴミ' });
  const shared = JSON.parse(await fs.readFile(path.join(outDir, 'shared.json'), 'utf8'));
  assert.deepEqual(shared.masters.map(m => m.id), ['key', 'trash']);
  assert.deepEqual(await compare(dir, { outDir, properties }), []);
});

test('build refuses a room value', async () => {
  const dir = await fixture();
  await assert.rejects(build(dir, { outDir: path.join(dir, 'out'), properties: [{ no: '1', property: { shiori_enabled: true, postdial: '1' } }] }), /unmanaged/);
});

test('compare reports a difference from the source property', async () => {
  const dir = await fixture(), outDir = path.join(dir, 'out');
  await build(dir, { outDir, properties });
  await fs.writeFile(path.join(dir, 'properties_shiori.json'), JSON.stringify([{ id: '10100', data: { ...properties[0].property, trash: 'FALSE' } }, { id: '10200', data: properties[1].property }]));
  const diff = await compare(dir, { outDir, properties, againstFirestore: true });
  assert.deepEqual(diff.map(d => [d.propertyNo, d.sections]), [['10100', ['trash']]]);
});

test('mergeVariants replaces only the listed variants, dropping removed blocks', () => {
  const rec = (id, v) => ({ id, data: { variant_key: v } });
  const merged = mergeVariants([rec('a', 'x'), rec('b', 'y'), rec('c', 'y')], [rec('d', 'y')], new Set(['y']));
  assert.deepEqual(merged.map(r => r.id), ['a', 'd']);
});

test('an export without properties reads as empty and blocks --against-firestore', async () => {
  const dir = await fixture(), outDir = path.join(dir, 'out');
  await fs.rm(path.join(dir, 'properties_shiori.json'));
  assert.deepEqual((await readExport(dir)).raw.properties_shiori, []);
  await build(dir, { outDir, properties });
  await assert.rejects(compare(dir, { outDir, properties, againstFirestore: true }), /with-properties/);
});

test('sortKeys orders nested map keys and keeps arrays', () => {
  assert.equal(JSON.stringify(sortKeys({ b: { y: 1, x: [{ d: 1, c: 2 }] }, a: 0 })), '{"a":0,"b":{"x":[{"c":2,"d":1}],"y":1}}');
});

test('build refuses an all-electric property without IH', async () => {
  const dir = await fixture();
  await assert.rejects(build(dir, { outDir: path.join(dir, 'out'), properties: [{ no: '1', property: { shiori_enabled: true, hot_water_source: 'electric', cooking_source: '' } }] }), /must be ih/);
});
