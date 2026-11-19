import * as XLSX from 'xlsx';
import {
  AiOrderLineResult,
  FittingInput,
  FittingRecord,
  GatesReferenceInput,
  HazmatStockInput,
} from '../types/fitting';
import { inferFittingCategory } from './fittingClassifier';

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
    'Match Source': r.matchSource,
    Confidence: r.confidence,
    Uncertain: r.uncertain ? 'YES' : 'NO',
    'Uncertainty Reason': r.uncertaintyReason,
    Description: r.fittingDescription,
    'Jachris code': r.jachrisCode,
    'Regular code': r.regularCode,
    'Hazmat / Supplier code': r.supplierItemCode,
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
    'Match Source': r.matchSource,
    Confidence: r.confidence,
    Uncertain: r.uncertain ? 'YES' : 'NO',
    'Uncertainty Reason': r.uncertaintyReason,
    Description: r.fittingDescription,
    'Jachris code': r.jachrisCode,
    'Regular code': r.regularCode,
    'Hazmat / Supplier code': r.supplierItemCode,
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

const HEADER_ALIASES: Record<keyof Omit<FittingInput, 'isSample'>, string[]> = {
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

  const getField = (field: keyof Omit<FittingInput, 'isSample'>): string => {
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
  const wb = XLSX.read(csvText, { type: 'string', raw: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const items: HazmatStockInput[] = [];
  let currentSection = 'HOSE';

  for (const row of rawRows) {
    const stockCode = String(row['Stock code'] ?? '').trim();
    const customerStockCode = String(row['Customer stock code'] ?? '').trim();
    const hazmatCode = String(row['Hazmat code'] ?? '').trim();
    const itemDescription = String(row['Item description'] ?? '').trim();

    if (!stockCode && !customerStockCode && !hazmatCode && !itemDescription) {
      continue;
    }

    // Section divider rows in Hazmat_stock.csv have only Stock code populated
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
