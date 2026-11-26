import { describe, expect, it } from 'vitest';
import {
  createCatalogueDecoderIndex,
  decodeSingleCodeFast,
  expandCodeAliases,
  interpretFittingPattern,
  parseClientQuantityFromLine,
  resolveOrderLineFast,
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
