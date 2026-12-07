import { FittingInput, HazmatStockInput } from '../types/fitting';
import { compactCode, createHazmatIndex, HazmatIndex, isGenericHazmatLabel } from '../lib/hazmatMatcher';

const DASH_INCH: Record<string, string> = {
  '02': '1/8"',
  '03': '3/16"',
  '04': '1/4"',
  '05': '5/16"',
  '06': '3/8"',
  '08': '1/2"',
  '10': '5/8"',
  '12': '3/4"',
  '14': '7/8"',
  '16': '1"',
  '20': '1-1/4"',
  '24': '1-1/2"',
  '32': '2"',
  '40': '2-1/2"',
  '48': '3"',
};

const DASH_SIZE_LABEL: Record<string, string> = {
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

const JIC_THREAD_BY_DASH: Record<string, string> = {
  '04': '7/16"-20 UNF',
  '05': '1/2"-20 UNF',
  '06': '9/16"-18 UNF',
  '08': '3/4"-16 UNF',
  '10': '7/8"-14 UNF',
  '12': '1-1/16"-12 UN',
  '16': '1-5/16"-12 UN',
  '20': '1-5/8"-12 UN',
  '24': '1-7/8"-12 UN',
  '32': '2-1/2"-12 UN',
};

const ORFS_THREAD_BY_DASH: Record<string, string> = {
  '04': '9/16"-18 UNRF',
  '06': '11/16"-16 UN',
  '08': '13/16"-16 UN',
  '10': '1"-14 UNS',
  '12': '1-3/16"-12 UN',
  '16': '1-7/16"-12 UN',
  '20': '1-11/16"-12 UN',
  '24': '2"-12 UN',
};

const DIN_TUBE_TO_THREAD_L: Record<string, string> = {
  '06': 'M12×1.5 (6L)',
  '08': 'M14×1.5 (8L)',
  '10': 'M16×1.5 (10L)',
  '12': 'M18×1.5 (12L)',
  '15': 'M22×1.5 (15L)',
  '18': 'M26×1.5 (18L)',
  '22': 'M30×2 (22L)',
  '28': 'M36×2 (28L)',
  '35': 'M45×2 (35L)',
  '42': 'M52×2 (42L)',
};

const DIN_TUBE_TO_THREAD_S: Record<string, string> = {
  '06': 'M14×1.5 (6S)',
  '08': 'M16×1.5 (8S)',
  '10': 'M18×1.5 (10S)',
  '12': 'M20×1.5 (12S)',
  '14': 'M22×1.5 (14S)',
  '16': 'M24×1.5 (16S)',
  '20': 'M30×2 (20S)',
  '25': 'M36×2 (25S)',
  '30': 'M42×2 (30S)',
  '38': 'M52×2 (38S)',
};

function fmtSizePair(a: string, b?: string): string {
  if (!b || a === b) return DASH_SIZE_LABEL[a] || `-${a}`;
  return `-${a} × -${b} (${DASH_INCH[a] || a} × ${DASH_INCH[b] || b})`;
}

function fmtSizeShort(a: string, b?: string): string {
  if (!b || a === b) return DASH_SIZE_LABEL[a] || `-${a}`;
  return `-${a} × -${b}`;
}

function findStockedHazmatCode(
  candidateCodes: string[],
  hazmatIndex?: HazmatIndex
): { hazmatCode: string; jachrisCode: string } {
  if (!hazmatIndex) return { hazmatCode: '', jachrisCode: '' };
  for (const cand of candidateCodes) {
    const cmp = compactCode(cand);
    if (!cmp) continue;
    const hits = hazmatIndex.byCode.get(cmp);
    if (hits && hits.length > 0) {
      const hit = hits[0];
      const rawHazmat = (hit.hazmatCode || '').trim();
      const rawStock = (hit.stockCode || '').trim();
      const hazmatCode = !isGenericHazmatLabel(rawHazmat) ? rawHazmat : rawStock;
      const rawCust = (hit.customerStockCode || '').trim();
      const cust = !isGenericHazmatLabel(rawCust) ? rawCust : '';
      if (hazmatCode && !isGenericHazmatLabel(hazmatCode)) {
        return { hazmatCode, jachrisCode: cust };
      }
    }
  }
  return { hazmatCode: '', jachrisCode: '' };
}

// ---------------------------------------------------------------------------
// 1. Eaton / Weatherhead Steel Hydraulic Adaptors (matched to Hazmat WC / WTF)
// ---------------------------------------------------------------------------

interface WeatherheadSeriesDef {
  cPrefix: string;
  hazmatPrefix: string;
  saeRef: string;
  category: string;
  subcategory: string;
  title: string;
  angle: string;
  threadType: string;
  connectionType: string;
  singlePort?: boolean;
  pairs: Array<[string, string?]>;
}

const WEATHERHEAD_SERIES: WeatherheadSeriesDef[] = [
  {
    cPrefix: 'C3069',
    hazmatPrefix: 'WC3069',
    saeRef: 'SAE 140137',
    category: 'NPT',
    subcategory: 'NPTF pipe adapters',
    title: 'Male NPTF × Male NPTF Hex Pipe Nipple',
    angle: 'Straight',
    threadType: 'NPT',
    connectionType: 'Male NPTF × Male NPTF Hex Nipple',
    pairs: [
      ['02', '02'], ['04', '02'], ['04', '04'], ['04', '06'], ['04', '08'],
      ['06', '02'], ['06', '04'], ['06', '06'], ['08', '02'], ['08', '04'],
      ['08', '06'], ['08', '08'], ['12', '04'], ['12', '06'], ['12', '08'],
      ['12', '12'], ['16', '06'], ['16', '08'], ['16', '12'], ['16', '16'],
      ['20', '12'], ['20', '16'], ['20', '20'], ['24', '12'], ['24', '16'],
      ['24', '20'], ['24', '24'], ['32', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C3109',
    hazmatPrefix: 'WC3109',
    saeRef: 'SAE 140140',
    category: 'NPT',
    subcategory: 'NPTF pipe adapters',
    title: 'Male NPTF × Female NPTF Hex Reducer Bushing',
    angle: 'Straight',
    threadType: 'NPT',
    connectionType: 'Male NPTF × Female NPTF Reducer Bushing',
    pairs: [
      ['04', '02'], ['06', '02'], ['06', '04'], ['08', '02'], ['08', '04'],
      ['08', '06'], ['12', '04'], ['12', '06'], ['12', '08'], ['16', '04'],
      ['16', '06'], ['16', '08'], ['16', '12'], ['20', '08'], ['20', '12'],
      ['20', '16'], ['24', '16'], ['24', '20'], ['32', '16'], ['32', '20'],
      ['32', '24'],
    ],
  },
  {
    cPrefix: 'C3309',
    hazmatPrefix: 'WC3309',
    saeRef: 'SAE 140138 / ORFS-ORB',
    category: 'Adapter / plug',
    subcategory: 'High pressure adapters',
    title: 'Straight Hydraulic Connector (HAW ORFS × SAE ORB / Weatherhead Pipe Coupling)',
    angle: 'Straight',
    threadType: 'ORFS / SAE ORB',
    connectionType: 'Male ORFS × Male SAE ORB / NPT Coupling',
    pairs: [
      ['02', '02'], ['04', '02'], ['04', '04'], ['04', '06'], ['06', '04'],
      ['06', '06'], ['06', '08'], ['08', '04'], ['08', '06'], ['08', '08'],
      ['08', '12'], ['10', '08'], ['10', '10'], ['12', '08'], ['12', '10'],
      ['12', '12'], ['12', '16'], ['16', '12'], ['16', '16'], ['20', '12'],
      ['20', '16'], ['20', '20'], ['24', '20'], ['24', '24'], ['32', '24'],
      ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5015',
    hazmatPrefix: 'WC5015',
    saeRef: 'SAE 070123',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'Female JIC 37° × Male JIC 37° Tube End Reducer/Expander',
    angle: 'Straight',
    threadType: 'JIC 37°',
    connectionType: 'Female JIC × Male JIC Union / Reducer',
    pairs: [
      ['04', '04'], ['04', '06'], ['06', '04'], ['06', '06'], ['06', '08'],
      ['08', '04'], ['08', '06'], ['08', '08'], ['08', '10'], ['08', '12'],
      ['10', '04'], ['10', '06'], ['10', '08'], ['10', '10'], ['12', '04'],
      ['12', '06'], ['12', '08'], ['12', '10'], ['12', '12'], ['12', '16'],
      ['16', '08'], ['16', '10'], ['16', '12'], ['16', '16'], ['20', '12'],
      ['20', '16'], ['20', '20'], ['24', '16'], ['24', '20'], ['24', '24'],
      ['32', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5129',
    hazmatPrefix: 'WC5129',
    saeRef: 'SAE 070112',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'Female JIC 37° Flare Tube Cap',
    angle: 'Straight',
    threadType: 'JIC 37°',
    connectionType: 'Female JIC 37° Cap',
    singlePort: true,
    pairs: [
      ['02'], ['03'], ['04'], ['05'], ['06'], ['08'], ['10'], ['12'], ['16'], ['20'], ['24'], ['32'],
    ],
  },
  {
    cPrefix: 'C5205',
    hazmatPrefix: 'WC5205',
    saeRef: 'SAE 070102',
    category: 'Adapter / plug',
    subcategory: 'JIC to NPT adapters',
    title: 'Male JIC 37° × Male NPTF Pipe Straight Adaptor',
    angle: 'Straight',
    threadType: 'JIC 37° / NPT',
    connectionType: 'Male JIC 37° × Male NPTF Pipe',
    pairs: [
      ['04', '02'], ['04', '04'], ['04', '06'], ['04', '08'],
      ['05', '02'], ['05', '04'],
      ['06', '02'], ['06', '04'], ['06', '06'], ['06', '08'],
      ['08', '02'], ['08', '04'], ['08', '06'], ['08', '08'], ['08', '12'], ['08', '16'],
      ['10', '06'], ['10', '08'], ['10', '10'], ['10', '12'], ['10', '16'],
      ['12', '04'], ['12', '06'], ['12', '08'], ['12', '12'], ['12', '16'],
      ['16', '08'], ['16', '12'], ['16', '16'], ['16', '20'],
      ['20', '12'], ['20', '16'], ['20', '20'], ['20', '24'],
      ['24', '16'], ['24', '20'], ['24', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5229',
    hazmatPrefix: 'WC5229',
    saeRef: 'SAE 070109',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'Male JIC 37° Flare Hex Plug',
    angle: 'Straight',
    threadType: 'JIC 37°',
    connectionType: 'Male JIC 37° Plug',
    singlePort: true,
    pairs: [
      ['02'], ['03'], ['04'], ['05'], ['06'], ['08'], ['10'], ['12'], ['16'], ['20'], ['24'], ['32'],
    ],
  },
  {
    cPrefix: 'C5305',
    hazmatPrefix: 'WC5305',
    saeRef: 'SAE 070101',
    category: 'Adapter / plug',
    subcategory: 'JIC unions',
    title: 'Male JIC 37° × Male JIC 37° Straight Union',
    angle: 'Straight',
    threadType: 'JIC 37°',
    connectionType: 'Male JIC 37° × Male JIC 37° Union',
    pairs: [
      ['02', '02'], ['03', '03'], ['04', '04'], ['05', '05'], ['06', '04'], ['06', '06'],
      ['08', '04'], ['08', '06'], ['08', '08'], ['08', '10'], ['10', '06'], ['10', '08'],
      ['10', '10'], ['12', '06'], ['12', '08'], ['12', '10'], ['12', '12'], ['16', '08'],
      ['16', '10'], ['16', '12'], ['16', '16'], ['20', '12'], ['20', '16'], ['20', '20'],
      ['24', '16'], ['24', '20'], ['24', '24'], ['32', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5315',
    hazmatPrefix: 'WC5315',
    saeRef: 'SAE 070120',
    category: 'Adapter / plug',
    subcategory: 'JIC to SAE ORB adapters',
    title: 'Male JIC 37° × Male SAE O-Ring Boss (ORB) Straight Adaptor',
    angle: 'Straight',
    threadType: 'JIC 37° / SAE ORB',
    connectionType: 'Male JIC 37° × Male SAE ORB',
    pairs: [
      ['04', '02'], ['04', '04'], ['04', '06'], ['04', '08'], ['05', '05'],
      ['06', '04'], ['06', '05'], ['06', '06'], ['06', '08'], ['06', '10'],
      ['08', '04'], ['08', '06'], ['08', '08'], ['08', '10'], ['08', '12'],
      ['10', '06'], ['10', '08'], ['10', '10'], ['10', '12'],
      ['12', '06'], ['12', '08'], ['12', '10'], ['12', '12'], ['12', '16'],
      ['14', '14'], ['16', '08'], ['16', '10'], ['16', '12'], ['16', '16'], ['16', '20'],
      ['20', '12'], ['20', '16'], ['20', '20'], ['20', '24'],
      ['24', '16'], ['24', '20'], ['24', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5325',
    hazmatPrefix: 'WC5325',
    saeRef: 'SAE 070601',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'Male JIC 37° × Male JIC 37° Straight Bulkhead Union',
    angle: 'Straight',
    threadType: 'JIC 37°',
    connectionType: 'Male JIC 37° Bulkhead Union',
    singlePort: true,
    pairs: [['04'], ['05'], ['06'], ['08'], ['10'], ['12'], ['16'], ['20'], ['24']],
  },
  {
    cPrefix: 'C3507',
    hazmatPrefix: 'WTF3507',
    saeRef: 'SAE 140238',
    category: 'NPT',
    subcategory: 'NPTF pipe adapters',
    title: '90° Female NPTF × Female NPTF Forged Pipe Elbow',
    angle: '90°',
    threadType: 'NPT',
    connectionType: '90° Female NPTF Elbow',
    pairs: [['02', '02'], ['04', '04'], ['06', '06'], ['08', '08'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32']],
  },
  {
    cPrefix: 'C3708',
    hazmatPrefix: 'WTF3708',
    saeRef: 'SAE 140239',
    category: 'NPT',
    subcategory: 'NPTF pipe adapters',
    title: '90° Male NPTF × Female NPTF Street Pipe Elbow',
    angle: '90°',
    threadType: 'NPT',
    connectionType: '90° Male/Female NPTF Street Elbow',
    pairs: [['02', '02'], ['04', '04'], ['06', '06'], ['08', '08'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32']],
  },
  {
    cPrefix: 'C3709',
    hazmatPrefix: 'WTF3709',
    saeRef: 'SAE 140438',
    category: 'NPT',
    subcategory: 'NPTF pipe adapters',
    title: 'All-Female NPTF Forged Pipe Tee',
    angle: '90°',
    threadType: 'NPT',
    connectionType: 'Female NPTF Pipe Tee',
    pairs: [['02', '02'], ['04', '04'], ['06', '06'], ['08', '08'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32']],
  },
  {
    cPrefix: 'C5355',
    hazmatPrefix: 'WTF5355',
    saeRef: 'SAE 070302',
    category: 'Adapter / plug',
    subcategory: 'JIC to NPT adapters',
    title: '45° Male JIC 37° × Male NPTF Pipe Elbow',
    angle: '45°',
    threadType: 'JIC 37° / NPT',
    connectionType: '45° Male JIC × Male NPTF Elbow',
    pairs: [
      ['04', '02'], ['04', '04'], ['04', '06'], ['06', '02'], ['06', '04'], ['06', '06'],
      ['06', '08'], ['08', '04'], ['08', '06'], ['08', '08'], ['08', '12'], ['10', '06'],
      ['10', '08'], ['10', '12'], ['12', '08'], ['12', '12'], ['12', '16'], ['16', '12'],
      ['16', '16'], ['20', '20'], ['24', '24'],
    ],
  },
  {
    cPrefix: 'C5365',
    hazmatPrefix: 'WTF5365',
    saeRef: 'SAE 071320',
    category: 'Adapter / plug',
    subcategory: 'JIC to SAE ORB adapters',
    title: '45° Male JIC 37° × Male SAE O-Ring Boss (ORB) Elbow',
    angle: '45°',
    threadType: 'JIC 37° / SAE ORB',
    connectionType: '45° Male JIC × Male SAE ORB Elbow',
    pairs: [
      ['04', '02'], ['04', '04'], ['04', '06'], ['06', '04'], ['06', '06'], ['06', '08'],
      ['08', '06'], ['08', '08'], ['08', '10'], ['08', '12'], ['10', '08'], ['10', '10'],
      ['10', '12'], ['12', '08'], ['12', '10'], ['12', '12'], ['12', '16'], ['16', '12'],
      ['16', '16'], ['20', '20'], ['24', '24'],
    ],
  },
  {
    cPrefix: 'C5405',
    hazmatPrefix: 'WTF5405',
    saeRef: 'SAE 070202',
    category: 'Adapter / plug',
    subcategory: 'JIC to NPT adapters',
    title: '90° Male JIC 37° × Male NPTF Pipe Elbow',
    angle: '90°',
    threadType: 'JIC 37° / NPT',
    connectionType: '90° Male JIC × Male NPTF Elbow',
    pairs: [
      ['04', '02'], ['04', '04'], ['04', '06'], ['06', '02'], ['06', '04'], ['06', '06'], ['06', '08'],
      ['08', '04'], ['08', '06'], ['08', '08'], ['08', '10'], ['08', '12'], ['10', '06'], ['10', '08'],
      ['10', '10'], ['10', '12'], ['12', '06'], ['12', '08'], ['12', '12'], ['12', '16'],
      ['16', '12'], ['16', '16'], ['20', '16'], ['20', '20'], ['24', '20'], ['24', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5506',
    hazmatPrefix: 'WTF5506',
    saeRef: 'SAE 070221',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: '90° Male JIC 37° × Female JIC 37° Swivel Elbow',
    angle: '90°',
    threadType: 'JIC 37°',
    connectionType: '90° Male JIC × Female JIC Swivel Elbow',
    pairs: [
      ['04', '04'], ['05', '05'], ['06', '04'], ['06', '06'], ['08', '06'], ['08', '08'],
      ['08', '10'], ['10', '08'], ['10', '10'], ['12', '10'], ['12', '12'], ['16', '12'],
      ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5705',
    hazmatPrefix: 'WTF5705',
    saeRef: 'SAE 070401',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'All-Male JIC 37° Union Tee',
    angle: '90°',
    threadType: 'JIC 37°',
    connectionType: 'Male JIC 37° Union Tee',
    pairs: [
      ['04', '04'], ['06', '06'], ['08', '08'], ['10', '10'],
      ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
    ],
  },
  {
    cPrefix: 'C5706',
    hazmatPrefix: 'WTF5706',
    saeRef: 'SAE 070432',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'JIC 37° Female Swivel Nut Run Tee',
    angle: '90°',
    threadType: 'JIC 37°',
    connectionType: 'JIC 37° Swivel Nut Run Tee',
    singlePort: true,
    pairs: [['04'], ['06'], ['08'], ['10'], ['12'], ['16'], ['20'], ['24'], ['32']],
  },
  {
    cPrefix: 'C5707',
    hazmatPrefix: 'WTF5707',
    saeRef: 'SAE 070433',
    category: 'JIC',
    subcategory: 'JIC fittings',
    title: 'JIC 37° Female Swivel Nut Branch Tee',
    angle: '90°',
    threadType: 'JIC 37°',
    connectionType: 'JIC 37° Swivel Nut Branch Tee',
    singlePort: true,
    pairs: [['04'], ['06'], ['08'], ['10'], ['12'], ['16'], ['20'], ['24'], ['32']],
  },
];

function buildWeatherheadInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const out: FittingInput[] = [];
  for (const spec of WEATHERHEAD_SERIES) {
    for (const [a, b] of spec.pairs) {
      const code = spec.singlePort ? `${spec.cPrefix}X${a}` : `${spec.cPrefix}X${a}X${b}`;
      const hazCand1 = spec.singlePort ? `${spec.hazmatPrefix}X${a}` : `${spec.hazmatPrefix}X${a}X${b}`;
      const hazCand2 = spec.singlePort
        ? `${spec.hazmatPrefix}${a}`
        : `${spec.hazmatPrefix}${a}${b}`;
      const hazCand3 = `${spec.hazmatPrefix}X${a}`;
      const { hazmatCode, jachrisCode } = findStockedHazmatCode(
        [hazCand1, hazCand2, ...(a === b ? [hazCand3] : [])],
        hazmatIndex
      );

      const sizeLbl = spec.singlePort ? fmtSizeShort(a) : fmtSizeShort(a, b);
      const desc = `${spec.title} ${spec.singlePort ? fmtSizePair(a) : fmtSizePair(a, b)}${
        hazmatCode ? ` · Hazmat ${hazmatCode}` : ` · ${spec.saeRef}`
      }`.slice(0, 500);

      out.push({
        jachrisCode: '',
        regularCode: code,
        category: spec.category,
        description: desc,
        size: sizeLbl,
        angle: spec.angle,
        hoseType: 'Rigid Steel Adaptor',
        gatesCode: '',
        supplierItemCode: hazmatCode,
        threadType: spec.threadType,
        connectionType: spec.connectionType,
        technicalNotes: `Eaton / Weatherhead (${spec.saeRef})${
          hazmatCode
            ? ` · Matches Hazmat ${hazmatCode}${jachrisCode ? ` (${jachrisCode})` : ''}`
            : ` · Matches Hazmat ${spec.hazmatPrefix} series (expansion size)`
        }`.slice(0, 1500),
        isSample: false,
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: spec.subcategory,
        brand: 'Eaton / Weatherhead',
        uom: 'EA',
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Intertraco Ferrules & B-Series Hose Inserts
// ---------------------------------------------------------------------------

interface IntertracoFerruleDef {
  series: string;
  hazmatPrefix: string;
  hazmatSuffix: string;
  title: string;
  hoseType: string;
  dashes: string[];
  extraHazmatMap?: Record<string, string[]>;
}

const INTERTRACO_FERRULES: IntertracoFerruleDef[] = [
  {
    series: 'SN03T',
    hazmatPrefix: 'D220000',
    hazmatSuffix: 'NS',
    title: 'Intertraco No-Skive Wire-Braid Hose Ferrule (1SN/2SN/2SC)',
    hoseType: '1-Wire / 2-Wire No-Skive (1SN/2SN/2SC)',
    dashes: ['03', '04', '05', '06', '08', '10', '12', '16', '20', '24', '32', '40', '48'],
    extraHazmatMap: {
      '08': ['D200000-08NS', 'D220000-08NS'],
    },
  },
  {
    series: 'S0420',
    hazmatPrefix: 'D560000',
    hazmatSuffix: 'NS',
    title: 'Intertraco Skive Spiral & Heavy Braid Hose Ferrule (2ST/4SP/4SH/R12)',
    hoseType: '4-Spiral / Heavy Wire Skive (4SP/4SH/R12)',
    dashes: ['04', '05', '06', '08', '10', '12', '16', '20', '24', '32'],
  },
  {
    series: 'S619',
    hazmatPrefix: 'D660022',
    hazmatSuffix: '',
    title: 'Intertraco External-Skive High-Pressure Interlock Ferrule (R13/R15)',
    hoseType: '6-Spiral External Skive Interlock (R13/R15)',
    dashes: ['06', '08', '10', '12', '16', '20', '24', '32'],
    extraHazmatMap: {
      '20': ['D660022-20NS', 'D660022-20'],
    },
  },
  {
    series: 'S00TK',
    hazmatPrefix: 'D770000',
    hazmatSuffix: '',
    title: 'Intertraco No-Skive Thermoplastic / Push-Lock Ferrule (R7/R8/R6)',
    hoseType: 'Thermoplastic Hose (SAE 100R7/R8/R6)',
    dashes: ['02', '03', '04', '05', '06', '08', '10', '12', '16'],
  },
  {
    series: 'S0210',
    hazmatPrefix: 'D220000',
    hazmatSuffix: '',
    title: 'Intertraco Standard Skive Wire-Braid Ferrule (1ST/2ST/R1A/R2A)',
    hoseType: '1-Wire / 2-Wire Skive (1ST/2ST)',
    dashes: ['03', '04', '05', '06', '08', '10', '12', '16', '20', '24', '32'],
  },
];

function buildIntertracoInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const out: FittingInput[] = [];

  // Ferrules / Collars
  for (const f of INTERTRACO_FERRULES) {
    for (const d of f.dashes) {
      const code = `${f.series}-${d}`;
      const cands = [
        ...(f.extraHazmatMap?.[d] || []),
        `${f.hazmatPrefix}-${d}${f.hazmatSuffix}`,
        `${f.hazmatPrefix}-${d}`,
      ];
      const { hazmatCode, jachrisCode } =
        f.series === 'S0210' ? { hazmatCode: '', jachrisCode: '' } : findStockedHazmatCode(cands, hazmatIndex);
      const sizeLbl = DASH_SIZE_LABEL[d] || `-${d}`;

      out.push({
        jachrisCode: '',
        regularCode: code,
        category: 'Hose ferrule',
        description: `${f.title} ${sizeLbl}${hazmatCode ? ` · Hazmat ${hazmatCode}` : ''}`.slice(0, 500),
        size: sizeLbl,
        angle: 'Straight',
        hoseType: f.hoseType,
        gatesCode: '',
        supplierItemCode: hazmatCode,
        threadType: 'Crimp Ferrule',
        connectionType: 'Swaged Hose Ferrule / Interlock Collar',
        technicalNotes: `Intertraco ${f.series} Series${
          hazmatCode
            ? ` · Matches Hazmat ${hazmatCode}${jachrisCode ? ` (${jachrisCode})` : ''}`
            : ` · Matches Hazmat ${f.hazmatPrefix} collar family`
        }`.slice(0, 1500),
        isSample: false,
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Hose ferrules',
        brand: 'Intertraco',
        uom: 'EA',
      });
    }
  }

  // Intertraco B-Series Hose Inserts matching Hazmat BSPF, BSPM, JICF, JICM, ORFSF, ORFSM, METF, METM, FL3, FL6
  const insertDashes = ['04', '06', '08', '10', '12', '16', '20', '24', '32'];
  const insertDashesExtended = ['03', '04', '05', '06', '08', '10', '12', '16', '20', '24', '32'];
  const insertSpecs: Array<{
    prefix: string;
    hazPrefix: string;
    hazAngle: string;
    angle: string;
    category: string;
    subcategory: string;
    threadType: string;
    connectionType: string;
    title: string;
    pairs: Array<[string, string]>;
  }> = [
    {
      prefix: 'FJH11B',
      hazPrefix: 'JICF',
      hazAngle: '',
      angle: 'Straight',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      title: 'Intertraco B-Series JIC 37° Female Swivel Straight Hose Insert',
      pairs: [
        ...insertDashesExtended.map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '04'], ['06', '08'], ['08', '06'], ['08', '10'],
        ['10', '08'], ['10', '12'], ['12', '10'], ['12', '16'], ['16', '12'], ['16', '20'], ['20', '16'],
      ],
    },
    {
      prefix: 'FJH41B',
      hazPrefix: 'JICF',
      hazAngle: '45',
      angle: '45°',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel 45°',
      title: 'Intertraco B-Series JIC 37° Female Swivel 45° Elbow Hose Insert',
      pairs: [
        ...insertDashes.map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'], ['16', '20'],
      ],
    },
    {
      prefix: 'FJH91B',
      hazPrefix: 'JICF',
      hazAngle: '90',
      angle: '90°',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel 90°',
      title: 'Intertraco B-Series JIC 37° Female Swivel 90° Elbow Hose Insert',
      pairs: [
        ...insertDashes.map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['10', '12'], ['12', '16'], ['16', '20'],
      ],
    },
    {
      prefix: 'MJ10B',
      hazPrefix: 'JICM',
      hazAngle: '',
      angle: 'Straight',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Male JIC 37° Flare',
      title: 'Intertraco B-Series JIC 37° Male Rigid Straight Hose Insert',
      pairs: [
        ...['03', '04', '05', '06', '08', '10', '12', '16', '20', '24'].map((d): [string, string] => [d, d]),
        ['03', '04'], ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'],
      ],
    },
    {
      prefix: 'FB13B',
      hazPrefix: 'BSPF',
      hazAngle: '',
      angle: 'Straight',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone Swivel',
      title: 'Intertraco B-Series BSPP 60° Cone Female Swivel Straight Hose Insert',
      pairs: [
        ...insertDashesExtended.map((d): [string, string] => [d, d]),
        ['03', '04'], ['04', '06'], ['06', '04'], ['06', '08'], ['08', '06'],
        ['08', '10'], ['10', '12'], ['12', '16'],
      ],
    },
    {
      prefix: 'FB43B',
      hazPrefix: 'BSPF',
      hazAngle: '45',
      angle: '45°',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone Swivel 45°',
      title: 'Intertraco B-Series BSPP 60° Cone Female Swivel 45° Elbow Insert',
      pairs: [
        ...insertDashes.map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'],
      ],
    },
    {
      prefix: 'FB93B',
      hazPrefix: 'BSPF',
      hazAngle: '90',
      angle: '90°',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone Swivel 90°',
      title: 'Intertraco B-Series BSPP 60° Cone Female Swivel 90° Elbow Insert',
      pairs: [
        ...insertDashes.map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'],
      ],
    },
    {
      prefix: 'MB10B',
      hazPrefix: 'BSPM',
      hazAngle: '',
      angle: 'Straight',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Male BSPP 60° Cone Rigid',
      title: 'Intertraco B-Series BSPP 60° Cone Male Straight Hose Insert',
      pairs: [
        ...insertDashesExtended.map((d): [string, string] => [d, d]),
        ['03', '04'], ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'],
      ],
    },
    {
      prefix: 'OR13B',
      hazPrefix: 'ORFSF',
      hazAngle: '',
      angle: 'Straight',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Flat-Face Swivel',
      title: 'Intertraco B-Series ORFS Female Swivel Straight Hose Insert',
      pairs: [
        ...['04', '06', '08', '10', '12', '16', '20', '24'].map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['10', '12'], ['12', '16'], ['16', '20'], ['20', '24'],
      ],
    },
    {
      prefix: 'OR43B',
      hazPrefix: 'ORFSF',
      hazAngle: '45',
      angle: '45°',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Flat-Face Swivel 45°',
      title: 'Intertraco B-Series ORFS Female Swivel 45° Elbow Hose Insert',
      pairs: [
        ...['04', '06', '08', '10', '12', '16', '20', '24'].map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'],
      ],
    },
    {
      prefix: 'OR93B',
      hazPrefix: 'ORFSF',
      hazAngle: '90',
      angle: '90°',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Flat-Face Swivel 90°',
      title: 'Intertraco B-Series ORFS Female Swivel 90° Elbow Hose Insert',
      pairs: [
        ...['04', '06', '08', '10', '12', '16', '20', '24'].map((d): [string, string] => [d, d]),
        ['04', '06'], ['06', '08'], ['08', '10'], ['12', '16'],
      ],
    },
    {
      prefix: 'FOM19B',
      hazPrefix: 'ORFSM',
      hazAngle: '',
      angle: 'Straight',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Male ORFS Flat-Face Rigid',
      title: 'Intertraco B-Series ORFS Male Straight Hose Insert (OM19B)',
      pairs: ['04', '06', '08', '10', '12', '16', '20', '24'].map((d): [string, string] => [d, d]),
    },
    {
      prefix: 'AX10B',
      hazPrefix: 'FL3',
      hazAngle: '',
      angle: 'Straight',
      category: 'SAE flange (C61)',
      subcategory: 'SAE Code 61 flanges',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange Code 61 (3000 PSI)',
      title: 'Intertraco B-Series SAE Code 61 (3000 PSI) Straight Flange Head',
      pairs: [
        ...['08', '10', '12', '16', '20', '24', '32', '40', '48'].map((d): [string, string] => [d, d]),
        ['08', '12'], ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      prefix: 'AX40B',
      hazPrefix: 'FL3',
      hazAngle: '45',
      angle: '45°',
      category: 'SAE flange (C61)',
      subcategory: 'SAE Code 61 flanges',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange Code 61 45° Elbow',
      title: 'Intertraco B-Series SAE Code 61 (3000 PSI) 45° Elbow Flange Head',
      pairs: [
        ...['08', '10', '12', '16', '20', '24', '32'].map((d): [string, string] => [d, d]),
        ['08', '12'], ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      prefix: 'AX90B',
      hazPrefix: 'FL3',
      hazAngle: '90',
      angle: '90°',
      category: 'SAE flange (C61)',
      subcategory: 'SAE Code 61 flanges',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange Code 61 90° Elbow',
      title: 'Intertraco B-Series SAE Code 61 (3000 PSI) 90° Elbow Flange Head',
      pairs: [
        ...['08', '10', '12', '16', '20', '24', '32'].map((d): [string, string] => [d, d]),
        ['08', '12'], ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      prefix: 'AX12B',
      hazPrefix: 'FL6',
      hazAngle: '',
      angle: 'Straight',
      category: 'SAE flange (C62)',
      subcategory: 'SAE Code 62 flanges',
      threadType: 'SAE Code 62',
      connectionType: '4-Bolt Heavy Flange Code 62 (6000 PSI)',
      title: 'Intertraco B-Series SAE Code 62 (6000 PSI) Straight Heavy Flange',
      pairs: [
        ...['08', '10', '12', '16', '20', '24', '32'].map((d): [string, string] => [d, d]),
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      prefix: 'AX42B',
      hazPrefix: 'FL6',
      hazAngle: '45',
      angle: '45°',
      category: 'SAE flange (C62)',
      subcategory: 'SAE Code 62 flanges',
      threadType: 'SAE Code 62',
      connectionType: '4-Bolt Heavy Flange Code 62 45° Elbow',
      title: 'Intertraco B-Series SAE Code 62 (6000 PSI) 45° Elbow Heavy Flange',
      pairs: [
        ...['08', '10', '12', '16', '20', '24', '32'].map((d): [string, string] => [d, d]),
        ['12', '16'], ['16', '20'], ['20', '24'],
      ],
    },
    {
      prefix: 'AX92B',
      hazPrefix: 'FL6',
      hazAngle: '90',
      angle: '90°',
      category: 'SAE flange (C62)',
      subcategory: 'SAE Code 62 flanges',
      threadType: 'SAE Code 62',
      connectionType: '4-Bolt Heavy Flange Code 62 90° Elbow',
      title: 'Intertraco B-Series SAE Code 62 (6000 PSI) 90° Elbow Heavy Flange',
      pairs: [
        ...['08', '10', '12', '16', '20', '24', '32'].map((d): [string, string] => [d, d]),
        ['12', '16'], ['16', '20'], ['20', '24'],
      ],
    },
  ];

  for (const ins of insertSpecs) {
    for (const [hose, end] of ins.pairs) {
      const code = `${ins.prefix}-${hose}-${end}`;
      const hazCand = `${ins.hazPrefix}${ins.hazAngle}${end}${hose}`;
      const { hazmatCode, jachrisCode } = findStockedHazmatCode([hazCand], hazmatIndex);
      const sizeLbl = fmtSizeShort(hose, end);

      out.push({
        jachrisCode: '',
        regularCode: code,
        category: ins.category,
        description: `${ins.title} ${fmtSizePair(hose, end)}${hazmatCode ? ` · Hazmat ${hazmatCode}` : ''}`.slice(0, 500),
        size: sizeLbl,
        angle: ins.angle,
        hoseType: 'Universal Two-Piece Hose Insert (B-Series)',
        gatesCode: '',
        supplierItemCode: hazmatCode,
        threadType: ins.threadType,
        connectionType: ins.connectionType,
        technicalNotes: `Intertraco B-Series Two-Piece Insert${
          hazmatCode
            ? ` · Matches Hazmat ${hazmatCode}${jachrisCode ? ` (${jachrisCode})` : ''}`
            : ` · Matches Hazmat ${ins.hazPrefix} series`
        }`.slice(0, 1500),
        isSample: false,
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: ins.subcategory,
        brand: 'Intertraco',
        uom: 'EA',
      });
    }
  }

  // Intertraco Metric Light (FL13B/43B/93B -> DKOL) & Heavy (FS13B/43B/93B -> DKOS)
  const metricPairs: Array<{ series: 'L' | 'S'; tube: string; hose: string }> = [
    { series: 'L', tube: '06', hose: '04' },
    { series: 'L', tube: '08', hose: '04' },
    { series: 'L', tube: '10', hose: '04' },
    { series: 'L', tube: '10', hose: '06' },
    { series: 'L', tube: '12', hose: '06' },
    { series: 'L', tube: '15', hose: '08' },
    { series: 'L', tube: '18', hose: '10' },
    { series: 'L', tube: '22', hose: '12' },
    { series: 'L', tube: '28', hose: '16' },
    { series: 'L', tube: '35', hose: '20' },
    { series: 'L', tube: '42', hose: '24' },
    { series: 'S', tube: '06', hose: '04' },
    { series: 'S', tube: '08', hose: '04' },
    { series: 'S', tube: '10', hose: '06' },
    { series: 'S', tube: '12', hose: '06' },
    { series: 'S', tube: '12', hose: '08' },
    { series: 'S', tube: '14', hose: '06' },
    { series: 'S', tube: '16', hose: '08' },
    { series: 'S', tube: '20', hose: '12' },
    { series: 'S', tube: '25', hose: '12' },
    { series: 'S', tube: '25', hose: '16' },
    { series: 'S', tube: '30', hose: '16' },
    { series: 'S', tube: '38', hose: '20' },
  ];

  const metricAngles: Array<{ ang: string; hazAng: string; lPrefix: string; sPrefix: string; label: string }> = [
    { ang: 'Straight', hazAng: '', lPrefix: 'FL13B', sPrefix: 'FS13B', label: 'Straight' },
    { ang: '45°', hazAng: '45', lPrefix: 'FL43B', sPrefix: 'FS43B', label: '45° Elbow' },
    { ang: '90°', hazAng: '90', lPrefix: 'FL93B', sPrefix: 'FS93B', label: '90° Elbow' },
  ];

  for (const mp of metricPairs) {
    for (const ma of metricAngles) {
      const code = `${mp.series === 'L' ? ma.lPrefix : ma.sPrefix}-${mp.hose}-${mp.tube}`;
      const hazCand = `METF${ma.hazAng}${mp.tube}${mp.series}${mp.hose}`;
      const { hazmatCode, jachrisCode } = findStockedHazmatCode([hazCand], hazmatIndex);
      const threadSpec =
        mp.series === 'L' ? DIN_TUBE_TO_THREAD_L[mp.tube] || `${mp.tube}L` : DIN_TUBE_TO_THREAD_S[mp.tube] || `${mp.tube}S`;
      const dinLabel = mp.series === 'L' ? 'DIN Light Series (DKOL)' : 'DIN Heavy Series (DKOS)';

      out.push({
        jachrisCode: '',
        regularCode: code,
        category: 'DIN',
        description: `Intertraco B-Series ${dinLabel} ${threadSpec} × ${DASH_INCH[mp.hose] || `-${mp.hose}`} Hose ${ma.label}${
          hazmatCode ? ` · Hazmat ${hazmatCode}` : ''
        }`.slice(0, 500),
        size: `${mp.tube}mm × ${DASH_SIZE_LABEL[mp.hose] || `-${mp.hose}`}`,
        angle: ma.ang,
        hoseType: 'Universal Two-Piece Hose Insert (B-Series)',
        gatesCode: '',
        supplierItemCode: hazmatCode,
        threadType: mp.series === 'L' ? 'DIN Light Series' : 'DIN Heavy Series',
        connectionType: `Female DIN 24° Cone O-Ring (${mp.series})`,
        technicalNotes: `Intertraco Metric ${dinLabel} · Thread ${threadSpec}${
          hazmatCode
            ? ` · Matches Hazmat ${hazmatCode}${jachrisCode ? ` (${jachrisCode})` : ''}`
            : ` · Matches Hazmat METF${ma.hazAng}${mp.tube}${mp.series} series`
        }`.slice(0, 1500),
        isSample: false,
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'DIN fittings',
        brand: 'Intertraco',
        uom: 'EA',
      });
    }

    // Intertraco Metric Male B-Series Inserts (ML10B Light / MS10B Heavy)
    const maleCode = `${mp.series === 'L' ? 'ML10B' : 'MS10B'}-${mp.hose}-${mp.tube}`;
    const maleHazCand = `METM${mp.tube}${mp.series}${mp.hose}`;
    const { hazmatCode: maleHaz, jachrisCode: maleJach } = findStockedHazmatCode([maleHazCand], hazmatIndex);
    const maleThreadSpec =
      mp.series === 'L' ? DIN_TUBE_TO_THREAD_L[mp.tube] || `${mp.tube}L` : DIN_TUBE_TO_THREAD_S[mp.tube] || `${mp.tube}S`;
    const maleDinLabel = mp.series === 'L' ? 'DIN Light Series (CEL)' : 'DIN Heavy Series (CES)';
    out.push({
      jachrisCode: '',
      regularCode: maleCode,
      category: 'DIN',
      description: `Intertraco B-Series ${maleDinLabel} Male ${maleThreadSpec} × ${DASH_INCH[mp.hose] || `-${mp.hose}`} Hose Straight${
        maleHaz ? ` · Hazmat ${maleHaz}` : ''
      }`.slice(0, 500),
      size: `${mp.tube}mm × ${DASH_SIZE_LABEL[mp.hose] || `-${mp.hose}`}`,
      angle: 'Straight',
      hoseType: 'Universal Two-Piece Hose Insert (B-Series)',
      gatesCode: '',
      supplierItemCode: maleHaz,
      threadType: mp.series === 'L' ? 'DIN Light Series' : 'DIN Heavy Series',
      connectionType: `Male DIN 24° Cone (${mp.series})`,
      technicalNotes: `Intertraco Metric ${maleDinLabel} Male · Thread ${maleThreadSpec}${
        maleHaz
          ? ` · Matches Hazmat ${maleHaz}${maleJach ? ` (${maleJach})` : ''}`
          : ` · Matches Hazmat METM${mp.tube}${mp.series} series`
      }`.slice(0, 1500),
      isSample: false,
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'DIN fittings',
      brand: 'Intertraco',
      uom: 'EA',
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// 3. HAW (Hydraulic & Automation Warehouse / Bosch Rexroth Africa) Additions
// ---------------------------------------------------------------------------

function buildHawInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const out: FittingInput[] = [];

  const pushHaw = (params: {
    code: string;
    hazCand?: string[];
    category: string;
    subcategory: string;
    description: string;
    size: string;
    angle: string;
    hoseType: string;
    threadType: string;
    connectionType: string;
  }) => {
    const cands = params.hazCand || [params.code.replace(/-/g, '')];
    const { hazmatCode, jachrisCode } = findStockedHazmatCode(cands, hazmatIndex);
    // Skip creating a separate HAW record if the exact compact code IS already the exact Hazmat Stock code
    // (those are enriched directly in-place on the Hazmat record without creating duplicate codes).
    if (hazmatCode && compactCode(hazmatCode) === compactCode(params.code)) {
      return;
    }

    out.push({
      jachrisCode: '',
      regularCode: params.code,
      category: params.category,
      description: `${params.description}${hazmatCode ? ` · Hazmat ${hazmatCode}` : ''}`.slice(0, 500),
      size: params.size,
      angle: params.angle,
      hoseType: params.hoseType,
      gatesCode: '',
      supplierItemCode: hazmatCode,
      threadType: params.threadType,
      connectionType: params.connectionType,
      technicalNotes: `HAW / Bosch Rexroth Africa Reference${
        hazmatCode ? ` · Matches Hazmat ${hazmatCode}${jachrisCode ? ` (${jachrisCode})` : ''}` : ''
      }`.slice(0, 1500),
      isSample: false,
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: params.subcategory,
      brand: 'HAW',
      uom: 'EA',
    });
  };

  // Full standard & jump BSP sizes in HAW catalogue (pushHaw skips any exact Hazmat Stock code duplicates)
  const hawStdDashes = ['04', '06', '08', '10', '12', '16', '20', '24', '32'];
  const hawBspPairs: Array<[string, string]> = [
    ...hawStdDashes.map((d): [string, string] => [d, d]),
    ['04', '06'], ['06', '04'], ['06', '08'], ['08', '04'], ['08', '06'], ['10', '08'],
    ['12', '08'], ['12', '10'], ['16', '10'], ['16', '12'], ['20', '16'], ['24', '20'], ['32', '24'],
  ];
  for (const [end, hose] of hawBspPairs) {
    for (const [angCode, angLbl] of [['', 'Straight'], ['45', '45° Elbow'], ['90', '90° Elbow']] as const) {
      const code = angCode ? `BSPF${angCode}-${end}-${hose}` : `BSPF-${end}-${hose}`;
      pushHaw({
        code,
        category: 'BSP',
        subcategory: 'BSP fittings',
        description: `HAW BSPP 60° Cone Female Swivel ${angLbl} ${fmtSizePair(end, hose)}`,
        size: fmtSizeShort(end, hose),
        angle: angLbl.startsWith('Straight') ? 'Straight' : angLbl.slice(0, 3),
        hoseType: 'Wire Braid / Spiral Hose Insert',
        threadType: 'BSPP',
        connectionType: 'Female BSPP 60° Cone Swivel',
      });
    }
  }

  for (const [end, hose] of [
    ...hawStdDashes.map((d): [string, string] => [d, d]),
    ['06', '04'], ['08', '06'], ['12', '08'], ['16', '12'], ['20', '16'],
  ]) {
    pushHaw({
      code: `BSPM-${end}-${hose}`,
      category: 'BSP',
      subcategory: 'BSP fittings',
      description: `HAW BSPP Male Rigid Straight Hose Insert ${fmtSizePair(end, hose)}`,
      size: fmtSizeShort(end, hose),
      angle: 'Straight',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'BSP',
      connectionType: 'Male BSP Rigid',
    });
  }

  // Full standard & jump JIC male/female sizes
  for (const [end, hose] of [
    ...hawStdDashes.map((d): [string, string] => [d, d]),
    ['04', '06'], ['06', '04'], ['06', '08'], ['08', '04'], ['08', '06'], ['08', '10'],
    ['10', '06'], ['10', '08'], ['10', '12'], ['12', '08'], ['12', '10'], ['12', '16'],
    ['16', '10'], ['16', '12'], ['20', '12'], ['20', '16'], ['24', '20'],
  ]) {
    pushHaw({
      code: `JICF-${end}-${hose}`,
      category: 'JIC',
      subcategory: 'JIC fittings',
      description: `HAW JIC 37° Female Swivel Straight Hose Insert ${fmtSizePair(end, hose)}`,
      size: fmtSizeShort(end, hose),
      angle: 'Straight',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
    });
    pushHaw({
      code: `JICF45-${end}-${hose}`,
      category: 'JIC',
      subcategory: 'JIC fittings',
      description: `HAW JIC 37° Female Swivel 45° Elbow Hose Insert ${fmtSizePair(end, hose)}`,
      size: fmtSizeShort(end, hose),
      angle: '45°',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel 45°',
    });
    pushHaw({
      code: `JICF90-${end}-${hose}`,
      category: 'JIC',
      subcategory: 'JIC fittings',
      description: `HAW JIC 37° Female Swivel 90° Elbow Hose Insert ${fmtSizePair(end, hose)}`,
      size: fmtSizeShort(end, hose),
      angle: '90°',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel 90°',
    });
    pushHaw({
      code: `JICM-${end}-${hose}`,
      category: 'JIC',
      subcategory: 'JIC fittings',
      description: `HAW JIC 37° Male Rigid Straight Hose Insert ${fmtSizePair(end, hose)}`,
      size: fmtSizeShort(end, hose),
      angle: 'Straight',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'JIC 37°',
      connectionType: 'Male JIC 37° Flare',
    });
  }

  // Full standard & jump ORFS combinations (-04 to -24)
  const hawOrfsDashes = ['04', '06', '08', '10', '12', '16', '20', '24'];
  for (const [end, hose] of [
    ...hawOrfsDashes.map((d): [string, string] => [d, d]),
    ['04', '06'], ['06', '08'], ['08', '04'], ['08', '06'], ['08', '10'],
    ['10', '08'], ['10', '12'], ['12', '08'], ['12', '10'], ['12', '16'],
    ['16', '12'], ['16', '20'], ['20', '12'], ['20', '16'],
  ]) {
    for (const [angCode, angLbl] of [['', 'Straight'], ['45', '45° Elbow'], ['90', '90° Elbow']] as const) {
      const code = angCode ? `ORFSF${angCode}-${end}-${hose}` : `ORFSF-${end}-${hose}`;
      pushHaw({
        code,
        category: 'ORFS',
        subcategory: 'ORFS fittings',
        description: `HAW ORFS Flat-Face Female Swivel ${angLbl} ${fmtSizePair(end, hose)}`,
        size: fmtSizeShort(end, hose),
        angle: angLbl.startsWith('Straight') ? 'Straight' : angLbl.slice(0, 3),
        hoseType: 'Wire Braid / Spiral Hose Insert',
        threadType: 'ORFS',
        connectionType: 'Female ORFS Swivel',
      });
    }
    pushHaw({
      code: `ORFSM-${end}-${hose}`,
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      description: `HAW ORFS Flat-Face Male Rigid Straight ${fmtSizePair(end, hose)}`,
      size: fmtSizeShort(end, hose),
      angle: 'Straight',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'ORFS',
      connectionType: 'Male ORFS Rigid',
    });
  }

  // Full SAE Code 61 (FL3) & Code 62 (FL6) flange straight & jump sizes (-08 to -32)
  const hawFlangeDashes = ['08', '10', '12', '16', '20', '24', '32'];
  for (const [fl, hose] of [
    ...hawFlangeDashes.map((d): [string, string] => [d, d]),
    ['08', '06'], ['08', '10'], ['10', '08'], ['12', '08'], ['12', '10'], ['12', '16'],
    ['16', '10'], ['16', '12'], ['16', '20'], ['20', '16'], ['20', '24'], ['24', '20'], ['24', '32'], ['32', '24'],
  ]) {
    for (const [angCode, angLbl] of [['', 'Straight'], ['45', '45° Elbow'], ['90', '90° Elbow']] as const) {
      pushHaw({
        code: angCode ? `FL3${angCode}-${fl}-${hose}` : `FL3-${fl}-${hose}`,
        category: 'SAE flange (C61)',
        subcategory: 'SAE Code 61 flanges',
        description: `HAW SAE Code 61 (3000 PSI) Flange ${angLbl} ${fmtSizePair(fl, hose)}`,
        size: fmtSizeShort(fl, hose),
        angle: angLbl.startsWith('Straight') ? 'Straight' : angLbl.slice(0, 3),
        hoseType: '4-Spiral / Wire Hose Insert',
        threadType: 'SAE Code 61',
        connectionType: '4-Bolt Flange Code 61',
      });
    }
  }

  for (const [fl, hose] of [
    ...hawFlangeDashes.map((d): [string, string] => [d, d]),
    ['10', '08'], ['12', '08'], ['12', '16'], ['16', '12'], ['16', '20'], ['20', '16'], ['20', '24'], ['24', '20'], ['32', '24'],
  ]) {
    for (const [angCode, angLbl] of [['', 'Straight'], ['45', '45° Elbow'], ['90', '90° Elbow']] as const) {
      pushHaw({
        code: angCode ? `FL6${angCode}-${fl}-${hose}` : `FL6-${fl}-${hose}`,
        category: 'SAE flange (C62)',
        subcategory: 'SAE Code 62 flanges',
        description: `HAW SAE Code 62 (6000 PSI) Heavy Flange ${angLbl} ${fmtSizePair(fl, hose)}`,
        size: fmtSizeShort(fl, hose),
        angle: angLbl.startsWith('Straight') ? 'Straight' : angLbl.slice(0, 3),
        hoseType: '4-Spiral / 6-Spiral Hose Insert',
        threadType: 'SAE Code 62',
        connectionType: '4-Bolt Heavy Flange Code 62',
      });
    }
  }

  // D1BJ (JIC Male × BSPP Male), D1BJ90, D1B (BSPT/BSP Male), BF (BSPP M×F), KOMF (Komatsu 30°)
  for (const [jic, bsp] of [
    ...hawStdDashes.map((d): [string, string] => [d, d]),
    ['04', '02'], ['06', '04'], ['08', '06'], ['08', '10'], ['10', '04'], ['10', '08'],
    ['12', '08'], ['12', '16'], ['16', '08'], ['16', '12'], ['20', '16'], ['20', '24'], ['24', '16'], ['32', '24'],
  ]) {
    const straightCode = `D1BJ-${jic}-${bsp}`;
    pushHaw({
      code: straightCode,
      category: 'Adapter / plug',
      subcategory: 'JIC to BSP adapters',
      description: `HAW Male JIC 37° × Male BSPP Straight Adaptor ${fmtSizePair(jic, bsp)}`,
      size: fmtSizeShort(jic, bsp),
      angle: 'Straight',
      hoseType: 'Rigid Steel Adaptor',
      threadType: 'JIC 37° / BSP',
      connectionType: 'Male JIC 37° × Male BSPP Adaptor',
    });

    const elbowCode = `D1BJ90-${jic}-${bsp}`;
    pushHaw({
      code: elbowCode,
      category: 'Adapter / plug',
      subcategory: 'JIC to BSP adapters',
      description: `HAW 90° Male JIC 37° × Male BSPP Elbow Adaptor ${fmtSizePair(jic, bsp)}`,
      size: fmtSizeShort(jic, bsp),
      angle: '90°',
      hoseType: 'Rigid Steel Adaptor',
      threadType: 'JIC 37° / BSP',
      connectionType: '90° Male JIC 37° × Male BSPP Elbow',
    });
  }

  for (const [a, b] of [
    ...['02', ...hawStdDashes].map((d): [string, string] => [d, d]),
    ['04', '02'], ['04', '06'], ['06', '04'], ['06', '08'], ['08', '04'], ['08', '06'], ['08', '12'],
    ['10', '08'], ['12', '04'], ['12', '08'], ['16', '12'], ['20', '16'], ['24', '20'],
  ]) {
    pushHaw({
      code: `D1B-${a}-${b}`,
      category: 'BSP',
      subcategory: 'BSP adapters',
      description: `HAW Male BSPP × Male BSPT Taper Straight Nipple ${fmtSizePair(a, b)}`,
      size: fmtSizeShort(a, b),
      angle: 'Straight',
      hoseType: 'Rigid Steel Adaptor',
      threadType: 'BSP / BSPT',
      connectionType: 'Male BSPP × Male BSPT Taper Nipple',
    });
  }

  for (const d of ['02', '04', '06', '08', '10', '12', '16', '20', '24', '32']) {
    pushHaw({
      code: `BF-${d}-${d}`,
      category: 'BSP',
      subcategory: 'BSP adapters',
      description: `HAW Male BSPP × Female BSPP Swivel Adaptor ${fmtSizePair(d)}`,
      size: DASH_SIZE_LABEL[d] || `-${d}`,
      angle: 'Straight',
      hoseType: 'Rigid Steel Adaptor',
      threadType: 'BSPP',
      connectionType: 'Male BSPP × Female BSPP Swivel',
    });
  }

  for (const d of ['04', '06', '08', '10', '12', '16', '20', '24']) {
    pushHaw({
      code: `KOMF-${d}-${d}`,
      category: 'Komatsu / Japanese cone',
      subcategory: 'Komatsu 30° flare fittings',
      description: `HAW Komatsu Metric 30° Flare Female Swivel Straight ${fmtSizePair(d)}`,
      size: DASH_SIZE_LABEL[d] || `-${d}`,
      angle: 'Straight',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Female Komatsu 30° Flare Swivel',
    });
    pushHaw({
      code: `KOMF45-${d}-${d}`,
      category: 'Komatsu / Japanese cone',
      subcategory: 'Komatsu 30° flare fittings',
      description: `HAW Komatsu Metric 30° Flare Female Swivel 45° Elbow ${fmtSizePair(d)}`,
      size: DASH_SIZE_LABEL[d] || `-${d}`,
      angle: '45°',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Female Komatsu 30° Flare 45° Elbow',
    });
    pushHaw({
      code: `KOMF90-${d}-${d}`,
      category: 'Komatsu / Japanese cone',
      subcategory: 'Komatsu 30° flare fittings',
      description: `HAW Komatsu Metric 30° Flare Female Swivel 90° Elbow ${fmtSizePair(d)}`,
      size: DASH_SIZE_LABEL[d] || `-${d}`,
      angle: '90°',
      hoseType: 'Wire Braid / Spiral Hose Insert',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Female Komatsu 30° Flare 90° Elbow',
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// 4. Unified Builder & Hazmat In-Place Enrichment Helper
// ---------------------------------------------------------------------------

const GENERIC_STUB_DESCRIPTIONS = new Set([
  'ADAPTORS',
  'FLANGEFITTINGS',
  'JIC/NPT ADAPTORS',
  'JIC/NPT ADAPTOR',
  '1 WIRE COLLARS',
  'ONE WIRE COLLARS',
  '2 WIRE COLLARS',
  'TWO WIRE COLLARS',
  'FOUR WIRE COLLARS',
  '4 WIRE COLLARS',
  'SIX WIRE COLLARS',
  '6 WIRE COLLARS',
  'TEFLON COLLARS',
  'ORFSF FITTINGS',
  'BSP FEMALE FITINGS',
  'BSP MALE FITINGS',
  'JIC FEMALE HOSE FITTINGS',
  'JIC MALE HOSE FITTINGS',
  'FEMALE METRIC FITTINGS',
  'METRIC FITTING',
  'MERIC FITINGS MALE',
  'MALE METRIC FITTINGS',
  'METRIC ADAPTORS',
  'NPT ADAPTORS',
  'NPT/MALE/FEMALE REDUCER',
  'NPTF/NPTF90ADADPTOR',
  'MALE PLUG',
  'MALE PLUGS(JIC)',
  'MALE PLIUG',
  'JIC/SAE ADAPTOR',
  'JIC/SAE45DEGREES ADAPTORS',
  'JIC/NPT ELBOW ADAPTORS',
  'MALE /FEMALE ELBOW',
]);

export function isGenericHazmatStubDescription(desc?: string): boolean {
  const clean = (desc || '').trim().toUpperCase().replace(/\s+/g, ' ');
  return !clean || GENERIC_STUB_DESCRIPTIONS.has(clean);
}

export interface BrandCrossRefEnrichment {
  description: string;
  crossRefNote: string;
  suggestedRegularCode?: string;
}

/**
 * Given an existing Hazmat item code (never modified or replaced), returns concise
 * engineering description + verified cross-references from HAW, Intertraco, and Eaton/Weatherhead.
 */
export function buildHazmatCrossRefEnrichment(hazmatCode: string): BrandCrossRefEnrichment | null {
  const code = (hazmatCode || '').trim().toUpperCase();
  const cmp = compactCode(code);
  if (!cmp) return null;

  // Weatherhead / HAW WC* & WTF*
  const wcMatch = cmp.match(/^(WC\d{4}|WTF\d{4})X?(\d{2})(?:X?(\d{2}))?$/);
  if (wcMatch) {
    const [, prefix, p1, p2] = wcMatch;
    const baseSpec = WEATHERHEAD_SERIES.find((s) => s.hazmatPrefix === prefix);
    if (baseSpec) {
      const cCode = baseSpec.singlePort ? `${baseSpec.cPrefix}X${p1}` : `${baseSpec.cPrefix}X${p1}X${p2 || p1}`;
      const sizeStr = baseSpec.singlePort ? fmtSizePair(p1) : fmtSizePair(p1, p2 || p1);
      return {
        description: `${baseSpec.title} ${sizeStr} (${baseSpec.saeRef})`.slice(0, 500),
        crossRefNote: `Eaton/Weatherhead: ${cCode} | HAW: ${code}`,
        suggestedRegularCode: cCode,
      };
    }
  }

  // Intertraco / HAW Ferrules (D220000 / D200000 / D560000 / D660022 / D770000)
  const ferMatch = code.match(/^(D220000|D200000|D560000|D660022|D770000)-(\d{2})(NS)?$/);
  if (ferMatch) {
    const [, pref, dash] = ferMatch;
    const interSeries =
      pref === 'D560000'
        ? 'S0420'
        : pref === 'D660022'
          ? 'S619'
          : pref === 'D770000'
            ? 'S00TK'
            : 'SN03T';
    const interCode = `${interSeries}-${dash}`;
    const descMap: Record<string, string> = {
      SN03T: 'No-Skive Wire-Braid Hose Ferrule (1SN/2SN/2SC)',
      S0420: 'Skive Multi-Spiral & Heavy Wire Ferrule (4SP/4SH/R12)',
      S619: 'External-Skive Interlock Hose Ferrule (R13/R15)',
      S00TK: 'No-Skive Thermoplastic Hose Ferrule (R7/R8/R6)',
    };
    return {
      description: `${descMap[interSeries]} ${DASH_SIZE_LABEL[dash] || `-${dash}`} · Intertraco ${interCode}`.slice(0, 500),
      crossRefNote: `Intertraco: ${interCode} | HAW: ${code}`,
      suggestedRegularCode: interCode,
    };
  }

  // HAW Hose Fittings (BSPF, BSPM, JICF, JICM, ORFSF, ORFSM, FL3, FL6, FL9, METF, METM)
  const jicMatch = cmp.match(/^(JICF|JICM)(45|90)?(\d{2})(\d{2})/);
  if (jicMatch) {
    const [, fm, ang, end, hose] = jicMatch;
    const isF = fm === 'JICF';
    const interPref = isF ? (ang === '45' ? 'FJH41B' : ang === '90' ? 'FJH91B' : 'FJH11B') : 'MJ10B';
    const interCode = `${interPref}-${hose}-${end}`;
    const threadTxt = JIC_THREAD_BY_DASH[end] || `-${end}`;
    const angTxt = ang ? `${ang}° Elbow ` : 'Straight ';
    return {
      description: `JIC 37° ${isF ? 'Female Swivel' : 'Male Flare'} ${angTxt}Hose Fitting ${fmtSizePair(end, hose)} (${threadTxt})`.slice(0, 500),
      crossRefNote: `Intertraco: ${interCode} | HAW: ${code}`,
      suggestedRegularCode: isF && end === hose ? interCode : undefined,
    };
  }

  const bspMatch = cmp.match(/^(BSPF|BSPM)(45|90)?(\d{2})(\d{2})/);
  if (bspMatch) {
    const [, fm, ang, end, hose] = bspMatch;
    const isF = fm === 'BSPF';
    const interPref = isF ? (ang === '45' ? 'FB43B' : ang === '90' ? 'FB93B' : 'FB13B') : 'MB10B';
    const interCode = `${interPref}-${hose}-${end}`;
    const angTxt = ang ? `${ang}° Elbow ` : 'Straight ';
    return {
      description: `BSPP 60° Cone ${isF ? 'Female Swivel' : 'Male Rigid'} ${angTxt}Hose Fitting ${fmtSizePair(end, hose)}`.slice(0, 500),
      crossRefNote: `Intertraco: ${interCode} | HAW: ${code}`,
      suggestedRegularCode: isF && end === hose ? interCode : undefined,
    };
  }

  const orfsMatch = cmp.match(/^(ORFSF|ORFSM)(45|90)?(\d{2})(\d{2})/);
  if (orfsMatch) {
    const [, fm, ang, end, hose] = orfsMatch;
    const isF = fm === 'ORFSF';
    const interPref = isF ? (ang === '45' ? 'OR43B' : ang === '90' ? 'OR93B' : 'OR13B') : 'FOM19B';
    const interCode = `${interPref}-${hose}-${end}`;
    const threadTxt = ORFS_THREAD_BY_DASH[end] || `-${end}`;
    const angTxt = ang ? `${ang}° Elbow ` : 'Straight ';
    return {
      description: `ORFS Flat-Face ${isF ? 'Female Swivel' : 'Male'} ${angTxt}Hose Fitting ${fmtSizePair(end, hose)} (${threadTxt})`.slice(0, 500),
      crossRefNote: `Intertraco: ${interCode} | HAW: ${code}`,
      suggestedRegularCode: isF && end === hose ? interCode : undefined,
    };
  }

  const flMatch = cmp.match(/^(FL3|FL6|FL9)(45|90)?(\d{2})(\d{2})/);
  if (flMatch) {
    const [, ser, ang, fl, hose] = flMatch;
    const is62 = ser === 'FL6' || ser === 'FL9';
    const psiLabel = is62 ? 'SAE Code 62 (6000 PSI) Heavy Flange' : 'SAE Code 61 (3000 PSI) Flange';
    const interPref = is62
      ? ang === '45'
        ? 'AX42B'
        : ang === '90'
          ? 'AX92B'
          : 'AX12B'
      : ang === '45'
        ? 'AX40B'
        : ang === '90'
          ? 'AX90B'
          : 'AX10B';
    const interCode = `${interPref}-${hose}-${fl}`;
    const angTxt = ang ? `${ang}° Elbow ` : 'Straight ';
    return {
      description: `${psiLabel} ${angTxt}Hose Fitting ${fmtSizePair(fl, hose)}`.slice(0, 500),
      crossRefNote: `Intertraco: ${interCode} | HAW: ${code}`,
      suggestedRegularCode: fl === hose ? interCode : undefined,
    };
  }

  const metMatch = cmp.match(/^(METF|METM)(45|90)?(\d{2})([LS])(\d{2})$/);
  if (metMatch) {
    const [, fm, ang, tube, ls, hose] = metMatch;
    const isF = fm === 'METF';
    const isL = ls === 'L';
    const interPref = isF
      ? isL
        ? ang === '45'
          ? 'FL43B'
          : ang === '90'
            ? 'FL93B'
            : 'FL13B'
        : ang === '45'
          ? 'FS43B'
          : ang === '90'
            ? 'FS93B'
            : 'FS13B'
      : isL
        ? 'ML10B'
        : 'MS10B';
    const interCode = `${interPref}-${hose}-${tube}`;
    const threadTxt = isL ? DIN_TUBE_TO_THREAD_L[tube] || `${tube}L` : DIN_TUBE_TO_THREAD_S[tube] || `${tube}S`;
    const angTxt = ang ? `${ang}° Elbow ` : 'Straight ';
    return {
      description: `DIN 24° ${isL ? 'Light (DKOL)' : 'Heavy (DKOS)'} ${isF ? 'Female Swivel' : 'Male'} ${angTxt}${threadTxt} × ${DASH_INCH[hose] || `-${hose}`}`.slice(0, 500),
      crossRefNote: `Intertraco: ${interCode} | HAW: ${code}`,
      suggestedRegularCode: isF ? interCode : undefined,
    };
  }

  // HAW D1BJ / D1B adaptors
  const d1bjMatch = cmp.match(/^D1BJ(90)?(\d{2})(\d{2})$/);
  if (d1bjMatch) {
    const [, ang, jic, bsp] = d1bjMatch;
    return {
      description: `${ang ? '90° ' : ''}Male JIC 37° × Male BSPP Steel Adaptor ${fmtSizePair(jic, bsp)}`.slice(0, 500),
      crossRefNote: `HAW: D1BJ${ang || ''}-${jic}-${bsp}`,
    };
  }

  const d1bMatch = cmp.match(/^D1B(\d{2})(\d{2})$/);
  if (d1bMatch) {
    const [, a, b] = d1bMatch;
    return {
      description: `Male BSPP × Male BSPT Taper Steel Nipple ${fmtSizePair(a, b)}`.slice(0, 500),
      crossRefNote: `HAW: D1B-${a}-${b}`,
    };
  }

  return null;
}

export function buildHawIntertracoWeatherheadCatalogueInputs(
  hazmatStockList: HazmatStockInput[] = []
): FittingInput[] {
  const hazmatIndex = hazmatStockList.length > 0 ? createHazmatIndex(hazmatStockList) : undefined;
  const raw: FittingInput[] = [
    ...buildWeatherheadInputs(hazmatIndex),
    ...buildIntertracoInputs(hazmatIndex),
    ...buildHawInputs(hazmatIndex),
  ];

  // Deterministic deduplication by brand + regularCode
  const deduped = new Map<string, FittingInput>();
  for (const item of raw) {
    const key = `${(item.brand || '').toUpperCase()}|${compactCode(item.regularCode)}`;
    if (!deduped.has(key)) {
      deduped.set(key, item);
    }
  }

  return Array.from(deduped.values()).sort((a, b) =>
    `${a.brand}|${a.regularCode}`.localeCompare(`${b.brand}|${b.regularCode}`)
  );
}
