import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Cloud,
  Database,
  ExternalLink,
  Flag,
  Home,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Ruler,
  Settings,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, getCountFromServer, getDocs } from 'firebase/firestore';
import {
  auth,
  db,
  FIRESTORE_PRICING_URL,
  FIRESTORE_UPGRADE_URL,
  googleProvider,
  isFirestoreConnectionError,
  isFirestoreQuotaError,
} from './lib/firebase';
import { formatAuthError, formatReadableAppError } from './lib/authErrors';
import {
  auditAndSyncHazmatWithAi,
  BOOTSTRAPPED_ADMIN_EMAIL,
  buildLocalKomatsuWa500Records,
  bulkImportEquipmentParts,
  createEquipmentPart,
  createFitting,
  CURRENT_CATALOGUE_SEED_VERSION,
  DashboardStats,
  deleteEquipmentPart,
  deleteFitting,
  ensureUserProfile,
  fetchAppSettings,
  fetchCatalogueSearchIndex,
  fetchEquipmentPartsIndex,
  fetchFastMoverSettings,
  fetchGatesReferencesIndex,
  fetchHazmatPrices,
  fetchHazmatStockIndex,
  fetchOpenFlaggedCount,
  fetchStockImportHistory,
  fetchStockItemsIndex,
  importAttachedSoftrDatabase,
  importDefaultMiningStockCsv,
  markCatalogueSeedVersion,
  mergeThreadGuidesWithFirestore,
  reconcileCachedWorkspaceWithCloud,
  subscribeUserSearchHistory,
  syncAeroquipCatalog,
  syncDefaultKomatsuWa500Catalogue,
  syncGates24G1CatalogEntry,
  syncGatesAdaptersCatalog,
  syncGatesAndJachrisExpandedCatalog,
  syncGreaseNipplesCatalog,
  syncHawIntertracoWeatherheadCatalog,
  syncHazmatPdfCatalog,
  syncJicCategoryCatalogue,
  syncManuliCatalog,
  syncOemAndPeerBrandsCatalog,
  syncStockItemsToFittingsCatalogue,
  updateEquipmentPart,
  updateFitting,
  upsertHazmatPrice,
} from './lib/firestoreService';
import { expandCodeAliases } from './lib/decodingEngine';
import {
  applyHazmatMatchToFitting,
  createHazmatIndex,
  matchFittingToHazmatEntry,
} from './lib/hazmatMatcher';
import {
  computeStatsFromCatalogue,
  computeWorkspaceWatermarks,
  loadCachedWorkspaceSnapshot,
  saveCachedWorkspaceSnapshot,
} from './lib/localCache';
import { buildLocalWorkspaceFallback } from './lib/localCatalogueFallback';
import { inferFittingCategory } from './lib/fittingClassifier';
import { DEFAULT_FAST_MOVER_SETTINGS } from './lib/stockClassifier';
import { isStockEligibleForFittingsCatalogue } from './lib/stockToCatalogue';
import { isGenericBrandLabel, normalizeBrandName } from './lib/brandNormalization';
import { compactCode } from './lib/codeNormalization';
import type { ClientStockAnalysisResult } from './lib/clientStock';
import { getUserCapabilities } from './lib/permissions';
import {
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  GatesReferenceRecord,
  HazmatPriceInput,
  HazmatPriceRecord,
  HazmatStockRecord,
  SearchHistoryEntry,
  StockImportHistoryEntry,
  StockItemRecord,
  ThreadStandard,
  UserProfile,
} from './types/fitting';
import { EquipmentPartInput, EquipmentPartRecord } from './types/equipmentPart';
import {
  createInitialQuoteDraft,
  mergeQuoteLineItems,
  QuoteDocumentDraft,
  QuoteLineItem,
} from './types/quote';
import type { BinLabelItem } from './lib/barcode';
import { mergeWithFleetEquipmentParts } from './data/fleetEquipmentParts';
import { THREAD_GUIDES } from './data/threadGuides';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import type { AdminPanelTab } from './components/AdminPanelModal';
import hydraforgeLogoUrl from './assets/images/hydraforge_logo_1797743639031.jpg';
import hydraforgeIconUrl from './assets/images/hydraforge_icon_1797743641949.jpg';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(() =>
    factory().catch(async (firstErr) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      try {
        return await factory();
      } catch {
        throw firstErr;
      }
    })
  );
}

const FittingsCatalogue = lazyWithRetry(() =>
  import('./components/FittingsCatalogue').then((m) => ({ default: m.FittingsCatalogue }))
);
const ThreadGuide = lazyWithRetry(() =>
  import('./components/ThreadGuide').then((m) => ({ default: m.ThreadGuide }))
);
const StockAndReorderWorkspace = lazyWithRetry(() =>
  import('./components/StockAndReorderWorkspace').then((m) => ({
    default: m.StockAndReorderWorkspace,
  }))
);
const QuoteRfqBuilder = lazyWithRetry(() =>
  import('./components/QuoteRfqBuilder').then((m) => ({ default: m.QuoteRfqBuilder }))
);
const BinLabelPrintModal = lazyWithRetry(() =>
  import('./components/BinLabelPrintModal').then((m) => ({ default: m.BinLabelPrintModal }))
);
const BarcodeScannerModal = lazyWithRetry(() =>
  import('./components/BarcodeScannerModal').then((m) => ({ default: m.BarcodeScannerModal }))
);
const FittingFormModal = lazyWithRetry(() =>
  import('./components/FittingFormModal').then((m) => ({ default: m.FittingFormModal }))
);
const FittingDetailModal = lazyWithRetry(() =>
  import('./components/FittingDetailModal').then((m) => ({ default: m.FittingDetailModal }))
);
const ImportExportModal = lazyWithRetry(() =>
  import('./components/ImportExportModal').then((m) => ({ default: m.ImportExportModal }))
);
const AdminPanelModal = lazyWithRetry(() =>
  import('./components/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal }))
);
const HoseDesignerWorkspace = lazyWithRetry(() =>
  import('./components/designer/HoseDesignerWorkspace').then((m) => ({
    default: m.HoseDesignerWorkspace,
  }))
);
const EquipmentPartsCatalogue = lazyWithRetry(() =>
  import('./components/EquipmentPartsCatalogue').then((m) => ({
    default: m.EquipmentPartsCatalogue,
  }))
);
const EquipmentPartFormModal = lazyWithRetry(() =>
  import('./components/EquipmentPartFormModal').then((m) => ({
    default: m.EquipmentPartFormModal,
  }))
);
const EquipmentPartDetailModal = lazyWithRetry(() =>
  import('./components/EquipmentPartDetailModal').then((m) => ({
    default: m.EquipmentPartDetailModal,
  }))
);

const LazyPanelFallback = (
  <div className="min-h-[40vh] flex items-center justify-center text-sm text-text-muted">
    <Loader2 className="w-5 h-5 animate-spin text-brand-600 dark:text-brand-400 mr-2" />
    <span>Loading view...</span>
  </div>
);

type NavTab =
  | 'home'
  | 'fittings'
  | 'equipment-parts'
  | 'quotes'
  | 'designer'
  | 'stock-reorder'
  | 'thread-guide';

const APP_LOGO_PATH = hydraforgeLogoUrl;
const APP_ICON_PATH = hydraforgeIconUrl;
const APP_NAME = 'HydraForge';
const APP_TAGLINE = 'Engineer. Configure. Connect';
const APP_DESCRIPTION = 'Hydraulics, Equipment Parts & Stock Platform';

function computeStartupSyncNeeds(
  records: FittingRecord[],
  stockList: StockItemRecord[],
  isMainAdminUser: boolean,
  alreadyAttempted: boolean,
  catalogueSeedVersion?: number
) {
  if (!isMainAdminUser || alreadyAttempted) {
    return {
      needsInitialDatabaseImport: false,
      needsHazmatPdfSync: false,
      needsGatesAdaptersSync: false,
      needsJicCategorySync: false,
      needsHazmatAiAudit: false,
      needsAeroquipSync: false,
      needsManuliSync: false,
      needsHawIntertracoWeatherheadSync: false,
      needsOemAndPeerBrandsSync: false,
      needsGatesJachrisExpandedSync: false,
      needsGates24G1Sync: false,
      needsGreaseNipplesSync: false,
      needsDefaultStockSeed: false,
      needsStockToCatalogueSync: false,
      anyNeeded: false,
    };
  }

  const stats = computeStatsFromCatalogue(records);
  const needsInitialDatabaseImport =
    stats.totalCodes === 0 || (stats.sampleCount > 0 && stats.totalCodes <= 20);

  const hasSeededCloudVersion =
    typeof catalogueSeedVersion === 'number' &&
    catalogueSeedVersion >= CURRENT_CATALOGUE_SEED_VERSION &&
    !needsInitialDatabaseImport;

  const hasRecords = !needsInitialDatabaseImport && records.length > 0 && !hasSeededCloudVersion;

  const needsHazmatPdfSync =
    hasRecords &&
    (localStorage.getItem('hazmat_pdf_synced_v4') !== '1' ||
      !records.some((f) => f.supplierItemCode === 'R2AT04') ||
      !records.some((f) => f.supplierItemCode === 'BKHR-16') ||
      !records.some((f) => f.supplierItemCode === 'METF18L08') ||
      !records.some((f) => f.supplierItemCode === 'WC5205X10X08') ||
      !records.some((f) => f.supplierItemCode === 'WTF5405X12X12') ||
      !records.some((f) => f.supplierItemCode === 'DIBT0604') ||
      records.some((f) => f.jachrisCode === 'HHWB0025' && f.supplierItemCode !== 'R2AT16'));

  const needsGatesAdaptersSync =
    hasRecords &&
    (localStorage.getItem('gates_adapters_synced_v1') !== '1' ||
      !records.some((f) => f.supplierItemCode === 'G60301-0404X') ||
      records.some(
        (f) => /^G609[0-5]\d-/.test(f.supplierItemCode) && f.category === 'Adapter / plug'
      ) ||
      records.some(
        (f) =>
          /^G(?:63980|64094|64097|64098|64099|64790|64792|64793|64794|64795|65097|65099|65597|65599|73050|73060)-/.test(
            f.supplierItemCode
          ) && f.category !== 'Adapter / plug'
      ));

  const needsJicCategorySync =
    hasRecords &&
    (localStorage.getItem('jic_category_synced_v1') !== '1' ||
      records.some((f) => {
        if (f.isSample || f.category === 'JIC') return false;
        const inferred = inferFittingCategory({
          category: f.category,
          description: f.description,
          threadType: f.threadType,
          connectionType: f.connectionType,
          code: [f.jachrisCode, f.regularCode, f.gatesCode, f.supplierItemCode]
            .filter(Boolean)
            .join(' '),
        });
        return inferred === 'JIC';
      }));

  const needsHazmatAiAudit =
    hasRecords &&
    (localStorage.getItem('hazmat_ai_audit_v2') !== '1' ||
      !records.some((f) => f.regularCode === 'CAHU0016' || f.supplierItemCode === 'R816') ||
      !records.some((f) => f.regularCode === 'LWB 20' || f.supplierItemCode === 'LWB 20') ||
      !records.some((f) => f.regularCode === 'KOMF0808' || f.supplierItemCode === 'KOMF0808') ||
      !records.some(
        (f) =>
          f.category === 'Quick coupler' &&
          /CLAW/i.test(f.description) &&
          /FEMALE/i.test(f.description)
      ) ||
      records.some(
        (f) =>
          !f.isSample &&
          ((f.category === 'DIN' &&
            /(SPRING GUARD|BALL VAL|LPBV|HPBV|NPTM20)/i.test(
              `${f.description} ${f.regularCode} ${f.supplierItemCode}`
            )) ||
            (f.category !== 'Hose ferrule' &&
              /\b(COLLAR|LAROX)\b/i.test(`${f.description} ${f.regularCode}`)))
      ));

  const needsAeroquipSync =
    hasRecords &&
    (localStorage.getItem('aeroquip_catalogue_synced_v1') !== '1' ||
      !records.some((f) => f.supplierItemCode === 'FCM4432' && f.brand === 'Aeroquip') ||
      !records.some((f) => f.supplierItemCode === 'FCP0138' && f.brand === 'Aeroquip') ||
      !records.some((f) => f.supplierItemCode === 'FBM3011' && f.brand === 'Aeroquip'));

  const needsManuliSync =
    hasRecords &&
    (localStorage.getItem('manuli_catalogue_synced_v1') !== '1' ||
      !records.some((f) => f.supplierItemCode === 'H01007006' && f.brand === 'Manuli') ||
      !records.some((f) => f.supplierItemCode === 'OPK20512-06A04' && f.brand === 'Manuli') ||
      !records.some((f) => f.supplierItemCode === 'M22512' && f.brand === 'Manuli'));

  const needsHawIntertracoWeatherheadSync =
    hasRecords &&
    (localStorage.getItem('haw_intertraco_weatherhead_synced_v2') !== '1' ||
      !records.some(
        (f) => f.regularCode === 'C5205X04X02' && f.brand === 'Eaton / Weatherhead'
      ) ||
      !records.some((f) => f.regularCode === 'AX42B-12-12' && f.brand === 'Intertraco') ||
      !records.some((f) => f.regularCode === 'SN03T-08' && f.brand === 'Intertraco') ||
      !records.some((f) => f.regularCode === 'KOMF45-04-04' && f.brand === 'HAW') ||
      !records.some((f) => f.regularCode === 'BSPF-04-06' && f.brand === 'HAW'));

  const needsGates24G1Sync =
    hasRecords &&
    !records.some(
      (f) =>
        !f.isSample &&
        (f.gatesCode || '').trim().toUpperCase() === '24G1' &&
        (f.jachrisCode || '').trim().toUpperCase() === 'HHWC0038' &&
        /GATES GLOBAL G1/i.test(f.description || '')
    );

  const needsOemAndPeerBrandsSync =
    hasRecords &&
    (localStorage.getItem('oem_peer_brands_synced_v3') !== '1' ||
      !records.some((f) => f.regularCode === '2TJ/16' && f.brand === 'Fluiconnecto') ||
      !records.some((f) => f.regularCode === '10643-32-32' && f.brand === 'Parker') ||
      !records.some((f) => f.regularCode === 'T2SN-08' && f.brand === 'Alfagomma') ||
      !records.some((f) => f.regularCode === 'F1A-32' && f.brand === 'Alfagomma') ||
      !records.some((f) => f.regularCode === 'XT3-16' && f.brand === 'Caterpillar (CAT)') ||
      !records.some((f) => f.regularCode === '24GSP-24FLC' && f.brand === 'Caterpillar (CAT)') ||
      !records.some((f) => f.regularCode === '1P-4577' && f.brand === 'Caterpillar (CAT)') ||
      !records.some((f) => f.regularCode === '8T-0076' && f.brand === 'Caterpillar (CAT)') ||
      !records.some((f) => f.regularCode === '4G-4FKX90' && f.brand === 'Komatsu') ||
      !records.some((f) => f.supplierItemCode === 'G65700-0404' && f.brand === 'Komatsu') ||
      records.some((f) => f.regularCode === '8T-6870' && f.brand === 'Caterpillar (CAT)') ||
      records.some(
        (f) =>
          (f.supplierItemCode || '').trim().toUpperCase() === 'JIC/SAE REDUCER' ||
          (f.stockItemCode === '61507' && (!f.brand || isGenericBrandLabel(f.brand))) ||
          (f.brand && (normalizeBrandName(f.brand) !== f.brand.trim() || isGenericBrandLabel(f.brand)))
      ));

  const needsGatesJachrisExpandedSync =
    hasRecords &&
    (localStorage.getItem('gates_jachris_expanded_v1') !== '1' ||
      !records.some((f) => f.regularCode === '32GS1F-2' && f.brand === 'Gates') ||
      !records.some((f) => f.regularCode === '32EFG6K' && f.brand === 'Gates') ||
      !records.some((f) => f.regularCode === '16GS-16FLH' && f.brand === 'Gates') ||
      !records.some((f) => compactCode(f.regularCode) === 'RED10FJS06J'));

  const needsGreaseNipplesSync =
    hasRecords &&
    (localStorage.getItem('grease_nipples_synced_v2') !== '1' ||
      !records.some((f) => f.regularCode === '1101156' && f.brand === 'UMETA') ||
      !records.some((f) => f.regularCode === 'H1-2-BP' && f.brand === 'The Nipple Shop') ||
      !records.some((f) => f.regularCode === '2103001' && f.brand === 'The Nipple Shop') ||
      !records.some((f) => f.regularCode === 'NSGNB-5' && f.brand === 'The Nipple Shop'));

  const needsDefaultStockSeed = stockList.length === 0;
  const needsStockToCatalogueSync =
    stockList.some((s) => isStockEligibleForFittingsCatalogue(s) && !s.fittingId) ||
    (!hasSeededCloudVersion &&
      stockList.length > 0 &&
      localStorage.getItem('hazmat_stock_file_v6') !== '1');

  const anyNeeded =
    needsInitialDatabaseImport ||
    needsHazmatPdfSync ||
    needsGatesAdaptersSync ||
    needsJicCategorySync ||
    needsHazmatAiAudit ||
    needsAeroquipSync ||
    needsManuliSync ||
    needsHawIntertracoWeatherheadSync ||
    needsOemAndPeerBrandsSync ||
    needsGatesJachrisExpandedSync ||
    needsGates24G1Sync ||
    needsGreaseNipplesSync ||
    needsDefaultStockSeed ||
    needsStockToCatalogueSync;

  return {
    needsInitialDatabaseImport,
    needsHazmatPdfSync,
    needsGatesAdaptersSync,
    needsJicCategorySync,
    needsHazmatAiAudit,
    needsAeroquipSync,
    needsManuliSync,
    needsHawIntertracoWeatherheadSync,
    needsOemAndPeerBrandsSync,
    needsGatesJachrisExpandedSync,
    needsGates24G1Sync,
    needsGreaseNipplesSync,
    needsDefaultStockSeed,
    needsStockToCatalogueSync,
    anyNeeded,
  };
}

function AppShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'dark';
  });

  const themeInitializedRef = useRef(false);

  useEffect(() => {
    if (!themeInitializedRef.current) {
      themeInitializedRef.current = true;
      return;
    }
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('hydraforge_theme', theme);
    } catch {
      // ignore storage errors
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0D0C0B' : '#F6F4EF');
    }
    window.dispatchEvent(new CustomEvent('hydraforge-theme-change', { detail: theme }));
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Auth & RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signInInFlightRef = useRef(false);
  const signOutInFlightRef = useRef(false);
  const [logoFailed, setLogoFailed] = useState(false);

  // Catalogue & stats state
  const [catalogue, setCatalogue] = useState<FittingRecord[]>([]);
  const [hazmatStock, setHazmatStock] = useState<HazmatStockRecord[]>([]);
  const [gatesReferences, setGatesReferences] = useState<GatesReferenceRecord[]>([]);
  const [stockItems, setStockItems] = useState<StockItemRecord[]>([]);
  const [equipmentParts, setEquipmentParts] = useState<EquipmentPartRecord[]>([]);
  const [isEquipmentLocalMode, setIsEquipmentLocalMode] = useState(false);
  const [hazmatPrices, setHazmatPrices] = useState<HazmatPriceRecord[]>([]);
  const [fastMoverSettings, setFastMoverSettings] = useState<FastMoverSettings>({
    ...DEFAULT_FAST_MOVER_SETTINGS,
    updatedBy: '',
  });
  const [importHistory, setImportHistory] = useState<StockImportHistoryEntry[]>([]);
  const [selectedStockItem, setSelectedStockItem] = useState<StockItemRecord | null>(null);
  const [clientStockAnalysis, setClientStockAnalysis] =
    useState<ClientStockAnalysisResult | null>(null);
  const [stats, setStats] = useState<DashboardStats>({
    totalCodes: 0,
    missingRegularCode: 0,
    missingSupplierCode: 0,
    addedThisWeek: 0,
    sampleCount: 0,
  });
  const [statsLoading, setStatsLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{
    active: boolean;
    stage: string;
    processed: number;
    total: number;
  } | null>(null);
  const [defaultPageSize, setDefaultPageSize] = useState(25);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([]);
  const [threadGuides, setThreadGuides] = useState<ThreadStandard[]>(THREAD_GUIDES);
  const autoImportedRef = useRef(false);
  const autoStockSeededRef = useRef(false);
  const autoStockToCatalogueSyncedRef = useRef(false);
  const autoEquipmentSeededRef = useRef(false);
  const workspaceSyncGenRef = useRef(0);
  const authStateGenRef = useRef(0);
  const threadGuidesSyncedRef = useRef(false);
  const [reconcilingCloud, setReconcilingCloud] = useState(false);
  const [dataSourceMode, setDataSourceMode] = useState<'firestore' | 'cached' | 'local-fallback'>('firestore');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [quotaBanner, setQuotaBanner] = useState<{
    active: boolean;
    dismissed: boolean;
    reason: 'quota' | 'connection';
    detail: string;
  }>({ active: false, dismissed: false, reason: 'quota', detail: '' });
  const [syncError, setSyncError] = useState<string | null>(null);

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingRecord, setEditingRecord] = useState<FittingRecord | null>(null);
  const [prefillRecord, setPrefillRecord] = useState<Partial<FittingInput> | null>(null);
  const [detailRecord, setDetailRecord] = useState<FittingRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importModalInitialTab, setImportModalInitialTab] = useState<
    'stock' | 'fittings' | 'hazmat-prices' | 'history'
  >('stock');
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminModalInitialTab, setAdminModalInitialTab] = useState<AdminPanelTab>('users');
  const [openFlaggedCount, setOpenFlaggedCount] = useState(0);

  // Equipment Parts Modals state
  const [eqpFormOpen, setEqpFormOpen] = useState(false);
  const [eqpFormMode, setEqpFormMode] = useState<'create' | 'edit'>('create');
  const [editingEqpPart, setEditingEqpPart] = useState<EquipmentPartRecord | null>(null);
  const [eqpFormDefaults, setEqpFormDefaults] = useState<{
    equipmentMake?: string;
    equipmentModel?: string;
  }>({});
  const [detailEqpPart, setDetailEqpPart] = useState<EquipmentPartRecord | null>(null);

  // Combined Quote & RFQ builder state (persisted locally)
  const QUOTE_STORAGE_KEY = 'hydraforge_quote_rfq_v1';
  const [quoteDraft, setQuoteDraft] = useState<QuoteDocumentDraft>(() => {
    try {
      const saved = window.localStorage.getItem(QUOTE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<QuoteDocumentDraft>;
        if (parsed && Array.isArray(parsed.items)) {
          return {
            ...createInitialQuoteDraft(parsed.mode === 'RFQ' ? 'RFQ' : 'QUOTE'),
            ...parsed,
            items: parsed.items,
          };
        }
      }
    } catch {
      // Ignore invalid draft JSON
    }
    return createInitialQuoteDraft('QUOTE');
  });
  const [quoteToast, setQuoteToast] = useState<string | null>(null);
  const quoteToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(QUOTE_STORAGE_KEY, JSON.stringify(quoteDraft));
    } catch {
      // Ignore quota errors
    }
  }, [quoteDraft]);

  const [binLabelItems, setBinLabelItems] = useState<BinLabelItem[]>([]);
  const [scannerContext, setScannerContext] = useState<'home' | 'fittings' | 'equipment' | 'quote' | null>(null);
  const [externalHomeQuery, setExternalHomeQuery] = useState<string | null>(null);
  const [externalCatalogueQuery, setExternalCatalogueQuery] = useState<string | null>(null);
  const [externalCatalogueScope, setExternalCatalogueScope] = useState<
    'ALL' | 'FITTINGS' | 'STOCK' | 'NEEDS_REVIEW' | null
  >(null);
  const [externalEquipmentQuery, setExternalEquipmentQuery] = useState<string | null>(null);

  // Client-merged fleet parts (CAT, HITACHI, VOLVO) kept separate from Firestore writes
  const displayedEquipmentParts = useMemo(
    () => mergeWithFleetEquipmentParts(equipmentParts),
    [equipmentParts]
  );

  const handleAddToQuote = useCallback((items: Array<Omit<QuoteLineItem, 'id'>>) => {
    if (!items || items.length === 0) return;
    setQuoteDraft((prev) => ({
      ...prev,
      items: mergeQuoteLineItems(prev.items, items),
      updatedAt: Date.now(),
    }));
    const count = items.length;
    setQuoteToast(`Added ${count} item${count === 1 ? '' : 's'} to Quote / RFQ`);
    if (quoteToastTimerRef.current) {
      window.clearTimeout(quoteToastTimerRef.current);
    }
    quoteToastTimerRef.current = window.setTimeout(() => {
      setQuoteToast(null);
      quoteToastTimerRef.current = null;
    }, 2800);
  }, []);

  const handleBarcodeDetected = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim();
      const ctx = scannerContext;
      setScannerContext(null);
      if (!code) return;

      if (ctx === 'home') {
        setExternalHomeQuery(code);
        setActiveTab('home');
        return;
      }
      if (ctx === 'fittings') {
        setExternalCatalogueQuery(code);
        setActiveTab('fittings');
        return;
      }
      if (ctx === 'equipment') {
        setExternalEquipmentQuery(code);
        setActiveTab('equipment-parts');
        return;
      }
      if (ctx === 'quote') {
        const needle = code.toUpperCase();
        const norm = compactCode(code);
        const matchedEqp = displayedEquipmentParts.find(
          (p) =>
            p.itemCode.toUpperCase() === needle ||
            p.partNumber.toUpperCase() === needle ||
            (norm.length >= 4 &&
              (compactCode(p.partNumber) === norm ||
                (p.alternatePartNumbers || []).some((a) => compactCode(a) === norm)))
        );
        if (matchedEqp) {
          handleAddToQuote([
            {
              source: 'equipment',
              itemCode: matchedEqp.itemCode || '',
              partNumber: matchedEqp.partNumber || '',
              supplierCode: '',
              brand: matchedEqp.brand || matchedEqp.equipmentMake,
              category: matchedEqp.systemGroup,
              machineRef: `${matchedEqp.equipmentMake} ${matchedEqp.machineSeries || matchedEqp.equipmentModel}`,
              description: matchedEqp.fullDescription || matchedEqp.description,
              qty: 1,
              unit: 'EA',
              unitPrice: null,
              notes: 'Added via barcode scan',
            },
          ]);
          setActiveTab('quotes');
          return;
        }
        const matchedFit = catalogue.find((f) =>
          [f.jachrisCode, f.regularCode, f.gatesCode, f.supplierItemCode, f.stockItemCode]
            .filter(Boolean)
            .some((c) => c!.toUpperCase() === needle || (norm.length >= 4 && compactCode(c!) === norm))
        );
        if (matchedFit) {
          handleAddToQuote([
            {
              source: 'catalogue',
              itemCode: matchedFit.jachrisCode || matchedFit.stockItemCode || code,
              partNumber: matchedFit.gatesCode || matchedFit.regularCode || '',
              supplierCode: matchedFit.supplierItemCode || '',
              brand: matchedFit.brand || '',
              category: matchedFit.category || '',
              description: matchedFit.description || matchedFit.category,
              qty: 1,
              unit: matchedFit.uom || 'EA',
              unitPrice: null,
              notes: 'Added via barcode scan',
            },
          ]);
          setActiveTab('quotes');
          return;
        }
        handleAddToQuote([
          {
            source: 'manual',
            itemCode: code,
            partNumber: code,
            supplierCode: '',
            brand: '',
            category: '',
            description: `Scanned part (${code})`,
            qty: 1,
            unit: 'EA',
            unitPrice: null,
            notes: 'Added via barcode scan — verify description',
          },
        ]);
        setActiveTab('quotes');
      }
    },
    [scannerContext, displayedEquipmentParts, catalogue, handleAddToQuote]
  );

  const capabilities = useMemo(() => getUserCapabilities(userProfile), [userProfile]);
  const isAdmin = capabilities.isCatalogueAdmin;

  useEffect(() => {
    if (!capabilities.isMainAdmin || dataSourceMode === 'local-fallback') {
      if (!capabilities.isMainAdmin) setOpenFlaggedCount(0);
      return;
    }
    let cancelled = false;
    void fetchOpenFlaggedCount()
      .then((count) => {
        if (!cancelled) setOpenFlaggedCount(count);
      })
      .catch(() => {
        // Non-blocking badge count
      });
    return () => {
      cancelled = true;
    };
  }, [capabilities.isMainAdmin, dataSourceMode]);

  const applyWorkspaceSnapshot = useCallback(
    (snapshot: {
      catalogue: FittingRecord[];
      hazmatStock: HazmatStockRecord[];
      gatesReferences: GatesReferenceRecord[];
      stockItems: StockItemRecord[];
      equipmentParts?: EquipmentPartRecord[];
      hazmatPrices?: HazmatPriceRecord[];
      fastMoverSettings: FastMoverSettings;
      defaultPageSize?: number;
      stats: DashboardStats;
      syncedAt: number;
      source: 'firestore' | 'local-fallback';
    }, modeOverride?: 'firestore' | 'cached' | 'local-fallback', allowPrices = false) => {
      setStats(snapshot.stats);
      setCatalogue(snapshot.catalogue);
      setHazmatStock(snapshot.hazmatStock);
      setGatesReferences(snapshot.gatesReferences);
      setStockItems(snapshot.stockItems);
      const cloudEquipment = Array.isArray(snapshot.equipmentParts) ? snapshot.equipmentParts : [];
      if (cloudEquipment.length > 0) {
        setEquipmentParts(cloudEquipment);
        setIsEquipmentLocalMode(snapshot.source === 'local-fallback');
      } else {
        setEquipmentParts(buildLocalKomatsuWa500Records());
        setIsEquipmentLocalMode(true);
      }
      setHazmatPrices(allowPrices && Array.isArray(snapshot.hazmatPrices) ? snapshot.hazmatPrices : []);
      setFastMoverSettings(snapshot.fastMoverSettings);
      if (snapshot.defaultPageSize) {
        setDefaultPageSize(snapshot.defaultPageSize);
      }
      setLastSyncedAt(snapshot.syncedAt);
      setDataSourceMode(
        modeOverride ?? (snapshot.source === 'local-fallback' ? 'local-fallback' : 'cached')
      );
    },
    []
  );

  const activateQuotaFallback = useCallback(
    async (err: unknown, explicitReason?: 'quota' | 'connection') => {
      const reason: 'quota' | 'connection' =
        explicitReason ?? (isFirestoreQuotaError(err) ? 'quota' : 'connection');
      const detail =
        err instanceof Error
          ? err.message
          : reason === 'quota'
            ? 'Firestore daily quota exceeded.'
            : 'Unable to reach Cloud Firestore.';
      setQuotaBanner((prev) => ({
        active: true,
        dismissed: prev.active && prev.reason === reason ? prev.dismissed : false,
        reason,
        detail,
      }));

      const cached = await loadCachedWorkspaceSnapshot();
      if (cached && cached.catalogue.length > 0) {
        applyWorkspaceSnapshot(
          cached,
          cached.source === 'local-fallback' ? 'local-fallback' : 'cached',
          Boolean(cached.hazmatPrices?.length)
        );
        return;
      }

      try {
        setSyncStatus({
          active: true,
          stage:
            reason === 'quota'
              ? 'Firestore daily quota reached — loading local multi-brand catalogue...'
              : 'Cloud Firestore unreachable — loading local multi-brand catalogue...',
          processed: 0,
          total: 1,
        });
        const fallback = await buildLocalWorkspaceFallback();
        applyWorkspaceSnapshot(fallback, 'local-fallback');
      } finally {
        setSyncStatus(null);
      }
    },
    [applyWorkspaceSnapshot]
  );

  const loadWorkspaceData = useCallback(
    async (profile: UserProfile, forceCloud = false) => {
      const syncGen = ++workspaceSyncGenRef.current;
      const canReadAdminData =
        (profile.role === 'main_admin' || profile.role === 'admin') &&
        profile.status === 'active';
      const isMainAdminUser = profile.role === 'main_admin' && profile.status === 'active';

      setStatsLoading(true);
      try {
        const cached = await loadCachedWorkspaceSnapshot();
        if (workspaceSyncGenRef.current !== syncGen) return;

        let preloadedFromReconcile: Awaited<
          ReturnType<typeof reconcileCachedWorkspaceWithCloud>
        > | null = null;

        if (cached && cached.catalogue.length > 0) {
          const ageMs = Date.now() - cached.syncedAt;
          if (!forceCloud && cached.source === 'local-fallback' && ageMs < 15 * 60 * 1000) {
            applyWorkspaceSnapshot(cached, 'local-fallback', canReadAdminData);
            setQuotaBanner((prev) => ({
              active: true,
              dismissed: prev.dismissed,
              reason: prev.active ? prev.reason : 'quota',
              detail: prev.detail || 'Using local multi-brand fallback until cloud sync resumes.',
            }));
            return;
          }

          if (cached.source === 'firestore') {
            if (!forceCloud) {
              // Apply local cache immediately for instant startup & decoding,
              // then verify cloud freshness & apply only incremental deltas.
              applyWorkspaceSnapshot(cached, 'cached', canReadAdminData);
              setStatsLoading(false);
            }

            setReconcilingCloud(true);
            try {
              const reconciled = await reconcileCachedWorkspaceWithCloud(
                cached,
                canReadAdminData
              );
              if (workspaceSyncGenRef.current !== syncGen) return;

              if (reconciled.unreachable) {
                if (forceCloud) {
                  applyWorkspaceSnapshot(cached, 'cached', canReadAdminData);
                } else {
                  setDataSourceMode('cached');
                }
                setQuotaBanner((prev) => ({
                  active: true,
                  dismissed: prev.active && prev.reason === 'connection' ? prev.dismissed : false,
                  reason: 'connection',
                  detail: 'Cloud Firestore is temporarily unreachable. Using cached workspace data.',
                }));
                return;
              }

              if (reconciled.importHistory) {
                setImportHistory(reconciled.importHistory);
              }

              const needsMainAdminBundleSync =
                isMainAdminUser &&
                computeStartupSyncNeeds(
                  reconciled.snapshot.catalogue,
                  reconciled.snapshot.stockItems,
                  true,
                  autoImportedRef.current,
                  reconciled.snapshot.catalogueSeedVersion
                ).anyNeeded;

              if (!needsMainAdminBundleSync) {
                let nextSeedVersion = reconciled.snapshot.catalogueSeedVersion;
                if (
                  isMainAdminUser &&
                  (nextSeedVersion ?? 0) < CURRENT_CATALOGUE_SEED_VERSION &&
                  reconciled.snapshot.catalogue.length > 20
                ) {
                  nextSeedVersion = CURRENT_CATALOGUE_SEED_VERSION;
                  void markCatalogueSeedVersion(CURRENT_CATALOGUE_SEED_VERSION).catch(() => {});
                }

                let finalReconciledSnapshot =
                  nextSeedVersion !== reconciled.snapshot.catalogueSeedVersion
                    ? {
                        ...reconciled.snapshot,
                        catalogueSeedVersion: nextSeedVersion,
                        watermarks: reconciled.snapshot.watermarks
                          ? {
                              ...reconciled.snapshot.watermarks,
                              catalogueSeedVersion: nextSeedVersion,
                            }
                          : undefined,
                      }
                    : reconciled.snapshot;

                let seededEquipmentDuringReconcile = false;
                if (
                  isMainAdminUser &&
                  (finalReconciledSnapshot.equipmentParts?.length ?? 0) === 0 &&
                  !autoEquipmentSeededRef.current
                ) {
                  autoEquipmentSeededRef.current = true;
                  try {
                    const countSnap = await getCountFromServer(collection(db, 'equipmentParts'));
                    if (countSnap.data().count === 0 && workspaceSyncGenRef.current === syncGen) {
                      setSyncStatus({
                        active: true,
                        stage: 'Seeding KOMATSU WA500 Equipment Parts Catalogue...',
                        processed: 0,
                        total: 500,
                      });
                      await syncDefaultKomatsuWa500Catalogue([], (stage, processed, total) =>
                        setSyncStatus({ active: true, stage, processed, total })
                      );
                      const freshEquipment = await fetchEquipmentPartsIndex().catch(
                        () => [] as EquipmentPartRecord[]
                      );
                      if (freshEquipment.length > 0 && workspaceSyncGenRef.current === syncGen) {
                        seededEquipmentDuringReconcile = true;
                        finalReconciledSnapshot = {
                          ...finalReconciledSnapshot,
                          equipmentParts: freshEquipment,
                          watermarks: computeWorkspaceWatermarks({
                            catalogue: finalReconciledSnapshot.catalogue,
                            stockItems: finalReconciledSnapshot.stockItems,
                            hazmatStock: finalReconciledSnapshot.hazmatStock,
                            equipmentParts: freshEquipment,
                            gatesReferences: finalReconciledSnapshot.gatesReferences,
                            hazmatPrices: canReadAdminData
                              ? finalReconciledSnapshot.hazmatPrices
                              : undefined,
                            appSettingsUpdatedAt:
                              finalReconciledSnapshot.watermarks?.appSettingsUpdatedAtMs,
                            catalogueSeedVersion: finalReconciledSnapshot.catalogueSeedVersion,
                            fastMoverSettingsUpdatedAt:
                              finalReconciledSnapshot.fastMoverSettings.updatedAt,
                            importHistoryCount: canReadAdminData
                              ? finalReconciledSnapshot.watermarks?.importHistoryCount
                              : undefined,
                          }),
                        };
                      }
                    }
                  } catch {
                    // Non-fatal; local WA500 reference dataset remains active
                  } finally {
                    setSyncStatus(null);
                  }
                }

                if (reconciled.changed || seededEquipmentDuringReconcile) {
                  applyWorkspaceSnapshot(finalReconciledSnapshot, 'firestore', canReadAdminData);
                } else {
                  setDataSourceMode('firestore');
                  setLastSyncedAt(reconciled.checkedAt);
                  setFastMoverSettings(finalReconciledSnapshot.fastMoverSettings);
                  if (finalReconciledSnapshot.defaultPageSize) {
                    setDefaultPageSize(finalReconciledSnapshot.defaultPageSize);
                  }
                }
                setQuotaBanner({ active: false, dismissed: false, reason: 'quota', detail: '' });

                const shouldPersistUpdatedCache =
                  reconciled.changed ||
                  seededEquipmentDuringReconcile ||
                  nextSeedVersion !== reconciled.snapshot.catalogueSeedVersion ||
                  !cached.watermarks ||
                  !Array.isArray(cached.equipmentParts) ||
                  (canReadAdminData && !Array.isArray(cached.hazmatPrices));
                if (shouldPersistUpdatedCache) {
                  void saveCachedWorkspaceSnapshot(finalReconciledSnapshot);
                }

                if (!threadGuidesSyncedRef.current) {
                  threadGuidesSyncedRef.current = true;
                  try {
                    const guidesSnap = await getDocs(collection(db, 'threadGuides'));
                    if (workspaceSyncGenRef.current === syncGen && !guidesSnap.empty) {
                      setThreadGuides(
                        mergeThreadGuidesWithFirestore(
                          guidesSnap.docs.map((d) => d.data() as Partial<ThreadStandard>)
                        )
                      );
                    }
                  } catch {
                    // Verified static THREAD_GUIDES remains active
                  }
                }
                return;
              }

              preloadedFromReconcile = reconciled;
            } catch (reconcileErr) {
              const isQuota = isFirestoreQuotaError(reconcileErr);
              const isConn = isFirestoreConnectionError(reconcileErr);
              if (!forceCloud || isQuota || isConn) {
                if (forceCloud) {
                  applyWorkspaceSnapshot(cached, 'cached', canReadAdminData);
                }
                if (isQuota || isConn) {
                  const reason: 'quota' | 'connection' = isQuota ? 'quota' : 'connection';
                  const detail =
                    reconcileErr instanceof Error
                      ? reconcileErr.message
                      : isQuota
                        ? 'Firestore daily quota exceeded.'
                        : 'Unable to reach Cloud Firestore.';
                  setQuotaBanner((prev) => ({
                    active: true,
                    dismissed: prev.active && prev.reason === reason ? prev.dismissed : false,
                    reason,
                    detail,
                  }));
                }
                // Keep cached workspace active
                return;
              }
              throw reconcileErr;
            } finally {
              setReconcilingCloud(false);
            }
          }
        }

        let indexRecords: FittingRecord[];
        let stockRecords: HazmatStockRecord[];
        let gatesRecords: GatesReferenceRecord[];
        let loadedStockItems: StockItemRecord[];
        let loadedEquipmentParts: EquipmentPartRecord[];
        let loadedFmSettings: FastMoverSettings;
        let loadedHazmatPrices: HazmatPriceRecord[];
        let loadedImportHistory: StockImportHistoryEntry[];
        let loadedDefaultPageSize: number | undefined;
        let loadedAppSettingsUpdatedAt: unknown;
        let loadedCatalogueSeedVersion: number | undefined;
        let stockItemsFetchSucceeded = Boolean(preloadedFromReconcile);
        let equipmentPartsFetchSucceeded = Boolean(preloadedFromReconcile);

        if (preloadedFromReconcile) {
          indexRecords = preloadedFromReconcile.snapshot.catalogue;
          stockRecords = preloadedFromReconcile.snapshot.hazmatStock;
          gatesRecords = preloadedFromReconcile.snapshot.gatesReferences;
          loadedStockItems = preloadedFromReconcile.snapshot.stockItems;
          loadedEquipmentParts = preloadedFromReconcile.snapshot.equipmentParts || [];
          loadedFmSettings = preloadedFromReconcile.snapshot.fastMoverSettings;
          loadedHazmatPrices = preloadedFromReconcile.snapshot.hazmatPrices || [];
          loadedDefaultPageSize = preloadedFromReconcile.snapshot.defaultPageSize;
          loadedCatalogueSeedVersion = preloadedFromReconcile.snapshot.catalogueSeedVersion;
          loadedAppSettingsUpdatedAt = preloadedFromReconcile.watermarks.appSettingsUpdatedAtMs;
          loadedImportHistory =
            preloadedFromReconcile.importHistory ??
            (canReadAdminData
              ? await fetchStockImportHistory().catch(() => [] as StockImportHistoryEntry[])
              : []);
        } else {
          const [
            fetchedCatalogue,
            fetchedHazmatStock,
            fetchedGates,
            settings,
            fetchedStockItems,
            fetchedEquipmentParts,
            fetchedFmSettings,
            fetchedImportHistory,
            fetchedHazmatPrices,
          ] = await Promise.all([
            fetchCatalogueSearchIndex(),
            fetchHazmatStockIndex().catch(() => [] as HazmatStockRecord[]),
            fetchGatesReferencesIndex().catch(() => [] as GatesReferenceRecord[]),
            fetchAppSettings().catch(() => null),
            fetchStockItemsIndex()
              .then((items) => {
                stockItemsFetchSucceeded = true;
                return items;
              })
              .catch(() => [] as StockItemRecord[]),
            fetchEquipmentPartsIndex()
              .then((items) => {
                equipmentPartsFetchSucceeded = true;
                return items;
              })
              .catch(() => [] as EquipmentPartRecord[]),
            fetchFastMoverSettings().catch(() => ({
              ...DEFAULT_FAST_MOVER_SETTINGS,
              updatedBy: '',
            })),
            canReadAdminData
              ? fetchStockImportHistory().catch(() => [] as StockImportHistoryEntry[])
              : Promise.resolve([] as StockImportHistoryEntry[]),
            canReadAdminData
              ? fetchHazmatPrices().catch(() => [] as HazmatPriceRecord[])
              : Promise.resolve([] as HazmatPriceRecord[]),
          ]);
          indexRecords = fetchedCatalogue;
          stockRecords = fetchedHazmatStock;
          gatesRecords = fetchedGates;
          loadedDefaultPageSize = settings?.defaultPageSize;
          loadedCatalogueSeedVersion = settings?.catalogueSeedVersion;
          loadedAppSettingsUpdatedAt = settings?.updatedAt;
          loadedStockItems = fetchedStockItems;
          loadedEquipmentParts = fetchedEquipmentParts;
          loadedFmSettings = fetchedFmSettings;
          loadedImportHistory = fetchedImportHistory;
          loadedHazmatPrices = fetchedHazmatPrices;
        }

        if (workspaceSyncGenRef.current !== syncGen) return;

        const currentStats = computeStatsFromCatalogue(indexRecords);
        setFastMoverSettings(loadedFmSettings);
        setImportHistory(loadedImportHistory);
        setHazmatPrices(loadedHazmatPrices);

        let finalCatalogue = indexRecords;
        let finalStats = currentStats;
        let finalHazmatStock = stockRecords;
        let finalGatesRefs = gatesRecords;
        let activeStockItems = loadedStockItems;
        let activeEquipmentParts = loadedEquipmentParts;

        const {
          needsInitialDatabaseImport,
          needsHazmatPdfSync,
          needsGatesAdaptersSync,
          needsJicCategorySync,
          needsHazmatAiAudit,
          needsAeroquipSync,
          needsManuliSync,
          needsHawIntertracoWeatherheadSync,
          needsOemAndPeerBrandsSync,
          needsGatesJachrisExpandedSync,
          needsGates24G1Sync,
          needsGreaseNipplesSync,
        } = computeStartupSyncNeeds(
          indexRecords,
          loadedStockItems,
          isMainAdminUser,
          autoImportedRef.current,
          loadedCatalogueSeedVersion
        );

        if (needsInitialDatabaseImport) {
          autoImportedRef.current = true;
          try {
            setSyncStatus({
              active: true,
              stage: 'Importing attached Fittings, Stock Cross-Ref & Gates CSVs to Firestore...',
              processed: 0,
              total: 1,
            });
            await importAttachedSoftrDatabase(
              indexRecords,
              stockRecords,
              (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              }
            );
            let workingIndex = await fetchCatalogueSearchIndex();
            const aeroRes = await syncAeroquipCatalog(workingIndex, (stage, processed, total) => {
              setSyncStatus({ active: true, stage, processed, total });
            });
            if (aeroRes.inserted > 0 || aeroRes.updatedExisting > 0) {
              workingIndex = await fetchCatalogueSearchIndex();
            }
            const manuliRes = await syncManuliCatalog(workingIndex, (stage, processed, total) => {
              setSyncStatus({ active: true, stage, processed, total });
            });
            if (manuliRes.inserted > 0 || manuliRes.updatedExisting > 0) {
              workingIndex = await fetchCatalogueSearchIndex();
            }
            const hawRes = await syncHawIntertracoWeatherheadCatalog(
              workingIndex,
              stockRecords,
              (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              }
            );
            if (hawRes.inserted > 0 || hawRes.updatedExisting > 0) {
              workingIndex = await fetchCatalogueSearchIndex();
            }
            const peerRes = await syncOemAndPeerBrandsCatalog(
              workingIndex,
              stockRecords,
              (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              },
              loadedStockItems
            );
            if (peerRes.inserted > 0 || peerRes.updatedExisting > 0) {
              workingIndex = await fetchCatalogueSearchIndex();
            }
            await syncGatesAndJachrisExpandedCatalog(
              workingIndex,
              stockRecords,
              (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              }
            );
            try {
              localStorage.setItem('hazmat_pdf_synced_v1', '1');
              localStorage.setItem('hazmat_pdf_synced_v4', '1');
              localStorage.setItem('gates_adapters_synced_v1', '1');
              localStorage.setItem('jic_category_synced_v1', '1');
              localStorage.setItem('hazmat_ai_audit_v2', '1');
              localStorage.setItem('aeroquip_catalogue_synced_v1', '1');
              localStorage.setItem('manuli_catalogue_synced_v1', '1');
              localStorage.setItem('haw_intertraco_weatherhead_synced_v1', '1');
              localStorage.setItem('haw_intertraco_weatherhead_synced_v2', '1');
              localStorage.setItem('oem_peer_brands_synced_v1', '1');
              localStorage.setItem('oem_peer_brands_synced_v2', '1');
              localStorage.setItem('oem_peer_brands_synced_v3', '1');
              localStorage.setItem('gates_jachris_expanded_v1', '1');
            } catch {
              // Ignore storage errors
            }
            const [freshIndex, freshStock, freshGates] = await Promise.all([
              fetchCatalogueSearchIndex(),
              fetchHazmatStockIndex().catch(() => [] as HazmatStockRecord[]),
              fetchGatesReferencesIndex().catch(() => [] as GatesReferenceRecord[]),
            ]);
            finalCatalogue = freshIndex;
            finalStats = computeStatsFromCatalogue(freshIndex);
            finalHazmatStock = freshStock;
            finalGatesRefs = freshGates;
          } catch (syncErr) {
            if (isFirestoreQuotaError(syncErr) || isFirestoreConnectionError(syncErr)) throw syncErr;
            setSyncError(
              syncErr instanceof Error
                ? `Initial catalogue sync could not complete: ${syncErr.message}`
                : 'Initial catalogue sync could not complete.'
            );
          } finally {
            setSyncStatus(null);
          }
        } else if (
          needsHazmatPdfSync ||
          needsGatesAdaptersSync ||
          needsJicCategorySync ||
          needsHazmatAiAudit ||
          needsAeroquipSync ||
          needsManuliSync ||
          needsHawIntertracoWeatherheadSync ||
          needsOemAndPeerBrandsSync ||
          needsGatesJachrisExpandedSync ||
          needsGates24G1Sync ||
          needsGreaseNipplesSync
        ) {
          autoImportedRef.current = true;
          try {
            let changedCatalogue = false;
            let workingIndex = indexRecords;
            if (needsHazmatPdfSync) {
              setSyncStatus({
                active: true,
                stage: 'Matching & syncing fitting cross-reference codes from STOCK file...',
                processed: 0,
                total: 1,
              });
              const r = await syncHazmatPdfCatalog(workingIndex, stockRecords, (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              });
              if (r.insertedFromPdf > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('hazmat_pdf_synced_v1', '1');
                localStorage.setItem('hazmat_pdf_synced_v4', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsGatesAdaptersSync) {
              setSyncStatus({
                active: true,
                stage: 'Syncing Gates Adapter codes & categories to Firestore...',
                processed: 0,
                total: 1,
              });
              const r = await syncGatesAdaptersCatalog(workingIndex, (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              });
              if (r.insertedMissing > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('gates_adapters_synced_v1', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsJicCategorySync) {
              setSyncStatus({
                active: true,
                stage: 'Checking catalogue for JIC fittings & updating JIC category...',
                processed: 0,
                total: 1,
              });
              const r = await syncJicCategoryCatalogue(
                workingIndex,
                stockRecords,
                (stage, processed, total) => {
                  setSyncStatus({ active: true, stage, processed, total });
                }
              );
              if (r.updatedToJic > 0 || r.updatedOtherCategories > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('jic_category_synced_v1', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsHazmatAiAudit) {
              setSyncStatus({
                active: true,
                stage: 'Using AI to audit stock descriptions & categories...',
                processed: 0,
                total: 1,
              });
              const r = await auditAndSyncHazmatWithAi(
                workingIndex,
                stockRecords,
                (stage, processed, total) => {
                  setSyncStatus({ active: true, stage, processed, total });
                }
              );
              if (r.missingAddedCount > 0 || r.recategorizedCount > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('hazmat_ai_audit_v2', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsAeroquipSync) {
              setSyncStatus({
                active: true,
                stage: 'Adding Aeroquip fittings & hoses to catalogue (deduplicated)...',
                processed: 0,
                total: 1,
              });
              const r = await syncAeroquipCatalog(workingIndex, (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              });
              if (r.inserted > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('aeroquip_catalogue_synced_v1', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsManuliSync) {
              setSyncStatus({
                active: true,
                stage: 'Adding Manuli hoses & fittings to catalogue (deduplicated)...',
                processed: 0,
                total: 1,
              });
              const r = await syncManuliCatalog(workingIndex, (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              });
              if (r.inserted > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('manuli_catalogue_synced_v1', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsHawIntertracoWeatherheadSync) {
              setSyncStatus({
                active: true,
                stage: 'Merging HAW, Intertraco & Eaton/Weatherhead codes...',
                processed: 0,
                total: 1,
              });
              const r = await syncHawIntertracoWeatherheadCatalog(
                workingIndex,
                stockRecords,
                (stage, processed, total) => {
                  setSyncStatus({ active: true, stage, processed, total });
                }
              );
              if (r.inserted > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('haw_intertraco_weatherhead_synced_v1', '1');
                localStorage.setItem('haw_intertraco_weatherhead_synced_v2', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsOemAndPeerBrandsSync) {
              setSyncStatus({
                active: true,
                stage: 'Merging Fluiconnecto, Parker, Alfagomma & CAT/Komatsu OEM catalogues...',
                processed: 0,
                total: 1,
              });
              const r = await syncOemAndPeerBrandsCatalog(
                workingIndex,
                stockRecords,
                (stage, processed, total) => {
                  setSyncStatus({ active: true, stage, processed, total });
                },
                loadedStockItems
              );
              if (r.inserted > 0 || r.updatedExisting > 0 || r.deletedDuplicatesCount > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('oem_peer_brands_synced_v1', '1');
                localStorage.setItem('oem_peer_brands_synced_v2', '1');
                localStorage.setItem('oem_peer_brands_synced_v3', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsGatesJachrisExpandedSync) {
              setSyncStatus({
                active: true,
                stage: 'Syncing expanded Gates & Jachris manufacturer dash catalogues...',
                processed: 0,
                total: 1,
              });
              const r = await syncGatesAndJachrisExpandedCatalog(
                workingIndex,
                stockRecords,
                (stage, processed, total) => {
                  setSyncStatus({ active: true, stage, processed, total });
                }
              );
              if (r.inserted > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('gates_jachris_expanded_v1', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (needsGates24G1Sync) {
              setSyncStatus({
                active: true,
                stage: 'Adding Gates 24G1 (HHWC0038 / F68694) hose record to catalogue...',
                processed: 0,
                total: 1,
              });
              const r = await syncGates24G1CatalogEntry(workingIndex, (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              });
              if (r.inserted || r.updated) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
            }

            if (needsGreaseNipplesSync) {
              setSyncStatus({
                active: true,
                stage: 'Syncing UMETA & The Nipple Shop grease nipples catalogue...',
                processed: 0,
                total: 1,
              });
              const r = await syncGreaseNipplesCatalog(workingIndex, (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              });
              if (r.inserted > 0 || r.updatedExisting > 0) {
                changedCatalogue = true;
                workingIndex = await fetchCatalogueSearchIndex();
              }
              try {
                localStorage.setItem('grease_nipples_synced_v2', '1');
              } catch {
                // Ignore storage errors
              }
            }

            if (changedCatalogue || needsHazmatPdfSync) {
              const [freshIndex, freshStock] = await Promise.all([
                Promise.resolve(workingIndex),
                needsHazmatPdfSync
                  ? fetchHazmatStockIndex().catch(() => stockRecords)
                  : Promise.resolve(stockRecords),
              ]);
              finalCatalogue = freshIndex;
              finalStats = computeStatsFromCatalogue(freshIndex);
              finalHazmatStock = freshStock;
            }
          } catch (syncErr) {
            if (isFirestoreQuotaError(syncErr) || isFirestoreConnectionError(syncErr)) throw syncErr;
            setSyncError(
              syncErr instanceof Error
                ? `Background catalogue sync could not complete: ${syncErr.message}`
                : 'Background catalogue sync could not complete.'
            );
          } finally {
            setSyncStatus(null);
          }
        }

        // Automatically seed Mining stock list Copy.xlsx (1,259 rows) when Main Admin logs in and stockItems is genuinely empty
        if (
          workspaceSyncGenRef.current === syncGen &&
          isMainAdminUser &&
          loadedStockItems.length === 0 &&
          !autoStockSeededRef.current
        ) {
          autoStockSeededRef.current = true;
          let confirmedCloudEmpty = stockItemsFetchSucceeded;
          try {
            const countSnap = await getCountFromServer(collection(db, 'stockItems'));
            confirmedCloudEmpty = countSnap.data().count === 0;
          } catch {
            confirmedCloudEmpty = false;
          }

          if (confirmedCloudEmpty && workspaceSyncGenRef.current === syncGen) {
            try {
              setSyncStatus({
                active: true,
                stage: 'Importing Mining stock list Copy.xlsx into Firestore stock catalogue...',
                processed: 0,
                total: 1,
              });
              await importDefaultMiningStockCsv(
                loadedStockItems,
                finalCatalogue,
                loadedFmSettings,
                profile.email,
                (stage, processed, total) => setSyncStatus({ active: true, stage, processed, total })
              );
              const [freshStockItems, freshHistory] = await Promise.all([
                fetchStockItemsIndex().catch(() => [] as StockItemRecord[]),
                fetchStockImportHistory().catch(() => [] as StockImportHistoryEntry[]),
              ]);
              activeStockItems = freshStockItems;
              setImportHistory(freshHistory);
            } catch {
              // Non-fatal; admin can trigger manually in Import/Export
            } finally {
              setSyncStatus(null);
            }
          }
        }

        const hasUnlinkedEligibleStock = activeStockItems.some(
          (s) => isStockEligibleForFittingsCatalogue(s) && !s.fittingId
        );
        const needsStockHazmatCodeSync =
          activeStockItems.length > 0 &&
          ((loadedCatalogueSeedVersion ?? 0) < CURRENT_CATALOGUE_SEED_VERSION ||
            localStorage.getItem('hazmat_stock_file_v6') !== '1');
        let stockSyncFailed = false;
        if (
          workspaceSyncGenRef.current === syncGen &&
          isMainAdminUser &&
          (hasUnlinkedEligibleStock || needsStockHazmatCodeSync) &&
          !autoStockToCatalogueSyncedRef.current
        ) {
          autoStockToCatalogueSyncedRef.current = true;
          try {
            setSyncStatus({
              active: true,
              stage: 'Reclassifying ERP stock & syncing Fittings Catalogue...',
              processed: 0,
              total: activeStockItems.length,
            });
            const res = await syncStockItemsToFittingsCatalogue(
              activeStockItems,
              finalCatalogue,
              (stage, processed, total) => setSyncStatus({ active: true, stage, processed, total }),
              loadedFmSettings
            );
            try {
              localStorage.setItem('hazmat_stock_file_v6', '1');
            } catch {
              // Ignore storage errors
            }
            if (res.insertedToCatalogue > 0 || res.linkedExisting > 0 || res.stockUpdated > 0) {
              const [freshIndex, freshStockItems] = await Promise.all([
                fetchCatalogueSearchIndex(),
                fetchStockItemsIndex().catch(() => activeStockItems),
              ]);
              finalCatalogue = freshIndex;
              finalStats = computeStatsFromCatalogue(freshIndex);
              activeStockItems = freshStockItems;
            }
          } catch (syncErr) {
            stockSyncFailed = true;
            setSyncError(
              syncErr instanceof Error
                ? `Stock catalogue sync could not complete: ${syncErr.message}`
                : 'Stock catalogue sync could not complete.'
            );
          } finally {
            setSyncStatus(null);
          }
        }

        // Automatically seed KOMATSU WA500 parts catalogue (500 rows) when Main Admin signs in and equipmentParts is genuinely empty
        if (
          workspaceSyncGenRef.current === syncGen &&
          isMainAdminUser &&
          activeEquipmentParts.length === 0 &&
          !autoEquipmentSeededRef.current
        ) {
          autoEquipmentSeededRef.current = true;
          let confirmedEqpEmpty = equipmentPartsFetchSucceeded;
          try {
            const countSnap = await getCountFromServer(collection(db, 'equipmentParts'));
            confirmedEqpEmpty = countSnap.data().count === 0;
          } catch {
            confirmedEqpEmpty = false;
          }

          if (confirmedEqpEmpty && workspaceSyncGenRef.current === syncGen) {
            try {
              setSyncStatus({
                active: true,
                stage: 'Seeding KOMATSU WA500 Equipment Parts Catalogue...',
                processed: 0,
                total: 500,
              });
              await syncDefaultKomatsuWa500Catalogue([], (stage, processed, total) =>
                setSyncStatus({ active: true, stage, processed, total })
              );
              const freshEqp = await fetchEquipmentPartsIndex().catch(
                () => [] as EquipmentPartRecord[]
              );
              if (freshEqp.length > 0) {
                activeEquipmentParts = freshEqp;
              }
            } catch {
              // Non-fatal; local WA500 dataset remains active and Admin can trigger manual sync
            } finally {
              setSyncStatus(null);
            }
          }
        }

        if (workspaceSyncGenRef.current !== syncGen) return;

        let effectiveSeedVersion = loadedCatalogueSeedVersion;
        if (
          isMainAdminUser &&
          !stockSyncFailed &&
          finalCatalogue.length > 20 &&
          (effectiveSeedVersion ?? 0) < CURRENT_CATALOGUE_SEED_VERSION
        ) {
          effectiveSeedVersion = CURRENT_CATALOGUE_SEED_VERSION;
          void markCatalogueSeedVersion(CURRENT_CATALOGUE_SEED_VERSION).catch(() => {});
        }

        const syncedAt = Date.now();
        applyWorkspaceSnapshot(
          {
            catalogue: finalCatalogue,
            hazmatStock: finalHazmatStock,
            gatesReferences: finalGatesRefs,
            stockItems: activeStockItems,
            equipmentParts: activeEquipmentParts,
            hazmatPrices: loadedHazmatPrices,
            fastMoverSettings: loadedFmSettings,
            defaultPageSize: loadedDefaultPageSize,
            stats: finalStats,
            syncedAt,
            source: 'firestore',
          },
          'firestore',
          canReadAdminData
        );
        setQuotaBanner({ active: false, dismissed: false, reason: 'quota', detail: '' });

        // Persist full snapshot + watermarks to IndexedDB for fast startup & delta checks
        const watermarks = computeWorkspaceWatermarks({
          catalogue: finalCatalogue,
          stockItems: activeStockItems,
          hazmatStock: finalHazmatStock,
          equipmentParts: activeEquipmentParts,
          gatesReferences: finalGatesRefs,
          hazmatPrices: canReadAdminData ? loadedHazmatPrices : undefined,
          appSettingsUpdatedAt: loadedAppSettingsUpdatedAt,
          catalogueSeedVersion: effectiveSeedVersion,
          fastMoverSettingsUpdatedAt: loadedFmSettings.updatedAt,
          importHistoryCount: canReadAdminData ? loadedImportHistory.length : undefined,
        });
        void saveCachedWorkspaceSnapshot({
          syncedAt,
          source: 'firestore',
          catalogue: finalCatalogue,
          hazmatStock: finalHazmatStock,
          gatesReferences: finalGatesRefs,
          stockItems: activeStockItems,
          equipmentParts: activeEquipmentParts,
          hazmatPrices: canReadAdminData ? loadedHazmatPrices : undefined,
          fastMoverSettings: loadedFmSettings,
          defaultPageSize: loadedDefaultPageSize,
          catalogueSeedVersion: effectiveSeedVersion,
          stats: finalStats,
          watermarks,
        });

        try {
          threadGuidesSyncedRef.current = true;
          const guidesSnap = await getDocs(collection(db, 'threadGuides'));
          if (workspaceSyncGenRef.current === syncGen && !guidesSnap.empty) {
            setThreadGuides(
              mergeThreadGuidesWithFirestore(guidesSnap.docs.map((d) => d.data() as Partial<ThreadStandard>))
            );
          }
        } catch {
          // Verified static THREAD_GUIDES remains active
        }
      } catch (err) {
        if (isFirestoreQuotaError(err) || isFirestoreConnectionError(err)) {
          await activateQuotaFallback(err, isFirestoreQuotaError(err) ? 'quota' : 'connection');
          return;
        }
        throw err;
      } finally {
        setStatsLoading(false);
        setReconcilingCloud(false);
      }
    },
    [activateQuotaFallback, applyWorkspaceSnapshot]
  );

  const initializeSignedInUser = useCallback(
    async (user: User, gen: number) => {
      setAuthError(null);
      setSyncError(null);

      let profile: UserProfile;
      try {
        profile = await ensureUserProfile({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
        });
      } catch (profileErr) {
        if (authStateGenRef.current !== gen) return;
        const isQuota = isFirestoreQuotaError(profileErr);
        const isConn = isFirestoreConnectionError(profileErr);
        if (isQuota || isConn) {
          const reason: 'quota' | 'connection' = isQuota ? 'quota' : 'connection';
          const isBootstrapAdmin =
            (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
          profile = {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email || 'Workspace User',
            photoURL: user.photoURL || undefined,
            role: isBootstrapAdmin ? 'main_admin' : 'user',
            status: 'active',
          };
          setQuotaBanner((prev) => ({
            active: true,
            dismissed: prev.active && prev.reason === reason ? prev.dismissed : false,
            reason,
            detail:
              profileErr instanceof Error
                ? formatReadableAppError(profileErr)
                : isQuota
                  ? 'Firestore daily quota exceeded.'
                  : 'Unable to reach Cloud Firestore.',
          }));
        } else {
          setUserProfile(null);
          setAuthError(
            formatReadableAppError(profileErr, 'Unable to initialize your workspace user profile.')
          );
          setAuthReady(true);
          return;
        }
      }

      if (authStateGenRef.current !== gen) return;
      setUserProfile(profile);
      setAuthReady(true);

      if (profile.status === 'active') {
        try {
          await loadWorkspaceData(profile);
        } catch (loadErr) {
          if (authStateGenRef.current !== gen) return;
          if (isFirestoreQuotaError(loadErr) || isFirestoreConnectionError(loadErr)) {
            await activateQuotaFallback(
              loadErr,
              isFirestoreQuotaError(loadErr) ? 'quota' : 'connection'
            );
            return;
          }
          setSyncError(
            formatReadableAppError(loadErr, 'Unable to load workspace data from cloud.')
          );
        }
      }
    },
    [activateQuotaFallback, loadWorkspaceData]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      const gen = ++authStateGenRef.current;
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        workspaceSyncGenRef.current += 1;
        threadGuidesSyncedRef.current = false;
        setReconcilingCloud(false);
        setUserProfile(null);
        setCatalogue([]);
        setHazmatStock([]);
        setGatesReferences([]);
        setStockItems([]);
        setEquipmentParts([]);
        setIsEquipmentLocalMode(false);
        setHazmatPrices([]);
        setImportHistory([]);
        setSearchHistory([]);
        setClientStockAnalysis(null);
        setQuotaBanner({ active: false, dismissed: false, reason: 'quota', detail: '' });
        setAuthReady(true);
        return;
      }

      void initializeSignedInUser(user, gen);
    });

    return () => unsub();
  }, [initializeSignedInUser]);

  const handleRetryProfileSetup = useCallback(async () => {
    const currentUser = auth.currentUser || firebaseUser;
    if (!currentUser) return;
    const gen = ++authStateGenRef.current;
    setSigningIn(true);
    try {
      await initializeSignedInUser(currentUser, gen);
    } finally {
      setSigningIn(false);
    }
  }, [firebaseUser, initializeSignedInUser]);

  useEffect(() => {
    if (!firebaseUser || userProfile?.status !== 'active') return;
    const unsub = subscribeUserSearchHistory(firebaseUser.uid, setSearchHistory, (err) => {
      if (isFirestoreQuotaError(err)) {
        setQuotaBanner((prev) => ({
          active: true,
          dismissed: prev.active && prev.reason === 'quota' ? prev.dismissed : false,
          reason: 'quota',
          detail: prev.detail || 'Firestore daily quota exceeded during history sync.',
        }));
      } else if (isFirestoreConnectionError(err)) {
        setQuotaBanner((prev) => ({
          active: true,
          dismissed: prev.active && prev.reason === 'connection' ? prev.dismissed : false,
          reason: 'connection',
          detail: prev.detail || 'Cloud Firestore connection interrupted during history sync.',
        }));
      }
    });
    return () => unsub();
  }, [firebaseUser, userProfile?.status]);

  const refreshCatalogue = async (forceCloud = true) => {
    if (!userProfile) return;
    setSyncError(null);
    try {
      await loadWorkspaceData(userProfile, forceCloud);
    } catch (err) {
      if (!isFirestoreQuotaError(err) && !isFirestoreConnectionError(err)) {
        setSyncError(formatReadableAppError(err, 'Unable to refresh workspace from cloud.'));
      }
    }
  };

  const handleSignIn = () => {
    if (signInInFlightRef.current || signOutInFlightRef.current) return;
    signInInFlightRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    // Call signInWithPopup synchronously inside click handler to preserve browser popup activation
    signInWithPopup(auth, googleProvider)
      .catch((err: unknown) => {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        console.error('Google sign-in error:', code || 'unknown', err);
        const formatted = formatAuthError(err);
        if (formatted) {
          setAuthError(formatted);
        }
      })
      .finally(() => {
        signInInFlightRef.current = false;
        setSigningIn(false);
      });
  };

  const handleSignOut = async () => {
    if (signOutInFlightRef.current || signInInFlightRef.current) return;
    signOutInFlightRef.current = true;
    setSigningOut(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(formatReadableAppError(err, 'Sign out failed.'));
    } finally {
      signOutInFlightRef.current = false;
      setSigningOut(false);
    }
  };

  const handleFormSubmit = async (input: FittingInput, editId?: string) => {
    let enrichedInput: FittingInput = { ...input };
    if (hazmatStock.length > 0) {
      const hazmatIndex = createHazmatIndex(hazmatStock);
      const match = matchFittingToHazmatEntry(enrichedInput, hazmatIndex);
      if (match) {
        enrichedInput = applyHazmatMatchToFitting(enrichedInput, match).updated;
      }
    }
    const hazCode = (
      enrichedInput.supplierItemCode ||
      enrichedInput.regularCode ||
      enrichedInput.jachrisCode ||
      ''
    ).trim();
    if (hazCode || enrichedInput.stockItemCode) {
      const [{ buildHazmatCrossRefEnrichment, isGenericHazmatStubDescription }, { buildPeerOemHazmatCrossRefEnrichment }] =
        await Promise.all([
          import('./data/hawIntertracoWeatherheadCatalogue'),
          import('./data/oemAndPeerBrandsCatalogue'),
        ]);
      if (hazCode) {
        const crossRef = buildHazmatCrossRefEnrichment(hazCode);
        if (crossRef) {
          if (isGenericHazmatStubDescription(enrichedInput.description)) {
            enrichedInput.description = crossRef.description;
          }
          const notes = (enrichedInput.technicalNotes || '').trim();
          if (!notes.toUpperCase().includes(crossRef.crossRefNote.toUpperCase())) {
            enrichedInput.technicalNotes = notes
              ? `${notes} · Cross-Ref: ${crossRef.crossRefNote}`.slice(0, 1500)
              : `Cross-Ref: ${crossRef.crossRefNote}`.slice(0, 1500);
          }
        }
      }
      const peerCrossRef = buildPeerOemHazmatCrossRefEnrichment(
        hazCode,
        enrichedInput.stockItemCode || ''
      );
      if (peerCrossRef) {
        const notes = (enrichedInput.technicalNotes || '').trim();
        if (!notes.toUpperCase().includes(peerCrossRef.crossRefNote.toUpperCase())) {
          enrichedInput.technicalNotes = notes
            ? `${notes} · Cross-Ref: ${peerCrossRef.crossRefNote}`.slice(0, 1500)
            : `Cross-Ref: ${peerCrossRef.crossRefNote}`.slice(0, 1500);
        }
        if (
          peerCrossRef.preferredBrand &&
          isGenericBrandLabel(enrichedInput.brand)
        ) {
          enrichedInput.brand = peerCrossRef.preferredBrand;
        }
      }
    }
    if (enrichedInput.brand !== undefined) {
      enrichedInput.brand = normalizeBrandName(enrichedInput.brand);
    }
    if (editId) {
      await updateFitting(editId, enrichedInput);
    } else {
      await createFitting(enrichedInput);
    }
    await refreshCatalogue();
  };

  const handleDeleteRecord = async (record: FittingRecord) => {
    await deleteFitting(record.id);
    await refreshCatalogue();
  };

  const handleSaveSingleHazmatPrice = async (input: HazmatPriceInput) => {
    await upsertHazmatPrice(input);
    await refreshCatalogue();
  };

  const handleSaveEquipmentPart = async (input: EquipmentPartInput, editId?: string) => {
    if (editId) {
      await updateEquipmentPart(editId, input);
    } else {
      await createEquipmentPart(input);
    }
    const fresh = await fetchEquipmentPartsIndex().catch(() => null);
    if (fresh && fresh.length > 0) {
      setEquipmentParts(fresh);
      setIsEquipmentLocalMode(false);
    } else {
      await refreshCatalogue(true);
    }
  };

  const handleDeleteEquipmentPart = async (record: EquipmentPartRecord) => {
    await deleteEquipmentPart(record.id);
    setEquipmentParts((prev) => prev.filter((p) => p.id !== record.id));
    setDetailEqpPart((prev) => (prev?.id === record.id ? null : prev));
  };

  const handleBulkImportEquipmentParts = async (inputs: EquipmentPartInput[]) => {
    const cloudExisting = isEquipmentLocalMode ? [] : equipmentParts;
    setSyncStatus({
      active: true,
      stage: 'Importing Equipment Parts CSV to Firestore...',
      processed: 0,
      total: inputs.length,
    });
    try {
      const res = await bulkImportEquipmentParts(inputs, cloudExisting, (stage, processed, total) =>
        setSyncStatus({ active: true, stage, processed, total })
      );
      await refreshCatalogue(true);
      return res;
    } finally {
      setSyncStatus(null);
    }
  };

  const handleSyncDefaultKomatsuParts = async () => {
    setSyncStatus({
      active: true,
      stage: 'Syncing verified KOMATSU WA500 parts catalogue to Cloud Firestore...',
      processed: 0,
      total: 500,
    });
    try {
      const cloudExisting = isEquipmentLocalMode ? [] : equipmentParts;
      await syncDefaultKomatsuWa500Catalogue(cloudExisting, (stage, processed, total) =>
        setSyncStatus({ active: true, stage, processed, total })
      );
      await refreshCatalogue(true);
    } finally {
      setSyncStatus(null);
    }
  };

  const findHazmatPriceForFitting = useCallback(
    (rec: FittingRecord | null | undefined): HazmatPriceRecord | null => {
      if (!rec || !capabilities.canViewPrices || hazmatPrices.length === 0) return null;
      const byAlias = new Map<string, HazmatPriceRecord>();
      for (const p of hazmatPrices) {
        for (const a of expandCodeAliases(p.compactCode || p.hazmatCode)) {
          if (!byAlias.has(a)) byAlias.set(a, p);
        }
      }
      const codes = [rec.supplierItemCode, rec.regularCode, rec.jachrisCode, rec.stockItemCode].filter(
        Boolean
      ) as string[];
      for (const c of codes) {
        for (const a of expandCodeAliases(c)) {
          const hit = byAlias.get(a);
          if (hit) return hit;
        }
      }
      return null;
    },
    [capabilities.canViewPrices, hazmatPrices]
  );

  useEffect(() => {
    if (!capabilities.canAccessWorkbench && activeTab === 'designer') {
      setActiveTab('home');
    }
    if (
      !capabilities.canViewFastMovers &&
      !capabilities.canViewInventoryAnalytics &&
      activeTab === 'stock-reorder'
    ) {
      setActiveTab('home');
    }
  }, [
    capabilities.canAccessWorkbench,
    capabilities.canViewFastMovers,
    capabilities.canViewInventoryAnalytics,
    activeTab,
  ]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', shortLabel: 'Home', icon: <Home className="w-4 h-4 shrink-0" /> },
    { id: 'fittings', label: 'Hoses & Fittings', shortLabel: 'Hoses & Fittings', icon: <Layers className="w-4 h-4 shrink-0" /> },
    {
      id: 'equipment-parts',
      label: 'Equipment Parts',
      shortLabel: 'Equip. Parts',
      icon: <Wrench className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'quotes',
      label: 'Quote & RFQ',
      shortLabel: 'Quotes',
      icon: <ClipboardList className="w-4 h-4 shrink-0" />,
      badge: quoteDraft.items.length > 0 ? quoteDraft.items.length : undefined,
    },
    ...(capabilities.canAccessWorkbench
      ? [{ id: 'designer' as NavTab, label: 'Workbench', shortLabel: 'Workbench', icon: <Ruler className="w-4 h-4 shrink-0" /> }]
      : []),
    ...(capabilities.canViewFastMovers || capabilities.canViewInventoryAnalytics
      ? [{ id: 'stock-reorder' as NavTab, label: 'Stock & Reorder', shortLabel: 'Stock', icon: <BarChart3 className="w-4 h-4 shrink-0" /> }]
      : []),
    { id: 'thread-guide', label: 'Reference Guide', shortLabel: 'Guide', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
  ];

  const mobileBottomNavItems = navItems.slice(0, 4);

  const linkedDetailStock = useMemo(() => {
    if (!detailRecord) return null;
    const byId = stockItems.find((s) => s.fittingId === detailRecord.id);
    if (byId) return byId;
    const keys = [
      detailRecord.stockItemCode,
      detailRecord.jachrisCode,
      detailRecord.gatesCode,
      detailRecord.regularCode,
      detailRecord.supplierItemCode,
    ]
      .filter(Boolean)
      .map((c) => c!.trim().toUpperCase());
    return (
      stockItems.find((s) =>
        [s.itemCode, s.apn, s.jachrisCode, s.regularCode, s.gatesCode, s.supplierItemCode]
          .filter(Boolean)
          .some((c) => keys.includes(c.trim().toUpperCase()))
      ) ?? null
    );
  }, [detailRecord, stockItems]);

  const isDisabledAccount = userProfile?.status === 'disabled';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-surface-1 border-r border-line overflow-hidden">
      {/* Brand Lockup */}
      <div className="shrink-0 px-4 py-4 border-b border-line flex items-center gap-3">
        {!logoFailed ? (
          <div className="w-10 h-10 bg-surface-0 rounded-lg border border-line overflow-hidden flex items-center justify-center shrink-0">
            <img
              src={APP_ICON_PATH}
              alt="HydraForge Logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-10 h-10 rounded-md bg-brand-600/15 dark:bg-brand-600/20 border border-brand-600/35 dark:border-brand-500/40 flex items-center justify-center text-brand-700 dark:text-brand-400 font-bold text-sm shrink-0">
            HF
          </div>
        )}
        <div className="min-w-0">
          <div className="text-base font-display font-semibold text-text truncate">{APP_NAME}</div>
        </div>
      </div>

      {/* Primary Sidebar Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
            Workspace
          </div>
          <div className="space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`relative w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface-2 text-text'
                      : 'text-text-muted hover:text-text hover:bg-surface-2/60'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand-600 dark:bg-brand-400"
                    />
                  )}
                  <span className={active ? 'text-brand-700 dark:text-brand-400' : 'text-text-muted'}>
                    {item.icon}
                  </span>
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded bg-brand-600/15 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {firebaseUser && userProfile?.status === 'active' && (
          <div className="pt-4 border-t border-line">
            <div className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
              Manage
            </div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setImportModalOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-2/60 rounded-md transition-colors cursor-pointer"
              >
                <Database className="w-4 h-4 shrink-0" />
                <span>Import & Export</span>
              </button>

              {capabilities.canManageUsersAndBackend && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminModalInitialTab('users');
                      setAdminModalOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-2/60 rounded-md transition-colors cursor-pointer"
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>Admin & Users</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminModalInitialTab('flagged-logs');
                      setAdminModalOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-2/60 rounded-md transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="truncate">Flagged Log Bank</span>
                    </span>
                    {openFlaggedCount > 0 && (
                      <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                        {openFlaggedCount}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Appearance & Logged-in User Profile at Bottom */}
      <div className="shrink-0 p-4 border-t border-line space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-text-muted">
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-brand-600 border-brand-500'
                : 'bg-surface-2 border-line'
            }`}
          >
            <span
              className={`inline-flex h-4 w-4 transform items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
                theme === 'dark' ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {firebaseUser && userProfile ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              {userProfile.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-md object-cover border border-line shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-md bg-surface-2 border border-line flex items-center justify-center text-sm font-semibold text-text shrink-0">
                  {(userProfile.displayName || userProfile.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-text truncate">
                  {userProfile.displayName}
                </div>
                <div
                  className={`text-xs truncate ${
                    capabilities.isMainAdmin
                      ? 'text-amber-700 dark:text-amber-300 font-medium'
                      : capabilities.isCatalogueAdmin
                        ? 'text-brand-700 dark:text-brand-400'
                        : 'text-text-muted'
                  }`}
                >
                  {capabilities.roleLabel}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={statsLoading || reconcilingCloud}
              onClick={() => void refreshCatalogue(true)}
              className="w-full inline-flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-medium text-text-muted hover:text-text bg-surface-0 hover:bg-surface-2 border border-line rounded-md transition-colors cursor-pointer disabled:opacity-50"
              title="Check for latest updates from Cloud Firestore"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Cloud className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                <span className="truncate">
                  {reconcilingCloud
                    ? 'Checking updates...'
                    : dataSourceMode === 'local-fallback'
                      ? 'Local Fallback'
                      : dataSourceMode === 'cached' && lastSyncedAt
                        ? `Cached ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Cloud Synced'}
                </span>
              </span>
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${statsLoading || reconcilingCloud ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-text-muted hover:text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {signingOut ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing out...
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  Sign out
                </>
              )}
            </button>
          </div>
        ) : firebaseUser ? (
          <div className="space-y-2">
            <div className="text-xs text-text-muted truncate px-1">
              {firebaseUser.email || 'Signed-in account'}
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleRetryProfileSetup()}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${signingIn ? 'animate-spin' : ''}`} />
              Retry Profile Setup
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-text-muted hover:text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {authError && activeTab === 'thread-guide' && (
              <div
                role="alert"
                className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-xs text-red-800 dark:text-red-200 leading-snug"
              >
                {authError}
              </div>
            )}
            <button
              type="button"
              disabled={signingIn || !authReady}
              onClick={handleSignIn}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  Sign in with Google
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-0 text-text flex flex-col lg:flex-row overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-md focus:bg-brand-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop Fixed Vertical Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile / Tablet Compact Header */}
      <header className="lg:hidden flex items-center justify-between gap-2 px-4 py-2 bg-surface-1 border-b border-line sticky top-0 z-40">
        <div className="flex items-center gap-2.5 min-w-0">
          {!logoFailed && (
            <div className="w-8 h-8 bg-surface-0 rounded-md border border-line overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={APP_ICON_PATH}
                alt="HydraForge"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="min-w-0">
            <span className="text-base font-display font-semibold text-text truncate block leading-tight">
              {APP_NAME}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-2 rounded-md hover:bg-surface-2 transition-colors cursor-pointer"
          >
            <Sun
              className={`w-3.5 h-3.5 transition-colors ${
                theme === 'light' ? 'text-amber-600' : 'text-text-muted'
              }`}
              aria-hidden="true"
            />
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors ${
                theme === 'dark'
                  ? 'bg-brand-600 border-brand-500'
                  : 'bg-surface-2 border-line'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  theme === 'dark' ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <Moon
              className={`w-3.5 h-3.5 transition-colors ${
                theme === 'dark' ? 'text-brand-400' : 'text-text-muted'
              }`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer shrink-0 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div className="w-64 max-w-[85vw] h-full overflow-y-auto">{SidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation drawer"
            className="flex-1 bg-black/60 dark:bg-black/75 cursor-pointer"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 w-full flex flex-col justify-between p-4 pb-24 sm:p-6 sm:pb-24 md:pb-6 lg:p-8 max-w-[1640px] mx-auto focus:outline-none"
      >
        <div className="flex-1 min-w-0 w-full">
          {quotaBanner.active && !quotaBanner.dismissed && (
            <div className="mb-5 p-4 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-700/60 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 text-sm text-amber-950 dark:text-amber-100">
                <div className="font-semibold text-amber-800 dark:text-amber-300">
                  {quotaBanner.reason === 'connection'
                    ? 'Cloud Firestore Unreachable — Running in Cached / Local Mode'
                    : 'Firestore Daily Read Quota Exceeded — Running in Local / Cached Mode'}
                </div>
                <p className="text-xs sm:text-sm text-amber-900/85 dark:text-amber-200/90 leading-relaxed">
                  {quotaBanner.reason === 'connection'
                    ? 'Unable to reach Cloud Firestore due to a network or connection interruption. Multi-brand decoding, lookup, and catalogue browsing remain fully active from local data.'
                    : 'Your free-tier Firestore daily read limit (50,000 read units/day) was reached and resets tomorrow. Multi-brand decoding, lookup, and catalogue browsing remain fully active from local data.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {quotaBanner.reason === 'quota' && (
                  <>
                    <a
                      href={FIRESTORE_UPGRADE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white rounded-md transition-colors"
                    >
                      Upgrade Plan
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={FIRESTORE_PRICING_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md transition-colors"
                    >
                      Quota Info
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                )}
                <button
                  type="button"
                  disabled={statsLoading || reconcilingCloud}
                  onClick={() => void refreshCatalogue(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-surface-1 dark:bg-surface-2 hover:bg-surface-2 dark:hover:bg-line text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700/50 rounded-md cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${statsLoading || reconcilingCloud ? 'animate-spin' : ''}`} />
                  {quotaBanner.reason === 'connection' ? 'Retry Cloud Sync' : 'Retry Sync'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuotaBanner((prev) => ({ ...prev, dismissed: true }))}
                  aria-label="Dismiss sync notice"
                  className="p-1 text-amber-700 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {syncError && (
            <div className="mb-5 p-3.5 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 rounded-lg flex items-center justify-between gap-3 text-sm text-red-800 dark:text-red-200">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                aria-label="Dismiss sync error"
                className="p-1 text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {syncStatus?.active && (
            <div className="mb-5 p-4 bg-brand-50 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-800/50 rounded-lg space-y-2">
              <div className="flex items-center justify-between text-sm text-brand-800 dark:text-brand-200">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-600 dark:text-brand-400" />
                  {syncStatus.stage}
                </span>
                <span className="font-mono tabular-nums">
                  {syncStatus.processed} / {syncStatus.total}
                </span>
              </div>
              <div className="h-1.5 w-full bg-surface-2 rounded overflow-hidden">
                <div
                  className="h-full bg-brand-600 dark:bg-brand-500 transition-all"
                  style={{
                    width: `${Math.round((syncStatus.processed / Math.max(1, syncStatus.total)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {!authReady ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
              {!logoFailed ? (
                <div className="bg-surface-0 rounded-lg border border-line mb-4 overflow-hidden inline-flex items-center justify-center">
                  <img
                    src={APP_LOGO_PATH}
                    alt="HydraForge Logo"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="h-28 w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-lg bg-brand-600/15 dark:bg-brand-600/20 border border-brand-600/35 dark:border-brand-500/40 flex items-center justify-center text-brand-700 dark:text-brand-400 font-bold text-xl mb-4">
                  HF
                </div>
              )}
              <h1 className="text-xl font-display font-semibold text-text tracking-tight">
                {APP_NAME}
              </h1>
              <p className="mt-1 text-sm font-medium text-amber-700 dark:text-amber-300">
                {APP_TAGLINE}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {APP_DESCRIPTION}
              </p>
              <div className="mt-5 inline-flex items-center gap-2 text-sm text-text-muted">
                <Loader2 className="w-4 h-4 animate-spin text-brand-600 dark:text-brand-400" />
                <span>Connecting to HydraForge workspace...</span>
              </div>
            </div>
          ) : isDisabledAccount ? (
            <div className="max-w-lg mx-auto mt-16 bg-surface-1 border border-line rounded-lg p-6 space-y-3">
              <h2 className="text-xl font-display font-semibold text-text">Account Disabled</h2>
              <p className="text-base text-text-muted">
                Your access has been disabled by an administrator. Contact your HydraForge system administrator to reactivate your account.
              </p>
            </div>
          ) : firebaseUser && !userProfile && activeTab !== 'thread-guide' ? (
            <div className="max-w-xl mx-auto mt-14 bg-surface-1 border border-line rounded-lg p-6 space-y-4">
              <h2 className="text-xl font-display font-semibold text-text">
                Sign-In Setup Could Not Complete
              </h2>
              <p className="text-sm text-text-muted leading-relaxed">
                Signed in as <span className="text-text font-medium">{firebaseUser.email || firebaseUser.uid}</span>, but loading your HydraForge workspace profile failed.
              </p>
              {authError && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-sm text-red-800 dark:text-red-200 break-words"
                >
                  {authError}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleRetryProfileSetup()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${signingIn ? 'animate-spin' : ''}`} />
                  Retry Profile Setup
                </button>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-text-muted hover:text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </div>
            </div>
          ) : !firebaseUser && activeTab !== 'thread-guide' ? (
            <div className="max-w-3xl mx-auto mt-8 sm:mt-14 bg-surface-1 border border-line rounded-lg p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {!logoFailed && (
                  <div className="bg-surface-0 rounded-lg border border-line overflow-hidden flex items-center justify-center shrink-0 self-start">
                    <img
                      src={APP_LOGO_PATH}
                      alt="HydraForge Logo"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-20 w-auto object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="text-2xl sm:text-3xl font-display font-semibold text-text tracking-tight">
                    {APP_NAME}
                  </h1>
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-300 mt-1">
                    {APP_TAGLINE}
                  </p>
                  <p className="text-sm text-text-muted mt-1">
                    {APP_DESCRIPTION}
                  </p>
                </div>
              </div>

              <p className="text-base text-text-muted leading-relaxed">
                Sign in with your workspace account to configure hydraulic hose assemblies, cross-reference OEM &amp; aftermarket stock codes (including Gates, Jachris, Manuli, Caterpillar, and Komatsu), look up machine service parts, decode requisition sheets with AI, and inspect verified thread specifications.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                <div className="p-3.5 bg-surface-0 border border-line rounded-md">
                  <div className="text-sm font-semibold text-text">Cross-Reference Lookup</div>
                  <div className="text-sm text-text-muted mt-1">
                    Translate Item, Regular, Gates, and OEM stock codes.
                  </div>
                </div>
                <div className="p-3.5 bg-surface-0 border border-line rounded-md">
                  <div className="text-sm font-semibold text-text">AI Order &amp; OCR Decoding</div>
                  <div className="text-sm text-text-muted mt-1">
                    Extract part lines from PDFs, photos, and requisition text.
                  </div>
                </div>
                <div className="p-3.5 bg-surface-0 border border-line rounded-md">
                  <div className="text-sm font-semibold text-text">14 Thread Standards</div>
                  <div className="text-sm text-text-muted mt-1">
                    JIC, ORFS, BSP, NPT, DIN, Komatsu, and SAE flanges.
                  </div>
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-sm text-red-800 dark:text-red-200"
                >
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleSignIn}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {signingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      Sign in with Google
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('thread-guide')}
                  className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-text-muted hover:text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer"
                >
                  Open Reference Guide
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeDashboard
                  catalogue={catalogue}
                  hazmatStock={hazmatStock}
                  gatesReferences={gatesReferences}
                  stockItems={stockItems}
                  hazmatPrices={hazmatPrices}
                  canViewPrices={capabilities.canViewPrices}
                  stats={stats}
                  statsLoading={statsLoading}
                  isAdmin={isAdmin}
                  searchHistory={searchHistory}
                  onBrowseFittings={(scope) => {
                    if (scope) setExternalCatalogueScope(scope);
                    setActiveTab('fittings');
                  }}
                  onOpenFittingDetail={(rec) => setDetailRecord(rec)}
                  onOpenAddFitting={(prefill) => {
                    setFormMode('create');
                    setEditingRecord(null);
                    setPrefillRecord(prefill ?? null);
                    setFormModalOpen(true);
                  }}
                  onOpenImportModal={(initialTab) => {
                    setImportModalInitialTab(initialTab || 'stock');
                    setImportModalOpen(true);
                  }}
                  onCatalogueUpdated={refreshCatalogue}
                  onSaveSingleHazmatPrice={handleSaveSingleHazmatPrice}
                  onOpenBarcodeScan={() => setScannerContext('home')}
                  externalSearchQuery={externalHomeQuery}
                  onClearExternalSearch={() => setExternalHomeQuery(null)}
                  onAddToQuote={handleAddToQuote}
                  quoteDraftCount={quoteDraft.items.length}
                  quoteDraftMode={quoteDraft.mode}
                  onOpenQuotes={() => setActiveTab('quotes')}
                  canViewStockAlerts={capabilities.canViewFastMovers || capabilities.canViewInventoryAnalytics}
                  onOpenStockReorder={() => setActiveTab('stock-reorder')}
                />
              )}

              <Suspense fallback={LazyPanelFallback}>
                {activeTab === 'fittings' && (
                  <FittingsCatalogue
                    catalogue={catalogue}
                    stockItems={stockItems}
                    fastMoverSettings={fastMoverSettings}
                    defaultPageSize={defaultPageSize}
                    isAdmin={isAdmin}
                    canViewFastMovers={capabilities.canViewFastMovers}
                    loading={statsLoading}
                    errorMessage={syncError}
                    onRetry={() => void refreshCatalogue(true)}
                    onAddFitting={() => {
                      setFormMode('create');
                      setEditingRecord(null);
                      setPrefillRecord(null);
                      setFormModalOpen(true);
                    }}
                    onViewFitting={(rec) => setDetailRecord(rec)}
                    onEditFitting={(rec) => {
                      setFormMode('edit');
                      setEditingRecord(rec);
                      setPrefillRecord(null);
                      setFormModalOpen(true);
                    }}
                    onDeleteFitting={handleDeleteRecord}
                    onOpenImportExport={() => {
                      setImportModalInitialTab('stock');
                      setImportModalOpen(true);
                    }}
                    onStockUpdated={refreshCatalogue}
                    selectedStockItemExternally={selectedStockItem}
                    onClearExternalStockSelection={() => setSelectedStockItem(null)}
                    externalSearchQuery={externalCatalogueQuery}
                    onClearExternalSearch={() => setExternalCatalogueQuery(null)}
                    externalScopeTab={externalCatalogueScope}
                    onClearExternalScopeTab={() => setExternalCatalogueScope(null)}
                    onAddToQuote={handleAddToQuote}
                    onPrintLabels={(items) => setBinLabelItems(items)}
                    onOpenBarcodeScan={() => setScannerContext('fittings')}
                  />
                )}

                {activeTab === 'equipment-parts' && (
                  <EquipmentPartsCatalogue
                    parts={displayedEquipmentParts}
                    defaultPageSize={defaultPageSize}
                    isAdmin={isAdmin}
                    isLocalReferenceMode={isEquipmentLocalMode}
                    loading={statsLoading}
                    errorMessage={syncError}
                    onRetry={() => void refreshCatalogue(true)}
                    onAddPart={(defaults) => {
                      setEqpFormMode('create');
                      setEditingEqpPart(null);
                      setEqpFormDefaults(defaults || {});
                      setEqpFormOpen(true);
                    }}
                    onViewPart={(rec) => setDetailEqpPart(rec)}
                    onEditPart={(rec) => {
                      setEqpFormMode('edit');
                      setEditingEqpPart(rec);
                      setEqpFormDefaults({
                        equipmentMake: rec.equipmentMake,
                        equipmentModel: rec.equipmentModel,
                      });
                      setEqpFormOpen(true);
                    }}
                    onDeletePart={handleDeleteEquipmentPart}
                    onBulkImportParts={handleBulkImportEquipmentParts}
                    onSyncDefaultKomatsu={handleSyncDefaultKomatsuParts}
                    externalSearchQuery={externalEquipmentQuery}
                    onClearExternalSearch={() => setExternalEquipmentQuery(null)}
                    onAddToQuote={handleAddToQuote}
                    onPrintLabels={(items) => setBinLabelItems(items)}
                    onOpenBarcodeScan={() => setScannerContext('equipment')}
                  />
                )}

                {activeTab === 'quotes' && (
                  <QuoteRfqBuilder
                    draft={quoteDraft}
                    canViewPrices={capabilities.canViewPrices}
                    onUpdateDraft={setQuoteDraft}
                    onClearDraft={() => setQuoteDraft(createInitialQuoteDraft(quoteDraft.mode))}
                    onOpenQuickAddScan={() => setScannerContext('quote')}
                    onNavigateCatalogue={() => setActiveTab('fittings')}
                    onNavigateEquipment={() => setActiveTab('equipment-parts')}
                  />
                )}

                {activeTab === 'stock-reorder' &&
                  (capabilities.canViewFastMovers || capabilities.canViewInventoryAnalytics) && (
                    <StockAndReorderWorkspace
                      stockItems={stockItems}
                      catalogue={catalogue}
                      fastMoverSettings={fastMoverSettings}
                      isAdmin={isAdmin}
                      canViewFastMovers={capabilities.canViewFastMovers}
                      canViewInventoryAnalytics={capabilities.canViewInventoryAnalytics}
                      canViewPrices={capabilities.canViewPrices}
                      canConfigureThresholds={capabilities.canManageSettingsAndRules}
                      clientAnalysis={clientStockAnalysis}
                      onClientAnalysisChange={setClientStockAnalysis}
                      onOpenStockItem={(item) => {
                        const matchedStock = stockItems.find((s) => s.id === item.id);
                        if (matchedStock) {
                          setSelectedStockItem(matchedStock);
                          setActiveTab('fittings');
                          return;
                        }
                        if (item.fittingId) {
                          const matchedFitting = catalogue.find((f) => f.id === item.fittingId);
                          if (matchedFitting) {
                            setDetailRecord(matchedFitting);
                          }
                        }
                      }}
                      onOpenThresholdSettings={() => {
                        setAdminModalInitialTab('fast-movers');
                        setAdminModalOpen(true);
                      }}
                      onStockUpdated={refreshCatalogue}
                      onAddToQuote={handleAddToQuote}
                    />
                  )}

                {activeTab === 'designer' && capabilities.canAccessWorkbench && (
                  <HoseDesignerWorkspace
                    catalogue={catalogue}
                    stockItems={stockItems}
                    hazmatStock={hazmatStock}
                    isMainAdmin={capabilities.isMainAdmin}
                    onAddToQuote={handleAddToQuote}
                  />
                )}

                {activeTab === 'thread-guide' && <ThreadGuide guides={threadGuides} />}
              </Suspense>
            </>
          )}
        </div>

        <footer className="mt-10 pt-4 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-text-muted">
          <span>
            {authReady && firebaseUser
              ? `${APP_NAME} — ${APP_DESCRIPTION}`
              : `${APP_NAME} · ${APP_TAGLINE} — ${APP_DESCRIPTION}`}
          </span>
          <span className="font-medium text-text">David Mwelwa - Software Developer</span>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar (top 4 destinations) */}
      {authReady && firebaseUser && !isDisabledAccount && (
        <nav
          aria-label="Mobile quick navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-1 border-t border-line grid grid-cols-4"
        >
          {mobileBottomNavItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[52px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-text bg-surface-2/60'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[2px] rounded-b bg-brand-600 dark:bg-brand-400"
                  />
                )}
                <span className={`relative ${active ? 'text-brand-700 dark:text-brand-400' : 'text-text-muted'}`}>
                  {item.icon}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-600 text-white text-[10px] font-mono tabular-nums flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-tight text-center max-w-full">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals */}
      <Suspense fallback={null}>
        {formModalOpen && (
          <FittingFormModal
            isOpen={formModalOpen}
            mode={formMode}
            initialRecord={editingRecord}
            prefill={prefillRecord}
            canViewPrices={capabilities.canViewPrices}
            initialHazmatPrice={findHazmatPriceForFitting(editingRecord)}
            onClose={() => setFormModalOpen(false)}
            onSubmit={handleFormSubmit}
            onSaveHazmatPrice={capabilities.canViewPrices ? handleSaveSingleHazmatPrice : undefined}
          />
        )}

        {detailRecord && (
          <FittingDetailModal
            record={detailRecord}
            linkedStock={linkedDetailStock}
            hazmatPrice={findHazmatPriceForFitting(detailRecord)}
            isAdmin={isAdmin}
            canViewFastMovers={capabilities.canViewFastMovers}
            canViewPrices={capabilities.canViewPrices}
            onClose={() => setDetailRecord(null)}
            onEdit={(rec) => {
              setFormMode('edit');
              setEditingRecord(rec);
              setPrefillRecord(null);
              setFormModalOpen(true);
            }}
            onDelete={handleDeleteRecord}
            onAddToQuote={handleAddToQuote}
            onPrintLabel={(item) => setBinLabelItems([item])}
          />
        )}

        {importModalOpen && (
          <ImportExportModal
            isOpen={importModalOpen}
            initialTab={importModalInitialTab}
            canUploadCatalogue={capabilities.canUploadCatalogue}
            canRunSystemSyncs={capabilities.canRunSystemSyncs}
            canViewFastMovers={capabilities.canViewFastMovers}
            canViewPrices={capabilities.canViewPrices}
            catalogue={catalogue}
            hazmatStock={hazmatStock}
            stockItems={stockItems}
            hazmatPrices={hazmatPrices}
            fastMoverSettings={fastMoverSettings}
            importHistory={importHistory}
            userEmail={userProfile?.email || ''}
            sampleCount={stats.sampleCount}
            onClose={() => setImportModalOpen(false)}
            onCompleted={refreshCatalogue}
          />
        )}

        {userProfile && adminModalOpen && (
          <AdminPanelModal
            isOpen={adminModalOpen}
            isMainAdmin={capabilities.isMainAdmin}
            currentUid={userProfile.uid}
            initialTab={adminModalInitialTab}
            stockItems={stockItems}
            catalogue={catalogue}
            hazmatStock={hazmatStock}
            fastMoverSettings={fastMoverSettings}
            onClose={() => setAdminModalOpen(false)}
            onSettingsUpdated={refreshCatalogue}
            onOpenAddFitting={(prefill) => {
              setAdminModalOpen(false);
              setFormMode('create');
              setEditingRecord(null);
              setPrefillRecord(prefill ?? null);
              setFormModalOpen(true);
            }}
            onOpenEditFitting={(rec) => {
              setAdminModalOpen(false);
              setFormMode('edit');
              setEditingRecord(rec);
              setPrefillRecord(null);
              setFormModalOpen(true);
            }}
            onOpenStockItem={(item) => {
              setAdminModalOpen(false);
              setSelectedStockItem(item);
              setActiveTab('fittings');
            }}
            onFlaggedCountChanged={setOpenFlaggedCount}
          />
        )}

        {eqpFormOpen && (
          <EquipmentPartFormModal
            isOpen={eqpFormOpen}
            mode={eqpFormMode}
            initialRecord={editingEqpPart}
            defaultMake={eqpFormDefaults.equipmentMake}
            defaultModel={eqpFormDefaults.equipmentModel}
            onClose={() => setEqpFormOpen(false)}
            onSubmit={handleSaveEquipmentPart}
          />
        )}

        {detailEqpPart && (
          <EquipmentPartDetailModal
            record={detailEqpPart}
            allParts={displayedEquipmentParts}
            isAdmin={isAdmin}
            onClose={() => setDetailEqpPart(null)}
            onSelectPart={(rec) => setDetailEqpPart(rec)}
            onEdit={(rec) => {
              setEqpFormMode('edit');
              setEditingEqpPart(rec);
              setEqpFormDefaults({
                equipmentMake: rec.equipmentMake,
                equipmentModel: rec.equipmentModel,
              });
              setEqpFormOpen(true);
            }}
            onDelete={handleDeleteEquipmentPart}
            onAddToQuote={handleAddToQuote}
            onPrintLabel={(item) => setBinLabelItems([item])}
          />
        )}

        {binLabelItems.length > 0 && (
          <BinLabelPrintModal
            isOpen={binLabelItems.length > 0}
            items={binLabelItems}
            onClose={() => setBinLabelItems([])}
          />
        )}

        {scannerContext !== null && (
          <BarcodeScannerModal
            isOpen={scannerContext !== null}
            title={
              scannerContext === 'quote'
                ? 'Scan Part to Add to Quote / RFQ'
                : scannerContext === 'equipment'
                  ? 'Scan OEM or Aftermarket Part Code'
                  : 'Scan Barcode or QR Bin Label'
            }
            onDetected={handleBarcodeDetected}
            onClose={() => setScannerContext(null)}
          />
        )}
      </Suspense>

      {quoteToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 bg-surface-1 border border-brand-600/50 dark:border-brand-400/50 rounded-md shadow-lg text-sm font-medium text-text flex items-center gap-3"
        >
          <span>{quoteToast}</span>
          <button
            type="button"
            onClick={() => {
              setQuoteToast(null);
              setActiveTab('quotes');
            }}
            className="text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline cursor-pointer"
          >
            Open Quote
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
