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
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AiDecodingHistoryEntry,
  AppSettings,
  FittingInput,
  FittingRecord,
  GatesReferenceInput,
  GatesReferenceRecord,
  HazmatStockInput,
  HazmatStockRecord,
  SearchHistoryEntry,
  ThreadStandard,
  UserProfile,
} from '../types/fitting';
import { SAMPLE_FITTINGS } from '../data/sampleFittings';
import { THREAD_GUIDES } from '../data/threadGuides';
import {
  parseFittingsCsvText,
  parseGatesCsvText,
  parseHazmatStockCsvText,
} from './spreadsheet';
import { inferFittingCategory } from './fittingClassifier';
import {
  applyHazmatMatchToFitting,
  buildHazmatMasterList,
  compactCode,
  createHazmatIndex,
  extractHazmatAttributes,
  hazmatStockItemToFittingInput,
  isHazmatItemRepresentedInCatalogue,
  matchFittingToHazmatEntry,
} from './hazmatMatcher';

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
}): string {
  const primary =
    input.jachrisCode.trim() ||
    input.gatesCode.trim() ||
    input.regularCode.trim() ||
    input.supplierItemCode.trim() ||
    'item';
  const slug = primary
    .toUpperCase()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  const composite = `${input.jachrisCode}|${input.gatesCode}|${input.regularCode}|${input.supplierItemCode}`.toUpperCase();
  const h = shortHash(composite);
  return `fit_${slug || 'rec'}_${h}`.slice(0, LIMITS.id);
}

export function sanitizeFittingInput(input: Partial<FittingInput>): FittingInput {
  return {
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
        role: isBootstrapAdmin ? 'admin' : 'user',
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
    if (isBootstrapAdmin && existing.role !== 'admin') {
      await updateDoc(ref, { role: 'admin', updatedAt: serverTimestamp() });
      return { ...existing, role: 'admin' };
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
  updates: { role?: 'admin' | 'user'; status?: 'active' | 'disabled' }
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
export async function fetchCatalogueSearchIndex(maxDocs = 12000): Promise<FittingRecord[]> {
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
}): string {
  const j = input.jachrisCode.trim().toUpperCase();
  const r = input.regularCode.trim().toUpperCase();
  const g = input.gatesCode.trim().toUpperCase();
  const s = input.supplierItemCode.trim().toUpperCase();
  if (j && !r && !g && !s) return `J:${j}`;
  return `C:${j}|${g}|${r}|${s}`;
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
    if (!clean.jachrisCode && !clean.regularCode && !clean.gatesCode && !clean.supplierItemCode) {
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
        const sameReg =
          !clean.regularCode ||
          !candidate.regularCode ||
          compactCode(clean.regularCode) === compactCode(candidate.regularCode);
        const sameSup =
          !clean.supplierItemCode ||
          !candidate.supplierItemCode ||
          compactCode(clean.supplierItemCode) === compactCode(candidate.supplierItemCode);
        if (sameReg || sameSup) {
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

  return summary;
}

export async function bulkImportHazmatStock(
  items: HazmatStockInput[],
  existingStock: HazmatStockRecord[],
  onProgress?: (processed: number, total: number) => void
): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const existingIds = new Set(existingStock.map((s) => s.id));
  const seenKeys = new Set<string>();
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

/**
 * Fetches and imports the user's attached CSV datasets from /assets/aistudio/:
 * - Fittings_c3c05d12.csv (2,286 fittings)
 * - Hazmat_stock_8873d804.csv (818 Hazmat stock cross-references)
 * - Gates_1_8d7fdf13.csv (209 Gates end abbreviations)
 */
export async function importAttachedSoftrDatabase(
  existingCatalogue: FittingRecord[],
  existingHazmatStock: HazmatStockRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<AttachedDatabaseImportResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  onProgress?.('Fetching attached CSV files...', 0, 1);
  const [fittingsRes, stockRes, gatesRes] = await Promise.all([
    fetch('/assets/aistudio/Fittings_c3c05d12.csv'),
    fetch('/assets/aistudio/Hazmat_stock_8873d804.csv'),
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
      (processed, total) => onProgress?.('Importing Hazmat stock cross-references', processed, total)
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

  onProgress?.('Loading Hazmat Stock PDF & CSV reference...', 0, 1);
  const stockRes = await fetch('/assets/aistudio/Hazmat_stock_8873d804.csv');
  const stockCsv = stockRes.ok ? await stockRes.text() : '';
  const parsedCsvStock = stockCsv ? parseHazmatStockCsvText(stockCsv) : [];
  const masterStock = buildHazmatMasterList(parsedCsvStock);

  if (masterStock.length === 0) {
    return { updatedExisting: 0, insertedFromPdf: 0, hazmatStockCount: 0 };
  }

  // 1. Update hazmatStock collection with merged CSV + PDF rows
  const hazmatStockCount = await bulkImportHazmatStock(
    masterStock,
    existingHazmatStock,
    (processed, total) => onProgress?.('Syncing Hazmat Stock reference sheet', processed, total)
  );

  // 2. Match & update existing fittings records with their Hazmat code names
  const hazmatIndex = createHazmatIndex(masterStock);
  const nonSample = existingCatalogue.filter((f) => !f.isSample);
  const updates: Array<{ id: string; data: FittingInput }> = [];
  const simulatedCatalogue: Array<Pick<FittingRecord, 'jachrisCode' | 'regularCode' | 'supplierItemCode'>> = [];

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
    const sup = (rec.supplierItemCode || '').trim().toUpperCase();
    if (sup && !existingBySupplier.has(sup)) {
      existingBySupplier.set(sup, rec);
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
  callback: (items: SearchHistoryEntry[]) => void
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
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserAiHistory(
  uid: string,
  callback: (items: AiDecodingHistoryEntry[]) => void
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
      handleFirestoreError(error, OperationType.LIST, path);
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
      standardName: remote.standardName || base.standardName,
      shortCode: remote.shortCode || base.shortCode,
      threadAngle: remote.threadAngle || base.threadAngle,
      sealingMethod: remote.sealingMethod || base.sealingMethod,
      identification: remote.identification || base.identification,
      measurementGuidance: remote.measurementGuidance || base.measurementGuidance,
      applicableFittings: remote.applicableFittings || base.applicableFittings,
    };
  });
}
