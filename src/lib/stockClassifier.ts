import {
  FastMoverSettings,
  FastMoverStatus,
  ProductCategoryRecord,
  StockAlertStatus,
  StockMainCategory,
} from '../types/fitting';
import { analyzeJumpSize } from './jumpSize';

export const STOCK_MAIN_CATEGORIES: StockMainCategory[] = [
  'Hydraulic hoses',
  'Hydraulic fittings and adapters',
  'Hydraulic couplings',
  'Hydraulic accessories',
  'Hydraulic components',
  'Other workshop consumables',
  'Unclassified',
];

export const STOCK_CATEGORY_TAXONOMY: Record<StockMainCategory, string[]> = {
  'Hydraulic hoses': [
    '1-wire braid hoses',
    '2-wire braid hoses',
    '4-wire spiral hoses',
    'High-pressure hydraulic hoses',
    'Low-temperature and high-temperature hoses',
    'Suction and return hoses',
    'Special application hoses',
    'Other hydraulic hose types',
  ],
  'Hydraulic fittings and adapters': [
    'JIC fittings',
    'BSP fittings',
    'ORFS fittings',
    'NPT fittings',
    'Metric fittings',
    'DIN fittings',
    'SAE flange fittings',
    'Straight adapters',
    'Jump-size / reducer adapters',
    '45-degree fittings',
    '90-degree fittings',
    'Male fittings',
    'Female fittings',
    'Swivel fittings',
  ],
  'Hydraulic couplings': [
    'Quick couplers',
    'Flat-face couplers',
    'Male couplers',
    'Female couplers',
    'Coupling adapters',
  ],
  'Hydraulic accessories': [
    'Hose clamps',
    'Hose protection',
    'Hose guards',
    'Hose sleeves',
    'Hose connectors',
    'Hydraulic seals',
    'O-rings',
  ],
  'Hydraulic components': [
    'Hydraulic pumps',
    'Hydraulic motors',
    'Hydraulic cylinders',
    'Valves',
    'Filters',
    'Accumulators',
    'Other hydraulic components',
  ],
  'Other workshop consumables': [
    'Tapes',
    'Lubricants',
    'Cleaning products',
    'Workshop consumables',
    'Miscellaneous stock',
  ],
  Unclassified: ['Unclassified'],
};

export const DEFAULT_FAST_MOVER_SETTINGS: Omit<FastMoverSettings, 'updatedBy' | 'updatedAt'> = {
  id: 'global',
  hoseThreshold: 20,
  fittingComponentThreshold: 15,
  consumablesThreshold: 25,
  consumablesEnabled: false,
  unclassifiedEnabled: false,
  categoryRuleOverrides: {},
};

export const DEFAULT_PRODUCT_CATEGORIES: Array<
  Omit<ProductCategoryRecord, 'updatedBy' | 'updatedAt'>
> = [
  {
    id: 'cat_hydraulic_hoses',
    mainCategory: 'Hydraulic hoses',
    subcategories: STOCK_CATEGORY_TAXONOMY['Hydraulic hoses'],
    fastMoverRuleGroup: 'HOSE',
    description: 'Wire-braid, spiral, suction/return, high/low temp, and special hydraulic hoses.',
  },
  {
    id: 'cat_hydraulic_fittings_and_adapters',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategories: STOCK_CATEGORY_TAXONOMY['Hydraulic fittings and adapters'],
    fastMoverRuleGroup: 'FITTING_COMPONENT',
    description: 'Crimp hose inserts, JIC/BSP/ORFS/NPT/Metric/DIN/SAE adapters, elbows, and swivels.',
  },
  {
    id: 'cat_hydraulic_couplings',
    mainCategory: 'Hydraulic couplings',
    subcategories: STOCK_CATEGORY_TAXONOMY['Hydraulic couplings'],
    fastMoverRuleGroup: 'FITTING_COMPONENT',
    description: 'Quick-disconnect, flat-face, claw, test point, and coupling adapters.',
  },
  {
    id: 'cat_hydraulic_accessories',
    mainCategory: 'Hydraulic accessories',
    subcategories: STOCK_CATEGORY_TAXONOMY['Hydraulic accessories'],
    fastMoverRuleGroup: 'FITTING_COMPONENT',
    description: 'Hose guards, sleeves, clamps, ferrules/connectors, bonded seals, and O-rings.',
  },
  {
    id: 'cat_hydraulic_components',
    mainCategory: 'Hydraulic components',
    subcategories: STOCK_CATEGORY_TAXONOMY['Hydraulic components'],
    fastMoverRuleGroup: 'FITTING_COMPONENT',
    description: 'Pumps, hydraulic motors, cylinders, valves, filters, accumulators, and gauges.',
  },
  {
    id: 'cat_other_workshop_consumables',
    mainCategory: 'Other workshop consumables',
    subcategories: STOCK_CATEGORY_TAXONOMY['Other workshop consumables'],
    fastMoverRuleGroup: 'CONSUMABLE',
    description: 'Thread tapes, lubricants, solvents, PPE, and workshop consumables.',
  },
  {
    id: 'cat_unclassified',
    mainCategory: 'Unclassified',
    subcategories: STOCK_CATEGORY_TAXONOMY.Unclassified,
    fastMoverRuleGroup: 'UNCLASSIFIED',
    description: 'Items requiring manual review or outside standard hydraulic classification.',
  },
];

export function parseStockNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (typeof val !== 'string') return 0;
  const cleaned = val.trim().replace(/,/g, '').replace(/\s+/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function makeDeterministicStockDocId(
  itemCode: string,
  apn = '',
  rowNumber = 0
): string {
  const trimmedCode = itemCode.trim();
  const isMalformed = !trimmedCode || trimmedCode.toUpperCase() === '#REF!';
  const seed = isMalformed
    ? `MISSING_${apn.trim() || 'ROW_' + rowNumber}`
    : trimmedCode.toUpperCase();
  const slug = seed
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  const hash = shortHash(`${trimmedCode}|${apn}|${isMalformed ? rowNumber : ''}`);
  return `stk_${slug || 'item'}_${hash}`.slice(0, 128);
}

export interface StockClassificationResult {
  mainCategory: StockMainCategory;
  subcategory: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  requiresReview: boolean;
  reviewReason: string;
  inferredSize: string;
  inferredAngle: string;
  inferredHoseType: string;
  inferredThreadType: string;
  inferredConnectionType: string;
}

function inferEngineeringAttributes(combined: string, uom: string): {
  size: string;
  angle: string;
  hoseType: string;
  threadType: string;
  connectionType: string;
  isJumpSize: boolean;
} {
  let angle = '';
  if (/\b90\s*(?:DEG|°)?\b|90\b|\bELBOW\b/.test(combined)) angle = '90°';
  else if (/\b45\s*(?:DEG|°)?\b|45\b/.test(combined)) angle = '45°';
  else if (/\bSTR(?:AIGHT)?\b/.test(combined)) angle = 'Straight';

  const jump = analyzeJumpSize({ code: combined, description: combined });
  let size = '';
  if (jump.isJumpSize) {
    size = jump.formattedSize;
  } else {
    const inchFractionMatch = combined.match(/\b(\d+\/\d+|\d+-\d+\/\d+|\d+\s+\d+\/\d+)\s*IN\b/);
    const mmSizeMatch = combined.match(/\b(\d{1,3})\s*MM\b/);
    const dashCodeMatch = combined.match(/\b(\d{1,2})G[S|M|N|C|H|P]|\b(\d{1,2})(?:FJX|FJ|MJ|MBSP|FBSP|FL|FDL|FDS|MP|FP)\b/);
    if (inchFractionMatch) size = `${inchFractionMatch[1]}"`;
    else if (mmSizeMatch) size = `${mmSizeMatch[1]}mm`;
    else if (dashCodeMatch) size = `-${dashCodeMatch[1] || dashCodeMatch[2]}`;
  }

  let hoseType = '';
  if (/\b4SH\b|\bT4SH\b/.test(combined)) hoseType = '4SH (4-Wire Spiral)';
  else if (/\b4SP\b|\bT4SP\b/.test(combined)) hoseType = '4SP (4-Wire Spiral)';
  else if (/\bEFG6K\b|\b797TC\b|\bXT-?6\b|\bT62\b/.test(combined)) hoseType = '6-Spiral (6000 PSI)';
  else if (/\bEFG5K\b|\b787TC\b|\bXT-?5\b|\bT60\b/.test(combined)) hoseType = '4/6-Spiral (5000 PSI)';
  else if (/\bEFG4K\b|\b721TC\b|\bXT-?3\b/.test(combined)) hoseType = '4-Spiral (4000 PSI)';
  else if (/\b857\b|\bXC2\b/.test(combined)) hoseType = 'Flame Resistant (857 / XC2)';
  else if (/\b2SC\b|\bR2AT\b|\b2SN\b|\bHHWB\b|\bHHWC\b|\b301SN\b|\b462-\b|\b471TC\b|\bT2SN\b|\bT2SC\b/.test(combined)) hoseType = '2-Wire Braid (2SC/R2AT)';
  else if (/\b1SC\b|\bR1AT\b|\b1SN\b|\bHHWA\b|\b421SN\b|\bT1AT\b/.test(combined)) hoseType = '1-Wire Braid (1SC/R1AT)';
  else if (/\bR4\b|\bR4-\d+\b|\b505-|\bHIHF|\bSUCTION\b/.test(combined)) hoseType = 'SAE 100R4 Suction';
  else if (/\bPTFE\b|\bTEFLON\b/.test(combined)) hoseType = 'PTFE';
  else if (/\bGS\b/.test(combined) && uom !== 'MT') hoseType = 'GS GlobalSpiral';

  let threadType = '';
  if (/\bORFS\b|\bORS\b|\bFF0?R\b|\bFFOR|\bFF0R|\bFLAT[- ]FACE\b|\bSEAL-LOK\b|\bCP\d{4}FORS\b|LORF\d{2}\b/.test(combined)) threadType = 'ORFS';
  else if (/\bJIC\b|\bFJX\b|\bMJ\b|\b2TJ\//.test(combined)) threadType = 'JIC 37°';
  else if (/\bBSPP\b/.test(combined)) threadType = 'BSPP';
  else if (/\bBSPT\b/.test(combined)) threadType = 'BSPT';
  else if (/\bBSP\b|\bFBSP\b|\bMBSP\b|\b5TB\//.test(combined)) threadType = 'BSP';
  else if (/\bNPTF?\b/.test(combined)) threadType = 'NPT';
  else if (/\bDIN\b|\bDKOL\b|\bDKOS\b|\bFDL\b|\bFDS\b|\bMDL\b|\bMDS\b|\bG\d{1,2}[LS]\b|\bCP\d{2}FOS\d{1,2}[LS](?:45|90)?\b|\b[WG]E\d{1,2}LL?(?:\d{2})?\b/.test(combined)) threadType = 'DIN 24° Cone';
  else if (/\bC62\b|\bCODE\s*62\b|\bFLC\b/.test(combined)) threadType = 'SAE Code 62';
  else if (/\bC61\b|\bCODE\s*61\b|\bSAE FLANGE\b|\bFL\b|\b1P-45(?:7[6789]|82)\b/.test(combined)) threadType = 'SAE Code 61';
  else if (/\b1P-370[0-9]\b/.test(combined)) threadType = 'SAE Code 61 / Code 62';
  else if (/\bKOMATSU\b|\bFKX\b|\bKOMF\b/.test(combined)) threadType = 'Komatsu 30°';
  else if (/\bMETRIC\b|\bM\d{2}X\d/.test(combined)) threadType = 'Metric';

  let connectionType = '';
  if (/\bSWIVEL\b|\bSW\b|\bFJX\b|\bFDLORX\b/.test(combined)) connectionType = 'Female Swivel';
  else if (/\bFEM(?:ALE)?\b/.test(combined)) connectionType = 'Female';
  else if (/\bMALE\b/.test(combined)) connectionType = 'Male';
  else if (/\bFLANGE\b/.test(combined)) connectionType = '4-Bolt Flange';
  else if (/\bFERRULE\b|\bCOLLAR\b/.test(combined)) connectionType = 'Ferrule / Crimp Collar';

  if (jump.isJumpSize) {
    if (connectionType) {
      connectionType = `${connectionType} (Jump Size)`;
    } else {
      connectionType = jump.classificationHint || 'Jump-Size Adapter / Reducer';
    }
  }

  return { size, angle, hoseType, threadType, connectionType, isJumpSize: jump.isJumpSize };
}

export function classifyStockItem(row: {
  itemCode: string;
  description: string;
  apn: string;
  uomCode: string;
  itemTypeCode?: string;
  brand?: string;
  binLocation?: string;
}): StockClassificationResult {
  const itemCode = (row.itemCode || '').trim();
  const desc = (row.description || '').trim();
  const apn = (row.apn || '').trim();
  const uom = (row.uomCode || '').trim().toUpperCase();
  const brand = (row.brand || '').trim().toUpperCase();
  const bin = (row.binLocation || '').trim().toUpperCase();

  const combined = `${itemCode} ${desc} ${apn} ${brand}`.toUpperCase();
  const eng = inferEngineeringAttributes(combined, uom);

  // 1. Flag missing / malformed core info first
  const hasMalformedCode = !itemCode || itemCode.toUpperCase() === '#REF!';
  const hasMissingDesc = !desc || /^[`/*'\\.\-_]+$/.test(desc);

  if (hasMissingDesc) {
    // Still try to infer from APN if available (e.g. HMS-LTJOB-15/24)
    if (/^HMS-?LT|^HHW|^HHPL|^EFG/.test(apn.toUpperCase())) {
      return {
        mainCategory: 'Hydraulic hoses',
        subcategory: apn.toUpperCase().includes('LT')
          ? 'Low-temperature and high-temperature hoses'
          : 'Other hydraulic hose types',
        confidence: 'MEDIUM',
        requiresReview: true,
        reviewReason: 'Blank or corrupted description; inferred from APN.',
        inferredSize: eng.size,
        inferredAngle: eng.angle,
        inferredHoseType: eng.hoseType,
        inferredThreadType: eng.threadType,
        inferredConnectionType: eng.connectionType,
      };
    }
    return {
      mainCategory: 'Unclassified',
      subcategory: 'Unclassified',
      confidence: 'LOW',
      requiresReview: true,
      reviewReason: hasMalformedCode
        ? 'Missing/invalid Item Code and description.'
        : 'Missing or garbled item description.',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  // 2. Clearly non-hydraulic industrial / vehicle / electronics -> Unclassified
  if (
    /\b(TELEHANDLER|CMOS\b|INTEGRATED CIRCUIT|STARTER MOTOR|ALTERNATOR|WHEEL BOLT|SEAT BELT|WINDSCREEN|WINDSHIELD|REAR AXLE|FRONT AXLE|AXLE;\s*JLG|MIXER COVER|MIRROR|WIPER BLADE|HEADLIGHT|TAILLIGHT|INDICATOR LAMP|BATTERY TERMINAL)\b/.test(
      combined
    ) &&
    !/\b(HYD|HOSE|JIC|BSP|ORFS|NPT|FLANGE|COUPLER)\b/.test(combined)
  ) {
    return {
      mainCategory: 'Unclassified',
      subcategory: 'Unclassified',
      confidence: 'HIGH',
      requiresReview: true,
      reviewReason: 'Non-hydraulic machine/electrical part detected; confirm classification.',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  // 3. Other workshop consumables
  if (/\b(TAPE|PTFE TAPE|TEFLON TAPE|INSULATION TAPE|MASKING TAPE|THREAD TAPE|PIPE SEALANT|SEALANT;\s*PIPE)\b/.test(combined)) {
    return {
      mainCategory: 'Other workshop consumables',
      subcategory: 'Tapes',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  if (
    /\b(GREASE|LUBRICANT|ANTI[- ]SEIZE|LOCTITE|THREADLOCKER|PENETRATING OIL|WD-?40|HYDRAULIC OIL|TRANSMISSION OIL|ENGINE OIL|SILICONE SPRAY)\b/.test(
      combined
    ) &&
    !/\b(HOSE|FITTING|GREASE NIPPLE|PUMP|FILTER)\b/.test(combined)
  ) {
    return {
      mainCategory: 'Other workshop consumables',
      subcategory: 'Lubricants',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  if (/\b(CLEANER|DEGREASER|SOLVENT|BRAKE CLEAN|RAG|RAGS|HAND CLEANER|WIPES)\b/.test(combined)) {
    return {
      mainCategory: 'Other workshop consumables',
      subcategory: 'Cleaning products',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  if (
    /\b(GLOVE|SAFETY GLASS|EMERY|SANDPAPER|ABRASIVE|GRINDING DISC|CUTTING DISC|HACKSAW|CABLE TIE|ZIP TIE|SPRAY PAINT|PAINT|MARKER PEN|RULER|SCREWDRIVER|SPANNER)\b/.test(
      combined
    )
  ) {
    return {
      mainCategory: 'Other workshop consumables',
      subcategory: 'Workshop consumables',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  // 4. Hydraulic accessories (Guards, Sleeves, Protectors, Clamps, Ferrules/Connectors, O-rings, Seals)
  // Note: Check SGX spiral guards BEFORE fitting check because F69225 has "ADAPT 7/8IN JIC" text with SGX75 APN
  if (/\bSGX\d*\b|SPIRAL GUARD|HOSE GUARD|SPRING GUARD|SPRINGWRAP|\bSG-\d+|\bGUARD;\s*HOSE\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose guards',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Hose Guard',
    };
  }

  if (/\b(SLEEVE|FIRESLEEVE|FIRE SLEEVE|PYROJACKET|TEXSLEEVE|NYLON SLEEVE|CORDURA)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose sleeves',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Hose Sleeve',
    };
  }

  if (/\b(HOSE PROTEC|BURST SHIELD|WHIP CHECK|WHIPCHECK|ABRASION SHIELD)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose protection',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Hose Protection',
    };
  }

  if (/\b(CLAMP|STAUFF|T-BOLT|U-BOLT|P-CLIP|CLIP-P|HOSE CLIP|WORM DRIVE|SADDLE CLAMP|SADDLE\s*HOSE|HOSE;\s*SADDLE|SADDLE;\s*HOSE|HOSE;\s*ACC\s*STOP|HOSE STOP)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose clamps',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Clamp',
    };
  }

  // O-rings vs SAE flange / DIN fittings that have "O-RING;" as their ERP category prefix!
  const looksLikeFittingNotOring =
    /\b(FLANGE|JIC|BSP|DIN|ORFS|NPT|SAE|C61|C62|SWIVEL|FEMALE|MALE|ADAPT|ELBOW|TEE|90DEG|45DEG|\d+G\d*[MSFL]|\d+FDL|\d+FDS)\b/.test(
      combined
    );

  if (
    (/\b(O[- ]?RING|ORING)\b/.test(combined) || /\b(QOOS|MBK-\d|05\.018-)/.test(apn.toUpperCase())) &&
    !looksLikeFittingNotOring
  ) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'O-rings',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'O-Ring',
    };
  }

  if (
    /\b(BONDED SEAL|DOWTY|HYDRAULIC SEAL|ROD SEAL|PISTON SEAL|OIL SEAL|WIPER SEAL|SEAL KIT|SEAL;\s*KIT|BACK[- ]?UP RING|COPPER WASHER|BBDS|MBDS)\b/.test(
      combined
    )
  ) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hydraulic seals',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Seal',
    };
  }

  // Ferrules / Collars / Hose Connectors / Joiners / Menders
  if (
    /\b(FERRULE|COLLAR|CRIMP SLEEVE|CP2M|F06-FERR|HOSE CONNECTOR|HOSE MENDER|HOSE JOINER|BANJO BOLT)\b|\b(?:00)?M034\d{2}-/.test(
      combined
    ) &&
    !/\b(JIC|BSP|ORFS|NPT|DIN|FLANGE|QUICK COUPL)\b/.test(combined)
  ) {
    return {
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose connectors',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType || 'Ferrule / Crimp Collar',
    };
  }

  // 5. Hydraulic couplings
  if (/\b(COUPLER|COUPLING|QUICK RELEASE|STUCCHI|FASTER|SNAP-TITE|MINIMESS|TEST POINT|CLAW|CAM\s*LOCK|CAMLOCK)\b|\b(?:DA|FA)\d{3}\b/.test(combined)) {
    let subcategory = 'Quick couplers';
    if (/\bFLAT[- ]?FACE\b/.test(combined)) subcategory = 'Flat-face couplers';
    else if (/\bADAPT(?:OR|ER)?\b/.test(combined)) subcategory = 'Coupling adapters';
    else if (/\bFEMALE\b|\bFEM\b/.test(combined)) subcategory = 'Female couplers';
    else if (/\bMALE\b/.test(combined)) subcategory = 'Male couplers';
    return {
      mainCategory: 'Hydraulic couplings',
      subcategory,
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType || 'Quick Coupling',
    };
  }

  // 6. Hydraulic hoses vs Hose fittings!
  // Crucial ERP distinction: Hose fittings often say "HOSE; 9/16IN JIC FEM SW STR; ..." with UOM=EACH and APN like 6GS6FJX.
  // Bulk hoses typically have UOM=MT / M / MTR / RL, or HR* bin location, or bulk hose APN codes (HHW*, EFG*, 1SC, 2SC, 4SH, etc.)
  const looksLikeFittingInsert =
    /\b(JIC|BSP|BSPP|BSPT|ORFS|NPT|DIN|DKOL|DKOS|SAE|C61|C62|ADAPT(?:OR|ER)?|SWIVEL|FEMALE|FEM|MALE|FJX|FJ|MJ|MBSP|FBSP|FDL|FDS|ELBOW|TEE|PLUG|CAP|REDUCER|NIPPLE|BUSHING|BUSH;\s*REDUCING|REDUCING BUSH|NUT;\s*SHORT\s*FLARED|HOSE;\s*STUD|UNION|CROSS|BULKHEAD|BANJO|HEX|INSERT|STEM|TAIL|\d+G\d*[MSFLX]|[WG]E\d{1,2}LL?(?:\d{2})?)\b/.test(
      combined
    ) || (/\bFLANGE\b/.test(combined) && !/\bHOSE;\s*(?:FLANGED|DN\d+)/.test(combined));
  const isMeterUom = uom === 'MT' || uom === 'M' || uom === 'MTR' || uom === 'RL' || uom === 'FT';
  const hasBulkHoseCode =
    /\b(HHW[ABCH][A-Z0-9]*|HHPL[A-Z0-9]*|HIHF[A-Z0-9]*|HMS-?LT[A-Z0-9-]*|LEMMTH\d+M[A-Z0-9]*|CHBN\d+[A-Z0-9]*|EFG[3456]K|G1XH|G2XH|G4H|G6H|100R\d+|R4-\d+|EN\s*85[367]|1SC|2SC|1SN|2SN|4SP|4SH|M2T|M3K|M4K|M5K|GMV|CR1|CR2|MEGAFLEX|MEGATUFF|TUFF COAT|421SN|471TC|301SN|721TC|787TC|797TC|T1AT|T2SN|T2SC|T4SP|T4SH|XT-?[356]|FLAV\d+|CDG(?:M|GS)[A-Z0-9]+)\b/.test(
      combined
    );
  const isHoseBin = bin.startsWith('HR');
  const isHoseAccessoryToolNotHose = /\b(HOSE REEL|CUTTER|BLADE|LATCH|BEARING|SADDLE|MOUNTING|STRAPS?|TENSION|SPLITTER|NOZZLE|TOOL)\b/.test(
    combined
  );

  const isBulkOrAssyHose =
    !isHoseAccessoryToolNotHose &&
    ((hasBulkHoseCode && (isMeterUom || isHoseBin || !looksLikeFittingInsert)) ||
      (isMeterUom && /\bHOSE\b/.test(combined)) ||
      /\b(NYLON TUBING)\b/.test(combined) ||
      (/\b(HOSE ASSY|HOSE ASSEMBLY|SUCTION HOSE|RETURN HOSE|WIRE BRAID HOSE|SPIRAL HOSE|HYDRAULIC HOSE|HOSE;\s*(?:FLANGED\s+)?PRESSURE|HOSE;\s*CRIMP|HOSE;\s*TEST|HOSE;\s*SUCTION|HOSE;\s*HYDRAULIC|HOSE;\s*RUBBER|HOSE;\s*NONMTL|HOSE;\s*RED|HOSE;\s*END\s*ASSY|HOSE;\s*DN\d+|HOSE;\s*\d+MM\s+NB|HOSE;\s*\d+NB(?:X\d+)?)\b/.test(
        combined
      ) &&
        (!looksLikeFittingInsert || isMeterUom)));

  if (isBulkOrAssyHose) {
    let subcategory = 'Other hydraulic hose types';
    if (/\b(LOW[- ]?TEMP|HIGH[- ]?TEMP|PTFE|TEFLON|LTJOB|POLAR)\b/.test(combined)) {
      subcategory = 'Low-temperature and high-temperature hoses';
    } else if (/\b(SUCTION|DELIVERY|RETURN|100R4|R4\b|R4-\d+|HIHF|GMV|505-)\b/.test(combined)) {
      subcategory = 'Suction and return hoses';
    } else if (/\b(4-?WIRE|4 WIRE|4SH|4SP|SPIRAL|EFG4K|EFG5K|EFG6K|R12|R13|R15|HHWH|721TC|787TC|797TC|T4SP|T4SH|T50|T60|T62|XT-?[356]|CDGGSLH4)\b/.test(combined)) {
      subcategory = '4-wire spiral hoses';
    } else if (/\b(2-?WIRE|2 WIRE|2SC|2SN|R2|R2AT|G2XH|HHWB[A-Z0-9]*|HHWC[A-Z0-9]*|M2T|2W\b|301SN|462|471TC|T2SN|T2SC|CDGGSLH2)\b/.test(combined)) {
      subcategory = '2-wire braid hoses';
    } else if (/\b(1-?WIRE|1 WIRE|1SC|1SN|R1|R1AT|G1XH|HHWA|1W\b|421SN|T1AT)\b/.test(combined)) {
      subcategory = '1-wire braid hoses';
    } else if (/\b(HIGH[- ]?PRESSURE|WATERBLAST|JACKING|THERMOPLASTIC|100R7|100R8|FLANGED\s+PRESSURE|HOSE;\s*PRESSURE)\b/.test(combined)) {
      subcategory = 'High-pressure hydraulic hoses';
    } else if (/\b(PUSH[- ]?LOCK|HHPL|LOLA|LOL\b|AIR HOSE|GREASE HOSE|FUEL|WATER HOSE|857-|XC2|NYLON TUBING|CHBN\d+|LEMMTH\d+M|HOSE;\s*TEST)\b/.test(combined)) {
      subcategory = 'Special application hoses';
    }
    return {
      mainCategory: 'Hydraulic hoses',
      subcategory,
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Bulk / Assembly Hose',
    };
  }

  // 7. Hydraulic components
  if (/\b(HYDRAULIC PUMP|GEAR PUMP|PISTON PUMP|VANE PUMP|HAND PUMP|\bPUMP\b)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Hydraulic pumps',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Component',
    };
  }

  if (/\b(HYDRAULIC MOTOR|ORBITAL MOTOR|GEAR MOTOR|PISTON MOTOR|DANFOSS MOTOR)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Hydraulic motors',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Component',
    };
  }

  if (/\b(HYDRAULIC CYLINDER|RAM CYLINDER|ACTUATOR|\bCYLINDER\b)\b/.test(combined) && !/\bLOCK\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Hydraulic cylinders',
      confidence: 'MEDIUM',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Component',
    };
  }

  if (/\b(VALVE|BALL VAL|CHECK VAL|RELIEF VAL|SOLENOID|MANIFOLD|LPBV|HPBV|CARTRIDGE)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Valves',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Valve',
    };
  }

  if (/\b(FILTER|ELEMENT|STRAINER|BREATHER|SPIN-?ON)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Filters',
      confidence: 'MEDIUM',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Filter',
    };
  }

  if (/\b(ACCUMULATOR|BLADDER)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Accumulators',
      confidence: 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Accumulator',
    };
  }

  if (/\b(PRESSURE GAUGE|GAUGE|TRANSDUCER|SIGHT GLASS|COOLER|HEAT EXCHANGER|HYDRAULIC TANK|RESERVOIR|PRESS?URE\s+SWITCH)\b/.test(combined)) {
    return {
      mainCategory: 'Hydraulic components',
      subcategory: 'Other hydraulic components',
      confidence: 'MEDIUM',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: 'Component',
    };
  }

  // 8. Hydraulic fittings and adapters (Thread Standard priority -> Jump-size -> Angle/Gender priority)
  if (
    !/\bCOPPER AIR CONDITION\b/.test(combined) &&
    (looksLikeFittingInsert ||
      eng.isJumpSize ||
      /\b(FITTING|TUBE|STEM|COLLAR|FERRULE|SPIGOT|SHANK|BARB)\b/.test(combined))
  ) {
    let subcategory = 'Straight adapters';
    if (
      eng.isJumpSize &&
      /\b(ADAPT(?:OR|ER)?|REDUCER|EXPANDER|BUSHING|NIPPLE|NIP|RED|JUMP)\b/.test(combined)
    ) {
      subcategory = 'Jump-size / reducer adapters';
    } else if (/\bJIC\b|\bFJX|\b\d+MJ|\b\d+FJ|\b04FJ\b/.test(combined)) {
      subcategory = 'JIC fittings';
    } else if (/\bORFS\b|\bORS\b|\bFFOR|\bFF0R|\bFLAT[- ]FACE\b|\b\d+B?OR\d+|\bCP\d{4}FORS\b|LORF\d{2}\b/.test(combined)) {
      subcategory = 'ORFS fittings';
    } else if (/\bBSP\b|\bBSPP\b|\bBSPT\b|\bFBSP|\bMBSP/.test(combined)) {
      subcategory = 'BSP fittings';
    } else if (/\bNPT\b|\bNPTF\b|\bRED\s+\d+N\d+|\b\d+MP\b|\b\d+FP\b/.test(combined)) {
      subcategory = 'NPT fittings';
    } else if (/\bSAE\b|\bFLANGE\b|\bC61\b|\bC62\b|\bCODE\s*61|\bCODE\s*62|\b\d+GS\d+FL|\bFLH\b/.test(combined)) {
      subcategory = 'SAE flange fittings';
    } else if (/\bDIN\b|\bDKOL\b|\bDKOS\b|\bFDL\b|\bFDS\b|\bMDL\b|\bMDS\b|\bG\d{1,2}[LS]\b|\bCP\d{2}FOS\d{1,2}[LS](?:45|90)?\b|\b[WG]E\d{1,2}LL?(?:\d{2})?\b/.test(combined)) {
      subcategory = 'DIN fittings';
    } else if (/\bMETRIC\b|\bKOMATSU\b|\bJIS\b|\bM\d{2}X|\bBANJO\b/.test(combined)) {
      subcategory = 'Metric fittings';
    } else if (eng.isJumpSize) {
      subcategory = 'Jump-size / reducer adapters';
    } else if (/\b90\b|\b90DEG\b|90°|\bELBOW\b/.test(combined)) {
      subcategory = '90-degree fittings';
    } else if (/\b45\b|\b45DEG\b|45°/.test(combined)) {
      subcategory = '45-degree fittings';
    } else if (/\bSWIVEL\b|\bSW\b/.test(combined)) {
      subcategory = 'Swivel fittings';
    } else if (/\bFEMALE\b|\bFEM\b/.test(combined)) {
      subcategory = 'Female fittings';
    } else if (/\bMALE\b/.test(combined)) {
      subcategory = 'Male fittings';
    }

    return {
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory,
      confidence: subcategory === 'Straight adapters' ? 'MEDIUM' : 'HIGH',
      requiresReview: hasMalformedCode,
      reviewReason: hasMalformedCode ? 'Malformed or blank Item Code.' : '',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  // Fallback for remaining workshop miscellaneous vs Unclassified
  if (/\b(BOLT|NUT|WASHER|SCREW|STUD|GASKET|BRACKET)\b/.test(combined) && !/\bHYD\b/.test(combined)) {
    return {
      mainCategory: 'Unclassified',
      subcategory: 'Unclassified',
      confidence: 'LOW',
      requiresReview: true,
      reviewReason: 'General hardware/fastener — review whether hydraulic fitting or workshop stock.',
      inferredSize: eng.size,
      inferredAngle: eng.angle,
      inferredHoseType: eng.hoseType,
      inferredThreadType: eng.threadType,
      inferredConnectionType: eng.connectionType,
    };
  }

  return {
    mainCategory: 'Unclassified',
    subcategory: 'Unclassified',
    confidence: 'LOW',
    requiresReview: true,
    reviewReason: 'Low classification confidence; manual admin review recommended.',
    inferredSize: eng.size,
    inferredAngle: eng.angle,
    inferredHoseType: eng.hoseType,
    inferredThreadType: eng.threadType,
    inferredConnectionType: eng.connectionType,
  };
}

/**
 * Strict greater-than Fast Mover classification:
 * - Hydraulic hoses: Avg Mth Deman > hoseThreshold (default 20; 20.00 is NON-FAST MOVER)
 * - Fittings, couplings, accessories, components: Avg Mth Deman > fittingComponentThreshold (default 15; 15.00 is NON-FAST MOVER)
 * - Other workshop consumables / Unclassified: disabled by default unless enabled in settings or category overrides
 */
export function computeFastMoverStatus(
  avgMonthlyDemand: number,
  mainCategory: StockMainCategory,
  settings: Pick<
    FastMoverSettings,
    | 'hoseThreshold'
    | 'fittingComponentThreshold'
    | 'consumablesThreshold'
    | 'consumablesEnabled'
    | 'unclassifiedEnabled'
    | 'categoryRuleOverrides'
  > = DEFAULT_FAST_MOVER_SETTINGS
): FastMoverStatus {
  const demand = Number.isFinite(avgMonthlyDemand) ? avgMonthlyDemand : 0;
  const override = settings.categoryRuleOverrides?.[mainCategory];
  if (override) {
    if (!override.enabled) return 'NON-FAST MOVER';
    return demand > override.threshold ? 'FAST MOVER' : 'NON-FAST MOVER';
  }

  if (mainCategory === 'Hydraulic hoses') {
    return demand > settings.hoseThreshold ? 'FAST MOVER' : 'NON-FAST MOVER';
  }

  if (
    mainCategory === 'Hydraulic fittings and adapters' ||
    mainCategory === 'Hydraulic couplings' ||
    mainCategory === 'Hydraulic accessories' ||
    mainCategory === 'Hydraulic components'
  ) {
    return demand > settings.fittingComponentThreshold ? 'FAST MOVER' : 'NON-FAST MOVER';
  }

  if (mainCategory === 'Other workshop consumables') {
    if (!settings.consumablesEnabled) return 'NON-FAST MOVER';
    return demand > settings.consumablesThreshold ? 'FAST MOVER' : 'NON-FAST MOVER';
  }

  // Unclassified
  if (!settings.unclassifiedEnabled) return 'NON-FAST MOVER';
  return demand > settings.fittingComponentThreshold ? 'FAST MOVER' : 'NON-FAST MOVER';
}

export function computeStockReplenishment(
  qtyOnHand: number,
  minStock: number,
  maxStock: number,
  avgMonthlyDemand = 0
): {
  stockAlertStatus: StockAlertStatus;
  requiresReplenishment: boolean;
  recommendedReplenishment: number | null;
} {
  const qty = Number.isFinite(qtyOnHand) ? qtyOnHand : 0;
  const min = Number.isFinite(minStock) ? minStock : 0;
  const max = Number.isFinite(maxStock) ? maxStock : 0;
  const demand = Number.isFinite(avgMonthlyDemand) ? avgMonthlyDemand : 0;

  let stockAlertStatus: StockAlertStatus = 'ADEQUATE';

  if (qty <= 0) {
    if (min > 0 || demand > 0) {
      stockAlertStatus = 'CRITICAL';
    } else {
      // Where Min is zero/unavailable and zero demand, avoid misleading reorder alert
      stockAlertStatus = 'NO MIN';
    }
  } else if (min <= 0) {
    stockAlertStatus = 'ADEQUATE';
  } else if (qty < min) {
    stockAlertStatus = 'REORDER';
  } else if (qty === min) {
    stockAlertStatus = 'LOW STOCK';
  } else {
    stockAlertStatus = 'ADEQUATE';
  }

  const requiresReplenishment =
    stockAlertStatus === 'CRITICAL' ||
    stockAlertStatus === 'REORDER' ||
    stockAlertStatus === 'LOW STOCK';

  const recommendedReplenishment =
    max > 0 && qty < max ? Math.round((max - qty) * 100) / 100 : null;

  return {
    stockAlertStatus,
    requiresReplenishment,
    recommendedReplenishment,
  };
}
