import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Database,
  Home,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import { auth, db, googleProvider } from './lib/firebase';
import {
  createFitting,
  DashboardStats,
  deleteFitting,
  ensureUserProfile,
  fetchAppSettings,
  fetchCatalogueSearchIndex,
  fetchDashboardStats,
  fetchGatesReferencesIndex,
  fetchHazmatStockIndex,
  importAttachedSoftrDatabase,
  mergeThreadGuidesWithFirestore,
  subscribeUserSearchHistory,
  syncGatesAdaptersCatalog,
  syncHazmatPdfCatalog,
  syncJicCategoryCatalogue,
  updateFitting,
} from './lib/firestoreService';
import { inferFittingCategory } from './lib/fittingClassifier';
import {
  FittingInput,
  FittingRecord,
  GatesReferenceRecord,
  HazmatStockRecord,
  SearchHistoryEntry,
  ThreadStandard,
  UserProfile,
} from './types/fitting';
import { THREAD_GUIDES } from './data/threadGuides';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { FittingsCatalogue } from './components/FittingsCatalogue';
import { ThreadGuide } from './components/ThreadGuide';
import { FittingFormModal } from './components/FittingFormModal';
import { FittingDetailModal } from './components/FittingDetailModal';
import { ImportExportModal } from './components/ImportExportModal';
import { AdminPanelModal } from './components/AdminPanelModal';

type NavTab = 'home' | 'fittings' | 'thread-guide';

const HAZMAT_LOGO_PATH = '/assets/aistudio/download__1__b52e4d97.webp';
const APP_TAGLINE = 'Engineering reliability. Keeping industry moving';

function AppShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  // Catalogue & stats state
  const [catalogue, setCatalogue] = useState<FittingRecord[]>([]);
  const [hazmatStock, setHazmatStock] = useState<HazmatStockRecord[]>([]);
  const [gatesReferences, setGatesReferences] = useState<GatesReferenceRecord[]>([]);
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
  const [refreshToken, setRefreshToken] = useState(0);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([]);
  const [threadGuides, setThreadGuides] = useState<ThreadStandard[]>(THREAD_GUIDES);
  const autoImportedRef = useRef(false);

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingRecord, setEditingRecord] = useState<FittingRecord | null>(null);
  const [prefillRecord, setPrefillRecord] = useState<Partial<FittingInput> | null>(null);
  const [detailRecord, setDetailRecord] = useState<FittingRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const isAdmin = userProfile?.role === 'admin' && userProfile?.status === 'active';

  const loadWorkspaceData = useCallback(async (profile: UserProfile) => {
    setStatsLoading(true);
    try {
      const [currentStats, indexRecords, stockRecords, gatesRecords, settings] = await Promise.all([
        fetchDashboardStats(),
        fetchCatalogueSearchIndex(),
        fetchHazmatStockIndex().catch(() => [] as HazmatStockRecord[]),
        fetchGatesReferencesIndex().catch(() => [] as GatesReferenceRecord[]),
        fetchAppSettings().catch(() => null),
      ]);

      // Automatically populate the attached Softr CSVs (2,286 Fittings + 818 Hazmat Stock + 209 Gates)
      // when an Admin connects to an empty or sample-only database.
      const needsInitialDatabaseImport =
        profile.role === 'admin' &&
        !autoImportedRef.current &&
        (currentStats.totalCodes === 0 ||
          (currentStats.sampleCount > 0 && currentStats.totalCodes <= 20));

      const needsHazmatPdfSync =
        profile.role === 'admin' &&
        !autoImportedRef.current &&
        !needsInitialDatabaseImport &&
        indexRecords.length > 0 &&
        (localStorage.getItem('hazmat_pdf_synced_v1') !== '1' ||
          !indexRecords.some((f) => f.supplierItemCode === 'R2AT04') ||
          indexRecords.some(
            (f) => f.jachrisCode === 'HHWB0025' && f.supplierItemCode !== 'R2AT16'
          ));

      const needsGatesAdaptersSync =
        profile.role === 'admin' &&
        !autoImportedRef.current &&
        !needsInitialDatabaseImport &&
        indexRecords.length > 0 &&
        (localStorage.getItem('gates_adapters_synced_v1') !== '1' ||
          !indexRecords.some((f) => f.supplierItemCode === 'G60301-0404X') ||
          indexRecords.some(
            (f) => /^G609[0-5]\d-/.test(f.supplierItemCode) && f.category === 'Adapter / plug'
          ) ||
          indexRecords.some(
            (f) =>
              /^G(?:63980|64094|64097|64098|64099|64790|64792|64793|64794|64795|65097|65099|65597|65599|73050|73060)-/.test(
                f.supplierItemCode
              ) && f.category !== 'Adapter / plug'
          ));

      const needsJicCategorySync =
        profile.role === 'admin' &&
        !autoImportedRef.current &&
        !needsInitialDatabaseImport &&
        indexRecords.length > 0 &&
        (localStorage.getItem('jic_category_synced_v1') !== '1' ||
          indexRecords.some((f) => {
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

      if (needsInitialDatabaseImport) {
        autoImportedRef.current = true;
        try {
          setSyncStatus({
            active: true,
            stage: 'Importing attached Fittings, Hazmat Stock & Gates CSVs to Firestore...',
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
          try {
            localStorage.setItem('hazmat_pdf_synced_v1', '1');
            localStorage.setItem('gates_adapters_synced_v1', '1');
            localStorage.setItem('jic_category_synced_v1', '1');
          } catch {
            // Ignore storage errors
          }
          const [freshStats, freshIndex, freshStock, freshGates] = await Promise.all([
            fetchDashboardStats(),
            fetchCatalogueSearchIndex(),
            fetchHazmatStockIndex().catch(() => [] as HazmatStockRecord[]),
            fetchGatesReferencesIndex().catch(() => [] as GatesReferenceRecord[]),
          ]);
          setStats(freshStats);
          setCatalogue(freshIndex);
          setHazmatStock(freshStock);
          setGatesReferences(freshGates);
          setRefreshToken((t) => t + 1);
        } finally {
          setSyncStatus(null);
        }
      } else if (needsHazmatPdfSync || needsGatesAdaptersSync || needsJicCategorySync) {
        autoImportedRef.current = true;
        try {
          let workingCatalogue = indexRecords;
          if (needsHazmatPdfSync) {
            setSyncStatus({
              active: true,
              stage: 'Matching & syncing Hazmat PDF codes across catalogue...',
              processed: 0,
              total: 1,
            });
            await syncHazmatPdfCatalog(workingCatalogue, stockRecords, (stage, processed, total) => {
              setSyncStatus({ active: true, stage, processed, total });
            });
            try {
              localStorage.setItem('hazmat_pdf_synced_v1', '1');
            } catch {
              // Ignore storage errors
            }
            if (needsGatesAdaptersSync || needsJicCategorySync) {
              workingCatalogue = await fetchCatalogueSearchIndex();
            }
          }

          if (needsGatesAdaptersSync) {
            setSyncStatus({
              active: true,
              stage: 'Syncing Gates Adapter codes & categories to Firestore...',
              processed: 0,
              total: 1,
            });
            await syncGatesAdaptersCatalog(workingCatalogue, (stage, processed, total) => {
              setSyncStatus({ active: true, stage, processed, total });
            });
            try {
              localStorage.setItem('gates_adapters_synced_v1', '1');
            } catch {
              // Ignore storage errors
            }
            if (needsJicCategorySync) {
              workingCatalogue = await fetchCatalogueSearchIndex();
            }
          }

          if (needsJicCategorySync) {
            setSyncStatus({
              active: true,
              stage: 'Checking catalogue for JIC fittings & updating JIC category...',
              processed: 0,
              total: 1,
            });
            await syncJicCategoryCatalogue(
              workingCatalogue,
              stockRecords,
              (stage, processed, total) => {
                setSyncStatus({ active: true, stage, processed, total });
              }
            );
            try {
              localStorage.setItem('jic_category_synced_v1', '1');
            } catch {
              // Ignore storage errors
            }
          }

          const [freshStats, freshIndex, freshStock] = await Promise.all([
            fetchDashboardStats(),
            fetchCatalogueSearchIndex(),
            fetchHazmatStockIndex().catch(() => [] as HazmatStockRecord[]),
          ]);
          setStats(freshStats);
          setCatalogue(freshIndex);
          setHazmatStock(freshStock);
          setGatesReferences(gatesRecords);
          setRefreshToken((t) => t + 1);
        } finally {
          setSyncStatus(null);
        }
      } else {
        setStats(currentStats);
        setCatalogue(indexRecords);
        setHazmatStock(stockRecords);
        setGatesReferences(gatesRecords);
      }

      if (settings?.defaultPageSize) {
        setDefaultPageSize(settings.defaultPageSize);
      }

      try {
        const guidesSnap = await getDocs(collection(db, 'threadGuides'));
        if (!guidesSnap.empty) {
          setThreadGuides(
            mergeThreadGuidesWithFirestore(guidesSnap.docs.map((d) => d.data() as Partial<ThreadStandard>))
          );
        }
      } catch {
        // Verified static THREAD_GUIDES remains active
      }
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setUserProfile(null);
        setCatalogue([]);
        setHazmatStock([]);
        setGatesReferences([]);
        setSearchHistory([]);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await ensureUserProfile({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
        });
        setUserProfile(profile);
        setAuthReady(true);
        if (profile.status === 'active') {
          await loadWorkspaceData(profile);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to initialize user profile.');
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!firebaseUser || userProfile?.status !== 'active') return;
    const unsub = subscribeUserSearchHistory(firebaseUser.uid, setSearchHistory);
    return () => unsub();
  }, [firebaseUser, userProfile?.status]);

  const refreshCatalogue = async () => {
    if (!userProfile) return;
    await loadWorkspaceData(userProfile);
    setRefreshToken((t) => t + 1);
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleFormSubmit = async (input: FittingInput, editId?: string) => {
    if (editId) {
      await updateFitting(editId, input);
    } else {
      await createFitting(input);
    }
    await refreshCatalogue();
  };

  const handleDeleteRecord = async (record: FittingRecord) => {
    await deleteFitting(record.id);
    await refreshCatalogue();
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'fittings', label: 'Fittings', icon: <Layers className="w-4 h-4" /> },
    { id: 'thread-guide', label: 'Thread guide', icon: <BookOpen className="w-4 h-4" /> },
  ];

  const isDisabledAccount = userProfile?.status === 'disabled';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0E1118] border-r border-[#1F2532] overflow-hidden">
      {/* Brand Lockup */}
      <div className="shrink-0 px-4 py-4 border-b border-[#1F2532] flex items-center gap-3">
        {!logoFailed ? (
          <div className="w-16 h-10 bg-white rounded-md px-1.5 py-1 border border-[#2A3242] flex items-center justify-center shrink-0">
            <img
              src={HAZMAT_LOGO_PATH}
              alt="Hazmat Innovations Logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div className="w-10 h-10 rounded-md bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 font-bold text-sm shrink-0">
            HZ
          </div>
        )}
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">Hazmat</div>
          <div className="text-xs text-slate-400 truncate">Fittings Decoder</div>
        </div>
      </div>

      {/* Primary Sidebar Navigation */}
      <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}

        {firebaseUser && userProfile?.status === 'active' && (
          <div className="pt-4 mt-4 border-t border-[#1F2532] space-y-1">
            <button
              type="button"
              onClick={() => {
                setImportModalOpen(true);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-md transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>Import & Export</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setAdminModalOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-md transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Admin & Users</span>
              </button>
            )}
          </div>
        )}
      </nav>

      {/* Logged-in User Profile at Bottom */}
      <div className="shrink-0 p-4 border-t border-[#1F2532]">
        {firebaseUser && userProfile ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              {userProfile.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-md object-cover border border-[#2A3242] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-md bg-[#181E29] border border-[#2A3242] flex items-center justify-center text-xs font-semibold text-slate-200 shrink-0">
                  {(userProfile.displayName || userProfile.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-white truncate">
                  {userProfile.displayName}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {userProfile.role === 'admin' ? 'Administrator' : 'Standard user'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#151A24] hover:bg-[#1C2330] border border-[#252D3D] rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#E6E9EF] flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Fixed Vertical Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile / Tablet Compact Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#0E1118] border-b border-[#1F2532] sticky top-0 z-40">
        <div className="flex items-center gap-2.5 min-w-0">
          {!logoFailed && (
            <div className="h-8 bg-white rounded px-1.5 py-0.5 border border-[#2A3242] flex items-center justify-center shrink-0">
              <img
                src={HAZMAT_LOGO_PATH}
                alt="Hazmat Innovations"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-full w-auto object-contain"
              />
            </div>
          )}
          <span className="text-sm font-semibold text-white truncate">
            Hazmat Fittings Decoder
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="p-2 text-slate-300 hover:text-white rounded-md hover:bg-white/5 cursor-pointer shrink-0"
          aria-label="Toggle navigation"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 max-w-[85vw] h-full overflow-y-auto">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 w-full flex flex-col justify-between p-4 sm:p-6 lg:p-8 max-w-[1440px]">
        <div className="flex-1 min-w-0 w-full">
          {syncStatus?.active && (
            <div className="mb-5 p-4 bg-blue-950/30 border border-blue-800/50 rounded-lg space-y-2">
              <div className="flex items-center justify-between text-xs text-blue-200">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                  {syncStatus.stage}
                </span>
                <span className="font-mono tabular-nums">
                  {syncStatus.processed} / {syncStatus.total}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#182030] rounded overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all"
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
                <div className="bg-white rounded-xl px-5 py-3 border border-[#2A3242] shadow-lg shadow-blue-950/30 mb-4 inline-flex items-center justify-center">
                  <img
                    src={HAZMAT_LOGO_PATH}
                    alt="Hazmat Innovations Logo"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="h-20 w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 font-bold text-xl mb-4">
                  HZ
                </div>
              )}
              <h1 className="text-lg font-semibold text-white tracking-tight">
                Hazmat Fittings Decoder
              </h1>
              <p className="mt-1.5 text-sm font-medium text-blue-300">
                {APP_TAGLINE}
              </p>
              <div className="mt-5 inline-flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                <span>Connecting to Hazmat Firestore workspace...</span>
              </div>
            </div>
          ) : isDisabledAccount ? (
            <div className="max-w-lg mx-auto mt-16 bg-[#12161F] border border-[#252C3A] rounded-lg p-6 space-y-3">
              <h2 className="text-lg font-semibold text-white">Account Disabled</h2>
              <p className="text-sm text-slate-400">
                Your access has been disabled by an administrator. Contact your Hazmat system owner to reactivate your account.
              </p>
            </div>
          ) : !firebaseUser && activeTab !== 'thread-guide' ? (
            <div className="max-w-xl mx-auto mt-12 bg-[#12161F] border border-[#252C3A] rounded-lg p-8 space-y-5">
              <div className="flex items-center gap-3.5">
                {!logoFailed && (
                  <div className="bg-white rounded-md px-2.5 py-1.5 border border-[#2A3242] flex items-center justify-center shrink-0">
                    <img
                      src={HAZMAT_LOGO_PATH}
                      alt="Hazmat Innovations"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-10 w-auto object-contain"
                    />
                  </div>
                )}
                <div>
                  <h1 className="text-xl font-semibold text-white">
                    Hazmat Fittings Decoder – Fitting Translator
                  </h1>
                  <p className="text-xs font-medium text-blue-300 mt-0.5">
                    {APP_TAGLINE}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Sign in to query the Firestore fittings catalogue, run AI order decoding, and manage records.
                  </p>
                </div>
              </div>

              {authError && (
                <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-xs text-red-200">
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Sign in with Google
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('thread-guide')}
                  className="px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white bg-[#181D28] border border-[#2A3242] rounded-md transition-colors cursor-pointer"
                >
                  Open Thread guide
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
                  stats={stats}
                  statsLoading={statsLoading}
                  isAdmin={isAdmin}
                  searchHistory={searchHistory}
                  onBrowseFittings={() => setActiveTab('fittings')}
                  onOpenFittingDetail={(rec) => setDetailRecord(rec)}
                  onOpenAddFitting={(prefill) => {
                    setFormMode('create');
                    setEditingRecord(null);
                    setPrefillRecord(prefill ?? null);
                    setFormModalOpen(true);
                  }}
                  onOpenImportModal={() => setImportModalOpen(true)}
                  onCatalogueUpdated={refreshCatalogue}
                />
              )}

              {activeTab === 'fittings' && (
                <FittingsCatalogue
                  catalogue={catalogue}
                  totalCount={stats.totalCodes}
                  defaultPageSize={defaultPageSize}
                  isAdmin={isAdmin}
                  refreshToken={refreshToken}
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
                  onOpenImportExport={() => setImportModalOpen(true)}
                />
              )}

              {activeTab === 'thread-guide' && <ThreadGuide guides={threadGuides} />}
            </>
          )}
        </div>

        <footer className="mt-10 pt-4 border-t border-[#1F2532] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>Hazmat Fittings Decoder · {APP_TAGLINE}</span>
          <span className="font-medium text-slate-300">David Mwelwa - Software Developer</span>
        </footer>
      </main>

      {/* Modals */}
      <FittingFormModal
        isOpen={formModalOpen}
        mode={formMode}
        initialRecord={editingRecord}
        prefill={prefillRecord}
        onClose={() => setFormModalOpen(false)}
        onSubmit={handleFormSubmit}
      />

      <FittingDetailModal
        record={detailRecord}
        isAdmin={isAdmin}
        onClose={() => setDetailRecord(null)}
        onEdit={(rec) => {
          setFormMode('edit');
          setEditingRecord(rec);
          setPrefillRecord(null);
          setFormModalOpen(true);
        }}
        onDelete={handleDeleteRecord}
      />

      <ImportExportModal
        isOpen={importModalOpen}
        isAdmin={isAdmin}
        catalogue={catalogue}
        hazmatStock={hazmatStock}
        sampleCount={stats.sampleCount}
        onClose={() => setImportModalOpen(false)}
        onCompleted={refreshCatalogue}
      />

      {userProfile && (
        <AdminPanelModal
          isOpen={adminModalOpen}
          currentUid={userProfile.uid}
          onClose={() => setAdminModalOpen(false)}
          onSettingsUpdated={refreshCatalogue}
        />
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
