import * as XLSX from 'xlsx';
import {
  FastMoverSettings,
  FastMoverStatus,
  FittingRecord,
  StockAlertStatus,
  StockItemRecord,
  StockMainCategory,
} from '../types/fitting';
import {
  classifyStockItem,
  computeFastMoverStatus,
  computeStockReplenishment,
  makeDeterministicStockDocId,
  parseStockNumber,
} from './stockClassifier';
import { compactCode } from './hazmatMatcher';

export interface RawClientStockRow {
  rowNumber: number;
  primaryCode: string;
  secondaryCode: string;
  description: string;
  brand: string;
  uomCode: string;
  qtyOnHand: number;
  hasMin: boolean;
  minStock: number;
  hasMax: boolean;
  maxStock: number;
  hasDemand: boolean;
  avgMonthlyDemand: number;
  hasCost: boolean;
  averageCost: number;
}

export type ClientMatchSource =
  | 'ITEM_CODE'
  | 'HAZMAT_CODE'
  | 'JACHRIS_CODE'
  | 'GATES_CODE'
  | 'REGULAR_CODE'
  | 'DESCRIPTION'
  | 'UNMATCHED';

export interface ClientStockAnalyzedItem {
  rowId: string;
  clientCode: string;
  clientSecondaryCode: string;
  matchedBy: ClientMatchSource;
  matchedStockId: string;
  matchedFittingId: string;
  matchedHazmatCode: string;
  masterQtyOnHand: number | null;
  clientQtyOnHand: number;
  suggestedRestockQty: number;
  monthsOfCover: number | null;
  estimatedRestockCost: number;
  needsRestocking: boolean;
  /** Ready-to-render StockItemRecord reflecting client's uploaded stock quantities & restock status */
  record: StockItemRecord;
}

export interface ClientStockAnalysisSummary {
  fileName: string;
  uploadedAtIso: string;
  totalRowsParsed: number;
  uniqueItemsCount: number;
  matchedCount: number;
  unmatchedCount: number;
  needsRestockingCount: number;
  criticalCount: number;
  reorderCount: number;
  lowStockCount: number;
  adequateCount: number;
  fastMoversCount: number;
  fastMoversNeedingRestockCount: number;
  totalRecommendedUnits: number;
  totalEstimatedRestockCost: number;
}

export interface ClientStockAnalysisResult {
  summary: ClientStockAnalysisSummary;
  items: ClientStockAnalyzedItem[];
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

const CLIENT_CODE_ALIASES = [
  'item code',
  'itemcode',
  'stock item code',
  'stock code',
  'part no',
  'part number',
  'part#',
  'material',
  'material no',
  'material code',
  'product code',
  'sku',
  'code',
];

const CLIENT_ALT_CODE_ALIASES = [
  'hazmat code',
  'hazmat fitting code',
  'jachris code',
  'gates code',
  'regular code',
  'supplier item code',
  'supplier code',
  'oem code',
  'manufacturer code',
  'alt part no',
  'alternate part number',
  'apn',
];

const CLIENT_DESC_ALIASES = [
  'description',
  'item description',
  'material description',
  'part description',
  'product description',
  'product name',
  'item name',
  'desc',
];

const CLIENT_QTY_ALIASES = [
  'qty on hand',
  'quantity on hand',
  'current stock',
  'current qty',
  'current quantity',
  'client stock',
  'client qty',
  'stock on hand',
  'soh',
  'qoh',
  'on hand',
  'available stock',
  'available qty',
  'available',
  'balance',
  'in stock',
  'qty',
  'quantity',
  'stock',
  'count',
];

const CLIENT_MIN_ALIASES = [
  'min',
  'min stock',
  'minimum stock',
  'minimum',
  'reorder point',
  'reorder level',
  'rop',
];

const CLIENT_MAX_ALIASES = [
  'max',
  'max stock',
  'maximum stock',
  'maximum',
  'par level',
];

const CLIENT_DEMAND_ALIASES = [
  'avg mth deman',
  'avg mth demand',
  'avg monthly demand',
  'average monthly demand',
  'monthly demand',
  'monthly usage',
  'avg usage',
  'demand',
  'usage',
];

const CLIENT_COST_ALIASES = [
  'average cost',
  'avg cost',
  'unit cost',
  'cost',
  'unit price',
  'price',
];

const CLIENT_BRAND_ALIASES = ['brand', 'manufacturer', 'make'];
const CLIENT_UOM_ALIASES = ['uom code', 'uom', 'unit', 'unit of measure'];

function findColIndex(headers: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const idx = headers.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseClientStockWorkbook(wb: XLSX.WorkBook): {
  rows: RawClientStockRow[];
  detectedColumns: string[];
} {
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('The uploaded workbook has no readable sheets.');
  }
  const sheet = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (matrix.length === 0) {
    throw new Error('The uploaded file appears to be empty.');
  }

  // Scan first 15 rows to locate the true header row (handles title/logo rows above table)
  let headerRowIdx = -1;
  let bestScore = 0;

  const scanLimit = Math.min(matrix.length, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = (matrix[r] || []).map(normalizeHeader);
    let score = 0;
    if (findColIndex(row, CLIENT_CODE_ALIASES) !== -1) score += 3;
    if (findColIndex(row, CLIENT_ALT_CODE_ALIASES) !== -1) score += 2;
    if (findColIndex(row, CLIENT_DESC_ALIASES) !== -1) score += 2;
    if (findColIndex(row, CLIENT_QTY_ALIASES) !== -1) score += 3;
    if (findColIndex(row, CLIENT_MIN_ALIASES) !== -1) score += 1;
    if (findColIndex(row, CLIENT_MAX_ALIASES) !== -1) score += 1;
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = r;
    }
  }

  if (headerRowIdx === -1 || bestScore < 3) {
    throw new Error(
      'Could not detect stock columns. Please include at least an Item/Part Code (or Description) column and a Current Stock / Qty On Hand column.'
    );
  }

  const rawHeaders = (matrix[headerRowIdx] || []).map((c) => String(c ?? '').trim());
  const headers = rawHeaders.map(normalizeHeader);

  const codeIdx = findColIndex(headers, CLIENT_CODE_ALIASES);
  const altCodeIdx = findColIndex(headers, CLIENT_ALT_CODE_ALIASES);
  const descIdx = findColIndex(headers, CLIENT_DESC_ALIASES);
  const qtyIdx = findColIndex(headers, CLIENT_QTY_ALIASES);
  const minIdx = findColIndex(headers, CLIENT_MIN_ALIASES);
  const maxIdx = findColIndex(headers, CLIENT_MAX_ALIASES);
  const demandIdx = findColIndex(headers, CLIENT_DEMAND_ALIASES);
  const costIdx = findColIndex(headers, CLIENT_COST_ALIASES);
  const brandIdx = findColIndex(headers, CLIENT_BRAND_ALIASES);
  const uomIdx = findColIndex(headers, CLIENT_UOM_ALIASES);

  if (codeIdx === -1 && altCodeIdx === -1 && descIdx === -1) {
    throw new Error('Missing item identifier column (Item Code, Part No, or Description).');
  }
  if (qtyIdx === -1) {
    throw new Error(
      'Missing stock quantity column (e.g. Qty On Hand, Current Stock, SOH, QOH, or Qty).'
    );
  }

  const getCell = (row: unknown[], idx: number): string =>
    idx >= 0 && idx < row.length && row[idx] != null ? String(row[idx]).trim() : '';

  const rows: RawClientStockRow[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const primaryCode = getCell(row, codeIdx);
    const secondaryCode = getCell(row, altCodeIdx);
    const description = getCell(row, descIdx);
    const qtyStr = getCell(row, qtyIdx);

    if (!primaryCode && !secondaryCode && !description && !qtyStr) continue;
    if (!primaryCode && !secondaryCode && !description) continue;

    const minStr = getCell(row, minIdx);
    const maxStr = getCell(row, maxIdx);
    const demandStr = getCell(row, demandIdx);
    const costStr = getCell(row, costIdx);

    rows.push({
      rowNumber: r + 1,
      primaryCode,
      secondaryCode,
      description,
      brand: getCell(row, brandIdx),
      uomCode: getCell(row, uomIdx),
      qtyOnHand: parseStockNumber(qtyStr),
      hasMin: minIdx !== -1 && minStr !== '',
      minStock: parseStockNumber(minStr),
      hasMax: maxIdx !== -1 && maxStr !== '',
      maxStock: parseStockNumber(maxStr),
      hasDemand: demandIdx !== -1 && demandStr !== '',
      avgMonthlyDemand: parseStockNumber(demandStr),
      hasCost: costIdx !== -1 && costStr !== '',
      averageCost: parseStockNumber(costStr),
    });
  }

  return {
    rows,
    detectedColumns: rawHeaders.filter(Boolean),
  };
}

export async function parseClientStockFile(file: File): Promise<{
  rows: RawClientStockRow[];
  detectedColumns: string[];
}> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const wb = XLSX.read(text, { type: 'string', raw: false });
    return parseClientStockWorkbook(wb);
  }
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  return parseClientStockWorkbook(wb);
}

export function parseClientStockCsvText(csvText: string): {
  rows: RawClientStockRow[];
  detectedColumns: string[];
} {
  const wb = XLSX.read(csvText, { type: 'string', raw: false });
  return parseClientStockWorkbook(wb);
}

function mapFittingCategoryToStockMain(category: string): StockMainCategory {
  const c = category.toLowerCase();
  if (c.includes('hose') && !c.includes('ferrule') && !c.includes('guard') && !c.includes('sleeve')) {
    return 'Hydraulic hoses';
  }
  if (c.includes('coupler') || c.includes('coupling')) return 'Hydraulic couplings';
  if (c.includes('ferrule') || c.includes('collar') || c.includes('o-ring') || c.includes('seal')) {
    return 'Hydraulic accessories';
  }
  if (c.includes('valve') || c.includes('pump') || c.includes('filter')) {
    return 'Hydraulic components';
  }
  if (c && c !== 'other') return 'Hydraulic fittings and adapters';
  return 'Unclassified';
}

export function analyzeClientStockRows(
  fileName: string,
  rows: RawClientStockRow[],
  masterStockItems: StockItemRecord[],
  catalogue: FittingRecord[],
  fastMoverSettings: FastMoverSettings
): ClientStockAnalysisResult {
  // Build fast cross-reference maps from masterStockItems
  const stockById = new Map<string, StockItemRecord>();
  const stockByItemCode = new Map<string, StockItemRecord>();
  const stockByHazmat = new Map<string, StockItemRecord>();
  const stockByJachris = new Map<string, StockItemRecord>();
  const stockByGates = new Map<string, StockItemRecord>();
  const stockByRegular = new Map<string, StockItemRecord>();
  const stockByApn = new Map<string, StockItemRecord>();
  const stockByDesc = new Map<string, StockItemRecord>();

  const registerCode = (map: Map<string, StockItemRecord>, raw: string, item: StockItemRecord) => {
    const clean = (raw || '').trim().toUpperCase();
    if (!clean || clean === '#REF!') return;
    if (!map.has(clean)) map.set(clean, item);
    const comp = compactCode(clean);
    if (comp.length >= 3 && !map.has(comp)) map.set(comp, item);
  };

  for (const s of masterStockItems) {
    stockById.set(s.id, s);
    registerCode(stockByItemCode, s.itemCode, s);
    registerCode(stockByHazmat, s.supplierItemCode, s);
    registerCode(stockByJachris, s.jachrisCode, s);
    registerCode(stockByGates, s.gatesCode, s);
    registerCode(stockByRegular, s.regularCode, s);
    registerCode(stockByApn, s.apn, s);
    const descKey = s.description.trim().toUpperCase().replace(/\s+/g, ' ');
    if (descKey.length >= 6 && !stockByDesc.has(descKey)) {
      stockByDesc.set(descKey, s);
    }
  }

  // Fallback maps from Fittings catalogue
  const fittingByAnyCode = new Map<string, FittingRecord>();
  for (const f of catalogue) {
    if (f.isSample) continue;
    for (const raw of [f.stockItemCode, f.supplierItemCode, f.jachrisCode, f.gatesCode, f.regularCode]) {
      const clean = (raw || '').trim().toUpperCase();
      if (!clean) continue;
      if (!fittingByAnyCode.has(clean)) fittingByAnyCode.set(clean, f);
      const comp = compactCode(clean);
      if (comp.length >= 3 && !fittingByAnyCode.has(comp)) fittingByAnyCode.set(comp, f);
    }
  }

  const lookupStock = (code: string): { stock?: StockItemRecord; source: ClientMatchSource } => {
    const clean = code.trim().toUpperCase();
    if (!clean || clean === '#REF!') return { source: 'UNMATCHED' };
    const comp = compactCode(clean);

    const checkMap = (map: Map<string, StockItemRecord>, src: ClientMatchSource) => {
      const hit = map.get(clean) || (comp.length >= 3 ? map.get(comp) : undefined);
      return hit ? { stock: hit, source: src } : null;
    };

    return (
      checkMap(stockByItemCode, 'ITEM_CODE') ||
      checkMap(stockByHazmat, 'HAZMAT_CODE') ||
      checkMap(stockByJachris, 'JACHRIS_CODE') ||
      checkMap(stockByGates, 'GATES_CODE') ||
      checkMap(stockByRegular, 'REGULAR_CODE') ||
      checkMap(stockByApn, 'HAZMAT_CODE') ||
      { source: 'UNMATCHED' }
    );
  };

  // Group / aggregate duplicate rows referring to the same matched item or client code
  const aggregated = new Map<
    string,
    {
      row: RawClientStockRow;
      matchedStock?: StockItemRecord;
      matchedFitting?: FittingRecord;
      matchedBy: ClientMatchSource;
      qtySum: number;
    }
  >();

  for (const row of rows) {
    let matchedStock: StockItemRecord | undefined;
    let matchedFitting: FittingRecord | undefined;
    let matchedBy: ClientMatchSource = 'UNMATCHED';

    for (const candidate of [row.primaryCode, row.secondaryCode]) {
      if (!candidate) continue;
      const res = lookupStock(candidate);
      if (res.stock) {
        matchedStock = res.stock;
        matchedBy = res.source;
        break;
      }
    }

    if (!matchedStock && row.description) {
      const descKey = row.description.trim().toUpperCase().replace(/\s+/g, ' ');
      const descHit = stockByDesc.get(descKey);
      if (descHit) {
        matchedStock = descHit;
        matchedBy = 'DESCRIPTION';
      }
    }

    if (!matchedStock) {
      for (const candidate of [row.primaryCode, row.secondaryCode]) {
        const clean = candidate.trim().toUpperCase();
        const comp = compactCode(clean);
        const fit = fittingByAnyCode.get(clean) || (comp.length >= 3 ? fittingByAnyCode.get(comp) : undefined);
        if (fit) {
          matchedFitting = fit;
          matchedBy =
            clean === fit.supplierItemCode.trim().toUpperCase()
              ? 'HAZMAT_CODE'
              : clean === fit.jachrisCode.trim().toUpperCase()
              ? 'JACHRIS_CODE'
              : clean === fit.gatesCode.trim().toUpperCase()
              ? 'GATES_CODE'
              : 'REGULAR_CODE';
          // Check if fitting points to a stock item
          if (fit.stockItemCode) {
            const linked = lookupStock(fit.stockItemCode);
            if (linked.stock) matchedStock = linked.stock;
          }
          break;
        }
      }
    }

    const dedupKey = matchedStock
      ? `STK:${matchedStock.id}`
      : matchedFitting
      ? `FIT:${matchedFitting.id}`
      : `RAW:${(row.primaryCode || row.secondaryCode || row.description).trim().toUpperCase()}`;

    const existing = aggregated.get(dedupKey);
    if (existing) {
      existing.qtySum += row.qtyOnHand;
      if (!existing.row.hasMin && row.hasMin) {
        existing.row.hasMin = true;
        existing.row.minStock = row.minStock;
      }
      if (!existing.row.hasMax && row.hasMax) {
        existing.row.hasMax = true;
        existing.row.maxStock = row.maxStock;
      }
      if (!existing.row.hasDemand && row.hasDemand) {
        existing.row.hasDemand = true;
        existing.row.avgMonthlyDemand = row.avgMonthlyDemand;
      }
    } else {
      aggregated.set(dedupKey, {
        row: { ...row },
        matchedStock,
        matchedFitting,
        matchedBy,
        qtySum: row.qtyOnHand,
      });
    }
  }

  const items: ClientStockAnalyzedItem[] = [];
  let matchedCount = 0;
  let unmatchedCount = 0;
  let needsRestockingCount = 0;
  let criticalCount = 0;
  let reorderCount = 0;
  let lowStockCount = 0;
  let adequateCount = 0;
  let fastMoversCount = 0;
  let fastMoversNeedingRestockCount = 0;
  let totalRecommendedUnits = 0;
  let totalEstimatedRestockCost = 0;

  for (const [key, entry] of aggregated.entries()) {
    const { row, matchedStock, matchedFitting, matchedBy, qtySum } = entry;
    const clientQty = Math.round(qtySum * 100) / 100;

    if (matchedStock || matchedFitting) matchedCount++;
    else unmatchedCount++;

    const effectiveMin = row.hasMin ? row.minStock : matchedStock?.minStock ?? matchedFitting?.minStock ?? 0;
    const effectiveMax = row.hasMax ? row.maxStock : matchedStock?.maxStock ?? matchedFitting?.maxStock ?? 0;
    const effectiveDemand = row.hasDemand
      ? row.avgMonthlyDemand
      : matchedStock?.avgMonthlyDemand ?? matchedFitting?.avgMonthlyDemand ?? 0;
    const effectiveCost = row.hasCost
      ? row.averageCost
      : matchedStock?.averageCost ?? matchedFitting?.averageCost ?? 0;

    let mainCategory: StockMainCategory;
    let subcategory: string;
    if (matchedStock) {
      mainCategory = matchedStock.mainCategory;
      subcategory = matchedStock.subcategory;
    } else if (matchedFitting) {
      mainCategory =
        matchedFitting.mainCategory || mapFittingCategoryToStockMain(matchedFitting.category);
      subcategory = matchedFitting.subcategory || matchedFitting.category || 'Unclassified';
    } else {
      const classified = classifyStockItem({
        itemCode: row.primaryCode || row.secondaryCode,
        description: row.description,
        apn: row.secondaryCode,
        uomCode: row.uomCode,
        brand: row.brand,
      });
      mainCategory = classified.mainCategory;
      subcategory = classified.subcategory;
    }

    const fastMoverStatus: FastMoverStatus = computeFastMoverStatus(
      effectiveDemand,
      mainCategory,
      fastMoverSettings
    );
    const replenishment = computeStockReplenishment(
      clientQty,
      effectiveMin,
      effectiveMax,
      effectiveDemand
    );

    const needsRestocking = replenishment.requiresReplenishment;
    let suggestedRestockQty = replenishment.recommendedReplenishment ?? 0;
    if (needsRestocking && suggestedRestockQty === 0) {
      if (effectiveDemand > 0 || effectiveMin > clientQty) {
        const targetQty = Math.max(effectiveMin, Math.ceil(effectiveDemand));
        suggestedRestockQty = Math.max(1, Math.ceil(targetQty - clientQty));
      }
    }

    const monthsOfCover =
      effectiveDemand > 0 ? Math.round((clientQty / effectiveDemand) * 10) / 10 : null;
    const estimatedRestockCost = Math.round(suggestedRestockQty * effectiveCost * 100) / 100;

    if (needsRestocking) needsRestockingCount++;
    if (replenishment.stockAlertStatus === 'CRITICAL') criticalCount++;
    else if (replenishment.stockAlertStatus === 'REORDER') reorderCount++;
    else if (replenishment.stockAlertStatus === 'LOW STOCK') lowStockCount++;
    else if (replenishment.stockAlertStatus === 'ADEQUATE') adequateCount++;

    if (fastMoverStatus === 'FAST MOVER') {
      fastMoversCount++;
      if (needsRestocking) fastMoversNeedingRestockCount++;
    }
    if (needsRestocking && suggestedRestockQty > 0) {
      totalRecommendedUnits += suggestedRestockQty;
      totalEstimatedRestockCost += estimatedRestockCost;
    }

    const displayItemCode =
      matchedStock?.itemCode ||
      matchedFitting?.stockItemCode ||
      row.primaryCode ||
      row.secondaryCode ||
      `ROW-${row.rowNumber}`;

    const matchedHazmatCode =
      matchedStock?.supplierItemCode || matchedFitting?.supplierItemCode || '';

    const record: StockItemRecord = {
      id: matchedStock?.id || makeDeterministicStockDocId(displayItemCode, row.secondaryCode, row.rowNumber),
      itemCode: displayItemCode,
      description:
        matchedStock?.description || matchedFitting?.description || row.description || 'Client stock item',
      apn: '',
      uomCode: row.uomCode || matchedStock?.uomCode || matchedFitting?.uom || '',
      itemTypeCode: matchedStock?.itemTypeCode || '',
      movementTypeCode: matchedStock?.movementTypeCode || '',
      buyerCode: matchedStock?.buyerCode || '',
      brand: row.brand || matchedStock?.brand || matchedFitting?.brand || '',
      conditionCode: matchedStock?.conditionCode || '',
      warehouseCode: matchedStock?.warehouseCode || '',
      avgMonthlyDemand: effectiveDemand,
      averageCost: effectiveCost,
      binLocation: '',
      bulkLocation: matchedStock?.bulkLocation || '',
      minStock: effectiveMin,
      maxStock: effectiveMax,
      qtyOnHand: clientQty,
      mainCategory,
      subcategory,
      classificationConfidence: matchedStock?.classificationConfidence || 'MEDIUM',
      categoryOverridden: matchedStock?.categoryOverridden || false,
      requiresReview: matchedStock?.requiresReview || matchedBy === 'UNMATCHED',
      reviewReason:
        matchedBy === 'UNMATCHED'
          ? 'Not matched in Hazmat master stock catalogue'
          : matchedStock?.reviewReason || '',
      hasMissingInfo: false,
      missingFields: [],
      fastMoverStatus,
      stockAlertStatus: replenishment.stockAlertStatus as StockAlertStatus,
      recommendedReplenishment: replenishment.recommendedReplenishment,
      jachrisCode: matchedStock?.jachrisCode || matchedFitting?.jachrisCode || '',
      regularCode: matchedStock?.regularCode || matchedFitting?.regularCode || '',
      gatesCode: matchedStock?.gatesCode || matchedFitting?.gatesCode || '',
      supplierItemCode: matchedHazmatCode,
      fittingId: matchedStock?.fittingId || matchedFitting?.id || '',
      size: matchedStock?.size || matchedFitting?.size || '',
      angle: matchedStock?.angle || matchedFitting?.angle || '',
      hoseType: matchedStock?.hoseType || matchedFitting?.hoseType || '',
      threadType: matchedStock?.threadType || matchedFitting?.threadType || '',
      connectionType: matchedStock?.connectionType || matchedFitting?.connectionType || '',
      importBatchId: matchedStock?.importBatchId || 'client_upload',
      createdBy: matchedStock?.createdBy || 'client_upload',
    };

    items.push({
      rowId: key,
      clientCode: row.primaryCode || row.secondaryCode,
      clientSecondaryCode: row.secondaryCode,
      matchedBy,
      matchedStockId: matchedStock?.id || '',
      matchedFittingId: matchedStock?.fittingId || matchedFitting?.id || '',
      matchedHazmatCode,
      masterQtyOnHand: matchedStock ? matchedStock.qtyOnHand : null,
      clientQtyOnHand: clientQty,
      suggestedRestockQty,
      monthsOfCover,
      estimatedRestockCost,
      needsRestocking,
      record,
    });
  }

  return {
    summary: {
      fileName,
      uploadedAtIso: new Date().toISOString(),
      totalRowsParsed: rows.length,
      uniqueItemsCount: items.length,
      matchedCount,
      unmatchedCount,
      needsRestockingCount,
      criticalCount,
      reorderCount,
      lowStockCount,
      adequateCount,
      fastMoversCount,
      fastMoversNeedingRestockCount,
      totalRecommendedUnits: Math.round(totalRecommendedUnits * 100) / 100,
      totalEstimatedRestockCost: Math.round(totalEstimatedRestockCost * 100) / 100,
    },
    items,
  };
}
