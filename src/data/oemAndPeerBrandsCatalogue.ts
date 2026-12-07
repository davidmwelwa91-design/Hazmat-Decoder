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

const DIN_TUBE_L: Record<string, { dash: string; thread: string }> = {
  '06': { dash: '04', thread: 'M12×1.5' },
  '08': { dash: '04', thread: 'M14×1.5' },
  '10': { dash: '06', thread: 'M16×1.5' },
  '12': { dash: '06', thread: 'M18×1.5' },
  '15': { dash: '08', thread: 'M22×1.5' },
  '18': { dash: '10', thread: 'M26×1.5' },
  '22': { dash: '12', thread: 'M30×2' },
  '28': { dash: '16', thread: 'M36×2' },
  '35': { dash: '20', thread: 'M45×2' },
  '42': { dash: '24', thread: 'M52×2' },
};

const DIN_TUBE_S: Record<string, { dash: string; thread: string }> = {
  '06': { dash: '04', thread: 'M14×1.5' },
  '08': { dash: '04', thread: 'M16×1.5' },
  '10': { dash: '06', thread: 'M18×1.5' },
  '12': { dash: '06', thread: 'M20×1.5' },
  '14': { dash: '08', thread: 'M22×1.5' },
  '16': { dash: '08', thread: 'M24×1.5' },
  '20': { dash: '12', thread: 'M30×2' },
  '25': { dash: '16', thread: 'M36×2' },
  '30': { dash: '20', thread: 'M42×2' },
  '38': { dash: '24', thread: 'M52×2' },
};

function fmtSize(a: string, b?: string): string {
  const aP = a.padStart(2, '0');
  const bP = b ? b.padStart(2, '0') : '';
  if (!bP || aP === bP) return DASH_SIZE_LABEL[aP] || `-${aP}`;
  return `-${aP} × -${bP} (${DASH_INCH[aP] || aP} × ${DASH_INCH[bP] || bP})`.slice(0, 60);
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
      code: [jachrisCode, regularCode, gatesCode, supplierItemCode]
        .filter(Boolean)
        .join(' '),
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
// 1. Fluiconnecto (Manuli Group) Catalogue Entries
// ---------------------------------------------------------------------------

function buildFluiconnectoInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];

  // 2TJ/* Steel JIC 37° Tee Adaptors (matches Mining Stock 102933 = 2TJ/16)
  for (const dash of ['04', '06', '08', '10', '12', '16', '20', '24', '32']) {
    const code = `2TJ/${dash}`;
    const haz = findStockedHazmatCode([`WTF5705X${dash}X${dash}`], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode,
        regularCode: code,
        category: 'Adapter / plug',
        description: `Fluiconnecto Steel JIC 37° Union Tee ${code} (${DASH_SIZE_LABEL[dash] || `-${dash}`})`,
        size: fmtSize(dash),
        angle: '90°',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: haz.hazmatCode || code,
        threadType: 'JIC 37°',
        connectionType: 'All-Male JIC 37° Union Tee',
        technicalNotes: `Fluiconnecto 2TJ Steel Tee series (${code}).${dash === '16' ? ' Mining stock item 102933.' : ''}${haz.hazmatCode ? ` Hazmat equiv: ${haz.hazmatCode}.` : ''}`,
        stockItemCode: dash === '16' ? '102933' : '',
        brand: 'Fluiconnecto',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'JIC fittings',
      })
    );
  }

  // 5TB/*-* Steel BSP Reducing Bushes / Jump-Size Adaptors (matches Mining Stock 102935 = 5TB/48-32)
  const bushPairs: Array<[string, string, string?]> = [
    ['04', '02'],
    ['06', '02'],
    ['06', '04'],
    ['08', '04'],
    ['08', '06'],
    ['10', '06'],
    ['10', '08'],
    ['12', '04'],
    ['12', '06'],
    ['12', '08'],
    ['12', '10'],
    ['16', '06'],
    ['16', '08'],
    ['16', '10'],
    ['16', '12'],
    ['20', '08'],
    ['20', '12'],
    ['20', '16'],
    ['24', '12'],
    ['24', '16'],
    ['24', '20'],
    ['32', '16'],
    ['32', '20'],
    ['32', '24'],
    ['40', '32'],
    ['48', '32', '102935'],
    ['48', '40'],
  ];
  for (const [a, b, stockCode] of bushPairs) {
    const code = `5TB/${a}-${b}`;
    items.push(
      buildEntry({
        jachrisCode: '',
        regularCode: code,
        category: 'Adapter / plug',
        description: `Fluiconnecto Steel BSP Reducing Bush ${code} (${DASH_INCH[a] || `-${a}`} Male × ${DASH_INCH[b] || `-${b}`} Female)`,
        size: fmtSize(a, b),
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: code,
        threadType: 'BSP / BSPT',
        connectionType: 'Male × Female Reducing Bush (Jump Size)',
        technicalNotes: `Fluiconnecto 5TB Steel BSP reducing bush (${code}, jump size -${a} × -${b}).${stockCode ? ` Mining stock item ${stockCode}.` : ''}`,
        stockItemCode: stockCode || '',
        brand: 'Fluiconnecto',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Jump-size / reducer adapters',
      })
    );
  }

  // A562409-* Steel Adaptors (matches Mining Stock 100426 = A562409-1616)
  const a562409Pairs: Array<[string, string, string?]> = [
    ['04', '04'],
    ['06', '06'],
    ['08', '06'],
    ['08', '08'],
    ['10', '10'],
    ['12', '08'],
    ['12', '10'],
    ['12', '12'],
    ['16', '12'],
    ['16', '16', '100426'],
    ['20', '16'],
    ['20', '20'],
    ['24', '24'],
    ['32', '32'],
  ];
  for (const [a, b, stockCode] of a562409Pairs) {
    const code = `A562409-${a}${b}`;
    const isJump = a !== b;
    items.push(
      buildEntry({
        jachrisCode: '',
        regularCode: code,
        category: 'Adapter / plug',
        description: `Fluiconnecto Steel Hydraulic Adaptor ${code} (${fmtSize(a, isJump ? b : undefined)})`,
        size: fmtSize(a, isJump ? b : undefined),
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: code,
        threadType: 'Hydraulic Adapter',
        connectionType: isJump ? 'Steel Hydraulic Adaptor (Jump Size)' : 'Steel Hydraulic Adaptor',
        technicalNotes: `Fluiconnecto A562409 Steel Adaptor series (${code}).${stockCode ? ` Mining stock item ${stockCode}.` : ''}`,
        stockItemCode: stockCode || '',
        brand: 'Fluiconnecto',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: isJump ? 'Jump-size / reducer adapters' : 'Straight adapters',
      })
    );
  }

  // CPXP* Steel 1-Piece Crimp Fittings (matches Mining Stock 102934 = CPXP2020FP90L180)
  const cpxpEntries: Array<{ code: string; dash: string; angle: string; subcat: string; desc: string; stockCode?: string }> = [];
  for (const d of ['04', '06', '08', '10', '12', '16', '20']) {
    cpxpEntries.push(
      {
        code: `CPXP${d}${d}FP`,
        dash: d,
        angle: 'Straight',
        subcat: 'BSP fittings',
        desc: `Fluiconnecto CPXP Steel One-Piece Crimp Fitting Straight (${DASH_SIZE_LABEL[d]})`,
      },
      {
        code: `CPXP${d}${d}FP45`,
        dash: d,
        angle: '45°',
        subcat: '45-degree fittings',
        desc: `Fluiconnecto CPXP Steel One-Piece Crimp Fitting 45° (${DASH_SIZE_LABEL[d]})`,
      },
      {
        code: `CPXP${d}${d}FP90L`,
        dash: d,
        angle: '90° (Long Drop)',
        subcat: '90-degree fittings',
        desc: `Fluiconnecto CPXP Steel Crimp Fitting 90° Long Drop (${DASH_SIZE_LABEL[d]})`,
      }
    );
  }
  cpxpEntries.push({
    code: 'CPXP2020FP90L180',
    dash: '20',
    angle: '90° (Long Drop)',
    subcat: '90-degree fittings',
    desc: 'Fluiconnecto CPXP Steel One-Piece Crimp Fitting 90° Long Drop (-20 / 1-1/4", 180mm)',
    stockCode: '102934',
  });
  for (const item of cpxpEntries) {
    items.push(
      buildEntry({
        jachrisCode: '',
        regularCode: item.code,
        category: 'BSP',
        description: item.desc,
        size: fmtSize(item.dash),
        angle: item.angle,
        hoseType: 'One-Piece Wire Braid / Interlock',
        gatesCode: '',
        supplierItemCode: item.code,
        threadType: 'BSPP / Female Swivel',
        connectionType: `One-Piece Crimp ${item.angle}`,
        technicalNotes: `Fluiconnecto CPXP one-piece steel crimp series.${item.stockCode ? ` Mining stock item ${item.stockCode}.` : ''}`,
        stockItemCode: item.stockCode || '',
        brand: 'Fluiconnecto',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: item.subcat,
      })
    );
  }

  return items;
}

// ---------------------------------------------------------------------------
// 2. Parker Hannifin Catalogue Entries (EO DIN, 43/77/79 Series, Hoses, Adapters)
// ---------------------------------------------------------------------------

function buildParkerInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];

  // Parker Ermeto EO DIN 24° Light Straight Unions (G06L..G42L; matches 61507 G10L, 61501 G22L, Hazmat G12L)
  for (const [mm, info] of Object.entries(DIN_TUBE_L)) {
    const code = `G${mm}L`;
    const stockCode = mm === '10' ? '61507' : mm === '22' ? '61501' : '';
    const haz = findStockedHazmatCode([code], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode,
        regularCode: code,
        category: 'DIN',
        description: `Parker Ermeto EO DIN 24° Light Straight Union ${code} (${Number(mm)}mm OD, ${info.thread})`,
        size: `${Number(mm)}mm (${info.thread})`,
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: haz.hazmatCode || code,
        threadType: 'DIN Light Series',
        connectionType: 'DIN 24° Bite-Type Tube Union (L)',
        technicalNotes: `Parker EO DIN 2353 Light Series union ${code} (${Number(mm)}mm tube OD).${stockCode ? ` Mining stock item ${stockCode}.` : ''}`,
        stockItemCode: stockCode,
        brand: 'Parker',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'DIN fittings',
      })
    );
  }

  // Parker Ermeto EO DIN 24° Heavy Straight Unions (G06S..G38S; matches Hazmat G14S)
  for (const [mm, info] of Object.entries(DIN_TUBE_S)) {
    const code = `G${mm}S`;
    const haz = findStockedHazmatCode([code], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode,
        regularCode: code,
        category: 'DIN',
        description: `Parker Ermeto EO DIN 24° Heavy Straight Union ${code} (${Number(mm)}mm OD, ${info.thread})`,
        size: `${Number(mm)}mm (${info.thread})`,
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: haz.hazmatCode || code,
        threadType: 'DIN Heavy Series',
        connectionType: 'DIN 24° Bite-Type Tube Union (S)',
        technicalNotes: `Parker EO DIN 2353 Heavy Series union ${code} (${Number(mm)}mm tube OD).`,
        brand: 'Parker',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'DIN fittings',
      })
    );
  }

  // Parker Triple-Thread Swivel Ref (Gates #562 FZX)
  items.push(
    buildEntry({
      jachrisCode: '',
      regularCode: 'FZX',
      category: 'Adapter / plug',
      description: 'Parker Triple Thread Female Swivel Reference (Gates FZX #562)',
      size: 'Multi-size',
      angle: 'Straight',
      hoseType: '',
      gatesCode: 'FZX',
      supplierItemCode: 'FZX',
      threadType: 'Parker Triple Thread',
      connectionType: 'Female Swivel',
      technicalNotes: 'Gates Ref #562 (FZX): Parker Triple Thread Female Swivel.',
      brand: 'Parker',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'Swivel fittings',
    })
  );

  // Parker 43 Series No-Skive Crimp Fittings (Full Catalog 4400 Standard & Jump Ranges)
  const p43Configs: Array<{
    prefix: string;
    category: string;
    subcategory: string;
    threadType: string;
    connectionType: string;
    angle: string;
    hazPrefix: string;
    gatesSuffix: string;
    pairs: Array<[string, string]>;
  }> = [
    {
      prefix: '10643',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: 'Straight',
      hazPrefix: 'JICF',
      gatesSuffix: 'FJX',
      pairs: [
        ['4', '4'], ['5', '5'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['14', '14'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['6', '4'], ['8', '6'], ['10', '8'], ['12', '10'], ['12', '16'],
        ['16', '12'], ['16', '20'], ['20', '16'], ['24', '20'],
      ],
    },
    {
      prefix: '13743',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '45°',
      hazPrefix: 'JICF45',
      gatesSuffix: 'FJX45',
      pairs: [
        ['4', '4'], ['5', '5'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'],
        ['6', '4'], ['8', '6'], ['12', '10'], ['16', '12'],
      ],
    },
    {
      prefix: '13943',
      category: 'JIC',
      subcategory: 'JIC fittings',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° Swivel',
      angle: '90°',
      hazPrefix: 'JICF90',
      gatesSuffix: 'FJX90',
      pairs: [
        ['4', '4'], ['5', '5'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['6', '4'], ['8', '6'], ['10', '8'], ['12', '10'], ['16', '12'], ['20', '16'],
      ],
    },
    {
      prefix: '10143',
      category: 'NPT',
      subcategory: 'NPT fittings',
      threadType: 'NPT',
      connectionType: 'Male NPTF Taper Pipe',
      angle: 'Straight',
      hazPrefix: 'NPTM',
      gatesSuffix: 'MP',
      pairs: [
        ['2', '4'], ['4', '4'], ['4', '6'], ['6', '4'], ['6', '6'],
        ['8', '6'], ['8', '8'], ['12', '8'], ['12', '12'], ['16', '12'],
        ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
      ],
    },
    {
      prefix: '19243',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone Swivel',
      angle: 'Straight',
      hazPrefix: 'BSPF',
      gatesSuffix: 'FBSPORX',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'], ['12', '12'],
        ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['6', '4'], ['8', '6'], ['12', '10'], ['16', '12'],
      ],
    },
    {
      prefix: '1B143',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone Swivel',
      angle: '45°',
      hazPrefix: 'BSPF45',
      gatesSuffix: 'FBSPORX45',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'],
      ],
    },
    {
      prefix: '1B243',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Female BSPP 60° Cone Swivel',
      angle: '90°',
      hazPrefix: 'BSPF90',
      gatesSuffix: 'FBSPORX90',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'],
      ],
    },
    {
      prefix: '1D943',
      category: 'BSP',
      subcategory: 'BSP fittings',
      threadType: 'BSPP',
      connectionType: 'Male BSPP Rigid',
      angle: 'Straight',
      hazPrefix: 'BSPM',
      gatesSuffix: 'MBSP',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'],
      ],
    },
    {
      prefix: '1JC43',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel (Seal-Lok)',
      angle: 'Straight',
      hazPrefix: 'ORFSF',
      gatesSuffix: 'FFORX',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'],
        ['6', '4'], ['8', '6'], ['10', '8'], ['12', '10'], ['16', '12'],
      ],
    },
    {
      prefix: '1J743',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel (Seal-Lok)',
      angle: '45°',
      hazPrefix: 'ORFSF45',
      gatesSuffix: 'FFORX45',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'],
      ],
    },
    {
      prefix: '1J943',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel (Seal-Lok)',
      angle: '90°',
      hazPrefix: 'ORFSF90',
      gatesSuffix: 'FFORX90',
      pairs: [
        ['4', '4'], ['6', '6'], ['8', '8'], ['10', '10'],
        ['12', '12'], ['16', '16'], ['20', '20'],
      ],
    },
    {
      prefix: '11543',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: 'Straight',
      hazPrefix: 'FL3',
      gatesSuffix: 'FL',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '12'], ['16', '20'], ['20', '16'], ['24', '20'],
      ],
    },
    {
      prefix: '11743',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '45°',
      hazPrefix: 'FL345',
      gatesSuffix: 'FL45',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '12'], ['20', '16'],
      ],
    },
    {
      prefix: '11943',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      threadType: 'SAE Code 61',
      connectionType: '4-Bolt Flange (3000 PSI)',
      angle: '90°',
      hazPrefix: 'FL390',
      gatesSuffix: 'FL90',
      pairs: [
        ['8', '8'], ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
        ['12', '16'], ['16', '12'], ['16', '20'], ['20', '16'], ['24', '20'],
      ],
    },
  ];

  for (const cfg of p43Configs) {
    for (const [endRaw, hoseRaw] of cfg.pairs) {
      const endP = endRaw.padStart(2, '0');
      const hoseP = hoseRaw.padStart(2, '0');
      const code = `${cfg.prefix}-${endRaw}-${hoseRaw}`;
      const hazCand = `${cfg.hazPrefix}${endP}${hoseP}`;
      const haz = findStockedHazmatCode([hazCand], hazmatIndex);
      const isJump = endP !== hoseP;
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: cfg.category,
          description: `Parker 43 Series No-Skive ${cfg.connectionType} ${cfg.angle !== 'Straight' ? `${cfg.angle} ` : ''}${code} (${fmtSize(hoseP, isJump ? endP : undefined)})`,
          size: fmtSize(hoseP, isJump ? endP : undefined),
          angle: cfg.angle,
          hoseType: 'Parker 43 Series (1-Piece No-Skive)',
          gatesCode: `${Number(hoseRaw)}G-${Number(endRaw)}${cfg.gatesSuffix}`,
          supplierItemCode: haz.hazmatCode || code,
          threadType: cfg.threadType,
          connectionType: isJump ? `${cfg.connectionType} (Jump Size)` : cfg.connectionType,
          technicalNotes: `Parker 43 Series 1-piece crimp fitting (${code}).${haz.hazmatCode ? ` Hazmat equiv: ${haz.hazmatCode}.` : ''}`,
          brand: 'Parker',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: isJump ? 'Jump-size / reducer adapters' : cfg.subcategory,
        })
      );
    }
  }

  // Parker 43 Series DIN 24° (DKOL 1CA43/1CE43/1CF43, DKOS 1C943/1C343/1C543)
  const p43DinPairsL: Array<[string, string]> = [
    ['06', '4'], ['08', '4'], ['10', '5'], ['10', '6'], ['12', '6'],
    ['15', '8'], ['18', '10'], ['22', '12'], ['28', '16'], ['35', '20'], ['42', '24'],
  ];
  const p43DinPairsS: Array<[string, string]> = [
    ['08', '4'], ['10', '4'], ['10', '6'], ['12', '6'], ['14', '8'],
    ['16', '8'], ['20', '10'], ['20', '12'], ['25', '16'], ['30', '20'], ['38', '24'],
  ];
  const p43Din: Array<{ prefix: string; mm: string; hose: string; angle: string; heavy: boolean }> = [];
  for (const [mm, hose] of p43DinPairsL) {
    p43Din.push(
      { prefix: '1CA43', mm, hose, angle: 'Straight', heavy: false },
      { prefix: '1CE43', mm, hose, angle: '45°', heavy: false },
      { prefix: '1CF43', mm, hose, angle: '90°', heavy: false }
    );
  }
  for (const [mm, hose] of p43DinPairsS) {
    p43Din.push(
      { prefix: '1C943', mm, hose, angle: 'Straight', heavy: true },
      { prefix: '1C343', mm, hose, angle: '45°', heavy: true },
      { prefix: '1C543', mm, hose, angle: '90°', heavy: true }
    );
  }
  for (const d of p43Din) {
    const code = `${d.prefix}-${d.mm}-${d.hose}`;
    const hPad = d.hose.padStart(2, '0');
    const angToken = d.angle === '90°' ? '90' : d.angle === '45°' ? '45' : '';
    const hazCand = `METF${angToken}${d.mm}${d.heavy ? 'S' : 'L'}${hPad}`;
    const haz = findStockedHazmatCode([hazCand], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode,
        regularCode: code,
        category: 'DIN',
        description: `Parker 43 Series ${d.heavy ? 'DIN Heavy (DKOS)' : 'DIN Light (DKOL)'} ${d.angle} Swivel ${code} (${d.mm}mm × -${hPad})`,
        size: `${d.mm}mm × -${hPad}`,
        angle: d.angle,
        hoseType: 'Parker 43 Series (1-Piece No-Skive)',
        gatesCode: `${d.hose}G-${Number(d.mm)}${d.heavy ? 'FDHORX' : 'FDLORX'}${angToken}`,
        supplierItemCode: haz.hazmatCode || code,
        threadType: d.heavy ? 'DIN Heavy Series' : 'DIN Light Series',
        connectionType: 'Female 24° Cone O-Ring',
        technicalNotes: `Parker 43 Series DIN 24° metric swivel (${code}).${haz.hazmatCode ? ` Hazmat equiv: ${haz.hazmatCode}.` : ''}`,
        brand: 'Parker',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'DIN fittings',
      })
    );
  }

  // Parker 77 & 79 Series Heavy Spiral Interlock Fittings (Full OEM dash specs across JIC, ORFS, Code 62 & CAT FLC)
  const p77SeriesSpecs: Array<{
    prefix: string;
    hose: string;
    dashes: string[];
    cat: string;
    sub: string;
    thread: string;
    conn: string;
    ang: string;
    hazPrefix: string;
    gatesSuffix: string;
  }> = [
    {
      prefix: '10677',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['8', '10', '12', '16', '20', '24', '32'],
      cat: 'JIC',
      sub: 'JIC fittings',
      thread: 'JIC 37°',
      conn: 'Female JIC 37° Swivel',
      ang: 'Straight',
      hazPrefix: 'JICF',
      gatesSuffix: 'FJX',
    },
    {
      prefix: '1JC77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['8', '10', '12', '16', '20', '24'],
      cat: 'ORFS',
      sub: 'ORFS fittings',
      thread: 'ORFS',
      conn: 'Female ORFS Swivel (Seal-Lok)',
      ang: 'Straight',
      hazPrefix: 'ORFSF',
      gatesSuffix: 'FFORX',
    },
    {
      prefix: '1J777',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['8', '10', '12', '16', '20', '24'],
      cat: 'ORFS',
      sub: 'ORFS fittings',
      thread: 'ORFS',
      conn: 'Female ORFS Swivel (Seal-Lok)',
      ang: '45°',
      hazPrefix: 'ORFSF45',
      gatesSuffix: 'FFORX45S',
    },
    {
      prefix: '1J977',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['8', '10', '12', '16', '20', '24'],
      cat: 'ORFS',
      sub: 'ORFS fittings',
      thread: 'ORFS',
      conn: 'Female ORFS Swivel (Seal-Lok)',
      ang: '90°',
      hazPrefix: 'ORFSF90',
      gatesSuffix: 'FFORX90S',
    },
    {
      prefix: '16A77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['8', '10', '12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62',
      conn: '4-Bolt Heavy Flange (6000 PSI)',
      ang: 'Straight',
      hazPrefix: 'FL6',
      gatesSuffix: 'FLH',
    },
    {
      prefix: '16F77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62',
      conn: '4-Bolt Heavy Flange (6000 PSI)',
      ang: '45°',
      hazPrefix: 'FL645',
      gatesSuffix: 'FLH45M',
    },
    {
      prefix: '16N77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['8', '10', '12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62',
      conn: '4-Bolt Heavy Flange (6000 PSI)',
      ang: '90°',
      hazPrefix: 'FL690',
      gatesSuffix: 'FLH90M',
    },
    {
      prefix: '1XA77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62 (CAT Heavy Lip)',
      conn: 'CAT-Style Heavy 4-Bolt Flange',
      ang: 'Straight',
      hazPrefix: 'FL9',
      gatesSuffix: 'FLC',
    },
    {
      prefix: '1XF77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62 (CAT Heavy Lip)',
      conn: 'CAT-Style Heavy 4-Bolt Flange',
      ang: '45°',
      hazPrefix: 'FL945',
      gatesSuffix: 'FLC45M',
    },
    {
      prefix: '1XN77',
      hose: 'Parker 77 Series Interlock (4-Spiral)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62 (CAT Heavy Lip)',
      conn: 'CAT-Style Heavy 4-Bolt Flange',
      ang: '90°',
      hazPrefix: 'FL990',
      gatesSuffix: 'FLC90M',
    },
    {
      prefix: '1JC79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24'],
      cat: 'ORFS',
      sub: 'ORFS fittings',
      thread: 'ORFS',
      conn: 'Female ORFS Swivel (Seal-Lok)',
      ang: 'Straight',
      hazPrefix: 'ORFSF',
      gatesSuffix: 'FFORX',
    },
    {
      prefix: '1J779',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24'],
      cat: 'ORFS',
      sub: 'ORFS fittings',
      thread: 'ORFS',
      conn: 'Female ORFS Swivel (Seal-Lok)',
      ang: '45°',
      hazPrefix: 'ORFSF45',
      gatesSuffix: 'FFORX45S',
    },
    {
      prefix: '1J979',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24'],
      cat: 'ORFS',
      sub: 'ORFS fittings',
      thread: 'ORFS',
      conn: 'Female ORFS Swivel (Seal-Lok)',
      ang: '90°',
      hazPrefix: 'ORFSF90',
      gatesSuffix: 'FFORX90S',
    },
    {
      prefix: '16A79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62',
      conn: '4-Bolt Heavy Flange (6000 PSI)',
      ang: 'Straight',
      hazPrefix: 'FL6',
      gatesSuffix: 'FLH',
    },
    {
      prefix: '16F79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62',
      conn: '4-Bolt Heavy Flange (6000 PSI)',
      ang: '45°',
      hazPrefix: 'FL645',
      gatesSuffix: 'FLH45M',
    },
    {
      prefix: '16N79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62',
      conn: '4-Bolt Heavy Flange (6000 PSI)',
      ang: '90°',
      hazPrefix: 'FL690',
      gatesSuffix: 'FLH90M',
    },
    {
      prefix: '1XA79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62 (CAT Heavy Lip)',
      conn: 'CAT-Style Heavy 4-Bolt Flange',
      ang: 'Straight',
      hazPrefix: 'FL9',
      gatesSuffix: 'FLC',
    },
    {
      prefix: '1XF79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62 (CAT Heavy Lip)',
      conn: 'CAT-Style Heavy 4-Bolt Flange',
      ang: '45°',
      hazPrefix: 'FL945',
      gatesSuffix: 'FLC45M',
    },
    {
      prefix: '1XN79',
      hose: 'Parker 79 Series (6-Spiral 6000 PSI)',
      dashes: ['12', '16', '20', '24', '32'],
      cat: 'SAE flange (C62)',
      sub: 'SAE flange fittings',
      thread: 'SAE Code 62 (CAT Heavy Lip)',
      conn: 'CAT-Style Heavy 4-Bolt Flange',
      ang: '90°',
      hazPrefix: 'FL990',
      gatesSuffix: 'FLC90M',
    },
  ];

  for (const s of p77SeriesSpecs) {
    for (const d of s.dashes) {
      const pad = d.padStart(2, '0');
      const code = `${s.prefix}-${d}-${d}`;
      const gsPrefix = d === '24' || d === '32' ? 'GSP' : 'GS';
      const gates = `${d}${gsPrefix}-${d}${s.gatesSuffix}`;
      const haz = findStockedHazmatCode([`${s.hazPrefix}${pad}${pad}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: s.cat,
          description: `Parker ${code} (${s.hose}) ${s.conn} ${s.ang} (${DASH_SIZE_LABEL[pad]})`,
          size: fmtSize(pad),
          angle: s.ang,
          hoseType: s.hose,
          gatesCode: gates,
          supplierItemCode: haz.hazmatCode || code,
          threadType: s.thread,
          connectionType: s.conn,
          technicalNotes: `Parker Spiral Interlock coupling (${code}). Cross-ref Gates ${gates}${haz.hazmatCode ? ` / Hazmat ${haz.hazmatCode}` : ''}.`,
          brand: 'Parker',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: s.sub,
        })
      );
    }
  }

  // Parker Hydraulic Hoses (421SN, 462, 471TC, 301SN, 721TC, 787TC, 797TC)
  const parkerHoses: Array<{
    series: string;
    name: string;
    spec: string;
    subcat: string;
    dashes: string[];
    hazPrefix: string;
    gatesPrefix: string;
  }> = [
    {
      series: '421SN',
      name: 'Parker No-Skive 421SN 1-Wire Braid Hose',
      spec: 'SAE 100R1AT / EN 853 1SN',
      subcat: '1-wire braid hoses',
      dashes: ['4', '5', '6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R1AT',
      gatesPrefix: 'G1',
    },
    {
      series: '462',
      name: 'Parker 462 Compact 2-Wire Braid Hose',
      spec: 'EN 857 2SC',
      subcat: '2-wire braid hoses',
      dashes: ['4', '5', '6', '8', '10', '12', '16', '20'],
      hazPrefix: 'R2AT',
      gatesPrefix: 'EX2SC',
    },
    {
      series: '471TC',
      name: 'Parker ToughCover 471TC Compact 2-Wire Hose',
      spec: 'SAE 100R16 / EN 857 2SC',
      subcat: '2-wire braid hoses',
      dashes: ['4', '5', '6', '8', '10', '12', '16', '20'],
      hazPrefix: 'R2AT',
      gatesPrefix: 'M2T',
    },
    {
      series: '301SN',
      name: 'Parker No-Skive 301SN 2-Wire Braid Hose',
      spec: 'SAE 100R2AT / EN 853 2SN',
      subcat: '2-wire braid hoses',
      dashes: ['4', '5', '6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R2AT',
      gatesPrefix: 'G2',
    },
    {
      series: '721TC',
      name: 'Parker 721TC 4000 PSI Spiral Hose',
      spec: 'SAE 100R12 / 4000 PSI',
      subcat: '4-wire spiral hoses',
      dashes: ['6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: '4SH',
      gatesPrefix: 'EFG4K',
    },
    {
      series: '787TC',
      name: 'Parker GlobalCore 787TC 5000 PSI Compact Spiral Hose',
      spec: 'SAE 100R13 / ISO 18752 DC (5000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['4', '6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R15',
      gatesPrefix: 'EFG5K',
    },
    {
      series: '797TC',
      name: 'Parker GlobalCore 797TC 6000 PSI Isobaric Spiral Hose',
      spec: 'SAE 100R15 / ISO 18752 DC (6000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['6', '8', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R15',
      gatesPrefix: 'EFG6K',
    },
  ];

  for (const h of parkerHoses) {
    for (const d of h.dashes) {
      const pad = d.padStart(2, '0');
      const code = `${h.series}-${d}`;
      const haz = findStockedHazmatCode([`${h.hazPrefix}${pad}`, `${h.hazPrefix}-${pad}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Hose',
          description: `${h.name} ${code} (${DASH_SIZE_LABEL[pad]} · ${h.spec})`,
          size: fmtSize(pad),
          angle: 'Not applicable',
          hoseType: h.spec,
          gatesCode: `${d}${h.gatesPrefix}`,
          supplierItemCode: haz.hazmatCode || code,
          threadType: '',
          connectionType: 'Hydraulic Hose',
          technicalNotes: `${h.name} (${h.spec}). Cross-ref Gates ${d}${h.gatesPrefix}${haz.hazmatCode ? ` / Hazmat ${haz.hazmatCode}` : ''}.`,
          brand: 'Parker',
          mainCategory: 'Hydraulic hoses',
          subcategory: h.subcat,
        })
      );
    }
  }

  // Parker Triple-Lok JIC 37° Adapters (CTX, F5OX, VTX, F6X across full standard + jump ranges)
  const tlPairs: Array<[string, string]> = [
    ['4', '4'], ['5', '5'], ['6', '6'], ['8', '8'], ['10', '10'],
    ['12', '12'], ['16', '16'], ['20', '20'], ['24', '24'], ['32', '32'],
    ['4', '2'], ['6', '4'], ['6', '8'], ['8', '4'], ['8', '6'],
    ['8', '10'], ['8', '12'], ['10', '8'], ['10', '12'], ['12', '8'],
    ['12', '10'], ['12', '16'], ['16', '12'], ['16', '20'], ['20', '16'],
  ];
  const tlFamilies = [
    {
      suffix: 'CTX',
      ang: '90°',
      thread: 'JIC 37° / NPT',
      conn: '90° Male JIC 37° × Male NPTF Elbow',
      hazPrefix: 'WTF5405X',
    },
    {
      suffix: 'F5OX',
      ang: 'Straight',
      thread: 'JIC 37° / SAE ORB',
      conn: 'Male JIC 37° × Male SAE O-Ring Boss',
      hazPrefix: 'WC5315X',
    },
    {
      suffix: 'VTX',
      ang: '45°',
      thread: 'JIC 37° / NPT',
      conn: '45° Male JIC 37° × Male NPTF Elbow',
      hazPrefix: 'WTF5355X',
    },
    {
      suffix: 'F6X',
      ang: 'Straight',
      thread: 'JIC 37° / NPT',
      conn: 'Female JIC 37° Swivel × Male NPTF Adaptor',
      hazPrefix: '',
    },
  ];
  for (const fam of tlFamilies) {
    for (const [aRaw, bRaw] of tlPairs) {
      if (fam.suffix !== 'F5OX' && bRaw === '2' && aRaw !== '4') continue;
      if (fam.suffix === 'F6X' && ['32'].includes(aRaw)) continue;
      const a = aRaw.padStart(2, '0');
      const b = bRaw.padStart(2, '0');
      const code = `${aRaw}-${bRaw} ${fam.suffix}`;
      const isJump = a !== b;
      const hazCand = fam.hazPrefix ? `${fam.hazPrefix}${a}X${b}` : '';
      const haz = findStockedHazmatCode(hazCand ? [hazCand] : [], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Adapter / plug',
          description: `Parker Triple-Lok ${code}${isJump ? ' Jump-Size' : ''} ${fam.conn} (-${a} × -${b})`,
          size: fmtSize(a, isJump ? b : undefined),
          angle: fam.ang,
          hoseType: '',
          gatesCode: '',
          supplierItemCode: haz.hazmatCode || code,
          threadType: fam.thread,
          connectionType: isJump ? `${fam.conn} (Jump Size)` : fam.conn,
          technicalNotes: `Parker Triple-Lok SAE J514 JIC 37° Steel Adaptor (${code}).${haz.hazmatCode ? ` Hazmat equiv: ${haz.hazmatCode}.` : ''}`,
          brand: 'Parker',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: isJump ? 'Jump-size / reducer adapters' : 'Straight adapters',
        })
      );
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// 3. Alfagomma Catalogue Entries (Hoses + Ferrules)
// ---------------------------------------------------------------------------

function buildAlfagommaInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];

  const alfaHoses: Array<{
    series: string;
    name: string;
    spec: string;
    subcat: string;
    dashes: string[];
    hazPrefix: string;
  }> = [
    {
      series: '857',
      name: 'Alfagomma 857 MSHA Flame-Resistant Mining Hose',
      spec: 'MSHA Flame Resistant (XC2)',
      subcat: 'Special application hoses',
      dashes: ['04', '06', '08', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'XC2-',
    },
    {
      series: 'T1AT',
      name: 'Alfagomma Flexopak / T1AT 1-Wire Braid Hose',
      spec: 'SAE 100R1AT / EN 853 1SN',
      subcat: '1-wire braid hoses',
      dashes: ['04', '05', '06', '08', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R1AT',
    },
    {
      series: 'T2SC',
      name: 'Alfagomma Flexopak 2SC Compact 2-Wire Hose',
      spec: 'EN 857 2SC',
      subcat: '2-wire braid hoses',
      dashes: ['04', '05', '06', '08', '10', '12', '16', '20'],
      hazPrefix: 'R2AT',
    },
    {
      series: 'T2SN',
      name: 'Alfagomma Alfatech 2SN 2-Wire Braid Hose',
      spec: 'SAE 100R2AT / EN 853 2SN',
      subcat: '2-wire braid hoses',
      dashes: ['04', '05', '06', '08', '10', '12', '16', '20', '24', '32'],
      hazPrefix: 'R2AT',
    },
    {
      series: 'T4SP',
      name: 'Alfagomma Alfatech 4SP 4-Wire Spiral Hose',
      spec: 'DIN EN 856 4SP',
      subcat: '4-wire spiral hoses',
      dashes: ['06', '08', '10', '12', '16', '20', '24', '32'],
      hazPrefix: '4SP',
    },
    {
      series: 'T4SH',
      name: 'Alfagomma 4SH Heavy 4-Wire Spiral Hose',
      spec: 'DIN EN 856 4SH',
      subcat: '4-wire spiral hoses',
      dashes: ['12', '16', '20', '24', '32'],
      hazPrefix: '4SH',
    },
    {
      series: 'T50',
      name: 'Alfagomma SAE 100R12 (T50) 4-Spiral Hose',
      spec: 'SAE 100R12',
      subcat: '4-wire spiral hoses',
      dashes: ['06', '08', '10', '12', '16', '20', '24', '32'],
      hazPrefix: '4SH',
    },
    {
      series: 'T60',
      name: 'Alfagomma SAE 100R13 (T60) 5000 PSI Spiral Hose',
      spec: 'SAE 100R13 (5000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['12', '16', '20', '24', '32'],
      hazPrefix: 'R15',
    },
    {
      series: 'T62',
      name: 'Alfagomma SAE 100R15 (T62) 6000 PSI Spiral Hose',
      spec: 'SAE 100R15 (6000 PSI)',
      subcat: '4-wire spiral hoses',
      dashes: ['12', '16', '20', '24', '32'],
      hazPrefix: 'R15',
    },
    {
      series: '505',
      name: 'Alfagomma 505 Suction & Return Hydraulic Hose',
      spec: 'SAE 100R4 Suction',
      subcat: 'Suction and return hoses',
      dashes: ['12', '16', '20', '24', '32', '40', '48'],
      hazPrefix: 'R4-',
    },
  ];

  for (const h of alfaHoses) {
    for (const d of h.dashes) {
      const code = `${h.series}-${d}`;
      const haz = findStockedHazmatCode([`${h.hazPrefix}${d}`, `${h.hazPrefix}-${d}`, `XC2 - ${d}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Hose',
          description: `${h.name} ${code} (${DASH_SIZE_LABEL[d]} · ${h.spec})`,
          size: fmtSize(d),
          angle: 'Not applicable',
          hoseType: h.spec,
          gatesCode: '',
          supplierItemCode: haz.hazmatCode || code,
          threadType: '',
          connectionType: 'Hydraulic Hose',
          technicalNotes: `${h.name} (${h.spec}).${haz.hazmatCode ? ` Hazmat equiv: ${haz.hazmatCode}.` : ''}`,
          brand: 'Alfagomma',
          mainCategory: 'Hydraulic hoses',
          subcategory: h.subcat,
        })
      );
    }
  }

  // Alfagomma Ferrules (F1A 03..32, F2A 04..32, F4S 06..32)
  const ferrules: Array<{ prefix: string; hoseSpec: string; hazPrefix: string; dashes: string[] }> = [
    { prefix: 'F1A', hoseSpec: '1-Wire Braid Ferrule (1SN/1SC)', hazPrefix: 'D1B', dashes: ['03', '04', '05', '06', '08', '10', '12', '16', '20', '24', '32'] },
    { prefix: 'F2A', hoseSpec: '2-Wire No-Skive Ferrule (2SN/2SC)', hazPrefix: 'D220000-', dashes: ['04', '05', '06', '08', '10', '12', '16', '20', '24', '32'] },
    { prefix: 'F4S', hoseSpec: '4-Spiral Interlock Ferrule (4SP/4SH)', hazPrefix: 'D560000-', dashes: ['06', '08', '10', '12', '16', '20', '24', '32'] },
  ];
  for (const f of ferrules) {
    for (const d of f.dashes) {
      const code = `${f.prefix}-${d}`;
      const haz = findStockedHazmatCode([`${f.hazPrefix}${d}NS`, `${f.hazPrefix}${d}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Hose ferrule',
          description: `Alfagomma AlfaCrimp ${f.hoseSpec} ${code} (${DASH_SIZE_LABEL[d]})`,
          size: fmtSize(d),
          angle: 'Not applicable',
          hoseType: f.hoseSpec,
          gatesCode: '',
          supplierItemCode: haz.hazmatCode || code,
          threadType: '',
          connectionType: 'Hose Ferrule / Interlock Collar',
          technicalNotes: `Alfagomma crimp ferrule (${code}).${haz.hazmatCode ? ` Hazmat collar equiv: ${haz.hazmatCode}.` : ''}`,
          brand: 'Alfagomma',
          mainCategory: 'Hydraulic accessories',
          subcategory: 'Hose connectors',
        })
      );
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// 4. Caterpillar (CAT) & Komatsu OEM Cross-Reference Catalogue Entries
// ---------------------------------------------------------------------------

function buildCatAndKomatsuInputs(hazmatIndex?: HazmatIndex): FittingInput[] {
  const items: FittingInput[] = [];

  // Caterpillar XT-3 ES, XT-5, XT-6 Hoses
  const catHoses: Array<{
    series: string;
    name: string;
    spec: string;
    dashes: string[];
    hazCands: (d: string) => string[];
    gatesPrefix: string;
  }> = [
    {
      series: 'XT3',
      name: 'Caterpillar XT-3 ES 4000 PSI 4-Spiral Hose',
      spec: 'CAT XT-3 ES (4-Spiral / R12 equiv)',
      dashes: ['06', '08', '10', '12', '16', '20', '24', '32'],
      hazCands: (d) => [`4ST${d}+`, `4SH${d}`],
      gatesPrefix: 'EFG4K',
    },
    {
      series: 'XT5',
      name: 'Caterpillar XT-5 5000 PSI Isobaric Spiral Hose',
      spec: 'CAT XT-5 (5000 PSI / R13 equiv)',
      dashes: ['12', '16', '20', '24', '32'],
      hazCands: (d) => [`R15${d}`],
      gatesPrefix: 'EFG5K',
    },
    {
      series: 'XT6',
      name: 'Caterpillar XT-6 6000 PSI Isobaric Spiral Hose',
      spec: 'CAT XT-6 (6000 PSI / R15 equiv)',
      dashes: ['12', '16', '20', '24', '32'],
      hazCands: (d) => [`R15${d}`],
      gatesPrefix: 'EFG6K',
    },
  ];
  for (const h of catHoses) {
    for (const d of h.dashes) {
      const code = `${h.series}-${d}`;
      const haz = findStockedHazmatCode(h.hazCands(d), hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: code,
          category: 'Hose',
          description: `${h.name} ${code} (${DASH_SIZE_LABEL[d]})`,
          size: fmtSize(d),
          angle: 'Not applicable',
          hoseType: h.spec,
          gatesCode: `${Number(d)}${h.gatesPrefix}`,
          supplierItemCode: haz.hazmatCode || code,
          threadType: '',
          connectionType: 'Hydraulic Hose',
          technicalNotes: `OEM Cross-Ref: ${h.name}. Gates ${Number(d)}${h.gatesPrefix}${haz.hazmatCode ? ` · Hazmat ${haz.hazmatCode}` : ''}.`,
          brand: 'Caterpillar (CAT)',
          mainCategory: 'Hydraulic hoses',
          subcategory: '4-wire spiral hoses',
        })
      );
    }
  }

  // CAT Code 62 Heavy Lip (14.2mm) Flange Couplings across all GS/GSP spiral sizes (12GS, 16GS, 20GS, 24GSP, 32GSP), Split Halves, D-Rings & ORFS Seals
  const catHardware: Array<{
    code: string;
    category: string;
    subcategory: string;
    mainCategory: FittingInput['mainCategory'];
    desc: string;
    size: string;
    angle: string;
    threadType: string;
    connectionType: string;
    gatesCode?: string;
    hazCand?: string;
    stockCode?: string;
    notes: string;
  }> = [];

  for (const d of ['12', '16', '20', '24', '32']) {
    const gsPrefix = d === '24' || d === '32' ? 'GSP' : 'GS';
    const parkerPrefix = d === '24' || d === '32' ? '79' : '77';
    catHardware.push(
      {
        code: `${d}${gsPrefix}-${d}FLC`,
        category: 'SAE flange (C62)',
        subcategory: 'SAE flange fittings',
        mainCategory: 'Hydraulic fittings and adapters',
        desc: `CAT Style Code 62 Heavy Flange Straight Coupling ${d}${gsPrefix}-${d}FLC (${DASH_SIZE_LABEL[d]} · 14.2mm Flange Head)`,
        size: fmtSize(d),
        angle: 'Straight',
        threadType: 'SAE Code 62 (CAT Heavy Lip)',
        connectionType: 'CAT-Style Heavy 4-Bolt Flange',
        gatesCode: `${d}${gsPrefix}-${d}FLC`,
        hazCand: `FL9${d}${d}`,
        notes: `Gates FLC Ref #400 (CAT 14.2mm flange head). Cross-ref Parker 1XA${parkerPrefix}-${d}-${d}.`,
      },
      {
        code: `${d}${gsPrefix}-${d}FLC45M`,
        category: 'SAE flange (C62)',
        subcategory: 'SAE flange fittings',
        mainCategory: 'Hydraulic fittings and adapters',
        desc: `CAT Style Code 62 Heavy Flange 45° Elbow ${d}${gsPrefix}-${d}FLC45M (${DASH_SIZE_LABEL[d]})`,
        size: fmtSize(d),
        angle: '45°',
        threadType: 'SAE Code 62 (CAT Heavy Lip)',
        connectionType: 'CAT-Style Heavy 4-Bolt Flange',
        gatesCode: `${d}${gsPrefix}-${d}FLC45M`,
        hazCand: `FL945${d}${d}`,
        notes: `Gates FLC45 Ref #407 (CAT 14.2mm flange head). Cross-ref Parker 1XF${parkerPrefix}-${d}-${d}.`,
      },
      {
        code: `${d}${gsPrefix}-${d}FLC90M`,
        category: 'SAE flange (C62)',
        subcategory: 'SAE flange fittings',
        mainCategory: 'Hydraulic fittings and adapters',
        desc: `CAT Style Code 62 Heavy Flange 90° Medium Drop ${d}${gsPrefix}-${d}FLC90M (${DASH_SIZE_LABEL[d]})`,
        size: fmtSize(d),
        angle: '90° (Medium Drop)',
        threadType: 'SAE Code 62 (CAT Heavy Lip)',
        connectionType: 'CAT-Style Heavy 4-Bolt Flange',
        gatesCode: `${d}${gsPrefix}-${d}FLC90M`,
        hazCand: `FL990${d}${d}`,
        notes: `Gates FLC90 Ref #415 (CAT 14.2mm flange head). Cross-ref Parker 1XN${parkerPrefix}-${d}-${d}.`,
      }
    );
  }
  catHardware.push(
    {
      code: '1P-3702',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 1P-3702 Rectangular Flange Seal / D-Ring (3/4" / -12, 25.4mm ID)',
      size: fmtSize('12'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62 (CAT)',
      connectionType: 'Rectangular Flange D-Ring Seal',
      notes: 'CAT OEM 1P-37xx rectangular-section polyurethane/NBR D-ring flange seal for -12 (3/4", 25.4mm ID) SAE 4-bolt flange.',
    },
    {
      code: '1P-3703',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 1P-3703 Rectangular Flange Seal / D-Ring (1" / -16, 31.9mm ID)',
      size: fmtSize('16'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62 (CAT)',
      connectionType: 'Rectangular Flange D-Ring Seal',
      notes: 'CAT OEM 1P-37xx rectangular-section D-ring flange seal for -16 (1", 31.9mm ID) SAE 4-bolt flange.',
    },
    {
      code: '1P-3704',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 1P-3704 Rectangular Flange Seal / D-Ring (1-1/4" / -20, 38.2mm ID)',
      size: fmtSize('20'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62 (CAT)',
      connectionType: 'Rectangular Flange D-Ring Seal',
      notes: 'CAT OEM 1P-37xx rectangular-section D-ring flange seal for -20 (1-1/4", 38.2mm ID) SAE 4-bolt flange.',
    },
    {
      code: '1P-3705',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 1P-3705 Rectangular Flange Seal / D-Ring (1-1/2" / -24, 44.7mm ID)',
      size: fmtSize('24'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62 (CAT)',
      connectionType: 'Rectangular Flange D-Ring Seal',
      notes: 'CAT OEM 1P-37xx rectangular-section D-ring flange seal for -24 (1-1/2", 44.7mm ID) SAE 4-bolt flange.',
    },
    {
      code: '1P-3709',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 1P-3709 Rectangular Flange Seal / D-Ring (2" / -32, 63.9mm ID)',
      size: fmtSize('32'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62 (CAT)',
      connectionType: 'Rectangular Flange D-Ring Seal',
      notes: 'CAT OEM 1P-37xx rectangular-section D-ring flange seal for -32 (2", 63.9mm ID) SAE 4-bolt flange.',
    },
    {
      code: '1P-4576',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 1P-4576 Split Flange Clamp Half (3/4" / -12, SAE Code 61)',
      size: fmtSize('12'),
      angle: 'Straight',
      threadType: 'SAE Code 61',
      connectionType: 'Split Flange Clamp Half',
      notes: 'CAT OEM SAE Code 61 split flange clamp half for -12 (3/4") flange head.',
    },
    {
      code: '1P-4577',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 1P-4577 Split Flange Clamp Half (1" / -16, SAE Code 61)',
      size: fmtSize('16'),
      angle: 'Straight',
      threadType: 'SAE Code 61',
      connectionType: 'Split Flange Clamp Half',
      notes: 'CAT OEM SAE Code 61 split flange clamp half for -16 (1") flange head.',
    },
    {
      code: '1P-4578',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 1P-4578 Split Flange Clamp Half (1-1/4" / -20, SAE Code 61)',
      size: fmtSize('20'),
      angle: 'Straight',
      threadType: 'SAE Code 61',
      connectionType: 'Split Flange Clamp Half',
      notes: 'CAT OEM SAE Code 61 split flange clamp half for -20 (1-1/4") flange head.',
    },
    {
      code: '1P-4579',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 1P-4579 Split Flange Clamp Half (1-1/2" / -24, SAE Code 61)',
      size: fmtSize('24'),
      angle: 'Straight',
      threadType: 'SAE Code 61',
      connectionType: 'Split Flange Clamp Half',
      notes: 'CAT OEM SAE Code 61 split flange clamp half for -24 (1-1/2") flange head.',
    },
    {
      code: '1P-4582',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 1P-4582 Split Flange Clamp Half (2" / -32, SAE Code 61)',
      size: fmtSize('32'),
      angle: 'Straight',
      threadType: 'SAE Code 61',
      connectionType: 'Split Flange Clamp Half',
      notes: 'CAT OEM SAE Code 61 split flange clamp half for -32 (2") flange head.',
    },
    {
      code: '4J-0520',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 4J-0520 Flange Round O-Ring Seal (-16 / 1", AS568-219)',
      size: fmtSize('16'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62',
      connectionType: 'Flange Seal O-Ring',
      notes: 'CAT OEM AS568-219 round NBR flange O-ring (32.92mm ID × 3.53mm CS) for -16 (1") 4-bolt flange.',
    },
    {
      code: '4J-0522',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 4J-0522 Flange Round O-Ring Seal (-20 / 1-1/4", AS568-222)',
      size: fmtSize('20'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62',
      connectionType: 'Flange Seal O-Ring',
      notes: 'CAT OEM AS568-222 round NBR flange O-ring (37.69mm ID × 3.53mm CS) for -20 (1-1/4") 4-bolt flange.',
    },
    {
      code: '4J-0524',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 4J-0524 Flange Round O-Ring Seal (-24 / 1-1/2", AS568-225)',
      size: fmtSize('24'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62',
      connectionType: 'Flange Seal O-Ring',
      notes: 'CAT OEM AS568-225 round NBR flange O-ring (47.22mm ID × 3.53mm CS) for -24 (1-1/2") 4-bolt flange.',
    },
    {
      code: '4J-0527',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 4J-0527 Flange Round O-Ring Seal (-32 / 2", AS568-228)',
      size: fmtSize('32'),
      angle: 'Not applicable',
      threadType: 'SAE Code 61 / Code 62',
      connectionType: 'Flange Seal O-Ring',
      notes: 'CAT OEM AS568-228 round NBR flange O-ring (56.74mm ID × 3.53mm CS) for -32 (2") 4-bolt flange.',
    },
    {
      code: '6V-8397',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 6V-8397 ORFS Face Seal O-Ring (-06 / 3/8", 11/16"-16 UN)',
      size: fmtSize('06'),
      angle: 'Not applicable',
      threadType: 'ORFS',
      connectionType: 'ORFS Face Seal O-Ring',
      notes: 'CAT OEM SAE J1453 ORFS face seal O-ring AS568-012 (9.27mm ID × 1.78mm CS) for -06 (11/16"-16 UN) ORFS.',
    },
    {
      code: '6V-8398',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 6V-8398 ORFS Face Seal O-Ring (-08 / 1/2", 13/16"-16 UN)',
      size: fmtSize('08'),
      angle: 'Not applicable',
      threadType: 'ORFS',
      connectionType: 'ORFS Face Seal O-Ring',
      notes: 'CAT OEM SAE J1453 ORFS face seal O-ring AS568-014 (12.47mm ID × 1.78mm CS) for -08 (13/16"-16 UN) ORFS.',
    },
    {
      code: '6V-9746',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 6V-9746 ORFS Face Seal O-Ring (-12 / 3/4", 1-3/16"-12 UN)',
      size: fmtSize('12'),
      angle: 'Not applicable',
      threadType: 'ORFS',
      connectionType: 'ORFS Face Seal O-Ring',
      notes: 'CAT OEM SAE J1453 ORFS face seal O-ring AS568-018 (18.94mm ID × 1.78mm CS) for -12 (1-3/16"-12 UN) ORFS.',
    },
    {
      code: '6V-8400',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 6V-8400 ORFS Face Seal O-Ring (-20 / 1-1/4", 1-11/16"-12 UN)',
      size: fmtSize('20'),
      angle: 'Not applicable',
      threadType: 'ORFS',
      connectionType: 'ORFS Face Seal O-Ring',
      notes: 'CAT OEM SAE J1453 ORFS face seal O-ring AS568-025 (30.01mm ID × 1.78mm CS) for -20 (1-11/16"-12 UN) ORFS.',
    },
    {
      code: '6V-8724',
      category: 'Adapter / plug',
      subcategory: 'ORFS fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 6V-8724 90° Elbow ORFS × SAE ORB Adaptor (-06 / 3/8")',
      size: fmtSize('06'),
      angle: '90°',
      threadType: 'ORFS / SAE ORB',
      connectionType: 'Male ORFS × Male SAE O-Ring Boss 90° Elbow',
      notes: 'CAT OEM 90° elbow adapter: Male ORFS -06 (11/16"-16 UN) × Male SAE ORB / STOR -06 (9/16"-18 UNF).',
    },
    {
      code: '6V-9830',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 6V-9830 ORFS Female Swivel Cap Assembly (-08 / 1/2")',
      size: fmtSize('08'),
      angle: 'Straight',
      threadType: 'ORFS',
      connectionType: 'Female ORFS Swivel Cap',
      notes: 'CAT OEM ORFS female swivel sealing cap (-08 / 13/16"-16 UN).',
    },
    {
      code: '6V-9850',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 6V-9850 90° ORFS Swivel Elbow (-06 / 11/16"-16)',
      size: fmtSize('06'),
      angle: '90°',
      threadType: 'ORFS',
      connectionType: 'Male ORFS × Female ORFS Swivel 90° Elbow',
      notes: 'CAT OEM 90° ORFS Male × Female Swivel elbow (-06 / 11/16"-16 UN).',
    },
    {
      code: '6V-9852',
      category: 'ORFS',
      subcategory: 'ORFS fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 6V-9852 90° ORFS Swivel Elbow (-10 / 1"-14)',
      size: fmtSize('10'),
      angle: '90°',
      threadType: 'ORFS',
      connectionType: 'Male ORFS × Female ORFS Swivel 90° Elbow',
      notes: 'CAT OEM 90° ORFS Male × Female Swivel elbow (-10 / 1"-14 UNS).',
    },
    {
      code: '8T-0076',
      category: 'Adapter / plug',
      subcategory: 'Jump-size / reducer adapters',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Caterpillar 8T-0076 ORFS × SAE ORB Jump-Size Straight Adapter (-06 ORFS × -08 STOR)',
      size: fmtSize('06', '08'),
      angle: 'Straight',
      threadType: 'ORFS / SAE ORB',
      connectionType: 'Male ORFS (-06) × Male SAE O-Ring Boss (-08) (Jump Size)',
      notes: 'CAT OEM straight jump-size hex adapter: Male ORFS -06 (11/16"-16 UN) × Male STOR/ORB -08 (3/4"-16 UNF).',
    },
    {
      code: '8T-4983',
      category: 'Other',
      subcategory: 'Hose clamps',
      mainCategory: 'Hydraulic accessories',
      desc: 'Caterpillar 8T-4983 Heavy-Duty Hose Clamp',
      size: 'Standard',
      angle: 'Not applicable',
      threadType: '',
      connectionType: 'Hose Mounting Clamp',
      stockCode: 'F7194',
      notes: 'CAT OEM hydraulic hose clamp. Mining stock item F7194.',
    }
  );

  for (const ch of catHardware) {
    const haz = findStockedHazmatCode(ch.hazCand ? [ch.hazCand] : [], hazmatIndex);
    items.push(
      buildEntry({
        jachrisCode: haz.jachrisCode,
        regularCode: ch.code,
        category: ch.category,
        description: ch.desc,
        size: ch.size,
        angle: ch.angle,
        hoseType: '',
        gatesCode: ch.gatesCode || '',
        supplierItemCode: haz.hazmatCode || ch.code,
        threadType: ch.threadType,
        connectionType: ch.connectionType,
        technicalNotes: ch.notes,
        stockItemCode: ch.stockCode || '',
        brand: 'Caterpillar (CAT)',
        mainCategory: ch.mainCategory,
        subcategory: ch.subcategory,
      })
    );
  }

  // Komatsu 30° Metric Flare Swivels (MegaCrimp G Straight/45°/90° + GlobalSpiral GS/GSP Straight/45°/90°)
  for (const dash of ['04', '06', '08', '10', '12', '16', '20', '24']) {
    for (const [angSuffix, angLabel, hazAng] of [
      ['', 'Straight', ''],
      ['45', '45°', '45'],
      ['90', '90°', '90'],
    ] as const) {
      const gatesFk = `${Number(dash)}G-${Number(dash)}FKX${angSuffix}`;
      const komfCode = `KOMF${hazAng}${dash}${dash}`;
      const haz = findStockedHazmatCode([gatesFk, `${Number(dash)}G${Number(dash)}FKX${angSuffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: gatesFk,
          category: 'Komatsu / Japanese cone',
          description: `Komatsu 30° Metric Flare Female Swivel ${angLabel} ${gatesFk} (${DASH_SIZE_LABEL[dash]})`,
          size: fmtSize(dash),
          angle: angLabel,
          hoseType: 'MegaCrimp Wire Braid / Spiral',
          gatesCode: gatesFk,
          supplierItemCode: haz.hazmatCode || gatesFk,
          threadType: 'Komatsu metric 30°',
          connectionType: 'Female Komatsu 30° Metric Swivel',
          technicalNotes: `Komatsu 30° flare (JIS B 8363 Metric). Gates FKX${angSuffix} (#910) ${gatesFk} · Cross-ref ${komfCode}${haz.hazmatCode && haz.hazmatCode !== gatesFk ? ` · Hazmat ${haz.hazmatCode}` : ''}.`,
          brand: 'Komatsu',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'Metric fittings',
        })
      );
    }
  }

  // Komatsu 30° GlobalSpiral Heavy Spiral Couplings (6GS..20GS-FKX & 24GSP-24FKX across Straight/45°/90°)
  for (const dash of ['06', '08', '10', '12', '16', '20', '24']) {
    const gsSeries = dash === '24' ? 'GSP' : 'GS';
    for (const [angSuffix, angLabel, hazAng] of [
      ['', 'Straight', ''],
      ['45', '45°', '45'],
      ['90', '90°', '90'],
    ] as const) {
      const gsCode = `${Number(dash)}${gsSeries}-${Number(dash)}FKX${angSuffix}`;
      const komfCode = `KOMF${hazAng}${dash}${dash}`;
      const haz = findStockedHazmatCode([gsCode, `${Number(dash)}${gsSeries}${Number(dash)}FKX${angSuffix}`], hazmatIndex);
      items.push(
        buildEntry({
          jachrisCode: haz.jachrisCode,
          regularCode: gsCode,
          category: 'Komatsu / Japanese cone',
          description: `Komatsu 30° GlobalSpiral Female Swivel ${angLabel} ${gsCode} (${DASH_SIZE_LABEL[dash]})`,
          size: fmtSize(dash),
          angle: angLabel,
          hoseType: 'GlobalSpiral 4/6-Spiral Interlock',
          gatesCode: gsCode,
          supplierItemCode: haz.hazmatCode || gsCode,
          threadType: 'Komatsu metric 30°',
          connectionType: 'Female Komatsu 30° Metric Swivel (Spiral)',
          technicalNotes: `Gates GlobalSpiral Komatsu 30° flare (${gsCode}) · Cross-ref ${komfCode}${haz.hazmatCode && haz.hazmatCode !== gsCode ? ` · Hazmat ${haz.hazmatCode}` : ''}.`,
          brand: 'Komatsu',
          mainCategory: 'Hydraulic fittings and adapters',
          subcategory: 'Metric fittings',
        })
      );
    }
  }

  // Komatsu Caps, Plugs & Steel Adapters (complete full Gates G65597..G65950 size range including -04..-20)
  for (const dash of ['04', '06', '08', '10', '12', '16', '20']) {
    const capCode = `${Number(dash)}FK-CAP`;
    const plugCode = `${Number(dash)}MK-PLUG`;
    const gatesCapCode = `G65597-00${dash}`;
    const gatesPlugCode = `G65599-00${dash}`;
    items.push(
      buildEntry({
        jachrisCode: '',
        regularCode: capCode,
        category: 'Adapter / plug',
        description: `Komatsu 30° Metric Female Cap ${capCode} (${DASH_SIZE_LABEL[dash]})`,
        size: fmtSize(dash),
        angle: 'Straight',
        hoseType: '',
        gatesCode: capCode,
        supplierItemCode: gatesCapCode,
        threadType: 'Komatsu metric 30°',
        connectionType: 'Female Komatsu 30° Metric Cap',
        technicalNotes: `Komatsu 30° female flare cap (${capCode}). Gates/OEM ref ${gatesCapCode}.`,
        brand: 'Komatsu',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Metric fittings',
      }),
      buildEntry({
        jachrisCode: '',
        regularCode: plugCode,
        category: 'Adapter / plug',
        description: `Komatsu 30° Metric Male Plug ${plugCode} (${DASH_SIZE_LABEL[dash]})`,
        size: fmtSize(dash),
        angle: 'Straight',
        hoseType: '',
        gatesCode: plugCode,
        supplierItemCode: gatesPlugCode,
        threadType: 'Komatsu metric 30°',
        connectionType: 'Male Komatsu 30° Metric Plug',
        technicalNotes: `Komatsu 30° male flare plug (${plugCode}). Gates/OEM ref ${gatesPlugCode}.`,
        brand: 'Komatsu',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Metric fittings',
      })
    );
  }

  const komatsuAdapters: Array<{
    code: string;
    gatesCode: string;
    dash: string;
    desc: string;
    conn: string;
    ang: string;
  }> = [
    {
      code: '20FK-20MJ',
      gatesCode: 'G65600-2020',
      dash: '20',
      desc: 'Female Komatsu 30° Metric to Male JIC 37° Flare -20 x -20',
      conn: 'Female Komatsu 30° × Male JIC 37°',
      ang: 'Straight',
    },
    ...['04', '06', '12', '16'].map((d) => ({
      code: `${Number(d)}MK-${Number(d)}MK`,
      gatesCode: `G65700-${d}${d}`,
      dash: d,
      desc: `Male Komatsu 30° Metric Union -${Number(d)} x -${Number(d)}`,
      conn: 'Male Komatsu 30° × Male Komatsu 30°',
      ang: 'Straight',
    })),
    {
      code: '20MK-20MJ',
      gatesCode: 'G65750-2020',
      dash: '20',
      desc: 'Male Komatsu 30° Metric to Male JIC 37° Flare -20 x -20',
      conn: 'Male Komatsu 30° × Male JIC 37°',
      ang: 'Straight',
    },
    ...['10', '16'].map((d) => ({
      code: `${Number(d)}MK-${Number(d)}FK-${Number(d)}MK`,
      gatesCode: `G65950-${d}${d}`,
      dash: d,
      desc: `Male Komatsu to Female Komatsu Swivel Run Tee -${Number(d)}`,
      conn: 'Male Komatsu × Female Komatsu Swivel Branch Tee',
      ang: '90°',
    })),
  ];
  for (const ka of komatsuAdapters) {
    items.push(
      buildEntry({
        jachrisCode: '',
        regularCode: ka.code,
        category: 'Adapter / plug',
        description: ka.desc,
        size: fmtSize(ka.dash),
        angle: ka.ang,
        hoseType: '',
        gatesCode: ka.code,
        supplierItemCode: ka.gatesCode,
        threadType: 'Komatsu metric 30°',
        connectionType: ka.conn,
        technicalNotes: `Komatsu 30° metric flare adapter (${ka.code}). Gates ref ${ka.gatesCode}.`,
        brand: 'Komatsu',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'Metric fittings',
      })
    );
  }

  // Komatsu OEM Hydraulic Hose & Seal Prefixes (07000-* O-rings, 07102-* / 07114-* Hose Assy Series, 07371-* Flanges, 07372-* Flange Bolts)
  const komatsuOem: Array<{
    code: string;
    category: string;
    subcategory: string;
    mainCategory: FittingInput['mainCategory'];
    desc: string;
    size: string;
    angle: string;
    hoseType: string;
    threadType: string;
    connectionType: string;
    notes: string;
  }> = [
    {
      code: '07000-12016',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Komatsu 07000-12016 Hydraulic Seal O-Ring (16mm ID)',
      size: '16mm',
      angle: 'Not applicable',
      hoseType: '',
      threadType: 'Komatsu metric',
      connectionType: 'Hydraulic Seal O-Ring',
      notes: 'Komatsu OEM 07000-series hydraulic seal O-ring (12016).',
    },
    {
      code: '07000-13025',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Komatsu 07000-13025 Hydraulic Flange / Port O-Ring (25mm ID)',
      size: '25mm',
      angle: 'Not applicable',
      hoseType: '',
      threadType: 'Komatsu metric / Flange',
      connectionType: 'Hydraulic Seal O-Ring',
      notes: 'Komatsu OEM 07000-series hydraulic flange O-ring (13025).',
    },
    {
      code: '07000-13032',
      category: 'Other',
      subcategory: 'O-rings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Komatsu 07000-13032 Hydraulic Flange / Port O-Ring (32mm ID)',
      size: '32mm',
      angle: 'Not applicable',
      hoseType: '',
      threadType: 'Komatsu metric / Flange',
      connectionType: 'Hydraulic Seal O-Ring',
      notes: 'Komatsu OEM 07000-series hydraulic flange O-ring (13032).',
    },
    {
      code: '07102-20605',
      category: 'Hose',
      subcategory: '2-wire braid hoses',
      mainCategory: 'Hydraulic hoses',
      desc: 'Komatsu 07102-20605 High-Pressure 30° Metric Hydraulic Hose Assembly (-06 / 3/8" · 500mm)',
      size: fmtSize('06'),
      angle: 'Straight',
      hoseType: '2-Wire High Pressure (Komatsu 07102)',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Komatsu 30° Metric Hose Assembly',
      notes: 'Komatsu 07102 OEM hose code convention: 07102-2[dash=06][length=05 = 500mm]. Pair with 6G-6FKX / KOMF0606.',
    },
    {
      code: '07102-20805',
      category: 'Hose',
      subcategory: '2-wire braid hoses',
      mainCategory: 'Hydraulic hoses',
      desc: 'Komatsu 07102-20805 High-Pressure 30° Metric Hydraulic Hose Assembly (-08 / 1/2" · 500mm)',
      size: fmtSize('08'),
      angle: 'Straight',
      hoseType: '2-Wire High Pressure (Komatsu 07102)',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Komatsu 30° Metric Hose Assembly',
      notes: 'Komatsu 07102 OEM hose code convention: 07102-2[dash=08][length=05 = 500mm]. Pair with 8G-8FKX / KOMF0808.',
    },
    {
      code: '07102-21205',
      category: 'Hose',
      subcategory: '2-wire braid hoses',
      mainCategory: 'Hydraulic hoses',
      desc: 'Komatsu 07102-21205 High-Pressure 30° Metric Hydraulic Hose Assembly (-12 / 3/4" · 500mm)',
      size: fmtSize('12'),
      angle: 'Straight',
      hoseType: '2-Wire High Pressure (Komatsu 07102)',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Komatsu 30° Metric Hose Assembly',
      notes: 'Komatsu 07102 OEM hose code convention: 07102-2[dash=12][length=05 = 500mm]. Pair with 12G-12FKX / KOMF1212.',
    },
    {
      code: '07102-21605',
      category: 'Hose',
      subcategory: '2-wire braid hoses',
      mainCategory: 'Hydraulic hoses',
      desc: 'Komatsu 07102-21605 High-Pressure 30° Metric Hydraulic Hose Assembly (-16 / 1" · 500mm)',
      size: fmtSize('16'),
      angle: 'Straight',
      hoseType: '2-Wire High Pressure (Komatsu 07102)',
      threadType: 'Komatsu metric 30°',
      connectionType: 'Komatsu 30° Metric Hose Assembly',
      notes: 'Komatsu 07102 OEM hose code convention: 07102-2[dash=16][length=05 = 500mm]. Pair with 16G-16FKX / KOMF1616.',
    },
    {
      code: '07114-01205',
      category: 'Hose',
      subcategory: '4-wire spiral hoses',
      mainCategory: 'Hydraulic hoses',
      desc: 'Komatsu 07114-01205 Heavy 4-Spiral Flange/Metric Hydraulic Hose Series (-12 / 3/4")',
      size: fmtSize('12'),
      angle: 'Straight',
      hoseType: '4-Spiral Heavy Pressure (Komatsu 07114)',
      threadType: 'SAE Code 62 / Komatsu',
      connectionType: 'Komatsu 4-Spiral Hydraulic Hose Assembly',
      notes: 'Komatsu 07114 OEM heavy 4-spiral high-pressure hose assembly series (-12).',
    },
    {
      code: '07114-01605',
      category: 'Hose',
      subcategory: '4-wire spiral hoses',
      mainCategory: 'Hydraulic hoses',
      desc: 'Komatsu 07114-01605 Heavy 4-Spiral Flange/Metric Hydraulic Hose Series (-16 / 1")',
      size: fmtSize('16'),
      angle: 'Straight',
      hoseType: '4-Spiral Heavy Pressure (Komatsu 07114)',
      threadType: 'SAE Code 62 / Komatsu',
      connectionType: 'Komatsu 4-Spiral Hydraulic Hose Assembly',
      notes: 'Komatsu 07114 OEM heavy 4-spiral high-pressure hose assembly series (-16).',
    },
    {
      code: '07371-31049',
      category: 'SAE flange (C61)',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic fittings and adapters',
      desc: 'Komatsu 07371-31049 Split Flange Clamp (-16 / 1")',
      size: fmtSize('16'),
      angle: 'Straight',
      hoseType: '',
      threadType: 'SAE Code 61 / Komatsu',
      connectionType: 'Split Flange Clamp',
      notes: 'Komatsu 07371 OEM hydraulic split flange clamp.',
    },
    {
      code: '07372-21240',
      category: 'Other',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Komatsu 07372-21240 Split Flange Bolt (M12 × 40mm)',
      size: 'M12 × 40mm',
      angle: 'Not applicable',
      hoseType: '',
      threadType: 'Metric M12',
      connectionType: 'Split Flange Clamp Bolt',
      notes: 'Komatsu 07372 OEM metric flange bolt (M12 × 40mm) for hydraulic split flange assemblies.',
    },
    {
      code: '07372-21655',
      category: 'Other',
      subcategory: 'SAE flange fittings',
      mainCategory: 'Hydraulic accessories',
      desc: 'Komatsu 07372-21655 High-Pressure Split Flange Bolt (M16 × 55mm, Code 62)',
      size: 'M16 × 55mm',
      angle: 'Not applicable',
      hoseType: '',
      threadType: 'Metric M16',
      connectionType: 'Heavy Split Flange Clamp Bolt (Code 62)',
      notes: 'Komatsu 07372 OEM heavy-pressure SAE Code 62 flange mounting bolt (M16 × 55mm).',
    },
  ];

  for (const ko of komatsuOem) {
    items.push(
      buildEntry({
        jachrisCode: '',
        regularCode: ko.code,
        category: ko.category,
        description: ko.desc,
        size: ko.size,
        angle: ko.angle,
        hoseType: ko.hoseType,
        gatesCode: '',
        supplierItemCode: ko.code,
        threadType: ko.threadType,
        connectionType: ko.connectionType,
        technicalNotes: ko.notes,
        brand: 'Komatsu',
        mainCategory: ko.mainCategory,
        subcategory: ko.subcategory,
      })
    );
  }

  return items;
}

// ---------------------------------------------------------------------------
// Public Builders & Hazmat Cross-Reference Enrichments
// ---------------------------------------------------------------------------

export function buildOemAndPeerBrandsCatalogueInputs(
  masterHazmatStock: HazmatStockInput[] = []
): FittingInput[] {
  const hazmatIndex =
    masterHazmatStock.length > 0 ? createHazmatIndex(masterHazmatStock) : undefined;

  const rawList: FittingInput[] = [
    ...buildFluiconnectoInputs(hazmatIndex),
    ...buildParkerInputs(hazmatIndex),
    ...buildAlfagommaInputs(hazmatIndex),
    ...buildCatAndKomatsuInputs(hazmatIndex),
  ];

  const deduped: FittingInput[] = [];
  const seenPrimary = new Set<string>();
  const seenStock = new Set<string>();
  for (const item of rawList) {
    const brandKey = normalizeBrandName(item.brand).toUpperCase();
    const cmpPrimary = compactCode(item.regularCode || item.supplierItemCode || item.gatesCode);
    const key = `${brandKey}|${cmpPrimary}`;
    const stUp = (item.stockItemCode || '').trim().toUpperCase();
    if (!cmpPrimary || seenPrimary.has(key)) continue;
    if (stUp && seenStock.has(stUp)) continue;
    seenPrimary.add(key);
    if (stUp) seenStock.add(stUp);
    deduped.push(item);
  }
  return deduped;
}

export interface PeerOemHazmatEnrichment {
  crossRefNote: string;
  preferredBrand?: string;
}

/**
 * Generates verified cross-reference enrichment notes for existing Hazmat / Stock
 * catalogue records across Parker, Alfagomma, Fluiconnecto, CAT, and Komatsu
 * WITHOUT changing existing `supplierItemCode` values.
 */
export function buildPeerOemHazmatCrossRefEnrichment(
  primaryCode: string,
  stockItemCode = ''
): PeerOemHazmatEnrichment | null {
  const c = compactCode(primaryCode);
  const st = stockItemCode.trim().toUpperCase();
  if (!c && !st) return null;

  // Mining stock Fluiconnecto, Parker & CAT exact items
  if (c === '2TJ16' || st === '102933') {
    return {
      preferredBrand: 'Fluiconnecto',
      crossRefNote: 'Fluiconnecto 2TJ/16 Steel JIC 37° Union Tee (-16)',
    };
  }
  if (c === '5TB4832' || st === '102935') {
    return {
      preferredBrand: 'Fluiconnecto',
      crossRefNote: 'Fluiconnecto 5TB/48-32 Steel BSP Reducing Bush (Jump Size -48 × -32)',
    };
  }
  if (c === 'A5624091616' || st === '100426') {
    return {
      preferredBrand: 'Fluiconnecto',
      crossRefNote: 'Fluiconnecto A562409-1616 Steel Hydraulic Adaptor (-16)',
    };
  }
  if (c === 'CPXP2020FP90L180' || st === '102934') {
    return {
      preferredBrand: 'Fluiconnecto',
      crossRefNote: 'Fluiconnecto CPXP2020FP90L180 90° Long-Drop One-Piece Crimp Fitting (-20)',
    };
  }
  if (c === 'G10L' || st === '61507') {
    return {
      preferredBrand: 'Parker',
      crossRefNote: 'Parker Ermeto EO G10L DIN 24° Light Straight Union (10mm / M16×1.5)',
    };
  }
  if (c === 'G22L' || st === '61501') {
    return {
      preferredBrand: 'Parker',
      crossRefNote: 'Parker Ermeto EO G22L DIN 24° Light Straight Union (22mm / M30×2)',
    };
  }
  if (c === '8T4983' || st === 'F7194') {
    return {
      preferredBrand: 'Caterpillar (CAT)',
      crossRefNote: 'Caterpillar 8T-4983 Heavy-Duty Hose Clamp (Mining stock F7194)',
    };
  }

  // Hazmat G12L / G14S Parker EO equivalents
  if (c === 'G12L' || c === 'G1210L') {
    return { crossRefNote: 'Parker Ermeto EO G12L DIN 24° Light Straight Union (12mm)' };
  }
  if (c === 'G14S') {
    return { crossRefNote: 'Parker Ermeto EO G14S DIN 24° Heavy Straight Union (14mm)' };
  }

  // Alfagomma 857 <-> Hazmat XC2 Flame Resistant
  const xc2 = c.match(/^XC2(\d{2})$/);
  if (xc2) {
    return {
      crossRefNote: `Alfagomma 857-${xc2[1]} MSHA Flame-Resistant Mining Hose`,
    };
  }

  // CAT XT-3 / XT-5 / XT-6 <-> Hazmat 4ST+ / 4SH / R15
  const catXt3 = c.match(/^(?:4ST|4SH)(\d{2})\+?$/);
  if (catXt3) {
    return {
      crossRefNote: `CAT XT3-${catXt3[1]} (XT-3 ES 4000 PSI) · Parker 721TC-${Number(catXt3[1])} · Alfagomma T4SH-${catXt3[1]}`,
    };
  }
  const catR15 = c.match(/^R15(\d{2})$/);
  if (catR15) {
    return {
      crossRefNote: `CAT XT5-${catR15[1]} / XT6-${catR15[1]} · Parker 787TC/797TC-${Number(catR15[1])} · Alfagomma T60/T62-${catR15[1]}`,
    };
  }

  // CAT heavy-lip GlobalSpiral FLC flanges (CSV 12GS-12FLC, 16GS-16FLC90M, etc.)
  const gsFlc = c.match(/^(\d{1,2})GS\d{1,2}(FLC(?:45M|90M)?)$/);
  if (gsFlc) {
    return {
      preferredBrand: 'Caterpillar (CAT)',
      crossRefNote: `CAT Heavy-Lip Code 62 ${gsFlc[1]}GS-${gsFlc[1]}${gsFlc[2]} · Parker FLC equivalent`,
    };
  }

  // Komatsu KOMF* & Gates FKX / FK-CAP / MK-PLUG
  const komf = c.match(/^KOMF(90|45)?(\d{2})(\d{2})$/);
  if (komf) {
    const d = Number(komf[2]);
    return {
      crossRefNote: `Gates ${d}G-${d}FKX${komf[1] || ''} Komatsu 30° Metric Swivel`,
    };
  }
  const fkx = c.match(/^(\d{1,2})G(SP|S)?\d{1,2}FKX(90|45)?$/);
  if (fkx) {
    const dPad = fkx[1].padStart(2, '0');
    return {
      preferredBrand: 'Komatsu',
      crossRefNote: `Komatsu 30° Metric Flare (JIS B 8363) · Cross-ref KOMF${fkx[3] || ''}${dPad}${dPad}`,
    };
  }
  const fkCap = c.match(/^(\d{1,2})FKCAP$/);
  if (fkCap) {
    const dPad = fkCap[1].padStart(2, '0');
    return {
      preferredBrand: 'Komatsu',
      crossRefNote: `Komatsu 30° Female Flare Cap · Gates ref G65597-00${dPad}`,
    };
  }
  const mkPlug = c.match(/^(\d{1,2})MKPLUG$/);
  if (mkPlug) {
    const dPad = mkPlug[1].padStart(2, '0');
    return {
      preferredBrand: 'Komatsu',
      crossRefNote: `Komatsu 30° Male Flare Plug · Gates ref G65599-00${dPad}`,
    };
  }

  // Standard 1SN / 2SN / 4SP Hazmat hoses
  const r1 = c.match(/^R1AT(\d{2})$/);
  if (r1) {
    return {
      crossRefNote: `Parker 421SN-${Number(r1[1])} · Alfagomma T1AT-${r1[1]}`,
    };
  }
  const r2 = c.match(/^R2AT(\d{2})(HT)?$/);
  if (r2) {
    return {
      crossRefNote: `Parker 301SN-${Number(r2[1])} / 471TC-${Number(r2[1])} · Alfagomma T2SN-${r2[1]}`,
    };
  }
  const sp4 = c.match(/^4SP(\d{2})$/);
  if (sp4) {
    return {
      crossRefNote: `Alfagomma T4SP-${sp4[1]} (EN 856 4SP)`,
    };
  }

  // Standard Hazmat FL6* / FL9* Code 62 flanges -> Parker 77 & CAT FLC
  const fl6 = c.match(/^FL6(45|90)?(\d{2})(\d{2})$/);
  if (fl6) {
    const [, ang, e, h] = fl6;
    const pfx = ang === '45' ? '16F77' : ang === '90' ? '16N77' : '16A77';
    return {
      crossRefNote: `Parker ${pfx}-${Number(e)}-${Number(h)} (Code 62)`,
    };
  }
  const fl9 = c.match(/^FL9(45|90)?(\d{2})(\d{2})$/);
  if (fl9) {
    const [, ang, e, h] = fl9;
    const pfx = ang === '45' ? '1XF77' : ang === '90' ? '1XN77' : '1XA77';
    return {
      crossRefNote: `CAT FLC${ang || ''} Flange · Parker ${pfx}-${Number(e)}-${Number(h)}`,
    };
  }

  return null;
}
