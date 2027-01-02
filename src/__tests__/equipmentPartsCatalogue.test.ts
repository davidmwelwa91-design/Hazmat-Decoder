import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KOMATSU_WA500_PARTS } from '../data/komatsuWa500Parts';
import {
  lookupEquipmentParts,
  normalizeLookupCode,
  parseEquipmentPartsCsv,
} from '../lib/equipmentPartExtractor';
import {
  buildLocalKomatsuWa500Records,
  makeDeterministicEquipmentPartId,
  sanitizeEquipmentPartInput,
} from '../lib/services/equipmentPartsService';
import {
  EQUIPMENT_SERVICE_KITS,
  findServiceKitSpecForPart,
  resolveServiceKitItems,
} from '../data/equipmentServiceKits';

describe('Equipment Maintenance & Service Parts Catalogue (KOMATSU WA500)', () => {
  const byItemCode = new Map(KOMATSU_WA500_PARTS.map((p) => [p.itemCode, p]));

  it('contains all 500 verified unique KOMATSU WA500 parts', () => {
    expect(KOMATSU_WA500_PARTS).toHaveLength(500);
    expect(byItemCode.size).toBe(500);
    for (const part of KOMATSU_WA500_PARTS) {
      expect(part.equipmentMake).toBe('KOMATSU');
      expect(part.equipmentModel).toBe('WA500');
      expect(part.itemCode.length).toBeGreaterThan(0);
      expect(part.fullDescription.length).toBeGreaterThan(0);
    }
  });

  it('parses both 14-column and 16-column attached CSVs identically across all 500 rows', () => {
    const csv1 = readFileSync(
      resolve(process.cwd(), 'public/assets/aistudio/00000259_31a2eb47.csv'),
      'utf8',
    );
    const csv2 = readFileSync(
      resolve(process.cwd(), 'public/assets/aistudio/00000259-1_0ff8fdb5.csv'),
      'utf8',
    );

    const res1 = parseEquipmentPartsCsv(csv1, { equipmentMake: 'KOMATSU', equipmentModel: 'WA500' });
    const res2 = parseEquipmentPartsCsv(csv2, { equipmentMake: 'KOMATSU', equipmentModel: 'WA500' });

    expect(res1.items).toHaveLength(500);
    expect(res2.items).toHaveLength(500);

    const map2 = new Map(res2.items.map((item) => [item.itemCode, item]));
    for (const item1 of res1.items) {
      const item2 = map2.get(item1.itemCode);
      expect(item2).toBeDefined();
      expect(item1.partNumber).toBe(item2?.partNumber);
    }
  });

  it('extracts clean exact OEM part numbers without leaked brand prefixes or fleet codes', () => {
    expect(byItemCode.get('72972')?.partNumber).toBe('723-45-12102');
    expect(byItemCode.get('F62893')?.partNumber).toBe('7823-34-3007');
    expect(byItemCode.get('F53923')?.partNumber).toBe('9B015930');
    expect(byItemCode.get('F85736')?.partNumber).toBe('07.0712.0025');
    expect(byItemCode.get('F85555')?.partNumber).toBe('3B287930');
    expect(byItemCode.get('F81291')?.partNumber).toBe('7823-65-6001');
    expect(byItemCode.get('F58485')?.partNumber).toBe('07012-00095');
    expect(byItemCode.get('F25172')?.partNumber).toBe('SYG2-1000LI-A');

    // Supersession / alternate PN preservation
    const pn71652 = byItemCode.get('71652');
    expect(pn71652?.partNumber).toBe('425-06-33671');
    expect(pn71652?.alternatePartNumbers).toContain('425-06-33670');

    // Kits and hardware specs must not leak model names or fleet refs as OEM partNumber
    expect(byItemCode.get('WA500250+')?.partNumber).toBe('');
    expect(byItemCode.get('45926')?.partNumber).toBe('');
    expect(byItemCode.get('114911')?.partNumber).toBe('');
  });

  it('ranks exact OEM part number, alternate PN, item code, and normalized lookups cleanly', () => {
    const records = buildLocalKomatsuWa500Records();

    const byPn = lookupEquipmentParts(records, '723-45-12102');
    expect(byPn[0]?.matchKind).toBe('EXACT_PART_NUMBER');
    expect(byPn[0]?.part.itemCode).toBe('72972');

    const byNormalized = lookupEquipmentParts(records, '7234512102');
    expect(normalizeLookupCode('7234512102')).toBe('7234512102');
    expect(byNormalized[0]?.matchKind).toBe('NORMALIZED_CODE');
    expect(byNormalized[0]?.part.itemCode).toBe('72972');

    const byAlt = lookupEquipmentParts(records, '425-06-33670');
    expect(byAlt[0]?.matchKind).toBe('EXACT_ALTERNATE_PN');
    expect(byAlt[0]?.part.itemCode).toBe('71652');

    const byCode = lookupEquipmentParts(records, 'F85736');
    expect(byCode[0]?.matchKind).toBe('EXACT_ITEM_CODE');
    expect(byCode[0]?.part.partNumber).toBe('07.0712.0025');
  });

  it('produces valid Firestore-safe document IDs and sanitized records', () => {
    const sanitized = sanitizeEquipmentPartInput({
      ...KOMATSU_WA500_PARTS[0],
      alternatePartNumbers: [KOMATSU_WA500_PARTS[0].partNumber, 'ALT-001', 'ALT-001'],
    });
    expect(sanitized.alternatePartNumbers).toEqual(['ALT-001']);
    const id = makeDeterministicEquipmentPartId(sanitized);
    expect(id).toMatch(/^eqp_KOMATSU_WA500_/);
    expect(id.length).toBeLessThanOrEqual(128);
  });

  it('provides categorized 250/500/1000/2000 HR service kits linked to ERP catalogue codes', () => {
    const records = buildLocalKomatsuWa500Records();
    const wa500Kits = EQUIPMENT_SERVICE_KITS.filter((k) => k.series.startsWith('WA500'));
    expect(wa500Kits).toHaveLength(8);
    expect(EQUIPMENT_SERVICE_KITS.length).toBeGreaterThanOrEqual(16);

    const wa500_500hr = records.find((r) => r.itemCode === 'WA500500+');
    expect(wa500_500hr).toBeDefined();
    const spec = findServiceKitSpecForPart(wa500_500hr!);
    expect(spec?.kitItemCode).toBe('WA500500+');
    expect(spec?.intervalHours).toBe(500);

    const resolved = resolveServiceKitItems(spec!, records);
    expect(resolved.length).toBeGreaterThanOrEqual(5);
    const fuelMain = resolved.find((i) => i.partNumber === '600-311-3510');
    expect(fuelMain?.matchedPart?.itemCode).toBe('F23391');

    const wa6_2000 = EQUIPMENT_SERVICE_KITS.find(
      (k) => k.series === 'WA500-6' && k.intervalHours === 2000,
    );
    expect(wa6_2000).toBeDefined();
    const resolved2000 = resolveServiceKitItems(wa6_2000!, records);
    expect(resolved2000.some((i) => i.category === 'Air & Cab Filtration')).toBe(true);
    expect(resolved2000.some((i) => i.category === 'Hydraulics & Breathers')).toBe(true);
    expect(resolved2000.some((i) => i.category === 'Transmission & Axle')).toBe(true);
    expect(resolved2000.every((i) => i.partNumber.trim().length > 0)).toBe(true);
  });
});
