import { describe, expect, it } from 'vitest';
import {
  createCatalogueDecoderIndex,
  decodeSingleCodeFast,
  expandCodeAliases,
  interpretFittingPattern,
  parseClientQuantityFromLine,
  resolveOrderLineFast,
  selectTopReferencesForAi,
} from '../lib/decodingEngine';
import type { FittingRecord, HazmatStockRecord } from '../types/fitting';

function makeFitting(overrides: Partial<FittingRecord> & { id: string }): FittingRecord {
  return {
    jachrisCode: '',
    regularCode: '',
    category: 'Adapter / plug',
    description: '',
    size: '-08 (1/2")',
    angle: 'Straight',
    hoseType: '',
    gatesCode: '',
    supplierItemCode: '',
    threadType: 'JIC 37°',
    connectionType: '',
    technicalNotes: '',
    isSample: false,
    createdBy: 'test',
    ...overrides,
  };
}

describe('expandCodeAliases (cross-brand code normalization)', () => {
  it('bridges Weatherhead / Eaton and Hazmat / HAW adaptor codes', () => {
    const aliases = expandCodeAliases('C5205X4X2');
    expect(aliases).toContain('WC5205X04X02');
    expect(aliases).toContain('WC52050402');

    const reverse = expandCodeAliases('WC5205X04X02');
    expect(reverse).toContain('C5205X04X02');
    expect(reverse).toContain('C52050402');
  });

  it('bridges Intertraco ferrules to Hazmat / HAW collar codes', () => {
    const snAliases = expandCodeAliases('SN03T-08');
    expect(snAliases).toContain('D220000-08NS');
    expect(snAliases).toContain('D200000-08NS');

    const collarAliases = expandCodeAliases('D560000-12NS');
    expect(collarAliases).toContain('S0420-12');
  });

  it('bridges Intertraco B-series inserts and D1B/DIB OCR variants', () => {
    const interB = expandCodeAliases('FB13B-08-06');
    expect(interB).toContain('BSPF0608');

    const ocrFix = expandCodeAliases('DIBJ1208');
    expect(ocrFix).toContain('D1BJ1208');
  });
});

describe('parseClientQuantityFromLine', () => {
  it('extracts explicit order quantities across common notations', () => {
    expect(parseClientQuantityFromLine('2x JICF0808')).toBe(2);
    expect(parseClientQuantityFromLine('R2AT16 QTY: 12')).toBe(12);
    expect(parseClientQuantityFromLine('10 pcs D220000-08NS')).toBe(10);
    expect(parseClientQuantityFromLine('WC5205X04X02 x 4')).toBe(4);
  });

  it('does not confuse dash sizes, elbow drops, or roll lengths with quantities', () => {
    expect(parseClientQuantityFromLine('R2AT-24-24 Hydraulic Hose')).toBe(1);
    expect(parseClientQuantityFromLine('12GS12FLH90M')).toBe(1);
    expect(parseClientQuantityFromLine('25mm NB X 90M COMPRESSED AIR HOSE')).toBe(1);
  });
});

describe('interpretFittingPattern', () => {
  it('identifies Gates, Manuli, Aeroquip, Weatherhead, HAW, and Hazmat patterns accurately', () => {
    const gates = interpretFittingPattern('12GS12FLH90M');
    expect(gates?.detectedBrand).toBe('Gates');
    expect(gates?.detectedStandard).toBe('SAE Code 62');
    expect(gates?.detectedAngle).toContain('90°');

    const manuliHose = interpretFittingPattern('H01007006');
    expect(manuliHose?.detectedBrand).toBe('Manuli');
    expect(manuliHose?.detectedStandard).toBe('Hydraulic hose');

    const aeroquip = interpretFittingPattern('FCM4432');
    expect(aeroquip?.detectedBrand).toBe('Aeroquip / Danfoss');

    const weatherhead = interpretFittingPattern('C5205X4X2');
    expect(weatherhead?.detectedStandard).toContain('JIC 37°');
    expect(weatherhead?.detectedStandard).toContain('NPT');

    const haw = interpretFittingPattern('D1BJ1208');
    expect(haw?.detectedBrand).toContain('HAW');
    expect(haw?.detectedStandard).toBe('JIC 37° / BSP');
  });
});

describe('Catalogue lookup & strict thread non-substitution invariants', () => {
  const catalogue: FittingRecord[] = [
    makeFitting({
      id: 'jic-08',
      jachrisCode: 'JICF0808',
      supplierItemCode: 'JICF0808',
      regularCode: 'FJX-08-08',
      category: 'JIC',
      description: '1/2" Female JIC 37° Swivel',
      size: '-08 (1/2")',
      threadType: 'JIC 37°',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'jic-08-gates',
      gatesCode: '8GS-8FJX',
      category: 'JIC',
      description: '1/2" Gates Female JIC 37° Swivel',
      size: '-08 (1/2")',
      threadType: 'JIC 37°',
      brand: 'Gates',
    }),
    makeFitting({
      id: 'sae45-08',
      supplierItemCode: 'SAE45-0808',
      category: 'Adapter / plug',
      description: '1/2" SAE 45° Flare Swivel',
      size: '-08 (1/2")',
      threadType: 'SAE 45° Flare',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'bsp-08',
      supplierItemCode: 'BSPF0808',
      category: 'BSP',
      description: '1/2" Female BSPP 60° Cone',
      size: '-08 (1/2")',
      threadType: 'BSPP',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'npt-08',
      supplierItemCode: 'NPTM0808',
      category: 'NPT',
      description: '1/2" Male NPT Taper Pipe',
      size: '-08 (1/2")',
      threadType: 'NPT',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'din-l-08',
      supplierItemCode: 'METF15L08',
      category: 'DIN',
      description: 'M22x1.5 DIN Light 24° Cone -08',
      size: '-08 (1/2")',
      threadType: 'DIN Light Series',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'din-s-08',
      supplierItemCode: 'METF16S08',
      category: 'DIN',
      description: 'M24x1.5 DIN Heavy 24° Cone -08',
      size: '-08 (1/2")',
      threadType: 'DIN Heavy Series',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'c61-16',
      supplierItemCode: 'FL31616',
      category: 'SAE flange (C61)',
      description: '1" SAE Code 61 Flange Head (3000 PSI)',
      size: '-16 (1")',
      threadType: 'SAE Code 61',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'c62-16',
      supplierItemCode: 'FL61616',
      category: 'SAE flange (C62)',
      description: '1" SAE Code 62 Heavy Flange Head (6000 PSI)',
      size: '-16 (1")',
      threadType: 'SAE Code 62',
      brand: 'Hazmat',
    }),
    makeFitting({
      id: 'wh-adapter',
      supplierItemCode: 'WC5205X04X02',
      category: 'Adapter / plug',
      description: 'Male JIC 37° × Male NPT Adaptor',
      size: '-04 × -02',
      threadType: 'JIC 37°',
      brand: 'Hazmat',
    }),
  ];

  const hazmatStock: HazmatStockRecord[] = [
    {
      id: 'hz-1',
      stockCode: 'SN03T-08',
      customerStockCode: 'C5205X4X2',
      hazmatCode: 'D220000-08NS',
      itemDescription: '1/2" Two Wire Non-Skive Collar',
      section: '2 WIRE COLLARS',
      createdBy: 'seed',
    },
  ];

  const index = createCatalogueDecoderIndex(catalogue, hazmatStock, []);

  it('matches Weatherhead C5205X4X2 directly to Hazmat WC5205X04X02', () => {
    const res = decodeSingleCodeFast('C5205X4X2', index);
    expect(res.exactMatch?.id).toBe('wh-adapter');
    expect(res.confidence).toBe('CONFIRMED');
  });

  it('resolves order line quantities & Intertraco collar aliases cleanly', () => {
    const resolved = resolveOrderLineFast('4x SN03T-08 ferrule', index);
    expect(resolved.hazmatMatch?.hazmatCode).toBe('D220000-08NS');
  });

  it('never cross-matches JIC 37° with SAE 45°, NPT with BSP, DIN L with DIN S, or Code 61 with Code 62', () => {
    const jicRes = decodeSingleCodeFast('JICF0808', index);
    expect(jicRes.crossBrandMatches?.some((m) => m.id === 'jic-08-gates')).toBe(true);
    expect(jicRes.crossBrandMatches?.some((m) => m.id === 'sae45-08')).toBe(false);

    const nptRes = decodeSingleCodeFast('NPTM0808', index);
    expect(nptRes.crossBrandMatches?.some((m) => m.id === 'bsp-08')).toBe(false);

    const dinLRes = decodeSingleCodeFast('METF15L08', index);
    expect(dinLRes.crossBrandMatches?.some((m) => m.id === 'din-s-08')).toBe(false);

    const c61Res = decodeSingleCodeFast('FL31616', index);
    expect(c61Res.crossBrandMatches?.some((m) => m.id === 'c62-16')).toBe(false);
  });
});

describe('Fast local resolution, inverted-index description match & compact AI references', () => {
  const airHose = makeFitting({
    id: 'air-hose-25',
    jachrisCode: 'AH25-90',
    supplierItemCode: 'AIRHOSE-25-90M',
    category: 'Hose',
    description: '25mm NB X 90M BLACK COMPRESSED AIR HEAVY DUTY HOSE',
    size: '-16 (1")',
    hoseType: 'Compressed Air',
    threadType: '',
    brand: 'Hazmat',
  });

  const fillerItems: FittingRecord[] = Array.from({ length: 80 }, (_, idx) =>
    makeFitting({
      id: `filler-${idx}`,
      supplierItemCode: `JICF-${100 + idx}`,
      category: 'JIC',
      description: `Hydraulic JIC Swivel Fitting Variant #${idx} ${'X'.repeat(160)}`,
      size: '-08 (1/2")',
      threadType: 'JIC 37°',
      brand: 'Hazmat',
    })
  );

  const hazmatItems: HazmatStockRecord[] = Array.from({ length: 45 }, (_, idx) => ({
    id: `hz-${idx}`,
    stockCode: `ST-${idx}`,
    customerStockCode: `CS-${idx}`,
    hazmatCode: `D220000-${idx}`,
    itemDescription: `JIC Swivel Fitting Stock Reference #${idx} ${'Y'.repeat(150)}`,
    section: 'ADAPTORS',
    createdBy: 'test',
  }));

  const gatesRefs = Array.from({ length: 50 }, (_, idx) => ({
    id: `g-${idx}`,
    abbreviation: idx < 45 ? 'JIC' : `UNRELATED${idx}`,
    number: String(idx),
    description: `Gates Ref ${idx} ${'Z'.repeat(130)}`,
    updatedBy: 'test',
  }));

  const index = createCatalogueDecoderIndex([airHose, ...fillerItems], hazmatItems, gatesRefs);

  it('flags deterministic pattern lines as canResolveLocally with matchedPatternToken and leaves ambiguous lines for AI', () => {
    const gatesLine = resolveOrderLineFast('2x Please supply 12GS12FLH90M', index);
    expect(gatesLine.canResolveLocally).toBe(true);
    expect(gatesLine.matchedPatternToken).toBe('12GS12FLH90M');
    expect(gatesLine.pattern?.detectedBrand).toBe('Gates');

    const jumpCodeLine = resolveOrderLineFast('Supply C5205X12X10 jump adapter', index);
    expect(jumpCodeLine.canResolveLocally).toBe(true);
    expect(jumpCodeLine.matchedPatternToken).toBe('C5205X12X10');
    expect(jumpCodeLine.pattern?.isJumpSize).toBe(true);
    expect(jumpCodeLine.pattern?.detectedSize).toContain('-12 × -10');

    const unbrandedJumpText = resolveOrderLineFast('Adapter having -12 on one side to -10 on the other', index);
    expect(unbrandedJumpText.pattern?.isJumpSize).toBe(true);
    expect(unbrandedJumpText.pattern?.detectedSize).toContain('-12 × -10');
    expect(unbrandedJumpText.canResolveLocally).toBe(false);

    const ambiguousLine = resolveOrderLineFast('hydraulic connector piece', index);
    expect(ambiguousLine.exact).toBeUndefined();
    expect(ambiguousLine.hazmatMatch).toBeUndefined();
    expect(ambiguousLine.canResolveLocally).toBe(false);
  });

  it('matches normalized multi-word descriptions via inverted token index without exact code', () => {
    const resolved = resolveOrderLineFast(
      'Supply 25 mm NB 90m black compressed air heavy duty hose',
      index
    );
    expect(resolved.exact?.id).toBe('air-hose-25');
  });

  it('selects relevant candidates via inverted index and bounds AI prompt payload sizes', () => {
    const refs = selectTopReferencesForAi(['JIC Swivel hydraulic connector', 'JIC fitting'], index);
    expect(refs.catalogueReferences.length).toBeGreaterThan(0);
    expect(refs.catalogueReferences.length).toBeLessThanOrEqual(50);
    expect(refs.hazmatStockReferences.length).toBeLessThanOrEqual(30);
    expect(refs.gatesReferences.length).toBeLessThanOrEqual(40);
    expect(refs.catalogueReferences[0].description.length).toBeLessThanOrEqual(140);
    expect(refs.hazmatStockReferences[0].itemDescription.length).toBeLessThanOrEqual(120);
    expect(refs.gatesReferences[0].description.length).toBeLessThanOrEqual(100);
  });

  it('decodes Gates 24G1 / HHWC0038 / F68694 and OCR variants F6894 / HHW00038 cleanly', () => {
    const g1Pat = interpretFittingPattern('24G1');
    expect(g1Pat?.detectedBrand).toBe('Gates');
    expect(g1Pat?.detectedStandard).toBe('SAE 100R1AT / EN 853 1SN');
    expect(g1Pat?.detectedSize).toBe('-24 (1-1/2")');

    const hoseRecord = makeFitting({
      id: 'gates-24g1',
      jachrisCode: 'HHWC0038',
      gatesCode: '24G1',
      supplierItemCode: 'R1AT-24',
      stockItemCode: 'F68694',
      category: 'Hose',
      description:
        'Gates Global G1 1-1/2" (-24) 1-Wire Braid Hydraulic Hose (SAE 100R1AT / EN 853 1SN; 50 bar / 725 PSI WP; 38.1mm ID)',
      size: '-24 (1-1/2")',
      angle: 'Not applicable',
      hoseType: 'Wire braid (1SN / SAE 100R1AT)',
      threadType: '',
      brand: 'Gates',
    });

    const g1Index = createCatalogueDecoderIndex([hoseRecord], [], []);
    const orderResolved = resolveOrderLineFast(
      'F6894 HHW00038 WIRE: BRAID HOSE 1 1/2IN 1-EN853, 1SN; 24G1; JACHRIS; HHW00038',
      g1Index
    );
    expect(orderResolved.exact?.id).toBe('gates-24g1');
    expect(decodeSingleCodeFast('F6894', g1Index).exactMatch?.id).toBe('gates-24g1');
    expect(decodeSingleCodeFast('HHW00038', g1Index).exactMatch?.id).toBe('gates-24g1');
  });

  it('distinguishes METM (Male DIN 24° Cone) from METF (Female DIN 24° Swivel) with exact tube OD threads', () => {
    const metm = interpretFittingPattern('METM16S08');
    expect(metm?.detectedStandard).toBe('DIN Heavy Series');
    expect(metm?.detectedConnectionType).toContain('Male Metric DIN 24° Cone');
    expect(metm?.detectedSize).toBe('-08 (1/2")');
    expect(metm?.tokenBreakdown.some((t) => t.token === '16S' && t.meaning.includes('M24×1.5'))).toBe(true);

    const metf = interpretFittingPattern('METF15L08');
    expect(metf?.detectedStandard).toBe('DIN Light Series');
    expect(metf?.detectedConnectionType).toContain('Female DIN 24° Swivel');
    expect(metf?.tokenBreakdown.some((t) => t.token === '15L' && t.meaning.includes('M22×1.5'))).toBe(true);
  });

  it('resolves Gates 32GS1F-2 ferrule and Jachris 10F-JS06J reducer strings to verified Hazmat codes', () => {
    const ferruleRec = makeFitting({
      id: 'ferrule-32',
      jachrisCode: 'CDGMM000000050',
      gatesCode: '32GSP1F-2',
      supplierItemCode: 'D220000-32NS',
      stockItemCode: 'F70579',
      category: 'Hose ferrule',
      description: '2" (-32) 2-Wire No-Skive Crimp Ferrule / Collar (Gates 32GSP1F-2)',
      size: '-32 (2")',
      threadType: '',
      connectionType: 'Crimp Ferrule',
      brand: 'Gates',
    });

    const reducerRec = makeFitting({
      id: 'red-10-06',
      jachrisCode: 'CJXMAHJJS1006',
      regularCode: 'RED 10FJS06J',
      supplierItemCode: 'WC5015X10X06',
      stockItemCode: 'F69208',
      category: 'JIC',
      description: '7/8"-14 JIC Female × 9/16"-18 JIC Male Tube Reducer (-10 × -06)',
      size: '-10 × -06 (5/8" × 3/8")',
      threadType: 'JIC 37°',
      connectionType: 'Female JIC 37° × Male JIC 37° Reducer',
      brand: 'Hazmat',
    });

    const hzItems: HazmatStockRecord[] = [
      {
        id: 'hz-collar-32',
        stockCode: 'D220000-32NS',
        customerStockCode: 'CDGMM000000050',
        hazmatCode: 'D220000-32NS',
        itemDescription: '2 WIRE COLLARS',
        section: '2 WIRE COLLARS',
        createdBy: 'test',
      },
      {
        id: 'hz-red-1006',
        stockCode: 'WC5015X10X06',
        customerStockCode: 'CJXMAHJJS1006',
        hazmatCode: 'WC5015X10X06',
        itemDescription: 'WC5015X10X06',
        section: 'ADAPTORS',
        createdBy: 'test',
      },
    ];

    const idx = createCatalogueDecoderIndex([ferruleRec, reducerRec], hzItems, []);

    // 1. Gates ferrule variant 32GS1F-2 (and full pasted string)
    const fAliases = expandCodeAliases('32GS1F-2');
    expect(fAliases).toContain('32GSP1F-2');
    expect(fAliases).toContain('D220000-32NS');

    const fPattern = interpretFittingPattern('32GS1F-2');
    expect(fPattern?.recommendedCategory).toBe('Hose ferrule');
    expect(fPattern?.detectedSize).toBe('-32 (2")');

    const fDecoded = decodeSingleCodeFast(
      '32GS1F-2 FERRULE: NO-SKIVE: 32GS1F-2-32MM-32: 32GS1F-2',
      idx
    );
    expect(fDecoded.exactMatch?.supplierItemCode).toBe('D220000-32NS');
    expect(fDecoded.confidence).toBe('CONFIRMED');
    expect(fDecoded.hazmatStockMatches?.some((h) => h.hazmatCode === 'D220000-32NS')).toBe(true);

    // 2. Jachris reducer 10F-JS06J (and full pasted string)
    const rAliases = expandCodeAliases('10F-JS06J');
    expect(rAliases).toContain('WC5015X10X06');
    expect(rAliases).toContain('RED 10FJS06J');

    const rPattern = interpretFittingPattern('10F-JS06J');
    expect(rPattern?.recommendedCategory).toBe('JIC');
    expect(rPattern?.isJumpSize).toBe(true);
    expect(rPattern?.detectedSize).toContain('-10 × -06');

    const rDecoded = decodeSingleCodeFast(
      '10F-JS06J 7/8IN JIC FEMALE X 9/16IN JIC MALE REDUCER: JACHRIS: RED 10F-JS06J',
      idx
    );
    expect(rDecoded.exactMatch?.supplierItemCode).toBe('WC5015X10X06');
    expect(rDecoded.confidence).toBe('CONFIRMED');
    expect(rDecoded.hazmatStockMatches?.some((h) => h.hazmatCode === 'WC5015X10X06')).toBe(true);
  });
});



