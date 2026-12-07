import { FittingInput, HazmatStockInput } from '../types/fitting';
import { compactCode, createHazmatIndex, HazmatIndex, isGenericHazmatLabel } from '../lib/hazmatMatcher';
import { inferFittingCategory } from '../lib/fittingClassifier';
import { normalizeBrandName } from '../lib/brandNormalization';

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
};

function fmtSize(a: string, b?: string): string {
  const aP = a.padStart(2, '0');
  const bP = b ? b.padStart(2, '0') : '';
  if (!bP || aP === bP) return DASH_SIZE_LABEL[aP] || `-${aP}`;
  return `-${aP} × -${bP} (${DASH_INCH[aP] || aP} × ${DASH_INCH[bP] || bP})`.slice(0, 60);
}

function findExactStockedHazmatCode(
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

function buildEntry(
  raw: Omit<FittingInput, 'isSample'> & { isSample?: boolean }
): FittingInput {
  const jachrisCode = (raw.jachrisCode || '').slice(0, 120);
  const regularCode = (raw.regularCode || '').slice(0, 120);
  const gatesCode = (raw.gatesCode || '').slice(0, 80);
  const supplierItemCode = (raw.supplierItemCode || '').slice(0, 80);
  const description = (raw.description || '').slice(0, 500);
  const threadType = (raw.threadType || '').slice(0, 80);
  const connectionType = (raw.connectionType || '').slice(0, 80);

  return {
    ...raw,
    category: inferFittingCategory({
      category: raw.category,
      description,
      threadType,
      connectionType,
      code: [jachrisCode, regularCode, gatesCode, supplierItemCode].filter(Boolean).join(' '),
    }).slice(0, 80),
    description,
    size: (raw.size || '').slice(0, 60),
    angle: (raw.angle || '').slice(0, 40),
    hoseType: (raw.hoseType || '').slice(0, 80),
    gatesCode,
    supplierItemCode,
    threadType,
    connectionType,
    technicalNotes: (raw.technicalNotes || '').slice(0, 1500),
    brand: normalizeBrandName(raw.brand).slice(0, 100),
    mainCategory: raw.mainCategory,
    subcategory: (raw.subcategory || '').slice(0, 100),
    jachrisCode,
    regularCode,
    stockItemCode: (raw.stockItemCode || '').slice(0, 120),
    isSample: false,
  };
}

// ---------------------------------------------------------------------------
// 1. Gates Ferrules (GS1F-2, GSP1F-2, GS1F-4, GSP1F-4, GS1F-6, GSP1F-6)
// ---------------------------------------------------------------------------

function buildGatesFerruleInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];
  const specs: Array<{
    series: string;
    wireLabel: string;
    hoseSpec: string;
    dashes: string[];
    hazmatPrefix: string;
  }> = [
    {
      series: 'GS1F-2',
      wireLabel: 'No-Skive 1/2-Wire Ferrule',
      hoseSpec: 'SAE 100R1AT / 100R2AT / GlobalSpiral',
      dashes: ['6', '8', '10', '12', '16', '20', '24', '32'],
      hazmatPrefix: 'D220000-',
    },
    {
      series: 'GSP1F-2',
      wireLabel: 'Heavy GlobalSpiral Plus No-Skive 2-Wire/Interlock Ferrule',
      hoseSpec: 'GlobalSpiral Plus (-24/-32)',
      dashes: ['24', '32'],
      hazmatPrefix: 'D220000-',
    },
    {
      series: 'GS1F-4',
      wireLabel: '4-Spiral No-Skive Interlock Ferrule',
      hoseSpec: '4-Spiral (4SP / EFG4K / EFG5K)',
      dashes: ['6', '8', '10', '12', '16', '20'],
      hazmatPrefix: 'D560000-',
    },
    {
      series: 'GSP1F-4',
      wireLabel: 'GlobalSpiral Plus 4-Spiral No-Skive Ferrule',
      hoseSpec: '4-Spiral Plus (EFG4K / EFG5K)',
      dashes: ['24', '32'],
      hazmatPrefix: 'D560000-',
    },
    {
      series: 'GS1F-6',
      wireLabel: '6-Spiral Heavy No-Skive Interlock Ferrule',
      hoseSpec: '6-Spiral (EFG6K / 6000 PSI)',
      dashes: ['12', '16', '20'],
      hazmatPrefix: 'D6600',
    },
    {
      series: 'GSP1F-6',
      wireLabel: 'GlobalSpiral Plus 6-Spiral Heavy No-Skive Ferrule',
      hoseSpec: '6-Spiral Plus (EFG6K -24/-32)',
      dashes: ['24', '32'],
      hazmatPrefix: 'D6600',
    },
  ];

  for (const spec of specs) {
    for (const d of spec.dashes) {
      const pad = d.padStart(2, '0');
      const code = `${spec.series === 'GS1F-2' && Number(d) >= 10 ? `${d}` : `${Number(d)}`}${spec.series}`;
      const mmHint =
        pad === '06' ? '10mm' :
        pad === '08' ? '13mm' :
        pad === '10' ? '16mm' :
        pad === '12' ? '19mm' :
        pad === '16' ? '25mm' :
        pad === '20' ? '32mm' :
        pad === '24' ? '40mm' : '50mm';
      const haz = findExactStockedHazmatCode([code], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Hose ferrule',
          description: `Gates ${code} ${spec.wireLabel} (${DASH_SIZE_LABEL[pad]} / ${mmHint})`,
          size: fmtSize(pad),
          angle: 'Not applicable',
          hoseType: spec.hoseSpec,
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: '',
          connectionType: 'Hose Ferrule / Interlock Collar',
          technicalNotes: `Gates ${spec.series} series ferrule (${code}, ${mmHint} / -${pad}). Compatible with ${spec.hoseSpec}. Hazmat series equiv: ${spec.hazmatPrefix}${pad}.`,
          brand: 'Gates',
          mainCategory: 'Hydraulic accessories',
          subcategory: 'Hose connectors',
        })
      );
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// 2. Gates Hydraulic Hoses (G1, G2, M2T, EX2SC, G2XH, EFG3K..EFG6K, MXG4K)
// ---------------------------------------------------------------------------

function buildGatesHoseInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];
  const hoses: Array<{
    series: string;
    name: string;
    spec: string;
    subcat: string;
    dashes: string[];
    hazPrefix: string;
  }> = [
    {
      series: 'G1',
      name: 'Gates Global G1 1-Wire Braid Hose',
      spec: 'SAE 100R1AT / EN 853 1SN',
      subcat: '1-wire braid hoses',
      dashes: ['3', '4', '5', '6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R1AT',
    },
    {
      series: 'G2',
      name: 'Gates Global G2 2-Wire Braid Hose',
      spec: 'SAE 100R2AT / EN 853 2SN',
      subcat: '2-wire braid hoses',
      dashes: ['3', '4', '5', '6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R2AT',
    },
    {
      series: 'M2T',
      name: 'Gates MegaTuff M2T Compact 2-Wire Hose',
      spec: 'SAE 100R16 / EN 857 2SC',
      subcat: '2-wire braid hoses',
      dashes: ['4', '5', '6', '8', '10', '12', '16', '20'],
      hazPrefix: 'R2AT',
    },
    {
      series: 'EX2SC',
      name: 'Gates EX2SC Compact 2-Wire Braid Hose',
      spec: 'EN 857 2SC',
      subcat: '2-wire braid hoses',
      dashes: ['4', '5', '6', '8', '10', '12', '16'],
      hazPrefix: 'R2AT',
    },
    {
      series: 'G2XH',
      name: 'Gates G2XH High-Temp 2-Wire Braid Hose',
      spec: 'SAE 100R2AT High-Temp (+121°C)',
      subcat: '2-wire braid hoses',
      dashes: ['4', '6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R2AT',
    },
    {
      series: 'EFG3K',
      name: 'Gates MegaSpiral EFG3K 3000 PSI Isobaric Spiral Hose',
      spec: 'SAE 100R12 / ISO 18752 (3000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['12', '16', '20', '24', '32'],
      hazPrefix: '4SP',
    },
    {
      series: 'EFG4K',
      name: 'Gates MegaSpiral EFG4K 4000 PSI Isobaric Spiral Hose',
      spec: 'SAE 100R12 / EN 856 4SP (4000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: '4SH',
    },
    {
      series: 'EFG5K',
      name: 'Gates MegaSpiral EFG5K 5000 PSI Isobaric Spiral Hose',
      spec: 'SAE 100R13 (5000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R15',
    },
    {
      series: 'EFG6K',
      name: 'Gates MegaSpiral EFG6K 6000 PSI Isobaric Spiral Hose',
      spec: 'SAE 100R15 (6000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R15',
    },
    {
      series: 'MXG4K',
      name: 'Gates MegaSys MXG 4K XtraTuff 4000 PSI Hose',
      spec: 'ISO 18752 4000 PSI Compact Spiral',
      subcat: '4-wire spiral hoses',
      dashes: ['6', '8', '10', '12', '16'],
      hazPrefix: '4SH',
    },
  ];

  for (const h of hoses) {
    for (const d of h.dashes) {
      const pad = d.padStart(2, '0');
      const code = `${d}${h.series}`;
      const haz = findExactStockedHazmatCode([code, `${h.hazPrefix}${pad}`, `${h.hazPrefix}-${pad}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Hose',
          description: `${h.name} ${code} (${DASH_SIZE_LABEL[pad]} · ${h.spec})`,
          size: fmtSize(pad),
          angle: 'Not applicable',
          hoseType: h.spec,
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: '',
          connectionType: 'Hydraulic Hose',
          technicalNotes: `${h.name} (${h.spec}).${haz.hazmatCode ? ` Hazmat equiv: ${haz.hazmatCode}.` : ''}`,
          brand: 'Gates',
          mainCategory: 'Hydraulic hoses',
          subcategory: h.subcat,
        })
      );
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// 3. Gates MegaCrimp (G) & GlobalSpiral (GS / GSP) Couplings
// ---------------------------------------------------------------------------

function buildGatesCouplingInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];

  // A. MegaCrimp G Series
  const megaConfigs: Array<{
    suffix: string;
    category: string;
    subcategory: string;
    threadType: string;
    connectionType: string;
    angle: string;
    pairs: Array<[string, string]>;
  }> = [
    {
      suffix: 'FJX',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: 'Straight',
      pairs: [
        ['4', '4'], ['5', '5'], ['6', '6'], ['8', '8'], ['10', '10'], ['12', '12'], ['16', '16'], ['20', '20'],
        ['4', '6'], ['6', '4'], ['6', '8'], ['8', '6'], ['8', '10'], ['10', '8'], ['10', '12'],
        ['12', '10'], ['12', '16'], ['16', '12'], ['16', '20'],
      ],
    },
    {
      suffix: 'FJX45',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '45°',
      pairs: ['4', '5', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FJX90M',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '90° (Medium Drop)',
      pairs: ['4', '5', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FJX90S',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '90° (Short Drop)',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: 'Straight',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'], ['12', '12'], ['16', '16'], ['20', '20'],
        ['6', '4'], ['8', '6'], ['10', '8'], ['12', '10'], ['16', '12'],
      ],
    },
    {
      suffix: 'FFORX45S',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: '45° (Short Drop)',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX90S',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: '90° (Short Drop)',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX90M',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: '90° (Medium Drop)',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX90L',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: '90° (Long Drop)',
      pairs: ['4', '6', '8', '10', '12', '16'].map((d) => [d, d]),
    },
    {
      suffix: 'FBSPORX',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone O-Ring Swivel',
      angle: 'Straight',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FBSPORX45',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone O-Ring Swivel',
      angle: '45°',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FBSPORX90',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone O-Ring Swivel',
      angle: '90°',
      pairs: ['4', '6', '8', '10', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'MP',
      category: 'NPT',
      subcategory: 'NPT fittings',
      threadType: 'NPT',
      connectionType: 'Male NPTF Taper Pipe',
      angle: 'Straight',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'], ['12', '12'], ['16', '16'], ['20', '20'],
        ['4', '2'], ['6', '4'], ['8', '6'], ['12', '8'], ['16', '12'],
      ],
    },
    {
      suffix: 'FL',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: 'Straight',
      pairs: ['8', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FL45',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '45°',
      pairs: ['8', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FL90S',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '90° (Short Drop)',
      pairs: ['8', '12', '16', '20'].map((d) => [d, d]),
    },
    {
      suffix: 'FL90M',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '90° (Medium Drop)',
      pairs: ['8', '12', '16', '20'].map((d) => [d, d]),
    },
  ];

  for (const cfg of megaConfigs) {
    for (const [hoseRaw, endRaw] of cfg.pairs) {
      const hPad = hoseRaw.padStart(2, '0');
      const ePad = endRaw.padStart(2, '0');
      const code = `${Number(hoseRaw)}G-${Number(endRaw)}${cfg.suffix}`;
      const isJump = hPad !== ePad;
      const haz = findExactStockedHazmatCode([code, `${Number(hoseRaw)}G${Number(endRaw)}${cfg.suffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: cfg.category,
          description: `Gates MegaCrimp ${code}${isJump ? ' Jump-Size' : ''} ${cfg.connectionType} ${cfg.angle !== 'Straight' ? `${cfg.angle} ` : ''}(${fmtSize(hPad, isJump ? ePad : undefined)})`,
          size: fmtSize(hPad, isJump ? ePad : undefined),
          angle: cfg.angle,
          hoseType: 'Gates MegaCrimp (1-Piece Wire Braid / R12)',
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: cfg.threadType,
          connectionType: isJump ? `${cfg.connectionType} (Jump Size)` : cfg.connectionType,
          technicalNotes: `Gates MegaCrimp 1-piece hydraulic coupling (${code}).`,
          brand: 'Gates',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: isJump ? 'Jump-size / reducer adapters' : cfg.subcategory,
        })
      );
    }
  }

  // B. MegaCrimp DIN 24° Light (FDLORX) & Heavy (FDHORX)
  const megaDinL: Array<[string, string]> = [
    ['4', '6'], ['4', '8'], ['5', '10'], ['6', '10'], ['6', '12'],
    ['8', '15'], ['10', '18'], ['12', '22'], ['16', '28'], ['20', '35'],
  ];
  const megaDinS: Array<[string, string]> = [
    ['4', '8'], ['6', '10'], ['6', '12'], ['8', '14'], ['8', '16'],
    ['10', '20'], ['12', '20'], ['16', '25'], ['20', '30'],
  ];
  for (const [hose, mm] of megaDinL) {
    for (const [angSuffix, angLabel] of [['', 'Straight'], ['45', '45°'], ['90', '90°']] as const) {
      const code = `${hose}G-${mm}FDLORX${angSuffix}`;
      const haz = findExactStockedHazmatCode([code, `${hose}G${mm}FDLORX${angSuffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'DIN',
          description: `Gates MegaCrimp DIN 24° Light Swivel ${angLabel} ${code} (${mm}L × -${hose.padStart(2, '0')})`,
          size: `${mm.padStart(2, '0')}mm × -${hose.padStart(2, '0')}`,
          angle: angLabel,
          hoseType: 'Gates MegaCrimp',
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: 'DIN Light Series',
          connectionType: 'Female DIN 24° Light Swivel O-Ring',
          technicalNotes: `Gates MegaCrimp DIN 24° Light (DKOL) coupling (${code}).`,
          brand: 'Gates',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'DIN fittings',
        })
      );
    }
  }
  for (const [hose, mm] of megaDinS) {
    for (const [angSuffix, angLabel] of [['', 'Straight'], ['45', '45°'], ['90', '90°']] as const) {
      const code = `${hose}G-${mm}FDHORX${angSuffix}`;
      const haz = findExactStockedHazmatCode([code, `${hose}G${mm}FDHORX${angSuffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'DIN',
          description: `Gates MegaCrimp DIN 24° Heavy Swivel ${angLabel} ${code} (${mm}S × -${hose.padStart(2, '0')})`,
          size: `${mm.padStart(2, '0')}mm × -${hose.padStart(2, '0')}`,
          angle: angLabel,
          hoseType: 'Gates MegaCrimp',
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: 'DIN Heavy Series',
          connectionType: 'Female DIN 24° Heavy Swivel O-Ring',
          technicalNotes: `Gates MegaCrimp DIN 24° Heavy (DKOS) coupling (${code}).`,
          brand: 'Gates',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'DIN fittings',
        })
      );
    }
  }

  // C. GlobalSpiral GS (-6..-20) & GSP (-24, -32) Couplings
  const gsConfigs: Array<{
    suffix: string;
    category: string;
    subcategory: string;
    threadType: string;
    connectionType: string;
    angle: string;
    pairs: Array<[string, string]>;
  }> = [
    {
      suffix: 'FJX',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: 'Straight',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FJX45S',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '45° (Short Drop)',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FJX90M',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '90° (Medium Drop)',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: 'Straight',
      pairs: ['6', '8', '10', '12', '16', '20', '24'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX45S',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: '45° (Short Drop)',
      pairs: ['6', '8', '10', '12', '16', '20', '24'].map((d) => [d, d]),
    },
    {
      suffix: 'FFORX90S',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel',
      angle: '90° (Short Drop)',
      pairs: ['6', '8', '10', '12', '16', '20', '24'].map((d) => [d, d]),
    },
    {
      suffix: 'FBSPORX',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone O-Ring Swivel',
      angle: 'Straight',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FBSPORX45',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone O-Ring Swivel',
      angle: '45°',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FBSPORX90',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone O-Ring Swivel',
      angle: '90°',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FL',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: 'Straight',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      suffix: 'FL45M',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '45° (Medium Drop)',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      suffix: 'FL90M',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '90° (Medium Drop)',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      suffix: 'FL90S',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '90° (Short Drop)',
      pairs: ['8', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
    {
      suffix: 'FLH',
      category: 'SAE flange (C62)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 62',
      connectionType: '4-Bolt Heavy Flange (6000 PSI)',
      angle: 'Straight',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      suffix: 'FLH45M',
      category: 'SAE flange (C62)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 62',
      connectionType: '4-Bolt Heavy Flange (6000 PSI)',
      angle: '45° (Medium Drop)',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      suffix: 'FLH90M',
      category: 'SAE flange (C62)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 62',
      connectionType: '4-Bolt Heavy Flange (6000 PSI)',
      angle: '90° (Medium Drop)',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '20'], ['20', '24'], ['24', '32'],
      ],
    },
    {
      suffix: 'MP',
      category: 'NPT',
      subcategory: 'NPT fittings',
      threadType: 'NPT',
      connectionType: 'Male NPTF Taper Pipe',
      angle: 'Straight',
      pairs: ['6', '8', '10', '12', '16', '20', '24', '32'].map((d) => [d, d]),
    },
  ];

  for (const cfg of gsConfigs) {
    for (const [hoseRaw, endRaw] of cfg.pairs) {
      const hPad = hoseRaw.padStart(2, '0');
      const ePad = endRaw.padStart(2, '0');
      const gsSeries = hoseRaw === '24' || hoseRaw === '32' ? 'GSP' : 'GS';
      const code = `${Number(hoseRaw)}${gsSeries}-${Number(endRaw)}${cfg.suffix}`;
      const isJump = hPad !== ePad;
      const haz = findExactStockedHazmatCode([code, `${Number(hoseRaw)}${gsSeries}${Number(endRaw)}${cfg.suffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: cfg.category,
          description: `Gates GlobalSpiral ${code}${isJump ? ' Jump-Size' : ''} ${cfg.connectionType} ${cfg.angle !== 'Straight' ? `${cfg.angle} ` : ''}(${fmtSize(hPad, isJump ? ePad : undefined)})`,
          size: fmtSize(hPad, isJump ? ePad : undefined),
          angle: cfg.angle,
          hoseType: 'Gates GlobalSpiral 4/6-Spiral Interlock (2-Piece)',
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: cfg.threadType,
          connectionType: isJump ? `${cfg.connectionType} (Jump Size)` : cfg.connectionType,
          technicalNotes: `Gates GlobalSpiral (${gsSeries}) heavy spiral interlock stem (${code}). Pair with ${Number(hoseRaw)}${gsSeries}1F-4 or ${Number(hoseRaw)}${gsSeries}1F-6 ferrule.`,
          brand: 'Gates',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: isJump ? 'Jump-size / reducer adapters' : cfg.subcategory,
        })
      );
    }
  }

  // GlobalSpiral DIN 24° Light (FDLORX) & Heavy (FDHORX)
  const gsDinL: Array<[string, string]> = [
    ['6', '12'], ['8', '15'], ['10', '18'], ['12', '22'], ['16', '28'], ['20', '35'], ['24', '42'],
  ];
  const gsDinS: Array<[string, string]> = [
    ['6', '10'], ['6', '12'], ['8', '14'], ['8', '16'], ['10', '20'], ['12', '20'], ['16', '25'], ['20', '30'], ['24', '38'],
  ];
  for (const [hose, mm] of gsDinL) {
    const gsSeries = hose === '24' ? 'GSP' : 'GS';
    for (const [angSuffix, angLabel] of [['', 'Straight'], ['45', '45°'], ['90', '90°']] as const) {
      const code = `${hose}${gsSeries}-${mm}FDLORX${angSuffix}`;
      const haz = findExactStockedHazmatCode([code, `${hose}${gsSeries}${mm}FDLORX${angSuffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'DIN',
          description: `Gates GlobalSpiral DIN 24° Light Swivel ${angLabel} ${code} (${mm}L × -${hose.padStart(2, '0')})`,
          size: `${mm.padStart(2, '0')}mm × -${hose.padStart(2, '0')}`,
          angle: angLabel,
          hoseType: 'Gates GlobalSpiral 4/6-Spiral Interlock',
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: 'DIN Light Series',
          connectionType: 'Female DIN 24° Light Swivel O-Ring',
          technicalNotes: `Gates GlobalSpiral DIN 24° Light (DKOL) coupling (${code}).`,
          brand: 'Gates',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'DIN fittings',
        })
      );
    }
  }
  for (const [hose, mm] of gsDinS) {
    const gsSeries = hose === '24' ? 'GSP' : 'GS';
    for (const [angSuffix, angLabel] of [['', 'Straight'], ['45', '45°'], ['90', '90°']] as const) {
      const code = `${hose}${gsSeries}-${mm}FDHORX${angSuffix}`;
      const haz = findExactStockedHazmatCode([code, `${hose}${gsSeries}${mm}FDHORX${angSuffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'DIN',
          description: `Gates GlobalSpiral DIN 24° Heavy Swivel ${angLabel} ${code} (${mm}S × -${hose.padStart(2, '0')})`,
          size: `${mm.padStart(2, '0')}mm × -${hose.padStart(2, '0')}`,
          angle: angLabel,
          hoseType: 'Gates GlobalSpiral 4/6-Spiral Interlock',
          gatesCode: code,
          supplierItemCode: haz.hazmatCode || code,
          threadType: 'DIN Heavy Series',
          connectionType: 'Female DIN 24° Heavy Swivel O-Ring',
          technicalNotes: `Gates GlobalSpiral DIN 24° Heavy (DKOS) coupling (${code}).`,
          brand: 'Gates',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'DIN fittings',
        })
      );
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// 4. Jachris Hydraulic Adapters (RED FJS, RED NFN, CAP FJ/FOR, TEE, ELB)
// ---------------------------------------------------------------------------

function buildJachrisAdapterInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];

  // JIC Female Swivel × JIC Male Tube/Hose Reducers (RED xxFJSxxJ <-> 10F-JS06J <-> Weatherhead C5015)
  const jicRedPairs: Array<[string, string]> = [
    ['06', '04'],
    ['08', '04'], ['08', '06'],
    ['10', '06'], ['10', '08'],
    ['12', '06'], ['12', '08'], ['12', '10'],
    ['16', '08'], ['16', '10'], ['16', '12'],
    ['20', '12'], ['20', '16'],
    ['24', '16'], ['24', '20'],
    ['32', '20'], ['32', '24'],
  ];
  for (const [fDash, mDash] of jicRedPairs) {
    const code = `RED ${fDash}FJS${mDash}J`;
    const hyphenAlt = `${fDash}F-JS${mDash}J`;
    const whCode = `WC5015X${fDash}X${mDash}`;
    const haz = findExactStockedHazmatCode([code, hyphenAlt, whCode], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode || code,
        regularCode: code,
        category: 'JIC',
        description: `Jachris JIC 37° Female Swivel × Male Reducer ${code} (${DASH_INCH[fDash]} JIC Female × ${DASH_INCH[mDash]} JIC Male; alt ${hyphenAlt})`,
        size: fmtSize(fDash, mDash),
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: haz.hazmatCode || whCode,
        threadType: 'JIC 37°',
        connectionType: 'Female JIC Swivel × Male JIC 37° Reducer',
        technicalNotes: `Jachris JIC 37° reducer ${code} (also written ${hyphenAlt}). Weatherhead / SAE 070123 equiv: ${whCode}.`,
        brand: 'Jachris',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Jump-size / reducer adapters',
      })
    );
  }

  // Male NPT × Female NPT Reducer Bushings (RED xxNxxFN)
  const nptRedPairs: Array<[string, string]> = [
    ['04', '02'], ['06', '02'], ['06', '04'],
    ['08', '02'], ['08', '04'], ['08', '06'],
    ['12', '04'], ['12', '06'], ['12', '08'],
    ['16', '04'], ['16', '06'], ['16', '08'], ['16', '12'],
    ['20', '08'], ['20', '12'], ['20', '16'],
    ['24', '12'], ['24', '16'], ['24', '20'],
    ['32', '16'], ['32', '20'], ['32', '24'],
  ];
  for (const [mDash, fDash] of nptRedPairs) {
    const code = `RED ${mDash}N${fDash}FN`;
    const haz = findExactStockedHazmatCode([code], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode || code,
        regularCode: code,
        category: 'NPT',
        description: `Jachris NPT Reducing Bush ${code} (${DASH_INCH[mDash]} Male NPT × ${DASH_INCH[fDash]} Female NPT)`,
        size: fmtSize(mDash, fDash),
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: haz.hazmatCode || code,
        threadType: 'NPT',
        connectionType: 'Male NPT × Female NPT Reducing Bush',
        technicalNotes: `Jachris NPT pipe reducing bushing (${code}).`,
        brand: 'Jachris',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Jump-size / reducer adapters',
      })
    );
  }

  // Jachris Caps (CAP xxFJ JIC & CAP xxFOR ORFS)
  for (const d of ['04', '06', '08', '10', '12', '16', '20', '24', '32']) {
    const fjCode = `CAP ${d}FJ`;
    const fjHaz = findExactStockedHazmatCode([fjCode], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: fjHaz.jachrisCode || fjCode,
        regularCode: fjCode,
        category: 'JIC',
        description: `Jachris Female JIC 37° Swivel Cap ${fjCode} (${DASH_SIZE_LABEL[d]})`,
        size: fmtSize(d),
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: fjHaz.hazmatCode || fjCode,
        threadType: 'JIC 37°',
        connectionType: 'Female JIC 37° Swivel Cap',
        technicalNotes: `Jachris JIC 37° female sealing cap (${fjCode}).`,
        brand: 'Jachris',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'JIC fittings',
      })
    );

    if (d !== '32') {
      const forCode = `CAP ${d}FOR`;
      const forHaz = findExactStockedHazmatCode([forCode], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: forHaz.jachrisCode || forCode,
          regularCode: forCode,
          category: 'ORFS',
          description: `Jachris Female ORFS Swivel Cap ${forCode} (${DASH_SIZE_LABEL[d]})`,
          size: fmtSize(d),
          angle: 'Straight',
          hoseType: '',
          gatesCode: '',
          supplierItemCode: forHaz.hazmatCode || forCode,
          threadType: 'ORFS',
          connectionType: 'Female ORFS Swivel Cap',
          technicalNotes: `Jachris ORFS female sealing cap (${forCode}).`,
          brand: 'Jachris',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'ORFS fittings',
        })
      );
    }
  }

  // Jachris JIC Swivel Tees (Run & Branch) & 90° Elbows across standard dash sizes
  for (const d of ['04', '06', '08', '10', '12', '16', '20', '24']) {
    const runTee = `TEE ${d}J${d}J${d}FJS`;
    const branchTee = `TEE ${d}J${d}FJS${d}J`;
    const elb90 = `ELB ${d}J${d}FJS90`;

    for (const [code, conn, desc] of [
      [
        runTee,
        'Male JIC × Male JIC × Female JIC Swivel Run Tee',
        `Jachris JIC 37° Swivel Run Tee ${runTee} (${DASH_SIZE_LABEL[d]})`,
      ],
      [
        branchTee,
        'Male JIC × Female JIC Swivel × Male JIC Branch Tee',
        `Jachris JIC 37° Swivel Branch Tee ${branchTee} (${DASH_SIZE_LABEL[d]})`,
      ],
      [
        elb90,
        'Male JIC 37° × Female JIC 37° Swivel 90° Elbow',
        `Jachris JIC 37° Male × Female Swivel 90° Elbow ${elb90} (${DASH_SIZE_LABEL[d]})`,
      ],
    ] as const) {
      const haz = findExactStockedHazmatCode([code], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode || code,
          regularCode: code,
          category: 'JIC',
          description: desc,
          size: fmtSize(d),
          angle: '90°',
          hoseType: '',
          gatesCode: '',
          supplierItemCode: haz.hazmatCode || code,
          threadType: 'JIC 37°',
          connectionType: conn,
          technicalNotes: `Jachris SAE J514 JIC 37° steel adapter (${code}).`,
          brand: 'Jachris',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'JIC fittings',
        })
      );
    }
  }

  return items;
}

export function buildGatesAndJachrisExpandedInputs(
  masterHazmatStock: HazmatStockInput[] = []
): FittingInput[] {
  const hazmatIndex =
    masterHazmatStock.length > 0 ? createHazmatIndex(masterHazmatStock) : undefined;

  const rawList: FittingInput[] = [
    ...buildGatesFerruleInputs(hazmatIndex),
    ...buildGatesHoseInputs(hazmatIndex),
    ...buildGatesCouplingInputs(hazmatIndex),
    ...buildJachrisAdapterInputs(hazmatIndex),
  ];

  const deduped: FittingInput[] = [];
  const seenPrimary = new Set<string>();
  for (const item of rawList) {
    const brandKey = normalizeBrandName(item.brand).toUpperCase();
    const cmpPrimary = compactCode(item.regularCode || item.gatesCode || item.supplierItemCode);
    const key = `${brandKey}|${cmpPrimary}`;
    if (!cmpPrimary || seenPrimary.has(key)) continue;
    seenPrimary.add(key);
    deduped.push(item);
  }
  return deduped;
}
