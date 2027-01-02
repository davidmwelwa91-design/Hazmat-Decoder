import { normalizeLookupCode } from '../lib/equipmentPartExtractor';

export interface AftermarketFilterCrossRef {
  oemPartNumber: string;
  oemAltPartNumbers?: string[];
  componentType: string;
  donaldson?: string;
  fleetguard?: string;
  baldwin?: string;
  notes?: string;
}

export const AFTERMARKET_FILTER_CROSS_REFS: AftermarketFilterCrossRef[] = [
  // KOMATSU WA500-3 / WA500-6
  {
    oemPartNumber: '600-211-1340',
    oemAltPartNumbers: ['600-211-1231', '600-211-1341'],
    componentType: 'Engine Oil Filter (Full-Flow)',
    donaldson: 'P550520',
    fleetguard: 'LF9009',
    baldwin: 'BD7154',
    notes: 'Verify thread & bypass valve spec against SA6D140E / SAA6D140E engine serial',
  },
  {
    oemPartNumber: '600-311-3510',
    oemAltPartNumbers: ['600-311-3841'],
    componentType: 'Main Fuel Filter Cartridge',
    donaldson: 'P551313',
    fleetguard: 'FF5485',
    baldwin: 'BF7815',
    notes: 'High-efficiency fuel injection element',
  },
  {
    oemPartNumber: '600-319-4500',
    oemAltPartNumbers: ['600-319-5410'],
    componentType: 'Fuel Water Separator / Pre-Filter',
    donaldson: 'P551000',
    fleetguard: 'FS1000',
    baldwin: 'BF1259',
    notes: 'Spin-on water separator with drain bowl port',
  },
  {
    oemPartNumber: '600-411-1171',
    oemAltPartNumbers: ['600-411-1581'],
    componentType: 'Coolant Corrosion Resistor Filter',
    donaldson: 'P552071',
    fleetguard: 'WF2071',
    baldwin: 'BW5071',
    notes: 'Pre-charged DCA4 chemical additive spin-on',
  },
  {
    oemPartNumber: '600-185-6110',
    oemAltPartNumbers: ['600-185-4110'],
    componentType: 'Primary (Outer) Air Filter Element',
    donaldson: 'P781039',
    fleetguard: 'AF25708',
    baldwin: 'RS3998',
  },
  {
    oemPartNumber: '600-185-6120',
    oemAltPartNumbers: ['600-185-4120'],
    componentType: 'Safety (Inner) Air Filter Element',
    donaldson: 'P781098',
    fleetguard: 'AF25709',
    baldwin: 'RS3999',
  },
  {
    oemPartNumber: '421-07-12312',
    oemAltPartNumbers: ['427-07-22120'],
    componentType: 'Cab Aircon Fresh Air Filter',
    donaldson: 'P500222',
    fleetguard: 'AF55740',
    baldwin: 'PA4982',
  },
  {
    oemPartNumber: '712-85-11731',
    componentType: 'Hydraulic Pilot / Servo Filter',
    donaldson: 'P550251',
    fleetguard: 'HF6553',
    baldwin: 'BT8851-MPG',
  },
  {
    oemPartNumber: '07063-01383',
    oemAltPartNumbers: ['209-60-77530', '426-60-65230'],
    componentType: 'Hydraulic Tank Return Filter',
    donaldson: 'P550702',
    fleetguard: 'HF35362',
    baldwin: 'PT9371-MPG',
  },
  {
    oemPartNumber: '421-43-27920',
    oemAltPartNumbers: ['424-16-11140'],
    componentType: 'Transmission / Steering Oil Filter',
    donaldson: 'P550425',
    fleetguard: 'HF6586',
    baldwin: 'BT839-10',
  },

  // CATERPILLAR 980H / 980K / 336D / 336E
  {
    oemPartNumber: '1R-1808',
    oemAltPartNumbers: ['1R-0716'],
    componentType: 'Engine Oil Filter (Spin-On)',
    donaldson: 'P551808',
    fleetguard: 'LF17511',
    baldwin: 'B7299',
    notes: 'CAT C13 / C15 standard high-efficiency engine lube filter',
  },
  {
    oemPartNumber: '1R-0749',
    oemAltPartNumbers: ['1R-0751'],
    componentType: 'Secondary Fuel Filter (2-Micron)',
    donaldson: 'P551311',
    fleetguard: 'FF5319',
    baldwin: 'BF7587',
  },
  {
    oemPartNumber: '326-1644',
    oemAltPartNumbers: ['326-1643', '1R-0770'],
    componentType: 'Primary Fuel / Water Separator',
    donaldson: 'P551010',
    fleetguard: 'FS19947',
    baldwin: 'BF1399-SP',
  },
  {
    oemPartNumber: '1R-0777',
    oemAltPartNumbers: ['126-1817', '1R-0735'],
    componentType: 'Hydraulic / Transmission Return Filter',
    donaldson: 'P165569',
    fleetguard: 'HF6587',
    baldwin: 'BT8861-MPG',
  },
  {
    oemPartNumber: '131-8822',
    oemAltPartNumbers: ['142-1339'],
    componentType: 'Primary (Outer) Air Filter Element',
    donaldson: 'P532503',
    fleetguard: 'AF25139M',
    baldwin: 'RS3517',
  },
  {
    oemPartNumber: '131-8821',
    oemAltPartNumbers: ['142-1404'],
    componentType: 'Safety (Inner) Air Filter Element',
    donaldson: 'P532504',
    fleetguard: 'AF25138M',
    baldwin: 'RS3518',
  },
  {
    oemPartNumber: '245-7823',
    oemAltPartNumbers: ['293-1137'],
    componentType: 'Cab Air Filter Element',
    donaldson: 'P611857',
    fleetguard: 'AF55712',
    baldwin: 'PA5358',
  },

  // HITACHI ZX470-5G (ISUZU 6WG1)
  {
    oemPartNumber: '4658521',
    oemAltPartNumbers: ['8-98018858-0'],
    componentType: 'Engine Oil Filter Element',
    donaldson: 'P502458',
    fleetguard: 'LF16368',
    baldwin: 'B7327',
  },
  {
    oemPartNumber: '4649267',
    oemAltPartNumbers: ['8-98008840-0'],
    componentType: 'Main Fuel Filter Cartridge',
    donaldson: 'P502421',
    fleetguard: 'FF5788',
    baldwin: 'PF7982',
  },
  {
    oemPartNumber: '4679981',
    oemAltPartNumbers: ['4676385'],
    componentType: 'Fuel Pre-Filter / Water Separator',
    donaldson: 'P502463',
    fleetguard: 'FS19914',
    baldwin: 'BF7925',
  },
  {
    oemPartNumber: '4448402',
    oemAltPartNumbers: ['4656608'],
    componentType: 'Hydraulic Tank Return Filter Element',
    donaldson: 'P502446',
    fleetguard: 'HF35478',
    baldwin: 'PT9415-MPG',
  },
  {
    oemPartNumber: '4661289',
    oemAltPartNumbers: ['4294130'],
    componentType: 'Hydraulic Pilot Filter Element',
    donaldson: 'P502441',
    fleetguard: 'HF35519',
    baldwin: 'H9072',
  },
  {
    oemPartNumber: '4459548',
    oemAltPartNumbers: ['4459549'],
    componentType: 'Primary / Safety Air Filter Set',
    donaldson: 'P781039',
    fleetguard: 'AF26401',
    baldwin: 'RS4989',
  },

  // VOLVO L220G / L220H (VOLVO D13)
  {
    oemPartNumber: '20430751',
    oemAltPartNumbers: ['21707133'],
    componentType: 'Engine Oil Filter (Full-Flow)',
    donaldson: 'P550519',
    fleetguard: 'LF3675',
    baldwin: 'B7225',
  },
  {
    oemPartNumber: '21707132',
    oemAltPartNumbers: ['477556'],
    componentType: 'Engine Oil Bypass Filter',
    donaldson: 'P550425',
    fleetguard: 'LF17502',
    baldwin: 'B7685',
  },
  {
    oemPartNumber: '20976003',
    oemAltPartNumbers: ['22480372'],
    componentType: 'Main Fuel Filter (Spin-On)',
    donaldson: 'P550529',
    fleetguard: 'FF5507',
    baldwin: 'BF7814',
  },
  {
    oemPartNumber: '11110683',
    oemAltPartNumbers: ['21380488'],
    componentType: 'Fuel Water Separator Filter',
    donaldson: 'P551855',
    fleetguard: 'FS19966',
    baldwin: 'BF1385-SPS',
  },
  {
    oemPartNumber: '14530989',
    oemAltPartNumbers: ['11707077'],
    componentType: 'Hydraulic Tank Return Filter',
    donaldson: 'P574195',
    fleetguard: 'HF35512',
    baldwin: 'PT9422-MPG',
  },
  {
    oemPartNumber: '11110283',
    oemAltPartNumbers: ['11110284'],
    componentType: 'Primary / Safety Air Filter',
    donaldson: 'P785390',
    fleetguard: 'AF26397',
    baldwin: 'RS5387',
  },
];

const BY_OEM_NORM = new Map<string, AftermarketFilterCrossRef>();
const BY_AFTERMARKET_NORM = new Map<
  string,
  Array<{ ref: AftermarketFilterCrossRef; brand: 'Donaldson' | 'Fleetguard' | 'Baldwin'; code: string }>
>();

for (const entry of AFTERMARKET_FILTER_CROSS_REFS) {
  const oemCodes = [entry.oemPartNumber, ...(entry.oemAltPartNumbers || [])];
  for (const code of oemCodes) {
    const norm = normalizeLookupCode(code);
    if (norm && !BY_OEM_NORM.has(norm)) {
      BY_OEM_NORM.set(norm, entry);
    }
  }

  const brandPairs: Array<{ brand: 'Donaldson' | 'Fleetguard' | 'Baldwin'; code?: string }> = [
    { brand: 'Donaldson', code: entry.donaldson },
    { brand: 'Fleetguard', code: entry.fleetguard },
    { brand: 'Baldwin', code: entry.baldwin },
  ];
  for (const pair of brandPairs) {
    if (!pair.code) continue;
    const norm = normalizeLookupCode(pair.code);
    if (!norm) continue;
    const bucket = BY_AFTERMARKET_NORM.get(norm) || [];
    bucket.push({ ref: entry, brand: pair.brand, code: pair.code });
    BY_AFTERMARKET_NORM.set(norm, bucket);
  }
}

export function findAftermarketCrossRefs(
  partNumber?: string,
  alternatePartNumbers?: string[],
): AftermarketFilterCrossRef | null {
  const candidates = [partNumber || '', ...(alternatePartNumbers || [])].filter(Boolean);
  for (const c of candidates) {
    const hit = BY_OEM_NORM.get(normalizeLookupCode(c));
    if (hit) return hit;
  }
  return null;
}

export function findAftermarketCodeMatch(
  query: string,
  partNumber?: string,
  alternatePartNumbers?: string[],
): { brand: 'Donaldson' | 'Fleetguard' | 'Baldwin'; code: string; ref: AftermarketFilterCrossRef } | null {
  const qNorm = normalizeLookupCode(query);
  if (qNorm.length < 4) return null;

  const hits = BY_AFTERMARKET_NORM.get(qNorm);
  if (!hits || hits.length === 0) return null;

  if (partNumber === undefined && alternatePartNumbers === undefined) {
    return hits[0];
  }

  const partNorms = new Set(
    [partNumber || '', ...(alternatePartNumbers || [])].map((p) => normalizeLookupCode(p)).filter(Boolean),
  );
  for (const hit of hits) {
    const refNorms = [hit.ref.oemPartNumber, ...(hit.ref.oemAltPartNumbers || [])].map((c) =>
      normalizeLookupCode(c),
    );
    if (refNorms.some((rn) => partNorms.has(rn))) {
      return hit;
    }
  }
  return null;
}

export function formatAftermarketInlineSummary(ref: AftermarketFilterCrossRef | null): string {
  if (!ref) return '';
  const items: string[] = [];
  if (ref.donaldson) items.push(`Donaldson ${ref.donaldson}`);
  if (ref.fleetguard) items.push(`Fleetguard ${ref.fleetguard}`);
  if (ref.baldwin) items.push(`Baldwin ${ref.baldwin}`);
  return items.join(' · ');
}
