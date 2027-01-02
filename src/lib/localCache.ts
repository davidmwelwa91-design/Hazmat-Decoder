import {
  FastMoverSettings,
  FittingRecord,
  GatesReferenceRecord,
  HazmatPriceRecord,
  HazmatStockRecord,
  StockItemRecord,
} from '../types/fitting';
import { EquipmentPartRecord } from '../types/equipmentPart';

export interface DashboardStatsSnapshot {
  totalCodes: number;
  missingRegularCode: number;
  missingSupplierCode: number;
  addedThisWeek: number;
  sampleCount: number;
}

export interface CollectionWatermark {
  count: number;
  maxUpdatedAtMs: number;
}

export interface WorkspaceWatermarks {
  fittings: CollectionWatermark;
  stockItems: CollectionWatermark;
  hazmatStock: CollectionWatermark;
  equipmentParts?: CollectionWatermark;
  gatesReferencesCount: number;
  hazmatPrices?: CollectionWatermark;
  appSettingsUpdatedAtMs?: number;
  fastMoverSettingsUpdatedAtMs?: number;
  importHistoryCount?: number;
  catalogueSeedVersion?: number;
}

export interface CachedWorkspaceSnapshot {
  version: number;
  syncedAt: number;
  source: 'firestore' | 'local-fallback';
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  gatesReferences: GatesReferenceRecord[];
  stockItems: StockItemRecord[];
  equipmentParts?: EquipmentPartRecord[];
  hazmatPrices?: HazmatPriceRecord[];
  fastMoverSettings: FastMoverSettings;
  defaultPageSize?: number;
  catalogueSeedVersion?: number;
  stats: DashboardStatsSnapshot;
  watermarks?: WorkspaceWatermarks;
}

const IDB_NAME = 'hazmat_fittings_decoder_cache';
const IDB_VERSION = 1;
const STORE_NAME = 'workspace';
const SNAPSHOT_KEY = 'snapshot_v1';
export const CACHE_VERSION = 4;
export const FIRESTORE_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // Soft reference interval; cloud freshness is always verified automatically

export function extractTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      return obj.toMillis();
    }
    if (typeof obj.seconds === 'number') {
      const nanos = typeof obj.nanoseconds === 'number' ? obj.nanoseconds : 0;
      return obj.seconds * 1000 + Math.floor(nanos / 1e6);
    }
  }
  return 0;
}

export function computeMaxUpdatedAtMs(
  items: Array<{ updatedAt?: unknown; createdAt?: unknown }>
): number {
  let maxMs = 0;
  for (const item of items) {
    const ms = extractTimestampMillis(item.updatedAt) || extractTimestampMillis(item.createdAt);
    if (ms > maxMs) {
      maxMs = ms;
    }
  }
  return maxMs;
}

export function computeWorkspaceWatermarks(params: {
  catalogue: FittingRecord[];
  stockItems: StockItemRecord[];
  hazmatStock: HazmatStockRecord[];
  equipmentParts?: EquipmentPartRecord[];
  gatesReferences: GatesReferenceRecord[];
  hazmatPrices?: HazmatPriceRecord[];
  appSettingsUpdatedAt?: unknown;
  fastMoverSettingsUpdatedAt?: unknown;
  importHistoryCount?: number;
  catalogueSeedVersion?: number;
}): WorkspaceWatermarks {
  return {
    fittings: {
      count: params.catalogue.length,
      maxUpdatedAtMs: computeMaxUpdatedAtMs(params.catalogue),
    },
    stockItems: {
      count: params.stockItems.length,
      maxUpdatedAtMs: computeMaxUpdatedAtMs(params.stockItems),
    },
    hazmatStock: {
      count: params.hazmatStock.length,
      maxUpdatedAtMs: computeMaxUpdatedAtMs(params.hazmatStock),
    },
    ...(Array.isArray(params.equipmentParts)
      ? {
          equipmentParts: {
            count: params.equipmentParts.length,
            maxUpdatedAtMs: computeMaxUpdatedAtMs(params.equipmentParts),
          },
        }
      : {}),
    gatesReferencesCount: params.gatesReferences.length,
    ...(Array.isArray(params.hazmatPrices)
      ? {
          hazmatPrices: {
            count: params.hazmatPrices.length,
            maxUpdatedAtMs: computeMaxUpdatedAtMs(params.hazmatPrices),
          },
        }
      : {}),
    appSettingsUpdatedAtMs: extractTimestampMillis(params.appSettingsUpdatedAt),
    fastMoverSettingsUpdatedAtMs: extractTimestampMillis(params.fastMoverSettingsUpdatedAt),
    ...(typeof params.importHistoryCount === 'number'
      ? { importHistoryCount: params.importHistoryCount }
      : {}),
    ...(typeof params.catalogueSeedVersion === 'number'
      ? { catalogueSeedVersion: params.catalogueSeedVersion }
      : {}),
  };
}

export function mergeRecordsById<T extends { id: string }>(existing: T[], updates: T[]): T[] {
  if (updates.length === 0) return existing;
  const updateMap = new Map<string, T>();
  for (const item of updates) {
    if (item && item.id) {
      updateMap.set(item.id, item);
    }
  }
  const merged: T[] = [];
  const seen = new Set<string>();
  for (const item of existing) {
    const replacement = updateMap.get(item.id);
    if (replacement) {
      merged.push(replacement);
    } else {
      merged.push(item);
    }
    seen.add(item.id);
  }
  for (const item of updates) {
    if (item && item.id && !seen.has(item.id)) {
      merged.push(item);
      seen.add(item.id);
    }
  }
  return merged;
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

function toPlainTimestamp(ts: unknown): { seconds: number; nanoseconds: number } | null {
  const ms = extractTimestampMillis(ts);
  if (ms <= 0) return null;
  const seconds = Math.floor(ms / 1000);
  const obj = ts as { nanoseconds?: number };
  const nanoseconds =
    typeof obj?.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds)
      ? obj.nanoseconds
      : Math.round((ms % 1000) * 1e6);
  return { seconds, nanoseconds };
}

export function sanitizeForStructuredClone<T>(items: T[]): T[] {
  // Convert Firestore Timestamps cleanly into plain { seconds, nanoseconds } objects so IndexedDB structured clone succeeds
  return items.map((item) => {
    const rec = item as Record<string, unknown>;
    const copy: Record<string, unknown> = { ...rec };
    if (rec.createdAt && typeof rec.createdAt === 'object') {
      copy.createdAt = toPlainTimestamp(rec.createdAt);
    }
    if (rec.updatedAt && typeof rec.updatedAt === 'object') {
      copy.updatedAt = toPlainTimestamp(rec.updatedAt);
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
    equipmentParts: snapshot.equipmentParts
      ? sanitizeForStructuredClone(snapshot.equipmentParts)
      : undefined,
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

export function applyFittingPatchToSnapshot(
  snapshot: CachedWorkspaceSnapshot,
  record: FittingRecord,
  nowMs = Date.now()
): CachedWorkspaceSnapshot {
  const catalogue = mergeRecordsById(snapshot.catalogue, [record]);
  const updatedMs = Math.max(
    snapshot.watermarks?.fittings.maxUpdatedAtMs || 0,
    extractTimestampMillis(record.updatedAt) || extractTimestampMillis(record.createdAt) || nowMs
  );
  return {
    ...snapshot,
    syncedAt: nowMs,
    catalogue,
    stats: computeStatsFromCatalogue(catalogue),
    watermarks: snapshot.watermarks
      ? {
          ...snapshot.watermarks,
          fittings: {
            count: catalogue.length,
            maxUpdatedAtMs: updatedMs,
          },
        }
      : undefined,
  };
}

export function applyFittingDeleteToSnapshot(
  snapshot: CachedWorkspaceSnapshot,
  fittingId: string,
  nowMs = Date.now()
): CachedWorkspaceSnapshot {
  const catalogue = snapshot.catalogue.filter((f) => f.id !== fittingId);
  return {
    ...snapshot,
    syncedAt: nowMs,
    catalogue,
    stats: computeStatsFromCatalogue(catalogue),
    watermarks: snapshot.watermarks
      ? {
          ...snapshot.watermarks,
          fittings: {
            count: catalogue.length,
            maxUpdatedAtMs: snapshot.watermarks.fittings.maxUpdatedAtMs,
          },
        }
      : undefined,
  };
}

export function applyHazmatPricePatchToSnapshot(
  snapshot: CachedWorkspaceSnapshot,
  record: HazmatPriceRecord,
  nowMs = Date.now()
): CachedWorkspaceSnapshot {
  const existingPrices = Array.isArray(snapshot.hazmatPrices) ? snapshot.hazmatPrices : [];
  const hazmatPrices = mergeRecordsById(existingPrices, [record]).sort((a, b) =>
    a.hazmatCode.localeCompare(b.hazmatCode)
  );
  const updatedMs = Math.max(
    snapshot.watermarks?.hazmatPrices?.maxUpdatedAtMs || 0,
    extractTimestampMillis(record.updatedAt) || extractTimestampMillis(record.createdAt) || nowMs
  );
  return {
    ...snapshot,
    syncedAt: nowMs,
    hazmatPrices,
    watermarks: snapshot.watermarks
      ? {
          ...snapshot.watermarks,
          hazmatPrices: {
            count: hazmatPrices.length,
            maxUpdatedAtMs: updatedMs,
          },
        }
      : undefined,
  };
}

export function applyHazmatPriceDeleteToSnapshot(
  snapshot: CachedWorkspaceSnapshot,
  priceId: string,
  nowMs = Date.now()
): CachedWorkspaceSnapshot {
  const existingPrices = Array.isArray(snapshot.hazmatPrices) ? snapshot.hazmatPrices : [];
  const hazmatPrices = existingPrices.filter((p) => p.id !== priceId);
  return {
    ...snapshot,
    syncedAt: nowMs,
    hazmatPrices,
    watermarks: snapshot.watermarks
      ? {
          ...snapshot.watermarks,
          hazmatPrices: {
            count: hazmatPrices.length,
            maxUpdatedAtMs: snapshot.watermarks.hazmatPrices?.maxUpdatedAtMs || 0,
          },
        }
      : undefined,
  };
}

export async function patchCachedFitting(record: FittingRecord): Promise<void> {
  const cached = await loadCachedWorkspaceSnapshot();
  if (!cached) return;
  const next = applyFittingPatchToSnapshot(cached, record);
  await saveCachedWorkspaceSnapshot(next);
}

export async function removeCachedFitting(fittingId: string): Promise<void> {
  const cached = await loadCachedWorkspaceSnapshot();
  if (!cached) return;
  const next = applyFittingDeleteToSnapshot(cached, fittingId);
  await saveCachedWorkspaceSnapshot(next);
}

export async function patchCachedHazmatPrice(record: HazmatPriceRecord): Promise<void> {
  const cached = await loadCachedWorkspaceSnapshot();
  if (!cached) return;
  const next = applyHazmatPricePatchToSnapshot(cached, record);
  await saveCachedWorkspaceSnapshot(next);
}

export async function removeCachedHazmatPrice(priceId: string): Promise<void> {
  const cached = await loadCachedWorkspaceSnapshot();
  if (!cached) return;
  const next = applyHazmatPriceDeleteToSnapshot(cached, priceId);
  await saveCachedWorkspaceSnapshot(next);
}

export async function patchCachedEquipmentPart(record: EquipmentPartRecord): Promise<void> {
  const cached = await loadCachedWorkspaceSnapshot();
  if (!cached) return;
  const nowMs = Date.now();
  const existingParts = Array.isArray(cached.equipmentParts) ? cached.equipmentParts : [];
  const equipmentParts = mergeRecordsById(existingParts, [record]).sort((a, b) =>
    a.itemCode.localeCompare(b.itemCode)
  );
  const updatedMs = Math.max(
    cached.watermarks?.equipmentParts?.maxUpdatedAtMs || 0,
    extractTimestampMillis(record.updatedAt) || extractTimestampMillis(record.createdAt) || nowMs
  );
  await saveCachedWorkspaceSnapshot({
    ...cached,
    syncedAt: nowMs,
    equipmentParts,
    watermarks: cached.watermarks
      ? {
          ...cached.watermarks,
          equipmentParts: {
            count: equipmentParts.length,
            maxUpdatedAtMs: updatedMs,
          },
        }
      : undefined,
  });
}

export async function removeCachedEquipmentPart(partId: string): Promise<void> {
  const cached = await loadCachedWorkspaceSnapshot();
  if (!cached || !Array.isArray(cached.equipmentParts)) return;
  const nowMs = Date.now();
  const equipmentParts = cached.equipmentParts.filter((p) => p.id !== partId);
  await saveCachedWorkspaceSnapshot({
    ...cached,
    syncedAt: nowMs,
    equipmentParts,
    watermarks: cached.watermarks
      ? {
          ...cached.watermarks,
          equipmentParts: {
            count: equipmentParts.length,
            maxUpdatedAtMs: cached.watermarks.equipmentParts?.maxUpdatedAtMs || 0,
          },
        }
      : undefined,
  });
}

