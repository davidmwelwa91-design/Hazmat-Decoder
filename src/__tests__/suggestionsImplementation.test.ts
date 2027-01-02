import { describe, expect, it } from 'vitest';
import {
  AFTERMARKET_FILTER_CROSS_REFS,
  findAftermarketCodeMatch,
  findAftermarketCrossRefs,
} from '../data/aftermarketFilterCrossRefs';
import {
  FLEET_EQUIPMENT_PARTS,
  mergeWithFleetEquipmentParts,
} from '../data/fleetEquipmentParts';
import { EQUIPMENT_SERVICE_KITS } from '../data/equipmentServiceKits';
import { lookupEquipmentParts } from '../lib/equipmentPartExtractor';
import { buildLocalKomatsuWa500Records } from '../lib/services/equipmentPartsService';
import { encodeCode128B } from '../lib/barcode';
import {
  calculateQuoteSubtotal,
  mergeQuoteLineItems,
  QuoteLineItem,
} from '../types/quote';

describe('Aftermarket filter cross-references & fleet equipment expansion', () => {
  it('resolves Donaldson, Fleetguard, and Baldwin codes to OEM filter references', () => {
    expect(AFTERMARKET_FILTER_CROSS_REFS.length).toBeGreaterThanOrEqual(10);

    const p550520 = findAftermarketCodeMatch('P550520');
    expect(p550520?.ref.oemPartNumber).toBe('600-211-1340');

    const lf9009 = findAftermarketCodeMatch('lf9009');
    expect(lf9009?.ref.oemPartNumber).toBe('600-211-1340');

    const p551808 = findAftermarketCodeMatch('P551808');
    expect(p551808?.ref.oemPartNumber).toBe('1R-1808');

    const catRefs = findAftermarketCrossRefs('1R-1808');
    expect(catRefs).not.toBeNull();
    expect(catRefs?.donaldson).toBe('P551808');
  });

  it('merges CAT 980, CAT 336, Hitachi ZX470, and Volvo L220 without duplicate keys', () => {
    const wa500 = buildLocalKomatsuWa500Records();
    const merged = mergeWithFleetEquipmentParts(wa500);

    expect(merged.length).toBeGreaterThan(wa500.length);
    const mergedAgain = mergeWithFleetEquipmentParts(merged);
    expect(mergedAgain.length).toBe(merged.length);

    const makesModels = new Set(merged.map((p) => `${p.equipmentMake}|${p.equipmentModel}`));
    expect(makesModels.has('KOMATSU|WA500')).toBe(true);
    expect(makesModels.has('CATERPILLAR|980')).toBe(true);
    expect(makesModels.has('CATERPILLAR|336')).toBe(true);
    expect(makesModels.has('HITACHI|ZX470')).toBe(true);
    expect(makesModels.has('VOLVO|L220')).toBe(true);
    expect(FLEET_EQUIPMENT_PARTS.length).toBeGreaterThanOrEqual(12);

    const kitMakes = new Set(EQUIPMENT_SERVICE_KITS.map((k) => k.equipmentMake));
    expect(kitMakes.has('KOMATSU')).toBe(true);
    expect(kitMakes.has('CATERPILLAR')).toBe(true);
    expect(kitMakes.has('HITACHI')).toBe(true);
    expect(kitMakes.has('VOLVO')).toBe(true);
  });

  it('matches equipment parts by aftermarket filter codes via lookupEquipmentParts', () => {
    const merged = mergeWithFleetEquipmentParts(buildLocalKomatsuWa500Records());

    const waHit = lookupEquipmentParts(merged, 'P551313');
    expect(waHit.length).toBeGreaterThan(0);
    expect(waHit[0].matchKind).toBe('AFTERMARKET_CROSS_REF');
    expect(waHit[0].part.partNumber).toBe('600-311-3510');

    const catHit = lookupEquipmentParts(merged, 'P551808');
    expect(catHit.length).toBeGreaterThan(0);
    expect(catHit[0].matchKind).toBe('AFTERMARKET_CROSS_REF');
    expect(catHit[0].part.partNumber).toBe('1R-1808');
  });
});

describe('Code128B barcode encoder', () => {
  it('encodes alphanumeric part numbers with valid module bounds and checksum stop symbol', () => {
    const encoded = encodeCode128B('1R-1808');
    expect(encoded.normalizedText).toBe('1R-1808');
    expect(encoded.bars.length).toBeGreaterThan(10);
    // Start (11) + 7 chars (77) + checksum (11) + Stop (13) = 112 modules
    expect(encoded.totalModules).toBe(112);
    for (const bar of encoded.bars) {
      expect(bar.x).toBeGreaterThanOrEqual(0);
      expect(bar.width).toBeGreaterThanOrEqual(1);
      expect(bar.width).toBeLessThanOrEqual(4);
      expect(bar.x + bar.width).toBeLessThanOrEqual(encoded.totalModules);
    }
  });
});

describe('Quote / RFQ draft helpers', () => {
  it('merges duplicate line items by accumulating quantities and preserves subtotal', () => {
    const firstBatch: Array<Omit<QuoteLineItem, 'id'>> = [
      {
        source: 'equipment',
        itemCode: 'CAT-1R1808',
        partNumber: '1R-1808',
        supplierCode: '',
        description: 'Engine Oil Filter',
        brand: 'CATERPILLAR',
        category: 'Filters & Service Kits',
        qty: 2,
        unit: 'EA',
        unitPrice: 25.5,
      },
      {
        source: 'catalogue',
        itemCode: 'J-08',
        partNumber: 'G25170-0808',
        supplierCode: 'SUP-08',
        description: 'JIC Female Swivel',
        brand: 'Gates',
        category: 'Hydraulic fittings and adapters',
        qty: 4,
        unit: 'EA',
        unitPrice: null,
      },
    ];

    const initial = mergeQuoteLineItems([], firstBatch);
    expect(initial).toHaveLength(2);
    expect(calculateQuoteSubtotal(initial)).toBeCloseTo(51.0, 2);

    const updated = mergeQuoteLineItems(initial, [
      {
        ...firstBatch[0],
        qty: 3,
      },
    ]);
    expect(updated).toHaveLength(2);
    const oilLine = updated.find((i) => i.partNumber === '1R-1808');
    expect(oilLine?.qty).toBe(5);
    expect(calculateQuoteSubtotal(updated)).toBeCloseTo(127.5, 2);
  });
});
