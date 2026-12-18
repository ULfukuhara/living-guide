import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { decodeFields, publicProperty, propertyPayload, sharedPayload, listEntry, listed, assertPublic } from './v4-data-lib.mjs';
import { buildGuide } from '../v4/guide-build.js';
import { loadGuide } from '../v4/data.js';

// V4 standalone data.
//   fetch <dir>                              read-only Firestore export to <dir>
//   init-properties <dir> [--restore <dir>] [--keep a,b]  create v4-data/properties (once); --keep leaves fields at the export value
//   build <dir>                              regenerate v4/data from v4-data/properties and <dir>
//   compare <dir> [--against-firestore]      compare the published files with the full export
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const COLLECTIONS = ['properties_shiori', 'sections_master', 'guides_master', 'guides_master_raw', 'content_blocks', 'block_styles_master'];
const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const writeJson = (file, value) => fs.writeFile(file, JSON.stringify(value, null, 1) + '\n');
const numeric = name => /^[0-9]+$/.test(name);

export async function readExport(dir) {
  const raw = {};
  for (const name of COLLECTIONS) raw[name] = await readJson(path.join(dir, name + '.json'));
  return { raw, meta: await readJson(path.join(dir, '_meta.json')) };
}

async function firestoreGet() {
  const require = createRequire(import.meta.url), lib = process.env.FIREBASE_TOOLS_LIB || 'C:/Users/fukuhara/AppData/Roaming/npm-cache/_npx/ba4f1959e38407b5/node_modules/firebase-tools/lib/';
  const { configstore } = require(lib + 'configstore.js'), auth = require(lib + 'auth.js');
  const token = await auth.getAccessToken(configstore.get('tokens')?.refresh_token, configstore.get('loginScopes') || []);
  const base = 'https://firestore.googleapis.com/v1/projects/univlife-kanri/databases/(default)/documents/';
  return async (collection, pageToken) => {
    const res = await fetch(base + collection + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''), { headers: { Authorization: 'Bearer ' + token.access_token } });
    if (!res.ok) throw new Error(`Firestore read failed ${collection} ${res.status}`);
    return res.json();
  };
}

async function fetchExport(dir) {
  const get = await firestoreGet();
  await fs.mkdir(dir, { recursive: true });
  const counts = {};
  for (const name of COLLECTIONS) {
    const records = [];
    let pageToken;
    do {
      const page = await get(name, pageToken);
      for (const d of page.documents || []) records.push({ id: d.name.split('/').pop(), updateTime: d.updateTime, data: decodeFields(d.fields || {}) });
      pageToken = page.nextPageToken;
    } while (pageToken);
    records.sort((a, b) => a.id.localeCompare(b.id));
    await writeJson(path.join(dir, name + '.json'), records);
    counts[name] = records.length;
  }
  await writeJson(path.join(dir, '_meta.json'), { fetchedAt: new Date().toISOString(), counts });
  console.log(JSON.stringify(counts));
}

const propertiesDir = path.join(root, 'v4-data', 'properties');

async function initProperties(dir, restoreDir, keep = []) {
  const existing = await fs.readdir(propertiesDir).catch(() => []);
  if (existing.length) throw new Error('v4-data/properties already exists; edit the files instead');
  const { raw } = await readExport(dir);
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
  if (mode === 'fetch') await fetchExport(dir);
  else if (mode === 'init-properties') {
    const option = name => { const i = options.indexOf(name); return i < 0 ? null : options[i + 1]; };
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
