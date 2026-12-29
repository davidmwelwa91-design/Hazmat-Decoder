/**
 * Canonical brand normalization & validation utilities used across catalogues,
 * stock imports, Firestore migrations, and UI brand filters.
 */

export const CANONICAL_BRANDS = [
  'Fluiconnecto',
  'Parker',
  'Alfagomma',
  'Caterpillar (CAT)',
  'Komatsu',
  'Gates',
  'Aeroquip',
  'Manuli',
  'Eaton / Weatherhead',
  'Intertraco',
  'HAW',
  'UMETA',
  'The Nipple Shop',
  'Hazmat',
] as const;

export type CanonicalBrand = (typeof CANONICAL_BRANDS)[number];

const CANONICAL_BRAND_MAP = new Map<string, string>([
  ['FLUICONNECT', 'Fluiconnecto'],
  ['FLUICONNECTO', 'Fluiconnecto'],
  ['PARKER', 'Parker'],
  ['PARKER HANNIFIN', 'Parker'],
  ['PARKER-HANNIFIN', 'Parker'],
  ['PARKER EO', 'Parker'],
  ['PARKER / ERMETO', 'Parker'],
  ['ERMETO', 'Parker'],
  ['ALFAGOMMA', 'Alfagomma'],
  ['CAT', 'Caterpillar (CAT)'],
  ['CATERPILLAR', 'Caterpillar (CAT)'],
  ['CATERPILLAR (CAT)', 'Caterpillar (CAT)'],
  ['CAT OEM', 'Caterpillar (CAT)'],
  ['KOMATSU', 'Komatsu'],
  ['KOMATSU OEM', 'Komatsu'],
  ['GATES', 'Gates'],
  ['AEROQUIP', 'Aeroquip'],
  ['AEROQUIP / DANFOSS', 'Aeroquip'],
  ['DANFOSS / AEROQUIP', 'Aeroquip'],
  ['MANULI', 'Manuli'],
  ['EATON', 'Eaton / Weatherhead'],
  ['WEATHERHEAD', 'Eaton / Weatherhead'],
  ['EATON / WEATHERHEAD', 'Eaton / Weatherhead'],
  ['EATON/WEATHERHEAD', 'Eaton / Weatherhead'],
  ['INTERTRACO', 'Intertraco'],
  ['HAW', 'HAW'],
  ['UMETA', 'UMETA'],
  ['THE NIPPLE SHOP', 'The Nipple Shop'],
  ['NIPPLE SHOP', 'The Nipple Shop'],
  ['HARRISON LUBRICATION', 'The Nipple Shop'],
  ['HAZMAT', 'Hazmat'],
]);

const GENERIC_BRAND_LABELS = new Set([
  '',
  'UNSPECIFIED',
  'GENERIC',
  'GENERIC/AFTER MARKET',
  'GENERIC / AFTERMARKET',
  'AFTERMARKET',
  'AFTER MARKET',
  'UNKNOWN',
  'NONE',
  'N/A',
]);

export function isGenericBrandLabel(raw?: string | null): boolean {
  const up = (raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  return GENERIC_BRAND_LABELS.has(up);
}

/**
 * Normalizes known manufacturer/supplier brand names into canonical display values
 * so brand category filters never split across casing or truncated ERP strings
 * (e.g. "CATERPILLAR" -> "Caterpillar (CAT)", "FLUICONNECT" -> "Fluiconnecto").
 * Unknown real vendor names (e.g. "MEGA", "SANDVIK") are preserved cleanly.
 */
export function normalizeBrandName(raw?: string | null): string {
  const trimmed = (raw || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const up = trimmed.toUpperCase();
  const mapped = CANONICAL_BRAND_MAP.get(up);
  if (mapped) return mapped;
  return trimmed;
}
