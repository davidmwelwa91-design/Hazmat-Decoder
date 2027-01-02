import {
  EquipmentPartInput,
  EquipmentPartLookupMatch,
  EquipmentPartRecord,
  EquipmentSystemGroup,
} from '../types/equipmentPart';
import { findAftermarketCodeMatch } from '../data/aftermarketFilterCrossRefs';

export const EQUIPMENT_SYSTEM_GROUPS: EquipmentSystemGroup[] = [
  'Filters & Service Kits',
  'Engine & Exhaust',
  'Hydraulics & Steering',
  'Transmission & Driveline',
  'Brakes, Axles & Final Drive',
  'Bucket, Lip & G.E.T.',
  'Cab, HVAC & Electrical',
  'Tyres & Wheel Handler',
  'Chassis, Guards & Fasteners',
];

export interface CsvParseOptions {
  equipmentMake?: string;
  equipmentModel?: string;
}

export function normalizeLookupCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function parseCsvMatrix(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        value += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        value += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(value);
        value = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(value);
        rows.push(row);
        row = [];
        value = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(value);
        rows.push(row);
        row = [];
        value = '';
      } else {
        value += ch;
      }
    }
  }

  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }

  return rows;
}

function cleanSingleSegment(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeBrandValue(rawBrand: string, rawBrandCode: string, fullDescription: string): string {
  const primary = cleanSingleSegment(rawBrand);
  const secondary = cleanSingleSegment(rawBrandCode);
  const picked = primary || secondary;
  const upper = picked.toUpperCase();

  if (!upper || upper === 'UNSPECIFIED' || upper === 'UNSPECIFIC') {
    if (/\bK[M]?OMATSU\b/i.test(fullDescription)) return 'KOMATSU';
    if (/\bIMT\b/i.test(fullDescription)) return 'IMT';
    if (/\bCUMMINS\b/i.test(fullDescription)) return 'CUMMINS';
    if (/\bNTN\b/i.test(fullDescription)) return 'NTN';
    if (/\bGET\s*HENS/i.test(fullDescription)) return 'GET HENSLEY';
    return 'Unspecified';
  }
  if (upper === 'IMT PARTS') return 'IMT';
  if (upper === 'GENERIC/AFTER MARKET' || upper === 'GENERIC') return 'Generic / Aftermarket';
  return picked.toUpperCase() === 'KOMATSU' ? 'KOMATSU' : picked;
}

export function extractMachineSeries(
  fullDescription: string,
  defaultModel = 'WA500',
): string {
  const upper = fullDescription.toUpperCase();
  if (/\bWA500-6R\b/.test(upper)) return 'WA500-6R';
  if (/\bWAN?500-6R\b/.test(upper)) return 'WA500-6R';
  if (/\bWA500-6\b/.test(upper)) return 'WA500-6';
  if (/\bWA500-3\b/.test(upper)) return 'WA500-3';
  if (/\bWA500A\b/.test(upper)) return 'WA500A';
  if (/\bWA500R\b/.test(upper)) return 'WA500R';
  if (/\bWA500\b/.test(upper)) return 'WA500';
  return defaultModel;
}

function isServiceOrChangeOutKit(fullDescription: string, itemCode: string): boolean {
  const upperDesc = fullDescription.toUpperCase();
  const upperCode = itemCode.toUpperCase();
  return (
    upperDesc.includes('SERVICE KIT') ||
    upperDesc.includes('CHANGE OUT') ||
    upperCode.endsWith('+')
  );
}

function isOemCodeSegment(seg: string): boolean {
  const trimmed = cleanSingleSegment(seg).replace(/[;:]+$/g, '');
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();

  // Reject pure labels, brands, machine models, fleet asset IDs, weights, threads, and tyre specs
  if (
    /^(KOMATSU|KMOMATSU|IMT|NTN|CUMMINS|LOADER|FRONT END|WA500.*|WAN500.*|SFD\d[\d-]*|UNSPECIFIED|UNSPECIFIC)$/i.test(
      upper,
    )
  ) {
    return false;
  }
  if (/^\d+(\.\d+)?\s*(KG|MM|CM|L|LT|LTR|HR|TONE|V|VOLT|BAR|SQUARE)$/i.test(upper)) {
    return false;
  }
  if (/^(TYRE SIZE|GRD|GROSS WEIGHT|P\/N)\b/i.test(upper)) {
    return false;
  }
  if (/\b(CAPACITY|CLASS|TONE|SLAG BUCKET|CUTTING EDGE|RUBBER|DOOR|CABIN)\b/i.test(upper)) {
    return false;
  }
  // Thread/imperial hardware dimensions like 1-1/4, 1 1/4, 1-1/4-7X4, 1-8X4 1/4, M12
  if (
    /^\d+([-\s]+\d+\/\d+)?(-\d+)?(X\d+([-\s]+\d+\/\d+)?)?$/i.test(upper) &&
    upper.includes('/')
  ) {
    return false;
  }
  if (/^M\d+(\.\d+)?$/i.test(upper)) {
    return false;
  }
  if (!/\d/.test(upper)) {
    return false;
  }
  // Dotted or hyphenated/slashed/colon OEM PNs without multiple prose words
  if (/^[A-Z0-9]{2,}([\/\-:.][A-Z0-9]+)+$/i.test(upper)) return true;
  // Digit-grouped PNs like "07 0712 0025"
  if (/^\d{2,4}(\s+\d{2,4}){2,4}$/.test(upper)) return true;
  // Compact alphanumeric PNs containing digits (e.g. 60020124, 3B287930, 9B015930, EW7823)
  if (/^[A-Z0-9]{5,}$/i.test(upper) && !/^\d+MM$/i.test(upper)) return true;
  return false;
}

function stripLeadingBrandOrModelPrefix(rawPn: string): string {
  let clean = cleanSingleSegment(rawPn);
  // Strip repeated identical space-separated part numbers like "7823-34-3007 7823-34-3007"
  const tokens = clean.split(/\s+/);
  if (tokens.length === 2 && tokens[0].toUpperCase() === tokens[1].toUpperCase()) {
    clean = tokens[0];
  }
  // Strip leading brand/model prefix followed by whitespace
  clean = clean.replace(/^(KOMATSU|KMOMATSU|IMT|WAN?500(?:-\d+R?)?)\s+/i, '').trim();
  // Clean trailing colons/semicolons
  clean = clean.replace(/[;:]+$/g, '').trim();
  return clean;
}

export function extractPartNumbersAndNotes(
  fullDescription: string,
  rawCsvPartNumber: string,
  itemCode: string,
): {
  partNumber: string;
  alternatePartNumbers: string[];
  cleanDescription: string;
  extractedNotes: string[];
} {
  const notes: string[] = [];
  const fleetRefMatch = fullDescription.match(/\b(SFD\d{3,}(?:-\d+)?)\b/i);
  if (fleetRefMatch) {
    notes.push(`Fleet/Cross Ref: ${fleetRefMatch[1].toUpperCase()}`);
  }
  const tyreMatch = fullDescription.match(/TYRE SIZE:\s*([A-Z0-9./-]+)/i);
  if (tyreMatch) {
    notes.push(`Tyre Size: ${tyreMatch[1].toUpperCase()}`);
  }
  if (/\bGET HENS/i.test(fullDescription)) {
    notes.push('GET Hensley hardware spec');
  }

  // Handle kits first: kits use Item Code (e.g. WA500250+) and legitimately lack single OEM PN
  if (isServiceOrChangeOutKit(fullDescription, itemCode)) {
    return {
      partNumber: '',
      alternatePartNumbers: [],
      cleanDescription: cleanSingleSegment(fullDescription),
      extractedNotes: notes,
    };
  }

  const candidates: string[] = [];
  const seenNorm = new Set<string>();
  const addCandidate = (value: string) => {
    const cleaned = stripLeadingBrandOrModelPrefix(value);
    if (!cleaned || !isOemCodeSegment(cleaned)) return;
    const norm = cleaned.toUpperCase();
    if (!seenNorm.has(norm)) {
      seenNorm.add(norm);
      candidates.push(cleaned);
    }
  };

  // 1. Inspect semicolon-separated segments from Full Description (reverse priority: last valid OEM PN is usually primary)
  const segments = fullDescription
    .split(';')
    .map((s) => cleanSingleSegment(s))
    .filter(Boolean);

  const descCandidates: string[] = [];
  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i];
    const segStripped = stripLeadingBrandOrModelPrefix(seg);
    if (isOemCodeSegment(segStripped)) {
      descCandidates.push(segStripped);
      continue;
    }
    // Handle trailing code in space-delimited description like "GREASE CARTRIDGE SYG2-1000LI-A"
    const trailingTokenMatch = seg.match(/\b([A-Z]{2,}\d+-[A-Z0-9-]+|\d{3,}-\d{2,}-\d{3,})\b$/i);
    if (trailingTokenMatch && isOemCodeSegment(trailingTokenMatch[1])) {
      descCandidates.push(trailingTokenMatch[1].trim());
    }
  }

  // 2. Inspect rawCsvPartNumber if provided (from 00000259-1.csv)
  const cleanedRaw = stripLeadingBrandOrModelPrefix(rawCsvPartNumber);
  if (cleanedRaw && isOemCodeSegment(cleanedRaw)) {
    addCandidate(cleanedRaw);
  }

  // 3. Add description-extracted OEM codes (preserving primary if not yet set, or adding alternates)
  for (const c of descCandidates) {
    addCandidate(c);
  }

  const partNumber = candidates[0] || '';
  const alternatePartNumbers = candidates.slice(1, 11);

  // Build readable clean description without trailing redundant PN/brand clutter if clear
  const cleanDescription = cleanSingleSegment(
    fullDescription
      .replace(/;+\s*$/g, '')
      .replace(/\bKMOMATSU\b/gi, 'KOMATSU'),
  );

  return {
    partNumber,
    alternatePartNumbers,
    cleanDescription,
    extractedNotes: notes,
  };
}

export function inferEquipmentSystemGroup(
  fullDescription: string,
  stockGroup: string,
): EquipmentSystemGroup {
  const desc = fullDescription.toUpperCase();
  const group = stockGroup.toUpperCase();

  if (
    group.includes('FILTER') ||
    group.includes('SERVICE KIT') ||
    group.includes('GREASE') ||
    /\b(FILTER|ELEMENT|CARTRIDGE|STRAINER|BREATHER|SERVICE KIT|CHANGE OUT|GREASE CARTRIDGE)\b/.test(
      desc,
    )
  ) {
    return 'Filters & Service Kits';
  }

  if (
    /\b(ENGINE|TURBO|MUFFLER|EXHAUST|RADIATOR|COOLER|ALTERNATOR|STARTER|BELT|V-BELT|INJECTOR|FUEL|EGR|FAN BLADE|THERMOSTAT|WATER PUMP|OIL COOLER|AIR CLEANER)\b/.test(
      desc,
    )
  ) {
    return 'Engine & Exhaust';
  }

  if (
    /\b(TRANSMISSION|TORQUE CONVERTER|TORQUE-CONVERTER|ECMV|CLUTCH|PROPELLER|DRIVESHAFT|GEARBOX)\b/.test(
      desc,
    ) ||
    group.includes('T-MISSION') ||
    group.includes('GEARBOX')
  ) {
    return 'Transmission & Driveline';
  }

  if (
    /\b(BRAKE|AXLE|DIFFERENTIAL|FINAL DRIVE|PARKING BRAKE|CALIPER|HUB|PLANETARY|SPIDER)\b/.test(
      desc,
    )
  ) {
    return 'Brakes, Axles & Final Drive';
  }

  if (
    /\b(BUCKET|SLAG BUCKET|CUTTING EDGE|EDGE;|GET HENS|SHROUD|ADAPTER;\s*(LH|RH|R\.H|WELDED)|HEEL|KICK|RIB;\s*SUPPORT|TOOTH|TEETH|CONE;\s*W\/HEX)\b/.test(
      desc,
    )
  ) {
    return 'Bucket, Lip & G.E.T.';
  }

  if (
    group.includes('TYRE') ||
    /\b(TYRE|TIRE|WHEEL|RIM|TYRE HANDLER|TYRE GRAB|CHAIN;\s*TYRE)\b/.test(desc)
  ) {
    return 'Tyres & Wheel Handler';
  }

  if (
    /\b(CAB|CABIN|MONITOR|WIPER|GLASS|WINDOW|DOOR|MIRROR|SEAT|AIRCOND|AIRCON|A\/C|CONDENSER|COMPRESSOR;\s*A\/C|SWITCH|SENSOR|HARNESS|WIRING|RELAY|CONTROLLER|SOLENOID|LAMP|LIGHT|HORN|ALARM|TRIM|WEATHER|LATCH|LOCK|STEP;\s*LADDER)\b/.test(
      desc,
    )
  ) {
    return 'Cab, HVAC & Electrical';
  }

  if (
    /\b(HYD|HYDRAULIC|HOSE|CYLINDER|PUMP|VALVE|ACCUMULATOR|ORBITROL|STEERING|SEAL KIT|O-RING|ORING|OIL SEAL|BUSHING|PIN;\s*CYLINDER|SPHERICAL|CUSHION)\b/.test(
      desc,
    )
  ) {
    return 'Hydraulics & Steering';
  }

  return 'Chassis, Guards & Fasteners';
}

export function parseEquipmentPartsCsv(
  csvText: string,
  options: CsvParseOptions = {},
): { items: EquipmentPartInput[]; skippedRows: number } {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { items: [], skippedRows: 0 };
  }

  const headers = matrix[0].map((h) => cleanSingleSegment(h).toLowerCase());
  const findCol = (candidates: string[], startIndex = 0): number => {
    for (let i = startIndex; i < headers.length; i++) {
      const normalized = headers[i].replace(/\s+/g, ' ');
      if (candidates.includes(normalized)) return i;
    }
    return -1;
  };

  const fullDescCol = findCol(['full description', 'full_description', 'description']);
  const shortDescCol = findCol(['decription', 'short description', 'clean description']);
  const partNumberCol = findCol(['part numbers', 'part number', 'part_number', 'partnumber', 'pn']);
  const itemCodeCol = findCol(['item code', 'item_code', 'itemcode', 'stock code', 'code']);
  const typeCol = findCol(['type', 'procurement type', 'stock type']);
  const group1Col = findCol(['group', 'stock group']);
  const group2Col = group1Col >= 0 ? findCol(['group'], group1Col + 1) : -1;
  const classCol = findCol(['class', 'erp class']);
  const brand1Col = findCol(['brand', 'manufacturer']);
  const brand2Col = brand1Col >= 0 ? findCol(['brand'], brand1Col + 1) : -1;
  const abcCol = findCol(['abc class', 'abc']);
  const cyclicCol = findCol(['cyclic code', 'cyclic']);
  const movementCol = findCol(['movement type', 'movement']);
  const itemTypeCol = findCol(['item type', 'erp item type']);
  const makeCol = findCol(['equipment make', 'make', 'machine make']);
  const modelCol = findCol(['equipment model', 'model', 'machine model']);
  const seriesCol = findCol(['machine series', 'series', 'sub model', 'sub-model']);
  const systemGroupCol = findCol(['system group', 'system', 'category']);
  const altPnCol = findCol(['alternate part numbers', 'alternate part number', 'alt pn', 'supersession']);
  const notesCol = findCol(['notes', 'technical notes']);

  const defaultMake = cleanSingleSegment(options.equipmentMake || 'KOMATSU').toUpperCase() || 'KOMATSU';
  const defaultModel = cleanSingleSegment(options.equipmentModel || 'WA500').toUpperCase() || 'WA500';

  const items: EquipmentPartInput[] = [];
  const seenItemCodes = new Set<string>();
  let skippedRows = 0;

  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.every((c) => !c.trim())) continue;

    const fullDescription = cleanSingleSegment(
      (fullDescCol >= 0 ? row[fullDescCol] : row[0]) || '',
    );
    const itemCode = cleanSingleSegment(
      (itemCodeCol >= 0 ? row[itemCodeCol] : '') || '',
    );

    if (!itemCode && !fullDescription) {
      skippedRows++;
      continue;
    }

    const dedupeKey = itemCode.toUpperCase();
    if (dedupeKey && seenItemCodes.has(dedupeKey)) {
      skippedRows++;
      continue;
    }
    if (dedupeKey) seenItemCodes.add(dedupeKey);

    const rawPn = partNumberCol >= 0 ? row[partNumberCol] || '' : '';
    const extracted = extractPartNumbersAndNotes(fullDescription, rawPn, itemCode);

    const extraAlt = altPnCol >= 0
      ? (row[altPnCol] || '')
          .split(/[;|,]/)
          .map((s) => cleanSingleSegment(s))
          .filter((s) => s && s.toUpperCase() !== extracted.partNumber.toUpperCase())
      : [];

    const combinedAlt = Array.from(
      new Set([...extracted.alternatePartNumbers, ...extraAlt]),
    ).slice(0, 10);

    const stockGroup = cleanSingleSegment(
      (group1Col >= 0 ? row[group1Col] : '') || '',
    );
    const erpClass = cleanSingleSegment(
      (classCol >= 0 ? row[classCol] : '') ||
        (group2Col >= 0 ? row[group2Col] : '') ||
        '',
    );
    const rawBrand = brand1Col >= 0 ? row[brand1Col] || '' : '';
    const rawBrandCode = brand2Col >= 0 ? row[brand2Col] || '' : '';
    const brand = normalizeBrandValue(rawBrand, rawBrandCode, fullDescription);

    const equipmentMake =
      cleanSingleSegment(makeCol >= 0 ? row[makeCol] || '' : '').toUpperCase() || defaultMake;
    const equipmentModel =
      cleanSingleSegment(modelCol >= 0 ? row[modelCol] || '' : '').toUpperCase() || defaultModel;
    const machineSeries =
      cleanSingleSegment(seriesCol >= 0 ? row[seriesCol] || '' : '') ||
      extractMachineSeries(fullDescription, equipmentModel);

    const procurementType =
      cleanSingleSegment(typeCol >= 0 ? row[typeCol] || '' : '') ||
      (isServiceOrChangeOutKit(fullDescription, itemCode) ? 'Service Kit' : 'Unspecified');

    const systemGroup =
      cleanSingleSegment(systemGroupCol >= 0 ? row[systemGroupCol] || '' : '') ||
      inferEquipmentSystemGroup(fullDescription, stockGroup);

    const shortDescCandidate = shortDescCol >= 0 ? cleanSingleSegment(row[shortDescCol] || '') : '';
    const description =
      shortDescCandidate && shortDescCandidate.length >= 4
        ? shortDescCandidate.replace(/\bKMOMATSU\b/gi, 'KOMATSU')
        : extracted.cleanDescription;

    const abcVal = cleanSingleSegment(abcCol >= 0 ? row[abcCol] || '' : '');
    const cyclicCode = cleanSingleSegment(cyclicCol >= 0 ? row[cyclicCol] || '' : '');
    const movementType = cleanSingleSegment(movementCol >= 0 ? row[movementCol] || '' : '');
    const erpItemType = cleanSingleSegment(itemTypeCol >= 0 ? row[itemTypeCol] || '' : '');

    const rowNotes = notesCol >= 0 ? cleanSingleSegment(row[notesCol] || '') : '';
    const notes = Array.from(
      new Set([rowNotes, ...extracted.extractedNotes].filter(Boolean)),
    ).join(' • ');

    items.push({
      itemCode,
      partNumber: extracted.partNumber,
      alternatePartNumbers: combinedAlt,
      description: description || fullDescription || itemCode,
      fullDescription: fullDescription || description || itemCode,
      equipmentMake,
      equipmentModel,
      machineSeries,
      systemGroup,
      stockGroup: stockGroup || 'MOBILE- OTHER SPARES',
      procurementType,
      brand,
      abcClass: abcVal || (row.length >= 16 ? cleanSingleSegment(row[15] || '') : ''),
      cyclicCode: cyclicCode || 'Unspecified',
      movementType: movementType || 'Unspecified',
      erpItemType,
      erpClass,
      notes,
    });
  }

  return { items, skippedRows };
}

export function lookupEquipmentParts(
  parts: EquipmentPartRecord[],
  rawQuery: string,
): EquipmentPartLookupMatch[] {
  const query = cleanSingleSegment(rawQuery);
  if (!query) return [];

  const qUpper = query.toUpperCase();
  const qNorm = normalizeLookupCode(query);
  const tokens = qUpper.split(/\s+/).filter(Boolean);

  const matches: EquipmentPartLookupMatch[] = [];

  for (const part of parts) {
    const pnUpper = part.partNumber.trim().toUpperCase();
    const itemUpper = part.itemCode.trim().toUpperCase();
    const altUppers = (part.alternatePartNumbers || []).map((a) => a.trim().toUpperCase());

    if (pnUpper && pnUpper === qUpper) {
      matches.push({
        part,
        matchKind: 'EXACT_PART_NUMBER',
        matchedValue: part.partNumber,
        score: 1000,
      });
      continue;
    }

    const exactAlt = altUppers.find((a) => a === qUpper);
    if (exactAlt) {
      matches.push({
        part,
        matchKind: 'EXACT_ALTERNATE_PN',
        matchedValue: exactAlt,
        score: 950,
      });
      continue;
    }

    if (itemUpper && itemUpper === qUpper) {
      matches.push({
        part,
        matchKind: 'EXACT_ITEM_CODE',
        matchedValue: part.itemCode,
        score: 920,
      });
      continue;
    }

    if (qNorm.length >= 4) {
      const pnNorm = normalizeLookupCode(part.partNumber);
      const itemNorm = normalizeLookupCode(part.itemCode);
      const altNorms = altUppers.map((a) => normalizeLookupCode(a));
      if (pnNorm === qNorm || itemNorm === qNorm || altNorms.includes(qNorm)) {
        matches.push({
          part,
          matchKind: 'NORMALIZED_CODE',
          matchedValue: part.partNumber || part.itemCode,
          score: 880,
        });
        continue;
      }

      const aftermarketHit = findAftermarketCodeMatch(
        query,
        part.partNumber,
        part.alternatePartNumbers,
      );
      if (aftermarketHit) {
        matches.push({
          part,
          matchKind: 'AFTERMARKET_CROSS_REF',
          matchedValue: `${aftermarketHit.brand} ${aftermarketHit.code} → OEM ${part.partNumber || aftermarketHit.ref.oemPartNumber}`,
          score: 890,
        });
        continue;
      }
    }

    const haystack = [
      part.partNumber,
      part.itemCode,
      ...(part.alternatePartNumbers || []),
      part.description,
      part.fullDescription,
      part.brand,
      part.machineSeries,
      part.systemGroup,
      part.stockGroup,
      part.notes,
    ]
      .join(' ')
      .toUpperCase();

    const haystackNorm = normalizeLookupCode(
      `${part.partNumber} ${part.itemCode} ${(part.alternatePartNumbers || []).join(' ')}`,
    );

    const allTokensMatch = tokens.every(
      (t) => haystack.includes(t) || (t.length >= 4 && haystackNorm.includes(normalizeLookupCode(t))),
    );

    if (allTokensMatch) {
      let score = 300;
      if (pnUpper.startsWith(qUpper)) score += 250;
      else if (itemUpper.startsWith(qUpper)) score += 220;
      else if (pnUpper.includes(qUpper) || altUppers.some((a) => a.includes(qUpper))) score += 180;
      else if (part.description.toUpperCase().includes(qUpper)) score += 100;

      matches.push({
        part,
        matchKind: 'PARTIAL',
        matchedValue: part.partNumber || part.itemCode,
        score,
      });
    }
  }

  return matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.part.itemCode.localeCompare(b.part.itemCode);
  });
}
