import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { decodeFields, publicProperty, propertyPayload, sharedPayload, listEntry, listed, assertPublic } from './v4-data-lib.mjs';
import { buildGuide } from '../v4/guide-build.js';
import { loadGuide } from '../v4/data.js';

// V4 standalone data.
//   fetch <dir> --from <old dir> [--variants a,b] [--with-properties]
//        read-only. Copies <old dir>, re-reads the small collections and only the listed content variants.
//   fetch <dir> --full [--with-properties]   read-only. Re-reads every content block (about 45,000 reads).
//   init-properties <dir> [--restore <dir>] [--keep a,b]  create v4-data/properties (once); --keep leaves fields at the export value
//   build <dir>                              regenerate v4/data from v4-data/properties and <dir>
//   compare <dir> [--against-firestore]      compare the published files with the full export
//                                            (--against-firestore needs an export made with --with-properties)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const COLLECTIONS = ['properties_shiori', 'sections_master', 'guides_master', 'guides_master_raw', 'content_blocks', 'block_styles_master'];
const SMALL_COLLECTIONS = ['sections_master', 'guides_master', 'guides_master_raw', 'block_styles_master'];
const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const writeJson = (file, value) => fs.writeFile(file, JSON.stringify(value, null, 1) + '\n');
const numeric = name => /^[0-9]+$/.test(name);
const missingAsEmpty = error => { if (error.code === 'ENOENT') return []; throw error; };
const byId = (a, b) => a.id.localeCompare(b.id);
const variantOf = record => String(record.data.variant_key || 'base').trim();
export const sortKeys = value => Array.isArray(value) ? value.map(sortKeys) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, sortKeys(value[k])])) : value;

// V4-only wording. Replaces blocks whose text exactly matches; Firestore and the export stay unchanged.
const contentReplacements = await readJson(path.join(root, 'v4-data', 'content-replacements.json'));
export function applyReplacements(blocks, replacements = contentReplacements) {
  return blocks.map(record => {
    const hit = replacements.find(r => r.section_key === record.data.section_key && r.from === record.data.content);
    return hit ? { ...record, data: { ...record.data, content: hit.to } } : record;
  });
}

export async function readExport(dir) {
  const raw = {};
  for (const name of COLLECTIONS) raw[name] = await readJson(path.join(dir, name + '.json')).catch(name === 'properties_shiori' ? missingAsEmpty : error => { throw error; });
  raw.content_blocks = applyReplacements(raw.content_blocks);
  return { raw, meta: await readJson(path.join(dir, '_meta.json')) };
}

// Replaces every block of the listed variants with the freshly read ones (removed blocks disappear).
export function mergeVariants(previous, fresh, variants) {
  return [...previous.filter(record => !variants.has(variantOf(record))), ...fresh].sort(byId);
}

async function firestoreClient() {
  const require = createRequire(import.meta.url), lib = process.env.FIREBASE_TOOLS_LIB || 'C:/Users/fukuhara/AppData/Roaming/npm-cache/_npx/ba4f1959e38407b5/node_modules/firebase-tools/lib/';
  const { configstore } = require(lib + 'configstore.js'), auth = require(lib + 'auth.js');
  const token = await auth.getAccessToken(configstore.get('tokens')?.refresh_token, configstore.get('loginScopes') || []);
  const base = 'https://firestore.googleapis.com/v1/projects/univlife-kanri/databases/(default)/documents';
  const headers = { Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json' };
  // Firestore returns map fields in varying order; sort keys so repeated exports diff cleanly.
  const record = d => ({ id: d.name.split('/').pop(), updateTime: d.updateTime, data: sortKeys(decodeFields(d.fields || {})) });
  let reads = 0;
  return {
    get reads() { return reads; },
    async list(collection) {
      const records = [];
      let pageToken;
      do {
        const res = await fetch(`${base}/${collection}?pageSize=300` + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''), { headers });
        if (!res.ok) throw new Error(`Firestore read failed ${collection} ${res.status}`);
        const page = await res.json();
        for (const d of page.documents || []) records.push(record(d));
        pageToken = page.nextPageToken;
      } while (pageToken);
      reads += records.length;
      return records.sort(byId);
    },
    async blocksOf(variants) {
      const records = [];
      for (let i = 0; i < variants.length; i += 30) {
        const values = variants.slice(i, i + 30).map(stringValue => ({ stringValue }));
        const res = await fetch(base + ':runQuery', { method: 'POST', headers, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'content_blocks' }], where: { fieldFilter: { field: { fieldPath: 'variant_key' }, op: 'IN', value: { arrayValue: { values } } } } } }) });
        if (!res.ok) throw new Error('Firestore query failed content_blocks ' + res.status);
        for (const item of await res.json()) if (item.document) records.push(record(item.document));
      }
      reads += Math.max(records.length, 1);
      return records.sort(byId);
    }
  };
}

async function fetchExport(dir, { from, variants = [], full = false, withProperties = false }) {
  if (!full && !from) throw new Error('Give --from <previous export> (and --variants), or --full to re-read every block (about 45,000 reads)');
  if ((await fs.readdir(dir).catch(() => [])).length) throw new Error('Output directory must be new or empty');
  const client = await firestoreClient();
  await fs.mkdir(dir, { recursive: true });
  const counts = {};
  const save = async (name, records) => { await writeJson(path.join(dir, name + '.json'), records); counts[name] = records.length; };
  for (const name of SMALL_COLLECTIONS) await save(name, await client.list(name));
  if (withProperties) await save('properties_shiori', await client.list('properties_shiori'));
  if (full) await save('content_blocks', await client.list('content_blocks'));
  else await save('content_blocks', mergeVariants(await readJson(path.join(from, 'content_blocks.json')), variants.length ? await client.blocksOf(variants) : [], new Set(variants)));
  await writeJson(path.join(dir, '_meta.json'), { fetchedAt: new Date().toISOString(), base: full ? null : path.resolve(from), refreshedVariants: full ? 'all' : variants, reads: client.reads, counts });
  console.log(JSON.stringify({ reads: client.reads, counts }));
}

const propertiesDir = path.join(root, 'v4-data', 'properties');

async function initProperties(dir, restoreDir, keep = []) {
  const existing = await fs.readdir(propertiesDir).catch(() => []);
  if (existing.length) throw new Error('v4-data/properties already exists; edit the files instead');
  const { raw } = await readExport(dir);
  if (!raw.properties_shiori.length) throw new Error('init-properties needs an export made with --with-properties');
  await fs.mkdir(propertiesDir, { recursive: true });
  const restored = [];
  for (const { id, data } of raw.properties_shiori) {
    if (!numeric(id)) throw new Error('Unexpected property id ' + id);
    const property = publicProperty(data);
    const planFile = restoreDir && path.join(restoreDir, `sync-${id}.plan.json`);
    const plan = planFile && await readJson(planFile).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
    if (plan) {
      const fields = publicProperty(decodeFields(plan.propertyFields));
      for (const field of keep) delete fields[field]; // decided after the plan; keep the current value
      const changes = Object.entries(fields).filter(([k, v]) => JSON.stringify(property[k]) !== JSON.stringify(v)).map(([k, v]) => ({ field: k, from: property[k] ?? null, to: v }));
      Object.assign(property, fields);
      restored.push({ propertyNo: id, changes });
    }
    await writeJson(path.join(propertiesDir, id + '.json'), publicProperty(property));
  }
  await writeJson(path.join(dir, 'restore-report.json'), restored);
  console.log(JSON.stringify({ properties: raw.properties_shiori.length, restored: restored.length, changedFields: restored.reduce((n, r) => n + r.changes.length, 0) }));
}

export async function readProperties(dir = propertiesDir) {
  const result = [];
  for (const file of (await fs.readdir(dir)).sort()) {
    const no = file.replace(/\.json$/, '');
    if (!file.endsWith('.json') || !numeric(no)) throw new Error('Unexpected file in v4-data/properties: ' + file);
    result.push({ no, property: await readJson(path.join(dir, file)) });
  }
  return result;
}

export async function build(dir, { outDir = path.join(root, 'v4', 'data'), properties } = {}) {
  const { raw, meta } = await readExport(dir);
  properties ||= await readProperties();
  const sourceFetchedAt = meta.fetchedAt;
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(path.join(outDir, 'p'), { recursive: true });
  const shared = sharedPayload(raw, sourceFetchedAt);
  assertPublic(shared, 'shared');
  await writeJson(path.join(outDir, 'shared.json'), shared);
  const list = [];
  for (const { no, property } of properties) {
    assertPublic({ property }, no); // edited files must not carry unmanaged fields
    // All-electric (electric hot water) properties have IH cookers only.
    if (property.hot_water_source === 'electric' && property.cooking_source !== 'ih') throw new Error(`${no}: hot_water_source is electric, so cooking_source must be ih`);
    const payload = propertyPayload(no, property, raw, sourceFetchedAt);
    assertPublic(payload, no);
    await writeJson(path.join(outDir, 'p', no + '.json'), payload);
    if (listed(property)) list.push(listEntry(no, property));
  }
  await writeJson(path.join(outDir, 'list.json'), { version: 1, generatedAt: sourceFetchedAt, properties: list });
  return { properties: properties.length, listed: list.length };
}

// Compares, per published property, the guide built from the full export with the guide built from the files.
export async function compare(dir, { outDir = path.join(root, 'v4', 'data'), properties, againstFirestore = false } = {}) {
  const { raw } = await readExport(dir);
  properties ||= await readProperties();
  if (againstFirestore && !raw.properties_shiori.length) throw new Error('--against-firestore needs an export made with --with-properties');
  const firestore = Object.fromEntries(raw.properties_shiori.map(r => [r.id, r.data]));
  const fetchJson = async p => readJson(path.join(outDir, p.replace(/^\/v4\/data\//, ''))).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  const differences = [];
  for (const { no, property } of properties) {
    const source = againstFirestore ? firestore[no] : property;
    if (!source) { differences.push({ propertyNo: no, keys: ['missing-in-firestore'] }); continue; }
    const expected = buildGuide({ propertyNo: no, property: source, masters: raw.sections_master, guides: raw.guides_master, guidesRaw: raw.guides_master_raw, blocks: raw.content_blocks, styles: raw.block_styles_master });
    const actual = await loadGuide('?propertyNo=' + no, { fetchJson, readRoom: async () => { throw new Error('no room'); } });
    const { room, roomInfo, ...comparable } = actual;
    const keys = [...new Set([...Object.keys(expected), ...Object.keys(comparable)])].filter(k => JSON.stringify(expected[k]) !== JSON.stringify(comparable[k]));
    const sections = keys.includes('sections') ? [...new Set([...Object.keys(expected.sections || {}), ...Object.keys(comparable.sections || {})])].filter(k => JSON.stringify(expected.sections?.[k]) !== JSON.stringify(comparable.sections?.[k])) : [];
    if (keys.length) differences.push({ propertyNo: no, keys, sections });
  }
  return differences;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, dir, ...options] = process.argv.slice(2);
  if (!dir) throw new Error('Usage: node tools/v4-export.mjs fetch|init-properties|build|compare <dir> [options]');
  const option = name => { const i = options.indexOf(name); return i < 0 ? null : options[i + 1]; };
  if (mode === 'fetch') await fetchExport(dir, { from: option('--from'), variants: (option('--variants') || '').split(',').map(v => v.trim()).filter(Boolean), full: options.includes('--full'), withProperties: options.includes('--with-properties') });
  else if (mode === 'init-properties') {
    await initProperties(dir, option('--restore'), (option('--keep') || '').split(',').filter(Boolean));
  }
  else if (mode === 'build') console.log(JSON.stringify(await build(dir)));
  else if (mode === 'compare') {
    const differences = await compare(dir, { againstFirestore: options.includes('--against-firestore') });
    await writeJson(path.join(dir, options.includes('--against-firestore') ? 'compare-firestore.json' : 'compare.json'), differences);
    console.log(JSON.stringify({ differences: differences.length }));
    if (differences.length && !options.includes('--against-firestore')) process.exitCode = 1;
  } else throw new Error('Unknown mode ' + mode);
}
