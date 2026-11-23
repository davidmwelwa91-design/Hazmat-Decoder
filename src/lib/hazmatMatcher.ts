import { FittingInput, FittingRecord, HazmatStockInput } from '../types/fitting';
import { inferBestCategoryFromDescription, inferFittingCategory } from './fittingClassifier';

const GENERIC_HAZMAT_LABELS = new Set([
  'JICSAREREDUCER',
  'JICSAEREDUCER',
  'DOUBTWASHERS',
  'SPECIALCOLLARS',
  'SPRINGGUARD',
  'SLEEVENYLON',
  '12"',
  '34"',
  '1"',
  '12',
  '34',
  '1',
]);

export function isGenericHazmatLabel(value?: string): boolean {
  const raw = (value || '').trim().toUpperCase();
  if (!raw) return false;
  if (
    raw === 'JIC/SAE REDUCER' ||
    raw === 'DOUBT WASHERS' ||
    raw === 'SPECIAL COLLARS' ||
    raw === 'SPRING GUARD' ||
    raw === 'SLEEVE NYLON' ||
    raw === '1/2"' ||
    raw === '3/4"' ||
    raw === '1"'
  ) {
    return true;
  }
  return GENERIC_HAZMAT_LABELS.has(raw.replace(/[\s\-_./]/g, ''));
}

/**
 * Verified rows and enrichments from Hazmat_Stock_6ffdfec3.pdf (38 pages)
 * that are missing or incomplete in Hazmat_stock_8873d804.csv.
 */
export const HAZMAT_PDF_ADDITIONS: HazmatStockInput[] = [
  // Page 27 (BUFFER STOCK - Fire Sleeves & Guards: S-B100-17MM through 60MM)
  ...['17MM', '20MM', '23MM', '25MM', '27MM', '31MM', '36MM', '40MM', '44MM', '47MM', '53MM', '55MM', '60MM'].map(
    (mm) => ({
      stockCode: `S-B100-${mm}`,
      customerStockCode: 'SLEEVE NYLON',
      hazmatCode: `S-B100-${mm}`,
      itemDescription: `SLEEVE NYLON (${mm.toLowerCase()})`,
      section: 'FIRE SLEEVES AND GAURDS',
    })
  ),
  // Page 36 (BUFFER STOCK customer code enrichments)
  {
    stockCode: 'WC3309X08X04',
    customerStockCode: 'CJXMAONSS13013',
    hazmatCode: 'WC3309X08X04',
    itemDescription: 'ADAPTORS',
    section: 'ADAPTORS & COLLARS',
  },
  {
    stockCode: 'WC3309X12X08',
    customerStockCode: 'CJXMAONSS19019',
    hazmatCode: 'WC3309X12X08',
    itemDescription: 'ADAPTORS',
    section: 'ADAPTORS & COLLARS',
  },
  // Page 37 (BUFFER STOCK additions)
  {
    stockCode: 'G12L',
    customerStockCode: 'CJXMSFSMR12L10',
    hazmatCode: 'G1210L',
    itemDescription: 'METRIC ADAPTORS',
    section: 'METRIC FITTINGS',
  },
  {
    stockCode: 'METFM2424',
    customerStockCode: 'CDGMDFHSH20036',
    hazmatCode: 'METM2424',
    itemDescription: 'Female Metric Fittings',
    section: 'METRIC FITTINGS',
  },
];

const DASH_SIZE_MAP: Record<string, string> = {
  '02': '-02 (1/8")',
  '03': '-03 (3/16")',
  '04': '-04 (1/4")',
  '05': '-05 (5/16")',
  '06': '-06 (3/8")',
  '08': '-08 (1/2")',
  '10': '-10 (5/8")',
  '12': '-12 (3/4")',
  '14': '-14 (7/8")',
  '16': '-16 (1")',
  '20': '-20 (1-1/4")',
  '24': '-24 (1-1/2")',
  '32': '-32 (2")',
  '40': '-40 (2-1/2")',
  '48': '-48 (3")',
};

export function compactCode(value?: string): string {
  return (value || '').trim().toUpperCase().replace(/[\s\-_./]/g, '');
}

export function normCode(value?: string): string {
  return (value || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

/**
 * Merges parsed STOCK_d02281dd items with verified PDF-only additions,
 * ensuring every entry has a valid Hazmat code name.
 */
export function buildHazmatMasterList(csvItems: HazmatStockInput[]): HazmatStockInput[] {
  const map = new Map<string, HazmatStockInput>();

  const upsert = (raw: HazmatStockInput) => {
    const stockCode = raw.stockCode.trim();
    const customerStockCode = raw.customerStockCode.trim();
    // Ensure S-B100-66MM and blank hazmatCode rows keep their Hazmat stock name
    let hazmatCode = raw.hazmatCode.trim() || stockCode;
    // Fix CSV typo where 4SP32 had Hazmat code "4SP232"
    if (stockCode.toUpperCase() === '4SP32' && hazmatCode.toUpperCase() === '4SP232') {
      hazmatCode = '4SP32';
    }
    const itemDescription = raw.itemDescription.trim();
    const section = raw.section.trim() || 'HOSE';

    if (!stockCode && !customerStockCode && !hazmatCode) return;

    const isClaw = stockCode.toUpperCase().startsWith('CLAW');
    const key = [
      stockCode.toUpperCase(),
      hazmatCode.toUpperCase(),
      customerStockCode.toUpperCase(),
      isClaw ? itemDescription.toUpperCase() : '',
    ].join('|');
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        stockCode,
        customerStockCode,
        hazmatCode,
        itemDescription,
        section,
      });
    } else {
      map.set(key, {
        stockCode: existing.stockCode || stockCode,
        customerStockCode: existing.customerStockCode || customerStockCode,
        hazmatCode: existing.hazmatCode || hazmatCode,
        itemDescription: existing.itemDescription || itemDescription,
        section: existing.section || section,
      });
    }
  };

  for (const item of csvItems) {
    upsert(item);
  }
  for (const extra of HAZMAT_PDF_ADDITIONS) {
    // Also enrich matching stockCode row if customerStockCode was blank in CSV
    const existingEntry = Array.from(map.values()).find(
      (e) =>
        compactCode(e.stockCode) === compactCode(extra.stockCode) &&
        (!e.customerStockCode || e.customerStockCode === extra.customerStockCode)
    );
    if (existingEntry) {
      if (!existingEntry.customerStockCode && extra.customerStockCode) {
        existingEntry.customerStockCode = extra.customerStockCode;
      }
      if (!existingEntry.hazmatCode && extra.hazmatCode) {
        existingEntry.hazmatCode = extra.hazmatCode;
      }
    } else {
      upsert(extra);
    }
  }

  return Array.from(map.values());
}

/**
 * Extracts hose type, size, angle, and thread metadata from a Hazmat PDF/CSV entry.
 */
export function extractHazmatAttributes(item: {
  stockCode: string;
  customerStockCode: string;
  hazmatCode: string;
  itemDescription: string;
  section: string;
}): {
  hoseType: string;
  size: string;
  angle: string;
  threadType: string;
  connectionType: string;
} {
  const code = (item.hazmatCode || item.stockCode || '').trim().toUpperCase();
  const stock = (item.stockCode || '').trim().toUpperCase();
  const desc = (item.itemDescription || '').toUpperCase();
  const sec = (item.section || '').toUpperCase();
  const combined = `${code} ${stock} ${desc}`;

  let hoseType = '';
  let size = '';
  let angle = '';
  let threadType = '';
  let connectionType = '';

  // Hose types (matching Hazmat PDF hose families)
  if (combined.includes('R2AT') && (combined.includes('HT') || combined.includes('HIGH'))) {
    hoseType = '2-Wire High/Low Temp (R2AT HT)';
  } else if (combined.includes('R2AT') || combined.includes('2SN')) {
    hoseType = '2-Wire (SAE 100R2AT / 2SN)';
  } else if (combined.includes('R1AT') || combined.includes('1SN')) {
    hoseType = '1-Wire (SAE 100R1AT / 1SN)';
  } else if (combined.includes('4SP')) {
    hoseType = '4-Spiral (4SP)';
  } else if (combined.includes('4SH')) {
    hoseType = '4-Spiral (4SH)';
  } else if (combined.includes('4ST')) {
    hoseType = '4-Spiral (4ST+)';
  } else if (combined.includes('R15')) {
    hoseType = '6-Spiral (SAE 100R15)';
  } else if (/^R8[-\s]/.test(code) || combined.includes('NON CONDUCT')) {
    hoseType = 'Non-Conductive (SAE 100R8)';
  } else if (/^R4[-\s]/.test(code) || combined.includes('SUCTION')) {
    hoseType = 'Suction (SAE 100R4)';
  } else if (/^GST\d/.test(code) || combined.includes('SOLVENT')) {
    hoseType = 'GP / Solvent (GST)';
  } else if (code.startsWith('XC2') || code.startsWith('XC-')) {
    hoseType = 'Flame Resistant (XC2)';
  } else if (code.startsWith('PTFE') || combined.includes('TEFLON')) {
    hoseType = 'PTFE Teflon';
  } else if (code.startsWith('NWA') || combined.includes('FUEL HOSE')) {
    hoseType = 'Fuel Hose';
  } else if (code.startsWith('AK04GOR') || combined.includes('MINIMESS')) {
    hoseType = 'Minimess Hose';
  }

  // Size extraction for hoses and standard coded fittings
  const isHoseRow = Boolean(hoseType) || sec === 'HOSE';
  const isGaugeOrGuard =
    code.startsWith('PGRE') ||
    code.startsWith('SGX') ||
    code.startsWith('S-B100') ||
    desc.includes('GAUGE') ||
    desc.includes('GUAGE');

  if (isHoseRow) {
    const hoseDash =
      code.match(/(?:R2AT|R1AT|4SP|4SH|4ST|R15|GST|R8-|R4-|XC2\s*-\s*|XC-|PTFESW10)(\d{2})/) ||
      stock.match(/(?:R2AT|R1AT|4SP|4SH|4ST|R15|GST|R8-|R4-|XC2\s*-\s*|XC-)(\d{2})/);
    if (hoseDash && DASH_SIZE_MAP[hoseDash[1]]) {
      size = DASH_SIZE_MAP[hoseDash[1]];
    }
  } else if (!isGaugeOrGuard) {
    const pairMatch =
      code.match(/(?:BSPF|BSPM|JICF|JICM|ORFSF|ORFSM|ORSAE|FL3|FL6|FL9)(?:45|90)?-?(\d{2})-?(\d{2})/) ||
      code.match(/(?:WC5015|WTF5506|WTF5705|WTF5706|WTF5707)X(\d{2})X(\d{2})/);
    const singleMatch =
      code.match(/(?:D560000|D220000|D200000|D660022|D770000|WC5129X|WC5229X|WC5325X)-?(\d{2})/) ||
      code.match(/(?:METF|METM)(?:45|90)?(\d{2})[LS](\d{2})/);
    if (pairMatch) {
      const a = pairMatch[1];
      const b = pairMatch[2];
      size = a === b ? DASH_SIZE_MAP[a] || `-${a}` : `-${a} × -${b}`;
    } else if (singleMatch) {
      if (singleMatch[2] && DASH_SIZE_MAP[singleMatch[2]]) {
        size = `${singleMatch[1]}mm × ${DASH_SIZE_MAP[singleMatch[2]]}`;
      } else if (DASH_SIZE_MAP[singleMatch[1]]) {
        size = DASH_SIZE_MAP[singleMatch[1]];
      }
    }
  }

  // Angle extraction for fittings
  if (!isHoseRow && !isGaugeOrGuard) {
    if (/(?:45\d{2}|45L|45S)/.test(code) || desc.includes('45')) {
      angle = '45°';
    } else if (/(?:90\d{2}|90L|90S|WTF5506)/.test(code) || desc.includes('90') || desc.includes('ELBOW')) {
      angle = '90°';
    } else if (
      /^(BSPF|BSPM|JICF|JICM|ORFSF|ORFSM|METF|METM|FL3|FL6|FL9|WC5015|WC5325)/.test(code)
    ) {
      angle = 'Straight';
    }
  }

  // Thread / connection extraction
  if (code.startsWith('FL3')) {
    threadType = 'SAE Code 61';
    connectionType = '4-Bolt Flange';
  } else if (code.startsWith('FL6') || code.startsWith('FL9')) {
    threadType = 'SAE Code 62';
    connectionType = '4-Bolt Heavy Flange';
  } else if (code.startsWith('BSPF')) {
    threadType = 'BSPP';
    connectionType = 'Female Swivel';
  } else if (code.startsWith('BSPM')) {
    threadType = 'BSP';
    connectionType = 'Male Rigid';
  } else if (code.startsWith('JICF')) {
    threadType = 'JIC 37°';
    connectionType = 'Female Swivel';
  } else if (code.startsWith('JICM')) {
    threadType = 'JIC 37°';
    connectionType = 'Male Flare';
  } else if (/^WC5015/.test(code)) {
    threadType = 'JIC 37°';
    connectionType = 'Male / Female JIC Union';
  } else if (/^WC5129/.test(code)) {
    threadType = 'JIC 37°';
    connectionType = 'Female JIC Cap';
  } else if (/^WC5229/.test(code)) {
    threadType = 'JIC 37°';
    connectionType = 'Male JIC Plug';
  } else if (/^WC5325/.test(code)) {
    threadType = 'JIC 37°';
    connectionType = 'Male JIC Bulkhead';
  } else if (/^WTF5506/.test(code)) {
    threadType = 'JIC 37°';
    connectionType = 'Male / Female JIC Elbow';
  } else if (/^WTF570[567]/.test(code)) {
    threadType = 'JIC 37°';
    connectionType = 'JIC Tee';
  } else if (code.startsWith('ORFSF') || code.startsWith('ORSAE')) {
    threadType = 'ORFS';
    connectionType = 'Female Swivel';
  } else if (code.startsWith('ORFSM')) {
    threadType = 'ORFS';
    connectionType = 'Male ORFS';
  } else if (code.startsWith('METF')) {
    threadType = /\d{2}S/.test(code) ? 'DIN Heavy Series' : 'DIN Light Series';
    connectionType = 'Female 24° Cone O-Ring';
  } else if (code.startsWith('METM')) {
    threadType = /\d{2}S/.test(code) ? 'DIN Heavy Series' : 'DIN Light Series';
    connectionType = 'Male 24° Cone';
  } else if (code.startsWith('KOMF')) {
    threadType = 'Komatsu metric 30°';
    connectionType = 'Female Komatsu 30° Flare';
  } else if (code.startsWith('KWBB')) {
    threadType = 'JIC 37° / SAE';
    connectionType = 'JIC / SAE Reducer';
  } else if (code.startsWith('NPTM')) {
    threadType = 'NPT';
    connectionType = 'Male NPT Pipe';
  } else if (code.startsWith('CLAW')) {
    connectionType = desc.includes('FEMALE') ? 'Female Claw Coupler' : 'Male Claw Coupler';
  } else if (
    desc.includes('COLLAR') ||
    code.includes('LAROX') ||
    /^(D560000|D220000|D200000|D660022|D770000|DIBT|D1BT)/.test(code)
  ) {
    connectionType = desc.includes('ADAPTOR') ? 'NPT / BSP Adapter' : 'Hose Ferrule / Interlock Collar';
  } else if (desc.includes('BALL VAL') || /^(BKHR|HPBV|LPBV)/.test(code)) {
    connectionType = 'Hydraulic Ball Valve';
  } else if (desc.includes('SPRING GUARD') || desc.includes('SPIRAL GUARD') || code.startsWith('SGX')) {
    connectionType = 'Hose Protection Guard';
  } else if (desc.includes('DOUBT WASHER') || code.startsWith('LWB')) {
    connectionType = 'Dowty / Bonded Seal Washer';
  } else if (desc.includes('GAUGE') || code.startsWith('PGRE')) {
    connectionType = 'Pressure Gauge';
  }

  return { hoseType, size, angle, threadType, connectionType };
}

export interface HazmatIndex {
  list: HazmatStockInput[];
  byCust: Map<string, HazmatStockInput[]>;
  byCode: Map<string, HazmatStockInput[]>;
}

export function createHazmatIndex(masterList: HazmatStockInput[]): HazmatIndex {
  const byCust = new Map<string, HazmatStockInput[]>();
  const byCode = new Map<string, HazmatStockInput[]>();

  const pushMap = (map: Map<string, HazmatStockInput[]>, key: string, item: HazmatStockInput) => {
    if (!key) return;
    const arr = map.get(key);
    if (arr) {
      if (!arr.includes(item)) arr.push(item);
    } else {
      map.set(key, [item]);
    }
  };

  for (const item of masterList) {
    pushMap(byCust, compactCode(item.customerStockCode), item);
    pushMap(byCode, compactCode(item.hazmatCode), item);
    pushMap(byCode, compactCode(item.stockCode), item);

    // Also index base code before parenthetical annotations e.g. 'R4-48 (3")' -> 'R448'
    for (const raw of [item.hazmatCode, item.stockCode]) {
      if (raw && raw.includes('(')) {
        const base = raw.split('(')[0].trim();
        pushMap(byCode, compactCode(base), item);
      }
    }
  }

  return { list: masterList, byCust, byCode };
}

function pickBestCandidate(
  candidates: HazmatStockInput[],
  fitting: {
    jachrisCode?: string;
    regularCode?: string;
    gatesCode?: string;
    description?: string;
    size?: string;
    angle?: string;
  }
): HazmatStockInput {
  if (candidates.length === 1) return candidates[0];

  const regCompact = compactCode(fitting.regularCode);
  const gatesCompact = compactCode(fitting.gatesCode);
  const descUpper = (fitting.description || '').toUpperCase();
  const sizeDash = (fitting.size || '').match(/-?(\d{2})/)?.[1] || '';

  let best = candidates[0];
  let bestScore = -1;

  for (const c of candidates) {
    let score = 0;
    const hc = compactCode(c.hazmatCode || c.stockCode);
    const sc = compactCode(c.stockCode);

    if (regCompact && (hc === regCompact || sc === regCompact)) score += 100;
    if (gatesCompact && (hc === gatesCompact || sc === gatesCompact)) score += 90;

    // Match angle if specified
    const wants90 = (fitting.angle || '').includes('90') || descUpper.includes('90');
    const wants45 = (fitting.angle || '').includes('45') || descUpper.includes('45');
    if (wants90 && hc.includes('90')) score += 25;
    if (wants45 && hc.includes('45')) score += 25;
    if (!wants90 && !wants45 && !hc.includes('90') && !hc.includes('45')) score += 15;

    // Match dash size or metric size tokens from regularCode / description
    const metricDin = `${fitting.regularCode || ''} ${descUpper}`.match(/(\d{2})([LS])[-/\s]*(\d{2})?/);
    if (metricDin) {
      const mSize = metricDin[1];
      const mSeries = metricDin[2];
      const mHose = metricDin[3];
      if (hc.includes(`${mSize}${mSeries}`)) score += 40;
      if (mHose && hc.endsWith(mHose)) score += 30;
    }

    if (sizeDash && hc.includes(sizeDash)) score += 20;

    // Flange code 61 vs 62 match
    if (regCompact.includes('FL6') && hc.startsWith('FL6')) score += 35;
    if (regCompact.includes('FL3') && hc.startsWith('FL3')) score += 35;

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return best;
}

/**
 * Translates common Gates / regular / hose nomenclature into candidate Hazmat codes,
 * ONLY returning candidates that actually exist in the Hazmat Stock index.
 */
function generateHazmatCodeCandidates(fitting: {
  jachrisCode?: string;
  regularCode?: string;
  gatesCode?: string;
  supplierItemCode?: string;
  description?: string;
  category?: string;
}): string[] {
  const candidates: string[] = [];
  const reg = normCode(fitting.regularCode);
  const regC = compactCode(fitting.regularCode);
  const gates = normCode(fitting.gatesCode);
  const gatesC = compactCode(fitting.gatesCode);
  const sup = normCode(fitting.supplierItemCode);
  const desc = normCode(fitting.description);

  // Extract Gates code embedded in description if present (e.g. "... 6GS6FJX; JACHRIS ...")
  const descGates =
    desc.match(/\b(\d{1,2}(?:GS?|GSP)[A-Z0-9-]{2,20})\b/)?.[1] || '';

  // 1. Direct normalized regular & gates
  if (regC) {
    candidates.push(regC);
    const stripped = regC.replace(/(STR|STRAIGHT|HOSE|DEG|°)/g, '');
    if (stripped) candidates.push(stripped);

    // Move trailing 45/90 angle after prefix: e.g. FL3161690 -> FL3901616, FL6121290 -> FL6901212
    const trailAngle = stripped.match(/^(FL3|FL6|FL9|BSPF|BSPM|JICF|JICM|ORFSF|ORFSM|METF|METM)(\d{4})(45|90)$/);
    if (trailAngle) {
      candidates.push(`${trailAngle[1]}${trailAngle[3]}${trailAngle[2]}`);
    }
  }
  if (gatesC) candidates.push(gatesC);

  // 2. Hose mappings from regularCode / description / supplierItemCode
  const hoseText = `${reg} ${sup} ${desc} ${normCode(fitting.jachrisCode)}`;
  if (hoseText.includes('R2AT') && (hoseText.includes('HT') || hoseText.includes('HIGH'))) {
    const m = hoseText.match(/R2AT[-\s]?(\d{2})/);
    if (m) candidates.push(`R2AT${m[1]}HT`);
  }
  const g2xhMatch = hoseText.match(/\b(\d{1,2})G2XH\b/);
  if (g2xhMatch) {
    candidates.push(`R2AT${g2xhMatch[1].padStart(2, '0')}HT`);
  }
  const sc2Match =
    hoseText.match(/\b2SC[-\s]?(\d{2})\b/) ||
    hoseText.match(/\b(\d{1,2})(?:EX2SC|G2)\b/);
  if (sc2Match) candidates.push(`R2AT${sc2Match[1].padStart(2, '0')}`);

  const sn1Match = hoseText.match(/\b(\d{1,2})G1\b/) || hoseText.match(/\bR1AT[-\s]?(\d{2})\b/);
  if (sn1Match) {
    const d1 = sn1Match[1].padStart(2, '0');
    candidates.push(`R1AT${d1}`, `R1AT-${d1}`);
  }

  const sp4Match = hoseText.match(/\b4SP[-\s]?(\d{2})\b/);
  if (sp4Match) candidates.push(`4SP${sp4Match[1]}`);

  const sh4Match = hoseText.match(/\b4SH[-\s]?(\d{2})\b/);
  if (sh4Match) candidates.push(`4SH${sh4Match[1]}`);

  const r15Match =
    hoseText.match(/\b(\d{1,2})EFG6K\b/) || hoseText.match(/\bR15[-\s]?(\d{2})\b/);
  if (r15Match) candidates.push(`R15${r15Match[1].padStart(2, '0')}`);

  const r4Match = hoseText.match(/\bR4[-\s]?(\d{2})\b/);
  if (r4Match) candidates.push(`R4${r4Match[1]}`);

  const mpMatch = hoseText.match(/MULTIPURPOSE HOSE\s*[-–]?\s*(\d{1,2})\b/);
  if (mpMatch) candidates.push(`GST${mpMatch[1].padStart(2, '0')}`);

  // 3. Gates code pattern translations (only validated against real Hazmat Stock index!)
  for (const raw of [gates, reg, sup, descGates]) {
    if (!raw) continue;
    const gMatch = raw.match(
      /^(\d{1,2})(GS?|GSP)[-\s]?(\d{1,2})?(FBSPORX|FBSPX|MBSP|FJX|MJ|FFORX|FORFS|MFFOR|FDLORX|FDHORX|FLH|FL)(45|90)?[SML]?$/
    );
    if (!gMatch) continue;
    const hSize = gMatch[1].padStart(2, '0');
    const series = gMatch[2];
    const endRaw = gMatch[3] ? gMatch[3].padStart(2, '0') : hSize;
    const thread = gMatch[4];
    const angle = gMatch[5] || '';

    if (thread === 'FBSPORX' || thread === 'FBSPX') {
      candidates.push(`BSPF${angle}${endRaw}${hSize}`);
    } else if (thread === 'MBSP') {
      candidates.push(`BSPM${angle}${endRaw}${hSize}`);
    } else if (thread === 'FJX') {
      candidates.push(`JICF${angle}${endRaw}${hSize}`);
    } else if (thread === 'MJ') {
      candidates.push(`JICM${angle}${endRaw}${hSize}`);
    } else if (thread === 'FFORX' || thread === 'FORFS') {
      candidates.push(`ORFSF${angle}${endRaw}${hSize}`);
    } else if (thread === 'MFFOR') {
      candidates.push(`ORFSM${angle}${endRaw}${hSize}`);
    } else if (thread === 'FDLORX') {
      candidates.push(`METF${angle}${endRaw}L${hSize}`);
    } else if (thread === 'FDHORX') {
      candidates.push(`METF${angle}${endRaw}S${hSize}`);
    } else if (thread === 'FLH') {
      candidates.push(`FL6${angle}${endRaw}${hSize}`, `FL9${angle}${endRaw}${hSize}`);
    } else if (thread === 'FL') {
      const isCode62 =
        regC.includes('FL6') ||
        (fitting.category || '').includes('C62');
      if (isCode62) {
        candidates.push(`FL6${angle}${endRaw}${hSize}`, `FL3${angle}${endRaw}${hSize}`);
      } else {
        candidates.push(`FL3${angle}${endRaw}${hSize}`);
      }
    }
    void series;
  }

  return Array.from(new Set(candidates.filter(Boolean)));
}

export interface HazmatMatchResult {
  entry: HazmatStockInput;
  hazmatCode: string;
  matchReason: string;
}

export function matchFittingToHazmatEntry(
  fitting: {
    jachrisCode?: string;
    regularCode?: string;
    gatesCode?: string;
    supplierItemCode?: string;
    description?: string;
    category?: string;
    size?: string;
    angle?: string;
  },
  index: HazmatIndex
): HazmatMatchResult | null {
  const jC = compactCode(fitting.jachrisCode);
  const sC = compactCode(fitting.supplierItemCode);

  // 1. Direct Jachris / Customer stock code match
  if (jC && !isGenericHazmatLabel(fitting.jachrisCode) && index.byCust.has(jC)) {
    const candidates = index.byCust.get(jC)!.filter((c) => {
      const fittingIsHose = (fitting.category || '').toUpperCase() === 'HOSE';
      const candIsGuard = (c.itemDescription || '').toUpperCase().includes('GUARD');
      if (fittingIsHose && candIsGuard) return false;
      return true;
    });
    if (candidates.length > 0) {
      const entry = pickBestCandidate(candidates, fitting);
      const hazmatCode = isGenericHazmatLabel(entry.hazmatCode)
        ? entry.stockCode.trim()
        : (entry.hazmatCode || entry.stockCode).trim();
      if (hazmatCode) {
        return { entry, hazmatCode, matchReason: 'Customer stock code' };
      }
    }
  }

  // 2. Reverse customer code match on supplierItemCode (e.g. CDGGM4SW000032 -> D560000-20NS)
  if (sC && !isGenericHazmatLabel(fitting.supplierItemCode) && index.byCust.has(sC)) {
    const entry = pickBestCandidate(index.byCust.get(sC)!, fitting);
    const hazmatCode = isGenericHazmatLabel(entry.hazmatCode)
      ? entry.stockCode.trim()
      : (entry.hazmatCode || entry.stockCode).trim();
    if (hazmatCode) {
      return { entry, hazmatCode, matchReason: 'Supplier ref customer code' };
    }
  }

  // 3. Already matches a valid Hazmat code directly
  if (sC && !isGenericHazmatLabel(fitting.supplierItemCode) && index.byCode.has(sC)) {
    const candidates = index.byCode.get(sC)!.filter((c) => {
      const fittingIsHose = (fitting.category || '').toUpperCase() === 'HOSE';
      const candIsGuard = (c.itemDescription || '').toUpperCase().includes('GUARD');
      if (fittingIsHose && candIsGuard) return false;
      if ((fitting.category || '').includes('C61') && c.stockCode.toUpperCase().startsWith('FL6')) return false;
      return true;
    });
    if (candidates.length > 0) {
      const entry = pickBestCandidate(candidates, fitting);
      const hazmatCode = isGenericHazmatLabel(entry.hazmatCode)
        ? entry.stockCode.trim()
        : (entry.hazmatCode || entry.stockCode).trim();
      if (hazmatCode) {
        return { entry, hazmatCode, matchReason: 'Existing Hazmat code' };
      }
    }
  }

  // 4. Normalized regularCode / hose / Gates cross-reference candidates
  const candidates = generateHazmatCodeCandidates(fitting);
  for (const cand of candidates) {
    if (index.byCode.has(cand)) {
      const filtered = index.byCode.get(cand)!.filter((c) => {
        const fittingIsHose = (fitting.category || '').toUpperCase() === 'HOSE';
        const candIsGuard = (c.itemDescription || '').toUpperCase().includes('GUARD');
        if (fittingIsHose && candIsGuard) return false;
        if ((fitting.category || '').includes('C61') && c.stockCode.toUpperCase().startsWith('FL6')) return false;
        return true;
      });
      if (filtered.length > 0) {
        const entry = pickBestCandidate(filtered, fitting);
        const hazmatCode = isGenericHazmatLabel(entry.hazmatCode)
          ? entry.stockCode.trim()
          : (entry.hazmatCode || entry.stockCode).trim();
        if (hazmatCode) {
          return { entry, hazmatCode, matchReason: 'Code pattern cross-reference' };
        }
      }
    }
  }

  return null;
}

/**
 * Applies a Hazmat Stock PDF/CSV match onto a FittingInput, setting supplierItemCode
 * to the Hazmat code name (e.g. R2AT16, BSPF1212, D560000-20NS) and preserving any
 * previous non-Hazmat OEM supplier code inside technicalNotes.
 */
export function applyHazmatMatchToFitting<
  T extends Pick<
    FittingInput,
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
    | 'technicalNotes'
  >
>(fit: T, match: HazmatMatchResult): { updated: T; changed: boolean } {
  let changed = false;
  const next = { ...fit };
  const targetHazmat = match.hazmatCode.trim().slice(0, 80);
  const currentSup = (fit.supplierItemCode || '').trim();

  if (!fit.jachrisCode?.trim()) {
    const matchedCustomer =
      match.entry.customerStockCode && !isGenericHazmatLabel(match.entry.customerStockCode)
        ? match.entry.customerStockCode.trim()
        : '';
    const prevCustomerRef = /^(CDG|CJX|HHW|HHS|CAH|CHT|HIT)/i.test(currentSup) ? currentSup : '';
    const resolvedCustomer = matchedCustomer || prevCustomerRef;
    if (resolvedCustomer) {
      next.jachrisCode = resolvedCustomer.slice(0, 120);
      changed = true;
    }
  }

  if (targetHazmat && currentSup.toUpperCase() !== targetHazmat.toUpperCase()) {
    // Preserve prior OEM/F-code reference in technicalNotes if meaningful and different
    if (
      currentSup &&
      !currentSup.toUpperCase().startsWith(targetHazmat.toUpperCase()) &&
      !(fit.technicalNotes || '').includes(currentSup)
    ) {
      const note = `Prev Supplier Ref: ${currentSup}`;
      next.technicalNotes = (fit.technicalNotes ? `${fit.technicalNotes} | ${note}` : note).slice(0, 1500);
    }
    next.supplierItemCode = targetHazmat;
    changed = true;
  }

  if (!fit.regularCode?.trim() && match.entry.stockCode.trim()) {
    next.regularCode = match.entry.stockCode.trim().slice(0, 120);
    changed = true;
  }

  const attrs = extractHazmatAttributes({
    stockCode: match.entry.stockCode,
    customerStockCode: match.entry.customerStockCode,
    hazmatCode: targetHazmat,
    itemDescription: match.entry.itemDescription,
    section: match.entry.section,
  });

  if (!fit.hoseType?.trim() && attrs.hoseType) {
    next.hoseType = attrs.hoseType.slice(0, 80);
    changed = true;
  }
  if (!fit.size?.trim() && attrs.size) {
    next.size = attrs.size.slice(0, 60);
    changed = true;
  }
  if (!fit.angle?.trim() && attrs.angle) {
    next.angle = attrs.angle.slice(0, 40);
    changed = true;
  }
  if (!fit.threadType?.trim() && attrs.threadType) {
    next.threadType = attrs.threadType.slice(0, 80);
    changed = true;
  }
  if (!fit.connectionType?.trim() && attrs.connectionType) {
    next.connectionType = attrs.connectionType.slice(0, 80);
    changed = true;
  }

  const inferredCategory = inferFittingCategory({
    category: fit.category,
    section: match.entry.section,
    description: fit.description || match.entry.itemDescription,
    threadType: next.threadType,
    connectionType: next.connectionType,
    code: targetHazmat || fit.jachrisCode || fit.regularCode,
  });
  if (
    inferredCategory &&
    fit.category !== inferredCategory &&
    (!fit.category || fit.category === 'Other' || inferredCategory === 'JIC')
  ) {
    next.category = inferredCategory;
    changed = true;
  }

  return { updated: next, changed };
}

/**
 * Converts a Hazmat Stock PDF/CSV row into a full FittingInput record
 * suitable for insertion into the main `fittings` collection.
 */
export function hazmatStockItemToFittingInput(item: HazmatStockInput): FittingInput {
  const stockCode = item.stockCode.trim().slice(0, 120);
  const rawHazmat = (item.hazmatCode || '').trim();
  const isClaw = stockCode.toUpperCase().startsWith('CLAW');
  const descUpper = (item.itemDescription || '').toUpperCase();

  let hazmatCode = (rawHazmat || stockCode).trim().slice(0, 80);
  if (isClaw && isGenericHazmatLabel(rawHazmat)) {
    hazmatCode = `${rawHazmat} (${descUpper.includes('FEMALE') ? 'Female' : 'Male'})`.slice(0, 80);
  } else if (isGenericHazmatLabel(rawHazmat) && stockCode) {
    hazmatCode = stockCode.slice(0, 80);
  }

  const rawCustomer = item.customerStockCode.trim();
  const customerCode = (isGenericHazmatLabel(rawCustomer) ? '' : rawCustomer).slice(0, 120);

  const attrs = extractHazmatAttributes({
    stockCode,
    customerStockCode: customerCode,
    hazmatCode,
    itemDescription: item.itemDescription,
    section: item.section,
  });

  const allCodes = [customerCode, stockCode, rawHazmat, hazmatCode].filter(Boolean).join(' ');
  const category = inferBestCategoryFromDescription({
    section: item.section,
    description: item.itemDescription,
    threadType: attrs.threadType,
    connectionType: attrs.connectionType,
    code: allCodes,
  });

  const extraLabelNote =
    isGenericHazmatLabel(rawHazmat) && !isClaw
      ? ` · CSV Ref: ${rawHazmat}`
      : isGenericHazmatLabel(rawCustomer)
      ? ` · Customer Ref: ${rawCustomer}`
      : '';

  return {
    jachrisCode: customerCode,
    regularCode: stockCode || hazmatCode,
    category,
    description: (item.itemDescription || `${hazmatCode} (${item.section})`).trim().slice(0, 500),
    size: attrs.size.slice(0, 60),
    angle: attrs.angle.slice(0, 40),
    hoseType: attrs.hoseType.slice(0, 80),
    gatesCode: '',
    supplierItemCode: hazmatCode,
    threadType: attrs.threadType.slice(0, 80),
    connectionType: attrs.connectionType.slice(0, 80),
    technicalNotes: `Hazmat Stock Reference (${item.section || 'Stock'})${extraLabelNote}`.slice(0, 1500),
    isSample: false,
  };
}

/**
 * Checks if a FittingRecord matches an existing Hazmat Stock item cleanly via Jachris, Regular, or Supplier code,
 * avoiding false-positive matches on generic labels, Hose-vs-Guard collisions (e.g. R8-16 vs R816), or Claw coupler gender.
 */
export function isHazmatItemRepresentedInCatalogue(
  item: HazmatStockInput,
  catalogue: Array<Pick<FittingRecord, 'jachrisCode' | 'regularCode' | 'supplierItemCode' | 'category' | 'description'>>
): boolean {
  const stockRaw = item.stockCode.trim().toUpperCase();
  const hazmatRaw = (item.hazmatCode || '').trim().toUpperCase();
  const custRaw = (item.customerStockCode || '').trim().toUpperCase();
  const descUpper = (item.itemDescription || '').trim().toUpperCase();

  const sc = compactCode(stockRaw);
  const hc = !isGenericHazmatLabel(hazmatRaw) ? compactCode(hazmatRaw || stockRaw) : sc;
  const cc = !isGenericHazmatLabel(custRaw) ? compactCode(custRaw) : '';
  const isClaw = stockRaw.startsWith('CLAW');
  const itemIsGuard = descUpper.includes('GUARD') || descUpper.includes('SLEEVE');

  return catalogue.some((rec) => {
    const recCatUpper = (rec.category || '').toUpperCase();
    const recDescUpper = (rec.description || '').toUpperCase();
    const recIsHose = recCatUpper === 'HOSE' || recDescUpper.includes('NON CONDUCTIVE HOSE');
    if (itemIsGuard && recIsHose) return false;
    if (!itemIsGuard && (item.section || '').toUpperCase() === 'HOSE' && recDescUpper.includes('GUARD')) return false;

    const rs = compactCode(rec.supplierItemCode);
    const rr = compactCode(rec.regularCode);
    const rj = compactCode(rec.jachrisCode);

    if (isClaw) {
      const wantsFemale = descUpper.includes('FEMALE');
      const recIsFemale = recDescUpper.includes('FEMALE') || (rec.supplierItemCode || '').toUpperCase().includes('FEMALE');
      if (wantsFemale !== recIsFemale) return false;
      return Boolean(sc && (rr === sc || rs === sc));
    }

    // If stockCode is distinct from hazmatCode (e.g. METF4542L20 vs hazmatCode typo METF4538S20,
    // or KOMF0808 vs generic label JIC/SAE REDUCER), require stockCode itself to match
    if (sc && (rs === sc || rr === sc)) return true;
    if (hc && sc === hc && (rs === hc || rr === hc)) return true;

    // Customer stock code match only when it doesn't point to a different stock code
    if (cc && rj === cc) {
      if (!sc || !rr || rr === sc || rs === hc || rs === sc) {
        return true;
      }
    }
    return false;
  });
}
