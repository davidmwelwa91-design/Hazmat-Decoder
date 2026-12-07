import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildOemAndPeerBrandsCatalogueInputs,
  buildPeerOemHazmatCrossRefEnrichment,
} from '../data/oemAndPeerBrandsCatalogue';
import { buildHawIntertracoWeatherheadCatalogueInputs } from '../data/hawIntertracoWeatherheadCatalogue';
import { buildAeroquipCatalogueInputs } from '../data/aeroquipCatalogue';
import { buildGatesAndJachrisExpandedInputs } from '../data/gatesAndJachrisExpandedCatalogue';
import {
  createCatalogueDecoderIndex,
  decodeSingleCodeFast,
  expandCodeAliases,
  interpretFittingPattern,
  parseClientQuantityFromLine,
  resolveOrderLineFast,
} from '../lib/decodingEngine';
import { analyzeJumpSize } from '../lib/jumpSize';
import { inferFittingCategory } from '../lib/fittingClassifier';
import { compactCode } from '../lib/codeNormalization';
import { isGenericBrandLabel, normalizeBrandName } from '../lib/brandNormalization';
import {
  buildHazmatMasterList,
  createHazmatIndex,
  hazmatStockItemToFittingInput,
  isGenericHazmatLabel,
} from '../lib/hazmatMatcher';
import {
  LIMITS,
  sanitizeFittingInput,
  VALID_STOCK_ALERT_STATUSES,
  VALID_STOCK_MAIN_CATEGORIES,
} from '../lib/services/catalogueCore';
import { sanitizeStockItemInput } from '../lib/firestoreService';
import { classifyStockItem, DEFAULT_FAST_MOVER_SETTINGS } from '../lib/stockClassifier';
import { isStockEligibleForFittingsCatalogue, stockItemToFittingInput } from '../lib/stockToCatalogue';
import {
  buildStockImportPreview,
  parseFittingsCsvText,
  parseHazmatStockCsvText,
  parseStockCsvText,
} from '../lib/spreadsheet';
import type { FittingInput, FittingRecord } from '../types/fitting';

describe('buildOemAndPeerBrandsCatalogueInputs & Hazmat cross-refs', () => {
  const inputs = buildOemAndPeerBrandsCatalogueInputs([
    {
      stockCode: 'XC2-04',
      customerStockCode: 'HHWXC204',
      hazmatCode: 'XC2-04',
      itemDescription: 'FLAME RESISTANT 857 ALFAGOMMA 1/4',
      section: 'HOSE',
    },
    {
      stockCode: '4ST16+',
      customerStockCode: 'HHS4M0025',
      hazmatCode: '4ST16+',
      itemDescription: '1 INCH 4 SPIRAL HOSE R12 XT3',
      section: 'HOSE',
    },
    {
      stockCode: 'R1516',
      customerStockCode: 'HHS5M0025',
      hazmatCode: 'R1516',
      itemDescription: '1 INCH R13 XT5 / R15 6000 PSI',
      section: 'HOSE',
    },
    {
      stockCode: 'KOMF0808',
      customerStockCode: '',
      hazmatCode: 'JIC/SAE REDUCER',
      itemDescription: '1/2 KOMATSU FEMALE SWIVEL',
      section: 'HOSE FITTINGS',
    },
  ]);

  it('produces entries for all 5 requested brand/OEM families with zero Firestore schema violations or generic Hazmat labels', () => {
    const brands = new Set(inputs.map((i) => i.brand));
    expect(brands.has('Fluiconnecto')).toBe(true);
    expect(brands.has('Parker')).toBe(true);
    expect(brands.has('Alfagomma')).toBe(true);
    expect(brands.has('Caterpillar (CAT)')).toBe(true);
    expect(brands.has('Komatsu')).toBe(true);

    const seenBrandCode = new Set<string>();
    const seenStockCodes = new Set<string>();
    for (const item of inputs) {
      expect(item.isSample).toBe(false);
      expect(item.category.length).toBeGreaterThan(0);
      expect(item.category.length).toBeLessThanOrEqual(LIMITS.category);
      expect(item.description.length).toBeLessThanOrEqual(LIMITS.description);
      expect(item.size.length).toBeLessThanOrEqual(LIMITS.size);
      expect(item.angle.length).toBeLessThanOrEqual(LIMITS.angle);
      expect(item.hoseType.length).toBeLessThanOrEqual(LIMITS.hoseType);
      expect(item.gatesCode.length).toBeLessThanOrEqual(LIMITS.gatesCode);
      expect(item.supplierItemCode.length).toBeLessThanOrEqual(LIMITS.supplierItemCode);
      expect(item.threadType.length).toBeLessThanOrEqual(LIMITS.threadType);
      expect(item.connectionType.length).toBeLessThanOrEqual(LIMITS.connectionType);
      expect(item.technicalNotes.length).toBeLessThanOrEqual(LIMITS.technicalNotes);
      expect(item.jachrisCode.length).toBeLessThanOrEqual(LIMITS.jachrisCode);
      expect(item.regularCode.length).toBeLessThanOrEqual(LIMITS.regularCode);
      expect((item.regularCode || item.supplierItemCode || item.gatesCode).length).toBeGreaterThan(0);

      // Ensure generic Hazmat spreadsheet headers/labels never leak into supplier codes
      expect(isGenericHazmatLabel(item.supplierItemCode)).toBe(false);
      expect(item.supplierItemCode.toUpperCase()).not.toBe('JIC/SAE REDUCER');

      // Ensure canonical brand normalization holds
      expect(item.brand).toBe(normalizeBrandName(item.brand));
      expect(isGenericBrandLabel(item.brand)).toBe(false);

      const primaryCompact = compactCode(item.regularCode || item.supplierItemCode || item.gatesCode);
      const dedupKey = `${(item.brand || '').toUpperCase()}|${primaryCompact}`;
      expect(seenBrandCode.has(dedupKey)).toBe(false);
      seenBrandCode.add(dedupKey);

      if (item.stockItemCode) {
        const stCompact = compactCode(item.stockItemCode);
        expect(seenStockCodes.has(stCompact)).toBe(false);
        seenStockCodes.add(stCompact);
      }
    }
  });

  it('verifies engineering accuracy of CAT seals, Code 61 flanges, O-rings, adapters, Parker 79, and Komatsu hardware', () => {
    const byCode = new Map<string, FittingInput>();
    for (const item of inputs) {
      if (item.regularCode) byCode.set(compactCode(item.regularCode), item);
    }

    // Old erroneous codes must be absent
    expect(byCode.has('8T6870')).toBe(false);
    expect(byCode.has('1P3706')).toBe(false);
    expect(byCode.has('0737111240')).toBe(false);

    // CAT rectangular flange seals (1P-3702..3709) -> Other / O-rings
    const seal1p3702 = byCode.get('1P3702');
    expect(seal1p3702?.category).toBe('Other');
    expect(seal1p3702?.subcategory).toBe('O-rings');

    // CAT Code 61 split flange clamp halves (1P-4576..4582) -> SAE flange (C61)
    const clamp1p4577 = byCode.get('1P4577');
    expect(clamp1p4577?.category).toBe('SAE flange (C61)');
    expect(clamp1p4577?.size).toContain('-16');

    // CAT AS568 flange O-rings & ORFS O-rings
    expect(byCode.get('4J0520')?.size).toContain('-16');
    expect(byCode.get('4J0522')?.size).toContain('-20');
    expect(byCode.get('4J0524')?.size).toContain('-24');
    expect(byCode.get('4J0527')?.size).toContain('-32');
    expect(byCode.get('6V8397')?.size).toContain('-06');
    expect(byCode.get('6V8398')?.size).toContain('-08');
    expect(byCode.get('6V9746')?.size).toContain('-12');
    expect(byCode.get('6V8400')?.size).toContain('-20');

    // CAT 6V-8724 (90° -06 ORFS x -06 STOR), 6V-9830 (Swivel Cap -08), 6V-9850/9852, 8T-0076 (Jump -06 x -08)
    const elbow6v8724 = byCode.get('6V8724');
    expect(elbow6v8724?.angle).toBe('90°');
    expect(elbow6v8724?.size).toContain('-06');
    expect(elbow6v8724?.supplierItemCode).not.toContain('WC3309X08X08');

    expect(byCode.get('6V9830')?.connectionType).toContain('Cap');
    expect(byCode.get('6V9850')?.angle).toBe('90°');
    expect(byCode.get('6V9852')?.size).toContain('-10');

    const jump8t0076 = byCode.get('8T0076');
    expect(jump8t0076?.size).toContain('-06 × -08');
    expect(jump8t0076?.brand).toBe('Caterpillar (CAT)');

    // Parker 79 series spiral flange cross-refs
    expect(byCode.get('16N791616')?.gatesCode).toBe('16GS-16FLH90M');
    expect(byCode.get('16N792020')?.gatesCode).toBe('20GS-20FLH90M');
    expect(byCode.get('16N792424')?.gatesCode).toBe('24GSP-24FLH90M');

    // Komatsu hardware & verified Gates cap/plug/FKX codes
    expect(byCode.get('0737131049')?.connectionType).toContain('Clamp');
    expect(byCode.get('0737221240')?.category).toBe('Other');
    expect(byCode.get('0737221655')?.category).toBe('Other');
    expect(byCode.get('0737221655')?.description).toContain('Bolt');
    expect(byCode.get('4FKCAP')?.supplierItemCode).toBe('G65597-0004');
    expect(byCode.get('4MKPLUG')?.supplierItemCode).toBe('G65599-0004');
    expect(byCode.get('12G12FKX')?.supplierItemCode).toBe('12G-12FKX');
  });

  it('canonicalizes brand names across ERP and truncated variants', () => {
    expect(normalizeBrandName('CATERPILLAR')).toBe('Caterpillar (CAT)');
    expect(normalizeBrandName('cat')).toBe('Caterpillar (CAT)');
    expect(normalizeBrandName('FLUICONNECT')).toBe('Fluiconnecto');
    expect(normalizeBrandName('KOMATSU')).toBe('Komatsu');
    expect(normalizeBrandName('PARKER HANNIFIN')).toBe('Parker');
    expect(normalizeBrandName('GATES')).toBe('Gates');
    expect(normalizeBrandName('MEGA')).toBe('MEGA');
    expect(isGenericBrandLabel('GENERIC/AFTER MARKET')).toBe(true);
    expect(isGenericBrandLabel('UNSPECIFIED')).toBe(true);
    expect(isGenericBrandLabel('Fluiconnecto')).toBe(false);
  });

  it('provides accurate Hazmat & Mining Stock cross-ref enrichments without overwriting supplier codes', () => {
    expect(buildPeerOemHazmatCrossRefEnrichment('G10L', '61507')?.preferredBrand).toBe('Parker');
    expect(buildPeerOemHazmatCrossRefEnrichment('2TJ/16', '102933')?.preferredBrand).toBe('Fluiconnecto');
    expect(buildPeerOemHazmatCrossRefEnrichment('5TB/48-32', '102935')?.crossRefNote).toContain('Jump Size -48 × -32');
    expect(buildPeerOemHazmatCrossRefEnrichment('XC2-04')?.crossRefNote).toContain('Alfagomma 857-04');
    expect(buildPeerOemHazmatCrossRefEnrichment('4ST16+')?.crossRefNote).toContain('CAT XT3-16');
    expect(buildPeerOemHazmatCrossRefEnrichment('R1520')?.crossRefNote).toContain('CAT XT5-20 / XT6-20');
    expect(buildPeerOemHazmatCrossRefEnrichment('KOMF0808')?.crossRefNote).toContain('8G-8FKX');
    expect(buildPeerOemHazmatCrossRefEnrichment('FL9901616')?.crossRefNote).toContain('1XN77-16-16');
    expect(buildPeerOemHazmatCrossRefEnrichment('8T4983')?.preferredBrand).toBe('Caterpillar (CAT)');
    expect(buildPeerOemHazmatCrossRefEnrichment('4FK-CAP')?.preferredBrand).toBe('Komatsu');
  });

  it('produces zero duplicate (brand, primaryCode) or KOMF collisions when merged with CSV, Hazmat STOCK, HAW, and Aeroquip datasets', () => {
    const fittingsCsvPath = path.resolve(process.cwd(), 'public/assets/aistudio/Fittings_c3c05d12.csv');
    const stockCsvPath = path.resolve(process.cwd(), 'public/assets/aistudio/STOCK_d02281dd');
    const fittingsCsv = fs.readFileSync(fittingsCsvPath, 'utf8');
    const stockCsv = fs.readFileSync(stockCsvPath, 'utf8');

    const csvFittings = parseFittingsCsvText(fittingsCsv).records;
    const parsedHazmatStock = parseHazmatStockCsvText(stockCsv);
    const masterHazmat = buildHazmatMasterList(parsedHazmatStock);
    const hazmatInputs = masterHazmat.map((st) => hazmatStockItemToFittingInput(st));
    const hawInputs = buildHawIntertracoWeatherheadCatalogueInputs(masterHazmat);
    const aeroquipInputs = buildAeroquipCatalogueInputs();
    const peerOemInputs = buildOemAndPeerBrandsCatalogueInputs(masterHazmat);
    const gatesJachrisInputs = buildGatesAndJachrisExpandedInputs(masterHazmat);

    // Simulate Firestore merge pipeline across all datasets
    const merged: FittingInput[] = [];
    const byBrandCode = new Map<string, FittingInput>();
    const byStockCode = new Map<string, FittingInput>();
    const seenPrimaryWithoutBrand = new Set<string>();

    const register = (entry: FittingInput) => {
      const bUp = normalizeBrandName(entry.brand).toUpperCase();
      const prim = compactCode(entry.regularCode || entry.gatesCode || entry.supplierItemCode || entry.jachrisCode);
      if (bUp && prim) byBrandCode.set(`${bUp}|${prim}`, entry);
      else if (prim) seenPrimaryWithoutBrand.add(prim);
      if (entry.stockItemCode) byStockCode.set(compactCode(entry.stockItemCode), entry);
    };

    for (const base of [...csvFittings, ...hazmatInputs, ...hawInputs, ...aeroquipInputs]) {
      const norm: FittingInput = {
        ...base,
        brand: normalizeBrandName(base.brand),
      };
      const bUp = (norm.brand || '').toUpperCase();
      const prim = compactCode(norm.regularCode || norm.gatesCode || norm.supplierItemCode || norm.jachrisCode);
      const st = compactCode(norm.stockItemCode);
      if (
        (st && byStockCode.has(st)) ||
        (bUp && prim && byBrandCode.has(`${bUp}|${prim}`)) ||
        (!bUp && prim && seenPrimaryWithoutBrand.has(prim))
      ) {
        continue;
      }
      merged.push(norm);
      register(norm);
    }

    for (const incoming of [...peerOemInputs, ...gatesJachrisInputs]) {
      const bUp = normalizeBrandName(incoming.brand).toUpperCase();
      const prim = compactCode(incoming.regularCode || incoming.gatesCode || incoming.supplierItemCode);
      const st = compactCode(incoming.stockItemCode);
      const existing =
        (st ? byStockCode.get(st) : undefined) ||
        (bUp && prim ? byBrandCode.get(`${bUp}|${prim}`) : undefined);
      if (existing) {
        if (isGenericBrandLabel(existing.brand) && !isGenericBrandLabel(incoming.brand)) {
          existing.brand = incoming.brand;
        }
        register(existing);
      } else {
        merged.push(incoming);
        register(incoming);
      }
    }

    // Verify no duplicate (brand, primaryCompact), no duplicate stockItemCode, and all LIMITS hold
    const peerKeys = new Set<string>();
    const peerStock = new Set<string>();
    const mergedCodes = new Set<string>();
    for (const rec of merged) {
      expect(rec.category.length).toBeLessThanOrEqual(LIMITS.category);
      expect(rec.description.length).toBeLessThanOrEqual(LIMITS.description);
      expect(rec.size.length).toBeLessThanOrEqual(LIMITS.size);
      expect(rec.supplierItemCode.length).toBeLessThanOrEqual(LIMITS.supplierItemCode);
      expect(rec.technicalNotes.length).toBeLessThanOrEqual(LIMITS.technicalNotes);
      expect(isGenericHazmatLabel(rec.supplierItemCode)).toBe(false);

      const primary = compactCode(rec.regularCode || rec.supplierItemCode || rec.gatesCode || rec.jachrisCode);
      if (primary) mergedCodes.add(primary);
      if (rec.supplierItemCode) mergedCodes.add(compactCode(rec.supplierItemCode));

      if (!rec.brand) continue;
      const key = `${normalizeBrandName(rec.brand).toUpperCase()}|${primary}`;
      expect(peerKeys.has(key)).toBe(false);
      peerKeys.add(key);

      if (rec.stockItemCode) {
        const st = compactCode(rec.stockItemCode);
        expect(peerStock.has(st)).toBe(false);
        peerStock.add(st);
      }
    }

    // Ensure KOMF0808 (Hazmat/HAW) and 8G-8FKX (Komatsu) remain distinct clean entries with no duplicate supplierItemCode collision
    const hawKomf08 = merged.find(
      (m) => compactCode(m.regularCode) === 'KOMF0808' || compactCode(m.supplierItemCode) === 'KOMF0808'
    );
    const gates8Fkx = merged.find((m) => compactCode(m.regularCode) === '8G8FKX');
    expect(hawKomf08).toBeDefined();
    expect(gates8Fkx).toBeDefined();
    expect(compactCode(gates8Fkx?.supplierItemCode)).not.toBe('KOMF0808');

    // Verify manufacturer-spec dash-size expansions across all catalogs are present in merged dataset
    for (const expectedCode of [
      'C5015X10X06',
      'AX42B1212',
      'FOM19B0808',
      'KOMF0404',
      'KOMF450404',
      'KOMF902020',
      '2TJ04',
      '2TJ32',
      '5TB0402',
      '106433232',
      '16N793232',
      '1216F5OX',
      'F1A32',
      'F4S32',
      '24GSP24FLC',
      '32GSP32FLC90M',
      '4G4FKX90',
      '10GS10FKX',
      '24GSP24FKX',
      'G657000404',
      '32GS1F2',
      '32EFG6K',
      '16GS16FLH',
      '12GS12FLH90M',
      'RED10FJS06J',
    ]) {
      expect(mergedCodes.has(expectedCode)).toBe(true);
    }

    // Verify Gates/Jachris catalog has zero internal brand|code duplicates and respects all schema limits
    const gjKeys = new Set<string>();
    for (const gj of gatesJachrisInputs) {
      expect(gj.isSample).toBe(false);
      expect(gj.supplierItemCode.length).toBeLessThanOrEqual(LIMITS.supplierItemCode);
      expect(gj.technicalNotes.length).toBeLessThanOrEqual(LIMITS.technicalNotes);
      expect(gj.size.length).toBeLessThanOrEqual(LIMITS.size);
      const k = `${normalizeBrandName(gj.brand).toUpperCase()}|${compactCode(gj.regularCode || gj.gatesCode || gj.supplierItemCode)}`;
      expect(gjKeys.has(k)).toBe(false);
      gjKeys.add(k);
    }
  });
});

describe('Fluiconnecto, Parker, Alfagomma, CAT & Komatsu decoding + jump sizes', () => {
  it('expands aliases across Fluiconnecto, Parker, Alfagomma, CAT, Komatsu, Gates & Intertraco', () => {
    expect(expandCodeAliases('2TJ16')).toContain('2TJ/16');
    expect(expandCodeAliases('5TB4832')).toContain('5TB/48-32');
    expect(expandCodeAliases('G10L')).toContain('EO-G10L');
    expect(expandCodeAliases('10643-8-8')).toContain('10643-08-08');
    expect(expandCodeAliases('471TC-12')).toContain('471TC12');
    expect(expandCodeAliases('857-04')).toContain('XC2-04');
    expect(expandCodeAliases('XC2-04')).toContain('857-04');
    expect(expandCodeAliases('XT-3-16')).toContain('XT3-16');
    expect(expandCodeAliases('KOMF-8-8')).toContain('KOMF0808');
    expect(expandCodeAliases('KOMF45-04-04')).toContain('4G-4FKX45');
    expect(expandCodeAliases('4G4FKX90')).toContain('4G-4FKX90');
    expect(expandCodeAliases('12GS12FLH90M')).toContain('12GS-12FLH90M');
    expect(expandCodeAliases('G657000404')).toContain('G65700-0404');
    expect(expandCodeAliases('FOM19B-08-08')).toContain('OM19B-08-08');
  });

  it('decodes Parker patterns accurately and avoids 1CA43 vs Aeroquip 1CA collision', () => {
    const dinL = interpretFittingPattern('1CA43-15-8');
    expect(dinL?.detectedBrand).toBe('Parker');
    expect(dinL?.detectedStandard).toBe('DIN Light Series');
    expect(dinL?.detectedSize).toBe('15mm × -08');

    const aero = interpretFittingPattern('1CA12FJ12');
    expect(aero?.detectedBrand).toBe('Aeroquip / Danfoss');

    const jicJump = interpretFittingPattern('10643-12-10');
    expect(jicJump?.detectedBrand).toBe('Parker');
    expect(jicJump?.detectedStandard).toBe('JIC 37°');
    expect(jicJump?.isJumpSize).toBe(true);
    expect(jicJump?.detectedSize).toContain('-10 × -12');

    const catLip77 = interpretFittingPattern('1XN77-16-16');
    expect(catLip77?.detectedBrand).toBe('Parker');
    expect(catLip77?.detectedStandard).toBe('SAE Code 62 (CAT Heavy Lip)');

    const tripleJump = interpretFittingPattern('12-10 CTX');
    expect(tripleJump?.detectedBrand).toBe('Parker');
    expect(tripleJump?.isJumpSize).toBe(true);
    expect(tripleJump?.detectedStandard).toBe('JIC 37° / NPT');
    expect(tripleJump?.detectedAngle).toBe('90°');

    const parkerHose = interpretFittingPattern('471TC-12');
    expect(parkerHose?.detectedBrand).toBe('Parker');
    expect(parkerHose?.detectedStandard).toBe('Hydraulic hose');
    expect(parkerHose?.detectedSize).toBe('-12 (3/4")');
  });

  it('decodes Fluiconnecto, Alfagomma, CAT, and Komatsu patterns cleanly', () => {
    const fluiBush = interpretFittingPattern('5TB/48-32');
    expect(fluiBush?.detectedBrand).toBe('Fluiconnecto');
    expect(fluiBush?.isJumpSize).toBe(true);
    expect(fluiBush?.detectedSize).toContain('-48 × -32');

    const fluiCrimp = interpretFittingPattern('CPXP2020FP90L180');
    expect(fluiCrimp?.detectedBrand).toBe('Fluiconnecto');
    expect(fluiCrimp?.detectedAngle).toContain('90°');

    const alfa = interpretFittingPattern('T4SH-16');
    expect(alfa?.detectedBrand).toBe('Alfagomma');
    expect(alfa?.detectedHoseType).toContain('4SH');

    const alfaFer = interpretFittingPattern('F4S-16');
    expect(alfaFer?.detectedBrand).toBe('Alfagomma');
    expect(alfaFer?.recommendedCategory).toBe('Hose ferrule');

    const catXt = interpretFittingPattern('XT-5-20');
    expect(catXt?.detectedBrand).toBe('Caterpillar (CAT)');
    expect(catXt?.detectedSize).toBe('-20 (1-1/4")');

    const catFlc = interpretFittingPattern('16GS-16FLC90M');
    expect(catFlc?.detectedBrand).toBe('Gates / CAT OEM');
    expect(catFlc?.detectedStandard).toBe('SAE Code 62 (CAT Heavy Lip)');

    const catSeal = interpretFittingPattern('1P-3702');
    expect(catSeal?.detectedBrand).toBe('Caterpillar (CAT)');
    expect(catSeal?.detectedStandard).toBe('SAE Code 61 / Code 62');
    expect(catSeal?.detectedConnectionType).toBe('CAT Rectangular Flange D-Ring Seal');

    const catClamp = interpretFittingPattern('1P-4577');
    expect(catClamp?.detectedBrand).toBe('Caterpillar (CAT)');
    expect(catClamp?.detectedStandard).toBe('SAE Code 61');
    expect(catClamp?.detectedSize).toBe('-16 (1")');

    const komHose = interpretFittingPattern('07102-21205');
    expect(komHose?.detectedBrand).toBe('Komatsu');
    expect(komHose?.detectedStandard).toBe('Komatsu metric 30°');

    const komBolt = interpretFittingPattern('07372-21655');
    expect(komBolt?.detectedBrand).toBe('Komatsu');
    expect(komBolt?.detectedConnectionType).toContain('Bolt');

    const komFkx = interpretFittingPattern('12G-12FKX');
    expect(komFkx?.detectedBrand).toBe('Gates / Komatsu OEM');
    expect(komFkx?.detectedStandard).toBe('Komatsu metric 30°');
  });

  it('detects jump sizes across Fluiconnecto 5TB, Parker 43/Triple-Lok, and CAT 8T-0076', () => {
    expect(analyzeJumpSize({ code: '5TB/48-32' }).isJumpSize).toBe(true);
    expect(analyzeJumpSize({ code: '10643-12-10' }).isJumpSize).toBe(true);
    expect(analyzeJumpSize({ code: '12-10 F5OX' }).isJumpSize).toBe(true);
    expect(analyzeJumpSize({ code: '10643-8-8' }).isJumpSize).toBe(false);
    expect(
      analyzeJumpSize({
        code: '8T-0076',
        size: '-06 × -08 (3/8" × 1/2")',
        description: 'Caterpillar 8T-0076 ORFS × SAE ORB Jump-Size Straight Adapter (-06 ORFS × -08 STOR)',
      }).isJumpSize
    ).toBe(true);
  });

  it('classifies new peer/OEM codes cleanly and preserves DIN Light vs Heavy non-substitution', () => {
    expect(inferFittingCategory({ code: '1CA43-15-8' })).toBe('DIN');
    expect(inferFittingCategory({ code: '11943-16-16' })).toBe('SAE flange (C61)');
    expect(inferFittingCategory({ code: '1P-4577' })).toBe('SAE flange (C61)');
    expect(inferFittingCategory({ code: '1P-3702' })).toBe('Other');
    expect(inferFittingCategory({ code: '07372-21655' })).toBe('Other');
    expect(inferFittingCategory({ code: '16N77-16-16' })).toBe('SAE flange (C62)');
    expect(inferFittingCategory({ code: '16GS-16FLC90M' })).toBe('SAE flange (C62)');
    expect(inferFittingCategory({ code: '12G-12FKX' })).toBe('Komatsu / Japanese cone');
    expect(inferFittingCategory({ code: '10GS-10FKX' })).toBe('Komatsu / Japanese cone');
    expect(inferFittingCategory({ code: '24GSP-24FKX' })).toBe('Komatsu / Japanese cone');
    expect(inferFittingCategory({ code: '4G-4FKX45' })).toBe('Komatsu / Japanese cone');
    expect(inferFittingCategory({ code: '32GS1F-2' })).toBe('Hose ferrule');
    expect(inferFittingCategory({ code: 'AX42B-12-12' })).toBe('SAE flange (C62)');
    expect(inferFittingCategory({ code: 'FOM19B-08-08' })).toBe('ORFS');
    expect(inferFittingCategory({ code: '1J979-16-16' })).toBe('ORFS');
    expect(inferFittingCategory({ code: '1C943-20-12' })).toBe('DIN');
    expect(inferFittingCategory({ code: '32EFG6K' })).toBe('Hose');
    expect(inferFittingCategory({ code: 'F4S-16' })).toBe('Hose ferrule');
    expect(inferFittingCategory({ code: 'M03400-08' })).toBe('Hose ferrule');
    expect(inferFittingCategory({ code: 'CP06FOS10L' })).toBe('DIN');
    expect(inferFittingCategory({ code: 'CP1012FORS' })).toBe('ORFS');
    expect(
      inferFittingCategory({
        description: 'HOSE FIRE HYDRANT 2 1/2" X 30M BP 50 BAR C/W NF 65 BS 336 FEMALE/MALE COUPLINGS',
      })
    ).toBe('Hose');
    expect(inferFittingCategory({ code: '471TC-12' })).toBe('Hose');
    expect(inferFittingCategory({ code: 'XT3-16' })).toBe('Hose');

    const sampleRecords: FittingRecord[] = buildOemAndPeerBrandsCatalogueInputs().map((item, idx) => ({
      id: `oem-${idx}`,
      ...item,
      createdBy: 'test',
    }));
    const idx = createCatalogueDecoderIndex(sampleRecords, [], []);

    const parkerRes = decodeSingleCodeFast('10643-8-8', idx);
    expect(parkerRes.exactMatch?.brand).toBe('Parker');
    expect(parkerRes.exactMatch?.category).toBe('JIC');

    const dinLightRes = decodeSingleCodeFast('1CA43-15-8', idx);
    expect(dinLightRes.exactMatch?.threadType).toContain('DIN Light');
    expect(
      dinLightRes.crossBrandMatches?.some((m) => (m.threadType || '').includes('DIN Heavy'))
    ).toBe(false);

    const alfaOrder = resolveOrderLineFast('2x 857-04 MSHA hose', idx);
    expect(alfaOrder.exact?.brand).toBe('Alfagomma');
    expect(parseClientQuantityFromLine('2x 857-04 MSHA hose')).toBe(2);
  });
});

describe('Stock classification, sanitization, and Firestore rules synchronicity', () => {
  it('classifies previously uncategorized hydraulic adaptors, DIN, bulk hoses, guards, clips, and camlocks accurately', () => {
    expect(
      classifyStockItem({
        itemCode: '100426',
        description: 'ADAPTOR; 1 INCH JIC MALE X 1 INCH SAE ORB',
        apn: 'A562409-1616',
        uomCode: 'EACH',
      }).mainCategory
    ).toBe('Hydraulic fittings and adapters');

    const we6 = classifyStockItem({
      itemCode: 'F75181',
      description: 'WE6LL R 1/8KC; 223-12485-9L',
      apn: '223-12485-9L',
      uomCode: 'EACH',
    });
    expect(we6.mainCategory).toBe('Hydraulic fittings and adapters');
    expect(we6.subcategory).toBe('DIN fittings');
    expect(inferFittingCategory({ code: '223-12485-9L', description: 'WE6LL R 1/8KC' })).toBe('DIN');

    const hhwc = classifyStockItem({
      itemCode: '106888',
      description: 'HOSE; JACHRIS; HHWC0032;',
      apn: 'HHWC0032',
      uomCode: 'EACH',
    });
    expect(hhwc.mainCategory).toBe('Hydraulic hoses');
    expect(hhwc.subcategory).toBe('2-wire braid hoses');

    const hihf = classifyStockItem({
      itemCode: '102930',
      description: 'HOSE; SUCTION; OIL MASTER LITE JACHRIS; HIHFGL004040;',
      apn: 'HIHFGL004040',
      uomCode: 'EACH',
    });
    expect(hihf.mainCategory).toBe('Hydraulic hoses');
    expect(hihf.subcategory).toBe('Suction and return hoses');

    const nylon = classifyStockItem({
      itemCode: 'F69171',
      description: 'TUBING; 6MM NYLON TUBING',
      apn: 'WE06L04',
      uomCode: 'MT',
    });
    expect(nylon.mainCategory).toBe('Hydraulic hoses');

    expect(
      classifyStockItem({
        itemCode: 'F96913',
        description: 'GUARD; HOSE; SPIRAL; SANDVIK; 69335274',
        apn: '69335274',
        uomCode: 'EACH',
      }).subcategory
    ).toBe('Hose guards');

    expect(
      classifyStockItem({
        itemCode: 'TESTCLIP',
        description: 'CLIP-P RUBBER LINED 16MM',
        apn: '',
        uomCode: 'EACH',
      }).subcategory
    ).toBe('Hose clamps');

    expect(
      classifyStockItem({
        itemCode: 'F79421',
        description: 'CAM LOCK; TYPE D FEMALE; DA300',
        apn: 'DA300',
        uomCode: 'EACH',
      }).mainCategory
    ).toBe('Hydraulic couplings');
    expect(inferFittingCategory({ code: 'DA300', description: 'CAM LOCK COUPLER' })).toBe('Quick coupler');
  });

  it('rejects NaN, invalid enums, and over-length supplierItemCode values in sanitizeFittingInput & sanitizeStockItemInput', () => {
    const dirtyFitting = sanitizeFittingInput({
      supplierItemCode: 'X'.repeat(120),
      avgMonthlyDemand: Number.NaN,
      averageCost: Number.POSITIVE_INFINITY,
      qtyOnHand: Number.NaN,
      minStock: -0,
      maxStock: Number.NaN,
      brand: 'CATERPILLAR',
      mainCategory: 'Invalid Category' as FittingInput['mainCategory'],
      fastMoverStatus: '' as FittingInput['fastMoverStatus'],
      stockAlertStatus: 'UNKNOWN' as FittingInput['stockAlertStatus'],
    });

    expect(dirtyFitting.supplierItemCode.length).toBeLessThanOrEqual(LIMITS.supplierItemCode);
    expect(Number.isFinite(dirtyFitting.avgMonthlyDemand)).toBe(true);
    expect(dirtyFitting.avgMonthlyDemand).toBe(0);
    expect(dirtyFitting.averageCost).toBe(0);
    expect(dirtyFitting.qtyOnHand).toBe(0);
    expect(dirtyFitting.maxStock).toBe(0);
    expect(dirtyFitting.brand).toBe('Caterpillar (CAT)');
    expect(dirtyFitting.mainCategory).toBe('Unclassified');
    expect(dirtyFitting.fastMoverStatus).toBe('NON-FAST MOVER');
    expect(dirtyFitting.stockAlertStatus).toBe('NO MIN');
  });

  it('produces zero Firestore rules violations across all rows of Mining_stock_list_Copy_ee17edec.csv', () => {
    const miningCsvPath = path.resolve(process.cwd(), 'public/assets/aistudio/Mining_stock_list_Copy_ee17edec.csv');
    const stockCsvPath = path.resolve(process.cwd(), 'public/assets/aistudio/STOCK_d02281dd');
    const miningCsv = fs.readFileSync(miningCsvPath, 'utf8');
    const stockCsv = fs.readFileSync(stockCsvPath, 'utf8');

    const parsed = parseStockCsvText(miningCsv);
    const masterHazmat = buildHazmatMasterList(parseHazmatStockCsvText(stockCsv));
    const hazmatIdx = createHazmatIndex(masterHazmat);
    const preview = buildStockImportPreview(
      'Mining_stock_list_Copy_ee17edec.csv',
      parsed.rows,
      [],
      [],
      DEFAULT_FAST_MOVER_SETTINGS,
      undefined,
      hazmatIdx
    );

    expect(preview.previewItems.length).toBeGreaterThan(1200);

    for (const op of preview.previewItems) {
      const s = sanitizeStockItemInput(op.record);
      expect(VALID_STOCK_MAIN_CATEGORIES.has(s.mainCategory)).toBe(true);
      expect(VALID_STOCK_ALERT_STATUSES.has(s.stockAlertStatus)).toBe(true);
      expect(s.mainCategory.length).toBeLessThanOrEqual(80);
      expect(s.subcategory.length).toBeLessThanOrEqual(100);
      expect(s.reviewReason.length).toBeLessThanOrEqual(300);
      expect(Number.isFinite(s.avgMonthlyDemand)).toBe(true);
      expect(Number.isFinite(s.averageCost)).toBe(true);
      expect(Number.isFinite(s.qtyOnHand)).toBe(true);
      expect(Number.isFinite(s.minStock)).toBe(true);
      expect(Number.isFinite(s.maxStock)).toBe(true);

      if (isStockEligibleForFittingsCatalogue(s)) {
        const f = sanitizeFittingInput(stockItemToFittingInput(s, hazmatIdx));
        expect(f.supplierItemCode.length).toBeLessThanOrEqual(LIMITS.supplierItemCode);
        expect(f.category.length).toBeLessThanOrEqual(LIMITS.category);
        expect((f.mainCategory || '').length).toBeLessThanOrEqual(80);
        expect((f.brand || '').length).toBeLessThanOrEqual(100);
        expect(
          Boolean(f.jachrisCode || f.regularCode || f.gatesCode || f.supplierItemCode || f.stockItemCode)
        ).toBe(true);
      }
    }
  });
});

