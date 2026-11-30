import { FittingInput, StockItemInput, StockItemRecord, StockMainCategory } from '../types/fitting';
import { inferBestCategoryFromDescription } from './fittingClassifier';
import {
  extractHazmatAttributes,
  HazmatIndex,
  isGenericHazmatLabel,
  matchFittingToHazmatEntry,
} from './hazmatMatcher';
import { isGenericBrandLabel, normalizeBrandName } from './brandNormalization';

const CATALOGUE_ELIGIBLE_MAIN_CATEGORIES = new Set<StockMainCategory>([
  'Hydraulic hoses',
  'Hydraulic fittings and adapters',
  'Hydraulic couplings',
  'Hydraulic accessories',
]);

export function isStockEligibleForFittingsCatalogue(
  item: Pick<StockItemInput, 'mainCategory' | 'itemCode' | 'apn'>
): boolean {
  if (!CATALOGUE_ELIGIBLE_MAIN_CATEGORIES.has(item.mainCategory)) {
    return false;
  }
  const code = item.itemCode.trim();
  const apn = item.apn.trim();
  const hasRealCode = Boolean(code && code.toUpperCase() !== '#REF!');
  return hasRealCode || Boolean(apn);
}

function inferGatesCodeFromStock(item: Pick<StockItemInput, 'apn' | 'brand' | 'description' | 'gatesCode'>): string {
  if (item.gatesCode && item.gatesCode.trim()) return item.gatesCode.trim().slice(0, 80);
  const apn = (item.apn || '').trim();
  if (
    apn &&
    (item.brand.trim().toUpperCase() === 'GATES' ||
      /^(?:\d{1,2}G(?:S|SP|SH|X|H|M|N|C|1|2)|G\d{5}-)/i.test(apn))
  ) {
    return apn.slice(0, 80);
  }
  const desc = (item.description || '').toUpperCase();
  const descMatch = desc.match(
    /\b(\d{1,2}G(?:(?:SH|SP|S|X|H|M|N|C)[A-Z0-9-]{2,20}|[12](?:XH)?)|G\d{5}-[A-Z0-9-]+)\b/
  );
  if (descMatch) {
    return descMatch[1].slice(0, 80);
  }
  return '';
}

function resolveCanonicalCatalogueCategory(item: Pick<
  StockItemInput,
  'mainCategory' | 'subcategory' | 'description' | 'threadType' | 'connectionType' | 'itemCode' | 'apn' | 'gatesCode'
>): string {
  if (item.mainCategory === 'Hydraulic hoses') {
    return 'Hose';
  }

  if (item.mainCategory === 'Hydraulic couplings') {
    return 'Quick coupler';
  }

  const codeBundle = [item.itemCode, item.apn, item.gatesCode].filter(Boolean).join(' ');

  if (item.mainCategory === 'Hydraulic accessories') {
    if (
      item.subcategory === 'Hose connectors' ||
      /\b(FERRULE|COLLAR|CRIMP SLEEVE|CP2M|F06-FERR)\b|\b(?:00)?M034\d{2}-/i.test(`${item.description} ${item.apn}`)
    ) {
      return 'Hose ferrule';
    }
    return inferBestCategoryFromDescription({
      description: item.description,
      threadType: item.threadType,
      connectionType: item.connectionType,
      section: 'HOSE FITTINGS',
      code: codeBundle,
      fallbackCategory: 'Other',
    });
  }

  // Hydraulic fittings and adapters
  return inferBestCategoryFromDescription({
    description: item.description,
    threadType: item.threadType,
    connectionType: item.connectionType,
    section: 'HOSE FITTINGS',
    code: codeBundle,
    fallbackCategory: 'Adapter / plug',
  });
}

export function stockItemToFittingInput(
  item: StockItemRecord | StockItemInput,
  hazmatIndex?: HazmatIndex
): FittingInput {
  const category = resolveCanonicalCatalogueCategory(item);
  const gatesCode = inferGatesCodeFromStock(item);
  const cleanItemCode = item.itemCode.trim().toUpperCase() === '#REF!' ? '' : item.itemCode.trim();
  const apnTrim = (item.apn || '').trim();
  const customerApn = /^(CDG|CJX|HHW|HHS|CAH|CHT|HIT)/i.test(apnTrim) ? apnTrim : '';

  const hazmatMatch = hazmatIndex
    ? matchFittingToHazmatEntry(
        {
          jachrisCode: item.jachrisCode || customerApn || apnTrim,
          regularCode: item.regularCode || apnTrim || cleanItemCode,
          gatesCode,
          supplierItemCode: item.supplierItemCode || apnTrim,
          description: item.description,
          category,
          size: item.size,
          angle: item.angle,
        },
        hazmatIndex
      )
    : null;

  const hazmatAttrs = hazmatMatch ? extractHazmatAttributes(hazmatMatch.entry) : null;
  const matchedCustomerCode =
    hazmatMatch && !isGenericHazmatLabel(hazmatMatch.entry.customerStockCode)
      ? hazmatMatch.entry.customerStockCode.trim()
      : '';

  const jachrisCode = (item.jachrisCode || matchedCustomerCode || customerApn || '')
    .trim()
    .slice(0, 120);
  const inferredRegularApn =
    apnTrim &&
    !customerApn &&
    !isGenericHazmatLabel(apnTrim) &&
    apnTrim.toUpperCase() !== gatesCode.toUpperCase()
      ? apnTrim
      : '';
  const regularCode = (item.regularCode || hazmatMatch?.entry.stockCode || inferredRegularApn || '')
    .trim()
    .slice(0, 120);
  const supplierItemCode = (
    hazmatMatch?.hazmatCode ||
    item.supplierItemCode ||
    apnTrim ||
    cleanItemCode ||
    ''
  )
    .trim()
    .slice(0, 80);

  const normalizedBrand = normalizeBrandName(item.brand);

  const noteParts = [
    'Synced from Stock Catalogue upload',
    cleanItemCode ? `Item Code: ${cleanItemCode}` : '',
    apnTrim ? `APN: ${apnTrim}` : '',
    hazmatMatch ? `Hazmat Ref: ${hazmatMatch.hazmatCode} (${hazmatMatch.matchReason})` : '',
    normalizedBrand && !isGenericBrandLabel(normalizedBrand) ? `Brand: ${normalizedBrand}` : '',
    item.subcategory ? `Stock Subcategory: ${item.subcategory}` : '',
  ].filter(Boolean);

  const baseSize = (item.size || hazmatAttrs?.size || '').trim().slice(0, 60);
  const baseAngle =
    item.mainCategory === 'Hydraulic hoses'
      ? item.angle || 'Not applicable'
      : (item.angle || hazmatAttrs?.angle || '').trim().slice(0, 40);

  return {
    jachrisCode,
    regularCode,
    category,
    description: (item.description || apnTrim || cleanItemCode || 'Hydraulic Stock Item').trim().slice(0, 500),
    size: baseSize,
    angle: baseAngle,
    hoseType: (
      item.hoseType ||
      hazmatAttrs?.hoseType ||
      (item.mainCategory === 'Hydraulic hoses' ? item.subcategory : '')
    )
      .trim()
      .slice(0, 80),
    gatesCode,
    supplierItemCode,
    threadType: (item.threadType || hazmatAttrs?.threadType || '').trim().slice(0, 80),
    connectionType: (item.connectionType || hazmatAttrs?.connectionType || '').trim().slice(0, 80),
    technicalNotes: noteParts.join(' · ').slice(0, 1500),
    isSample: false,
    stockItemCode: cleanItemCode.slice(0, 120),
    mainCategory: item.mainCategory,
    subcategory: item.subcategory.slice(0, 100),
    brand: normalizedBrand.slice(0, 100),
    uom: item.uomCode.slice(0, 40),
    avgMonthlyDemand: item.avgMonthlyDemand,
    averageCost: item.averageCost,
    qtyOnHand: item.qtyOnHand,
    minStock: item.minStock,
    maxStock: item.maxStock,
    binLocation: item.binLocation.slice(0, 60),
    bulkLocation: item.bulkLocation.slice(0, 60),
    fastMoverStatus: item.fastMoverStatus,
    stockAlertStatus: item.stockAlertStatus,
  };
}
