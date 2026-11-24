import {
  FastMoverSettings,
  FittingRecord,
  GatesReferenceRecord,
  HazmatPriceRecord,
  HazmatStockRecord,
  StockItemRecord,
} from '../types/fitting';

export interface DashboardStatsSnapshot {
  totalCodes: number;
  missingRegularCode: number;
  missingSupplierCode: number;
  addedThisWeek: number;
  sampleCount: number;
}

export interface CachedWorkspaceSnapshot {
  version: number;
  syncedAt: number;
  source: 'firestore' | 'local-fallback';
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  gatesReferences: GatesReferenceRecord[];
  stockItems: StockItemRecord[];
  hazmatPrices?: HazmatPriceRecord[];
  fastMoverSettings: FastMoverSettings;
  defaultPageSize?: number;
  stats: DashboardStatsSnapshot;
}

const IDB_NAME = 'hazmat_fittings_decoder_cache';
const IDB_VERSION = 1;
const STORE_NAME = 'workspace';
const SNAPSHOT_KEY = 'snapshot_v1';
export const CACHE_VERSION = 3;
export const FIRESTORE_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours before background refresh

function extractTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      return obj.toMillis();
    }
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000;
    }
  }
  return 0;
}

export function computeStatsFromCatalogue(catalogue: FittingRecord[]): DashboardStatsSnapshot {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let missingRegularCode = 0;
  let missingSupplierCode = 0;
  let addedThisWeek = 0;
  let sampleCount = 0;

  for (const rec of catalogue) {
    if (!rec.regularCode?.trim()) missingRegularCode++;
    if (!rec.supplierItemCode?.trim()) missingSupplierCode++;
    if (rec.isSample) sampleCount++;
    const createdMs = extractTimestampMillis(rec.createdAt);
    if (createdMs >= sevenDaysAgo) addedThisWeek++;
  }

  return {
    totalCodes: catalogue.length,
    missingRegularCode,
    missingSupplierCode,
    addedThisWeek,
    sampleCount,
  };
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sanitizeForStructuredClone<T>(items: T[]): T[] {
  // Convert Firestore Timestamps cleanly into plain { seconds } objects so IndexedDB structured clone succeeds
  return items.map((item) => {
    const rec = item as Record<string, unknown>;
    const copy: Record<string, unknown> = { ...rec };
    if (rec.createdAt && typeof rec.createdAt === 'object') {
      const ms = extractTimestampMillis(rec.createdAt);
      copy.createdAt = ms > 0 ? { seconds: Math.floor(ms / 1000) } : null;
    }
    if (rec.updatedAt && typeof rec.updatedAt === 'object') {
      const ms = extractTimestampMillis(rec.updatedAt);
      copy.updatedAt = ms > 0 ? { seconds: Math.floor(ms / 1000) } : null;
    }
    return copy as T;
  });
}

export async function loadCachedWorkspaceSnapshot(): Promise<CachedWorkspaceSnapshot | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(SNAPSHOT_KEY);
      req.onsuccess = () => {
        const val = req.result as CachedWorkspaceSnapshot | undefined;
        if (!val || val.version !== CACHE_VERSION || !Array.isArray(val.catalogue)) {
          resolve(null);
        } else {
          resolve(val);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCachedWorkspaceSnapshot(
  snapshot: Omit<CachedWorkspaceSnapshot, 'version'>
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  const payload: CachedWorkspaceSnapshot = {
    ...snapshot,
    version: CACHE_VERSION,
    catalogue: sanitizeForStructuredClone(snapshot.catalogue),
    hazmatStock: sanitizeForStructuredClone(snapshot.hazmatStock),
    gatesReferences: sanitizeForStructuredClone(snapshot.gatesReferences),
    stockItems: sanitizeForStructuredClone(snapshot.stockItems),
    hazmatPrices: snapshot.hazmatPrices
      ? sanitizeForStructuredClone(snapshot.hazmatPrices)
      : undefined,
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(payload, SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearCachedWorkspaceSnapshot(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
