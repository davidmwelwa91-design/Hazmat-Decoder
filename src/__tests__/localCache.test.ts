import { describe, expect, it } from 'vitest';
import {
  applyFittingDeleteToSnapshot,
  applyFittingPatchToSnapshot,
  applyHazmatPriceDeleteToSnapshot,
  applyHazmatPricePatchToSnapshot,
  CACHE_VERSION,
  CachedWorkspaceSnapshot,
  computeMaxUpdatedAtMs,
  extractTimestampMillis,
  mergeRecordsById,
} from '../lib/localCache';
import { decideCollectionSyncAction } from '../lib/services/workspaceReconcile';
import type { FittingRecord, HazmatPriceRecord } from '../types/fitting';

function makeSnapshot(): CachedWorkspaceSnapshot {
  const fitting1: FittingRecord = {
    id: 'fit-1',
    jachrisCode: 'JICF0808',
    regularCode: '',
    category: 'JIC',
    description: '1/2" Female JIC',
    size: '-08 (1/2")',
    angle: 'Straight',
    hoseType: '',
    gatesCode: '',
    supplierItemCode: 'JICF0808',
    threadType: 'JIC 37°',
    connectionType: 'Female Swivel',
    technicalNotes: '',
    isSample: false,
    createdBy: 'uid-1',
    createdAt: 1000,
    updatedAt: 2000,
  };

  const price1: HazmatPriceRecord = {
    id: 'price-1',
    hazmatCode: 'JICF0808',
    compactCode: 'JICF0808',
    description: '1/2" Female JIC',
    unitPrice: 12.5,
    currency: 'USD',
    uom: 'EA',
    notes: '',
    updatedBy: 'uid-1',
    createdAt: 1000,
    updatedAt: 2000,
  };

  return {
    version: CACHE_VERSION,
    syncedAt: 2000,
    source: 'firestore',
    catalogue: [fitting1],
    hazmatStock: [],
    gatesReferences: [],
    stockItems: [],
    hazmatPrices: [price1],
    fastMoverSettings: {
      id: 'global',
      hoseThreshold: 10,
      fittingComponentThreshold: 15,
      consumablesThreshold: 25,
      consumablesEnabled: true,
      unclassifiedEnabled: false,
      categoryRuleOverrides: {},
      updatedBy: 'uid-1',
    },
    stats: {
      totalCodes: 1,
      missingRegularCode: 1,
      missingSupplierCode: 0,
      addedThisWeek: 0,
      sampleCount: 0,
    },
    watermarks: {
      fittings: { count: 1, maxUpdatedAtMs: 2000 },
      stockItems: { count: 0, maxUpdatedAtMs: 0 },
      hazmatStock: { count: 0, maxUpdatedAtMs: 0 },
      gatesReferencesCount: 0,
      hazmatPrices: { count: 1, maxUpdatedAtMs: 2000 },
    },
  };
}

describe('localCache timestamp & merge helpers', () => {
  it('extracts milliseconds from numbers, Firestore-like timestamps, and seconds/nanoseconds objects', () => {
    expect(extractTimestampMillis(null)).toBe(0);
    expect(extractTimestampMillis(1700000000000)).toBe(1700000000000);
    expect(extractTimestampMillis({ toMillis: () => 5555 })).toBe(5555);
    expect(extractTimestampMillis({ seconds: 10, nanoseconds: 250_000_000 })).toBe(10250);
  });

  it('computes max updatedAt across collections and merges delta updates by id', () => {
    expect(
      computeMaxUpdatedAtMs([
        { createdAt: 1000 },
        { updatedAt: { seconds: 5, nanoseconds: 0 } },
        { updatedAt: 4500 },
      ])
    ).toBe(5000);

    const existing = [
      { id: 'a', val: 1 },
      { id: 'b', val: 2 },
    ];
    const merged = mergeRecordsById(existing, [
      { id: 'b', val: 20 },
      { id: 'c', val: 30 },
    ]);
    expect(merged).toEqual([
      { id: 'a', val: 1 },
      { id: 'b', val: 20 },
      { id: 'c', val: 30 },
    ]);
  });
});

describe('targeted cache patching (fittings & hazmatPrices)', () => {
  it('patches and deletes a single fitting while keeping stats and watermarks in sync', () => {
    const snap = makeSnapshot();
    const added: FittingRecord = {
      ...snap.catalogue[0],
      id: 'fit-2',
      jachrisCode: 'BSPF0808',
      regularCode: 'REG-08',
      supplierItemCode: '',
      createdAt: Date.now(),
      updatedAt: 9000,
    };

    const afterAdd = applyFittingPatchToSnapshot(snap, added, 9500);
    expect(afterAdd.catalogue).toHaveLength(2);
    expect(afterAdd.stats.totalCodes).toBe(2);
    expect(afterAdd.stats.missingRegularCode).toBe(1);
    expect(afterAdd.stats.missingSupplierCode).toBe(1);
    expect(afterAdd.watermarks?.fittings).toEqual({ count: 2, maxUpdatedAtMs: 9000 });

    const afterDelete = applyFittingDeleteToSnapshot(afterAdd, 'fit-1', 10000);
    expect(afterDelete.catalogue.map((f) => f.id)).toEqual(['fit-2']);
    expect(afterDelete.stats.totalCodes).toBe(1);
    expect(afterDelete.watermarks?.fittings.count).toBe(1);
  });

  it('patches, sorts, and deletes hazmatPrices while preserving watermarks', () => {
    const snap = makeSnapshot();
    const secondPrice: HazmatPriceRecord = {
      id: 'price-2',
      hazmatCode: 'BSPF0404',
      compactCode: 'BSPF0404',
      description: '1/4" Female BSPP',
      unitPrice: 8.75,
      currency: 'ZMW',
      uom: 'EA',
      notes: '',
      updatedBy: 'uid-1',
      updatedAt: 5000,
    };

    const afterPatch = applyHazmatPricePatchToSnapshot(snap, secondPrice, 5100);
    expect(afterPatch.hazmatPrices?.map((p) => p.hazmatCode)).toEqual(['BSPF0404', 'JICF0808']);
    expect(afterPatch.watermarks?.hazmatPrices).toEqual({ count: 2, maxUpdatedAtMs: 5000 });

    const afterDelete = applyHazmatPriceDeleteToSnapshot(afterPatch, 'price-2', 5200);
    expect(afterDelete.hazmatPrices?.map((p) => p.id)).toEqual(['price-1']);
    expect(afterDelete.watermarks?.hazmatPrices?.count).toBe(1);
  });
});

describe('decideCollectionSyncAction', () => {
  it('chooses unchanged, clear, delta, or full based on count and updatedAt watermarks', () => {
    expect(decideCollectionSyncAction(0, 0, { count: 0, maxUpdatedAtMs: 0 })).toBe('unchanged');
    expect(decideCollectionSyncAction(5, 1000, { count: 0, maxUpdatedAtMs: 0 })).toBe('clear');
    expect(decideCollectionSyncAction(0, 0, { count: 5, maxUpdatedAtMs: 1000 })).toBe('full');
    expect(decideCollectionSyncAction(5, 2000, { count: 5, maxUpdatedAtMs: 2000 })).toBe('unchanged');
    expect(decideCollectionSyncAction(5, 2000, { count: 7, maxUpdatedAtMs: 3000 })).toBe('delta');
    expect(decideCollectionSyncAction(6, 2000, { count: 5, maxUpdatedAtMs: 3000 })).toBe('full');
  });
});
