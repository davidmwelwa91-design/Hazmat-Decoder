import {
  collection,
  doc,
  DocumentData,
  getDocs,
  limit,
  orderBy,
  Query,
  query,
  QueryDocumentSnapshot,
  QuerySnapshot,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  getDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, withFirestoreRetry } from '../firebase';
import { clearCachedWorkspaceSnapshot } from '../localCache';
import { compactCode } from '../codeNormalization';
import { normalizeBrandName } from '../brandNormalization';
import { buildHazmatMasterList } from '../hazmatMatcher';
import { DEFAULT_FAST_MOVER_SETTINGS } from '../stockClassifier';
import {
  AppSettings,
  FastMoverSettings,
  FastMoverStatus,
  FittingInput,
  FittingRecord,
  GatesReferenceInput,
  GatesReferenceRecord,
  HazmatPriceRecord,
  HazmatStockInput,
  HazmatStockRecord,
  StockAlertStatus,
  StockImportHistoryEntry,
  StockItemRecord,
  StockMainCategory,
} from '../../types/fitting';

// Blueprint maxLength constants (Validation Synchronicity)
export const LIMITS = {
  id: 128,
  jachrisCode: 120,
  regularCode: 120,
  category: 80,
  description: 500,
  size: 60,
  angle: 40,
  hoseType: 80,
  gatesCode: 80,
  supplierItemCode: 80,
  threadType: 80,
  connectionType: 80,
  technicalNotes: 1500,
};

export const VALID_STOCK_MAIN_CATEGORIES: ReadonlySet<StockMainCategory> = new Set<StockMainCategory>([
  'Hydraulic hoses',
  'Hydraulic fittings and adapters',
  'Hydraulic couplings',
  'Hydraulic accessories',
  'Hydraulic components',
  'Other workshop consumables',
  'Unclassified',
]);

export const VALID_STOCK_ALERT_STATUSES: ReadonlySet<StockAlertStatus> = new Set<StockAlertStatus>([
  'CRITICAL',
  'REORDER',
  'LOW STOCK',
  'ADEQUATE',
  'NO MIN',
]);

export function safeMainCategory(val: unknown): StockMainCategory {
  return typeof val === 'string' && VALID_STOCK_MAIN_CATEGORIES.has(val as StockMainCategory)
    ? (val as StockMainCategory)
    : 'Unclassified';
}

export function safeFastMoverStatus(val: unknown): FastMoverStatus {
  return val === 'FAST MOVER' ? 'FAST MOVER' : 'NON-FAST MOVER';
}

export function safeStockAlertStatus(val: unknown): StockAlertStatus {
  return typeof val === 'string' && VALID_STOCK_ALERT_STATUSES.has(val as StockAlertStatus)
    ? (val as StockAlertStatus)
    : 'NO MIN';
}

export function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function sanitizeNum(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.round(val * 10000) / 10000 : 0;
}

export function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function isValidFirestoreDocId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= LIMITS.id &&
    /^[a-zA-Z0-9_-]+$/.test(id)
  );
}

export function isFirestoreTimestampLike(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const obj = val as { toMillis?: unknown; seconds?: unknown };
  return typeof obj.toMillis === 'function' || typeof obj.seconds === 'number';
}

export function isFirestoreTimestampInstance(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  if (val instanceof Timestamp) return true;
  const obj = val as { toDate?: unknown; toMillis?: unknown };
  return typeof obj.toDate === 'function' && typeof obj.toMillis === 'function';
}

export function makeSafeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  const base = cleaned.slice(0, 90) || 'fit';
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base}_${suffix}`.slice(0, LIMITS.id);
}

export function makeDeterministicFittingId(input: {
  jachrisCode: string;
  regularCode: string;
  gatesCode: string;
  supplierItemCode: string;
  stockItemCode?: string;
}): string {
  const stockCode = (input.stockItemCode || '').trim();
  const primary =
    input.jachrisCode.trim() ||
    input.gatesCode.trim() ||
    input.regularCode.trim() ||
    input.supplierItemCode.trim() ||
    stockCode ||
    'item';
  const slug = primary
    .toUpperCase()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  const composite = `${input.jachrisCode}|${input.gatesCode}|${input.regularCode}|${input.supplierItemCode}|${stockCode}`.toUpperCase();
  const h = shortHash(composite);
  return `fit_${slug || 'rec'}_${h}`.slice(0, LIMITS.id);
}

export function sanitizeFittingInput(input: Partial<FittingInput>): FittingInput {
  const base: FittingInput = {
    jachrisCode: cleanStr(input.jachrisCode, LIMITS.jachrisCode),
    regularCode: cleanStr(input.regularCode, LIMITS.regularCode),
    category: cleanStr(input.category, LIMITS.category),
    description: cleanStr(input.description, LIMITS.description),
    size: cleanStr(input.size, LIMITS.size),
    angle: cleanStr(input.angle, LIMITS.angle),
    hoseType: cleanStr(input.hoseType, LIMITS.hoseType),
    gatesCode: cleanStr(input.gatesCode, LIMITS.gatesCode),
    supplierItemCode: cleanStr(input.supplierItemCode, LIMITS.supplierItemCode),
    threadType: cleanStr(input.threadType, LIMITS.threadType),
    connectionType: cleanStr(input.connectionType, LIMITS.connectionType),
    technicalNotes: cleanStr(input.technicalNotes, LIMITS.technicalNotes),
    isSample: Boolean(input.isSample),
  };
  if (input.stockItemCode !== undefined) base.stockItemCode = cleanStr(input.stockItemCode, 120);
  if (input.mainCategory !== undefined) {
    base.mainCategory = safeMainCategory(input.mainCategory);
  }
  if (input.subcategory !== undefined) base.subcategory = cleanStr(input.subcategory, 100);
  if (input.brand !== undefined) base.brand = cleanStr(normalizeBrandName(cleanStr(input.brand, 100)), 100);
  if (input.uom !== undefined) base.uom = cleanStr(input.uom, 40);
  if (typeof input.avgMonthlyDemand === 'number') base.avgMonthlyDemand = sanitizeNum(input.avgMonthlyDemand);
  if (typeof input.averageCost === 'number') base.averageCost = sanitizeNum(input.averageCost);
  if (typeof input.qtyOnHand === 'number') base.qtyOnHand = sanitizeNum(input.qtyOnHand);
  if (typeof input.minStock === 'number') base.minStock = sanitizeNum(input.minStock);
  if (typeof input.maxStock === 'number') base.maxStock = sanitizeNum(input.maxStock);
  if (input.binLocation !== undefined) base.binLocation = cleanStr(input.binLocation, 60);
  if (input.bulkLocation !== undefined) base.bulkLocation = cleanStr(input.bulkLocation, 60);
  if (input.fastMoverStatus !== undefined) {
    base.fastMoverStatus = safeFastMoverStatus(input.fastMoverStatus);
  }
  if (input.stockAlertStatus !== undefined) {
    base.stockAlertStatus = safeStockAlertStatus(input.stockAlertStatus);
  }
  return base;
}

export async function fetchCatalogueSearchIndex(maxDocs = 25000): Promise<FittingRecord[]> {
  const path = 'fittings';
  const PAGE_LIMIT = 5000;
  try {
    const results: FittingRecord[] = [];
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

    while (results.length < maxDocs) {
      const batchLimit = Math.min(PAGE_LIMIT, maxDocs - results.length);
      const batchQuery: Query<DocumentData> = cursor
        ? query(collection(db, path), startAfter(cursor), limit(batchLimit))
        : query(collection(db, path), limit(batchLimit));
      const snap: QuerySnapshot<DocumentData> = await withFirestoreRetry(() =>
        getDocs(batchQuery)
      );
      for (const d of snap.docs) {
        results.push({ ...(d.data() as FittingRecord), id: d.id });
      }
      if (snap.docs.length < batchLimit) {
        break;
      }
      cursor = snap.docs[snap.docs.length - 1];
    }

    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchHazmatStockIndex(maxDocs = 5000): Promise<HazmatStockRecord[]> {
  const path = 'hazmatStock';
  try {
    const snap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, path), limit(Math.min(maxDocs, 5000))))
    );
    return snap.docs.map((d) => ({ ...(d.data() as HazmatStockRecord), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGatesReferencesIndex(maxDocs = 1000): Promise<GatesReferenceRecord[]> {
  const path = 'gatesReferences';
  try {
    const snap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, path), limit(Math.min(maxDocs, 5000))))
    );
    return snap.docs.map((d) => ({ ...(d.data() as GatesReferenceRecord), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAppSettings(): Promise<AppSettings | null> {
  const path = 'appSettings/global';
  try {
    const snap = await withFirestoreRetry(() => getDoc(doc(db, 'appSettings', 'global')));
    return snap.exists() ? (snap.data() as AppSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchStockItemsIndex(): Promise<StockItemRecord[]> {
  const path = 'stockItems';
  try {
    const snap = await withFirestoreRetry(() => getDocs(collection(db, path)));
    return snap.docs
      .map((d) => ({ ...(d.data() as StockItemRecord), id: d.id }))
      .sort((a, b) => (b.avgMonthlyDemand || 0) - (a.avgMonthlyDemand || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFastMoverSettings(): Promise<FastMoverSettings> {
  const path = 'fastMoverSettings/global';
  try {
    const snap = await withFirestoreRetry(() => getDoc(doc(db, 'fastMoverSettings', 'global')));
    if (!snap.exists()) {
      return {
        ...DEFAULT_FAST_MOVER_SETTINGS,
        updatedBy: '',
      };
    }
    return snap.data() as FastMoverSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchStockImportHistory(): Promise<StockImportHistoryEntry[]> {
  const path = 'importHistory';
  try {
    const snap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)))
    );
    return snap.docs.map((d) => d.data() as StockImportHistoryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function makeCompactHazmatPriceCode(code: string): string {
  return (code || '').trim().toUpperCase().replace(/[\s\-_./°º]+/g, '');
}

export function makeDeterministicHazmatPriceId(hazmatCode: string): string {
  const c = makeCompactHazmatPriceCode(hazmatCode) || 'ITEM';
  const slug = c
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `hp_${slug || 'item'}_${shortHash(c)}`.slice(0, 128);
}

export async function fetchHazmatPrices(): Promise<HazmatPriceRecord[]> {
  const path = 'hazmatPrices';
  try {
    const snap = await withFirestoreRetry(() => getDocs(collection(db, path)));
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HazmatPriceRecord, 'id'>),
      }))
      .sort((a, b) => a.hazmatCode.localeCompare(b.hazmatCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function clearSampleFittings(): Promise<number> {
  const path = 'fittings';
  try {
    const snap = await getDocs(query(collection(db, path), where('isSample', '==', true)));
    if (snap.empty) return 0;

    let deleted = 0;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const chunk = docs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
        deleted++;
      }
      await batch.commit();
    }
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface BulkImportSummary {
  inserted: number;
  updated: number;
  skipped: number;
  errors: number;
}

function makeFittingDedupKey(input: {
  jachrisCode: string;
  gatesCode: string;
  regularCode: string;
  supplierItemCode: string;
  stockItemCode?: string;
}): string {
  const j = compactCode(input.jachrisCode);
  const r = compactCode(input.regularCode);
  const g = compactCode(input.gatesCode);
  const s = compactCode(input.supplierItemCode);
  const st = compactCode(input.stockItemCode);
  if (j && !r && !g && !s && !st) return `J:${j}`;
  return `C:${j}|${g}|${r}|${s}|${st}`;
}

export interface BulkFittingOperation {
  type: 'set' | 'update';
  id: string;
  data: FittingInput;
}

export function planBulkFittingOperations(
  rows: FittingInput[],
  mode: 'skip-duplicates' | 'update-duplicates',
  existingCatalogue: FittingRecord[]
): { operations: BulkFittingOperation[]; summary: BulkImportSummary } {
  const existingById = new Map<string, FittingRecord>();
  const existingByKey = new Map<string, FittingRecord>();
  const existingByJachris = new Map<string, FittingRecord[]>();
  for (const rec of existingCatalogue) {
    existingById.set(rec.id, rec);
    existingByKey.set(makeFittingDedupKey(rec), rec);
    const j = rec.jachrisCode.trim().toUpperCase();
    if (j) {
      const list = existingByJachris.get(j) || [];
      list.push(rec);
      existingByJachris.set(j, list);
    }
  }

  const seenInBatch = new Set<string>();
  const seenDocIds = new Set<string>();
  const summary: BulkImportSummary = { inserted: 0, updated: 0, skipped: 0, errors: 0 };
  const operations: BulkFittingOperation[] = [];

  for (const rawRow of rows) {
    const clean = sanitizeFittingInput({ ...rawRow, isSample: false });
    if (
      !clean.jachrisCode &&
      !clean.regularCode &&
      !clean.gatesCode &&
      !clean.supplierItemCode &&
      !clean.stockItemCode
    ) {
      summary.errors++;
      continue;
    }
    const key = makeFittingDedupKey(clean);
    if (seenInBatch.has(key)) {
      summary.skipped++;
      continue;
    }
    seenInBatch.add(key);

    let existing = existingByKey.get(key);
    if (!existing && clean.jachrisCode) {
      const jHits = existingByJachris.get(clean.jachrisCode.toUpperCase()) || [];
      if (jHits.length === 1) {
        const candidate = jHits[0];
        const hasMatchingReg =
          Boolean(clean.regularCode && candidate.regularCode) &&
          compactCode(clean.regularCode) === compactCode(candidate.regularCode);
        const hasMatchingSup =
          Boolean(clean.supplierItemCode && candidate.supplierItemCode) &&
          compactCode(clean.supplierItemCode) === compactCode(candidate.supplierItemCode);
        const conflictReg =
          Boolean(clean.regularCode && candidate.regularCode) &&
          compactCode(clean.regularCode) !== compactCode(candidate.regularCode);
        const conflictSup =
          Boolean(clean.supplierItemCode && candidate.supplierItemCode) &&
          compactCode(clean.supplierItemCode) !== compactCode(candidate.supplierItemCode);
        if ((hasMatchingReg || hasMatchingSup) && !conflictReg && !conflictSup) {
          existing = candidate;
        }
      }
    }

    const deterministicId = makeDeterministicFittingId(clean);
    if (!existing) {
      existing = existingById.get(deterministicId);
    }

    if (existing) {
      if (mode === 'skip-duplicates' || seenDocIds.has(existing.id)) {
        summary.skipped++;
        continue;
      }
      seenDocIds.add(existing.id);
      operations.push({ type: 'update', id: existing.id, data: clean });
      summary.updated++;
    } else {
      if (seenDocIds.has(deterministicId)) {
        summary.skipped++;
        continue;
      }
      seenDocIds.add(deterministicId);
      operations.push({ type: 'set', id: deterministicId, data: clean });
      summary.inserted++;
    }
  }

  return { operations, summary };
}

export async function bulkImportFittings(
  rows: FittingInput[],
  mode: 'skip-duplicates' | 'update-duplicates',
  existingCatalogue: FittingRecord[],
  onProgress?: (processed: number, total: number) => void
): Promise<BulkImportSummary> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const { operations, summary } = planBulkFittingOperations(rows, mode, existingCatalogue);

  const CHUNK_SIZE = 380;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const chunk = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, 'fittings', op.id);
      if (op.type === 'set') {
        batch.set(ref, {
          id: op.id,
          ...op.data,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(ref, {
          ...op.data,
          updatedAt: serverTimestamp(),
        });
      }
    }
    try {
      await batch.commit();
      onProgress?.(Math.min(i + chunk.length, operations.length), operations.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  if (operations.length > 0) {
    void clearCachedWorkspaceSnapshot();
  }
  return summary;
}

export async function bulkImportHazmatStock(
  items: HazmatStockInput[],
  existingStock: HazmatStockRecord[],
  onProgress?: (processed: number, total: number) => void,
  removeStale = false
): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const existingIds = new Set(existingStock.map((s) => s.id));
  const seenKeys = new Set<string>();
  const targetIds = new Set<string>();
  const toWrite: Array<{ id: string; data: HazmatStockInput; exists: boolean }> = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const stockCode = cleanStr(item.stockCode, 80);
    const customerStockCode = cleanStr(item.customerStockCode, 80);
    const hazmatCode = cleanStr(item.hazmatCode, 80);
    const itemDescription = cleanStr(item.itemDescription, 300);
    const section = cleanStr(item.section, 80);

    if (!stockCode && !customerStockCode && !hazmatCode) continue;

    const dedup = `${stockCode}|${customerStockCode}|${hazmatCode}`.toUpperCase();
    const uniqueDedup = seenKeys.has(dedup) ? `${dedup}|${idx}` : dedup;
    seenKeys.add(dedup);

    const slug = (customerStockCode || stockCode || hazmatCode || 'hs')
      .toUpperCase()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 60);
    const id = `hs_${slug}_${shortHash(uniqueDedup)}`.slice(0, LIMITS.id);

    targetIds.add(id);
    toWrite.push({
      id,
      exists: existingIds.has(id),
      data: { stockCode, customerStockCode, hazmatCode, itemDescription, section },
    });
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < toWrite.length; i += CHUNK_SIZE) {
    const chunk = toWrite.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, 'hazmatStock', op.id);
      if (op.exists) {
        batch.update(ref, {
          ...op.data,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          id: op.id,
          ...op.data,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    try {
      await batch.commit();
      onProgress?.(Math.min(i + chunk.length, toWrite.length), toWrite.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'hazmatStock');
    }
  }

  if (removeStale && toWrite.length > 0) {
    const staleIds = existingStock.filter((s) => !targetIds.has(s.id)).map((s) => s.id);
    for (let i = 0; i < staleIds.length; i += CHUNK_SIZE) {
      const chunk = staleIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const staleId of chunk) {
        batch.delete(doc(db, 'hazmatStock', staleId));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'hazmatStock');
      }
    }
  }

  return toWrite.length;
}

export async function bulkImportGatesReferences(
  refs: GatesReferenceInput[],
  onProgress?: (processed: number, total: number) => void
): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const CHUNK_SIZE = 380;
  let written = 0;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const chunk = refs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const abbreviation = cleanStr(item.abbreviation, 40);
      if (!abbreviation) continue;
      const number = cleanStr(item.number, 20);
      const description = cleanStr(item.description, 240);
      const slug = abbreviation.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
      const id = `gates_${slug}_${shortHash(abbreviation + '|' + number)}`.slice(0, LIMITS.id);
      batch.set(doc(db, 'gatesReferences', id), {
        id,
        abbreviation,
        number,
        description,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      written++;
    }
    try {
      await batch.commit();
      onProgress?.(Math.min(i + chunk.length, refs.length), refs.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'gatesReferences');
    }
  }
  return written;
}

export const HAZMAT_STOCK_FILE_PATH = '/assets/aistudio/STOCK_d02281dd';

export async function loadAuthoritativeHazmatMasterList(): Promise<HazmatStockInput[]> {
  const res = await fetch(HAZMAT_STOCK_FILE_PATH);
  if (!res.ok) {
    throw new Error(`Could not load Hazmat Stock file (${HAZMAT_STOCK_FILE_PATH}).`);
  }
  const csvText = await res.text();
  const { parseHazmatStockCsvText } = await import('../spreadsheet');
  const parsed = parseHazmatStockCsvText(csvText);
  return buildHazmatMasterList(parsed);
}
