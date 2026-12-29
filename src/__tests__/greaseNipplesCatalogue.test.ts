import { describe, expect, it } from 'vitest';
import {
  ALL_GREASE_NIPPLES,
  buildGreaseNipplesCatalogueInputs,
  findGreaseNippleByCode,
} from '../data/greaseNipplesCatalogue';
import { compactCode } from '../lib/codeNormalization';
import { LIMITS } from '../lib/services/catalogueCore';
import { isGenericHazmatLabel } from '../lib/hazmatMatcher';

describe('greaseNipplesCatalogue', () => {
  it('emits unique (brand, primaryCode) entries with zero LIMITS violations', () => {
    const inputs = buildGreaseNipplesCatalogueInputs();
    expect(inputs.length).toBeGreaterThan(200);

    const seen = new Set<string>();
    for (const item of inputs) {
      const key = `${(item.brand || '').toUpperCase()}|${compactCode(item.regularCode)}`;
      expect(seen.has(key), `Duplicate key detected: ${key}`).toBe(false);
      seen.add(key);

      expect(item.jachrisCode.length).toBeLessThanOrEqual(LIMITS.jachrisCode);
      expect(item.regularCode.length).toBeLessThanOrEqual(LIMITS.regularCode);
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

      expect(isGenericHazmatLabel(item.supplierItemCode)).toBe(false);
    }
  });

  it('verifies exact authoritative cross-references between The Nipple Shop and UMETA', () => {
    expect(findGreaseNippleByCode('H1-2-BP')?.umetaSteel).toBe('1101156');
    expect(findGreaseNippleByCode('H1-6-2-M')?.umetaSteel).toBe('1100704');
    expect(findGreaseNippleByCode('H1-4-BP')?.umetaSteel).toBe('1101457');
    expect(findGreaseNippleByCode('H3-2-BP')?.umetaSteel).toBe('1301156');
    expect(findGreaseNippleByCode('M1-2-BP')?.umetaSteel).toBe('4101761');
    expect(findGreaseNippleByCode('B1-2-BP')?.umetaSteel).toBe('9149415');
    expect(findGreaseNippleByCode('H3-6-2-M')?.umeta316L).toBe('1341630');

    const t1b = findGreaseNippleByCode('T1B-2-BP-BR');
    expect(t1b).toBeDefined();
    expect([t1b?.umetaSteel, t1b?.umetaBrass]).toContain('4611561');
  });

  it('assigns a drawingVariant to every non-accessory grease nipple', () => {
    const missing = ALL_GREASE_NIPPLES.filter(
      (spec) => spec.family !== 'Accessories' && !spec.drawingVariant
    );
    expect(missing.map((m) => m.id)).toEqual([]);
  });

  it('includes Nipple Shop adaptors (pp.49–52), selection boxes (p.6), and steel Tat-Head refs', () => {
    const inputs = buildGreaseNipplesCatalogueInputs();
    const nsByCode = new Map(
      inputs
        .filter((item) => item.brand === 'The Nipple Shop')
        .map((item) => [item.regularCode, item])
    );

    const requiredCodes = [
      // p.6 Steel Tat-Head + Selection Boxes
      'T1B-2-BP', 'T1B-4-BP',
      'NSGNB-M', 'NSGNB-I', 'NSGNB-1', 'NSGNB-2', 'NSGNB-3', 'NSGNB-4', 'NSGNB-5',
      // p.49 Grease nipple thread adaptors
      'NP2-UF4SS', 'NP2-M6SS', 'NP2-M8SS', '20024-M6', 'NP2-M8-55',
      // p.50 Extensions, plugs, elbows, tees
      '2105001', '2105007', '2152001', '2152008', '20024',
      '2106001', '2106005', '2107000', '2107004', '2108001', '2108004',
      '2109001', '2109004', '2110001', '2110011',
      '2111001', '2112001', '2113001',
      // p.51 Cross, elbow M/M, hex nipples, female adaptors, reducers, tee M/M/M, street elbows
      '2114001', '2115001', '2101A00', '2101000', '2101011',
      '2102001', '2102011',
      '2103001', '2103002', '2103003', '2103004',
      '2104001', '2104006', '2151001', '2151005', '2116001',
      '20031', '20029', '20026', '51-2001',
      // p.52 Tees, hose connectors, cross, manifolds, Y-pieces, long extensions
      '2117002', '2117001', '2118000', '2118001',
      '2119001', '2119011', '2120001', '2120002',
      '2121001', '2121004', '2122001', '2122003',
      '2123001', '2124001', '2150003', '2150007', 'EXT2-8',
    ];

    for (const code of requiredCodes) {
      const entry = nsByCode.get(code);
      expect(entry, `Missing The Nipple Shop code: ${code}`).toBeDefined();
      expect(entry?.description.length).toBeGreaterThan(5);
    }

    // Verify exact p.52 printed order for M.F.M. and M.M.F. tees
    expect(nsByCode.get('2117002')?.size).toBe('1/8" BSP');
    expect(nsByCode.get('2117001')?.size).toBe('1/4" BSP');
    expect(nsByCode.get('2118000')?.size).toBe('1/4" BSP');
    expect(nsByCode.get('2118001')?.size).toBe('1/8" BSP');
  });
});
