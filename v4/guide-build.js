import { blockVariantGroups } from './block-queries.js?v=20261019-suita-batch-1';
import { propertyPolicy, normalizePropertySections, applyEquipmentConditions } from './property-settings.js?v=20261012-third-property-2';
import { cancellationFormAllowed } from './cancellation-eligibility.js?v=20261011-cancellation-eligibility-1';
import { trashSettings, trashCollection } from './trash-collection.js?v=20261012-production-1';
import { flattenGuides, normalizeBlocks, normalizeBlockStyles, selectSections, safeWebUrl, normalizeBool, SECTION_KEYS } from './content.js?v=20261012-production-1';
import { applyPropertyContent } from './property-content.js?v=20261012-production-1';

export function propertyTitle(propertyNo, property) {
  return String(property.canonicalName || property.propertyName || `物件No. ${propertyNo}`);
}

// Every content variant the property can select, including base and shared parts.
export function propertyVariantSet(property) {
  return new Set(blockVariantGroups(normalizePropertySections(property, {}).property).flat());
}

// Builds the guide from records shaped as {id, data}. Same rules as the former Firestore loader.
// failed: which collections could not be read ({masters, guides, guidesRaw, blocks, styles}).
export function buildGuide({ propertyNo, property, masters = [], guides = [], guidesRaw = [], blocks = [], styles = [], failed = {} }) {
  const title = propertyTitle(propertyNo, property);
  if (!normalizeBool(property.shiori_enabled)) return { title, sections: {}, unpublished: true };
  if (failed.masters || (failed.guides && failed.guidesRaw && failed.blocks)) {
    throw new Error('案内を読み込めませんでした。通信状況をご確認のうえ、再読み込みしてください。');
  }
  const masterMap = Object.fromEntries(masters.filter(item => (SECTION_KEYS.includes(item.id) || item.id === 'plumbing')).map(item => [item.id, item.data]));
  const contents = flattenGuides(failed.guides ? [] : guides, failed.guidesRaw ? [] : guidesRaw);
  const styleMap = normalizeBlockStyles(failed.styles ? [] : styles);
  const blockList = normalizeBlocks(failed.blocks ? [] : blocks, styleMap);
  const normalized = normalizePropertySections(property, masterMap);
  const policy = propertyPolicy(property);
  const address = String(property.address || property['住所'] || '');
  return { title, propertyNo, policy,
    cancellationFormEnabled: cancellationFormAllowed(property),
    trashCollection: trashCollection(trashSettings(propertyNo, property), address),
    address,
    // Confirm the network operator per property; never infer it from the address or retail contract.
    gasNetworkOperator: property.gas_network_operator === 'osaka_gas_network' ? property.gas_network_operator : '',
    // Optional property photograph only; never substitute an unrelated property photograph.
    photo: safeWebUrl(property.photo_url || property.image_url || property.propertyPhotoUrl || ''),
    sections: applyEquipmentConditions(applyPropertyContent(propertyNo, selectSections(normalized.property, normalized.masters, contents, blockList)), policy),
    partial: Boolean(failed.masters || failed.guides || failed.guidesRaw || failed.blocks) };
}
