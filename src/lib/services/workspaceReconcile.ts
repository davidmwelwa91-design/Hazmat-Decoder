import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirestoreConnectionError,
  OperationType,
  withFirestoreRetry,
} from '../firebase';
import {
  CachedWorkspaceSnapshot,
  CollectionWatermark,
  computeMaxUpdatedAtMs,
  computeStatsFromCatalogue,
  computeWorkspaceWatermarks,
  extractTimestampMillis,
  mergeRecordsById,
  WorkspaceWatermarks,
} from '../localCache';
import {
  FittingRecord,
  HazmatPriceRecord,
  HazmatStockRecord,
  StockImportHistoryEntry,
  StockItemRecord,
} from '../../types/fitting';
import { EquipmentPartRecord } from '../../types/equipmentPart';
import { fetchEquipmentPartsIndex } from './equipmentPartsService';
import {
  fetchAppSettings,
  fetchCatalogueSearchIndex,
  fetchFastMoverSettings,
  fetchGatesReferencesIndex,
  fetchHazmatPrices,
  fetchHazmatStockIndex,
  fetchStockImportHistory,
  fetchStockItemsIndex,
} from './catalogueCore';

export type CollectionSyncDecision = 'unchanged' | 'clear' | 'delta' | 'full';

export function decideCollectionSyncAction(
  cachedCount: number,
  cachedMaxUpdatedAtMs: number,
  cloudWm: CollectionWatermark
): CollectionSyncDecision {
  if (cloudWm.count === 0) {
    return cachedCount === 0 ? 'unchanged' : 'clear';
  }
  if (cachedCount === 0) {
    return 'full';
  }
  if (cloudWm.count === cachedCount && cloudWm.maxUpdatedAtMs <= cachedMaxUpdatedAtMs) {
    return 'unchanged';
  }
  if (
    cloudWm.count >= cachedCount &&
    cachedMaxUpdatedAtMs > 0 &&
    cloudWm.maxUpdatedAtMs > cachedMaxUpdatedAtMs
  ) {
    return 'delta';
  }
  return 'full';
}

export async function probeCollectionWatermark(path: string): Promise<CollectionWatermark> {
  try {
    const colRef = collection(db, path);
    const [countSnap, latestSnap] = await withFirestoreRetry(() =>
      Promise.all([
        getCountFromServer(colRef),
        getDocs(query(colRef, orderBy('updatedAt', 'desc'), limit(1))),
      ])
    );
    const count = countSnap.data().count;
    const maxUpdatedAtMs = latestSnap.empty
      ? 0
      : extractTimestampMillis(latestSnap.docs[0].data()?.updatedAt);
    return { count, maxUpdatedAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function fetchDeltaDocsSince<T extends { id: string }>(
  path: string,
  sinceMs: number,
  maxDocs = 600,
  includeDocId = false
): Promise<T[] | null> {
  try {
    const q = query(
      collection(db, path),
      where('updatedAt', '>', Timestamp.fromMillis(sinceMs)),
      orderBy('updatedAt', 'asc'),
      limit(maxDocs)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    if (snap.docs.length >= maxDocs) {
      return null;
    }
    return snap.docs.map((d) =>
      includeDocId
        ? ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T)
        : (d.data() as T)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reconcileCollectionWithCloud<T extends { id: string }>(params: {
  path: string;
  cachedItems: T[];
  explicitWatermark?: CollectionWatermark;
  cloudWatermark: CollectionWatermark | null;
  fullFetcher: () => Promise<T[]>;
  includeDocId?: boolean;
  postProcess?: (items: T[]) => T[];
}): Promise<{
  items: T[];
  changed: boolean;
  mode: 'unchanged' | 'delta' | 'full';
  deltaCount: number;
}> {
  const {
    path,
    cachedItems,
    explicitWatermark,
    cloudWatermark,
    fullFetcher,
    includeDocId = false,
    postProcess,
  } = params;

  if (!cloudWatermark) {
    if (cachedItems.length > 0) {
      return { items: cachedItems, changed: false, mode: 'unchanged', deltaCount: 0 };
    }
    const fresh = await fullFetcher();
    return {
      items: postProcess ? postProcess(fresh) : fresh,
      changed: fresh.length > 0,
      mode: fresh.length > 0 ? 'full' : 'unchanged',
      deltaCount: fresh.length,
    };
  }

  const cachedCount = explicitWatermark ? explicitWatermark.count : cachedItems.length;
  let cachedMaxMs = explicitWatermark ? explicitWatermark.maxUpdatedAtMs : 0;
  if (!explicitWatermark && cachedItems.length > 0) {
    const derived = computeMaxUpdatedAtMs(
      cachedItems as Array<{ updatedAt?: unknown; createdAt?: unknown }>
    );
    cachedMaxMs = derived > 0 ? Math.max(0, derived - 1000) : 0;
  }

  const decision = decideCollectionSyncAction(cachedCount, cachedMaxMs, cloudWatermark);

  if (decision === 'unchanged') {
    return { items: cachedItems, changed: false, mode: 'unchanged', deltaCount: 0 };
  }
  if (decision === 'clear') {
    return { items: [], changed: true, mode: 'full', deltaCount: 0 };
  }
  if (decision === 'delta') {
    const delta = await fetchDeltaDocsSince<T>(path, cachedMaxMs, 600, includeDocId);
    if (delta !== null && delta.length > 0) {
      const merged = mergeRecordsById(cachedItems, delta);
      if (merged.length === cloudWatermark.count) {
        const finalItems = postProcess ? postProcess(merged) : merged;
        return { items: finalItems, changed: true, mode: 'delta', deltaCount: delta.length };
      }
    }
  }

  const fresh = await fullFetcher();
  return {
    items: postProcess ? postProcess(fresh) : fresh,
    changed: true,
    mode: 'full',
    deltaCount: fresh.length,
  };
}

export interface WorkspaceReconcileResult {
  changed: boolean;
  unreachable?: boolean;
  checkedAt: number;
  snapshot: Omit<CachedWorkspaceSnapshot, 'version'>;
  watermarks: WorkspaceWatermarks;
  importHistory?: StockImportHistoryEntry[];
  collectionModes: {
    fittings: 'unchanged' | 'delta' | 'full';
    stockItems: 'unchanged' | 'delta' | 'full';
    hazmatStock: 'unchanged' | 'delta' | 'full';
    equipmentParts: 'unchanged' | 'delta' | 'full';
    gatesReferences: 'unchanged' | 'full';
    hazmatPrices?: 'unchanged' | 'delta' | 'full';
  };
}

export async function reconcileCachedWorkspaceWithCloud(
  cached: CachedWorkspaceSnapshot,
  canReadAdminData: boolean
): Promise<WorkspaceReconcileResult> {
  const checkedAt = Date.now();

  // Wave 1: verify core Firestore reachability with a compact probe before opening remaining watermarks
  let fittingsWm: CollectionWatermark;
  let remoteAppSettings: Awaited<ReturnType<typeof fetchAppSettings>> | null;
  let remoteFmSettings: Awaited<ReturnType<typeof fetchFastMoverSettings>>;
  try {
    [fittingsWm, remoteAppSettings, remoteFmSettings] = await Promise.all([
      probeCollectionWatermark('fittings'),
      fetchAppSettings().catch(() => null),
      fetchFastMoverSettings().catch(() => cached.fastMoverSettings),
    ]);
  } catch (coreProbeErr) {
    if (isFirestoreConnectionError(coreProbeErr)) {
      const { version: _v, ...restCached } = cached;
      return {
        changed: false,
        unreachable: true,
        checkedAt,
        snapshot: restCached,
        watermarks:
          cached.watermarks ??
          computeWorkspaceWatermarks({
            catalogue: cached.catalogue,
            stockItems: cached.stockItems || [],
            hazmatStock: cached.hazmatStock || [],
            equipmentParts: cached.equipmentParts,
            gatesReferences: cached.gatesReferences || [],
            hazmatPrices: canReadAdminData ? cached.hazmatPrices : undefined,
            fastMoverSettingsUpdatedAt: cached.fastMoverSettings.updatedAt,
            catalogueSeedVersion: cached.catalogueSeedVersion,
          }),
        collectionModes: {
          fittings: 'unchanged',
          stockItems: 'unchanged',
          hazmatStock: 'unchanged',
          equipmentParts: 'unchanged',
          gatesReferences: 'unchanged',
        },
      };
    }
    throw coreProbeErr;
  }

  // Wave 2: remaining collection watermarks
  const [
    stockItemsWm,
    hazmatStockWm,
    equipmentPartsWm,
    gatesCountSnap,
    hazmatPricesWm,
    importHistoryCountSnap,
  ] = await Promise.all([
    probeCollectionWatermark('stockItems').catch(() => null),
    probeCollectionWatermark('hazmatStock').catch(() => null),
    probeCollectionWatermark('equipmentParts').catch(() => null),
    withFirestoreRetry(() => getCountFromServer(collection(db, 'gatesReferences'))).catch(() => null),
    canReadAdminData
      ? probeCollectionWatermark('hazmatPrices').catch(() => null)
      : Promise.resolve(undefined),
    canReadAdminData
      ? withFirestoreRetry(() => getCountFromServer(collection(db, 'importHistory'))).catch(() => null)
      : Promise.resolve(null),
  ]);

  const gatesCloudCount = gatesCountSnap ? gatesCountSnap.data().count : cached.gatesReferences.length;
  const gatesNeedFull = gatesCloudCount !== cached.gatesReferences.length;

  const hasCachedPrices = canReadAdminData && Array.isArray(cached.hazmatPrices);
  const hasCachedEquipmentParts = Array.isArray(cached.equipmentParts);
  const [
    fittingsRes,
    stockItemsRes,
    hazmatStockRes,
    equipmentPartsRes,
    freshGatesRefs,
    hazmatPricesRes,
    freshImportHistory,
  ] = await Promise.all([
    reconcileCollectionWithCloud<FittingRecord>({
      path: 'fittings',
      cachedItems: cached.catalogue,
      explicitWatermark: cached.watermarks?.fittings,
      cloudWatermark: fittingsWm,
      includeDocId: true,
      fullFetcher: () => fetchCatalogueSearchIndex(),
    }),
    reconcileCollectionWithCloud<StockItemRecord>({
      path: 'stockItems',
      cachedItems: cached.stockItems || [],
      explicitWatermark: cached.watermarks?.stockItems,
      cloudWatermark: stockItemsWm,
      includeDocId: true,
      fullFetcher: () => fetchStockItemsIndex().catch(() => cached.stockItems || []),
      postProcess: (items) =>
        [...items].sort((a, b) => (b.avgMonthlyDemand || 0) - (a.avgMonthlyDemand || 0)),
    }),
    reconcileCollectionWithCloud<HazmatStockRecord>({
      path: 'hazmatStock',
      cachedItems: cached.hazmatStock || [],
      explicitWatermark: cached.watermarks?.hazmatStock,
      cloudWatermark: hazmatStockWm,
      includeDocId: true,
      fullFetcher: () => fetchHazmatStockIndex().catch(() => cached.hazmatStock || []),
    }),
    reconcileCollectionWithCloud<EquipmentPartRecord>({
      path: 'equipmentParts',
      cachedItems: hasCachedEquipmentParts ? cached.equipmentParts || [] : [],
      explicitWatermark: hasCachedEquipmentParts ? cached.watermarks?.equipmentParts : undefined,
      cloudWatermark: equipmentPartsWm,
      includeDocId: true,
      fullFetcher: () => fetchEquipmentPartsIndex().catch(() => cached.equipmentParts || []),
      postProcess: (items) => [...items].sort((a, b) => a.itemCode.localeCompare(b.itemCode)),
    }),
    gatesNeedFull
      ? fetchGatesReferencesIndex().catch(() => cached.gatesReferences || [])
      : Promise.resolve(cached.gatesReferences || []),
    canReadAdminData && hazmatPricesWm
      ? reconcileCollectionWithCloud<HazmatPriceRecord>({
          path: 'hazmatPrices',
          cachedItems: hasCachedPrices ? cached.hazmatPrices || [] : [],
          explicitWatermark: hasCachedPrices ? cached.watermarks?.hazmatPrices : undefined,
          cloudWatermark: hazmatPricesWm,
          fullFetcher: () => fetchHazmatPrices().catch(() => cached.hazmatPrices || []),
          includeDocId: true,
          postProcess: (items) =>
            [...items].sort((a, b) => a.hazmatCode.localeCompare(b.hazmatCode)),
        })
      : Promise.resolve(undefined),
    canReadAdminData &&
    importHistoryCountSnap &&
    importHistoryCountSnap.data().count !== (cached.watermarks?.importHistoryCount ?? -1)
      ? fetchStockImportHistory().catch(() => undefined)
      : Promise.resolve(undefined),
  ]);

  const nextDefaultPageSize = remoteAppSettings?.defaultPageSize ?? cached.defaultPageSize;
  const nextCatalogueSeedVersion =
    typeof remoteAppSettings?.catalogueSeedVersion === 'number'
      ? remoteAppSettings.catalogueSeedVersion
      : cached.catalogueSeedVersion;

  const appSettingsChanged =
    nextDefaultPageSize !== cached.defaultPageSize ||
    nextCatalogueSeedVersion !== cached.catalogueSeedVersion ||
    (remoteAppSettings?.updatedAt !== undefined &&
      extractTimestampMillis(remoteAppSettings.updatedAt) !==
        (cached.watermarks?.appSettingsUpdatedAtMs ?? 0));

  const fmRemoteUpdatedAtMs = extractTimestampMillis(remoteFmSettings.updatedAt);
  const fmChanged =
    fmRemoteUpdatedAtMs !== (cached.watermarks?.fastMoverSettingsUpdatedAtMs ?? 0) ||
    remoteFmSettings.hoseThreshold !== cached.fastMoverSettings.hoseThreshold ||
    remoteFmSettings.fittingComponentThreshold !==
      cached.fastMoverSettings.fittingComponentThreshold ||
    remoteFmSettings.consumablesThreshold !== cached.fastMoverSettings.consumablesThreshold ||
    remoteFmSettings.consumablesEnabled !== cached.fastMoverSettings.consumablesEnabled ||
    remoteFmSettings.unclassifiedEnabled !== cached.fastMoverSettings.unclassifiedEnabled;

  const nextStats = computeStatsFromCatalogue(fittingsRes.items);

  const watermarks = computeWorkspaceWatermarks({
    catalogue: fittingsRes.items,
    stockItems: stockItemsRes.items,
    hazmatStock: hazmatStockRes.items,
    equipmentParts: equipmentPartsRes.items,
    gatesReferences: freshGatesRefs,
    hazmatPrices: canReadAdminData ? hazmatPricesRes?.items : undefined,
    appSettingsUpdatedAt: remoteAppSettings?.updatedAt,
    catalogueSeedVersion: nextCatalogueSeedVersion,
    fastMoverSettingsUpdatedAt: remoteFmSettings.updatedAt,
    importHistoryCount: canReadAdminData
      ? importHistoryCountSnap
        ? importHistoryCountSnap.data().count
        : cached.watermarks?.importHistoryCount
      : undefined,
  });

  watermarks.fittings.maxUpdatedAtMs = Math.max(
    watermarks.fittings.maxUpdatedAtMs,
    fittingsWm.maxUpdatedAtMs
  );
  if (stockItemsWm) {
    watermarks.stockItems.maxUpdatedAtMs = Math.max(
      watermarks.stockItems.maxUpdatedAtMs,
      stockItemsWm.maxUpdatedAtMs
    );
  }
  if (hazmatStockWm) {
    watermarks.hazmatStock.maxUpdatedAtMs = Math.max(
      watermarks.hazmatStock.maxUpdatedAtMs,
      hazmatStockWm.maxUpdatedAtMs
    );
  }
  if (watermarks.equipmentParts && equipmentPartsWm) {
    watermarks.equipmentParts.maxUpdatedAtMs = Math.max(
      watermarks.equipmentParts.maxUpdatedAtMs,
      equipmentPartsWm.maxUpdatedAtMs
    );
  }
  if (watermarks.hazmatPrices && hazmatPricesWm) {
    watermarks.hazmatPrices.maxUpdatedAtMs = Math.max(
      watermarks.hazmatPrices.maxUpdatedAtMs,
      hazmatPricesWm.maxUpdatedAtMs
    );
  }

  const changed =
    fittingsRes.changed ||
    stockItemsRes.changed ||
    hazmatStockRes.changed ||
    equipmentPartsRes.changed ||
    gatesNeedFull ||
    Boolean(hazmatPricesRes?.changed) ||
    appSettingsChanged ||
    fmChanged;

  const snapshot: Omit<CachedWorkspaceSnapshot, 'version'> = {
    syncedAt: checkedAt,
    source: 'firestore',
    catalogue: fittingsRes.items,
    hazmatStock: hazmatStockRes.items,
    gatesReferences: freshGatesRefs,
    stockItems: stockItemsRes.items,
    equipmentParts: equipmentPartsRes.items,
    hazmatPrices: canReadAdminData ? hazmatPricesRes?.items : undefined,
    fastMoverSettings: remoteFmSettings,
    defaultPageSize: nextDefaultPageSize,
    catalogueSeedVersion: nextCatalogueSeedVersion,
    stats: nextStats,
    watermarks,
  };

  return {
    changed,
    checkedAt,
    snapshot,
    watermarks,
    importHistory: freshImportHistory,
    collectionModes: {
      fittings: fittingsRes.mode,
      stockItems: stockItemsRes.mode,
      hazmatStock: hazmatStockRes.mode,
      equipmentParts: equipmentPartsRes.mode,
      gatesReferences: gatesNeedFull ? 'full' : 'unchanged',
      ...(hazmatPricesRes ? { hazmatPrices: hazmatPricesRes.mode } : {}),
    },
  };
}
