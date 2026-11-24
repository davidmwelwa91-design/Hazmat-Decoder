import * as XLSX from 'xlsx';
import {
  AiOrderLineResult,
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  GatesReferenceInput,
  HazmatStockInput,
  RawStockSpreadsheetRow,
  StockImportPreviewItem,
  StockImportPreviewResult,
  StockItemInput,
  StockItemRecord,
  StockMainCategory,
} from '../types/fitting';
import { inferFittingCategory } from './fittingClassifier';
import {
  classifyStockItem,
  computeFastMoverStatus,
  computeStockReplenishment,
  DEFAULT_FAST_MOVER_SETTINGS,
  makeDeterministicStockDocId,
  parseStockNumber,
  STOCK_MAIN_CATEGORIES,
} from './stockClassifier';
import {
  extractHazmatAttributes,
  HazmatIndex,
  isGenericHazmatLabel,
  matchFittingToHazmatEntry,
} from './hazmatMatcher';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportFittingsToCsv(fittings: FittingRecord[], filename = 'hazmat_fittings_catalogue.csv') {
  const rows = fittings.map((f) => ({
    'Jachris code': f.jachrisCode,
    'Regular code': f.regularCode,
    Category: f.category,
    Description: f.description,
    Size: f.size,
    Angle: f.angle,
    'Hose type': f.hoseType,
    'Gates code': f.gatesCode,
    'Hazmat / Supplier code': f.supplierItemCode,
    'Thread type': f.threadType,
    'Connection type': f.connectionType,
    'Technical notes': f.technicalNotes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportFittingsToExcel(fittings: FittingRecord[], filename = 'hazmat_fittings_catalogue.xlsx') {
  const rows = fittings.map((f) => ({
    'Jachris code': f.jachrisCode,
    'Regular code': f.regularCode,
    Category: f.category,
    Description: f.description,
    Size: f.size,
    Angle: f.angle,
    'Hose type': f.hoseType,
    'Gates code': f.gatesCode,
    'Hazmat / Supplier code': f.supplierItemCode,
    'Thread type': f.threadType,
    'Connection type': f.connectionType,
    'Technical notes': f.technicalNotes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Fittings');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
}

export function exportAiResultsToCsv(results: AiOrderLineResult[], filename = 'hazmat_decoded_order.csv') {
  const rows = results.map((r) => ({
    Line: r.lineNumber,
    'Original Input': r.originalLine,
    'Extracted Code': r.extractedCode,
    Brand: r.brand || '',
    'Match Source': r.matchSource,
    Confidence: r.confidence,
    Uncertain: r.uncertain ? 'YES' : 'NO',
    'Uncertainty Reason': r.uncertaintyReason,
    Description: r.fittingDescription,
    'Hazmat / Supplier code': r.supplierItemCode,
    'Jachris code': r.jachrisCode,
    'Regular code': r.regularCode,
    'Gates code': r.gatesCode,
    Size: r.size,
    Angle: r.angle,
    'Hose type': r.hoseType,
    'Thread type': r.threadType,
    'Connection type': r.connectionType,
    Notes: r.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportAiResultsToExcel(results: AiOrderLineResult[], filename = 'hazmat_decoded_order.xlsx') {
  const rows = results.map((r) => ({
    Line: r.lineNumber,
    'Original Input': r.originalLine,
    'Extracted Code': r.extractedCode,
    Brand: r.brand || '',
    'Match Source': r.matchSource,
    Confidence: r.confidence,
    Uncertain: r.uncertain ? 'YES' : 'NO',
    'Uncertainty Reason': r.uncertaintyReason,
    Description: r.fittingDescription,
    'Hazmat / Supplier code': r.supplierItemCode,
    'Jachris code': r.jachrisCode,
    'Regular code': r.regularCode,
    'Gates code': r.gatesCode,
    Size: r.size,
    Angle: r.angle,
    'Hose type': r.hoseType,
    'Thread type': r.threadType,
    'Connection type': r.connectionType,
    Notes: r.notes,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Decoded Order');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
}

type CoreFittingImportField =
  | 'jachrisCode'
  | 'regularCode'
  | 'category'
  | 'description'
  | 'size'
  | 'angle'
  | 'hoseType'
  | 'gatesCode'
  | 'supplierItemCode'
  | 'threadType'
  | 'connectionType'
  | 'technicalNotes';

const HEADER_ALIASES: Record<CoreFittingImportField, string[]> = {
  jachrisCode: ['jachriscode', 'jachris', 'jachris code', 'jachris_code', 'code'],
  regularCode: ['regularcode', 'regular', 'regular code', 'regular_code', 'regular fitting code'],
  category: ['category', 'type', 'fitting category'],
  description: ['description', 'fitting description', 'desc', 'name'],
  size: ['size', 'dash size', 'thread size', 'hose size'],
  angle: ['angle', 'bend', 'bend angle'],
  hoseType: ['hosetype', 'hose type', 'hose_type', 'hose', 'hose series'],
  gatesCode: ['gatescode', 'gates code', 'gates_code', 'gates'],
  supplierItemCode: [
    'supplieritemcode',
    'supplier item code',
    'supplier_item_code',
    'supplier code',
    'supplier',
    'hazmat code',
    'hazmatcode',
    'hazmat supplier code',
    'hazmat / supplier code',
  ],
  threadType: ['threadtype', 'thread type', 'thread_type', 'thread', 'thread standard'],
  connectionType: ['connectiontype', 'connection type', 'connection_type', 'connection', 'end type'],
  technicalNotes: ['technicalnotes', 'technical notes', 'technical_notes', 'notes', 'comments'],
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function inferThreadTypeFromRow(
  explicitThread: string,
  category: string,
  description: string,
  gatesCode: string,
  supplierItemCode = ''
): string {
  if (explicitThread) return explicitThread;
  const cat = category.trim().toLowerCase();
  const combined = `${description} ${gatesCode} ${supplierItemCode}`.toUpperCase();

  if (cat === 'jic') return 'JIC 37°';
  if (cat === 'orfs') return 'ORFS';
  if (cat === 'npt') return 'NPT';
  if (cat === 'sae flange (c61)') return 'SAE Code 61';
  if (cat === 'sae flange (c62)') return 'SAE Code 62';
  if (cat.includes('komatsu')) return 'Komatsu metric 30°';
  if (cat === 'bsp') {
    if (combined.includes('BSPT')) return 'BSPT';
    if (combined.includes('BSPP') || combined.includes('FBSPOR') || combined.includes('MBSPP')) return 'BSPP';
    return 'BSP';
  }
  if (cat === 'din') {
    if (combined.includes('DL') || /\b\d{1,2}L\b/.test(combined) || combined.includes('LIGHT')) {
      return 'DIN Light Series';
    }
    if (combined.includes('DS') || /\b\d{1,2}S\b/.test(combined) || combined.includes('HEAVY')) {
      return 'DIN Heavy Series';
    }
    return 'DIN 24° Cone';
  }

  // Infer thread standards for adapters, plugs, caps, bonded seals, and Ermeto items
  const standards: string[] = [];
  if (combined.includes('NPTF') || combined.includes('NPSM') || /\b\d+[MF]P(?:X|90|45|-|$)/.test(combined)) {
    standards.push(combined.includes('NPTF') ? 'NPTF' : 'NPT');
  }
  if (combined.includes('O-RING BOSS') || /\b\d+[MF]B(?:X|90|45|-|$)/.test(combined)) {
    standards.push('SAE ORB');
  }
  if (combined.includes('JIC') || /\b\d+[MF]J(?:X|90|45|-|$)/.test(combined)) {
    standards.push('JIC 37°');
  }
  if (combined.includes('ORFS') || combined.includes('FLAT-FACE') || combined.includes('FFOR')) {
    standards.push('ORFS');
  }
  if (combined.includes('BSPT') || combined.includes('MBSPT')) {
    standards.push('BSPT');
  }
  if (
    combined.includes('BSPP') ||
    combined.includes('BRITISH STANDARD PIPE PARALLEL') ||
    combined.includes('MBSPOR') ||
    combined.includes('MBSPP') ||
    combined.includes('FBSPP') ||
    combined.includes('MBSP') ||
    combined.includes('FBSPX') ||
    combined.includes('BBDS') ||
    combined.includes('BRITISH BONDED')
  ) {
    standards.push('BSPP');
  }
  if (combined.includes('DIN 24') || combined.includes('MDL') || combined.includes('MDH') || combined.includes('FDL') || combined.includes('FDH')) {
    standards.push('DIN 24° Cone');
  } else if (
    combined.includes('METRIC') ||
    combined.includes('MBDS') ||
    /\b\d+MM(?:OR)?(?:-PLUG|-|$)/.test(combined)
  ) {
    standards.push('Metric');
  }
  if (combined.includes('KOBELCO') || /\b\d+MKB\b/.test(combined)) {
    standards.push('Kobelco Metric');
  }
  if (combined.includes('KOMATSU') || /\b\d+[MF]K(?:-|$)/.test(combined)) {
    standards.push('Komatsu 30°');
  }
  if (combined.includes('JAPANESE INDUSTRIAL') || /\b\d+[MF]JIS(?:-|$)/.test(combined)) {
    standards.push('JIS 30°');
  }
  if (combined.includes('ERMETO') || /\b\d+ER(?:T|BS|TSN)/.test(combined)) {
    standards.push('Ermeto');
  }

  return standards.length > 0 ? Array.from(new Set(standards)).join(' / ') : '';
}

function mapRow(rawObj: Record<string, unknown>): FittingInput | null {
  const lowered = new Map<string, string>();
  for (const [k, v] of Object.entries(rawObj)) {
    lowered.set(normalizeHeader(k), v == null ? '' : String(v).trim());
  }

  const getField = (field: CoreFittingImportField): string => {
    const aliases = HEADER_ALIASES[field];
    for (const alias of aliases) {
      const normalizedAlias = normalizeHeader(alias);
      if (lowered.has(normalizedAlias)) {
        return lowered.get(normalizedAlias) || '';
      }
    }
    return '';
  };

  const rawJachris = getField('jachrisCode');
  let jachrisCode = rawJachris;
  let technicalNotes = getField('technicalNotes');

  // Softr AI imports occasionally stored "CODE | FULL ORDER LINE | qty X" in Jachris code
  if (rawJachris.includes('|')) {
    const firstPart = rawJachris.split('|')[0]?.trim() || '';
    if (firstPart) {
      jachrisCode = firstPart;
      if (!technicalNotes.includes(rawJachris)) {
        technicalNotes = technicalNotes
          ? `${technicalNotes} | Order Ref: ${rawJachris}`
          : `Order Ref: ${rawJachris}`;
      }
    }
  }

  const regularCode = getField('regularCode');
  const gatesCode = getField('gatesCode');
  const supplierItemCode = getField('supplierItemCode');

  // Require at least one identifying code
  if (!jachrisCode && !regularCode && !gatesCode && !supplierItemCode) {
    return null;
  }

  const rawCategory = getField('category');
  const description = getField('description');
  const explicitThread = getField('threadType');
  const connectionType = getField('connectionType');
  const category = inferFittingCategory({
    category: rawCategory,
    description,
    threadType: explicitThread,
    connectionType,
    code: [jachrisCode, regularCode, gatesCode, supplierItemCode].filter(Boolean).join(' '),
  });
  const threadType = inferThreadTypeFromRow(
    explicitThread,
    category,
    description,
    gatesCode,
    supplierItemCode
  );

  return {
    jachrisCode,
    regularCode,
    category,
    description,
    size: getField('size'),
    angle: getField('angle'),
    hoseType: getField('hoseType'),
    gatesCode,
    supplierItemCode,
    threadType,
    connectionType: getField('connectionType'),
    technicalNotes,
    isSample: false,
  };
}

function parseRowsFromWorkbook(wb: XLSX.WorkBook): {
  records: FittingInput[];
  totalRows: number;
  skippedInvalid: number;
  detectedColumns: string[];
} {
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Spreadsheet contains no readable worksheets.');
  }
  const sheet = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const detectedColumns = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  const records: FittingInput[] = [];
  let skippedInvalid = 0;

  for (const row of rawRows) {
    const mapped = mapRow(row);
    if (mapped) {
      records.push(mapped);
    } else {
      skippedInvalid++;
    }
  }

  return {
    records,
    totalRows: rawRows.length,
    skippedInvalid,
    detectedColumns,
  };
}

export async function parseCatalogueSpreadsheet(file: File): Promise<{
  records: FittingInput[];
  totalRows: number;
  skippedInvalid: number;
  detectedColumns: string[];
}> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  return parseRowsFromWorkbook(wb);
}

export function parseFittingsCsvText(csvText: string): {
  records: FittingInput[];
  totalRows: number;
  skippedInvalid: number;
  detectedColumns: string[];
} {
  const wb = XLSX.read(csvText, { type: 'string', raw: true });
  return parseRowsFromWorkbook(wb);
}

export function parseHazmatStockCsvText(csvText: string): HazmatStockInput[] {
  // Strip any leading blank/comma-only lines (e.g. STOCK_d02281dd begins with ",,,")
  const lines = csvText.split(/\r?\n/);
  while (lines.length > 0 && /^[,;\s]*$/.test(lines[0])) {
    lines.shift();
  }
  const normalizedCsv = lines.join('\n');
  if (!normalizedCsv.trim()) return [];

  const wb = XLSX.read(normalizedCsv, { type: 'string', raw: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const items: HazmatStockInput[] = [];
  let currentSection = 'HOSE';

  for (const row of rawRows) {
    const lowered = new Map<string, string>();
    for (const [k, v] of Object.entries(row)) {
      lowered.set(normalizeHeader(k), v == null ? '' : String(v).trim());
    }

    const stockCode = lowered.get('stock code') ?? '';
    const customerStockCode = lowered.get('customer stock code') ?? '';
    const hazmatCode = lowered.get('hazmat code') ?? '';
    const itemDescription = lowered.get('item description') ?? '';

    if (!stockCode && !customerStockCode && !hazmatCode && !itemDescription) {
      continue;
    }

    // Section divider rows have only Stock Code populated
    if (stockCode && !customerStockCode && !hazmatCode && !itemDescription) {
      currentSection = stockCode;
      continue;
    }

    if (!stockCode && !customerStockCode && !hazmatCode) {
      continue;
    }

    items.push({
      stockCode,
      customerStockCode,
      hazmatCode,
      itemDescription,
      section: currentSection,
    });
  }

  return items;
}

export function parseGatesCsvText(csvText: string): GatesReferenceInput[] {
  const wb = XLSX.read(csvText, { type: 'string', raw: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const refs: GatesReferenceInput[] = [];
  for (const row of rawRows) {
    const abbreviation = String(row['Abbreviation'] ?? '').trim();
    const number = String(row['Number'] ?? '').trim();
    const description = String(row['Description'] ?? '').trim();
    if (!abbreviation) continue;
    refs.push({ abbreviation, number, description });
  }
  return refs;
}

// --- Hazmat Stock Catalogue Spreadsheet Parser & Exporters ---

const STOCK_HEADER_ALIASES = {
  itemCode: ['item code', 'itemcode', 'stock item code', 'stock code', 'part no'],
  description: ['description', 'item description', 'desc'],
  apn: ['apn', 'alt part no', 'alternate part number', 'manufacturer code'],
  uomCode: ['uom code', 'uom', 'unit of measure'],
  itemTypeCode: ['item type code', 'item type'],
  movementTypeCode: ['movement type code', 'movement type'],
  buyerCode: ['buyer code', 'buyer'],
  brand: ['brand', 'manufacturer', 'make'],
  conditionCode: ['condition code', 'condition'],
  warehouseCode: ['warehouse code', 'warehouse', 'whse'],
  avgMonthlyDemand: ['avg mth deman', 'avg mth demand', 'average monthly demand', 'avg monthly demand', 'monthly demand'],
  averageCost: ['average cost', 'avg cost', 'unit cost', 'cost'],
  binLocation: ['bin location', 'bin', 'bin loc'],
  bulkLocation: ['bulk location', 'bulk loc', 'bulk'],
  minStock: ['min', 'minimum stock', 'min stock', 'minimum'],
  maxStock: ['max', 'maximum stock', 'max stock', 'maximum'],
  qtyOnHand: ['qty on hand', 'quantity on hand', 'qoh', 'on hand'],
};

function getStockCell(lowered: Map<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const key = normalizeHeader(alias);
    if (lowered.has(key)) {
      return (lowered.get(key) || '').trim();
    }
  }
  return '';
}

function parseStockWorkbook(wb: XLSX.WorkBook): {
  rows: RawStockSpreadsheetRow[];
  totalRows: number;
  skippedEmptyRows: number;
} {
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('Stock workbook contains no readable worksheets.');
  }
  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  const rows: RawStockSpreadsheetRow[] = [];
  let skippedEmptyRows = 0;

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const lowered = new Map<string, string>();
    for (const [k, v] of Object.entries(raw)) {
      lowered.set(normalizeHeader(k), v == null ? '' : String(v).trim());
    }

    const itemCode = getStockCell(lowered, STOCK_HEADER_ALIASES.itemCode);
    const description = getStockCell(lowered, STOCK_HEADER_ALIASES.description);
    const apn = getStockCell(lowered, STOCK_HEADER_ALIASES.apn);
    const uomCode = getStockCell(lowered, STOCK_HEADER_ALIASES.uomCode);
    const itemTypeCode = getStockCell(lowered, STOCK_HEADER_ALIASES.itemTypeCode);
    const movementTypeCode = getStockCell(lowered, STOCK_HEADER_ALIASES.movementTypeCode);
    const buyerCode = getStockCell(lowered, STOCK_HEADER_ALIASES.buyerCode);
    const brand = getStockCell(lowered, STOCK_HEADER_ALIASES.brand);
    const conditionCode = getStockCell(lowered, STOCK_HEADER_ALIASES.conditionCode);
    const warehouseCode = getStockCell(lowered, STOCK_HEADER_ALIASES.warehouseCode);
    const avgMonthlyDemand = parseStockNumber(
      getStockCell(lowered, STOCK_HEADER_ALIASES.avgMonthlyDemand)
    );
    const averageCost = parseStockNumber(getStockCell(lowered, STOCK_HEADER_ALIASES.averageCost));
    const binLocation = getStockCell(lowered, STOCK_HEADER_ALIASES.binLocation);
    const bulkLocation = getStockCell(lowered, STOCK_HEADER_ALIASES.bulkLocation);
    const minStock = parseStockNumber(getStockCell(lowered, STOCK_HEADER_ALIASES.minStock));
    const maxStock = parseStockNumber(getStockCell(lowered, STOCK_HEADER_ALIASES.maxStock));
    const qtyOnHand = parseStockNumber(getStockCell(lowered, STOCK_HEADER_ALIASES.qtyOnHand));

    // Skip completely blank trailing lines only
    if (!itemCode && !description && !apn && qtyOnHand === 0 && avgMonthlyDemand === 0) {
      skippedEmptyRows++;
      return;
    }

    const missingFields: string[] = [];
    const rawWarnings: string[] = [];
    if (!itemCode || itemCode.toUpperCase() === '#REF!') {
      missingFields.push('Item Code');
      rawWarnings.push(itemCode ? 'Invalid #REF! Item Code' : 'Missing Item Code');
    }
    if (!description) missingFields.push('Description');
    if (!apn) missingFields.push('APN');
    if (!brand) missingFields.push('Brand');
    if (!binLocation) missingFields.push('Bin Location');
    if (!uomCode) missingFields.push('UOM Code');

    rows.push({
      rowNumber,
      itemCode,
      description,
      apn,
      uomCode,
      itemTypeCode,
      movementTypeCode,
      buyerCode,
      brand,
      conditionCode,
      warehouseCode,
      avgMonthlyDemand,
      averageCost,
      binLocation,
      bulkLocation,
      minStock,
      maxStock,
      qtyOnHand,
      missingFields,
      rawWarnings,
    });
  });

  return {
    rows,
    totalRows: rawRows.length,
    skippedEmptyRows,
  };
}

export async function parseStockSpreadsheet(file: File): Promise<{
  rows: RawStockSpreadsheetRow[];
  totalRows: number;
  skippedEmptyRows: number;
}> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  return parseStockWorkbook(wb);
}

export function parseStockCsvText(csvText: string): {
  rows: RawStockSpreadsheetRow[];
  totalRows: number;
  skippedEmptyRows: number;
} {
  const wb = XLSX.read(csvText, { type: 'string', raw: false });
  return parseStockWorkbook(wb);
}

function compactLookupKey(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function buildStockImportPreview(
  fileName: string,
  parsedRows: RawStockSpreadsheetRow[],
  existingStock: StockItemRecord[],
  existingCatalogue: FittingRecord[],
  fastMoverSettings: Pick<
    FastMoverSettings,
    | 'hoseThreshold'
    | 'fittingComponentThreshold'
    | 'consumablesThreshold'
    | 'consumablesEnabled'
    | 'unclassifiedEnabled'
    | 'categoryRuleOverrides'
  > = DEFAULT_FAST_MOVER_SETTINGS,
  importBatchId = `batch_${Date.now()}`,
  hazmatIndex?: HazmatIndex
): StockImportPreviewResult {
  // Build index of existing stock items by Item Code and by docId
  const existingByItemCode = new Map<string, StockItemRecord>();
  const existingByDocId = new Map<string, StockItemRecord>();
  for (const s of existingStock) {
    existingByDocId.set(s.id, s);
    const codeKey = s.itemCode.trim().toUpperCase();
    if (codeKey && codeKey !== '#REF!') {
      existingByItemCode.set(codeKey, s);
    }
  }

  // Build index of existing Fittings Catalogue records for cross-reference linking
  const fittingByExactCode = new Map<string, FittingRecord>();
  const fittingByCompactCode = new Map<string, FittingRecord>();
  for (const f of existingCatalogue) {
    for (const c of [f.jachrisCode, f.regularCode, f.gatesCode, f.supplierItemCode]) {
      const trimmed = c.trim().toUpperCase();
      if (!trimmed) continue;
      if (!fittingByExactCode.has(trimmed)) fittingByExactCode.set(trimmed, f);
      const comp = compactLookupKey(trimmed);
      if (comp && !fittingByCompactCode.has(comp)) fittingByCompactCode.set(comp, f);
    }
  }

  const seenInFile = new Set<string>();
  const categoryBreakdown = Object.fromEntries(
    STOCK_MAIN_CATEGORIES.map((c) => [c, 0])
  ) as Record<StockMainCategory, number>;

  let toInsertCount = 0;
  let toUpdateCount = 0;
  let duplicateInFileCount = 0;
  let unchangedSkippedCount = 0;
  let requiresReviewCount = 0;
  let missingInfoCount = 0;
  let fastMoversCount = 0;

  const previewItems: StockImportPreviewItem[] = [];

  for (const row of parsedRows) {
    const normalizedCode = row.itemCode.trim().toUpperCase();
    const isRealCode = Boolean(normalizedCode && normalizedCode !== '#REF!');

    if (isRealCode && seenInFile.has(normalizedCode)) {
      duplicateInFileCount++;
      continue;
    }
    if (isRealCode) {
      seenInFile.add(normalizedCode);
    }

    const existing =
      (isRealCode ? existingByItemCode.get(normalizedCode) : undefined) || undefined;

    const docId =
      existing?.id || makeDeterministicStockDocId(row.itemCode, row.apn, row.rowNumber);

    // Match linked FittingRecord if any (via APN or Item Code), without overwriting manual existing codes
    const linkedFitting =
      (row.apn ? fittingByExactCode.get(row.apn.toUpperCase()) : undefined) ||
      (isRealCode ? fittingByExactCode.get(normalizedCode) : undefined) ||
      (row.apn ? fittingByCompactCode.get(compactLookupKey(row.apn)) : undefined) ||
      (isRealCode ? fittingByCompactCode.get(compactLookupKey(row.itemCode)) : undefined);

    const classified = classifyStockItem({
      itemCode: row.itemCode,
      description: row.description,
      apn: row.apn,
      uomCode: row.uomCode,
      itemTypeCode: row.itemTypeCode,
      brand: row.brand,
      binLocation: row.binLocation,
    });

    // Preserve admin-overridden category if already curated!
    const mainCategory = existing?.categoryOverridden
      ? existing.mainCategory
      : classified.mainCategory;
    const subcategory = existing?.categoryOverridden
      ? existing.subcategory
      : classified.subcategory;

    const fastMoverStatus = computeFastMoverStatus(
      row.avgMonthlyDemand,
      mainCategory,
      fastMoverSettings
    );
    const replenishment = computeStockReplenishment(
      row.qtyOnHand,
      row.minStock,
      row.maxStock,
      row.avgMonthlyDemand
    );

    // Resolve authoritative Hazmat Fittings code from STOCK file when available
    const descGatesMatch = row.description
      .toUpperCase()
      .match(/\b(\d{1,2}G(?:SH|SP|S|X|H|M|N|C|1|2)[A-Z0-9-]{2,20}|G\d{5}-[A-Z0-9-]+)\b/);
    const apnGates = /^(?:\d{1,2}G(?:SH|SP|S|X|H|M|N|C|1|2)|G\d{5}-)/i.test(row.apn)
      ? row.apn
      : descGatesMatch?.[1] || '';
    const hazmatMatch = hazmatIndex
      ? matchFittingToHazmatEntry(
          {
            jachrisCode: existing?.jachrisCode || linkedFitting?.jachrisCode || row.apn,
            regularCode: existing?.regularCode || linkedFitting?.regularCode || row.apn || row.itemCode,
            gatesCode: existing?.gatesCode || linkedFitting?.gatesCode || apnGates,
            supplierItemCode: existing?.supplierItemCode || linkedFitting?.supplierItemCode || row.apn,
            description: row.description,
            size: existing?.size || linkedFitting?.size || classified.inferredSize,
            angle: existing?.angle || linkedFitting?.angle || classified.inferredAngle,
          },
          hazmatIndex
        )
      : null;
    const hazmatAttrs = hazmatMatch ? extractHazmatAttributes(hazmatMatch.entry) : null;
    const matchedCust =
      hazmatMatch && !isGenericHazmatLabel(hazmatMatch.entry.customerStockCode)
        ? hazmatMatch.entry.customerStockCode.trim()
        : '';
    const customerApn = /^(CDG|CJX|HHW|HHS|CAH|CHT|HIT)/i.test(row.apn) ? row.apn : '';

    // Preserve manually maintained Jachris / Regular / Gates / Supplier codes (never overwrite with blanks)
    const jachrisCode =
      existing?.jachrisCode || linkedFitting?.jachrisCode || matchedCust || customerApn || '';
    const regularCode =
      existing?.regularCode ||
      linkedFitting?.regularCode ||
      hazmatMatch?.entry.stockCode.trim() ||
      '';
    const gatesCode =
      existing?.gatesCode || linkedFitting?.gatesCode || apnGates || '';
    const supplierItemCode =
      hazmatMatch?.hazmatCode ||
      existing?.supplierItemCode ||
      linkedFitting?.supplierItemCode ||
      row.apn ||
      '';
    const fittingId = existing?.fittingId || linkedFitting?.id || '';

    const record: StockItemInput = {
      itemCode: row.itemCode,
      description: row.description,
      apn: row.apn,
      uomCode: row.uomCode,
      itemTypeCode: row.itemTypeCode,
      movementTypeCode: row.movementTypeCode,
      buyerCode: row.buyerCode,
      brand: row.brand,
      conditionCode: row.conditionCode,
      warehouseCode: row.warehouseCode,
      avgMonthlyDemand: row.avgMonthlyDemand,
      averageCost: row.averageCost,
      binLocation: row.binLocation,
      bulkLocation: row.bulkLocation,
      minStock: row.minStock,
      maxStock: row.maxStock,
      qtyOnHand: row.qtyOnHand,
      mainCategory,
      subcategory,
      classificationConfidence: classified.confidence,
      categoryOverridden: Boolean(existing?.categoryOverridden),
      requiresReview: existing?.categoryOverridden
        ? false
        : classified.requiresReview || row.rawWarnings.length > 0,
      reviewReason: existing?.categoryOverridden
        ? ''
        : classified.reviewReason || row.rawWarnings.join('; '),
      hasMissingInfo: row.missingFields.length > 0,
      missingFields: row.missingFields,
      fastMoverStatus,
      stockAlertStatus: replenishment.stockAlertStatus,
      recommendedReplenishment: replenishment.recommendedReplenishment,
      jachrisCode,
      regularCode,
      gatesCode,
      supplierItemCode,
      fittingId,
      size: existing?.size || linkedFitting?.size || hazmatAttrs?.size || classified.inferredSize,
      angle: existing?.angle || linkedFitting?.angle || hazmatAttrs?.angle || classified.inferredAngle,
      hoseType:
        existing?.hoseType ||
        linkedFitting?.hoseType ||
        hazmatAttrs?.hoseType ||
        classified.inferredHoseType,
      threadType:
        existing?.threadType ||
        linkedFitting?.threadType ||
        hazmatAttrs?.threadType ||
        classified.inferredThreadType,
      connectionType:
        existing?.connectionType ||
        linkedFitting?.connectionType ||
        hazmatAttrs?.connectionType ||
        classified.inferredConnectionType,
      importBatchId,
    };

    categoryBreakdown[mainCategory] = (categoryBreakdown[mainCategory] || 0) + 1;
    if (record.requiresReview) requiresReviewCount++;
    if (record.hasMissingInfo) missingInfoCount++;
    if (record.fastMoverStatus === 'FAST MOVER') fastMoversCount++;

    if (!existing) {
      toInsertCount++;
      previewItems.push({ docId, action: 'INSERT', record });
    } else {
      const hasChanges =
        existing.description !== record.description ||
        existing.apn !== record.apn ||
        existing.uomCode !== record.uomCode ||
        existing.brand !== record.brand ||
        existing.avgMonthlyDemand !== record.avgMonthlyDemand ||
        existing.averageCost !== record.averageCost ||
        existing.binLocation !== record.binLocation ||
        existing.bulkLocation !== record.bulkLocation ||
        existing.minStock !== record.minStock ||
        existing.maxStock !== record.maxStock ||
        existing.qtyOnHand !== record.qtyOnHand ||
        existing.mainCategory !== record.mainCategory ||
        existing.subcategory !== record.subcategory ||
        existing.fastMoverStatus !== record.fastMoverStatus ||
        existing.stockAlertStatus !== record.stockAlertStatus ||
        existing.jachrisCode !== record.jachrisCode ||
        existing.regularCode !== record.regularCode ||
        existing.gatesCode !== record.gatesCode ||
        existing.supplierItemCode !== record.supplierItemCode ||
        existing.fittingId !== record.fittingId;

      if (hasChanges) {
        toUpdateCount++;
        previewItems.push({
          docId,
          action: 'UPDATE',
          record,
          existingDocId: existing.id,
        });
      } else {
        unchangedSkippedCount++;
      }
    }
  }

  return {
    fileName,
    totalRows: parsedRows.length,
    validRows: parsedRows.length - duplicateInFileCount,
    toInsertCount,
    toUpdateCount,
    duplicateInFileCount,
    unchangedSkippedCount,
    requiresReviewCount,
    missingInfoCount,
    fastMoversCount,
    categoryBreakdown,
    previewItems,
  };
}

export interface StockExportOptions {
  includePrices?: boolean;
  includeFastMoverStatus?: boolean;
}

function stockItemsToExportRows(
  items: StockItemRecord[],
  options: StockExportOptions = {}
) {
  const includePrices = options.includePrices !== false;
  const includeFastMoverStatus = options.includeFastMoverStatus !== false;
  return items.map((s) => {
    const row: Record<string, string | number> = {
      'Stock Item Code': s.itemCode,
      'Jachris Code': s.jachrisCode,
      'Regular Code': s.regularCode,
      'Gates Code': s.gatesCode,
      'Supplier Item Code': s.supplierItemCode,
      APN: s.apn,
      Description: s.description,
      Category: s.mainCategory,
      Subcategory: s.subcategory,
      Size: s.size,
      Angle: s.angle,
      'Hose Type': s.hoseType,
      Brand: s.brand,
      UOM: s.uomCode,
      'Average Monthly Demand': s.avgMonthlyDemand,
    };
    if (includePrices) {
      row['Average Cost'] = s.averageCost;
    }
    row['Quantity on Hand'] = s.qtyOnHand;
    row['Minimum Stock'] = s.minStock;
    row['Maximum Stock'] = s.maxStock;
    row['Recommended Replenishment'] = s.recommendedReplenishment ?? '';
    row['Bin Location'] = s.binLocation;
    row['Bulk Location'] = s.bulkLocation;
    if (includeFastMoverStatus) {
      row['Fast Mover Status'] = s.fastMoverStatus;
    }
    row['Stock Alert Status'] = s.stockAlertStatus;
    row['Warehouse Code'] = s.warehouseCode;
    return row;
  });
}

function fastMoversToExportRows(items: StockItemRecord[]) {
  return items.map((s) => ({
    'Stock Item Code': s.itemCode,
    'Hazmat Code': s.supplierItemCode,
    'Jachris Code': s.jachrisCode,
    'Regular Code': s.regularCode,
    'Gates Code': s.gatesCode,
    Description: s.description,
    Category: s.mainCategory,
    Subcategory: s.subcategory,
    Size: s.size,
    Angle: s.angle,
    'Hose Type': s.hoseType,
    Brand: s.brand,
    UOM: s.uomCode,
    'Average Monthly Demand': s.avgMonthlyDemand,
    'Average Cost': s.averageCost,
    'Quantity on Hand': s.qtyOnHand,
    'Minimum Stock': s.minStock,
    'Maximum Stock': s.maxStock,
    'Recommended Replenishment': s.recommendedReplenishment ?? '',
    'Fast Mover Status': s.fastMoverStatus,
    'Stock Alert Status': s.stockAlertStatus,
  }));
}

export function exportFastMoversToCsv(
  items: StockItemRecord[],
  filename = 'hazmat_fast_movers.csv'
) {
  const fastMovers = items
    .filter((i) => i.fastMoverStatus === 'FAST MOVER')
    .sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand);
  const ws = XLSX.utils.json_to_sheet(fastMoversToExportRows(fastMovers));
  const csv = XLSX.utils.sheet_to_csv(ws);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportFastMoversToExcel(
  items: StockItemRecord[],
  filename = 'hazmat_fast_movers.xlsx'
) {
  const fastMovers = items
    .filter((i) => i.fastMoverStatus === 'FAST MOVER')
    .sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand);
  const hoses = fastMovers.filter((i) => i.mainCategory === 'Hydraulic hoses');
  const fittingsAndComponents = fastMovers.filter(
    (i) => i.mainCategory !== 'Hydraulic hoses'
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(fastMoversToExportRows(fastMovers)),
    'All Fast Movers'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(fastMoversToExportRows(hoses)),
    'Fast Moving Hoses'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(fastMoversToExportRows(fittingsAndComponents)),
    'Fittings & Components'
  );
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
}

export interface ClientRestockExportRowInput {
  clientCode: string;
  matchedHazmatCode: string;
  matchedBy: string;
  clientQtyOnHand: number;
  suggestedRestockQty: number;
  monthsOfCover: number | null;
  estimatedRestockCost: number;
  needsRestocking: boolean;
  record: StockItemRecord;
}

function clientRestockToExportRows(items: ClientRestockExportRowInput[]) {
  return items.map((entry) => {
    const s = entry.record;
    return {
      'Item Code': s.itemCode,
      'Client Uploaded Code': entry.clientCode,
      'Hazmat Code': entry.matchedHazmatCode || s.supplierItemCode,
      'Jachris Code': s.jachrisCode,
      'Gates Code': s.gatesCode,
      Description: s.description,
      Category: s.mainCategory,
      Subcategory: s.subcategory,
      Brand: s.brand,
      UOM: s.uomCode,
      'Client Qty On Hand': entry.clientQtyOnHand,
      'Minimum Stock': s.minStock,
      'Maximum Stock': s.maxStock,
      'Avg Monthly Demand': s.avgMonthlyDemand,
      'Months of Cover': entry.monthsOfCover ?? '',
      'Recommended Restock Qty': entry.suggestedRestockQty > 0 ? entry.suggestedRestockQty : 0,
      'Average Cost': s.averageCost,
      'Est. Restock Cost': entry.estimatedRestockCost,
      'Fast Mover Status': s.fastMoverStatus,
      'Stock Alert Status': s.stockAlertStatus,
      'Needs Restocking': entry.needsRestocking ? 'YES' : 'NO',
      'Match Source': entry.matchedBy,
    };
  });
}

export function exportClientRestockReportToCsv(
  items: ClientRestockExportRowInput[],
  filename = 'client_stock_restock_report.csv'
) {
  const sorted = [...items].sort((a, b) => {
    if (a.needsRestocking !== b.needsRestocking) return a.needsRestocking ? -1 : 1;
    return b.record.avgMonthlyDemand - a.record.avgMonthlyDemand;
  });
  const ws = XLSX.utils.json_to_sheet(clientRestockToExportRows(sorted));
  const csv = XLSX.utils.sheet_to_csv(ws);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportClientRestockReportToExcel(
  items: ClientRestockExportRowInput[],
  filename = 'client_stock_restock_report.xlsx'
) {
  const sorted = [...items].sort((a, b) => {
    if (a.needsRestocking !== b.needsRestocking) return a.needsRestocking ? -1 : 1;
    return b.record.avgMonthlyDemand - a.record.avgMonthlyDemand;
  });
  const restockOnly = sorted.filter((i) => i.needsRestocking);
  const fastMoversRestock = restockOnly.filter((i) => i.record.fastMoverStatus === 'FAST MOVER');

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(clientRestockToExportRows(restockOnly)),
    'Needs Restocking'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(clientRestockToExportRows(fastMoversRestock)),
    'Fast Movers Restock'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(clientRestockToExportRows(sorted)),
    'All Client Stock'
  );
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
}

export function exportStockCatalogueToCsv(
  items: StockItemRecord[],
  filename = 'hazmat_complete_stock_catalogue.csv',
  options: StockExportOptions = {}
) {
  const ws = XLSX.utils.json_to_sheet(stockItemsToExportRows(items, options));
  const csv = XLSX.utils.sheet_to_csv(ws);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportStockCatalogueToExcel(
  items: StockItemRecord[],
  filename = 'hazmat_complete_stock_catalogue.xlsx',
  options: StockExportOptions = {}
) {
  const ws = XLSX.utils.json_to_sheet(stockItemsToExportRows(items, options));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Stock Catalogue');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename
  );
}

