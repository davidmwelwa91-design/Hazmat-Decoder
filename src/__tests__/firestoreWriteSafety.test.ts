import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import {
  isFirestoreTimestampInstance,
  isValidFirestoreDocId,
  LIMITS,
  makeDeterministicFittingId,
  planBulkFittingOperations,
  sanitizeFittingInput,
} from '../lib/services/catalogueCore';
import {
  ALLOWED_STOCK_ITEM_KEYS,
  canSafelyUpdateExistingFittingDoc,
  canSafelyUpdateExistingStockDoc,
  isPermissionDeniedError,
  runSerializedStockSync,
  sanitizeStockItemInput,
} from '../lib/firestoreService';
import { reconcileCollectionWithCloud } from '../lib/services/workspaceReconcile';
import {
  ALLOWED_FLAGGED_ITEM_KEYS,
  FLAGGED_LIMITS,
  makeFlaggedLogId,
  sanitizeFlaggedItemInput,
} from '../lib/services/flaggedItemsService';
import { buildStockImportPreview, parseHazmatStockCsvText, parseStockCsvText } from '../lib/spreadsheet';
import { buildHazmatMasterList, createHazmatIndex } from '../lib/hazmatMatcher';
import { DEFAULT_FAST_MOVER_SETTINGS } from '../lib/stockClassifier';
import { FittingInput, FittingRecord, StockItemInput } from '../types/fitting';

function makeExistingRecord(overrides: Partial<FittingRecord>): FittingRecord {
  const base: FittingInput = {
    jachrisCode: '',
    regularCode: '',
    category: 'JIC',
    description: 'Test hydraulic fitting',
    size: '1/2" (-8)',
    angle: 'Straight',
    hoseType: '',
    gatesCode: '',
    supplierItemCode: '',
    threadType: 'JIC 37° Flare',
    connectionType: 'Female Swivel',
    technicalNotes: '',
    isSample: false,
    ...overrides,
  };
  const id =
    overrides.id ||
    makeDeterministicFittingId({
      jachrisCode: base.jachrisCode,
      regularCode: base.regularCode,
      gatesCode: base.gatesCode,
      supplierItemCode: base.supplierItemCode,
      stockItemCode: base.stockItemCode,
    });
  return {
    id,
    ...base,
    createdBy: 'test-admin',
  };
}

describe('Firestore write safety & deterministic ID collision guards', () => {
  it('never emits batch.set for an existing document ID even when dedup keys differ', () => {
    const existing = makeExistingRecord({
      jachrisCode: '',
      gatesCode: '',
      regularCode: 'G14S',
      supplierItemCode: 'HAZ-G14S',
    });
    // Incoming row lacks supplierItemCode, so makeFittingDedupKey differs (C:||G14S|| vs C:||G14S|HAZG14S|),
    // wait: if supplierItemCode is blank, makeDeterministicFittingId differs too UNLESS the existing doc
    // originally shared the same deterministic ID (e.g. from pre-enrichment creation).
    const preEnrichedId = makeDeterministicFittingId({
      jachrisCode: '',
      regularCode: 'G14S',
      gatesCode: '',
      supplierItemCode: '',
    });
    const enrichedExistingWithSameId: FittingRecord = {
      ...existing,
      id: preEnrichedId,
      supplierItemCode: 'HAZ-G14S',
      brand: 'Parker',
    };

    const incoming: FittingInput = {
      jachrisCode: '',
      regularCode: 'G14S',
      category: 'BSP / BSPP / BSPT',
      description: '1/4" BSPP Swivel Female',
      size: '1/4" (-4)',
      angle: 'Straight',
      hoseType: '',
      gatesCode: '',
      supplierItemCode: '',
      threadType: 'BSPP',
      connectionType: 'Female Swivel',
      technicalNotes: '',
      isSample: false,
    };

    const skipPlan = planBulkFittingOperations([incoming], 'skip-duplicates', [enrichedExistingWithSameId]);
    expect(skipPlan.operations).toHaveLength(0);
    expect(skipPlan.summary.inserted).toBe(0);
    expect(skipPlan.summary.skipped).toBe(1);

    const updatePlan = planBulkFittingOperations([incoming], 'update-duplicates', [enrichedExistingWithSameId]);
    expect(updatePlan.operations).toHaveLength(1);
    expect(updatePlan.operations[0].type).toBe('update');
    expect(updatePlan.operations[0].id).toBe(preEnrichedId);
    expect(updatePlan.summary.inserted).toBe(0);
    expect(updatePlan.summary.updated).toBe(1);
  });

  it('guards cross-bundle colliding deterministic fitting IDs against duplicate batch writes', () => {
    const collidingInputs: FittingInput[] = [
      {
        jachrisCode: '',
        regularCode: 'CJXMSFSMR12L10',
        category: 'DIN',
        description: 'DIN Heavy/Light Male Stud',
        size: '-10',
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: 'G12L',
        threadType: 'Metric DIN',
        connectionType: 'Male',
        technicalNotes: '',
        isSample: false,
      },
      {
        jachrisCode: '',
        regularCode: '8T-4983',
        category: 'CAT / OEM',
        description: 'CAT O-Ring Face Seal Fitting',
        size: '-12',
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: '',
        threadType: 'ORFS',
        connectionType: 'Male',
        technicalNotes: '',
        isSample: false,
      },
      {
        jachrisCode: '',
        regularCode: 'A562409-1616',
        category: 'Adapter / plug',
        description: 'Mining / OEM Adapter',
        size: '-16',
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: '',
        threadType: '',
        connectionType: '',
        technicalNotes: '',
        isSample: false,
      },
      {
        jachrisCode: '',
        regularCode: '5TB-48-32',
        category: 'Adapter / plug',
        description: 'Mining / OEM Adapter',
        size: '-32',
        angle: 'Straight',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: '',
        threadType: '',
        connectionType: '',
        technicalNotes: '',
        isSample: false,
      },
      {
        jachrisCode: '',
        regularCode: 'CPXP2020FP90L180',
        category: 'SAE flange (C62)',
        description: 'Flange 90 deg Long',
        size: '-20',
        angle: '90°',
        hoseType: '',
        gatesCode: '',
        supplierItemCode: '',
        threadType: 'SAE Code 62',
        connectionType: 'Flange',
        technicalNotes: '',
        isSample: false,
      },
    ];

    const existingRecords = collidingInputs.map((item) => makeExistingRecord(item));
    const reimportRows = collidingInputs.map((item, idx) => ({
      ...item,
      // Even if a later bundle supplies whitespace variants or sample docs with same deterministic ID:
      regularCode: ` ${item.regularCode} `,
      isSample: idx % 2 === 1,
    }));

    const plan = planBulkFittingOperations(reimportRows, 'skip-duplicates', existingRecords);
    expect(plan.operations.filter((o) => o.type === 'set')).toHaveLength(0);
    expect(plan.summary.skipped).toBe(collidingInputs.length);

    // Also test intra-batch collision with whitespace/punctuation variants hashing to different dedup keys or same doc id
    const duplicateBatchPlan = planBulkFittingOperations(
      [collidingInputs[0], { ...collidingInputs[0], description: 'Updated desc' }],
      'update-duplicates',
      []
    );
    const seenIds = new Set<string>();
    for (const op of duplicateBatchPlan.operations) {
      expect(seenIds.has(op.id)).toBe(false);
      seenIds.add(op.id);
      expect(op.id.length).toBeLessThanOrEqual(LIMITS.id);
      expect(op.id).toMatch(/^[a-zA-Z0-9_-]+$/);
    }
  });

  it('links stock import rows to existing catalogue entries via stockItemCode', () => {
    const existingFitting = makeExistingRecord({
      id: 'fit_CUSTOM_STOCK_LINK_1',
      jachrisCode: '',
      regularCode: 'CUSTOM-UNUSUAL-REG',
      stockItemCode: 'MIN-998877',
    });

    const preview = buildStockImportPreview(
      'test_stock.csv',
      [
        {
          rowNumber: 2,
          itemCode: 'MIN-998877',
          description: 'HYD HOSE FITTING 1/2" JIC FEM 90',
          apn: '',
          uomCode: 'EA',
          itemTypeCode: 'S',
          movementTypeCode: 'F',
          buyerCode: '01',
          brand: 'Gates',
          conditionCode: 'N',
          warehouseCode: 'MAIN',
          avgMonthlyDemand: 10,
          averageCost: 12.5,
          binLocation: 'A1',
          bulkLocation: '',
          minStock: 4,
          maxStock: 20,
          qtyOnHand: 8,
          missingFields: [],
          rawWarnings: [],
        },
      ],
      [],
      [existingFitting],
      DEFAULT_FAST_MOVER_SETTINGS
    );

    expect(preview.previewItems).toHaveLength(1);
    expect(preview.previewItems[0].record.fittingId).toBe('fit_CUSTOM_STOCK_LINK_1');
  });

  it('enforces firestore.rules string and ID bounds in sanitizeFittingInput', () => {
    const sanitized = sanitizeFittingInput({
      jachrisCode: 'J'.repeat(200),
      regularCode: 'R'.repeat(200),
      gatesCode: 'G'.repeat(200),
      supplierItemCode: 'S'.repeat(200),
      description: 'D'.repeat(800),
      technicalNotes: 'N'.repeat(2000),
      category: 'C'.repeat(120),
      size: 'Z'.repeat(100),
      angle: 'A'.repeat(100),
      hoseType: 'H'.repeat(120),
      threadType: 'T'.repeat(120),
      connectionType: 'K'.repeat(120),
      stockItemCode: 'K'.repeat(200),
      brand: 'Fluiconnecto',
      qtyOnHand: Number.NaN,
      avgMonthlyDemand: Number.POSITIVE_INFINITY,
    });

    expect(sanitized.jachrisCode.length).toBeLessThanOrEqual(LIMITS.jachrisCode);
    expect(sanitized.regularCode.length).toBeLessThanOrEqual(LIMITS.regularCode);
    expect(sanitized.gatesCode.length).toBeLessThanOrEqual(LIMITS.gatesCode);
    expect(sanitized.supplierItemCode.length).toBeLessThanOrEqual(LIMITS.supplierItemCode);
    expect(sanitized.description.length).toBeLessThanOrEqual(LIMITS.description);
    expect(sanitized.technicalNotes.length).toBeLessThanOrEqual(LIMITS.technicalNotes);
    expect(sanitized.qtyOnHand).toBe(0);
    expect(sanitized.avgMonthlyDemand).toBe(0);
  });

  it('produces complete firestore.rules-compliant stockItems payloads from dirty/legacy input', () => {
    const dirtyLegacy = {
      itemCode: 'HHW-001',
      description: 'X'.repeat(700),
      apn: null,
      uomCode: undefined,
      itemTypeCode: '',
      movementTypeCode: '',
      buyerCode: '',
      brand: 'GATES',
      conditionCode: '',
      warehouseCode: '',
      avgMonthlyDemand: Number.NaN,
      averageCost: Number.POSITIVE_INFINITY,
      binLocation: '',
      bulkLocation: '',
      minStock: 0,
      maxStock: 0,
      qtyOnHand: 5,
      mainCategory: 'LegacyUnknownCategory',
      subcategory: '',
      classificationConfidence: 'INVALID',
      categoryOverridden: 0,
      requiresReview: 1,
      reviewReason: 'R'.repeat(450),
      hasMissingInfo: null,
      missingFields: 'not-an-array',
      fastMoverStatus: 'UNKNOWN',
      stockAlertStatus: 'WEIRD',
      recommendedReplenishment: Number.NaN,
      jachrisCode: '',
      regularCode: '',
      gatesCode: '',
      supplierItemCode: '',
      fittingId: '',
      size: '',
      angle: '',
      hoseType: '',
      threadType: '',
      connectionType: '',
      importBatchId: '',
    } as unknown as StockItemInput;

    const sanitized = sanitizeStockItemInput(dirtyLegacy);
    const fullKeys = new Set([...Object.keys(sanitized), 'id', 'createdBy', 'createdAt', 'updatedAt']);

    expect(fullKeys.size).toBe(ALLOWED_STOCK_ITEM_KEYS.size);
    for (const k of ALLOWED_STOCK_ITEM_KEYS) {
      expect(fullKeys.has(k)).toBe(true);
    }

    expect(sanitized.description.length).toBe(500);
    expect(sanitized.reviewReason.length).toBe(300);
    expect(sanitized.avgMonthlyDemand).toBe(0);
    expect(sanitized.averageCost).toBe(0);
    expect(sanitized.mainCategory).toBe('Unclassified');
    expect(sanitized.subcategory).toBe('Unclassified');
    expect(sanitized.classificationConfidence).toBe('LOW');
    expect(sanitized.fastMoverStatus).toBe('NON-FAST MOVER');
    expect(sanitized.stockAlertStatus).toBe('NO MIN');
    expect(sanitized.recommendedReplenishment).toBeNull();
    expect(sanitized.missingFields).toEqual([]);
    expect(sanitized.importBatchId).toBe('batch_manual');
    expect(typeof sanitized.categoryOverridden).toBe('boolean');
    expect(typeof sanitized.requiresReview).toBe('boolean');
    expect(typeof sanitized.hasMissingInfo).toBe('boolean');
  });

  it('guards stockItems and fittings updates against missing or plain-map timestamps, mismatched IDs, or legacy extra keys', () => {
    const validRawStock = {
      id: 'stk_HHW_123',
      createdBy: 'zKpLiHsACFWHdl6r9lNLR1CGYZF2',
      createdAt: Timestamp.fromMillis(1700000000000),
      itemCode: 'HHW-123',
    };
    expect(isFirestoreTimestampInstance(validRawStock.createdAt)).toBe(true);
    expect(isFirestoreTimestampInstance({ seconds: 1700000000, nanoseconds: 0 })).toBe(false);
    expect(isFirestoreTimestampInstance({ toMillis: () => 1700000000000 })).toBe(false);

    expect(canSafelyUpdateExistingStockDoc('stk_HHW_123', validRawStock)).toBe(true);
    expect(
      canSafelyUpdateExistingStockDoc('stk_HHW_123', {
        ...validRawStock,
        createdAt: { seconds: 1700000000, nanoseconds: 0 },
      })
    ).toBe(false);
    expect(canSafelyUpdateExistingStockDoc('stk_OTHER', validRawStock)).toBe(false);
    expect(
      canSafelyUpdateExistingStockDoc('stk_HHW_123', {
        ...validRawStock,
        createdBy: 'david@gmail.com',
      })
    ).toBe(false);
    expect(
      canSafelyUpdateExistingStockDoc('stk_HHW_123', {
        ...validRawStock,
        createdAt: null,
      })
    ).toBe(false);
    expect(
      canSafelyUpdateExistingStockDoc('stk_HHW_123', {
        ...validRawStock,
        legacyExtraCol: 'ghost',
      })
    ).toBe(false);
    expect(canSafelyUpdateExistingStockDoc('bad$id', { ...validRawStock, id: 'bad$id' })).toBe(
      false
    );

    const validRawFitting = {
      id: 'fit_12GS_abc',
      createdBy: 'zKpLiHsACFWHdl6r9lNLR1CGYZF2',
      createdAt: Timestamp.fromMillis(1700000000000),
      gatesCode: '12GS',
    };
    expect(canSafelyUpdateExistingFittingDoc('fit_12GS_abc', validRawFitting)).toBe(true);
    expect(
      canSafelyUpdateExistingFittingDoc('fit_12GS_abc', {
        ...validRawFitting,
        createdAt: { seconds: 1700000000, nanoseconds: 0 },
      })
    ).toBe(false);
    expect(
      canSafelyUpdateExistingFittingDoc('fit_12GS_abc', {
        ...validRawFitting,
        extraLegacyField: true,
      })
    ).toBe(false);
  });

  it('preserves cached stockItems when cloudWatermark is null instead of wiping cache to empty', async () => {
    const cached = [{ id: 'stk_1', itemCode: 'HHW-001' }];
    let fullFetcherCalled = false;
    const res = await reconcileCollectionWithCloud({
      path: 'stockItems',
      cachedItems: cached,
      cloudWatermark: null,
      fullFetcher: async () => {
        fullFetcherCalled = true;
        return [];
      },
    });
    expect(fullFetcherCalled).toBe(false);
    expect(res.changed).toBe(false);
    expect(res.mode).toBe('unchanged');
    expect(res.items).toEqual(cached);

    const emptyRes = await reconcileCollectionWithCloud({
      path: 'stockItems',
      cachedItems: [],
      cloudWatermark: null,
      fullFetcher: async () => [{ id: 'stk_2', itemCode: 'HHW-002' }],
    });
    expect(emptyRes.changed).toBe(true);
    expect(emptyRes.mode).toBe('full');
    expect(emptyRes.items).toHaveLength(1);
  });

  it('produces firestore.rules-compliant flaggedItems payloads and valid log IDs', () => {
    const id = makeFlaggedLogId('32GS1F-2 FERRULE: NO-SKIVE');
    expect(id).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(id.length).toBeLessThanOrEqual(FLAGGED_LIMITS.id);

    const clean = sanitizeFlaggedItemInput(
      {
        rawInput: 'R'.repeat(700),
        normalizedCode: 'c'.repeat(200),
        source: 'UNKNOWN_SRC' as never,
        flagType: 'BOGUS_TYPE' as never,
        severity: 'EXTREME' as never,
        reason: 'X'.repeat(600),
        detectedSummary: 'S'.repeat(600),
        suggestedHazmatCode: 'd220000-32ns'.repeat(20),
        matchedFittingId: 'fit_123',
      },
      {
        uid: 'user-uid-123',
        email: 'tech@hazmat.test',
      }
    );

    const fullKeys = new Set([...Object.keys(clean), 'id', 'createdAt', 'updatedAt']);
    expect(fullKeys.size).toBe(ALLOWED_FLAGGED_ITEM_KEYS.size);
    for (const k of ALLOWED_FLAGGED_ITEM_KEYS) {
      expect(fullKeys.has(k)).toBe(true);
    }

    expect(clean.rawInput.length).toBe(FLAGGED_LIMITS.rawInput);
    expect(clean.normalizedCode.length).toBe(FLAGGED_LIMITS.normalizedCode);
    expect(clean.reason.length).toBe(FLAGGED_LIMITS.reason);
    expect(clean.status).toBe('OPEN');
    expect(clean.investigationNotes).toBe('');
    expect(clean.resolvedHazmatCode).toBe('');
    expect(clean.resolvedCatalogueCode).toBe('');
    expect(clean.resolvedBy).toBe('');
    expect(clean.resolvedAt).toBeNull();
    expect(clean.reportedBy).toBe('user-uid-123');
    expect(clean.reportedByEmail).toBe('tech@hazmat.test');
    expect(clean.source).toBe('SINGLE_DECODE');
    expect(clean.flagType).toBe('NOT_FOUND');
    expect(clean.severity).toBe('MEDIUM');
  });

  it('produces 100% firestore.rules isValidStockItem-compliant payloads across all Mining stock CSV rows', () => {
    const miningCsv = fs.readFileSync(
      path.resolve(process.cwd(), 'public/assets/aistudio/Mining_stock_list_Copy_ee17edec.csv'),
      'utf8'
    );
    const stockCsv = fs.readFileSync(
      path.resolve(process.cwd(), 'public/assets/aistudio/STOCK_d02281dd'),
      'utf8'
    );
    const parsed = parseStockCsvText(miningCsv);
    const hazmatIdx = createHazmatIndex(buildHazmatMasterList(parseHazmatStockCsvText(stockCsv)));
    const preview = buildStockImportPreview(
      'Mining stock list Copy.xlsx',
      parsed.rows,
      [],
      [],
      DEFAULT_FAST_MOVER_SETTINGS,
      undefined,
      hazmatIdx
    );

    const seenDocIds = new Set<string>();
    for (const op of preview.previewItems) {
      expect(isValidFirestoreDocId(op.docId)).toBe(true);
      expect(seenDocIds.has(op.docId)).toBe(false);
      seenDocIds.add(op.docId);

      const s = sanitizeStockItemInput(op.record);
      const fullKeys = new Set([...Object.keys(s), 'id', 'createdBy', 'createdAt', 'updatedAt']);
      expect(fullKeys.size).toBe(ALLOWED_STOCK_ITEM_KEYS.size);
      for (const k of ALLOWED_STOCK_ITEM_KEYS) {
        expect(fullKeys.has(k)).toBe(true);
      }

      expect(s.itemCode.length).toBeLessThanOrEqual(120);
      expect(s.description.length).toBeLessThanOrEqual(500);
      expect(s.apn.length).toBeLessThanOrEqual(120);
      expect(s.uomCode.length).toBeLessThanOrEqual(40);
      expect(s.itemTypeCode.length).toBeLessThanOrEqual(40);
      expect(s.movementTypeCode.length).toBeLessThanOrEqual(40);
      expect(s.buyerCode.length).toBeLessThanOrEqual(40);
      expect(s.brand.length).toBeLessThanOrEqual(100);
      expect(s.conditionCode.length).toBeLessThanOrEqual(40);
      expect(s.warehouseCode.length).toBeLessThanOrEqual(40);
      expect(s.binLocation.length).toBeLessThanOrEqual(60);
      expect(s.bulkLocation.length).toBeLessThanOrEqual(60);
      expect(s.mainCategory.length).toBeGreaterThanOrEqual(1);
      expect(s.mainCategory.length).toBeLessThanOrEqual(80);
      expect(s.subcategory.length).toBeGreaterThanOrEqual(1);
      expect(s.subcategory.length).toBeLessThanOrEqual(100);
      expect(s.reviewReason.length).toBeLessThanOrEqual(300);
      expect(Array.isArray(s.missingFields) && s.missingFields.length <= 20).toBe(true);
      expect(s.jachrisCode.length).toBeLessThanOrEqual(120);
      expect(s.regularCode.length).toBeLessThanOrEqual(120);
      expect(s.gatesCode.length).toBeLessThanOrEqual(80);
      expect(s.supplierItemCode.length).toBeLessThanOrEqual(120);
      expect(s.fittingId.length).toBeLessThanOrEqual(128);
      expect(s.size.length).toBeLessThanOrEqual(60);
      expect(s.angle.length).toBeLessThanOrEqual(40);
      expect(s.hoseType.length).toBeLessThanOrEqual(80);
      expect(s.threadType.length).toBeLessThanOrEqual(80);
      expect(s.connectionType.length).toBeLessThanOrEqual(80);
      expect(s.importBatchId.length).toBeGreaterThanOrEqual(1);
      expect(s.importBatchId.length).toBeLessThanOrEqual(128);
    }
  });

  it('serializes concurrent stock sync tasks and accurately classifies permission-denied errors', async () => {
    const timeline: string[] = [];
    const taskA = runSerializedStockSync(async () => {
      timeline.push('A:start');
      await new Promise((r) => setTimeout(r, 25));
      timeline.push('A:end');
      return 'A';
    });
    const taskB = runSerializedStockSync(async () => {
      timeline.push('B:start');
      timeline.push('B:end');
      return 'B';
    });

    const [resA, resB] = await Promise.all([taskA, taskB]);
    expect(resA).toBe('A');
    expect(resB).toBe('B');
    expect(timeline).toEqual(['A:start', 'A:end', 'B:start', 'B:end']);

    expect(isPermissionDeniedError({ code: 'permission-denied', message: 'Denied' })).toBe(true);
    expect(isPermissionDeniedError({ code: 'firestore/permission-denied' })).toBe(true);
    expect(isPermissionDeniedError(new Error('Missing or insufficient permissions.'))).toBe(true);
    expect(isPermissionDeniedError({ code: 'unavailable', message: 'Offline' })).toBe(false);
    expect(isPermissionDeniedError(new Error('Quota exceeded'))).toBe(false);
  });
});


