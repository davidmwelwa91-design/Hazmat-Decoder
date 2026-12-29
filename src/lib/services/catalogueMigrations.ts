import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { clearCachedWorkspaceSnapshot } from '../localCache';
import { parseApiJsonResponse } from '../apiResponse';
import { compactCode } from '../codeNormalization';
import { isGenericBrandLabel, normalizeBrandName } from '../brandNormalization';
import {
  CANONICAL_CATEGORIES,
  inferBestCategoryFromDescription,
  inferFittingCategory,
} from '../fittingClassifier';
import {
  applyHazmatMatchToFitting,
  buildHazmatMasterList,
  createHazmatIndex,
  extractHazmatAttributes,
  hazmatStockItemToFittingInput,
  isGenericHazmatLabel,
  isHazmatItemRepresentedInCatalogue,
  matchFittingToHazmatEntry,
} from '../hazmatMatcher';
import {
  FittingInput,
  FittingRecord,
  HazmatStockInput,
  HazmatStockRecord,
  StockItemRecord,
} from '../../types/fitting';
import {
  bulkImportFittings,
  bulkImportGatesReferences,
  bulkImportHazmatStock,
  BulkImportSummary,
  clearSampleFittings,
  fetchCatalogueSearchIndex,
  HAZMAT_STOCK_FILE_PATH,
  loadAuthoritativeHazmatMasterList,
  sanitizeFittingInput,
} from './catalogueCore';

export interface AttachedDatabaseImportResult {
  fittingsSummary: BulkImportSummary;
  hazmatStockImported: number;
  gatesRefsImported: number;
  samplesCleared: number;
}

/**
 * Fetches and imports the user's attached CSV datasets from /assets/aistudio/:
 * - Fittings_c3c05d12.csv (2,286 fittings)
 * - STOCK_d02281dd (authoritative Hazmat Stock cross-references & Hazmat Fittings codes)
 * - Gates_1_8d7fdf13.csv (209 Gates end abbreviations)
 */
export async function importAttachedSoftrDatabase(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<AttachedDatabaseImportResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Fetching attached CSV & Hazmat STOCK files...', 0, 1);
  const [fittingsRes, stockRes, gatesRes, spreadsheet] = await Promise.all([
    fetch('/assets/aistudio/Fittings_c3c05d12.csv'),
    fetch(HAZMAT_STOCK_FILE_PATH),
    fetch('/assets/aistudio/Gates_1_8d7fdf13.csv'),
    import('../spreadsheet'),
  ]);

  if (!fittingsRes.ok) {
    throw new Error('Could not load attached Fittings CSV file.');
  }

  const [fittingsCsv, stockCsv, gatesCsv] = await Promise.all([
    fittingsRes.text(),
    stockRes.ok ? stockRes.text() : Promise.resolve(''),
    gatesRes.ok ? gatesRes.text() : Promise.resolve(''),
  ]);

  const parsedFittings = spreadsheet.parseFittingsCsvText(fittingsCsv).records;
  const parsedCsvStock = stockCsv ? spreadsheet.parseHazmatStockCsvText(stockCsv) : [];
  const masterStock = buildHazmatMasterList(parsedCsvStock);
  const parsedGates = gatesCsv ? spreadsheet.parseGatesCsvText(gatesCsv) : [];

  const combinedFittings: FittingInput[] = [];
  if (masterStock.length > 0) {
    const hazmatIndex = createHazmatIndex(masterStock);
    for (const fit of parsedFittings) {
      const match = matchFittingToHazmatEntry(fit, hazmatIndex);
      if (match) {
        combinedFittings.push(applyHazmatMatchToFitting(fit, match).updated);
      } else {
        combinedFittings.push(fit);
      }
    }

    for (const st of masterStock) {
      const input = hazmatStockItemToFittingInput(st);
      if (!isHazmatItemRepresentedInCatalogue(st, combinedFittings)) {
        combinedFittings.push(input);
      }
    }
  } else {
    combinedFittings.push(...parsedFittings);
  }

  onProgress?.('Clearing starter sample records...', 0, 1);
  const samplesCleared = await clearSampleFittings();
  const nonSampleExisting = existingCatalogue.filter((f) => !f.isSample);

  const fittingsSummary = await bulkImportFittings(
    combinedFittings,
    'update-duplicates',
    nonSampleExisting,
    (processed, total) => onProgress?.('Importing Fittings & Hazmat catalogue', processed, total)
  );

  let hazmatStockImported = 0;
  if (masterStock.length > 0) {
    hazmatStockImported = await bulkImportHazmatStock(
      masterStock,
      existingHazmatStock,
      (processed, total) => onProgress?.('Importing Hazmat stock cross-references', processed, total),
      true
    );
  }

  let gatesRefsImported = 0;
  if (parsedGates.length > 0) {
    gatesRefsImported = await bulkImportGatesReferences(
      parsedGates,
      (processed, total) => onProgress?.('Importing Gates abbreviations', processed, total)
    );
  }

  return {
    fittingsSummary,
    hazmatStockImported,
    gatesRefsImported,
    samplesCleared,
  };
}

export interface HazmatPdfSyncResult {
  updatedExisting: number;
  insertedFromPdf: number;
  hazmatStockCount: number;
}

/**
 * Idempotently syncs existing Firestore fittings against the authoritative Hazmat Stock
 * PDF/CSV list (setting Hazmat code names under supplierItemCode such as R2AT04..R2AT32,
 * BSPF1212, D560000-20NS) and inserts any missing hoses/fittings from Hazmat Stock.
 */
export async function syncHazmatPdfCatalog(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<HazmatPdfSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading Hazmat Fittings codes from STOCK file...', 0, 1);
  const masterStock = await loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]);

  if (masterStock.length === 0) {
    return { updatedExisting: 0, insertedFromPdf: 0, hazmatStockCount: 0 };
  }

  const hazmatStockCount = await bulkImportHazmatStock(
    masterStock,
    existingHazmatStock,
    (processed, total) => onProgress?.('Syncing Hazmat Stock reference sheet', processed, total),
    true
  );

  const hazmatIndex = createHazmatIndex(masterStock);
  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const updates: Array<{ id: string; data: FittingInput }> = [];
  const simulatedCatalogue: Array<
    Pick<FittingRecord, 'jachrisCode' | 'regularCode' | 'supplierItemCode' | 'category' | 'description'>
  > = [];

  for (const rec of nonSample) {
    const match = matchFittingToHazmatEntry(rec, hazmatIndex);
    if (match) {
      const { updated, changed } = applyHazmatMatchToFitting(
        {
          jachrisCode: rec.jachrisCode,
          regularCode: rec.regularCode,
          category: rec.category,
          description: rec.description,
          size: rec.size,
          angle: rec.angle,
          hoseType: rec.hoseType,
          gatesCode: rec.gatesCode,
          supplierItemCode: rec.supplierItemCode,
          threadType: rec.threadType,
          connectionType: rec.connectionType,
          technicalNotes: rec.technicalNotes,
          isSample: false,
        },
        match
      );
      simulatedCatalogue.push(updated);
      if (changed) {
        updates.push({ id: rec.id, data: sanitizeFittingInput(updated) });
      }
    } else {
      simulatedCatalogue.push(rec);
    }
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Applying Hazmat codes to existing fittings',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  const toInsert: FittingInput[] = [];
  for (const st of masterStock) {
    if (!isHazmatItemRepresentedInCatalogue(st, simulatedCatalogue)) {
      const itemInput = hazmatStockItemToFittingInput(st);
      toInsert.push(itemInput);
      simulatedCatalogue.push(itemInput);
    }
  }

  let insertedFromPdf = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) => onProgress?.('Adding Hazmat hoses & fittings to catalogue', processed, total)
    );
    insertedFromPdf = summary.inserted;
  }

  return {
    updatedExisting: updates.length,
    insertedFromPdf,
    hazmatStockCount,
  };
}

export interface GatesAdaptersSyncResult {
  updatedExisting: number;
  insertedMissing: number;
}

/**
 * Idempotently syncs existing Firestore Gates Adapter records (G6xxxx/G73xxx) against
 * the verified Gates Adapters catalog CSV: inserts any missing codes (e.g. G60301-0404X)
 * and updates reclassified categories (C61/C62 flanges, plugs/caps/sleeves) & threadTypes.
 */
export async function syncGatesAdaptersCatalog(
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<GatesAdaptersSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading verified Gates Adapters catalogue...', 0, 1);
  const [res, spreadsheet] = await Promise.all([
    fetch('/assets/aistudio/Fittings_c3c05d12.csv'),
    import('../spreadsheet'),
  ]);
  if (!res.ok) {
    throw new Error('Could not load attached Fittings CSV file.');
  }
  const csvText = await res.text();
  const parsed = spreadsheet.parseFittingsCsvText(csvText).records;
  const gatesRows = parsed.filter((r) =>
    /^G(?:6\d{4}|73\d{3})-/.test((r.supplierItemCode || '').trim().toUpperCase())
  );

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const existingBySupplier = new Map<string, FittingRecord>();
  for (const rec of nonSample) {
    for (const raw of [rec.supplierItemCode, rec.gatesCode]) {
      const code = (raw || '').trim().toUpperCase();
      if (code && !existingBySupplier.has(code)) {
        existingBySupplier.set(code, rec);
      }
    }
  }

  const updates: Array<{ id: string; data: FittingInput }> = [];
  const toInsert: FittingInput[] = [];

  for (const row of gatesRows) {
    const sup = (row.supplierItemCode || '').trim().toUpperCase();
    const existing = existingBySupplier.get(sup);
    if (!existing) {
      toInsert.push(row);
      continue;
    }

    const nextCategory = row.category || existing.category;
    const nextThread = existing.threadType || row.threadType;
    const nextSize = existing.size || row.size;
    const nextAngle = existing.angle || row.angle;
    const nextDesc = existing.description || row.description;

    if (
      nextCategory !== existing.category ||
      nextThread !== existing.threadType ||
      nextSize !== existing.size ||
      nextAngle !== existing.angle ||
      nextDesc !== existing.description
    ) {
      updates.push({
        id: existing.id,
        data: sanitizeFittingInput({
          jachrisCode: existing.jachrisCode,
          regularCode: existing.regularCode,
          category: nextCategory,
          description: nextDesc,
          size: nextSize,
          angle: nextAngle,
          hoseType: existing.hoseType,
          gatesCode: existing.gatesCode || row.gatesCode,
          supplierItemCode: existing.supplierItemCode || row.supplierItemCode,
          threadType: nextThread,
          connectionType: existing.connectionType || row.connectionType,
          technicalNotes: existing.technicalNotes || row.technicalNotes,
          isSample: false,
        }),
      });
    }
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Updating Gates Adapter categories & thread types',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  let insertedMissing = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) => onProgress?.('Adding missing Gates Adapter codes', processed, total)
    );
    insertedMissing = summary.inserted;
  }

  return {
    updatedExisting: updates.length,
    insertedMissing,
  };
}

export interface JicCategorySyncResult {
  updatedToJic: number;
  updatedOtherCategories: number;
}

/**
 * Scans the entire Firestore `fittings` catalogue (including Hazmat Stock additions
 * and Gates pure-JIC series) and moves all JIC fittings into the `JIC` category,
 * enriching missing JIC 37° threadType, size, angle, and connectionType fields.
 */
export async function syncJicCategoryCatalogue(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<JicCategorySyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Scanning catalogue for JIC fittings...', 0, 1);

  const stockByCode = new Map<string, HazmatStockRecord>();
  for (const s of existingHazmatStock) {
    for (const raw of [s.hazmatCode, s.stockCode]) {
      const k = compactCode(raw);
      if (k && !stockByCode.has(k)) stockByCode.set(k, s);
    }
  }

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const updates: Array<{ id: string; data: FittingInput; toJic: boolean }> = [];

  for (const rec of nonSample) {
    const codeStr = [rec.jachrisCode, rec.regularCode, rec.gatesCode, rec.supplierItemCode]
      .filter(Boolean)
      .join(' ');
    const stockRef =
      stockByCode.get(compactCode(rec.supplierItemCode)) ||
      stockByCode.get(compactCode(rec.regularCode));

    const inferredCategory = inferFittingCategory({
      category: rec.category,
      description: rec.description,
      threadType: rec.threadType,
      connectionType: rec.connectionType,
      section: stockRef?.section,
      code: codeStr,
    });

    const isMisclassifiedAdaptor =
      rec.category === 'Hose ferrule' &&
      inferredCategory === 'Adapter / plug' &&
      /^(WC|WTF|D1BJ|D1B0)/i.test((rec.supplierItemCode || rec.regularCode || '').trim());

    const shouldMoveToJic = inferredCategory === 'JIC' && rec.category !== 'JIC';
    if (!shouldMoveToJic && !isMisclassifiedAdaptor) {
      continue;
    }

    const attrs = stockRef
      ? extractHazmatAttributes({
          stockCode: stockRef.stockCode,
          customerStockCode: stockRef.customerStockCode,
          hazmatCode: stockRef.hazmatCode,
          itemDescription: stockRef.itemDescription,
          section: stockRef.section,
        })
      : { hoseType: '', size: '', angle: '', threadType: '', connectionType: '' };

    const nextThread =
      rec.threadType || attrs.threadType || (inferredCategory === 'JIC' ? 'JIC 37°' : '');
    const nextSize = rec.size || attrs.size;
    const nextAngle = rec.angle || attrs.angle;
    const nextConn = rec.connectionType || attrs.connectionType;

    updates.push({
      id: rec.id,
      toJic: shouldMoveToJic,
      data: sanitizeFittingInput({
        jachrisCode: rec.jachrisCode,
        regularCode: rec.regularCode,
        category: inferredCategory,
        description: rec.description,
        size: nextSize,
        angle: nextAngle,
        hoseType: rec.hoseType,
        gatesCode: rec.gatesCode,
        supplierItemCode: rec.supplierItemCode,
        threadType: nextThread,
        connectionType: nextConn,
        technicalNotes: rec.technicalNotes,
        isSample: false,
      }),
    });
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Moving JIC fittings to JIC category',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  return {
    updatedToJic: updates.filter((u) => u.toJic).length,
    updatedOtherCategories: updates.filter((u) => !u.toJic).length,
  };
}

export interface AeroquipSyncResult {
  inserted: number;
  updatedExisting: number;
  skippedDuplicates: number;
  totalCatalogItems: number;
}

/**
 * Idempotently imports all Aeroquip Performance Products (by Danfoss) fittings,
 * adapters, couplings, service parts, and preassembled hose assemblies into `fittings`
 * with zero duplicates against existing catalogue records.
 */
export async function syncAeroquipCatalog(
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<AeroquipSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Preparing Aeroquip Fittings & Hoses catalogue...', 0, 1);
  const { buildAeroquipCatalogueInputs } = await import('../../data/aeroquipCatalogue');
  const aeroquipItems = buildAeroquipCatalogueInputs();

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const byExactCode = new Map<string, FittingRecord>();
  const byCompactCode = new Map<string, FittingRecord>();

  for (const rec of nonSample) {
    for (const raw of [
      rec.supplierItemCode,
      rec.regularCode,
      rec.jachrisCode,
      rec.gatesCode,
      rec.stockItemCode || '',
    ]) {
      const up = raw.trim().toUpperCase();
      if (up && !byExactCode.has(up)) {
        byExactCode.set(up, rec);
      }
      const cmp = compactCode(raw);
      if (cmp && !byCompactCode.has(cmp)) {
        byCompactCode.set(cmp, rec);
      }
    }
  }

  const updates: Array<{ id: string; data: FittingInput }> = [];
  const toInsert: FittingInput[] = [];
  let skippedDuplicates = 0;

  for (const item of aeroquipItems) {
    const code = item.supplierItemCode.trim().toUpperCase();
    const cmp = compactCode(code);
    const existing = byExactCode.get(code) || (cmp ? byCompactCode.get(cmp) : undefined);

    if (existing) {
      const nextBrand = existing.brand?.trim() ? existing.brand : item.brand;
      const nextDesc = existing.description?.trim() ? existing.description : item.description;
      const nextNotes = existing.technicalNotes?.trim()
        ? existing.technicalNotes
        : item.technicalNotes;
      const nextMainCat = existing.mainCategory || item.mainCategory;
      const nextSubcat = existing.subcategory?.trim() ? existing.subcategory : item.subcategory;
      const nextCategory =
        existing.category && existing.category !== 'Other' ? existing.category : item.category;

      const changed =
        nextBrand !== (existing.brand || '') ||
        nextDesc !== existing.description ||
        nextNotes !== existing.technicalNotes ||
        nextMainCat !== existing.mainCategory ||
        nextSubcat !== (existing.subcategory || '') ||
        nextCategory !== existing.category;

      if (changed) {
        updates.push({
          id: existing.id,
          data: sanitizeFittingInput({
            ...existing,
            category: nextCategory,
            description: nextDesc,
            technicalNotes: nextNotes,
            brand: nextBrand,
            mainCategory: nextMainCat,
            subcategory: nextSubcat,
            isSample: false,
          }),
        });
      } else {
        skippedDuplicates++;
      }
      continue;
    }

    toInsert.push(item);
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Enriching matching Aeroquip records in catalogue',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) => onProgress?.('Adding Aeroquip fittings & hoses to catalogue', processed, total)
    );
    inserted = summary.inserted;
    skippedDuplicates += summary.skipped;
  }

  return {
    inserted,
    updatedExisting: updates.length,
    skippedDuplicates,
    totalCatalogItems: aeroquipItems.length,
  };
}

export interface ManuliSyncResult {
  inserted: number;
  updatedExisting: number;
  skippedDuplicates: number;
  hosesCount: number;
  fittingsCount: number;
  totalCatalogItems: number;
}

/**
 * Idempotently imports all Manuli Hydraulics hoses, fittings, couplings,
 * ferrules, swivel joints, and accessories into `fittings` under brand "Manuli"
 * with zero duplicates against existing catalogue records.
 */
export async function syncManuliCatalog(
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<ManuliSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading & classifying Manuli Hydraulics CSV catalogues...', 0, 1);
  const { loadAndBuildManuliCatalogueInputs } = await import('../manuliCatalogue');
  const { hoses, fittings, items: manuliItems } = await loadAndBuildManuliCatalogueInputs();

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const byExactCode = new Map<string, FittingRecord>();
  const byCompactCode = new Map<string, FittingRecord>();

  for (const rec of nonSample) {
    for (const raw of [
      rec.supplierItemCode,
      rec.regularCode,
      rec.jachrisCode,
      rec.gatesCode,
      rec.stockItemCode || '',
    ]) {
      const up = raw.trim().toUpperCase();
      if (up && !byExactCode.has(up)) {
        byExactCode.set(up, rec);
      }
      const cmp = compactCode(raw);
      if (cmp && !byCompactCode.has(cmp)) {
        byCompactCode.set(cmp, rec);
      }
    }
  }

  const updates: Array<{ id: string; data: FittingInput }> = [];
  const toInsert: FittingInput[] = [];
  let skippedDuplicates = 0;

  for (const item of manuliItems) {
    const code = item.supplierItemCode.trim().toUpperCase();
    const cmp = compactCode(code);
    const existing = byExactCode.get(code) || (cmp ? byCompactCode.get(cmp) : undefined);

    if (existing) {
      const nextBrand = existing.brand?.trim() ? existing.brand : item.brand;
      const nextDesc = existing.description?.trim() ? existing.description : item.description;
      const nextNotes = existing.technicalNotes?.trim()
        ? existing.technicalNotes
        : item.technicalNotes;
      const nextMainCat = existing.mainCategory || item.mainCategory;
      const nextSubcat = existing.subcategory?.trim() ? existing.subcategory : item.subcategory;
      const nextCategory =
        existing.category && existing.category !== 'Other' ? existing.category : item.category;

      const changed =
        nextBrand !== (existing.brand || '') ||
        nextDesc !== existing.description ||
        nextNotes !== existing.technicalNotes ||
        nextMainCat !== existing.mainCategory ||
        nextSubcat !== (existing.subcategory || '') ||
        nextCategory !== existing.category;

      if (changed) {
        updates.push({
          id: existing.id,
          data: sanitizeFittingInput({
            ...existing,
            category: nextCategory,
            description: nextDesc,
            technicalNotes: nextNotes,
            brand: nextBrand,
            mainCategory: nextMainCat,
            subcategory: nextSubcat,
            isSample: false,
          }),
        });
      } else {
        skippedDuplicates++;
      }
      continue;
    }

    toInsert.push(item);
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Enriching matching Manuli records in catalogue',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) => onProgress?.('Adding Manuli hoses & fittings to catalogue', processed, total)
    );
    inserted = summary.inserted;
    skippedDuplicates += summary.skipped;
  }

  return {
    inserted,
    updatedExisting: updates.length,
    skippedDuplicates,
    hosesCount: hoses.length,
    fittingsCount: fittings.length,
    totalCatalogItems: manuliItems.length,
  };
}

export interface HawIntertracoWeatherheadSyncResult {
  inserted: number;
  updatedExisting: number;
  enrichedHazmatCount: number;
  skippedDuplicates: number;
  hawCount: number;
  intertracoCount: number;
  weatherheadCount: number;
  totalCatalogItems: number;
}

const EXPANSION_BRANDS = new Set(['HAW', 'INTERTRACO', 'EATON / WEATHERHEAD']);

/**
 * Idempotently merges HAW, Intertraco, and Eaton/Weatherhead SKUs into `fittings`,
 * carefully matched against authoritative Hazmat Fittings codes WITHOUT ever overwriting
 * or replacing existing Hazmat `supplierItemCode` values. Also upgrades generic Hazmat stub
 * descriptions (e.g. "ADAPTORS", "FlangeFittings", "TWO WIRE COLLARS") with concise
 * technical descriptions and cross-references.
 */
export async function syncHawIntertracoWeatherheadCatalog(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<HawIntertracoWeatherheadSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading Hazmat STOCK master list & HAW/Intertraco/Weatherhead catalogues...', 0, 1);
  const [masterStockRaw, hiwModule] = await Promise.all([
    loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]),
    import('../../data/hawIntertracoWeatherheadCatalogue'),
  ]);

  let masterStock = masterStockRaw;
  if (masterStock.length === 0 && existingHazmatStock.length > 0) {
    masterStock = buildHazmatMasterList(existingHazmatStock);
  }

  const {
    buildHawIntertracoWeatherheadCatalogueInputs,
    buildHazmatCrossRefEnrichment,
    isGenericHazmatStubDescription,
  } = hiwModule;

  const hazmatIndex = masterStock.length > 0 ? createHazmatIndex(masterStock) : undefined;
  const brandItems = buildHawIntertracoWeatherheadCatalogueInputs(masterStock);

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const updates: Array<{ id: string; data: FittingInput }> = [];
  const queuedUpdateIds = new Set<string>();
  let enrichedHazmatCount = 0;

  for (const rec of nonSample) {
    const brandUp = (rec.brand || '').trim().toUpperCase();
    if (EXPANSION_BRANDS.has(brandUp)) continue;

    const primaryHazmatCode = (rec.supplierItemCode || rec.regularCode || '').trim();
    if (!primaryHazmatCode) continue;

    const enrichment = buildHazmatCrossRefEnrichment(primaryHazmatCode);
    if (!enrichment) continue;

    const needsDescUpgrade = isGenericHazmatStubDescription(rec.description);
    const nextDesc = needsDescUpgrade ? enrichment.description : rec.description;

    const existingNotes = (rec.technicalNotes || '').trim();
    const hasCrossRefNote = existingNotes.toUpperCase().includes(enrichment.crossRefNote.toUpperCase());
    const nextNotes = hasCrossRefNote
      ? existingNotes
      : existingNotes
        ? `${existingNotes} · Cross-Ref: ${enrichment.crossRefNote}`.slice(0, 1500)
        : `Cross-Ref: ${enrichment.crossRefNote}`.slice(0, 1500);

    const attrs = extractHazmatAttributes({
      stockCode: primaryHazmatCode,
      customerStockCode: rec.jachrisCode,
      hazmatCode: primaryHazmatCode,
      itemDescription: nextDesc,
      section: rec.category,
    });
    const nextCategory =
      rec.category && rec.category !== 'Other'
        ? rec.category
        : inferFittingCategory({
            category: rec.category,
            description: nextDesc,
            threadType: rec.threadType || attrs.threadType,
            connectionType: rec.connectionType || attrs.connectionType,
            code: primaryHazmatCode,
          });
    const nextThread = rec.threadType?.trim() ? rec.threadType : attrs.threadType;
    const nextSize = rec.size?.trim() ? rec.size : attrs.size;
    const nextAngle = rec.angle?.trim() ? rec.angle : attrs.angle;
    const nextConn = rec.connectionType?.trim() ? rec.connectionType : attrs.connectionType;

    const changed =
      nextDesc !== rec.description ||
      nextNotes !== existingNotes ||
      nextCategory !== rec.category ||
      nextThread !== rec.threadType ||
      nextSize !== rec.size ||
      nextAngle !== rec.angle ||
      nextConn !== rec.connectionType;

    if (changed) {
      queuedUpdateIds.add(rec.id);
      enrichedHazmatCount++;
      updates.push({
        id: rec.id,
        data: sanitizeFittingInput({
          ...rec,
          category: nextCategory,
          description: nextDesc,
          size: nextSize,
          angle: nextAngle,
          threadType: nextThread,
          connectionType: nextConn,
          technicalNotes: nextNotes,
          isSample: false,
        }),
      });
    }
  }

  const existingBrandByKey = new Map<string, FittingRecord>();
  const existingPrimaryExactCodes = new Set<string>();
  for (const rec of nonSample) {
    const brandUp = (rec.brand || '').trim().toUpperCase();
    const cmpReg = compactCode(rec.regularCode);
    if (brandUp && cmpReg) {
      existingBrandByKey.set(`${brandUp}|${cmpReg}`, rec);
    }
    for (const raw of [rec.regularCode, rec.supplierItemCode]) {
      const cmp = compactCode(raw);
      if (cmp && !EXPANSION_BRANDS.has(brandUp)) {
        existingPrimaryExactCodes.add(cmp);
      }
    }
  }

  const toInsert: FittingInput[] = [];
  let skippedDuplicates = 0;

  for (const item of brandItems) {
    const brandUp = (item.brand || '').trim().toUpperCase();
    const cmpReg = compactCode(item.regularCode);
    const existing = existingBrandByKey.get(`${brandUp}|${cmpReg}`);

    if (existing) {
      if (queuedUpdateIds.has(existing.id)) {
        skippedDuplicates++;
        continue;
      }
      const nextDesc =
        !existing.description?.trim() || isGenericHazmatStubDescription(existing.description)
          ? item.description
          : existing.description;
      const nextSupplier = existing.supplierItemCode?.trim()
        ? existing.supplierItemCode
        : item.supplierItemCode;
      const nextNotes = existing.technicalNotes?.trim() ? existing.technicalNotes : item.technicalNotes;
      const nextMainCat = existing.mainCategory || item.mainCategory;
      const nextSubcat = existing.subcategory?.trim() ? existing.subcategory : item.subcategory;
      const nextCategory =
        existing.category && existing.category !== 'Other' ? existing.category : item.category;
      const nextThread = existing.threadType?.trim() ? existing.threadType : item.threadType;
      const nextSize = existing.size?.trim() ? existing.size : item.size;
      const nextAngle = existing.angle?.trim() ? existing.angle : item.angle;
      const nextConn = existing.connectionType?.trim() ? existing.connectionType : item.connectionType;

      const changed =
        nextDesc !== existing.description ||
        nextSupplier !== existing.supplierItemCode ||
        nextNotes !== existing.technicalNotes ||
        nextMainCat !== existing.mainCategory ||
        nextSubcat !== (existing.subcategory || '') ||
        nextCategory !== existing.category ||
        nextThread !== existing.threadType ||
        nextSize !== existing.size ||
        nextAngle !== existing.angle ||
        nextConn !== existing.connectionType;

      if (changed) {
        queuedUpdateIds.add(existing.id);
        updates.push({
          id: existing.id,
          data: sanitizeFittingInput({
            ...existing,
            category: nextCategory,
            description: nextDesc,
            size: nextSize,
            angle: nextAngle,
            supplierItemCode: nextSupplier,
            threadType: nextThread,
            connectionType: nextConn,
            technicalNotes: nextNotes,
            mainCategory: nextMainCat,
            subcategory: nextSubcat,
            isSample: false,
          }),
        });
      } else {
        skippedDuplicates++;
      }
      continue;
    }

    if (cmpReg && existingPrimaryExactCodes.has(cmpReg) && !item.supplierItemCode) {
      skippedDuplicates++;
      continue;
    }

    if (!item.supplierItemCode && hazmatIndex && cmpReg) {
      const hit = hazmatIndex.byCode.get(cmpReg)?.[0];
      if (hit && (hit.hazmatCode || hit.stockCode)) {
        item.supplierItemCode = (hit.hazmatCode || hit.stockCode).trim();
      }
    }

    toInsert.push(item);
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Enriching Hazmat & multi-brand cross-reference records',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) =>
        onProgress?.('Merging HAW, Intertraco & Eaton/Weatherhead codes', processed, total)
    );
    inserted = summary.inserted;
    skippedDuplicates += summary.skipped;
  }

  const hawCount = brandItems.filter((i) => i.brand === 'HAW').length;
  const intertracoCount = brandItems.filter((i) => i.brand === 'Intertraco').length;
  const weatherheadCount = brandItems.filter((i) => i.brand === 'Eaton / Weatherhead').length;

  return {
    inserted,
    updatedExisting: updates.length,
    enrichedHazmatCount,
    skippedDuplicates,
    hawCount,
    intertracoCount,
    weatherheadCount,
    totalCatalogItems: brandItems.length,
  };
}

export interface PostUploadSyncResult {
  hazmatUpdated: number;
  jicFixed: number;
  crossRefsEnriched: number;
  brandInserted: number;
}

/**
 * Automatically runs after new fittings codes are uploaded while the app is running.
 * Matches newly imported records against Hazmat Stock (without overwriting existing Hazmat codes),
 * fixes JIC/adaptor categorization, and enriches/links HAW, Intertraco & Eaton/Weatherhead cross-references.
 */
export async function syncCatalogueOnUpload(
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<PostUploadSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Syncing newly uploaded codes with Hazmat STOCK & brand cross-references...', 0, 1);
  let freshCatalogue = await fetchCatalogueSearchIndex();
  const masterStock = await loadAuthoritativeHazmatMasterList().catch(() =>
    existingHazmatStock.length > 0 ? buildHazmatMasterList(existingHazmatStock) : ([] as HazmatStockInput[])
  );

  let hazmatUpdated = 0;
  if (masterStock.length > 0) {
    const hazmatIndex = createHazmatIndex(masterStock);
    const nonSample = freshCatalogue.filter((f) => !f.isSample);
    const hazUpdates: Array<{ id: string; data: FittingInput }> = [];

    for (const rec of nonSample) {
      const match = matchFittingToHazmatEntry(rec, hazmatIndex);
      if (!match) continue;
      const { updated, changed } = applyHazmatMatchToFitting(
        {
          jachrisCode: rec.jachrisCode,
          regularCode: rec.regularCode,
          category: rec.category,
          description: rec.description,
          size: rec.size,
          angle: rec.angle,
          hoseType: rec.hoseType,
          gatesCode: rec.gatesCode,
          supplierItemCode: rec.supplierItemCode,
          threadType: rec.threadType,
          connectionType: rec.connectionType,
          technicalNotes: rec.technicalNotes,
          isSample: false,
        },
        match
      );
      if (changed) {
        hazUpdates.push({ id: rec.id, data: sanitizeFittingInput(updated) });
      }
    }

    const CHUNK_SIZE = 380;
    for (let i = 0; i < hazUpdates.length; i += CHUNK_SIZE) {
      const chunk = hazUpdates.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.update(doc(db, 'fittings', op.id), {
          ...op.data,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        onProgress?.(
          'Matching uploaded fittings to Hazmat codes',
          Math.min(i + chunk.length, hazUpdates.length),
          hazUpdates.length
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'fittings');
      }
    }
    hazmatUpdated = hazUpdates.length;
    if (hazmatUpdated > 0) {
      freshCatalogue = await fetchCatalogueSearchIndex();
    }
  }

  const jicRes = await syncJicCategoryCatalogue(
    freshCatalogue,
    existingHazmatStock,
    (stage, processed, total) => onProgress?.(stage, processed, total)
  );
  const jicFixed = jicRes.updatedToJic + jicRes.updatedOtherCategories;
  if (jicFixed > 0) {
    freshCatalogue = await fetchCatalogueSearchIndex();
  }

  const brandRes = await syncHawIntertracoWeatherheadCatalog(
    freshCatalogue,
    existingHazmatStock,
    (stage, processed, total) => onProgress?.(stage, processed, total)
  );
  if (brandRes.inserted > 0 || brandRes.updatedExisting > 0) {
    freshCatalogue = await fetchCatalogueSearchIndex();
  }

  const peerRes = await syncOemAndPeerBrandsCatalog(
    freshCatalogue,
    existingHazmatStock,
    (stage, processed, total) => onProgress?.(stage, processed, total)
  );

  return {
    hazmatUpdated,
    jicFixed,
    crossRefsEnriched: brandRes.enrichedHazmatCount + peerRes.enrichedExistingCount,
    brandInserted: brandRes.inserted + peerRes.inserted,
  };
}

export interface HazmatAiAuditChange {
  code: string;
  description: string;
  action: 'ADDED' | 'RECATEGORIZED';
  previousCategory?: string;
  newCategory: string;
  reasoning: string;
}

export interface HazmatAiAuditResult {
  totalHazmatItems: number;
  alreadyInCatalogCount: number;
  missingAddedCount: number;
  recategorizedCount: number;
  aiClassifiedGroups: number;
  aiUsed: boolean;
  aiWarning?: string;
  changes: HazmatAiAuditChange[];
}

interface AiCategoryDecision {
  key: string;
  recommendedCategory: string;
  interpretedDescription: string;
  threadType: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  reasoning: string;
}

function buildAuditGroupKey(item: {
  section: string;
  itemDescription: string;
  stockCode: string;
  hazmatCode: string;
}): string {
  const code = (item.stockCode || item.hazmatCode || '').trim().toUpperCase();
  const prefixMatch = code.match(/^(?:[A-Z]+|\d+)/);
  const prefix = prefixMatch ? prefixMatch[0].slice(0, 6) : code.slice(0, 6);
  return `${item.section.trim().toUpperCase()}|${item.itemDescription.trim().toUpperCase()}|${prefix}`;
}

/**
 * Audits the entire Firestore `fittings` catalogue against `STOCK_d02281dd`
 * (and PDF additions), using Gemini AI (/api/categorize-fittings) + deterministic
 * domain rules to read descriptions/codes, add any missing items, and recategorize
 * misclassified records (e.g. Hazmat "COLLARS" -> "Hose ferrule", guards/valves -> "Other").
 */
export async function auditAndSyncHazmatWithAi(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<HazmatAiAuditResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Reading Hazmat STOCK file & reference list...', 0, 1);
  const masterStock = await loadAuthoritativeHazmatMasterList();

  await bulkImportHazmatStock(
    masterStock,
    existingHazmatStock,
    (processed, total) => onProgress?.('Syncing Hazmat Stock reference table', processed, total),
    true
  );

  const groupSamples = new Map<
    string,
    {
      key: string;
      stockCode: string;
      customerStockCode: string;
      hazmatCode: string;
      description: string;
      section: string;
      currentCategory: string;
    }
  >();

  for (const st of masterStock) {
    const gk = buildAuditGroupKey(st);
    if (!groupSamples.has(gk)) {
      const sampleFit = hazmatStockItemToFittingInput(st);
      groupSamples.set(gk, {
        key: gk,
        stockCode: st.stockCode,
        customerStockCode: st.customerStockCode,
        hazmatCode: st.hazmatCode,
        description: st.itemDescription || st.stockCode,
        section: st.section,
        currentCategory: sampleFit.category,
      });
    }
  }

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  for (const rec of nonSample) {
    const descUp = (rec.description || '').toUpperCase();
    const codeUp = `${rec.regularCode} ${rec.supplierItemCode}`.toUpperCase();
    const isSuspicious =
      descUp.includes('COLLAR') ||
      descUp.includes('GUARD') ||
      descUp.includes('BALL VAL') ||
      descUp.includes('WASHER') ||
      descUp.includes('REDUCER') ||
      descUp.includes('PLUG') ||
      /\b(KOMF|KWBB|LAROX|NPTM|NF25|NM25|LWB|BKHR|HPBV|LPBV|PGRE|SGX|D560000|D220000|D660022|D770000|DIBT|D1BT|9F-04|G14S|G1210)\b/.test(
        codeUp
      );
    if (isSuspicious) {
      const gk = `CAT|${rec.category.toUpperCase()}|${descUp.slice(0, 40)}|${codeUp.trim().slice(0, 6)}`;
      if (!groupSamples.has(gk)) {
        groupSamples.set(gk, {
          key: gk,
          stockCode: rec.regularCode || rec.jachrisCode || rec.supplierItemCode,
          customerStockCode: rec.jachrisCode,
          hazmatCode: rec.supplierItemCode,
          description: rec.description || rec.regularCode || rec.supplierItemCode,
          section: '',
          currentCategory: rec.category,
        });
      }
    }
  }

  const aiDecisionMap = new Map<string, AiCategoryDecision>();
  let aiUsed = false;
  let aiWarning: string | undefined;

  const allGroups = Array.from(groupSamples.values());
  const AI_BATCH_SIZE = 100;
  onProgress?.('Asking Gemini AI to read descriptions & interpret categories...', 0, allGroups.length);

  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Authentication token unavailable. Please sign in again.');
    }

    for (let i = 0; i < allGroups.length; i += AI_BATCH_SIZE) {
      const chunk = allGroups.slice(i, i + AI_BATCH_SIZE);
      const resp = await fetch('/api/categorize-fittings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: chunk }),
      });
      const data = await parseApiJsonResponse<{ results?: AiCategoryDecision[] }>(
        resp,
        'AI categorization'
      );
      const list: AiCategoryDecision[] = Array.isArray(data.results) ? data.results : [];
      for (const decision of list) {
        if (
          decision?.key &&
          (CANONICAL_CATEGORIES as readonly string[]).includes(decision.recommendedCategory)
        ) {
          aiDecisionMap.set(decision.key, decision);
        }
      }
      aiUsed = true;
      onProgress?.(
        'Gemini AI interpreting fitting descriptions...',
        Math.min(i + chunk.length, allGroups.length),
        allGroups.length
      );
    }
  } catch (err) {
    aiWarning =
      err instanceof Error
        ? `AI service unavailable (${err.message}); applied deterministic description rules.`
        : 'AI service unavailable; applied deterministic description rules.';
  }

  const resolveCategoryWithAi = (
    item: {
      stockCode: string;
      customerStockCode: string;
      hazmatCode: string;
      itemDescription: string;
      section: string;
    },
    aiDecision?: AiCategoryDecision
  ): { category: string; reasoning: string; threadType: string } => {
    const baseInput = hazmatStockItemToFittingInput(item);
    const descUp = (item.itemDescription || '').toUpperCase();
    const codeUp = `${item.stockCode} ${item.hazmatCode}`.toUpperCase();

    const isDeterministicCollar =
      descUp.includes('COLLAR') ||
      codeUp.includes('LAROX') ||
      ((/^(D560000|D220000|D200000|D660022|D770000|DIBT|D1BT)/.test(item.stockCode.trim().toUpperCase())) &&
        !descUp.includes('ADAPTOR'));

    if (isDeterministicCollar) {
      return {
        category: 'Hose ferrule',
        reasoning: aiDecision?.reasoning || 'Hazmat "COLLARS" / D-series interlock collars are Hose ferrules.',
        threadType: baseInput.threadType || aiDecision?.threadType || '',
      };
    }

    if (
      aiDecision &&
      aiDecision.confidence === 'HIGH' &&
      (CANONICAL_CATEGORIES as readonly string[]).includes(aiDecision.recommendedCategory)
    ) {
      if (baseInput.category === 'Other' && /(GUARD|SLEEVE|BALL VAL|WASHER|GAUGE|GUAGE|BKHR|HPBV|LPBV|PGRE|SGX|LWB)/.test(`${descUp} ${codeUp}`)) {
        return {
          category: 'Other',
          reasoning: aiDecision.reasoning || 'Protection guard, valve, washer, or gauge.',
          threadType: baseInput.threadType || aiDecision.threadType || '',
        };
      }
      return {
        category: aiDecision.recommendedCategory,
        reasoning: aiDecision.reasoning || `AI interpreted from "${item.itemDescription}".`,
        threadType: baseInput.threadType || aiDecision.threadType || '',
      };
    }

    return {
      category: baseInput.category,
      reasoning: aiDecision?.reasoning || `Matched description "${item.itemDescription || item.stockCode}".`,
      threadType: baseInput.threadType || aiDecision?.threadType || '',
    };
  };

  const hazmatIndex = createHazmatIndex(masterStock);
  const updates: Array<{ id: string; data: FittingInput }> = [];
  const changes: HazmatAiAuditChange[] = [];
  const simulatedCatalogue: Array<
    Pick<FittingRecord, 'jachrisCode' | 'regularCode' | 'supplierItemCode' | 'category' | 'description'>
  > = [];

  for (const rec of nonSample) {
    const match = matchFittingToHazmatEntry(rec, hazmatIndex);
    let working: FittingInput = {
      jachrisCode: rec.jachrisCode,
      regularCode: rec.regularCode,
      category: rec.category,
      description: rec.description,
      size: rec.size,
      angle: rec.angle,
      hoseType: rec.hoseType,
      gatesCode: rec.gatesCode,
      supplierItemCode: rec.supplierItemCode,
      threadType: rec.threadType,
      connectionType: rec.connectionType,
      technicalNotes: rec.technicalNotes,
      isSample: false,
    };
    let changed = false;
    let changeReason = '';

    if (match) {
      const applied = applyHazmatMatchToFitting(working, match);
      working = applied.updated;
      if (applied.changed) {
        changed = true;
        changeReason = `Matched Hazmat stock ${match.hazmatCode}`;
      }

      const gk = buildAuditGroupKey(match.entry);
      const resolved = resolveCategoryWithAi(match.entry, aiDecisionMap.get(gk));
      const cameFromHazmatStock =
        (rec.technicalNotes || '').includes('Hazmat Stock Reference') ||
        rec.category === 'Other' ||
        (working.description || '').toUpperCase().includes('COLLAR') ||
        (working.description || '').toUpperCase().includes('GUARD') ||
        (working.description || '').toUpperCase().includes('BALL VAL') ||
        resolved.category === 'Hose ferrule' ||
        resolved.category === 'JIC' ||
        resolved.category === 'Komatsu / Japanese cone' ||
        (rec.category === 'DIN' && resolved.category !== 'DIN');

      if (cameFromHazmatStock && resolved.category !== working.category) {
        changeReason = resolved.reasoning;
        working.category = resolved.category;
        if (!working.threadType && resolved.threadType) {
          working.threadType = resolved.threadType.slice(0, 80);
        }
        changed = true;
      }
    } else {
      const descUp = (rec.description || '').toUpperCase();
      const codeStr = [rec.jachrisCode, rec.regularCode, rec.gatesCode, rec.supplierItemCode]
        .filter(Boolean)
        .join(' ');
      const gk = `CAT|${rec.category.toUpperCase()}|${descUp.slice(0, 40)}|${(rec.regularCode || rec.supplierItemCode || '').trim().toUpperCase().slice(0, 6)}`;
      const aiDec = aiDecisionMap.get(gk);

      const bestFromDesc = inferBestCategoryFromDescription({
        fallbackCategory: rec.category,
        description: rec.description,
        threadType: rec.threadType,
        connectionType: rec.connectionType,
        code: codeStr,
      });

      const targetCategory =
        aiDec && aiDec.confidence === 'HIGH' && (descUp.includes('COLLAR') || descUp.includes('GUARD') || descUp.includes('BALL VAL'))
          ? aiDec.recommendedCategory
          : bestFromDesc;

      const shouldUpdateNonMatched =
        targetCategory !== rec.category &&
        (descUp.includes('COLLAR') ||
          descUp.includes('GUARD') ||
          descUp.includes('BALL VAL') ||
          descUp.includes('DOUBT WASHER') ||
          targetCategory === 'JIC' ||
          targetCategory === 'Hose ferrule' ||
          (rec.category === 'DIN' && targetCategory === 'Other'));

      if (shouldUpdateNonMatched) {
        working.category = targetCategory;
        changeReason = aiDec?.reasoning || `Reclassified from "${rec.description || codeStr}"`;
        changed = true;
      }
    }

    if (
      rec.jachrisCode.toUpperCase() === '20GS20FL' &&
      rec.category === 'SAE flange (C61)' &&
      rec.supplierItemCode.toUpperCase() === 'FL62020'
    ) {
      working.supplierItemCode = 'FL32020';
      working.threadType = 'SAE Code 61';
      changeReason = 'Fixed Code 61 flange match (20GS20FL -> FL32020 instead of FL62020)';
      changed = true;
    }

    simulatedCatalogue.push(working);

    if (changed) {
      updates.push({ id: rec.id, data: sanitizeFittingInput(working) });
      if (working.category !== rec.category) {
        changes.push({
          code: working.supplierItemCode || working.regularCode || working.jachrisCode,
          description: working.description,
          action: 'RECATEGORIZED',
          previousCategory: rec.category,
          newCategory: working.category,
          reasoning: changeReason || `Updated to ${working.category}`,
        });
      }
    }
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Updating recategorized & matched fittings in Firestore',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  const toInsert: FittingInput[] = [];
  for (const st of masterStock) {
    if (!isHazmatItemRepresentedInCatalogue(st, simulatedCatalogue)) {
      const itemInput = hazmatStockItemToFittingInput(st);
      const gk = buildAuditGroupKey(st);
      const resolved = resolveCategoryWithAi(st, aiDecisionMap.get(gk));
      itemInput.category = resolved.category;
      if (!itemInput.threadType && resolved.threadType) {
        itemInput.threadType = resolved.threadType.slice(0, 80);
      }
      toInsert.push(itemInput);
      simulatedCatalogue.push(itemInput);
      changes.push({
        code: itemInput.supplierItemCode || itemInput.regularCode || itemInput.jachrisCode,
        description: itemInput.description,
        action: 'ADDED',
        newCategory: itemInput.category,
        reasoning: resolved.reasoning,
      });
    }
  }

  let missingAddedCount = 0;
  if (toInsert.length > 0) {
    const updatedMap = new Map(existingCatalogue.map((r) => [r.id, r]));
    for (const u of updates) {
      const prev = updatedMap.get(u.id);
      if (prev) {
        updatedMap.set(u.id, { ...prev, ...u.data });
      }
    }
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      Array.from(updatedMap.values()),
      (processed, total) => onProgress?.('Adding missing Hazmat Stock items to catalogue', processed, total)
    );
    missingAddedCount = summary.inserted;
  }

  const recategorizedCount = changes.filter((c) => c.action === 'RECATEGORIZED').length;
  return {
    totalHazmatItems: masterStock.length,
    alreadyInCatalogCount: Math.max(0, masterStock.length - toInsert.length),
    missingAddedCount,
    recategorizedCount,
    aiClassifiedGroups: aiDecisionMap.size,
    aiUsed,
    aiWarning,
    changes,
  };
}

export const GATES_24G1_DESCRIPTION =
  'Gates Global G1 1-1/2" (-24) 1-Wire Braid Hydraulic Hose (SAE 100R1AT / EN 853 1SN; 50 bar / 725 PSI WP; 38.1mm ID)';

export async function syncGates24G1CatalogEntry(
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<{ updated: boolean; inserted: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Syncing Gates 24G1 (HHWC0038 / F68694) hose record...', 0, 1);

  const targetKeys = new Set(['HHWC0038', 'HHW00038', '24G1', 'F68694', 'F6894']);
  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const existing = nonSample.find((f) => {
    const fields = [f.jachrisCode, f.gatesCode, f.stockItemCode, f.supplierItemCode, f.regularCode];
    return fields.some((val) => targetKeys.has((val || '').trim().toUpperCase()));
  });

  const targetNotes =
    'Gates 24G1 (Global G1 Series, SAE 100R1AT / EN 853 1SN, 50 bar / 725 PSI WP, 200 bar burst, -40°C to +100°C). Mining stock ref: F68694 (also queried as F6894 / HHW00038).';

  if (existing) {
    const alreadySynced =
      (existing.gatesCode || '').trim().toUpperCase() === '24G1' &&
      (existing.jachrisCode || '').trim().toUpperCase() === 'HHWC0038' &&
      /GATES GLOBAL G1/i.test(existing.description || '');
    if (alreadySynced) {
      return { updated: false, inserted: false };
    }

    const updatedData = sanitizeFittingInput({
      jachrisCode: existing.jachrisCode || 'HHWC0038',
      regularCode: existing.regularCode || 'Wire braid hose 1-1/2in',
      category: 'Hose',
      description: GATES_24G1_DESCRIPTION,
      size: existing.size && existing.size !== '-24' ? existing.size : '-24 (1-1/2")',
      angle: existing.angle || 'Not applicable',
      hoseType: 'Wire braid (1SN / SAE 100R1AT)',
      gatesCode: '24G1',
      supplierItemCode: existing.supplierItemCode || 'R1AT-24',
      threadType: existing.threadType || '',
      connectionType: existing.connectionType || '',
      technicalNotes: existing.technicalNotes
        ? `${existing.technicalNotes.replace(/\s*·\s*Gates 24G1.*$/i, '')} · ${targetNotes}`.slice(0, 1500)
        : targetNotes,
      isSample: false,
      stockItemCode: existing.stockItemCode || 'F68694',
      mainCategory: existing.mainCategory,
      subcategory: existing.subcategory,
      brand: existing.brand || 'Gates',
      uom: existing.uom,
      avgMonthlyDemand: existing.avgMonthlyDemand,
      averageCost: existing.averageCost,
      qtyOnHand: existing.qtyOnHand,
      minStock: existing.minStock,
      maxStock: existing.maxStock,
      binLocation: existing.binLocation,
      bulkLocation: existing.bulkLocation,
      fastMoverStatus: existing.fastMoverStatus,
      stockAlertStatus: existing.stockAlertStatus,
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'fittings', existing.id), {
      ...updatedData,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      void clearCachedWorkspaceSnapshot();
      onProgress?.('Synced Gates 24G1 (HHWC0038) to catalogue', 1, 1);
      return { updated: true, inserted: false };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
      return { updated: false, inserted: false };
    }
  }

  const newEntry: FittingInput = sanitizeFittingInput({
    jachrisCode: 'HHWC0038',
    regularCode: 'Wire braid hose 1-1/2in',
    category: 'Hose',
    description: GATES_24G1_DESCRIPTION,
    size: '-24 (1-1/2")',
    angle: 'Not applicable',
    hoseType: 'Wire braid (1SN / SAE 100R1AT)',
    gatesCode: '24G1',
    supplierItemCode: 'R1AT-24',
    threadType: '',
    connectionType: '',
    technicalNotes: targetNotes,
    isSample: false,
    stockItemCode: 'F68694',
    brand: 'Gates',
  });

  const summary = await bulkImportFittings(
    [newEntry],
    'update-duplicates',
    existingCatalogue,
    (processed, total) => onProgress?.('Adding Gates 24G1 (HHWC0038) to catalogue', processed, total)
  );
  return { updated: summary.updated > 0, inserted: summary.inserted > 0 };
}

export interface OemPeerBrandsSyncResult {
  inserted: number;
  updatedExisting: number;
  enrichedExistingCount: number;
  mergedDuplicatesCount: number;
  deletedDuplicatesCount: number;
  skippedDuplicates: number;
  fluiconnectoCount: number;
  parkerCount: number;
  alfagommaCount: number;
  catKomatsuCount: number;
  totalCatalogItems: number;
}

const PEER_OEM_BRANDS = new Set([
  'FLUICONNECTO',
  'PARKER',
  'ALFAGOMMA',
  'CATERPILLAR (CAT)',
  'KOMATSU',
]);

const STALE_ERRONEOUS_OEM_CODES = new Set(['8T6870', '1P3706', '0737111240']);

function mergeTechnicalNotesText(existingNotes: string, extraNote: string): string {
  const a = existingNotes.trim();
  const b = extraNote.trim();
  if (!b) return a;
  if (!a) return b.slice(0, 1500);
  if (a.toUpperCase().includes(b.toUpperCase())) return a;
  return `${a} · ${b}`.slice(0, 1500);
}

function scoreCanonicalSurvivor(rec: FittingRecord, linkedIds: Set<string>): number {
  let score = 0;
  if (linkedIds.has(rec.id)) score += 1000;
  if (rec.stockItemCode?.trim()) score += 250;
  if (rec.jachrisCode?.trim()) score += 120;
  if (rec.supplierItemCode?.trim() && !isGenericHazmatLabel(rec.supplierItemCode)) score += 80;
  if (rec.gatesCode?.trim()) score += 40;
  if (rec.brand?.trim() && !isGenericBrandLabel(rec.brand)) score += 30;
  if (rec.description?.trim()) score += 15;
  if (rec.technicalNotes?.trim()) score += 10;
  return score;
}

function mergeFittingFields(
  base: FittingRecord,
  incoming: Partial<FittingInput>,
  options?: { overwriteAuthoritativeSpecs?: boolean }
): FittingInput {
  const baseBrand = normalizeBrandName(base.brand);
  const incomingBrand = normalizeBrandName(incoming.brand);
  const nextBrand =
    isGenericBrandLabel(baseBrand) && !isGenericBrandLabel(incomingBrand)
      ? incomingBrand
      : baseBrand || incomingBrand;

  const baseSup = (base.supplierItemCode || '').trim();
  const incSup = (incoming.supplierItemCode || '').trim();
  const nextSupplier =
    baseSup && !isGenericHazmatLabel(baseSup)
      ? baseSup
      : !isGenericHazmatLabel(incSup)
        ? incSup
        : (base.regularCode || incoming.regularCode || base.gatesCode || incoming.gatesCode || '').trim();

  const overwriteSpecs = Boolean(options?.overwriteAuthoritativeSpecs);
  const nextNotes = incoming.technicalNotes
    ? overwriteSpecs && base.technicalNotes?.trim()
      ? incoming.technicalNotes
      : mergeTechnicalNotesText(base.technicalNotes || '', incoming.technicalNotes)
    : base.technicalNotes || '';

  return sanitizeFittingInput({
    ...base,
    jachrisCode: base.jachrisCode?.trim() ? base.jachrisCode : incoming.jachrisCode || '',
    regularCode: base.regularCode?.trim() ? base.regularCode : incoming.regularCode || '',
    stockItemCode: base.stockItemCode?.trim() ? base.stockItemCode : incoming.stockItemCode || '',
    gatesCode:
      overwriteSpecs && incoming.gatesCode
        ? incoming.gatesCode
        : base.gatesCode?.trim()
          ? base.gatesCode
          : incoming.gatesCode || '',
    supplierItemCode: nextSupplier,
    brand: nextBrand,
    category:
      overwriteSpecs && incoming.category
        ? incoming.category
        : base.category && base.category !== 'Other'
          ? base.category
          : incoming.category || base.category,
    mainCategory:
      overwriteSpecs && incoming.mainCategory
        ? incoming.mainCategory
        : base.mainCategory || incoming.mainCategory,
    subcategory:
      overwriteSpecs && incoming.subcategory
        ? incoming.subcategory
        : base.subcategory?.trim()
          ? base.subcategory
          : incoming.subcategory || '',
    description:
      overwriteSpecs && incoming.description
        ? incoming.description
        : base.description?.trim()
          ? base.description
          : incoming.description || '',
    size:
      overwriteSpecs && incoming.size
        ? incoming.size
        : base.size?.trim()
          ? base.size
          : incoming.size || '',
    angle:
      overwriteSpecs && incoming.angle
        ? incoming.angle
        : base.angle?.trim()
          ? base.angle
          : incoming.angle || '',
    hoseType:
      overwriteSpecs && incoming.hoseType
        ? incoming.hoseType
        : base.hoseType?.trim()
          ? base.hoseType
          : incoming.hoseType || '',
    threadType:
      overwriteSpecs && incoming.threadType
        ? incoming.threadType
        : base.threadType?.trim()
          ? base.threadType
          : incoming.threadType || '',
    connectionType:
      overwriteSpecs && incoming.connectionType
        ? incoming.connectionType
        : base.connectionType?.trim()
          ? base.connectionType
          : incoming.connectionType || '',
    technicalNotes: nextNotes,
    isSample: false,
  });
}

function fittingInputSignature(f: FittingInput): string {
  return JSON.stringify([
    f.jachrisCode || '',
    f.regularCode || '',
    f.category || '',
    f.description || '',
    f.size || '',
    f.angle || '',
    f.hoseType || '',
    f.gatesCode || '',
    f.supplierItemCode || '',
    f.threadType || '',
    f.connectionType || '',
    f.technicalNotes || '',
    f.stockItemCode || '',
    f.mainCategory || '',
    f.subcategory || '',
    f.brand || '',
    Boolean(f.isSample),
  ]);
}

/**
 * Idempotently merges Fluiconnecto, Parker Hannifin, Alfagomma, and CAT/Komatsu OEM
 * catalogues & cross-references into `fittings` WITHOUT overwriting existing Hazmat
 * `supplierItemCode` values, while normalizing brand categories and deduplicating/merging
 * overlapping records across CSV, Hazmat STOCK, HAW, and Mining Stock datasets.
 */
export async function syncOemAndPeerBrandsCatalog(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void,
  existingStockItems: StockItemRecord[] = []
): Promise<OemPeerBrandsSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.(
    'Loading Fluiconnecto, Parker, Alfagomma & CAT/Komatsu OEM catalogues...',
    0,
    1
  );

  const [masterStockRaw, peerModule] = await Promise.all([
    loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]),
    import('../../data/oemAndPeerBrandsCatalogue'),
  ]);

  let masterStock = masterStockRaw;
  if (masterStock.length === 0 && existingHazmatStock.length > 0) {
    masterStock = buildHazmatMasterList(existingHazmatStock);
  }

  const {
    buildOemAndPeerBrandsCatalogueInputs,
    buildPeerOemHazmatCrossRefEnrichment,
  } = peerModule;

  const hazmatIndex = masterStock.length > 0 ? createHazmatIndex(masterStock) : undefined;
  const brandItems = buildOemAndPeerBrandsCatalogueInputs(masterStock);
  const brandItemByKey = new Map<string, FittingInput>();
  for (const bi of brandItems) {
    const bUp = normalizeBrandName(bi.brand).toUpperCase();
    const cmp = compactCode(bi.regularCode || bi.supplierItemCode || bi.gatesCode);
    if (bUp && cmp) brandItemByKey.set(`${bUp}|${cmp}`, bi);
  }

  const linkedStockFittingIds = new Set(
    existingStockItems.map((s) => s.fittingId).filter((id): id is string => Boolean(id))
  );

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const updatesById = new Map<string, FittingInput>();
  const deleteIds = new Set<string>();
  const survivingById = new Map<string, FittingRecord>(nonSample.map((r) => [r.id, { ...r }]));

  let enrichedExistingCount = 0;
  let mergedDuplicatesCount = 0;

  // Step 1: Clean up stale erroneous Turn-1 CAT/Komatsu hardware records (if unlinked) & deduplicate overlapping docs
  for (const rec of nonSample) {
    const normBrandUp = normalizeBrandName(rec.brand).toUpperCase();
    const cmpReg = compactCode(rec.regularCode);
    if (
      (normBrandUp === 'CATERPILLAR (CAT)' || normBrandUp === 'KOMATSU') &&
      STALE_ERRONEOUS_OEM_CODES.has(cmpReg) &&
      !linkedStockFittingIds.has(rec.id) &&
      !rec.stockItemCode?.trim() &&
      !rec.jachrisCode?.trim()
    ) {
      deleteIds.add(rec.id);
      survivingById.delete(rec.id);
    }
  }

  // Deduplicate existing docs sharing same stockItemCode, same (brand + compactCode), or Turn-1 KOMF* collision
  const activeRecords = Array.from(survivingById.values());
  const byDedupGroup = new Map<string, FittingRecord[]>();
  const assignToGroup = (groupKey: string, rec: FittingRecord) => {
    const list = byDedupGroup.get(groupKey) || [];
    if (!list.some((x) => x.id === rec.id)) list.push(rec);
    byDedupGroup.set(groupKey, list);
  };

  for (const rec of activeRecords) {
    const stCmp = compactCode(rec.stockItemCode);
    if (stCmp) assignToGroup(`STK:${stCmp}`, rec);

    const normBrandUp = normalizeBrandName(rec.brand).toUpperCase();
    const primaryCmp = compactCode(rec.regularCode || rec.gatesCode || rec.supplierItemCode);
    if (primaryCmp && normBrandUp && !isGenericBrandLabel(normBrandUp)) {
      assignToGroup(`BR:${normBrandUp}|${primaryCmp}`, rec);
    }
    if (/^KOMF(90|45)?\d{4}$/.test(primaryCmp)) {
      assignToGroup(`KOMF:${primaryCmp}`, rec);
    }
  }

  for (const group of byDedupGroup.values()) {
    const alive = group.filter((g) => survivingById.has(g.id));
    if (alive.length <= 1) continue;
    alive.sort((a, b) => scoreCanonicalSurvivor(b, linkedStockFittingIds) - scoreCanonicalSurvivor(a, linkedStockFittingIds));
    const survivor = alive[0];
    let mergedRec: FittingRecord = { ...survivor };
    for (let i = 1; i < alive.length; i++) {
      const dup = alive[i];
      if (linkedStockFittingIds.has(dup.id)) continue;
      const mergedInput = mergeFittingFields(mergedRec, dup);
      mergedRec = { ...mergedRec, ...mergedInput };
      deleteIds.add(dup.id);
      survivingById.delete(dup.id);
      mergedDuplicatesCount++;
    }
    survivingById.set(survivor.id, mergedRec);
    updatesById.set(survivor.id, sanitizeFittingInput(mergedRec));
  }

  // Step 2: Normalize brands, repair generic Hazmat supplierItemCodes, apply cross-ref enrichments & correct OEM specs on surviving docs
  for (const rec of Array.from(survivingById.values())) {
    let working: FittingRecord = { ...rec };
    let modified = false;

    const normBrand = normalizeBrandName(working.brand);
    if (normBrand !== (working.brand || '')) {
      working.brand = normBrand;
      modified = true;
    }

    // Repair generic Hazmat labels such as "JIC/SAE REDUCER" that previously leaked into supplierItemCode
    if (isGenericHazmatLabel(working.supplierItemCode)) {
      const fallbackCode = (
        working.regularCode ||
        working.gatesCode ||
        working.stockItemCode ||
        working.jachrisCode ||
        ''
      ).trim();
      const hazHit =
        hazmatIndex && fallbackCode ? hazmatIndex.byCode.get(compactCode(fallbackCode))?.[0] : undefined;
      const cleanHaz =
        hazHit && !isGenericHazmatLabel(hazHit.hazmatCode)
          ? hazHit.hazmatCode.trim()
          : hazHit && !isGenericHazmatLabel(hazHit.stockCode)
            ? hazHit.stockCode.trim()
            : fallbackCode;
      working.supplierItemCode = cleanHaz.slice(0, 80);
      modified = true;
    }

    const normBrandUp = normBrand.toUpperCase();
    const cmpReg = compactCode(working.regularCode);
    const matchedBrandItem = brandItemByKey.get(`${normBrandUp}|${cmpReg}`);
    if (matchedBrandItem) {
      const merged = mergeFittingFields(working, matchedBrandItem, {
        overwriteAuthoritativeSpecs: true,
      });
      if (fittingInputSignature(merged) !== fittingInputSignature(sanitizeFittingInput(working))) {
        working = { ...working, ...merged };
        modified = true;
      }
    } else if (!PEER_OEM_BRANDS.has(normBrandUp)) {
      const primaryCode = (
        working.supplierItemCode ||
        working.regularCode ||
        working.gatesCode ||
        working.jachrisCode ||
        ''
      ).trim();
      const stockCode = (working.stockItemCode || '').trim();
      const enrichment = buildPeerOemHazmatCrossRefEnrichment(primaryCode, stockCode);
      if (enrichment) {
        const nextNotes = mergeTechnicalNotesText(
          working.technicalNotes || '',
          `Cross-Ref: ${enrichment.crossRefNote}`
        );
        const nextBrand =
          enrichment.preferredBrand && isGenericBrandLabel(working.brand)
            ? enrichment.preferredBrand
            : working.brand || '';
        if (nextNotes !== (working.technicalNotes || '') || nextBrand !== (working.brand || '')) {
          working.technicalNotes = nextNotes;
          working.brand = nextBrand;
          enrichedExistingCount++;
          modified = true;
        }
      }
    }

    if (modified || updatesById.has(working.id)) {
      const sanitized = sanitizeFittingInput({ ...working, isSample: false });
      if (fittingInputSignature(sanitized) !== fittingInputSignature(sanitizeFittingInput(rec))) {
        updatesById.set(working.id, sanitized);
        survivingById.set(working.id, { ...working, ...sanitized });
      }
    }
  }

  // Step 3: Build lookup maps across ALL surviving docs and merge/insert every Fluiconnecto, Parker, Alfagomma, CAT/Komatsu item
  const survivors = Array.from(survivingById.values());
  const byStockCode = new Map<string, FittingRecord>();
  const byBrandCompact = new Map<string, FittingRecord>();
  const byPrimaryCompact = new Map<string, FittingRecord>();

  const registerSurvivor = (rec: FittingRecord) => {
    const stCmp = compactCode(rec.stockItemCode);
    if (stCmp && !byStockCode.has(stCmp)) byStockCode.set(stCmp, rec);
    const brandUp = normalizeBrandName(rec.brand).toUpperCase();
    for (const raw of [rec.regularCode, rec.gatesCode, rec.supplierItemCode]) {
      const cmp = compactCode(raw);
      if (!cmp) continue;
      if (brandUp && !isGenericBrandLabel(brandUp) && !byBrandCompact.has(`${brandUp}|${cmp}`)) {
        byBrandCompact.set(`${brandUp}|${cmp}`, rec);
      }
      if (!byPrimaryCompact.has(cmp)) {
        byPrimaryCompact.set(cmp, rec);
      }
    }
  };
  for (const rec of survivors) {
    registerSurvivor(rec);
  }

  const toInsert: FittingInput[] = [];
  let skippedDuplicates = 0;

  for (const item of brandItems) {
    const brandUp = normalizeBrandName(item.brand).toUpperCase();
    const cmpReg = compactCode(item.regularCode);
    const cmpGates = compactCode(item.gatesCode);
    const cmpSup = compactCode(item.supplierItemCode);
    const cmpStock = compactCode(item.stockItemCode);

    let existing: FittingRecord | undefined =
      (cmpStock ? byStockCode.get(cmpStock) : undefined) ||
      (cmpReg ? byBrandCompact.get(`${brandUp}|${cmpReg}`) : undefined) ||
      (cmpSup ? byBrandCompact.get(`${brandUp}|${cmpSup}`) : undefined);

    if (!existing) {
      const candidate =
        (cmpReg ? byPrimaryCompact.get(cmpReg) : undefined) ||
        (cmpGates && cmpGates === cmpReg ? byPrimaryCompact.get(cmpGates) : undefined);
      if (candidate) {
        const candBrandUp = normalizeBrandName(candidate.brand).toUpperCase();
        if (isGenericBrandLabel(candBrandUp) || candBrandUp === brandUp) {
          existing = candidate;
        }
      }
    }

    if (existing) {
      const merged = mergeFittingFields(existing, item, {
        overwriteAuthoritativeSpecs:
          normalizeBrandName(existing.brand).toUpperCase() === brandUp ||
          isGenericBrandLabel(existing.brand),
      });
      if (fittingInputSignature(merged) !== fittingInputSignature(sanitizeFittingInput(existing))) {
        updatesById.set(existing.id, merged);
        const updatedRec: FittingRecord = { ...existing, ...merged };
        survivingById.set(existing.id, updatedRec);
        registerSurvivor(updatedRec);
      } else {
        skippedDuplicates++;
      }
      continue;
    }

    if (!item.supplierItemCode && hazmatIndex && cmpReg) {
      const hit = hazmatIndex.byCode.get(cmpReg)?.[0];
      const rawHaz = (hit?.hazmatCode || '').trim();
      const rawStk = (hit?.stockCode || '').trim();
      const resolvedHaz = !isGenericHazmatLabel(rawHaz) ? rawHaz : rawStk;
      if (resolvedHaz && !isGenericHazmatLabel(resolvedHaz)) {
        item.supplierItemCode = resolvedHaz.slice(0, 80);
      }
    }

    toInsert.push(item);
  }

  const CHUNK_SIZE = 380;

  // Commit duplicate/stale deletions first
  const deleteList = Array.from(deleteIds);
  for (let i = 0; i < deleteList.length; i += CHUNK_SIZE) {
    const chunk = deleteList.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const delId of chunk) {
      batch.delete(doc(db, 'fittings', delId));
    }
    try {
      await batch.commit();
      onProgress?.(
        'Removing merged duplicate & outdated OEM records',
        Math.min(i + chunk.length, deleteList.length),
        deleteList.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'fittings');
    }
  }

  // Commit merged updates
  const updates = Array.from(updatesById.entries())
    .filter(([id]) => !deleteIds.has(id))
    .map(([id, data]) => ({ id, data }));

  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Enriching Hazmat, Brand & OEM cross-reference records',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  // Insert remaining net-new records
  let inserted = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      Array.from(survivingById.values()),
      (processed, total) =>
        onProgress?.('Adding verified Fluiconnecto, Parker, Alfagomma & CAT/Komatsu codes', processed, total)
    );
    inserted = summary.inserted;
    skippedDuplicates += summary.skipped;
  }

  if (deleteList.length > 0 || updates.length > 0 || inserted > 0) {
    void clearCachedWorkspaceSnapshot();
  }

  return {
    inserted,
    updatedExisting: updates.length,
    enrichedExistingCount,
    mergedDuplicatesCount,
    deletedDuplicatesCount: deleteList.length,
    skippedDuplicates,
    fluiconnectoCount: brandItems.filter((i) => i.brand === 'Fluiconnecto').length,
    parkerCount: brandItems.filter((i) => i.brand === 'Parker').length,
    alfagommaCount: brandItems.filter((i) => i.brand === 'Alfagomma').length,
    catKomatsuCount: brandItems.filter(
      (i) => i.brand === 'Caterpillar (CAT)' || i.brand === 'Komatsu'
    ).length,
    totalCatalogItems: brandItems.length,
  };
}

export interface GatesAndJachrisExpandedSyncResult {
  inserted: number;
  updatedExisting: number;
  skippedDuplicates: number;
  gatesCount: number;
  jachrisCount: number;
  totalCatalogItems: number;
}

/**
 * Idempotently merges expanded Gates (ferrules, hoses, MegaCrimp/GlobalSpiral couplings)
 * and Jachris adapter dash sizes into `fittings` without overwriting existing Hazmat
 * `supplierItemCode`, Mining Stock links, or peer OEM brand records.
 */
export async function syncGatesAndJachrisExpandedCatalog(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<GatesAndJachrisExpandedSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading expanded Gates & Jachris manufacturer dash catalogues...', 0, 1);

  const [masterStockRaw, expandedModule] = await Promise.all([
    loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]),
    import('../../data/gatesAndJachrisExpandedCatalogue'),
  ]);

  let masterStock = masterStockRaw;
  if (masterStock.length === 0 && existingHazmatStock.length > 0) {
    masterStock = buildHazmatMasterList(existingHazmatStock);
  }

  const hazmatIndex = masterStock.length > 0 ? createHazmatIndex(masterStock) : undefined;
  const brandItems = expandedModule.buildGatesAndJachrisExpandedInputs(masterStock);

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const byBrandCompact = new Map<string, FittingRecord>();
  const byPrimaryCompact = new Map<string, FittingRecord>();

  for (const rec of nonSample) {
    const brandUp = normalizeBrandName(rec.brand).toUpperCase();
    for (const raw of [rec.regularCode, rec.jachrisCode, rec.supplierItemCode, rec.gatesCode]) {
      const cmp = compactCode(raw);
      if (!cmp) continue;
      if (brandUp && !isGenericBrandLabel(brandUp) && !byBrandCompact.has(`${brandUp}|${cmp}`)) {
        byBrandCompact.set(`${brandUp}|${cmp}`, rec);
      }
      if (!byPrimaryCompact.has(cmp) && (raw === rec.regularCode || raw === rec.jachrisCode || brandUp === 'GATES' || brandUp === 'JACHRIS' || isGenericBrandLabel(brandUp))) {
        byPrimaryCompact.set(cmp, rec);
      }
    }
  }

  const updatesById = new Map<string, FittingInput>();
  const toInsert: FittingInput[] = [];
  let skippedDuplicates = 0;

  for (const item of brandItems) {
    const brandUp = normalizeBrandName(item.brand).toUpperCase();
    const cmpReg = compactCode(item.regularCode);
    const cmpJach = compactCode(item.jachrisCode);
    const cmpSup = compactCode(item.supplierItemCode);

    let existing: FittingRecord | undefined =
      (cmpReg ? byBrandCompact.get(`${brandUp}|${cmpReg}`) : undefined) ||
      (cmpJach ? byBrandCompact.get(`${brandUp}|${cmpJach}`) : undefined) ||
      (cmpSup ? byBrandCompact.get(`${brandUp}|${cmpSup}`) : undefined);

    if (!existing && cmpReg) {
      const candidate = byPrimaryCompact.get(cmpReg) || (cmpJach ? byPrimaryCompact.get(cmpJach) : undefined);
      if (candidate) {
        const candBrandUp = normalizeBrandName(candidate.brand).toUpperCase();
        if (isGenericBrandLabel(candBrandUp) || candBrandUp === brandUp) {
          existing = candidate;
        }
      }
    }

    if (existing) {
      const merged = mergeFittingFields(existing, item, {
        overwriteAuthoritativeSpecs:
          normalizeBrandName(existing.brand).toUpperCase() === brandUp ||
          isGenericBrandLabel(existing.brand),
      });
      if (fittingInputSignature(merged) !== fittingInputSignature(sanitizeFittingInput(existing))) {
        updatesById.set(existing.id, merged);
      } else {
        skippedDuplicates++;
      }
      continue;
    }

    if (!item.supplierItemCode && hazmatIndex && cmpReg) {
      const hit = hazmatIndex.byCode.get(cmpReg)?.[0];
      const rawHaz = (hit?.hazmatCode || '').trim();
      const rawStk = (hit?.stockCode || '').trim();
      const resolvedHaz = !isGenericHazmatLabel(rawHaz) ? rawHaz : rawStk;
      if (resolvedHaz && !isGenericHazmatLabel(resolvedHaz)) {
        item.supplierItemCode = resolvedHaz.slice(0, 80);
      }
    }

    toInsert.push(item);
  }

  const updates = Array.from(updatesById.entries()).map(([id, data]) => ({ id, data }));
  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Enriching Gates & Jachris dash records',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) =>
        onProgress?.('Adding verified Gates & Jachris dash sizes', processed, total)
    );
    inserted = summary.inserted;
    skippedDuplicates += summary.skipped;
  }

  if (updates.length > 0 || inserted > 0) {
    void clearCachedWorkspaceSnapshot();
  }

  return {
    inserted,
    updatedExisting: updates.length,
    skippedDuplicates,
    gatesCount: brandItems.filter((i) => i.brand === 'Gates').length,
    jachrisCount: brandItems.filter((i) => i.brand === 'Jachris').length,
    totalCatalogItems: brandItems.length,
  };
}

export interface GreaseNipplesSyncResult {
  inserted: number;
  updatedExisting: number;
  skippedDuplicates: number;
  umetaCount: number;
  nippleShopCount: number;
  totalCatalogItems: number;
}

/**
 * Idempotently merges verified UMETA (GK84 01/2016) and The Nipple Shop (Issue 7.1)
 * grease nipples and lubrication accessories into `fittings`.
 */
export async function syncGreaseNipplesCatalog(
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<GreaseNipplesSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading verified UMETA & The Nipple Shop grease nipple catalogues...', 0, 1);

  const greaseMod = await import('../../data/greaseNipplesCatalogue');
  const brandItems = greaseMod.buildGreaseNipplesCatalogueInputs();

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const byBrandCompact = new Map<string, FittingRecord>();
  for (const rec of nonSample) {
    const brandUp = normalizeBrandName(rec.brand).toUpperCase();
    const cmpReg = compactCode(rec.regularCode);
    if (brandUp && cmpReg && !byBrandCompact.has(`${brandUp}|${cmpReg}`)) {
      byBrandCompact.set(`${brandUp}|${cmpReg}`, rec);
    }
  }

  const updatesById = new Map<string, FittingInput>();
  const toInsert: FittingInput[] = [];
  let skippedDuplicates = 0;

  for (const item of brandItems) {
    const brandUp = normalizeBrandName(item.brand).toUpperCase();
    const cmpReg = compactCode(item.regularCode);
    const existing = cmpReg ? byBrandCompact.get(`${brandUp}|${cmpReg}`) : undefined;

    if (existing) {
      const merged = mergeFittingFields(existing, item, { overwriteAuthoritativeSpecs: true });
      if (fittingInputSignature(merged) !== fittingInputSignature(sanitizeFittingInput(existing))) {
        updatesById.set(existing.id, merged);
      } else {
        skippedDuplicates++;
      }
      continue;
    }

    toInsert.push(item);
  }

  const updates = Array.from(updatesById.entries()).map(([id, data]) => ({ id, data }));
  const CHUNK_SIZE = 380;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, 'fittings', op.id), {
        ...op.data,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(
        'Updating grease nipple cross-reference records',
        Math.min(i + chunk.length, updates.length),
        updates.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      nonSample,
      (processed, total) =>
        onProgress?.('Adding verified UMETA & The Nipple Shop grease nipples', processed, total)
    );
    inserted = summary.inserted;
    skippedDuplicates += summary.skipped;
  }

  if (updates.length > 0 || inserted > 0) {
    void clearCachedWorkspaceSnapshot();
  }

  return {
    inserted,
    updatedExisting: updates.length,
    skippedDuplicates,
    umetaCount: brandItems.filter((i) => i.brand === 'UMETA').length,
    nippleShopCount: brandItems.filter((i) => i.brand === 'The Nipple Shop').length,
    totalCatalogItems: brandItems.length,
  };
}
