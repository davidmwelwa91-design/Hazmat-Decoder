import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  Query,
  query,
  QueryConstraint,
  QueryDocumentSnapshot,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isFirestoreQuotaError, OperationType } from './firebase';
import { clearCachedWorkspaceSnapshot } from './localCache';
import { parseApiJsonResponse } from './apiResponse';
import {
  AiDecodingHistoryEntry,
  AppSettings,
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  GatesReferenceInput,
  GatesReferenceRecord,
  HazmatPriceInput,
  HazmatPriceRecord,
  HazmatStockInput,
  HazmatStockRecord,
  ProductCategoryRecord,
  SearchHistoryEntry,
  StockImportHistoryEntry,
  StockImportPreviewResult,
  StockItemInput,
  StockItemRecord,
  StockMainCategory,
  ThreadStandard,
  UserProfile,
  UserRole,
} from '../types/fitting';
import { SAMPLE_FITTINGS } from '../data/sampleFittings';
import { THREAD_GUIDES } from '../data/threadGuides';
import {
  buildStockImportPreview,
  parseFittingsCsvText,
  parseGatesCsvText,
  parseHazmatStockCsvText,
  parseStockCsvText,
} from './spreadsheet';
import {
  CANONICAL_CATEGORIES,
  inferBestCategoryFromDescription,
  inferFittingCategory,
} from './fittingClassifier';
import {
  computeFastMoverStatus,
  DEFAULT_FAST_MOVER_SETTINGS,
  DEFAULT_PRODUCT_CATEGORIES,
} from './stockClassifier';
import {
  applyHazmatMatchToFitting,
  buildHazmatMasterList,
  compactCode,
  createHazmatIndex,
  extractHazmatAttributes,
  HazmatIndex,
  hazmatStockItemToFittingInput,
  isGenericHazmatLabel,
  isHazmatItemRepresentedInCatalogue,
  matchFittingToHazmatEntry,
} from './hazmatMatcher';
import {
  isStockEligibleForFittingsCatalogue,
  stockItemToFittingInput,
} from './stockToCatalogue';
import { buildAeroquipCatalogueInputs } from '../data/aeroquipCatalogue';
import {
  buildHawIntertracoWeatherheadCatalogueInputs,
  buildHazmatCrossRefEnrichment,
  isGenericHazmatStubDescription,
} from '../data/hawIntertracoWeatherheadCatalogue';
import { loadAndBuildManuliCatalogueInputs } from './manuliCatalogue';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'DavidMwelwa91@gmail.com';

// Blueprint maxLength constants (Validation Synchronicity)
const LIMITS = {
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

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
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
  if (input.mainCategory !== undefined) base.mainCategory = input.mainCategory;
  if (input.subcategory !== undefined) base.subcategory = cleanStr(input.subcategory, 100);
  if (input.brand !== undefined) base.brand = cleanStr(input.brand, 100);
  if (input.uom !== undefined) base.uom = cleanStr(input.uom, 40);
  if (typeof input.avgMonthlyDemand === 'number') base.avgMonthlyDemand = input.avgMonthlyDemand;
  if (typeof input.averageCost === 'number') base.averageCost = input.averageCost;
  if (typeof input.qtyOnHand === 'number') base.qtyOnHand = input.qtyOnHand;
  if (typeof input.minStock === 'number') base.minStock = input.minStock;
  if (typeof input.maxStock === 'number') base.maxStock = input.maxStock;
  if (input.binLocation !== undefined) base.binLocation = cleanStr(input.binLocation, 60);
  if (input.bulkLocation !== undefined) base.bulkLocation = cleanStr(input.bulkLocation, 60);
  if (input.fastMoverStatus !== undefined) base.fastMoverStatus = input.fastMoverStatus;
  if (input.stockAlertStatus !== undefined) base.stockAlertStatus = input.stockAlertStatus;
  return base;
}

// --- User Profiles & RBAC ---

export async function ensureUserProfile(firebaseUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    const isBootstrapAdmin =
      (firebaseUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    if (!snap.exists()) {
      const profile: Record<string, unknown> = {
        uid: firebaseUser.uid,
        email: cleanStr(firebaseUser.email || '', 256),
        displayName: cleanStr(firebaseUser.displayName || firebaseUser.email || 'Hazmat User', 120),
        role: isBootstrapAdmin ? 'main_admin' : 'user',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (firebaseUser.photoURL) {
        profile.photoURL = cleanStr(firebaseUser.photoURL, 500);
      }
      await setDoc(ref, profile);
      const fresh = await getDoc(ref);
      return fresh.data() as UserProfile;
    }

    const existing = snap.data() as UserProfile;
    if (isBootstrapAdmin && existing.role !== 'main_admin') {
      await updateDoc(ref, { role: 'main_admin', updatedAt: serverTimestamp() });
      return { ...existing, role: 'main_admin' };
    }
    return existing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserRoleOrStatus(
  uid: string,
  updates: { role?: UserRole; status?: 'active' | 'disabled' }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Dashboard Statistics (Dynamic Server Aggregations) ---

export interface DashboardStats {
  totalCodes: number;
  missingRegularCode: number;
  missingSupplierCode: number;
  addedThisWeek: number;
  sampleCount: number;
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const fittingsCol = collection(db, 'fittings');
  const sevenDaysAgo = Timestamp.fromMillis(Date.now() - 7 * 24 * 60 * 60 * 1000);
  try {
    const [totalSnap, missingRegSnap, missingSupSnap, addedWeekSnap, sampleSnap] = await Promise.all([
      getCountFromServer(fittingsCol),
      getCountFromServer(query(fittingsCol, where('regularCode', '==', ''))),
      getCountFromServer(query(fittingsCol, where('supplierItemCode', '==', ''))),
      getCountFromServer(query(fittingsCol, where('createdAt', '>=', sevenDaysAgo))),
      getCountFromServer(query(fittingsCol, where('isSample', '==', true))),
    ]);

    return {
      totalCodes: totalSnap.data().count,
      missingRegularCode: missingRegSnap.data().count,
      missingSupplierCode: missingSupSnap.data().count,
      addedThisWeek: addedWeekSnap.data().count,
      sampleCount: sampleSnap.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'fittings');
  }
}

// --- Server-Side Paginated Fittings & Full Index ---

export interface FittingsPageParams {
  pageSize: number;
  sortField: 'jachrisCode' | 'regularCode' | 'category' | 'size' | 'angle' | 'createdAt';
  sortDirection: 'asc' | 'desc';
  category?: string;
  angle?: string;
  hoseType?: string;
  cursor?: DocumentSnapshot | null;
}

export interface FittingsPageResult {
  items: FittingRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchFittingsPage(params: FittingsPageParams): Promise<FittingsPageResult> {
  const path = 'fittings';
  try {
    const constraints: QueryConstraint[] = [];
    if (params.category && params.category !== 'ALL') {
      constraints.push(where('category', '==', params.category));
    }
    if (params.angle && params.angle !== 'ALL') {
      constraints.push(where('angle', '==', params.angle));
    }
    if (params.hoseType && params.hoseType !== 'ALL') {
      constraints.push(where('hoseType', '==', params.hoseType));
    }
    constraints.push(orderBy(params.sortField, params.sortDirection));
    if (params.cursor) {
      constraints.push(startAfter(params.cursor));
    }
    constraints.push(limit(params.pageSize + 1));

    const q = query(collection(db, path), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > params.pageSize;
    const docs = hasMore ? snap.docs.slice(0, params.pageSize) : snap.docs;

    return {
      items: docs.map((d) => d.data() as FittingRecord),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Fetches catalogue records for cross-field partial search, filter dropdown discovery,
 * and grounding AI decoding requests.
 */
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
      const snap: QuerySnapshot<DocumentData> = await getDocs(batchQuery);
      for (const d of snap.docs) {
        results.push(d.data() as FittingRecord);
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
    const snap = await getDocs(query(collection(db, path), limit(Math.min(maxDocs, 5000))));
    return snap.docs.map((d) => d.data() as HazmatStockRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGatesReferencesIndex(maxDocs = 1000): Promise<GatesReferenceRecord[]> {
  const path = 'gatesReferences';
  try {
    const snap = await getDocs(query(collection(db, path), limit(Math.min(maxDocs, 5000))));
    return snap.docs.map((d) => d.data() as GatesReferenceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function findFittingByJachrisCode(
  jachrisCode: string,
  excludeId?: string
): Promise<FittingRecord | null> {
  const normalized = jachrisCode.trim();
  if (!normalized) return null;
  const path = 'fittings';
  try {
    const q = query(collection(db, path), where('jachrisCode', '==', normalized), limit(5));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const rec = d.data() as FittingRecord;
      if (rec.id !== excludeId) {
        return rec;
      }
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFitting(input: FittingInput): Promise<FittingRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const clean = sanitizeFittingInput(input);
  if (!clean.jachrisCode && !clean.regularCode && !clean.gatesCode && !clean.supplierItemCode) {
    throw new Error('At least one fitting code (Jachris, Regular, Gates, or Supplier) is required.');
  }

  if (clean.jachrisCode) {
    const existing = await findFittingByJachrisCode(clean.jachrisCode);
    if (existing) {
      throw new Error(`Duplicate Jachris code: "${clean.jachrisCode}" already exists in the catalogue.`);
    }
  }

  const primary = clean.jachrisCode || clean.gatesCode || clean.regularCode || clean.supplierItemCode || 'fit';
  const id = makeSafeDocId(primary);
  const path = `fittings/${id}`;
  try {
    const payload = {
      id,
      ...clean,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'fittings', id), payload);
    void clearCachedWorkspaceSnapshot();
    const saved = await getDoc(doc(db, 'fittings', id));
    return saved.data() as FittingRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFitting(id: string, input: FittingInput): Promise<FittingRecord> {
  const clean = sanitizeFittingInput(input);
  if (!clean.jachrisCode && !clean.regularCode && !clean.gatesCode && !clean.supplierItemCode) {
    throw new Error('At least one fitting code (Jachris, Regular, Gates, or Supplier) is required.');
  }

  if (clean.jachrisCode) {
    const duplicate = await findFittingByJachrisCode(clean.jachrisCode, id);
    if (duplicate) {
      throw new Error(`Duplicate Jachris code: "${clean.jachrisCode}" belongs to another record.`);
    }
  }

  const path = `fittings/${id}`;
  try {
    await updateDoc(doc(db, 'fittings', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    void clearCachedWorkspaceSnapshot();
    const saved = await getDoc(doc(db, 'fittings', id));
    return saved.data() as FittingRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFitting(id: string): Promise<void> {
  const path = `fittings/${id}`;
  try {
    await deleteDoc(doc(db, 'fittings', id));
    void clearCachedWorkspaceSnapshot();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleFittings(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const existingCountSnap = await getCountFromServer(collection(db, 'fittings'));
  if (existingCountSnap.data().count > 0) {
    return 0;
  }

  const batch = writeBatch(db);
  for (const sample of SAMPLE_FITTINGS) {
    const clean = sanitizeFittingInput(sample);
    const id = makeDeterministicFittingId(clean);
    batch.set(doc(db, 'fittings', id), {
      id,
      ...clean,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return SAMPLE_FITTINGS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'fittings');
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
  const j = input.jachrisCode.trim().toUpperCase();
  const r = input.regularCode.trim().toUpperCase();
  const g = input.gatesCode.trim().toUpperCase();
  const s = input.supplierItemCode.trim().toUpperCase();
  const st = (input.stockItemCode || '').trim().toUpperCase();
  if (j && !r && !g && !s && !st) return `J:${j}`;
  return `C:${j}|${g}|${r}|${s}|${st}`;
}

export async function bulkImportFittings(
  rows: FittingInput[],
  mode: 'skip-duplicates' | 'update-duplicates',
  existingCatalogue: FittingRecord[],
  onProgress?: (processed: number, total: number) => void
): Promise<BulkImportSummary> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const existingByKey = new Map<string, FittingRecord>();
  const existingByJachris = new Map<string, FittingRecord[]>();
  for (const rec of existingCatalogue) {
    existingByKey.set(makeFittingDedupKey(rec), rec);
    const j = rec.jachrisCode.trim().toUpperCase();
    if (j) {
      const list = existingByJachris.get(j) || [];
      list.push(rec);
      existingByJachris.set(j, list);
    }
  }

  const seenInBatch = new Set<string>();
  const summary: BulkImportSummary = { inserted: 0, updated: 0, skipped: 0, errors: 0 };

  const operations: Array<{
    type: 'set' | 'update';
    id: string;
    data: FittingInput;
  }> = [];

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

    if (existing) {
      if (mode === 'skip-duplicates') {
        summary.skipped++;
        continue;
      }
      operations.push({ type: 'update', id: existing.id, data: clean });
      summary.updated++;
    } else {
      const id = makeDeterministicFittingId(clean);
      operations.push({ type: 'set', id, data: clean });
      summary.inserted++;
    }
  }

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

export interface AttachedDatabaseImportResult {
  fittingsSummary: BulkImportSummary;
  hazmatStockImported: number;
  gatesRefsImported: number;
  samplesCleared: number;
}

export const HAZMAT_STOCK_FILE_PATH = '/assets/aistudio/STOCK_d02281dd';

async function loadAuthoritativeHazmatMasterList(): Promise<HazmatStockInput[]> {
  const res = await fetch(HAZMAT_STOCK_FILE_PATH);
  if (!res.ok) {
    throw new Error(`Could not load Hazmat Stock file (${HAZMAT_STOCK_FILE_PATH}).`);
  }
  const csvText = await res.text();
  const parsed = parseHazmatStockCsvText(csvText);
  return buildHazmatMasterList(parsed);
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
  const [fittingsRes, stockRes, gatesRes] = await Promise.all([
    fetch('/assets/aistudio/Fittings_c3c05d12.csv'),
    fetch(HAZMAT_STOCK_FILE_PATH),
    fetch('/assets/aistudio/Gates_1_8d7fdf13.csv'),
  ]);

  if (!fittingsRes.ok) {
    throw new Error('Could not load attached Fittings CSV file.');
  }

  const [fittingsCsv, stockCsv, gatesCsv] = await Promise.all([
    fittingsRes.text(),
    stockRes.ok ? stockRes.text() : Promise.resolve(''),
    gatesRes.ok ? gatesRes.text() : Promise.resolve(''),
  ]);

  const parsedFittings = parseFittingsCsvText(fittingsCsv).records;
  const parsedCsvStock = stockCsv ? parseHazmatStockCsvText(stockCsv) : [];
  const masterStock = buildHazmatMasterList(parsedCsvStock);
  const parsedGates = gatesCsv ? parseGatesCsvText(gatesCsv) : [];

  // Match existing Fittings records against Hazmat Stock PDF/CSV and apply Hazmat code names (e.g. R2AT16, BSPF1212)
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

    // Add all unrepresented Hazmat Stock PDF/CSV items (including all Hazmat hoses like R2AT04..32)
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

  // 1. Update hazmatStock collection with authoritative STOCK file rows
  const hazmatStockCount = await bulkImportHazmatStock(
    masterStock,
    existingHazmatStock,
    (processed, total) => onProgress?.('Syncing Hazmat Stock reference sheet', processed, total),
    true
  );

  // 2. Match & update existing fittings records with their Hazmat code names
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

  // 3. Insert unrepresented hoses & fittings from Hazmat Stock PDF/CSV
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
  const res = await fetch('/assets/aistudio/Fittings_c3c05d12.csv');
  if (!res.ok) {
    throw new Error('Could not load attached Fittings CSV file.');
  }
  const csvText = await res.text();
  const parsed = parseFittingsCsvText(csvText).records;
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
  let masterStock = await loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]);
  if (masterStock.length === 0 && existingHazmatStock.length > 0) {
    masterStock = buildHazmatMasterList(existingHazmatStock);
  }

  const hazmatIndex = masterStock.length > 0 ? createHazmatIndex(masterStock) : undefined;
  const brandItems = buildHawIntertracoWeatherheadCatalogueInputs(masterStock);

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const updates: Array<{ id: string; data: FittingInput }> = [];
  const queuedUpdateIds = new Set<string>();
  let enrichedHazmatCount = 0;

  // Step 1: Enrich existing primary Hazmat records in-place WITHOUT touching supplierItemCode / jachrisCode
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
        ? `${existingNotes} · Cross-Ref: ${enrichment.crossRefNote}`.slice(0, LIMITS.technicalNotes)
        : `Cross-Ref: ${enrichment.crossRefNote}`.slice(0, LIMITS.technicalNotes);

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

  // Step 2: Match & insert HAW, Intertraco, and Eaton/Weatherhead SKUs deduplicated by brand + compact(regularCode)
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

    // Never create a duplicate row if an existing primary record already owns this exact compact code
    // without a distinct brand prefix (already handled in-place in Step 1).
    if (cmpReg && existingPrimaryExactCodes.has(cmpReg) && !item.supplierItemCode) {
      skippedDuplicates++;
      continue;
    }

    // Guard against hazmatIndex unused variable warning while ensuring Hazmat link consistency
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

  return {
    hazmatUpdated,
    jicFixed,
    crossRefsEnriched: brandRes.enrichedHazmatCount,
    brandInserted: brandRes.inserted,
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

  // 1. Sync hazmatStock reference collection first
  await bulkImportHazmatStock(
    masterStock,
    existingHazmatStock,
    (processed, total) => onProgress?.('Syncing Hazmat Stock reference table', processed, total),
    true
  );

  // 2. Collect unique description/code groups from masterStock + questionable existing catalogue items for AI interpretation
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

  // 3. Ask Gemini AI (/api/categorize-fittings) to interpret each unique group's description & part code
  const aiDecisionMap = new Map<string, AiCategoryDecision>();
  let aiUsed = false;
  let aiWarning: string | undefined;

  const allGroups = Array.from(groupSamples.values());
  const AI_BATCH_SIZE = 100;
  onProgress?.('Asking Gemini AI to read descriptions & interpret categories...', 0, allGroups.length);

  try {
    for (let i = 0; i < allGroups.length; i += AI_BATCH_SIZE) {
      const chunk = allGroups.slice(i, i + AI_BATCH_SIZE);
      const resp = await fetch('/api/categorize-fittings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

    // Strong domain invariants: Hazmat "COLLARS" = Hose ferrule; guards/ball valves/washers/gauges = Other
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
      // If deterministic classifier found a specific thread family or guard/valve 'Other', keep deterministic guardrails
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

  // 4. Audit existing catalogue records against Hazmat Stock + AI & description rules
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
      // Only recategorize matched record if it came from Hazmat Stock or was clearly misclassified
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
      // Check non-matched existing records (e.g. collars, guards, ball valves, pure JIC, 20GS20FL)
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

    // Also fix earlier buggy 20GS20FL C62/FL62020 assignment if present in Firestore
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

  // 5. Insert any unrepresented Hazmat Stock CSV/PDF items in their AI + description-verified categories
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
    // Already verified missing via isHazmatItemRepresentedInCatalogue(st, simulatedCatalogue)
    const summary = await bulkImportFittings(
      toInsert,
      'skip-duplicates',
      [],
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

// --- Search History & AI Decoding History ---

export async function logSearchHistory(entry: {
  query: string;
  matchType: SearchHistoryEntry['matchType'];
  matchedFittingId?: string;
  matchedJachrisCode?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const id = makeSafeDocId('sh');
  const path = `searchHistory/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      userId: uid,
      query: cleanStr(entry.query, 160),
      matchType: entry.matchType,
      createdAt: serverTimestamp(),
    };
    if (entry.matchedFittingId) {
      payload.matchedFittingId = cleanStr(entry.matchedFittingId, 128);
    }
    if (entry.matchedJachrisCode) {
      payload.matchedJachrisCode = cleanStr(entry.matchedJachrisCode, 120);
    }
    await setDoc(doc(db, 'searchHistory', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function logAiDecodingHistory(entry: {
  sourceType: 'TEXT' | 'OCR_DOCUMENT';
  inputLinesCount: number;
  confirmedCount: number;
  aiSuggestedCount: number;
  notFoundCount: number;
  summaryPreview: string;
  results: AiDecodingHistoryEntry['results'];
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const id = makeSafeDocId('ai');
  const path = `aiDecodingHistory/${id}`;
  try {
    await setDoc(doc(db, 'aiDecodingHistory', id), {
      id,
      userId: uid,
      sourceType: entry.sourceType,
      inputLinesCount: Math.max(1, Math.min(200, entry.inputLinesCount)),
      confirmedCount: Math.max(0, Math.min(200, entry.confirmedCount)),
      aiSuggestedCount: Math.max(0, Math.min(200, entry.aiSuggestedCount)),
      notFoundCount: Math.max(0, Math.min(200, entry.notFoundCount)),
      summaryPreview: cleanStr(entry.summaryPreview, 300),
      results: entry.results.slice(0, 100),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserSearchHistory(
  uid: string,
  callback: (items: SearchHistoryEntry[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'searchHistory';
  const q = query(collection(db, path), where('userId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as SearchHistoryEntry);
      items.sort((a, b) => {
        const at = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
        const bt = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
        return bt - at;
      });
      callback(items.slice(0, 15));
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        onError?.(error);
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export function subscribeUserAiHistory(
  uid: string,
  callback: (items: AiDecodingHistoryEntry[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'aiDecodingHistory';
  const q = query(collection(db, path), where('userId', '==', uid), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as AiDecodingHistoryEntry);
      items.sort((a, b) => {
        const at = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
        const bt = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
        return bt - at;
      });
      callback(items.slice(0, 10));
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        onError?.(error);
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

// --- Thread Guides & App Settings Sync ---

export async function syncDefaultThreadGuidesToFirestore(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const batch = writeBatch(db);
  for (const guide of THREAD_GUIDES) {
    const ref = doc(db, 'threadGuides', guide.id);
    batch.set(ref, {
      id: cleanStr(guide.id, 128),
      standardName: cleanStr(guide.standardName, 120),
      shortCode: cleanStr(guide.shortCode, 40),
      threadAngle: cleanStr(guide.threadAngle, 80),
      sealingMethod: cleanStr(guide.sealingMethod, 240),
      identification: cleanStr(guide.identification, 600),
      measurementGuidance: cleanStr(guide.measurementGuidance, 600),
      applicableFittings: cleanStr(guide.applicableFittings, 400),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return THREAD_GUIDES.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'threadGuides');
  }
}

export async function fetchAppSettings(): Promise<AppSettings | null> {
  const path = 'appSettings/global';
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'global'));
    return snap.exists() ? (snap.data() as AppSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAppSettings(input: {
  catalogueName: string;
  defaultPageSize: number;
  enableAiPatternFallback: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  const path = 'appSettings/global';
  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      id: 'global',
      catalogueName: cleanStr(input.catalogueName, 120) || 'Hazmat Fittings Catalogue',
      defaultPageSize: Math.max(10, Math.min(100, Math.round(input.defaultPageSize))),
      enableAiPatternFallback: Boolean(input.enableAiPatternFallback),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function mergeThreadGuidesWithFirestore(
  remoteGuides: Partial<ThreadStandard>[]
): ThreadStandard[] {
  const remoteMap = new Map(remoteGuides.map((g) => [g.id, g]));
  return THREAD_GUIDES.map((base) => {
    const remote = remoteMap.get(base.id);
    if (!remote) return base;
    return {
      ...base,
      standardName: base.standardName || remote.standardName || '',
      shortCode: base.shortCode || remote.shortCode || '',
      threadAngle: base.threadAngle || remote.threadAngle || '',
      sealingMethod: base.sealingMethod || remote.sealingMethod || '',
      identification: base.identification || remote.identification || '',
      measurementGuidance: base.measurementGuidance || remote.measurementGuidance || '',
      applicableFittings: base.applicableFittings || remote.applicableFittings || '',
    };
  });
}

// --- ERP Stock Catalogue, Categories, Fast Mover Settings & Import History ---

function sanitizeNum(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.round(val * 10000) / 10000 : 0;
}

export function sanitizeStockItemInput(input: StockItemInput): StockItemInput {
  return {
    itemCode: cleanStr(input.itemCode, 120),
    description: cleanStr(input.description, 500),
    apn: cleanStr(input.apn, 120),
    uomCode: cleanStr(input.uomCode, 40),
    itemTypeCode: cleanStr(input.itemTypeCode, 40),
    movementTypeCode: cleanStr(input.movementTypeCode, 40),
    buyerCode: cleanStr(input.buyerCode, 40),
    brand: cleanStr(input.brand, 100),
    conditionCode: cleanStr(input.conditionCode, 40),
    warehouseCode: cleanStr(input.warehouseCode, 40),
    avgMonthlyDemand: sanitizeNum(input.avgMonthlyDemand),
    averageCost: sanitizeNum(input.averageCost),
    binLocation: cleanStr(input.binLocation, 60),
    bulkLocation: cleanStr(input.bulkLocation, 60),
    minStock: sanitizeNum(input.minStock),
    maxStock: sanitizeNum(input.maxStock),
    qtyOnHand: sanitizeNum(input.qtyOnHand),
    mainCategory: input.mainCategory || 'Unclassified',
    subcategory: cleanStr(input.subcategory || 'Unclassified', 100) || 'Unclassified',
    classificationConfidence: input.classificationConfidence || 'LOW',
    categoryOverridden: Boolean(input.categoryOverridden),
    requiresReview: Boolean(input.requiresReview),
    reviewReason: cleanStr(input.reviewReason, 300),
    hasMissingInfo: Boolean(input.hasMissingInfo),
    missingFields: (input.missingFields || []).slice(0, 20).map((f) => cleanStr(f, 60)),
    fastMoverStatus: input.fastMoverStatus === 'FAST MOVER' ? 'FAST MOVER' : 'NON-FAST MOVER',
    stockAlertStatus: input.stockAlertStatus || 'NO MIN',
    recommendedReplenishment:
      typeof input.recommendedReplenishment === 'number' &&
      Number.isFinite(input.recommendedReplenishment)
        ? Math.round(input.recommendedReplenishment * 100) / 100
        : null,
    jachrisCode: cleanStr(input.jachrisCode, 120),
    regularCode: cleanStr(input.regularCode, 120),
    gatesCode: cleanStr(input.gatesCode, 80),
    supplierItemCode: cleanStr(input.supplierItemCode, 120),
    fittingId: cleanStr(input.fittingId, 128),
    size: cleanStr(input.size, 60),
    angle: cleanStr(input.angle, 40),
    hoseType: cleanStr(input.hoseType, 80),
    threadType: cleanStr(input.threadType, 80),
    connectionType: cleanStr(input.connectionType, 80),
    importBatchId: cleanStr(input.importBatchId || 'batch_manual', 128) || 'batch_manual',
  };
}

export async function fetchStockItemsIndex(): Promise<StockItemRecord[]> {
  const path = 'stockItems';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('avgMonthlyDemand', 'desc')));
    return snap.docs.map((d) => d.data() as StockItemRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFastMoverSettings(): Promise<FastMoverSettings> {
  const path = 'fastMoverSettings/global';
  try {
    const snap = await getDoc(doc(db, 'fastMoverSettings', 'global'));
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

export async function saveFastMoverSettingsAndRecalculate(
  input: Omit<FastMoverSettings, 'id' | 'updatedBy' | 'updatedAt'>,
  currentStock: StockItemRecord[],
  onProgress?: (processed: number, total: number) => void
): Promise<{ updatedItemsCount: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const settingsPayload: FastMoverSettings = {
    id: 'global',
    hoseThreshold: Math.max(0, sanitizeNum(input.hoseThreshold)),
    fittingComponentThreshold: Math.max(0, sanitizeNum(input.fittingComponentThreshold)),
    consumablesThreshold: Math.max(0, sanitizeNum(input.consumablesThreshold)),
    consumablesEnabled: Boolean(input.consumablesEnabled),
    unclassifiedEnabled: Boolean(input.unclassifiedEnabled),
    categoryRuleOverrides: input.categoryRuleOverrides || {},
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'fastMoverSettings', 'global'), settingsPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'fastMoverSettings/global');
  }

  // Recalculate any stock items whose Fast Mover status changes under the new thresholds
  const changedItems: Array<{ id: string; fastMoverStatus: 'FAST MOVER' | 'NON-FAST MOVER' }> = [];
  for (const item of currentStock) {
    const nextStatus = computeFastMoverStatus(
      item.avgMonthlyDemand,
      item.mainCategory,
      settingsPayload
    );
    if (nextStatus !== item.fastMoverStatus) {
      changedItems.push({ id: item.id, fastMoverStatus: nextStatus });
    }
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < changedItems.length; i += CHUNK_SIZE) {
    const chunk = changedItems.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ch of chunk) {
      batch.update(doc(db, 'stockItems', ch.id), {
        fastMoverStatus: ch.fastMoverStatus,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      onProgress?.(Math.min(i + chunk.length, changedItems.length), changedItems.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'stockItems');
    }
  }

  return { updatedItemsCount: changedItems.length };
}

export async function fetchProductCategories(): Promise<ProductCategoryRecord[]> {
  const path = 'productCategories';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => d.data() as ProductCategoryRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncDefaultProductCategories(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const batch = writeBatch(db);
  for (const cat of DEFAULT_PRODUCT_CATEGORIES) {
    batch.set(doc(db, 'productCategories', cat.id), {
      ...cat,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return DEFAULT_PRODUCT_CATEGORIES.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'productCategories');
  }
}

export async function fetchStockImportHistory(): Promise<StockImportHistoryEntry[]> {
  const path = 'importHistory';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(40))
    );
    return snap.docs.map((d) => d.data() as StockImportHistoryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function commitStockImport(
  preview: StockImportPreviewResult,
  sourceType: 'EXCEL' | 'CSV' | 'DEFAULT_SEED',
  userEmail: string,
  fastMoverSettings: FastMoverSettings,
  onProgress?: (stage: string, processed: number, total: number) => void,
  providedHazmatIndex?: HazmatIndex
): Promise<{
  importedCount: number;
  updatedCount: number;
  skippedDuplicateCount: number;
  linkedFittingsUpdated: number;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const hazmatIndex =
    providedHazmatIndex ||
    (await loadAuthoritativeHazmatMasterList()
      .then((list) => (list.length > 0 ? createHazmatIndex(list) : undefined))
      .catch(() => undefined));

  const items = preview.previewItems;
  const CHUNK_SIZE = 160;
  let importedCount = 0;
  let updatedCount = 0;
  let linkedFittingsUpdated = 0;
  const seenNewFittingIds = new Set<string>();

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const op of chunk) {
      const sanitized = sanitizeStockItemInput(op.record);
      const ref = doc(db, 'stockItems', op.docId);
      const existingFittingId = sanitized.fittingId;
      let newFittingPayload: { id: string; data: FittingInput } | null = null;

      if (!existingFittingId && isStockEligibleForFittingsCatalogue(sanitized)) {
        const fittingInput = sanitizeFittingInput(stockItemToFittingInput(sanitized, hazmatIndex));
        const hasAnyCode = Boolean(
          fittingInput.jachrisCode ||
            fittingInput.regularCode ||
            fittingInput.gatesCode ||
            fittingInput.supplierItemCode ||
            fittingInput.stockItemCode
        );
        if (hasAnyCode) {
          const newFittingId = makeDeterministicFittingId({
            jachrisCode: fittingInput.jachrisCode,
            regularCode: fittingInput.regularCode,
            gatesCode: fittingInput.gatesCode,
            supplierItemCode: fittingInput.supplierItemCode,
            stockItemCode: fittingInput.stockItemCode,
          });
          sanitized.fittingId = newFittingId;
          if (!seenNewFittingIds.has(newFittingId)) {
            seenNewFittingIds.add(newFittingId);
            newFittingPayload = { id: newFittingId, data: fittingInput };
          }
        }
      }

      if (op.action === 'INSERT') {
        batch.set(ref, {
          id: op.docId,
          ...sanitized,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        importedCount++;
      } else if (op.action === 'UPDATE') {
        batch.update(ref, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
        updatedCount++;
      }

      // Enhance matched existing Fittings Catalogue record with real stock metrics
      if (existingFittingId) {
        const fittingRef = doc(db, 'fittings', existingFittingId);
        batch.update(fittingRef, {
          stockItemCode: cleanStr(sanitized.itemCode, 120),
          mainCategory: sanitized.mainCategory,
          subcategory: cleanStr(sanitized.subcategory, 100),
          brand: cleanStr(sanitized.brand, 100),
          uom: cleanStr(sanitized.uomCode, 40),
          avgMonthlyDemand: sanitized.avgMonthlyDemand,
          averageCost: sanitized.averageCost,
          qtyOnHand: sanitized.qtyOnHand,
          minStock: sanitized.minStock,
          maxStock: sanitized.maxStock,
          binLocation: cleanStr(sanitized.binLocation, 60),
          bulkLocation: cleanStr(sanitized.bulkLocation, 60),
          fastMoverStatus: sanitized.fastMoverStatus,
          stockAlertStatus: sanitized.stockAlertStatus,
          updatedAt: serverTimestamp(),
        });
        linkedFittingsUpdated++;
      } else if (newFittingPayload) {
        batch.set(doc(db, 'fittings', newFittingPayload.id), {
          id: newFittingPayload.id,
          ...newFittingPayload.data,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        linkedFittingsUpdated++;
      }
    }

    try {
      await batch.commit();
      onProgress?.(
        `Syncing ${preview.fileName} to Firestore stockItems & fittings...`,
        Math.min(i + chunk.length, items.length),
        items.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'stockItems');
    }
  }

  // Ensure fastMoverSettings & productCategories exist
  if (!fastMoverSettings.updatedBy) {
    try {
      await setDoc(doc(db, 'fastMoverSettings', 'global'), {
        ...DEFAULT_FAST_MOVER_SETTINGS,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }
  }
  try {
    const existingCats = await getDocs(collection(db, 'productCategories'));
    if (existingCats.empty) {
      await syncDefaultProductCategories();
    }
  } catch {
    // Non-fatal
  }

  // Log immutable audit entry in /importHistory
  const historyId = makeSafeDocId('imp');
  try {
    await setDoc(doc(db, 'importHistory', historyId), {
      id: historyId,
      fileName: cleanStr(preview.fileName, 200) || 'stock_import.xlsx',
      sourceType,
      totalRows: preview.totalRows,
      importedCount,
      updatedCount,
      skippedDuplicateCount: preview.duplicateInFileCount + preview.unchangedSkippedCount,
      requiresReviewCount: preview.requiresReviewCount,
      missingInfoCount: preview.missingInfoCount,
      fastMoversDetected: preview.fastMoversCount,
      importedBy: uid,
      importedByEmail: cleanStr(userEmail, 256),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `importHistory/${historyId}`);
  }

  void clearCachedWorkspaceSnapshot();
  return {
    importedCount,
    updatedCount,
    skippedDuplicateCount: preview.duplicateInFileCount + preview.unchangedSkippedCount,
    linkedFittingsUpdated,
  };
}

export interface StockToCatalogueSyncResult {
  insertedToCatalogue: number;
  linkedExisting: number;
  skippedNonFitting: number;
  hosesAdded: number;
  fittingsAdded: number;
}

/**
 * Adds all uploaded hydraulic hoses, fittings/adapters, couplings, and accessories
 * from `stockItems` into the main `fittings` catalogue (without duplicating existing
 * records or overwriting manual Jachris/Regular/Gates/Supplier codes), and stores
 * back-references (`fittingId` + stock metrics).
 */
export async function syncStockItemsToFittingsCatalogue(
  stockItems: StockItemRecord[],
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<StockToCatalogueSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Loading Hazmat Fittings codes from STOCK file...', 0, Math.max(1, stockItems.length));
  const masterStock = await loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]);
  const hazmatIndex = masterStock.length > 0 ? createHazmatIndex(masterStock) : undefined;

  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const byId = new Map<string, FittingRecord>();
  const byExactCode = new Map<string, FittingRecord>();
  const byCompactCode = new Map<string, FittingRecord>();

  for (const f of nonSample) {
    byId.set(f.id, f);
    for (const code of [f.stockItemCode, f.jachrisCode, f.regularCode, f.gatesCode, f.supplierItemCode]) {
      const upper = (code || '').trim().toUpperCase();
      if (!upper) continue;
      if (!byExactCode.has(upper)) byExactCode.set(upper, f);
      const comp = compactCode(upper);
      if (comp.length >= 3 && !byCompactCode.has(comp)) byCompactCode.set(comp, f);
    }
  }

  const seenNewDocIds = new Set<string>();
  const operations: Array<{
    type: 'insert' | 'link';
    stock: StockItemRecord;
    fittingId: string;
    fittingData?: FittingInput;
    fittingPatch?: Record<string, unknown>;
    stockPatch?: Record<string, unknown>;
    needsFittingStockUpdate?: boolean;
    needsStockFittingLink?: boolean;
  }> = [];

  let skippedNonFitting = 0;

  for (const stock of stockItems) {
    if (!isStockEligibleForFittingsCatalogue(stock)) {
      skippedNonFitting++;
      continue;
    }

    let matched: FittingRecord | undefined = stock.fittingId ? byId.get(stock.fittingId) : undefined;
    if (!matched) {
      const lookupKeys = [
        stock.itemCode,
        stock.apn,
        stock.jachrisCode,
        stock.gatesCode,
        stock.regularCode,
        stock.supplierItemCode,
      ]
        .map((c) => (c || '').trim().toUpperCase())
        .filter((c) => Boolean(c) && c !== '#REF!');

      for (const k of lookupKeys) {
        matched = byExactCode.get(k);
        if (matched) break;
      }
      if (!matched) {
        for (const k of lookupKeys) {
          const comp = compactCode(k);
          if (comp.length >= 3) {
            matched = byCompactCode.get(comp);
            if (matched) break;
          }
        }
      }
    }

    if (matched) {
      const apnTrim = (stock.apn || '').trim();
      const descGates =
        (stock.description || '')
          .toUpperCase()
          .match(/\b(\d{1,2}G(?:SH|SP|S|X|H|M|N|C|1|2)[A-Z0-9-]{2,20}|G\d{5}-[A-Z0-9-]+)\b/)?.[1] || '';
      const inferredGates =
        matched.gatesCode ||
        stock.gatesCode ||
        (/^(?:\d{1,2}G(?:S|SP|SH|X|H|M|N|C|1|2)|G\d{5}-)/i.test(apnTrim) ? apnTrim : descGates);

      const hazmatMatch = hazmatIndex
        ? matchFittingToHazmatEntry(
            {
              jachrisCode: matched.jachrisCode || stock.jachrisCode || apnTrim,
              regularCode: matched.regularCode || stock.regularCode || apnTrim || stock.itemCode,
              gatesCode: inferredGates,
              supplierItemCode: matched.supplierItemCode || stock.supplierItemCode || apnTrim,
              description: matched.description || stock.description,
              category: matched.category,
              size: matched.size || stock.size,
              angle: matched.angle || stock.angle,
            },
            hazmatIndex
          )
        : null;

      const fittingPatch: Record<string, unknown> = {};
      const stockPatch: Record<string, unknown> = {};

      if (hazmatMatch) {
        const applied = applyHazmatMatchToFitting(
          {
            jachrisCode: matched.jachrisCode,
            regularCode: matched.regularCode,
            category: matched.category,
            description: matched.description,
            size: matched.size,
            angle: matched.angle,
            hoseType: matched.hoseType,
            gatesCode: inferredGates,
            supplierItemCode: matched.supplierItemCode,
            threadType: matched.threadType,
            connectionType: matched.connectionType,
            technicalNotes: matched.technicalNotes,
          },
          hazmatMatch
        );
        if (applied.changed) {
          const sFit = sanitizeFittingInput({ ...applied.updated, isSample: false });
          fittingPatch.jachrisCode = sFit.jachrisCode;
          fittingPatch.regularCode = sFit.regularCode;
          fittingPatch.category = sFit.category;
          fittingPatch.size = sFit.size;
          fittingPatch.angle = sFit.angle;
          fittingPatch.hoseType = sFit.hoseType;
          fittingPatch.gatesCode = sFit.gatesCode;
          fittingPatch.supplierItemCode = sFit.supplierItemCode;
          fittingPatch.threadType = sFit.threadType;
          fittingPatch.connectionType = sFit.connectionType;
          fittingPatch.technicalNotes = sFit.technicalNotes;
        }
        const targetHazmat = hazmatMatch.hazmatCode.trim().slice(0, 80);
        if (targetHazmat && (stock.supplierItemCode || '').trim().toUpperCase() !== targetHazmat.toUpperCase()) {
          stockPatch.supplierItemCode = cleanStr(targetHazmat, 120);
        }
        if (!stock.regularCode && hazmatMatch.entry.stockCode.trim()) {
          stockPatch.regularCode = cleanStr(hazmatMatch.entry.stockCode, 120);
        }
        const matchedCust =
          hazmatMatch.entry.customerStockCode && !isGenericHazmatLabel(hazmatMatch.entry.customerStockCode)
            ? hazmatMatch.entry.customerStockCode.trim()
            : '';
        if (!stock.jachrisCode && matchedCust) {
          stockPatch.jachrisCode = cleanStr(matchedCust, 120);
        }
      }

      const needsStockFittingLink = stock.fittingId !== matched.id || Object.keys(stockPatch).length > 0;
      const needsFittingStockUpdate =
        Object.keys(fittingPatch).length > 0 ||
        matched.stockItemCode !== cleanStr(stock.itemCode, 120) ||
        matched.qtyOnHand !== stock.qtyOnHand ||
        matched.avgMonthlyDemand !== stock.avgMonthlyDemand ||
        matched.fastMoverStatus !== stock.fastMoverStatus ||
        matched.stockAlertStatus !== stock.stockAlertStatus;

      if (needsStockFittingLink || needsFittingStockUpdate) {
        operations.push({
          type: 'link',
          stock,
          fittingId: matched.id,
          fittingPatch,
          stockPatch,
          needsFittingStockUpdate,
          needsStockFittingLink,
        });
      }
      continue;
    }

    const fittingData = sanitizeFittingInput(stockItemToFittingInput(stock, hazmatIndex));
    if (
      !fittingData.jachrisCode &&
      !fittingData.regularCode &&
      !fittingData.gatesCode &&
      !fittingData.supplierItemCode &&
      !fittingData.stockItemCode
    ) {
      skippedNonFitting++;
      continue;
    }

    const newFittingId = makeDeterministicFittingId({
      jachrisCode: fittingData.jachrisCode,
      regularCode: fittingData.regularCode,
      gatesCode: fittingData.gatesCode,
      supplierItemCode: fittingData.supplierItemCode,
      stockItemCode: fittingData.stockItemCode,
    });

    if (byId.has(newFittingId) || seenNewDocIds.has(newFittingId)) {
      if (stock.fittingId !== newFittingId) {
        operations.push({
          type: 'link',
          stock,
          fittingId: newFittingId,
          needsFittingStockUpdate: false,
          needsStockFittingLink: true,
        });
      }
      continue;
    }

    seenNewDocIds.add(newFittingId);
    const newStockPatch: Record<string, unknown> = {};
    if (
      fittingData.supplierItemCode &&
      (stock.supplierItemCode || '').trim().toUpperCase() !== fittingData.supplierItemCode.toUpperCase()
    ) {
      newStockPatch.supplierItemCode = cleanStr(fittingData.supplierItemCode, 120);
    }
    if (!stock.regularCode && fittingData.regularCode) {
      newStockPatch.regularCode = cleanStr(fittingData.regularCode, 120);
    }
    if (!stock.jachrisCode && fittingData.jachrisCode) {
      newStockPatch.jachrisCode = cleanStr(fittingData.jachrisCode, 120);
    }

    operations.push({
      type: 'insert',
      stock,
      fittingId: newFittingId,
      fittingData,
      stockPatch: newStockPatch,
    });
  }

  let insertedToCatalogue = 0;
  let linkedExisting = 0;
  let hosesAdded = 0;
  let fittingsAdded = 0;

  const CHUNK_SIZE = 160;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const chunk = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const op of chunk) {
      const fittingRef = doc(db, 'fittings', op.fittingId);
      const stockRef = doc(db, 'stockItems', op.stock.id);

      if (op.type === 'insert' && op.fittingData) {
        batch.set(fittingRef, {
          id: op.fittingId,
          ...op.fittingData,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(stockRef, {
          fittingId: op.fittingId,
          ...(op.stockPatch || {}),
          updatedAt: serverTimestamp(),
        });
        insertedToCatalogue++;
        if (op.stock.mainCategory === 'Hydraulic hoses') {
          hosesAdded++;
        } else {
          fittingsAdded++;
        }
      } else if (op.type === 'link') {
        if (op.needsFittingStockUpdate) {
          batch.update(fittingRef, {
            ...(op.fittingPatch || {}),
            stockItemCode: cleanStr(op.stock.itemCode, 120),
            mainCategory: op.stock.mainCategory,
            subcategory: cleanStr(op.stock.subcategory, 100),
            brand: cleanStr(op.stock.brand, 100),
            uom: cleanStr(op.stock.uomCode, 40),
            avgMonthlyDemand: op.stock.avgMonthlyDemand,
            averageCost: op.stock.averageCost,
            qtyOnHand: op.stock.qtyOnHand,
            minStock: op.stock.minStock,
            maxStock: op.stock.maxStock,
            binLocation: cleanStr(op.stock.binLocation, 60),
            bulkLocation: cleanStr(op.stock.bulkLocation, 60),
            fastMoverStatus: op.stock.fastMoverStatus,
            stockAlertStatus: op.stock.stockAlertStatus,
            updatedAt: serverTimestamp(),
          });
        }
        if (op.needsStockFittingLink) {
          batch.update(stockRef, {
            fittingId: op.fittingId,
            ...(op.stockPatch || {}),
            updatedAt: serverTimestamp(),
          });
        }
        linkedExisting++;
      }
    }

    try {
      await batch.commit();
      onProgress?.(
        'Applying Hazmat Fittings codes & syncing catalogue...',
        Math.min(i + chunk.length, operations.length),
        operations.length
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'fittings');
    }
  }

  return {
    insertedToCatalogue,
    linkedExisting,
    skippedNonFitting,
    hosesAdded,
    fittingsAdded,
  };
}

export async function importDefaultMiningStockCsv(
  existingStock: StockItemRecord[],
  existingCatalogue: FittingRecord[],
  fastMoverSettings: FastMoverSettings,
  userEmail: string,
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<{ importedCount: number; updatedCount: number }> {
  onProgress?.('Fetching Mining stock list Copy dataset...', 0, 1);
  const [resp, masterHazmat] = await Promise.all([
    fetch('/assets/aistudio/Mining_stock_list_Copy_ee17edec.csv'),
    loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]),
  ]);
  if (!resp.ok) {
    throw new Error('Attached Mining stock list CSV asset could not be loaded.');
  }
  const hazmatIndex = masterHazmat.length > 0 ? createHazmatIndex(masterHazmat) : undefined;
  const csvText = await resp.text();
  const parsed = parseStockCsvText(csvText);
  const preview = buildStockImportPreview(
    'Mining stock list Copy.xlsx',
    parsed.rows,
    existingStock,
    existingCatalogue,
    fastMoverSettings,
    undefined,
    hazmatIndex
  );
  if (preview.previewItems.length === 0) {
    return { importedCount: 0, updatedCount: 0 };
  }
  const res = await commitStockImport(
    preview,
    'DEFAULT_SEED',
    userEmail,
    fastMoverSettings,
    onProgress,
    hazmatIndex
  );
  return { importedCount: res.importedCount, updatedCount: res.updatedCount };
}

export async function updateStockItemCategoryAndCodes(
  record: StockItemRecord,
  updates: {
    mainCategory: StockMainCategory;
    subcategory: string;
    jachrisCode: string;
    regularCode: string;
    gatesCode: string;
    supplierItemCode: string;
    size: string;
    angle: string;
    hoseType: string;
  },
  fastMoverSettings: FastMoverSettings
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const nextFastMover = computeFastMoverStatus(
    record.avgMonthlyDemand,
    updates.mainCategory,
    fastMoverSettings
  );

  const sanitizedPayload = sanitizeStockItemInput({
    ...record,
    mainCategory: updates.mainCategory,
    subcategory: updates.subcategory,
    categoryOverridden: true,
    requiresReview: false,
    reviewReason: '',
    fastMoverStatus: nextFastMover,
    jachrisCode: updates.jachrisCode,
    regularCode: updates.regularCode,
    gatesCode: updates.gatesCode,
    supplierItemCode: updates.supplierItemCode,
    size: updates.size,
    angle: updates.angle,
    hoseType: updates.hoseType,
  });

  const path = `stockItems/${record.id}`;
  try {
    await updateDoc(doc(db, 'stockItems', record.id), {
      ...sanitizedPayload,
      updatedAt: serverTimestamp(),
    });

    if (record.fittingId) {
      await updateDoc(doc(db, 'fittings', record.fittingId), {
        jachrisCode: sanitizedPayload.jachrisCode,
        regularCode: sanitizedPayload.regularCode,
        gatesCode: sanitizedPayload.gatesCode,
        supplierItemCode: sanitizedPayload.supplierItemCode,
        mainCategory: sanitizedPayload.mainCategory,
        subcategory: sanitizedPayload.subcategory,
        size: sanitizedPayload.size,
        angle: sanitizedPayload.angle,
        hoseType: sanitizedPayload.hoseType,
        fastMoverStatus: sanitizedPayload.fastMoverStatus,
        stockAlertStatus: sanitizedPayload.stockAlertStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ClientStockSyncUpdate {
  matchedStockId: string;
  matchedFittingId: string;
  record: StockItemRecord;
}

export async function applyClientStockQuantitiesToFirestore(
  updates: ClientStockSyncUpdate[],
  onProgress?: (processed: number, total: number) => void
): Promise<{ stockUpdated: number; fittingsUpdated: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const validUpdates = updates.filter((u) => Boolean(u.matchedStockId));
  if (validUpdates.length === 0) {
    return { stockUpdated: 0, fittingsUpdated: 0 };
  }

  let stockUpdated = 0;
  let fittingsUpdated = 0;
  const CHUNK_SIZE = 160;

  for (let i = 0; i < validUpdates.length; i += CHUNK_SIZE) {
    const chunk = validUpdates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of chunk) {
      const sanitized = sanitizeStockItemInput(item.record);
      batch.update(doc(db, 'stockItems', item.matchedStockId), {
        qtyOnHand: sanitized.qtyOnHand,
        minStock: sanitized.minStock,
        maxStock: sanitized.maxStock,
        avgMonthlyDemand: sanitized.avgMonthlyDemand,
        fastMoverStatus: sanitized.fastMoverStatus,
        stockAlertStatus: sanitized.stockAlertStatus,
        recommendedReplenishment: sanitized.recommendedReplenishment,
        updatedAt: serverTimestamp(),
      });
      stockUpdated++;

      if (item.matchedFittingId) {
        batch.update(doc(db, 'fittings', item.matchedFittingId), {
          qtyOnHand: sanitized.qtyOnHand,
          minStock: sanitized.minStock,
          maxStock: sanitized.maxStock,
          avgMonthlyDemand: sanitized.avgMonthlyDemand,
          fastMoverStatus: sanitized.fastMoverStatus,
          stockAlertStatus: sanitized.stockAlertStatus,
          updatedAt: serverTimestamp(),
        });
        fittingsUpdated++;
      }
    }

    try {
      await batch.commit();
      onProgress?.(Math.min(i + chunk.length, validUpdates.length), validUpdates.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'stockItems');
    }
  }

  if (stockUpdated > 0 || fittingsUpdated > 0) {
    void clearCachedWorkspaceSnapshot();
  }
  return { stockUpdated, fittingsUpdated };
}

// ============================================================================
// Hazmat Price List CRUD & Bulk Import (Main Admin / Admin Only)
// ============================================================================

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

function sanitizeHazmatPriceInput(input: HazmatPriceInput) {
  const hazmatCode = cleanStr(input.hazmatCode, 120).toUpperCase();
  const cCode = makeCompactHazmatPriceCode(hazmatCode).slice(0, 120);
  if (!hazmatCode || !cCode) {
    throw new Error('Hazmat / Supplier code is required.');
  }
  const rawPrice = Number(input.unitPrice);
  if (!Number.isFinite(rawPrice) || rawPrice < 0 || rawPrice > 10000000) {
    throw new Error('Unit price must be a valid non-negative number (0 to 10,000,000).');
  }
  const unitPrice = Math.round(rawPrice * 10000) / 10000;
  const currency = cleanStr(input.currency || 'USD', 16).toUpperCase() || 'USD';
  const uom = cleanStr(input.uom || 'EA', 32).toUpperCase();
  const description = cleanStr(input.description || '', 500);
  const notes = cleanStr(input.notes || '', 500);
  const updatedBy = cleanStr(
    auth.currentUser?.email || auth.currentUser?.uid || 'admin',
    200
  );
  return {
    hazmatCode,
    compactCode: cCode,
    description,
    unitPrice,
    currency,
    uom,
    notes,
    updatedBy,
  };
}

export async function fetchHazmatPrices(): Promise<HazmatPriceRecord[]> {
  const path = 'hazmatPrices';
  try {
    const snap = await getDocs(collection(db, path));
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

export async function upsertHazmatPrice(
  input: HazmatPriceInput,
  existingId?: string
): Promise<HazmatPriceRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const sanitized = sanitizeHazmatPriceInput(input);
  const docId = existingId || makeDeterministicHazmatPriceId(sanitized.hazmatCode);
  const docRef = doc(db, 'hazmatPrices', docId);
  const path = `hazmatPrices/${docId}`;

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: docId,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    void clearCachedWorkspaceSnapshot();
    const fresh = await getDoc(docRef);
    return {
      id: docId,
      ...(fresh.data() as Omit<HazmatPriceRecord, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function bulkImportHazmatPrices(
  inputs: HazmatPriceInput[],
  existingPrices: HazmatPriceRecord[],
  onProgress?: (processed: number, total: number) => void
): Promise<{ inserted: number; updated: number; skipped: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const existingById = new Map<string, HazmatPriceRecord>();
  const existingByCompact = new Map<string, HazmatPriceRecord>();
  for (const p of existingPrices) {
    existingById.set(p.id, p);
    existingByCompact.set(makeCompactHazmatPriceCode(p.compactCode || p.hazmatCode), p);
  }

  const deduped = new Map<string, ReturnType<typeof sanitizeHazmatPriceInput> & { existing?: HazmatPriceRecord }>();
  let skipped = 0;

  for (const raw of inputs) {
    try {
      const sanitized = sanitizeHazmatPriceInput(raw);
      const existing = existingByCompact.get(sanitized.compactCode);
      const docId = existing?.id || makeDeterministicHazmatPriceId(sanitized.hazmatCode);
      deduped.set(docId, { ...sanitized, existing });
    } catch {
      skipped++;
    }
  }

  const entries = Array.from(deduped.entries());
  let inserted = 0;
  let updated = 0;
  const CHUNK_SIZE = 200;

  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    let chunkOps = 0;

    for (const [docId, item] of chunk) {
      const ref = doc(db, 'hazmatPrices', docId);
      const { existing, ...payload } = item;
      if (existing) {
        const unchanged =
          existing.unitPrice === payload.unitPrice &&
          existing.currency === payload.currency &&
          existing.uom === payload.uom &&
          existing.description === payload.description &&
          existing.notes === payload.notes &&
          existing.hazmatCode === payload.hazmatCode;
        if (unchanged) {
          skipped++;
          continue;
        }
        batch.update(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        updated++;
        chunkOps++;
      } else {
        batch.set(ref, {
          id: docId,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        inserted++;
        chunkOps++;
      }
    }

    if (chunkOps > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'hazmatPrices');
      }
    }
    onProgress?.(Math.min(i + chunk.length, entries.length), entries.length);
  }

  if (inserted > 0 || updated > 0) {
    void clearCachedWorkspaceSnapshot();
  }
  return { inserted, updated, skipped };
}

export async function deleteHazmatPrice(priceId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  const path = `hazmatPrices/${priceId}`;
  try {
    await deleteDoc(doc(db, 'hazmatPrices', priceId));
    void clearCachedWorkspaceSnapshot();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}



