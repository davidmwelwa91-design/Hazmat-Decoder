import {
  FittingRecord,
  GatesReferenceRecord,
  HazmatStockRecord,
  PatternInterpretation,
  SingleDecodeResult,
} from '../types/fitting';

function norm(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, ' ');
}

function compact(value: string): string {
  return value.trim().toUpperCase().replace(/[\s\-_./]/g, '');
}

const DASH_INCH_MAP: Record<string, string> = {
  '02': '-02 (1/8")',
  '04': '-04 (1/4")',
  '05': '-05 (5/16")',
  '06': '-06 (3/8")',
  '08': '-08 (1/2")',
  '10': '-10 (5/8")',
  '12': '-12 (3/4")',
  '16': '-16 (1")',
  '20': '-20 (1-1/4")',
  '24': '-24 (1-1/2")',
  '32': '-32 (2")',
};

/**
 * Deterministic hydraulic pattern interpreter.
 * Extracts size, angle, hose series, thread family, and Gates end abbreviations
 * strictly from verified nomenclature tokens without inventing supplier part numbers.
 */
export function interpretFittingPattern(
  rawQuery: string,
  gatesRefs: GatesReferenceRecord[] = []
): PatternInterpretation | null {
  const upper = norm(rawQuery);
  if (!upper || upper.length < 3) return null;

  const tokens: Array<{ token: string; meaning: string }> = [];
  let detectedStandard: string | undefined;
  let detectedSize: string | undefined;
  let detectedAngle: string | undefined;
  let detectedHoseType: string | undefined;
  let detectedConnectionType: string | undefined;

  // Prefix / Category checks
  if (upper.startsWith('NIP ')) {
    tokens.push({ token: 'NIP', meaning: 'Hex / Pipe Adapter Nipple' });
    detectedConnectionType = 'Male × Male Adapter';
  }
  if (upper.startsWith('RED ')) {
    tokens.push({ token: 'RED', meaning: 'Hydraulic Reducer / Expander Adapter' });
    detectedConnectionType = 'Reducer Adapter';
  }
  if (upper.startsWith('CDGMS') || upper.startsWith('CDGM') || upper.startsWith('CDGG')) {
    tokens.push({ token: upper.slice(0, 5), meaning: 'Jachris / Customer Coupling Stock Prefix' });
  }

  // Hose series (Gates + Hazmat PDF nomenclature)
  if (/^R2AT\d{2}HT/.test(upper)) {
    tokens.push({ token: 'R2AT..HT', meaning: 'Hazmat 2-Wire High/Low Temp Hose (SAE 100R2AT)' });
    detectedHoseType = '2-Wire High/Low Temp (R2AT HT)';
  } else if (upper.startsWith('R2AT') || upper.includes('2SN')) {
    tokens.push({ token: 'R2AT', meaning: 'Hazmat 2-Wire Braid Hydraulic Hose (SAE 100R2AT / 2SN)' });
    detectedHoseType = '2-Wire (SAE 100R2AT / 2SN)';
  } else if (upper.startsWith('R1AT') || upper.includes('1SN')) {
    tokens.push({ token: 'R1AT', meaning: 'Hazmat 1-Wire Braid Hydraulic Hose (SAE 100R1AT / 1SN)' });
    detectedHoseType = '1-Wire (SAE 100R1AT / 1SN)';
  } else if (upper.startsWith('4SP')) {
    tokens.push({ token: '4SP', meaning: 'Hazmat 4-Spiral High-Pressure Hose (EN 856 4SP)' });
    detectedHoseType = '4-Spiral (4SP)';
  } else if (upper.startsWith('4SH')) {
    tokens.push({ token: '4SH', meaning: 'Hazmat 4-Spiral Extra High-Pressure Hose (EN 856 4SH)' });
    detectedHoseType = '4-Spiral (4SH)';
  } else if (upper.startsWith('4ST')) {
    tokens.push({ token: '4ST+', meaning: 'Hazmat 4-Spiral High-Impulse Hose' });
    detectedHoseType = '4-Spiral (4ST+)';
  } else if (upper.startsWith('R15')) {
    tokens.push({ token: 'R15', meaning: 'Hazmat 6-Spiral Extreme Pressure Hose (SAE 100R15)' });
    detectedHoseType = '6-Spiral (SAE 100R15)';
  } else if (/^GST\d/.test(upper)) {
    tokens.push({ token: 'GST', meaning: 'Hazmat General Purpose / Solvent Hose' });
    detectedHoseType = 'GP / Solvent (GST)';
  } else if (upper.startsWith('XC2') || upper.startsWith('XC-')) {
    tokens.push({ token: 'XC2', meaning: 'Hazmat Flame Resistant Hose' });
    detectedHoseType = 'Flame Resistant (XC2)';
  } else if (/\b\d{1,2}GS/.test(upper) || upper.includes('GSP')) {
    tokens.push({ token: 'GS / GSP', meaning: 'GlobalSpiral (4-Spiral / High Pressure) Hose Series' });
    detectedHoseType = '4-spiral';
  } else if (/\b\d{1,2}G\d/.test(upper) || upper.includes('G16') || upper.includes('G12')) {
    tokens.push({ token: 'G', meaning: 'Gates MegaCrimp / G-Series Braided Hose Coupling' });
    detectedHoseType = 'Wire braid';
  }

  // Dash size detection (first two digits or -XX)
  const dashMatch =
    upper.match(/(?:R2AT|R1AT|4SP|4SH|4ST|R15|GST|R8-|R4-|XC2\s*-\s*|XC-)(\d{2})/) ||
    upper.match(/(?:^|\s|-)(\d{2})(?:G|GS|J|M|F|B|N|O|FL|S|L)/) ||
    upper.match(/(\d{2})/);
  if (dashMatch && DASH_INCH_MAP[dashMatch[1]]) {
    detectedSize = DASH_INCH_MAP[dashMatch[1]];
    tokens.push({ token: dashMatch[1], meaning: `Dash size ${detectedSize}` });
  }

  // Thread / End Standard tokens (never conflated)
  if (upper.includes('FLH') || upper.startsWith('FL6') || upper.startsWith('FL9')) {
    detectedStandard = 'SAE Code 62';
    detectedConnectionType = '4-Bolt Heavy Flange (6000 PSI)';
    tokens.push({ token: upper.startsWith('FL6') ? 'FL6' : upper.startsWith('FL9') ? 'FL9' : 'FLH', meaning: 'SAE Code 62 Heavy 4-Bolt Flange Head' });
  } else if (upper.startsWith('FL3') || upper.includes('FL') || upper.includes('LH')) {
    detectedStandard = 'SAE Code 61';
    detectedConnectionType = '4-Bolt Standard Flange';
    tokens.push({ token: upper.startsWith('FL3') ? 'FL3' : upper.includes('FL') ? 'FL' : 'LH', meaning: 'SAE Code 61 4-Bolt Flange Head' });
  } else if (upper.includes('FORFS') || upper.includes('FFOR') || upper.includes('ORFS') || upper.startsWith('ORSAE')) {
    detectedStandard = 'ORFS';
    detectedConnectionType = upper.includes('FORFS') || upper.includes('FFOR') || upper.startsWith('ORFSF') ? 'Female ORFS Swivel' : 'ORFS Flat Face';
    tokens.push({ token: upper.includes('FFOR') ? 'FFOR' : 'ORFS', meaning: 'O-Ring Face Seal (SAE J1453)' });
  } else if (upper.startsWith('JICF') || upper.startsWith('JICM') || upper.includes('FJX') || upper.includes('MJ') || /\d{2}J/.test(upper)) {
    detectedStandard = 'JIC 37°';
    detectedConnectionType = upper.startsWith('JICF') || upper.includes('FJX') ? 'Female JIC 37° Swivel' : 'Male JIC 37° Flare';
    tokens.push({ token: upper.includes('FJX') ? 'FJX' : upper.startsWith('JIC') ? 'JIC' : 'J', meaning: 'JIC 37° Flare (SAE J514)' });
  } else if (upper.includes('DKOL') || upper.includes('FDLOR') || upper.includes('DL') || /^MET[FM]?(?:45|90)?\d{2}L/.test(upper)) {
    detectedStandard = 'DIN Light Series';
    detectedConnectionType = 'Female DIN 24° Cone O-Ring (Light)';
    tokens.push({ token: upper.includes('FDLOR') ? 'FDLOR' : upper.startsWith('MET') ? 'MET..L' : 'DKOL', meaning: 'DIN 24° Cone Light Series (L)' });
  } else if (upper.includes('DKOS') || upper.includes('FDHOR') || upper.includes('DS') || /^MET[FM]?(?:45|90)?\d{2}S/.test(upper)) {
    detectedStandard = 'DIN Heavy Series';
    detectedConnectionType = 'Female DIN 24° Cone O-Ring (Heavy)';
    tokens.push({ token: upper.includes('FDHOR') ? 'FDHOR' : upper.startsWith('MET') ? 'MET..S' : 'DKOS', meaning: 'DIN 24° Cone Heavy Series (S)' });
  } else if (upper.startsWith('BSPF') || upper.startsWith('BSPM') || upper.includes('FBSP') || upper.includes('MBSP') || upper.includes('BSPP')) {
    detectedStandard = 'BSPP';
    detectedConnectionType = 'BSPP 60° Cone / Parallel Pipe';
    tokens.push({ token: upper.startsWith('BSP') ? 'BSPF/M' : 'BSPP', meaning: 'British Standard Pipe Parallel (ISO 228-1)' });
  } else if (upper.includes('BSPT')) {
    detectedStandard = 'BSPT';
    detectedConnectionType = 'British Standard Pipe Taper';
    tokens.push({ token: 'BSPT', meaning: 'British Standard Pipe Taper (ISO 7-1)' });
  } else if (upper.includes('FKM') || upper.includes('KMT')) {
    detectedStandard = 'Komatsu metric 30°';
    detectedConnectionType = 'Komatsu 30° Metric Flare';
    tokens.push({ token: upper.includes('FKM') ? 'FKM' : 'KMT', meaning: 'Komatsu Metric 30° Flare (JIS B 8363)' });
  } else if (upper.includes('MP') || /\d{2}N\b/.test(upper) || upper.includes('NPT')) {
    detectedStandard = 'NPT';
    detectedConnectionType = 'Male NPTF Taper Pipe';
    tokens.push({ token: 'N / MP', meaning: 'NPT / NPTF National Pipe Taper' });
  } else if (/^(D560000|D220000|D200000|D660022|D770000|DIBT)/.test(upper)) {
    tokens.push({ token: upper.slice(0, 7), meaning: 'Hazmat Hose Ferrule / Interlock Collar' });
  }

  // Match against imported Gates abbreviation reference dictionary (longest match first)
  if (gatesRefs.length > 0) {
    const sortedRefs = [...gatesRefs].sort((a, b) => b.abbreviation.length - a.abbreviation.length);
    const seenAbbr = new Set<string>();
    for (const ref of sortedRefs) {
      const abbr = ref.abbreviation.trim().toUpperCase();
      if (abbr.length < 3) continue;
      if (upper.includes(abbr) && !seenAbbr.has(abbr)) {
        seenAbbr.add(abbr);
        tokens.push({
          token: ref.abbreviation,
          meaning: `Gates #${ref.number || '—'}: ${ref.description}`,
        });
        if (tokens.length >= 8) break;
      }
    }
  }

  // Angle tokens
  if (upper.includes('90M')) {
    detectedAngle = '90° (Medium Drop)';
    tokens.push({ token: '90M', meaning: '90° Elbow, Medium Drop' });
  } else if (upper.includes('90S') || upper.includes('9S')) {
    detectedAngle = '90° (Short Drop)';
    tokens.push({ token: upper.includes('90S') ? '90S' : '9S', meaning: '90° Elbow, Short Drop' });
  } else if (upper.includes('90L')) {
    detectedAngle = '90° (Long Drop)';
    tokens.push({ token: '90L', meaning: '90° Elbow, Long Drop' });
  } else if (upper.includes('90')) {
    detectedAngle = '90°';
    tokens.push({ token: '90', meaning: '90° Elbow' });
  } else if (upper.includes('45')) {
    detectedAngle = '45°';
    tokens.push({ token: '45', meaning: '45° Elbow' });
  }

  if (tokens.length === 0) return null;

  return {
    detectedStandard,
    detectedSize,
    detectedAngle,
    detectedHoseType,
    detectedConnectionType,
    tokenBreakdown: tokens,
    reasoning:
      'Pattern-based hydraulic nomenclature breakdown only. Supplier and Gates cross-reference codes are never fabricated when absent from the catalogue.',
  };
}

function getMissingFields(record: FittingRecord): string[] {
  const missing: string[] = [];
  if (!record.jachrisCode?.trim()) missing.push('Jachris code');
  if (!record.regularCode?.trim()) missing.push('Regular code');
  if (!record.supplierItemCode?.trim()) missing.push('Hazmat / Supplier code');
  if (!record.gatesCode?.trim()) missing.push('Gates code');
  if (!record.threadType?.trim()) missing.push('Thread type');
  return missing;
}

function findSimilarRecords(
  query: string,
  catalogue: FittingRecord[],
  excludeId?: string,
  gatesRefs: GatesReferenceRecord[] = []
): FittingRecord[] {
  const qCompact = compact(query);
  const qUpper = norm(query);
  const pattern = interpretFittingPattern(query, gatesRefs);

  const scored = catalogue
    .filter((item) => item.id !== excludeId)
    .map((item) => {
      let score = 0;
      const fields = [item.jachrisCode, item.regularCode, item.supplierItemCode, item.gatesCode];
      for (const f of fields) {
        const fc = compact(f || '');
        if (!fc) continue;
        if (fc.includes(qCompact) || qCompact.includes(fc)) score += 40;
        let prefix = 0;
        while (prefix < fc.length && prefix < qCompact.length && fc[prefix] === qCompact[prefix]) {
          prefix++;
        }
        score += prefix * 3;
      }

      if (pattern?.detectedStandard && item.threadType.toLowerCase().includes(pattern.detectedStandard.toLowerCase())) {
        score += 18;
      }
      if (pattern?.detectedAngle && item.angle && pattern.detectedAngle.includes(item.angle)) {
        score += 10;
      }
      if (qUpper && item.description.toUpperCase().includes(qUpper)) {
        score += 20;
      }
      return { item, score };
    })
    .filter((entry) => entry.score >= 18)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((entry) => entry.item);

  return scored;
}

function findMatchingHazmatStock(query: string, hazmatStock: HazmatStockRecord[]): HazmatStockRecord[] {
  const qNorm = norm(query);
  const qCompact = compact(query);
  if (!qNorm || hazmatStock.length === 0) return [];

  const exact: HazmatStockRecord[] = [];
  const partial: HazmatStockRecord[] = [];

  for (const s of hazmatStock) {
    const candidates = [s.customerStockCode, s.stockCode, s.hazmatCode].filter(Boolean);
    const isExact = candidates.some((c) => norm(c) === qNorm || compact(c) === qCompact);
    if (isExact) {
      exact.push(s);
    } else if (
      candidates.some((c) => norm(c).includes(qNorm) || (qCompact.length >= 3 && compact(c).includes(qCompact))) ||
      (qNorm.length >= 4 && s.itemDescription.toUpperCase().includes(qNorm))
    ) {
      partial.push(s);
    }
  }

  return [...exact, ...partial].slice(0, 8);
}

/**
 * Core Fitting Decoding Engine executing strict matching priority:
 * 1. Exact Jachris code
 * 2. Exact regular code
 * 3. Exact supplier code (+ Gates code)
 * 4. Partial code match
 * 5. Deterministic pattern-based interpretation (+ Hazmat stock cross-reference)
 */
export function decodeSingleCode(
  rawQuery: string,
  catalogue: FittingRecord[],
  hazmatStock: HazmatStockRecord[] = [],
  gatesRefs: GatesReferenceRecord[] = []
): SingleDecodeResult {
  const queryTrimmed = rawQuery.trim();
  const qNorm = norm(queryTrimmed);
  const qCompact = compact(queryTrimmed);

  if (!queryTrimmed) {
    return {
      query: '',
      matchType: 'NOT_FOUND',
      confidence: 'NONE',
      partialMatches: [],
      similarMatches: [],
      hazmatStockMatches: [],
      missingFields: [],
    };
  }

  const hazmatStockMatches = findMatchingHazmatStock(queryTrimmed, hazmatStock);

  // 1. Exact Jachris code match (must have non-empty jachrisCode)
  const exactJachris = catalogue.find(
    (f) => f.jachrisCode && (norm(f.jachrisCode) === qNorm || compact(f.jachrisCode) === qCompact)
  );
  if (exactJachris) {
    return {
      query: queryTrimmed,
      matchType: 'EXACT_JACHRIS',
      confidence: 'CONFIRMED',
      exactMatch: exactJachris,
      partialMatches: [],
      similarMatches: findSimilarRecords(queryTrimmed, catalogue, exactJachris.id, gatesRefs),
      hazmatStockMatches,
      missingFields: getMissingFields(exactJachris),
    };
  }

  // 2. Exact regular code match
  const exactRegular = catalogue.find(
    (f) => f.regularCode && (norm(f.regularCode) === qNorm || compact(f.regularCode) === qCompact)
  );
  if (exactRegular) {
    return {
      query: queryTrimmed,
      matchType: 'EXACT_REGULAR',
      confidence: 'CONFIRMED',
      exactMatch: exactRegular,
      partialMatches: [],
      similarMatches: findSimilarRecords(queryTrimmed, catalogue, exactRegular.id, gatesRefs),
      hazmatStockMatches,
      missingFields: getMissingFields(exactRegular),
    };
  }

  // 3. Exact supplier item code match
  const exactSupplier = catalogue.find(
    (f) =>
      f.supplierItemCode &&
      (norm(f.supplierItemCode) === qNorm || compact(f.supplierItemCode) === qCompact)
  );
  if (exactSupplier) {
    return {
      query: queryTrimmed,
      matchType: 'EXACT_SUPPLIER',
      confidence: 'CONFIRMED',
      exactMatch: exactSupplier,
      partialMatches: [],
      similarMatches: findSimilarRecords(queryTrimmed, catalogue, exactSupplier.id, gatesRefs),
      hazmatStockMatches,
      missingFields: getMissingFields(exactSupplier),
    };
  }

  // 3b. Exact Gates code match
  const exactGates = catalogue.find(
    (f) => f.gatesCode && (norm(f.gatesCode) === qNorm || compact(f.gatesCode) === qCompact)
  );
  if (exactGates) {
    return {
      query: queryTrimmed,
      matchType: 'EXACT_GATES',
      confidence: 'CONFIRMED',
      exactMatch: exactGates,
      partialMatches: [],
      similarMatches: findSimilarRecords(queryTrimmed, catalogue, exactGates.id, gatesRefs),
      hazmatStockMatches,
      missingFields: getMissingFields(exactGates),
    };
  }

  // 4. Partial code matches across Jachris, regular, supplier, and Gates codes
  const partialMatches = catalogue
    .filter((f) => {
      const candidates = [f.jachrisCode, f.regularCode, f.supplierItemCode, f.gatesCode, f.description];
      return candidates.some((c) => {
        if (!c) return false;
        return norm(c).includes(qNorm) || (qCompact.length >= 3 && compact(c).includes(qCompact));
      });
    })
    .slice(0, 12);

  if (partialMatches.length > 0) {
    return {
      query: queryTrimmed,
      matchType: 'PARTIAL',
      confidence: 'HIGH',
      partialMatches,
      similarMatches: [],
      hazmatStockMatches,
      patternInterpretation: interpretFittingPattern(queryTrimmed, gatesRefs) ?? undefined,
      missingFields: [],
      warning: `No exact single-record match for "${queryTrimmed}". Showing ${partialMatches.length} partial catalogue match(es).`,
    };
  }

  // 5. Pattern-based deterministic interpretation (+ Hazmat stock cross-ref if present)
  const pattern = interpretFittingPattern(queryTrimmed, gatesRefs);
  const similar = findSimilarRecords(queryTrimmed, catalogue, undefined, gatesRefs);

  if (pattern || hazmatStockMatches.length > 0) {
    return {
      query: queryTrimmed,
      matchType: 'PATTERN',
      confidence: hazmatStockMatches.length > 0 ? 'HIGH' : 'MEDIUM',
      partialMatches: [],
      similarMatches: similar,
      hazmatStockMatches,
      patternInterpretation: pattern ?? undefined,
      missingFields: hazmatStockMatches.length > 0
        ? ['Full fitting attributes in main Fittings table']
        : ['Confirmed catalogue record', 'Hazmat / Supplier code', 'Gates cross-reference'],
      warning:
        hazmatStockMatches.length > 0
          ? `"${queryTrimmed}" matched ${hazmatStockMatches.length} record(s) in the Hazmat Stock cross-reference sheet.`
          : `"${queryTrimmed}" was not found in the catalogue database. Pattern interpretation is provided below without fabricating supplier or Gates codes.`,
    };
  }

  return {
    query: queryTrimmed,
    matchType: 'NOT_FOUND',
    confidence: 'NONE',
    partialMatches: [],
    similarMatches: similar,
    hazmatStockMatches: [],
    missingFields: ['Jachris catalogue record', 'Regular code', 'Hazmat / Supplier code', 'Gates code'],
    warning: `No exact or partial match found for "${queryTrimmed}". Verify the code or ask an administrator to register it in the catalogue.`,
  };
}
