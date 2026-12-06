import { describe, expect, it } from 'vitest';
import {
  analyzeJumpSize,
  extractSizeBucketKeys,
  formatJumpSizeDisplay,
} from '../lib/jumpSize';
import { inferFittingCategory } from '../lib/fittingClassifier';
import { classifyStockItem } from '../lib/stockClassifier';
import { extractHazmatAttributes } from '../lib/hazmatMatcher';
import {
  createCatalogueDecoderIndex,
  decodeSingleCodeFast,
  interpretFittingPattern,
} from '../lib/decodingEngine';
import type { FittingRecord } from '../types/fitting';

function makeFitting(overrides: Partial<FittingRecord> & { id: string }): FittingRecord {
  return {
    jachrisCode: '',
    regularCode: '',
    category: 'Adapter / plug',
    description: '',
    size: '-12 (3/4")',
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

describe('analyzeJumpSize', () => {
  it('identifies jump-size adapters and hose fittings across major hydraulic brands', () => {
    const weatherhead = analyzeJumpSize({ code: 'C5205X12X10' });
    expect(weatherhead.isJumpSize).toBe(true);
    expect(weatherhead.sideADash).toBe('12');
    expect(weatherhead.sideBDash).toBe('10');
    expect(weatherhead.isAdapterLike).toBe(true);

    const wcPrefixed = analyzeJumpSize({ code: 'WC5205X12X10' });
    expect(wcPrefixed.isJumpSize).toBe(true);
    expect(wcPrefixed.compactPairKey).toBe('12x10');

    const hazmatBsp = analyzeJumpSize({ code: 'BSPF1210' });
    expect(hazmatBsp.isJumpSize).toBe(true);
    expect(hazmatBsp.sideADash).toBe('12');
    expect(hazmatBsp.sideBDash).toBe('10');
    expect(hazmatBsp.isHoseFittingLike).toBe(true);

    const jic90 = analyzeJumpSize({ code: 'JICF90-12-10' });
    expect(jic90.isJumpSize).toBe(true);
    expect(jic90.sideADash).toBe('12');
    expect(jic90.sideBDash).toBe('10');

    const metricHaw = analyzeJumpSize({ code: 'METF18L12' });
    expect(metricHaw.isJumpSize).toBe(true);
    expect(metricHaw.formattedSize).toContain('18');
    expect(metricHaw.formattedSize).toContain('12');

    const gatesJic = analyzeJumpSize({ code: '12GS10FJX' });
    expect(gatesJic.isJumpSize).toBe(true);
    expect(gatesJic.sideADash).toBe('12');
    expect(gatesJic.sideBDash).toBe('10');
    expect(gatesJic.isHoseFittingLike).toBe(true);

    const gatesFlange = analyzeJumpSize({ code: '12GS10FLH90M' });
    expect(gatesFlange.isJumpSize).toBe(true);
    expect(gatesFlange.sideADash).toBe('12');
    expect(gatesFlange.sideBDash).toBe('10');

    const gatesAdapter = analyzeJumpSize({ code: '12G-10MB' });
    expect(gatesAdapter.isJumpSize).toBe(true);
    expect(gatesAdapter.sideADash).toBe('12');
    expect(gatesAdapter.sideBDash).toBe('10');

    const aeroquip = analyzeJumpSize({ code: '1AA10FJ12' });
    expect(aeroquip.isJumpSize).toBe(true);
    expect(aeroquip.sideADash).toBe('10');
    expect(aeroquip.sideBDash).toBe('12');

    const intertraco = analyzeJumpSize({ code: 'FJH11B-12-10' });
    expect(intertraco.isJumpSize).toBe(true);
    expect(intertraco.sideADash).toBe('12');
    expect(intertraco.sideBDash).toBe('10');

    const manuliBsp = analyzeJumpSize({ code: 'MS0813-03-04' });
    expect(manuliBsp.isJumpSize).toBe(true);
    expect(manuliBsp.sideADash).toBe('03');
    expect(manuliBsp.sideBDash).toBe('04');

    const manuliFlange = analyzeJumpSize({ code: 'M23321-40-48' });
    expect(manuliFlange.isJumpSize).toBe(true);
    expect(manuliFlange.sideADash).toBe('40');
    expect(manuliFlange.sideBDash).toBe('48');

    const jachrisRed = analyzeJumpSize({ code: 'RED 12FJS10J' });
    expect(jachrisRed.isJumpSize).toBe(true);
    expect(jachrisRed.sideADash).toBe('12');
    expect(jachrisRed.sideBDash).toBe('10');

    const jachrisRedHyphen = analyzeJumpSize({ code: '10F-JS06J' });
    expect(jachrisRedHyphen.isJumpSize).toBe(true);
    expect(jachrisRedHyphen.sideADash).toBe('10');
    expect(jachrisRedHyphen.sideBDash).toBe('06');

    const jachrisRedHyphenPrefixed = analyzeJumpSize({ code: 'RED 10F-JS06J' });
    expect(jachrisRedHyphenPrefixed.isJumpSize).toBe(true);
    expect(jachrisRedHyphenPrefixed.sideADash).toBe('10');
    expect(jachrisRedHyphenPrefixed.sideBDash).toBe('06');

    const jachrisNip = analyzeJumpSize({ code: 'NIP 12J10N' });
    expect(jachrisNip.isJumpSize).toBe(true);
    expect(jachrisNip.sideADash).toBe('12');
    expect(jachrisNip.sideBDash).toBe('10');
  });

  it('parses natural-language jump-size descriptions and stored size notations', () => {
    const promptPhrase = analyzeJumpSize({
      description: 'Adapter having -12 on one side to -10 on the other',
    });
    expect(promptPhrase.isJumpSize).toBe(true);
    expect(promptPhrase.sideADash).toBe('12');
    expect(promptPhrase.sideBDash).toBe('10');
    expect(promptPhrase.isAdapterLike).toBe(true);
    expect(promptPhrase.classificationHint).toBe('Jump-Size Adapter / Reducer');

    const toPhrase = analyzeJumpSize({ description: 'JIC male reducer -12 to -10' });
    expect(toPhrase.isJumpSize).toBe(true);
    expect(toPhrase.compactPairKey).toBe('12x10');

    const fracStored = analyzeJumpSize({ size: '3/4" × 5/8"' });
    expect(fracStored.isJumpSize).toBe(true);
    expect(fracStored.sideADash).toBe('12');
    expect(fracStored.sideBDash).toBe('10');

    const metricStored = analyzeJumpSize({ size: 'M22 × M18' });
    expect(metricStored.isJumpSize).toBe(true);

    expect(formatJumpSizeDisplay('12', '10')).toContain('-12 × -10');
  });

  it('guards against false positives from TPIs, equal sizes, roll lengths, pressures, and nominal DIN pairs', () => {
    expect(analyzeJumpSize({ description: '7/16"-20 UNF JIC Male' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ description: '1-1/16"-12 UN Male JIC' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ code: '12GS12FLH90M' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ code: 'WC5205X12X12' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ size: '-12 × -12' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ size: '15mm × -08' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ code: 'MS1513-04-14' }).isJumpSize).toBe(false);
    expect(analyzeJumpSize({ description: '25mm NB X 90M COMPRESSED AIR HOSE 300 PSI' }).isJumpSize).toBe(false);
  });
});

describe('Jump-size classification across fittingClassifier, stockClassifier, and hazmatMatcher', () => {
  it('classifies jump-size adapters as Adapter / plug while keeping pure-JIC and jump-size hose inserts in their categories', () => {
    expect(
      inferFittingCategory({
        code: 'WC5205X12X10',
        description: 'Adapter having -12 on one side to -10 on the other',
      })
    ).toBe('Adapter / plug');

    expect(
      inferFittingCategory({
        description: 'Hydraulic Expander -10 to -12 ORFS',
      })
    ).toBe('Adapter / plug');

    expect(inferFittingCategory({ code: 'RED 12FJS10J' })).toBe('JIC');
    expect(inferFittingCategory({ code: '10F-JS06J' })).toBe('JIC');
    expect(inferFittingCategory({ code: 'WC5015X12X10' })).toBe('JIC');
    expect(inferFittingCategory({ code: '12GS10FJX' })).toBe('JIC');
    expect(inferFittingCategory({ code: '12GS10FLH90M' })).toBe('SAE flange (C62)');
    expect(inferFittingCategory({ code: 'BSPF1210' })).toBe('BSP');
  });

  it('classifies ERP stock jump-size adapters into Jump-size / reducer adapters subcategory', () => {
    const stockRes = classifyStockItem({
      itemCode: 'WC5205X12X10',
      description: 'ADAPTER MALE JIC -12 X MALE NPT -10 REDUCER',
      apn: '',
      uomCode: 'EA',
    });
    expect(stockRes.mainCategory).toBe('Hydraulic fittings and adapters');
    expect(stockRes.subcategory).toBe('Jump-size / reducer adapters');
  });

  it('extracts jump size attributes in Hazmat Stock parsing', () => {
    const attrs = extractHazmatAttributes({
      hazmatCode: 'WC5205X12X10',
      stockCode: 'C5205X12X10',
      customerStockCode: 'NIP 12J10N',
      itemDescription: 'Male JIC x Male NPT -12 to -10 Reducer',
      section: 'Adapters',
    });
    expect(attrs.size).toContain('-12');
    expect(attrs.size).toContain('-10');
    expect(attrs.connectionType.toLowerCase()).toContain('jump');
  });
});

describe('Jump-size decodingEngine interpretation and cross-brand isolation', () => {
  it('populates jump-size fields on pattern interpretation for both codes and descriptions', () => {
    const codePat = interpretFittingPattern('12GS10FJX');
    expect(codePat?.isJumpSize).toBe(true);
    expect(codePat?.detectedSize).toContain('-12 × -10');
    expect(codePat?.recommendedCategory).toBe('JIC');
    expect(codePat?.classificationSummary).toContain('Jump-Size');

    const descPat = interpretFittingPattern(
      'Adapter having -12 on one side to -10 on the other'
    );
    expect(descPat?.isJumpSize).toBe(true);
    expect(descPat?.recommendedCategory).toBe('Adapter / plug');
    expect(descPat?.detectedSize).toContain('-12 × -10');
  });

  it('isolates -12 x -10 jump-size specBuckets from straight -12 fittings', () => {
    expect(extractSizeBucketKeys('-12 × -10 (3/4" × 5/8")')).toEqual({
      primaryKey: '12x10',
      unorderedKey: '10~12',
      isJumpSize: true,
    });
    expect(extractSizeBucketKeys('-12 (3/4")')).toEqual({
      primaryKey: '12',
      unorderedKey: '12',
      isJumpSize: false,
    });

    const straight12 = makeFitting({
      id: 'straight-12',
      brand: 'Gates',
      gatesCode: '12G-12FJX',
      category: 'JIC',
      description: 'Straight -12 JIC Female Swivel',
      size: '-12 (3/4")',
      threadType: 'JIC 37°',
    });

    const jump12x10Aero = makeFitting({
      id: 'jump-12-10-aero',
      brand: 'Aeroquip',
      supplierItemCode: '1AA10FJ12',
      category: 'JIC',
      description: 'Jump Size -12 Hose to -10 JIC Female Swivel',
      size: '-12 × -10 (3/4" × 5/8")',
      threadType: 'JIC 37°',
    });

    const jump12x10Gates = makeFitting({
      id: 'jump-12-10-gates',
      brand: 'Gates',
      gatesCode: '12GS10FJX',
      category: 'JIC',
      description: 'MegaCrimp -12 Hose x -10 Female JIC 37° Swivel',
      size: '-12 × -10 (3/4" × 5/8")',
      threadType: 'JIC 37°',
    });

    const index = createCatalogueDecoderIndex([straight12, jump12x10Aero, jump12x10Gates], []);

    const decoded = decodeSingleCodeFast('12GS10FJX', index);
    expect(decoded.exactMatch?.id).toBe('jump-12-10-gates');

    const crossIds = (decoded.crossBrandMatches || []).map((m) => m.id);
    expect(crossIds).toContain('jump-12-10-aero');
    expect(crossIds).not.toContain('straight-12');
  });
});
