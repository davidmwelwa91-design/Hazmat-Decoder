import {
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryConstraint,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreConnectionError,
  isFirestoreQuotaError,
  OperationType,
} from './firebase';
import {
  clearCachedWorkspaceSnapshot,
  patchCachedFitting,
  patchCachedHazmatPrice,
  removeCachedFitting,
  removeCachedHazmatPrice,
} from './localCache';
import { compactCode } from './codeNormalization';
import {
  AiDecodingHistoryEntry,
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  HazmatPriceInput,
  HazmatPriceRecord,
  HazmatStockInput,
  ProductCategoryRecord,
  SearchHistoryEntry,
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
import { isGenericBrandLabel, normalizeBrandName } from './brandNormalization';
import {
  classifyStockItem,
  computeFastMoverStatus,
  DEFAULT_FAST_MOVER_SETTINGS,
  DEFAULT_PRODUCT_CATEGORIES,
} from './stockClassifier';
import {
  applyHazmatMatchToFitting,
  createHazmatIndex,
  HazmatIndex,
  isGenericHazmatLabel,
  matchFittingToHazmatEntry,
} from './hazmatMatcher';
import {
  isStockEligibleForFittingsCatalogue,
  stockItemToFittingInput,
} from './stockToCatalogue';
import {
  cleanStr,
  fetchCatalogueSearchIndex,
  isFirestoreTimestampInstance,
  isValidFirestoreDocId,
  LIMITS,
  loadAuthoritativeHazmatMasterList,
  makeCompactHazmatPriceCode,
  makeDeterministicFittingId,
  makeDeterministicHazmatPriceId,
  makeSafeDocId,
  safeFastMoverStatus,
  safeMainCategory,
  safeStockAlertStatus,
  sanitizeFittingInput,
  sanitizeNum,
} from './services/catalogueCore';

export * from './services/catalogueCore';
export * from './services/catalogueMigrations';
export * from './services/workspaceReconcile';
export * from './services/flaggedItemsService';
export * from './services/equipmentPartsService';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'DavidMwelwa91@gmail.com';
export const CURRENT_CATALOGUE_SEED_VERSION = 8;

// --- User Profiles & RBAC ---

export async function ensureUserProfile(firebaseUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === firebaseUser.uid && currentUser.emailVerified === false) {
    throw new Error('A verified Google account email is required to access this workspace.');
  }

  const email = cleanStr(firebaseUser.email || '', 256);
  if (!email || email.length < 3) {
    throw new Error('Your Google account did not return a verified email address.');
  }

  const isBootstrapAdmin = email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  try {
    let snap;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    try {
      snap = isOffline ? await getDoc(ref) : await getDocFromServer(ref);
    } catch (serverReadErr) {
      if (isPermissionDeniedError(serverReadErr) || isFirestoreQuotaError(serverReadErr)) {
        throw serverReadErr;
      }
      snap = await getDoc(ref);
    }

    if (!snap.exists()) {
      const profile: Record<string, unknown> = {
        uid: firebaseUser.uid,
        email,
        displayName: cleanStr(firebaseUser.displayName || email || 'Hazmat User', 120),
        role: isBootstrapAdmin ? 'main_admin' : 'user',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (firebaseUser.photoURL) {
        profile.photoURL = cleanStr(firebaseUser.photoURL, 500);
      }

      try {
        await setDoc(ref, profile);
      } catch (writeErr) {
        if (isPermissionDeniedError(writeErr) && currentUser && currentUser.uid === firebaseUser.uid) {
          await currentUser.getIdToken(true);
          await setDoc(ref, profile);
        } else {
          throw writeErr;
        }
      }

      const fresh = await getDoc(ref).catch(() => null);
      if (fresh?.exists()) {
        return fresh.data() as UserProfile;
      }
      return {
        uid: firebaseUser.uid,
        email,
        displayName: cleanStr(firebaseUser.displayName || email || 'Hazmat User', 120),
        ...(firebaseUser.photoURL ? { photoURL: cleanStr(firebaseUser.photoURL, 500) } : {}),
        role: isBootstrapAdmin ? 'main_admin' : 'user',
        status: 'active',
      };
    }

    const existing = snap.data() as UserProfile;
    if (isBootstrapAdmin && existing.role !== 'main_admin') {
      try {
        await updateDoc(ref, { role: 'main_admin', updatedAt: serverTimestamp() });
      } catch {
        // Legacy profile document may fail strict schema update; bootstrapped admin rules still authorize by verified email
        if (existing.status !== 'disabled') {
          return { ...existing, role: 'main_admin' };
        }
      }
      return { ...existing, role: 'main_admin' };
    }
    return existing;
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('verified Google account') ||
      error.message.includes('verified email address')
    )) {
      throw error;
    }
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

// --- Server-Side Paginated Fittings & Single CRUD ---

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
  if (
    !clean.jachrisCode &&
    !clean.regularCode &&
    !clean.gatesCode &&
    !clean.supplierItemCode &&
    !clean.stockItemCode
  ) {
    throw new Error('At least one fitting code (Jachris, Regular, Gates, Supplier, or Stock) is required.');
  }

  if (clean.jachrisCode) {
    const existing = await findFittingByJachrisCode(clean.jachrisCode);
    if (existing) {
      throw new Error(`Duplicate Jachris code: "${clean.jachrisCode}" already exists in the catalogue.`);
    }
  }

  const primary =
    clean.jachrisCode ||
    clean.gatesCode ||
    clean.regularCode ||
    clean.supplierItemCode ||
    clean.stockItemCode ||
    'fit';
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
    const record = saved.data() as FittingRecord;
    void patchCachedFitting(record);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFitting(id: string, input: FittingInput): Promise<FittingRecord> {
  const clean = sanitizeFittingInput(input);
  if (
    !clean.jachrisCode &&
    !clean.regularCode &&
    !clean.gatesCode &&
    !clean.supplierItemCode &&
    !clean.stockItemCode
  ) {
    throw new Error('At least one fitting code (Jachris, Regular, Gates, Supplier, or Stock) is required.');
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
    const record = saved.data() as FittingRecord;
    void patchCachedFitting(record);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFitting(id: string): Promise<void> {
  const path = `fittings/${id}`;
  try {
    await deleteDoc(doc(db, 'fittings', id));
    void removeCachedFitting(id);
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
      if (isFirestoreQuotaError(error) || isFirestoreConnectionError(error)) {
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
      if (isFirestoreQuotaError(error) || isFirestoreConnectionError(error)) {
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

export async function saveAppSettings(input: {
  catalogueName: string;
  defaultPageSize: number;
  enableAiPatternFallback: boolean;
  catalogueSeedVersion?: number;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  const path = 'appSettings/global';
  const ref = doc(db, 'appSettings', 'global');
  try {
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    const preservedSeedVersion =
      typeof input.catalogueSeedVersion === 'number'
        ? input.catalogueSeedVersion
        : typeof existingData?.catalogueSeedVersion === 'number'
          ? existingData.catalogueSeedVersion
          : undefined;

    const payload: Record<string, unknown> = {
      id: 'global',
      catalogueName: cleanStr(input.catalogueName, 120) || 'HydraForge Catalogue',
      defaultPageSize: Math.max(10, Math.min(100, Math.round(input.defaultPageSize))),
      enableAiPatternFallback: Boolean(input.enableAiPatternFallback),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (typeof preservedSeedVersion === 'number') {
      payload.catalogueSeedVersion = Math.max(0, Math.min(1000, Math.round(preservedSeedVersion)));
    }
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markCatalogueSeedVersion(
  version = CURRENT_CATALOGUE_SEED_VERSION
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const clamped = Math.max(0, Math.min(1000, Math.round(version)));
  const path = 'appSettings/global';
  const ref = doc(db, 'appSettings', 'global');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        catalogueSeedVersion: clamped,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: 'global',
        catalogueName: 'HydraForge Catalogue',
        defaultPageSize: 25,
        enableAiPatternFallback: true,
        catalogueSeedVersion: clamped,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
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

export const ALLOWED_STOCK_ITEM_KEYS = new Set<string>([
  'id',
  'itemCode',
  'description',
  'apn',
  'uomCode',
  'itemTypeCode',
  'movementTypeCode',
  'buyerCode',
  'brand',
  'conditionCode',
  'warehouseCode',
  'avgMonthlyDemand',
  'averageCost',
  'binLocation',
  'bulkLocation',
  'minStock',
  'maxStock',
  'qtyOnHand',
  'mainCategory',
  'subcategory',
  'classificationConfidence',
  'categoryOverridden',
  'requiresReview',
  'reviewReason',
  'hasMissingInfo',
  'missingFields',
  'fastMoverStatus',
  'stockAlertStatus',
  'recommendedReplenishment',
  'jachrisCode',
  'regularCode',
  'gatesCode',
  'supplierItemCode',
  'fittingId',
  'size',
  'angle',
  'hoseType',
  'threadType',
  'connectionType',
  'importBatchId',
  'createdBy',
  'createdAt',
  'updatedAt',
]);

export const ALLOWED_FITTING_KEYS = new Set<string>([
  'id',
  'jachrisCode',
  'regularCode',
  'category',
  'description',
  'size',
  'angle',
  'hoseType',
  'gatesCode',
  'supplierItemCode',
  'threadType',
  'connectionType',
  'technicalNotes',
  'isSample',
  'stockItemCode',
  'mainCategory',
  'subcategory',
  'brand',
  'uom',
  'avgMonthlyDemand',
  'averageCost',
  'qtyOnHand',
  'minStock',
  'maxStock',
  'binLocation',
  'bulkLocation',
  'fastMoverStatus',
  'stockAlertStatus',
  'createdBy',
  'createdAt',
  'updatedAt',
]);

export function canSafelyUpdateExistingStockDoc(
  docId: string,
  raw: Record<string, unknown> | undefined
): boolean {
  if (!raw || !isValidFirestoreDocId(docId)) return false;
  if (raw.id !== docId) return false;
  if (!isValidFirestoreDocId(raw.createdBy)) return false;
  if (!isFirestoreTimestampInstance(raw.createdAt)) return false;
  return Object.keys(raw).every((k) => ALLOWED_STOCK_ITEM_KEYS.has(k));
}

export function canSafelyUpdateExistingFittingDoc(
  docId: string,
  raw: Record<string, unknown> | undefined
): boolean {
  if (!raw || !isValidFirestoreDocId(docId)) return false;
  if (raw.id !== docId) return false;
  if (!isValidFirestoreDocId(raw.createdBy)) return false;
  if (!isFirestoreTimestampInstance(raw.createdAt)) return false;
  return Object.keys(raw).every((k) => ALLOWED_FITTING_KEYS.has(k));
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
    brand: cleanStr(normalizeBrandName(cleanStr(input.brand, 100)), 100),
    conditionCode: cleanStr(input.conditionCode, 40),
    warehouseCode: cleanStr(input.warehouseCode, 40),
    avgMonthlyDemand: sanitizeNum(input.avgMonthlyDemand),
    averageCost: sanitizeNum(input.averageCost),
    binLocation: cleanStr(input.binLocation, 60),
    bulkLocation: cleanStr(input.bulkLocation, 60),
    minStock: sanitizeNum(input.minStock),
    maxStock: sanitizeNum(input.maxStock),
    qtyOnHand: sanitizeNum(input.qtyOnHand),
    mainCategory: safeMainCategory(input.mainCategory),
    subcategory: cleanStr(input.subcategory || 'Unclassified', 100) || 'Unclassified',
    classificationConfidence:
      input.classificationConfidence === 'HIGH' ||
      input.classificationConfidence === 'MEDIUM' ||
      input.classificationConfidence === 'LOW'
        ? input.classificationConfidence
        : 'LOW',
    categoryOverridden: Boolean(input.categoryOverridden),
    requiresReview: Boolean(input.requiresReview),
    reviewReason: cleanStr(input.reviewReason, 300),
    hasMissingInfo: Boolean(input.hasMissingInfo),
    missingFields: (Array.isArray(input.missingFields) ? input.missingFields : [])
      .slice(0, 20)
      .map((f) => cleanStr(f, 60)),
    fastMoverStatus: safeFastMoverStatus(input.fastMoverStatus),
    stockAlertStatus: safeStockAlertStatus(input.stockAlertStatus),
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

let activeStockSyncChain: Promise<void> = Promise.resolve();

export function runSerializedStockSync<T>(task: () => Promise<T>): Promise<T> {
  const next = activeStockSyncChain.then(task, task);
  activeStockSyncChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    const raw = String(error || '').toLowerCase();
    return raw.includes('permission-denied') || raw.includes('missing or insufficient permissions');
  }
  const code = 'code' in error ? String((error as { code?: unknown }).code || '').toLowerCase() : '';
  const msg = 'message' in error ? String((error as { message?: unknown }).message || '').toLowerCase() : '';
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}

async function fetchCollectionDocsServerFirst(
  path: string,
  operationType: OperationType = OperationType.LIST
) {
  try {
    return await getDocsFromServer(collection(db, path));
  } catch (error) {
    if (isPermissionDeniedError(error) || isFirestoreQuotaError(error)) {
      handleFirestoreError(error, operationType, path);
    }
    try {
      return await getDocs(collection(db, path));
    } catch (fallbackErr) {
      handleFirestoreError(fallbackErr, operationType, path);
    }
  }
}

async function commitStockOpsChunkWithRecovery(
  chunk: Array<{ type: 'set' | 'update'; id: string; data: StockItemInput }>,
  uid: string
): Promise<void> {
  const createStockBatch = () => {
    const b = writeBatch(db);
    for (const op of chunk) {
      const cleanData = sanitizeStockItemInput(op.data);
      const ref = doc(db, 'stockItems', op.id);
      if (op.type === 'set') {
        b.set(ref, {
          id: op.id,
          ...cleanData,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        b.update(ref, {
          ...cleanData,
          updatedAt: serverTimestamp(),
        });
      }
    }
    return b;
  };

  try {
    await createStockBatch().commit();
    return;
  } catch (batchErr) {
    if (!isPermissionDeniedError(batchErr)) {
      handleFirestoreError(batchErr, OperationType.WRITE, 'stockItems');
    }
    // Retry once with a refreshed ID token in case token claims or rules propagation lagged
    if (auth.currentUser) {
      try {
        await auth.currentUser.getIdToken(true);
        await createStockBatch().commit();
        return;
      } catch (retryErr) {
        if (!isPermissionDeniedError(retryErr)) {
          handleFirestoreError(retryErr, OperationType.WRITE, 'stockItems');
        }
      }
    }
  }

  // Batch failed with permission-denied: verify each doc against live server state and repair or surface exact doc failure
  const ISOLATE_CONCURRENCY = 16;
  for (let i = 0; i < chunk.length; i += ISOLATE_CONCURRENCY) {
    const slice = chunk.slice(i, i + ISOLATE_CONCURRENCY);
    await Promise.all(
      slice.map(async (op) => {
        if (!isValidFirestoreDocId(op.id)) return;
        const cleanData = sanitizeStockItemInput(op.data);
        const ref = doc(db, 'stockItems', op.id);
        const docPath = `stockItems/${op.id}`;
        let currentOp: OperationType = OperationType.GET;
        try {
          const liveSnap = await getDocFromServer(ref);
          if (!liveSnap.exists()) {
            currentOp = OperationType.CREATE;
            await setDoc(ref, {
              id: op.id,
              ...cleanData,
              createdBy: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return;
          }
          const liveRaw = liveSnap.data() as Record<string, unknown>;
          if (canSafelyUpdateExistingStockDoc(op.id, liveRaw)) {
            currentOp = OperationType.UPDATE;
            await updateDoc(ref, {
              ...cleanData,
              updatedAt: serverTimestamp(),
            });
            return;
          }
          currentOp = OperationType.DELETE;
          await deleteDoc(ref);
          currentOp = OperationType.CREATE;
          await setDoc(ref, {
            id: op.id,
            ...cleanData,
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (docErr) {
          handleFirestoreError(docErr, currentOp, docPath);
        }
      })
    );
  }
}

async function commitFittingOpsChunkWithRecovery(
  chunk: Array<
    | { type: 'set'; id: string; data: FittingInput }
    | { type: 'update'; id: string; data: Record<string, unknown> }
  >,
  uid: string
): Promise<void> {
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
    return;
  } catch (batchErr) {
    if (!isPermissionDeniedError(batchErr)) {
      handleFirestoreError(batchErr, OperationType.WRITE, 'fittings');
    }
  }

  const ISOLATE_CONCURRENCY = 16;
  for (let i = 0; i < chunk.length; i += ISOLATE_CONCURRENCY) {
    const slice = chunk.slice(i, i + ISOLATE_CONCURRENCY);
    await Promise.all(
      slice.map(async (op) => {
        if (!isValidFirestoreDocId(op.id)) return;
        const ref = doc(db, 'fittings', op.id);
        const docPath = `fittings/${op.id}`;
        try {
          const liveSnap = await getDocFromServer(ref);
          if (op.type === 'set') {
            if (!liveSnap.exists()) {
              await setDoc(ref, {
                id: op.id,
                ...op.data,
                createdBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              return;
            }
            const liveRaw = liveSnap.data() as Record<string, unknown>;
            if (canSafelyUpdateExistingFittingDoc(op.id, liveRaw)) {
              await updateDoc(ref, {
                ...op.data,
                updatedAt: serverTimestamp(),
              });
              return;
            }
            await deleteDoc(ref);
            await setDoc(ref, {
              id: op.id,
              ...op.data,
              createdBy: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return;
          }

          if (!liveSnap.exists()) {
            const fullFit = sanitizeFittingInput({
              ...(op.data as Partial<FittingInput>),
              isSample: Boolean(op.data.isSample),
            });
            await setDoc(ref, {
              id: op.id,
              ...fullFit,
              createdBy: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return;
          }

          const liveRaw = liveSnap.data() as Record<string, unknown>;
          if (canSafelyUpdateExistingFittingDoc(op.id, liveRaw)) {
            await updateDoc(ref, {
              ...op.data,
              updatedAt: serverTimestamp(),
            });
            return;
          }

          const repairedFit = sanitizeFittingInput({
            ...(liveRaw as Partial<FittingInput>),
            ...(op.data as Partial<FittingInput>),
            isSample: Boolean(op.data.isSample ?? liveRaw.isSample),
          });
          await deleteDoc(ref);
          await setDoc(ref, {
            id: op.id,
            ...repairedFit,
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (docErr) {
          handleFirestoreError(docErr, OperationType.WRITE, docPath);
        }
      })
    );
  }
}

export async function saveFastMoverSettingsAndRecalculate(
  input: Omit<FastMoverSettings, 'id' | 'updatedBy' | 'updatedAt'>,
  currentStock: StockItemRecord[],
  onProgress?: (processed: number, total: number) => void
): Promise<{ updatedItemsCount: number }> {
  return runSerializedStockSync(async () => {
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

    const changedItems: Array<{ type: 'update'; id: string; data: StockItemInput }> = [];
    for (const item of currentStock) {
      if (!isValidFirestoreDocId(item.id)) continue;
      const nextStatus = computeFastMoverStatus(
        item.avgMonthlyDemand,
        item.mainCategory,
        settingsPayload
      );
      if (nextStatus !== item.fastMoverStatus) {
        changedItems.push({
          type: 'update',
          id: item.id,
          data: sanitizeStockItemInput({ ...item, fastMoverStatus: nextStatus }),
        });
      }
    }

    const CHUNK_SIZE = 320;
    for (let i = 0; i < changedItems.length; i += CHUNK_SIZE) {
      const chunk = changedItems.slice(i, i + CHUNK_SIZE);
      await commitStockOpsChunkWithRecovery(chunk, uid);
      onProgress?.(Math.min(i + chunk.length, changedItems.length), changedItems.length);
    }

    if (changedItems.length > 0) {
      void clearCachedWorkspaceSnapshot();
    }
    return { updatedItemsCount: changedItems.length };
  });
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

export async function commitStockImport(
  preview: StockImportPreviewResult,
  sourceType: 'EXCEL' | 'CSV' | 'DEFAULT_SEED',
  userEmail: string,
  fastMoverSettings: FastMoverSettings,
  onProgress?: (stage: string, processed: number, total: number) => void,
  providedHazmatIndex?: HazmatIndex,
  existingCatalogue: FittingRecord[] = []
): Promise<{
  importedCount: number;
  updatedCount: number;
  skippedDuplicateCount: number;
  linkedFittingsUpdated: number;
}> {
  return runSerializedStockSync(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Admin authentication required.');

    const [hazmatIndex, liveStockSnap, liveFittingsSnap] = await Promise.all([
      providedHazmatIndex
        ? Promise.resolve(providedHazmatIndex)
        : loadAuthoritativeHazmatMasterList()
            .then((list) => (list.length > 0 ? createHazmatIndex(list) : undefined))
            .catch(() => undefined),
      fetchCollectionDocsServerFirst('stockItems', OperationType.LIST),
      fetchCollectionDocsServerFirst('fittings', OperationType.LIST),
    ]);

    const liveStockRawById = new Map<string, Record<string, unknown>>();
    const liveStockIdByItemCode = new Map<string, string>();
    for (const d of liveStockSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      liveStockRawById.set(d.id, raw);
      const codeKey = cleanStr(raw.itemCode, 120).toUpperCase();
      if (codeKey && codeKey !== '#REF!' && !liveStockIdByItemCode.has(codeKey)) {
        liveStockIdByItemCode.set(codeKey, d.id);
      }
    }
  const liveFittingRawById = new Map<string, Record<string, unknown>>();
  for (const d of liveFittingsSnap.docs) {
    liveFittingRawById.set(d.id, d.data() as Record<string, unknown>);
  }

  const items = preview.previewItems;
  const existingFittingIds = new Set(
    liveFittingRawById.size > 0
      ? liveFittingRawById.keys()
      : existingCatalogue.map((f) => f.id)
  );
  const seenNewFittingIds = new Set<string>();
  const seenUpdatedFittingIds = new Set<string>();
  const seenStockDocIds = new Set<string>();

  const fittingDeletes: string[] = [];
  const fittingOps: Array<
    | { type: 'set'; id: string; data: FittingInput }
    | { type: 'update'; id: string; data: Record<string, unknown> }
  > = [];
  const stockDeletes: string[] = [];
  const stockOps: Array<
    | { type: 'set'; id: string; data: ReturnType<typeof sanitizeStockItemInput> }
    | { type: 'update'; id: string; data: ReturnType<typeof sanitizeStockItemInput> }
  > = [];

  let importedCount = 0;
  let updatedCount = 0;
  let linkedFittingsUpdated = 0;

  for (const op of items) {
    const sanitized = sanitizeStockItemInput(op.record);
    const upperCode = sanitized.itemCode.toUpperCase();
    const matchedLiveIdByCode =
      upperCode && upperCode !== '#REF!' ? liveStockIdByItemCode.get(upperCode) : undefined;
    const targetStockDocId = liveStockRawById.has(op.docId)
      ? op.docId
      : matchedLiveIdByCode || op.docId;

    if (!isValidFirestoreDocId(targetStockDocId) || seenStockDocIds.has(targetStockDocId)) {
      continue;
    }
    seenStockDocIds.add(targetStockDocId);
    let targetFittingId = sanitized.fittingId;
    let newlyDerivedFittingInput: FittingInput | undefined;

    if (!targetFittingId && isStockEligibleForFittingsCatalogue(sanitized)) {
      const rawFittingInput = stockItemToFittingInput(sanitized, hazmatIndex);
      if (isGenericBrandLabel(rawFittingInput.brand)) {
        rawFittingInput.brand = '';
      }
      const fittingInput = sanitizeFittingInput(rawFittingInput);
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
        if (isValidFirestoreDocId(newFittingId)) {
          sanitized.fittingId = newFittingId;
          newlyDerivedFittingInput = fittingInput;
          if (existingFittingIds.has(newFittingId) || liveFittingRawById.has(newFittingId)) {
            targetFittingId = newFittingId;
          } else if (!seenNewFittingIds.has(newFittingId)) {
            seenNewFittingIds.add(newFittingId);
            fittingOps.push({ type: 'set', id: newFittingId, data: fittingInput });
            linkedFittingsUpdated++;
          }
        }
      }
    }

    if (
      targetFittingId &&
      isValidFirestoreDocId(targetFittingId) &&
      liveFittingRawById.has(targetFittingId) &&
      !seenUpdatedFittingIds.has(targetFittingId) &&
      !seenNewFittingIds.has(targetFittingId)
    ) {
      const liveFitRaw = liveFittingRawById.get(targetFittingId)!;
      seenUpdatedFittingIds.add(targetFittingId);
      const normStockBrand = cleanStr(normalizeBrandName(sanitized.brand), 100);
      const fittingUpdate: Record<string, unknown> = {
        stockItemCode: cleanStr(sanitized.itemCode, 120),
        mainCategory: safeMainCategory(sanitized.mainCategory),
        subcategory: cleanStr(sanitized.subcategory, 100),
        uom: cleanStr(sanitized.uomCode, 40),
        avgMonthlyDemand: sanitizeNum(sanitized.avgMonthlyDemand),
        averageCost: sanitizeNum(sanitized.averageCost),
        qtyOnHand: sanitizeNum(sanitized.qtyOnHand),
        minStock: sanitizeNum(sanitized.minStock),
        maxStock: sanitizeNum(sanitized.maxStock),
        binLocation: cleanStr(sanitized.binLocation, 60),
        bulkLocation: cleanStr(sanitized.bulkLocation, 60),
        fastMoverStatus: safeFastMoverStatus(sanitized.fastMoverStatus),
        stockAlertStatus: safeStockAlertStatus(sanitized.stockAlertStatus),
      };
      if (normStockBrand && !isGenericBrandLabel(normStockBrand)) {
        fittingUpdate.brand = normStockBrand;
      }
      if (canSafelyUpdateExistingFittingDoc(targetFittingId, liveFitRaw)) {
        fittingOps.push({ type: 'update', id: targetFittingId, data: fittingUpdate });
      } else {
        const repairedFitting = sanitizeFittingInput({
          ...(liveFitRaw as Partial<FittingInput>),
          ...(newlyDerivedFittingInput || {}),
          ...(fittingUpdate as Partial<FittingInput>),
          isSample: Boolean(liveFitRaw.isSample),
        });
        const hasAnyCode = Boolean(
          repairedFitting.jachrisCode ||
            repairedFitting.regularCode ||
            repairedFitting.gatesCode ||
            repairedFitting.supplierItemCode ||
            repairedFitting.stockItemCode
        );
        if (hasAnyCode) {
          fittingDeletes.push(targetFittingId);
          fittingOps.push({ type: 'set', id: targetFittingId, data: repairedFitting });
        }
      }
      linkedFittingsUpdated++;
    }

    const liveStockRaw = liveStockRawById.get(targetStockDocId);
    if (!liveStockRaw) {
      stockOps.push({ type: 'set', id: targetStockDocId, data: sanitized });
      importedCount++;
    } else if (canSafelyUpdateExistingStockDoc(targetStockDocId, liveStockRaw)) {
      stockOps.push({ type: 'update', id: targetStockDocId, data: sanitized });
      updatedCount++;
    } else {
      stockDeletes.push(targetStockDocId);
      stockOps.push({ type: 'set', id: targetStockDocId, data: sanitized });
      updatedCount++;
    }
  }

  const CHUNK_SIZE = 320;
  for (let i = 0; i < fittingDeletes.length; i += CHUNK_SIZE) {
    const chunk = fittingDeletes.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const delId of chunk) {
      batch.delete(doc(db, 'fittings', delId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'fittings');
    }
  }

  for (let i = 0; i < fittingOps.length; i += CHUNK_SIZE) {
    const chunk = fittingOps.slice(i, i + CHUNK_SIZE);
    await commitFittingOpsChunkWithRecovery(chunk, uid);
    onProgress?.(
      `Syncing ${preview.fileName} to Firestore fittings...`,
      Math.min(i + chunk.length, fittingOps.length),
      Math.max(1, fittingOps.length + stockOps.length)
    );
  }

  for (let i = 0; i < stockDeletes.length; i += CHUNK_SIZE) {
    const chunk = stockDeletes.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const delId of chunk) {
      batch.delete(doc(db, 'stockItems', delId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'stockItems');
    }
  }

  for (let i = 0; i < stockOps.length; i += CHUNK_SIZE) {
    const chunk = stockOps.slice(i, i + CHUNK_SIZE);
    await commitStockOpsChunkWithRecovery(chunk, uid);
    onProgress?.(
      `Syncing ${preview.fileName} to Firestore stockItems...`,
      Math.min(fittingOps.length + i + chunk.length, fittingOps.length + stockOps.length),
      Math.max(1, fittingOps.length + stockOps.length)
    );
  }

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

  const historyId = makeSafeDocId('imp');
  try {
    await setDoc(doc(db, 'importHistory', historyId), {
      id: historyId,
      fileName: cleanStr(preview.fileName, 200) || 'stock_import.xlsx',
      sourceType,
      totalRows: Math.max(0, Math.round(preview.totalRows || 0)),
      importedCount: Math.max(0, Math.round(importedCount)),
      updatedCount: Math.max(0, Math.round(updatedCount)),
      skippedDuplicateCount: Math.max(
        0,
        Math.round((preview.duplicateInFileCount || 0) + (preview.unchangedSkippedCount || 0))
      ),
      requiresReviewCount: Math.max(0, Math.round(preview.requiresReviewCount || 0)),
      missingInfoCount: Math.max(0, Math.round(preview.missingInfoCount || 0)),
      fastMoversDetected: Math.max(0, Math.round(preview.fastMoversCount || 0)),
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
  });
}

export interface StockToCatalogueSyncResult {
  insertedToCatalogue: number;
  linkedExisting: number;
  skippedNonFitting: number;
  hosesAdded: number;
  fittingsAdded: number;
  stockUpdated: number;
}

export async function syncStockItemsToFittingsCatalogue(
  stockItems: StockItemRecord[],
  existingCatalogue: FittingRecord[],
  onProgress?: (stage: string, processed: number, total: number) => void,
  fastMoverSettings: Pick<
    FastMoverSettings,
    | 'hoseThreshold'
    | 'fittingComponentThreshold'
    | 'consumablesThreshold'
    | 'consumablesEnabled'
    | 'unclassifiedEnabled'
    | 'categoryRuleOverrides'
  > = DEFAULT_FAST_MOVER_SETTINGS
): Promise<StockToCatalogueSyncResult> {
  return runSerializedStockSync(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Admin authentication required.');

    onProgress?.('Loading live Firestore stock & Hazmat cross-references...', 0, Math.max(1, stockItems.length));
    const [masterStock, liveStockSnap, liveFittingsSnap] = await Promise.all([
      loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]),
      fetchCollectionDocsServerFirst('stockItems', OperationType.LIST),
      fetchCollectionDocsServerFirst('fittings', OperationType.LIST),
    ]);
  const hazmatIndex = masterStock.length > 0 ? createHazmatIndex(masterStock) : undefined;

  const liveStockRawById = new Map<string, Record<string, unknown>>();
  const liveStockItems: StockItemRecord[] = [];
  for (const d of liveStockSnap.docs) {
    const raw = d.data() as Record<string, unknown>;
    liveStockRawById.set(d.id, raw);
    liveStockItems.push({ ...(raw as unknown as StockItemRecord), id: d.id });
  }

  if (liveStockItems.length === 0) {
    if (stockItems.length > 0) {
      void clearCachedWorkspaceSnapshot();
    }
    return {
      insertedToCatalogue: 0,
      linkedExisting: 0,
      skippedNonFitting: 0,
      hosesAdded: 0,
      fittingsAdded: 0,
      stockUpdated: 0,
    };
  }

  const liveFittingRawById = new Map<string, Record<string, unknown>>();
  const liveCatalogue: FittingRecord[] = [];
  for (const d of liveFittingsSnap.docs) {
    const raw = d.data() as Record<string, unknown>;
    liveFittingRawById.set(d.id, raw);
    liveCatalogue.push({ ...(raw as unknown as FittingRecord), id: d.id });
  }
  const effectiveCatalogue = liveCatalogue.length > 0 ? liveCatalogue : existingCatalogue;

  const nonSample = effectiveCatalogue.filter((f) => !f.isSample);
  const allExistingIds = new Set(effectiveCatalogue.map((f) => f.id));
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
  const seenUpdatedFittingIds = new Set<string>();
  const seenStockIds = new Set<string>();

  const operations: Array<{
    type: 'insert' | 'link' | 'stock-only';
    stock: StockItemRecord;
    fittingId: string;
    fittingData?: FittingInput;
    fittingPatch?: Record<string, unknown>;
    stockPatch?: Record<string, unknown>;
    effectiveFittingBrand?: string;
    needsFittingStockUpdate?: boolean;
    needsStockFittingLink?: boolean;
  }> = [];

  let skippedNonFitting = 0;

  for (const rawStock of liveStockItems) {
    if (!isValidFirestoreDocId(rawStock.id) || seenStockIds.has(rawStock.id)) continue;
    seenStockIds.add(rawStock.id);

    const stockPatch: Record<string, unknown> = {};
    const demand = sanitizeNum(rawStock.avgMonthlyDemand);
    const normStockBrand = cleanStr(normalizeBrandName(rawStock.brand), 100);
    if (normStockBrand && !isGenericBrandLabel(normStockBrand) && normStockBrand !== rawStock.brand) {
      stockPatch.brand = normStockBrand;
    }

    // Self-heal required / enum fields if older stockItems doc has empty or legacy values
    const healedMain = safeMainCategory(rawStock.mainCategory);
    if (healedMain !== rawStock.mainCategory) stockPatch.mainCategory = healedMain;
    const healedSub = cleanStr(rawStock.subcategory || 'Unclassified', 100) || 'Unclassified';
    if (healedSub !== rawStock.subcategory) stockPatch.subcategory = healedSub;
    const healedBatchId = cleanStr(rawStock.importBatchId || 'batch_manual', 128) || 'batch_manual';
    if (healedBatchId !== rawStock.importBatchId) stockPatch.importBatchId = healedBatchId;
    const healedFm = safeFastMoverStatus(rawStock.fastMoverStatus);
    if (healedFm !== rawStock.fastMoverStatus) stockPatch.fastMoverStatus = healedFm;
    const healedAlert = safeStockAlertStatus(rawStock.stockAlertStatus);
    if (healedAlert !== rawStock.stockAlertStatus) stockPatch.stockAlertStatus = healedAlert;
    if (
      rawStock.classificationConfidence !== 'HIGH' &&
      rawStock.classificationConfidence !== 'MEDIUM' &&
      rawStock.classificationConfidence !== 'LOW'
    ) {
      stockPatch.classificationConfidence = 'LOW';
    }

    if (!rawStock.categoryOverridden) {
      const cls = classifyStockItem({
        itemCode: rawStock.itemCode || '',
        description: rawStock.description || '',
        apn: rawStock.apn || '',
        uomCode: rawStock.uomCode || '',
        itemTypeCode: rawStock.itemTypeCode || '',
        brand: normStockBrand || rawStock.brand || '',
        binLocation: rawStock.binLocation || '',
      });
      const nextMain = safeMainCategory(cls.mainCategory);
      const nextSub = cleanStr(cls.subcategory || 'Unclassified', 100) || 'Unclassified';
      const nextConf = cls.confidence;
      const nextRev = Boolean(cls.requiresReview);
      const nextRevReason = cleanStr(cls.reviewReason, 300);
      const nextFm = computeFastMoverStatus(demand, nextMain, fastMoverSettings);

      if (nextMain !== rawStock.mainCategory) stockPatch.mainCategory = nextMain;
      if (nextSub !== rawStock.subcategory) stockPatch.subcategory = nextSub;
      if (nextConf !== rawStock.classificationConfidence) stockPatch.classificationConfidence = nextConf;
      if (nextRev !== rawStock.requiresReview) stockPatch.requiresReview = nextRev;
      if (nextRevReason !== (rawStock.reviewReason || '')) stockPatch.reviewReason = nextRevReason;
      if (nextFm !== rawStock.fastMoverStatus) stockPatch.fastMoverStatus = nextFm;

      const reclassChanged = nextMain !== rawStock.mainCategory;
      if (cls.inferredSize && (!rawStock.size || reclassChanged)) {
        const s = cleanStr(cls.inferredSize, 60);
        if (s !== (rawStock.size || '')) stockPatch.size = s;
      }
      if (cls.inferredAngle && (!rawStock.angle || reclassChanged)) {
        const a = cleanStr(cls.inferredAngle, 40);
        if (a !== (rawStock.angle || '')) stockPatch.angle = a;
      }
      if (cls.inferredHoseType && (!rawStock.hoseType || reclassChanged)) {
        const h = cleanStr(cls.inferredHoseType, 80);
        if (h !== (rawStock.hoseType || '')) stockPatch.hoseType = h;
      }
      if (cls.inferredThreadType && (!rawStock.threadType || reclassChanged)) {
        const t = cleanStr(cls.inferredThreadType, 80);
        if (t !== (rawStock.threadType || '')) stockPatch.threadType = t;
      }
      if (cls.inferredConnectionType && (!rawStock.connectionType || reclassChanged)) {
        const c = cleanStr(cls.inferredConnectionType, 80);
        if (c !== (rawStock.connectionType || '')) stockPatch.connectionType = c;
      }
    }

    const stock: StockItemRecord = {
      ...rawStock,
      ...(stockPatch as Partial<StockItemRecord>),
      avgMonthlyDemand: demand,
      averageCost: sanitizeNum(rawStock.averageCost),
      qtyOnHand: sanitizeNum(rawStock.qtyOnHand),
      minStock: sanitizeNum(rawStock.minStock),
      maxStock: sanitizeNum(rawStock.maxStock),
      fastMoverStatus: safeFastMoverStatus((stockPatch.fastMoverStatus as string) ?? rawStock.fastMoverStatus),
      stockAlertStatus: safeStockAlertStatus((stockPatch.stockAlertStatus as string) ?? rawStock.stockAlertStatus),
      mainCategory: safeMainCategory((stockPatch.mainCategory as string) ?? rawStock.mainCategory),
    };

    if (!isStockEligibleForFittingsCatalogue(stock)) {
      skippedNonFitting++;
      if (Object.keys(stockPatch).length > 0) {
        operations.push({
          type: 'stock-only',
          stock,
          fittingId: '',
          stockPatch,
        });
      }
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
      const canUpdateFitting = !seenUpdatedFittingIds.has(matched.id);
      const apnTrim = (stock.apn || '').trim();
      const descGates =
        (stock.description || '')
          .toUpperCase()
          .match(/\b(\d{1,2}G(?:(?:SH|SP|S|X|H|M|N|C)[A-Z0-9-]{2,20}|[12](?:XH)?)|G\d{5}-[A-Z0-9-]+)\b/)?.[1] || '';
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

      if (hazmatMatch) {
        if (canUpdateFitting) {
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

      const derivedFit = sanitizeFittingInput(stockItemToFittingInput(stock, hazmatIndex));
      if (canUpdateFitting) {
        const currentCat = (typeof fittingPatch.category === 'string' ? fittingPatch.category : matched.category) || '';
        if (
          (derivedFit.category &&
            derivedFit.category !== 'Other' &&
            derivedFit.category !== 'Adapter / plug' &&
            (!currentCat || currentCat === 'Other' || currentCat === 'Adapter / plug')) ||
          (derivedFit.category === 'Hose ferrule' && currentCat !== 'Hose ferrule') ||
          (derivedFit.category === 'Hose' &&
            stock.mainCategory === 'Hydraulic hoses' &&
            currentCat !== 'Hose') ||
          (derivedFit.category === 'Other' &&
            currentCat === 'Adapter / plug' &&
            /\bCOPPER AIR CONDITION\b/i.test(stock.description))
        ) {
          fittingPatch.category = derivedFit.category;
        }
        if (!matched.regularCode && !fittingPatch.regularCode && derivedFit.regularCode) {
          fittingPatch.regularCode = derivedFit.regularCode;
        }
        if (!matched.jachrisCode && !fittingPatch.jachrisCode && derivedFit.jachrisCode) {
          fittingPatch.jachrisCode = derivedFit.jachrisCode;
        }
        if (!matched.gatesCode && !fittingPatch.gatesCode && derivedFit.gatesCode) {
          fittingPatch.gatesCode = derivedFit.gatesCode;
        }
      }
      if (!stock.regularCode && !stockPatch.regularCode && derivedFit.regularCode) {
        stockPatch.regularCode = cleanStr(derivedFit.regularCode, 120);
      }
      if (!stock.jachrisCode && !stockPatch.jachrisCode && derivedFit.jachrisCode) {
        stockPatch.jachrisCode = cleanStr(derivedFit.jachrisCode, 120);
      }
      if (!stock.gatesCode && !stockPatch.gatesCode && derivedFit.gatesCode) {
        stockPatch.gatesCode = cleanStr(derivedFit.gatesCode, 80);
      }

      const normMatchedBrand = cleanStr(normalizeBrandName(matched.brand || ''), 100);
      const effectiveFittingBrand = !isGenericBrandLabel(normStockBrand)
        ? normStockBrand
        : !isGenericBrandLabel(normMatchedBrand)
          ? normMatchedBrand
          : '';

      const needsStockFittingLink = stock.fittingId !== matched.id || Object.keys(stockPatch).length > 0;
      const needsFittingStockUpdate =
        canUpdateFitting &&
        (Object.keys(fittingPatch).length > 0 ||
          matched.stockItemCode !== cleanStr(stock.itemCode, 120) ||
          matched.mainCategory !== stock.mainCategory ||
          matched.subcategory !== cleanStr(stock.subcategory, 100) ||
          (matched.brand || '') !== effectiveFittingBrand ||
          matched.qtyOnHand !== stock.qtyOnHand ||
          matched.avgMonthlyDemand !== stock.avgMonthlyDemand ||
          matched.fastMoverStatus !== stock.fastMoverStatus ||
          matched.stockAlertStatus !== stock.stockAlertStatus);

      if (needsFittingStockUpdate) {
        seenUpdatedFittingIds.add(matched.id);
      }

      if (needsStockFittingLink || needsFittingStockUpdate) {
        operations.push({
          type: 'link',
          stock,
          fittingId: matched.id,
          fittingPatch,
          stockPatch,
          effectiveFittingBrand,
          needsFittingStockUpdate,
          needsStockFittingLink,
        });
      }
      continue;
    }

    const rawFittingData = stockItemToFittingInput(stock, hazmatIndex);
    if (isGenericBrandLabel(rawFittingData.brand)) {
      rawFittingData.brand = '';
    }
    const fittingData = sanitizeFittingInput(rawFittingData);
    if (
      !fittingData.jachrisCode &&
      !fittingData.regularCode &&
      !fittingData.gatesCode &&
      !fittingData.supplierItemCode &&
      !fittingData.stockItemCode
    ) {
      skippedNonFitting++;
      if (Object.keys(stockPatch).length > 0) {
        operations.push({
          type: 'stock-only',
          stock,
          fittingId: '',
          stockPatch,
        });
      }
      continue;
    }

    const newFittingId = makeDeterministicFittingId({
      jachrisCode: fittingData.jachrisCode,
      regularCode: fittingData.regularCode,
      gatesCode: fittingData.gatesCode,
      supplierItemCode: fittingData.supplierItemCode,
      stockItemCode: fittingData.stockItemCode,
    });

    if (allExistingIds.has(newFittingId) || seenNewDocIds.has(newFittingId)) {
      if (stock.fittingId !== newFittingId || Object.keys(stockPatch).length > 0) {
        operations.push({
          type: 'link',
          stock,
          fittingId: newFittingId,
          stockPatch,
          needsFittingStockUpdate: false,
          needsStockFittingLink: true,
        });
      }
      continue;
    }

    seenNewDocIds.add(newFittingId);
    if (
      fittingData.supplierItemCode &&
      (stock.supplierItemCode || '').trim().toUpperCase() !== fittingData.supplierItemCode.toUpperCase()
    ) {
      stockPatch.supplierItemCode = cleanStr(fittingData.supplierItemCode, 120);
    }
    if (!stock.regularCode && fittingData.regularCode) {
      stockPatch.regularCode = cleanStr(fittingData.regularCode, 120);
    }
    if (!stock.jachrisCode && fittingData.jachrisCode) {
      stockPatch.jachrisCode = cleanStr(fittingData.jachrisCode, 120);
    }

    operations.push({
      type: 'insert',
      stock,
      fittingId: newFittingId,
      fittingData,
      stockPatch,
    });
  }

  let insertedToCatalogue = 0;
  let linkedExisting = 0;
  let hosesAdded = 0;
  let fittingsAdded = 0;
  let stockUpdated = 0;

  const fittingDeletes: string[] = [];
  const fittingWrites: Array<
    | { type: 'set'; id: string; data: FittingInput; isHose: boolean }
    | { type: 'update'; id: string; data: Record<string, unknown> }
  > = [];
  const stockDeletes: string[] = [];
  const stockWrites: Array<{ type: 'set' | 'update'; id: string; data: StockItemInput }> = [];

  const enqueueStockWrite = (stockId: string, fullStock: StockItemInput) => {
    const liveRaw = liveStockRawById.get(stockId);
    if (!liveRaw || !isValidFirestoreDocId(stockId)) return;
    if (canSafelyUpdateExistingStockDoc(stockId, liveRaw)) {
      stockWrites.push({ type: 'update', id: stockId, data: fullStock });
    } else {
      stockDeletes.push(stockId);
      stockWrites.push({ type: 'set', id: stockId, data: fullStock });
    }
  };

  for (const op of operations) {
    if (op.type === 'stock-only') {
      if (op.stockPatch && Object.keys(op.stockPatch).length > 0) {
        const fullStock = sanitizeStockItemInput({
          ...op.stock,
          ...(op.stockPatch as Partial<StockItemRecord>),
        });
        enqueueStockWrite(op.stock.id, fullStock);
        stockUpdated++;
      }
      continue;
    }

    if (op.type === 'insert' && op.fittingData) {
      if (!isValidFirestoreDocId(op.fittingId)) {
        skippedNonFitting++;
        continue;
      }
      const liveFitRaw = liveFittingRawById.get(op.fittingId);
      if (!liveFitRaw) {
        fittingWrites.push({
          type: 'set',
          id: op.fittingId,
          data: op.fittingData,
          isHose: op.stock.mainCategory === 'Hydraulic hoses',
        });
      } else if (canSafelyUpdateExistingFittingDoc(op.fittingId, liveFitRaw)) {
        fittingWrites.push({
          type: 'update',
          id: op.fittingId,
          data: op.fittingData as unknown as Record<string, unknown>,
        });
      } else {
        fittingDeletes.push(op.fittingId);
        fittingWrites.push({
          type: 'set',
          id: op.fittingId,
          data: op.fittingData,
          isHose: op.stock.mainCategory === 'Hydraulic hoses',
        });
      }
      const fullStock = sanitizeStockItemInput({
        ...op.stock,
        ...(op.stockPatch as Partial<StockItemRecord>),
        fittingId: op.fittingId,
      });
      enqueueStockWrite(op.stock.id, fullStock);
      insertedToCatalogue++;
      stockUpdated++;
      if (op.stock.mainCategory === 'Hydraulic hoses') {
        hosesAdded++;
      } else {
        fittingsAdded++;
      }
    } else if (op.type === 'link') {
      if (op.needsFittingStockUpdate && isValidFirestoreDocId(op.fittingId)) {
        const matchedFit = byId.get(op.fittingId);
        const liveFitRaw = liveFittingRawById.get(op.fittingId);
        const sanitizedFit = sanitizeFittingInput({
          ...(matchedFit || {}),
          ...(op.fittingPatch || {}),
          stockItemCode: cleanStr(op.stock.itemCode, 120),
          mainCategory: safeMainCategory(op.stock.mainCategory),
          subcategory: cleanStr(op.stock.subcategory, 100),
          brand: cleanStr(op.effectiveFittingBrand ?? '', 100),
          uom: cleanStr(op.stock.uomCode, 40),
          avgMonthlyDemand: sanitizeNum(op.stock.avgMonthlyDemand),
          averageCost: sanitizeNum(op.stock.averageCost),
          qtyOnHand: sanitizeNum(op.stock.qtyOnHand),
          minStock: sanitizeNum(op.stock.minStock),
          maxStock: sanitizeNum(op.stock.maxStock),
          binLocation: cleanStr(op.stock.binLocation, 60),
          bulkLocation: cleanStr(op.stock.bulkLocation, 60),
          fastMoverStatus: safeFastMoverStatus(op.stock.fastMoverStatus),
          stockAlertStatus: safeStockAlertStatus(op.stock.stockAlertStatus),
          isSample: false,
        });
        const hasAnyFitCode = Boolean(
          sanitizedFit.jachrisCode ||
            sanitizedFit.regularCode ||
            sanitizedFit.gatesCode ||
            sanitizedFit.supplierItemCode ||
            sanitizedFit.stockItemCode
        );
        if (hasAnyFitCode && liveFitRaw) {
          if (canSafelyUpdateExistingFittingDoc(op.fittingId, liveFitRaw)) {
            fittingWrites.push({
              type: 'update',
              id: op.fittingId,
              data: sanitizedFit as unknown as Record<string, unknown>,
            });
          } else {
            fittingDeletes.push(op.fittingId);
            fittingWrites.push({
              type: 'set',
              id: op.fittingId,
              data: sanitizedFit,
              isHose: op.stock.mainCategory === 'Hydraulic hoses',
            });
          }
        }
      }
      if (op.needsStockFittingLink) {
        const fullStock = sanitizeStockItemInput({
          ...op.stock,
          ...(op.stockPatch as Partial<StockItemRecord>),
          fittingId: op.fittingId,
        });
        enqueueStockWrite(op.stock.id, fullStock);
        stockUpdated++;
      }
      linkedExisting++;
    }
  }

  const totalWrites = Math.max(
    1,
    fittingDeletes.length + fittingWrites.length + stockDeletes.length + stockWrites.length
  );
  const CHUNK_SIZE = 320;
  let completedOps = 0;

  for (let i = 0; i < fittingDeletes.length; i += CHUNK_SIZE) {
    const chunk = fittingDeletes.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const delId of chunk) {
      batch.delete(doc(db, 'fittings', delId));
    }
    try {
      await batch.commit();
      completedOps += chunk.length;
      onProgress?.('Repairing legacy fittings catalogue documents...', completedOps, totalWrites);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'fittings');
    }
  }

  for (let i = 0; i < fittingWrites.length; i += CHUNK_SIZE) {
    const chunk = fittingWrites.slice(i, i + CHUNK_SIZE);
    await commitFittingOpsChunkWithRecovery(chunk, uid);
    completedOps += chunk.length;
    onProgress?.(
      'Applying Hazmat Fittings codes & syncing catalogue...',
      completedOps,
      totalWrites
    );
  }

  for (let i = 0; i < stockDeletes.length; i += CHUNK_SIZE) {
    const chunk = stockDeletes.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const delId of chunk) {
      batch.delete(doc(db, 'stockItems', delId));
    }
    try {
      await batch.commit();
      completedOps += chunk.length;
      onProgress?.('Repairing legacy ERP stock documents...', completedOps, totalWrites);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'stockItems');
    }
  }

  for (let i = 0; i < stockWrites.length; i += CHUNK_SIZE) {
    const chunk = stockWrites.slice(i, i + CHUNK_SIZE);
    await commitStockOpsChunkWithRecovery(chunk, uid);
    completedOps += chunk.length;
    onProgress?.(
      'Linking ERP stock items to Fittings Catalogue...',
      completedOps,
      totalWrites
    );
  }

  if (fittingWrites.length > 0 || stockWrites.length > 0) {
    void clearCachedWorkspaceSnapshot();
  }

  return {
    insertedToCatalogue,
    linkedExisting,
    skippedNonFitting,
    hosesAdded,
    fittingsAdded,
    stockUpdated,
  };
  });
}

export async function importDefaultMiningStockCsv(
  existingStock: StockItemRecord[],
  existingCatalogue: FittingRecord[],
  fastMoverSettings: FastMoverSettings,
  userEmail: string,
  onProgress?: (stage: string, processed: number, total: number) => void
): Promise<{ importedCount: number; updatedCount: number }> {
  onProgress?.('Fetching Mining stock list Copy dataset...', 0, 1);
  const [resp, masterHazmat, spreadsheet] = await Promise.all([
    fetch('/assets/aistudio/Mining_stock_list_Copy_ee17edec.csv'),
    loadAuthoritativeHazmatMasterList().catch(() => [] as HazmatStockInput[]),
    import('./spreadsheet'),
  ]);
  if (!resp.ok) {
    throw new Error('Attached Mining stock list CSV asset could not be loaded.');
  }
  const hazmatIndex = masterHazmat.length > 0 ? createHazmatIndex(masterHazmat) : undefined;
  const csvText = await resp.text();
  const parsed = spreadsheet.parseStockCsvText(csvText);
  const preview = spreadsheet.buildStockImportPreview(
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
    hazmatIndex,
    existingCatalogue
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
    const stockRef = doc(db, 'stockItems', record.id);
    const liveStockSnap = await getDocFromServer(stockRef).catch(() => getDoc(stockRef));
    const liveStockRaw = liveStockSnap.exists()
      ? (liveStockSnap.data() as Record<string, unknown>)
      : undefined;

    if (liveStockRaw && canSafelyUpdateExistingStockDoc(record.id, liveStockRaw)) {
      await updateDoc(stockRef, {
        ...sanitizedPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      if (liveStockSnap.exists()) {
        await deleteDoc(stockRef);
      }
      await setDoc(stockRef, {
        id: record.id,
        ...sanitizedPayload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (record.fittingId && isValidFirestoreDocId(record.fittingId)) {
      const fittingRef = doc(db, 'fittings', record.fittingId);
      const liveFitSnap = await getDocFromServer(fittingRef).catch(() => getDoc(fittingRef));
      const liveFitRaw = liveFitSnap.exists()
        ? (liveFitSnap.data() as Record<string, unknown>)
        : undefined;
      if (liveFitRaw && canSafelyUpdateExistingFittingDoc(record.fittingId, liveFitRaw)) {
        await updateDoc(fittingRef, {
          jachrisCode: sanitizedPayload.jachrisCode,
          regularCode: sanitizedPayload.regularCode,
          gatesCode: sanitizedPayload.gatesCode,
          supplierItemCode: cleanStr(sanitizedPayload.supplierItemCode, LIMITS.supplierItemCode),
          mainCategory: safeMainCategory(sanitizedPayload.mainCategory),
          subcategory: cleanStr(sanitizedPayload.subcategory, 100),
          size: sanitizedPayload.size,
          angle: sanitizedPayload.angle,
          hoseType: sanitizedPayload.hoseType,
          fastMoverStatus: safeFastMoverStatus(sanitizedPayload.fastMoverStatus),
          stockAlertStatus: safeStockAlertStatus(sanitizedPayload.stockAlertStatus),
          updatedAt: serverTimestamp(),
        });
      }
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
  return runSerializedStockSync(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Admin authentication required.');

    const validUpdates = updates.filter(
      (u) => Boolean(u.matchedStockId) && isValidFirestoreDocId(u.matchedStockId)
    );
    if (validUpdates.length === 0) {
      return { stockUpdated: 0, fittingsUpdated: 0 };
    }

    let stockUpdated = 0;
    let fittingsUpdated = 0;
    const CHUNK_SIZE = 160;

    for (let i = 0; i < validUpdates.length; i += CHUNK_SIZE) {
      const chunk = validUpdates.slice(i, i + CHUNK_SIZE);
      const stockChunk: Array<{ type: 'update'; id: string; data: StockItemInput }> = [];
      const fittingChunk: Array<{ type: 'update'; id: string; data: Record<string, unknown> }> = [];

      for (const item of chunk) {
        const sanitized = sanitizeStockItemInput(item.record);
        stockChunk.push({
          type: 'update',
          id: item.matchedStockId,
          data: sanitized,
        });
        stockUpdated++;

        if (item.matchedFittingId && isValidFirestoreDocId(item.matchedFittingId)) {
          fittingChunk.push({
            type: 'update',
            id: item.matchedFittingId,
            data: {
              qtyOnHand: sanitized.qtyOnHand,
              minStock: sanitized.minStock,
              maxStock: sanitized.maxStock,
              avgMonthlyDemand: sanitized.avgMonthlyDemand,
              fastMoverStatus: sanitized.fastMoverStatus,
              stockAlertStatus: sanitized.stockAlertStatus,
            },
          });
          fittingsUpdated++;
        }
      }

      if (stockChunk.length > 0) {
        await commitStockOpsChunkWithRecovery(stockChunk, uid);
      }
      if (fittingChunk.length > 0) {
        await commitFittingOpsChunkWithRecovery(fittingChunk, uid);
      }
      onProgress?.(Math.min(i + chunk.length, validUpdates.length), validUpdates.length);
    }

    if (stockUpdated > 0 || fittingsUpdated > 0) {
      void clearCachedWorkspaceSnapshot();
    }
    return { stockUpdated, fittingsUpdated };
  });
}

// ============================================================================
// Hazmat Price List CRUD & Bulk Import (Main Admin / Admin Only)
// ============================================================================

function sanitizeHazmatPriceInput(input: HazmatPriceInput) {
  const hazmatCode = cleanStr(input.hazmatCode, 80).toUpperCase();
  const cCode = makeCompactHazmatPriceCode(hazmatCode).slice(0, 80);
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
  const description = cleanStr(input.description || '', 300);
  const notes = cleanStr(input.notes || '', 300);
  const updatedBy = cleanStr(auth.currentUser?.uid || 'admin', 128);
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
    const fresh = await getDoc(docRef);
    const record: HazmatPriceRecord = {
      id: docId,
      ...(fresh.data() as Omit<HazmatPriceRecord, 'id'>),
    };
    void patchCachedHazmatPrice(record);
    return record;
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

  const existingByCompact = new Map<string, HazmatPriceRecord>();
  for (const p of existingPrices) {
    existingByCompact.set(makeCompactHazmatPriceCode(p.compactCode || p.hazmatCode), p);
  }

  const deduped = new Map<
    string,
    ReturnType<typeof sanitizeHazmatPriceInput> & { existing?: HazmatPriceRecord }
  >();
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
    void removeCachedHazmatPrice(priceId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
