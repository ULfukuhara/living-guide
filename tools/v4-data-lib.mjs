import { SECTION_KEYS, normalizeBool } from '../v4/content.js';
import { PROPERTY_POLICY_FIELDS } from '../v4/property-settings.js';
import { propertyVariantSet, propertyTitle } from '../v4/guide-build.js';

// Public property fields. guide-sync.mjs uses the same list.
export const ALLOWED_PROPERTY_FIELDS = Object.freeze(['doc_id','propertyNo','canonicalName','propertyName','address','variant_key','shiori_enabled','shiori_slug','photo_url','image_url','propertyPhotoUrl','water_area','v4_section_variants',...SECTION_KEYS,...PROPERTY_POLICY_FIELDS]);
const allowed = new Set(ALLOWED_PROPERTY_FIELDS);
const ROOM_KEY = /^(token|postdial|mailboxCode|deliveryBoxCode|deliveryBox|bicycleParking|wifi_pass|Wi-Fi_PASS|Wi-Fi PASS|WiFi_PASS|wifiPass|password|PASS|パスワード|ssid|Wi-Fi_SSID|Wi-Fi SSID|WiFi_SSID|wifiSsid|tenantName|入居者名?)$/i;
const ROOM_TOKEN_IN_TEXT = /[?&]token=[A-Za-z0-9_-]{12,}/;
const TIMESTAMP_KEYS = new Set(['updated_at', 'created_at', 'updatedAt', 'createdAt']);

export function decodeValue(value) {
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields || {});
  throw new Error('Unsupported Firestore value: ' + Object.keys(value).join(','));
}
export const decodeFields = fields => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));

// Keeps allowed fields exactly, empty strings included: some rules depend on a field's presence.
export function publicProperty(plain) {
  return Object.fromEntries(Object.entries(plain).filter(([k]) => allowed.has(k)).sort(([a], [b]) => a.localeCompare(b)));
}

const stripTimestamps = data => Object.fromEntries(Object.entries(data).filter(([k]) => !TIMESTAMP_KEYS.has(k)));
const byId = (a, b) => a.id.localeCompare(b.id);
const variantOf = value => String(value || 'base').trim();

export function selectGuides(records, variants) {
  const result = [];
  for (const { id, data } of records) {
    const copy = stripTimestamps(data);
    if (copy.bodies && typeof copy.bodies === 'object') copy.bodies = Object.fromEntries(Object.entries(copy.bodies).filter(([v]) => variants.has(variantOf(v))));
    const hasBodies = copy.bodies && Object.keys(copy.bodies).length;
    if (!variants.has(variantOf(copy.variant_key))) delete copy.body_text;
    if (hasBodies || String(copy.body_text || '').trim()) result.push({ id, data: copy });
  }
  return result.sort(byId);
}

export function propertyPayload(propertyNo, property, raw, generatedAt) {
  const variants = propertyVariantSet(property);
  const pick = list => list.filter(r => variants.has(variantOf(r.data.variant_key))).map(r => ({ id: r.id, data: stripTimestamps(r.data) })).sort(byId);
  if (!normalizeBool(property.shiori_enabled)) return { version: 1, propertyNo, generatedAt, property: { canonicalName: property.canonicalName, propertyName: property.propertyName, shiori_enabled: false } };
  return { version: 1, propertyNo, generatedAt, property,
    guides: selectGuides(raw.guides_master, variants),
    guidesRaw: selectGuides(raw.guides_master_raw, variants),
    blocks: pick(raw.content_blocks) };
}

export function sharedPayload(raw, generatedAt) {
  return { version: 1, generatedAt,
    masters: raw.sections_master.filter(r => SECTION_KEYS.includes(r.id) || r.id === 'plumbing').map(r => ({ id: r.id, data: stripTimestamps(r.data) })).sort(byId),
    styles: raw.block_styles_master.map(r => ({ id: r.id, data: stripTimestamps(r.data) })).sort(byId) };
}

// Same selection as the former list query: shiori_enabled must be boolean true.
export const listed = plain => plain.shiori_enabled === true;
const text = value => String(value ?? '').trim();
export function listEntry(propertyNo, plain) {
  return { no: propertyNo, name: text(plain.canonicalName) || text(plain.propertyName), address: text(plain.address) || text(plain['住所']), variant_key: text(plain.variant_key) };
}

// Throws when a payload carries an unmanaged property field or anything room-specific.
export function assertPublic(payload, label = '') {
  for (const key of Object.keys(payload.property || {})) if (!allowed.has(key)) throw new Error(`${label}: unmanaged property field ${key}`);
  const walk = (value, path) => {
    if (typeof value === 'string') { if (ROOM_TOKEN_IN_TEXT.test(value)) throw new Error(`${label}: room token in ${path}`); return; }
    if (Array.isArray(value)) return value.forEach((v, i) => walk(v, path + '/' + i));
    if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) {
      if (ROOM_KEY.test(k)) throw new Error(`${label}: room field ${path}/${k}`);
      walk(v, path + '/' + k);
    }
  };
  walk(payload, '');
}
