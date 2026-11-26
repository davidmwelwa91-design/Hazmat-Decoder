/**
 * Shared part-code normalization helpers used across decoding, Hazmat stock matching,
 * client stock analysis, Hazmat price lookup, and spreadsheet import/export.
 */

export function normCode(value?: string | null): string {
  return (value || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

export function compactCode(value?: string | null): string {
  return (value || '').trim().toUpperCase().replace(/[\s\-_./°º]+/g, '');
}
