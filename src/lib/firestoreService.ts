import {
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocs,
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
import { auth, db, handleFirestoreError, isFirestoreQuotaError, OperationType } from './firebase';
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
import {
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
  loadAuthoritativeHazmatMasterList,
  makeCompactHazmatPriceCode,
  makeDeterministicFittingId,
  makeDeterministicHazmatPriceId,
  makeSafeDocId,
  sanitizeFittingInput,
  sanitizeNum,
} from './services/catalogueCore';

export * from './services/catalogueCore';
export * from './services/catalogueMigrations';
export * from './services/workspaceReconcile';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'DavidMwelwa91@gmail.com';
export const CURRENT_CATALOGUE_SEED_VERSION = 4;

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
    const record = saved.data() as FittingRecord;
    void patchCachedFitting(record);
    return record;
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
      catalogueName: cleanStr(input.catalogueName, 120) || 'Hazmat Fittings Catalogue',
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
        catalogueName: 'Hazmat Fittings Catalogue',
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

      const derivedFit = sanitizeFittingInput(stockItemToFittingInput(stock, hazmatIndex));
      const currentCat = (typeof fittingPatch.category === 'string' ? fittingPatch.category : matched.category) || '';
      if (
        derivedFit.category &&
        derivedFit.category !== 'Other' &&
        derivedFit.category !== 'Adapter / plug' &&
        (!currentCat || currentCat === 'Other' || currentCat === 'Adapter / plug')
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
      if (!stock.regularCode && !stockPatch.regularCode && derivedFit.regularCode) {
        stockPatch.regularCode = cleanStr(derivedFit.regularCode, 120);
      }
      if (!stock.jachrisCode && !stockPatch.jachrisCode && derivedFit.jachrisCode) {
        stockPatch.jachrisCode = cleanStr(derivedFit.jachrisCode, 120);
      }
      if (!stock.gatesCode && !stockPatch.gatesCode && derivedFit.gatesCode) {
        stockPatch.gatesCode = cleanStr(derivedFit.gatesCode, 80);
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
