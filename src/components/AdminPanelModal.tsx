import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Code2,
  Flag,
  Flame,
  Lock,
  RefreshCw,
  Server,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { parseApiJsonResponse } from '../lib/apiResponse';
import {
  fetchAllUsers,
  fetchAppSettings,
  saveAppSettings,
  saveFastMoverSettingsAndRecalculate,
  syncDefaultProductCategories,
  syncDefaultThreadGuidesToFirestore,
  updateUserRoleOrStatus,
} from '../lib/firestoreService';
import { getRoleDisplayName, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../lib/permissions';
import {
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  HazmatStockRecord,
  StockItemRecord,
  UserProfile,
  UserRole,
} from '../types/fitting';
import { FlaggedItemsLogPanel } from './admin/FlaggedItemsLogPanel';
import { useModalFocusTrap } from './useModalFocusTrap';

export type AdminPanelTab = 'users' | 'flagged-logs' | 'fast-movers' | 'settings' | 'backend';

interface AdminPanelModalProps {
  isOpen: boolean;
  isMainAdmin: boolean;
  currentUid: string;
  initialTab?: AdminPanelTab;
  stockItems: StockItemRecord[];
  catalogue?: FittingRecord[];
  hazmatStock?: HazmatStockRecord[];
  fastMoverSettings: FastMoverSettings;
  onClose: () => void;
  onSettingsUpdated: () => Promise<void>;
  onOpenAddFitting?: (prefill?: Partial<FittingInput>) => void;
  onOpenEditFitting?: (rec: FittingRecord) => void;
  onOpenStockItem?: (item: StockItemRecord) => void;
  onFlaggedCountChanged?: (openCount: number) => void;
}

interface SystemOverviewResponse {
  status: string;
  verifiedEmail: string;
  runtime: {
    nodeVersion: string;
    platform: string;
    environment: string;
    port: number;
  };
  firebase: {
    projectId: string;
    firestoreDatabaseId: string;
  };
  geminiConfigured: boolean;
  registeredEndpoints: Array<{ method: string; path: string; access: string }>;
}

const ROLE_OPTIONS: UserRole[] = ['main_admin', 'admin', 'user'];

function getRoleBadgeClass(role: UserRole): string {
  switch (role) {
    case 'main_admin':
      return 'text-amber-700 dark:text-amber-300 font-semibold';
    case 'admin':
      return 'text-brand-700 dark:text-brand-400 font-medium';
    default:
      return 'text-text-muted';
  }
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  isMainAdmin,
  currentUid,
  initialTab = 'users',
  stockItems,
  catalogue = [],
  hazmatStock = [],
  fastMoverSettings,
  onClose,
  onSettingsUpdated,
  onOpenAddFitting,
  onOpenEditFitting,
  onOpenStockItem,
  onFlaggedCountChanged,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<AdminPanelTab>(initialTab);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [catalogueName, setCatalogueName] = useState('Hazmat Fittings Catalogue');
  const [defaultPageSize, setDefaultPageSize] = useState(25);
  const [enableAiPatternFallback, setEnableAiPatternFallback] = useState(true);
  const [hoseThreshold, setHoseThreshold] = useState(fastMoverSettings.hoseThreshold);
  const [fittingThreshold, setFittingThreshold] = useState(
    fastMoverSettings.fittingComponentThreshold
  );
  const [consumablesThreshold, setConsumablesThreshold] = useState(
    fastMoverSettings.consumablesThreshold
  );
  const [consumablesEnabled, setConsumablesEnabled] = useState(
    fastMoverSettings.consumablesEnabled
  );
  const [unclassifiedEnabled, setUnclassifiedEnabled] = useState(
    fastMoverSettings.unclassifiedEnabled
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingFastMovers, setSavingFastMovers] = useState(false);
  const [syncingCategories, setSyncingCategories] = useState(false);
  const [syncingGuides, setSyncingGuides] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Backend & System Diagnostics state (Main Admin only)
  const [systemOverview, setSystemOverview] = useState<SystemOverviewResponse | null>(null);
  const [loadingSystem, setLoadingSystem] = useState(false);

  useEffect(() => {
    setHoseThreshold(fastMoverSettings.hoseThreshold);
    setFittingThreshold(fastMoverSettings.fittingComponentThreshold);
    setConsumablesThreshold(fastMoverSettings.consumablesThreshold);
    setConsumablesEnabled(fastMoverSettings.consumablesEnabled);
    setUnclassifiedEnabled(fastMoverSettings.unclassifiedEnabled);
  }, [fastMoverSettings]);

  const loadAdminUsersAndSettings = useCallback(async () => {
    if (!isMainAdmin) return;
    setError(null);
    setLoadingUsers(true);
    try {
      const [uList, settings] = await Promise.all([fetchAllUsers(), fetchAppSettings()]);
      setUsers(uList);
      if (settings) {
        setCatalogueName(settings.catalogueName);
        setDefaultPageSize(settings.defaultPageSize);
        setEnableAiPatternFallback(settings.enableAiPatternFallback);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoadingUsers(false);
    }
  }, [isMainAdmin]);

  const loadSystemOverview = useCallback(async () => {
    if (!isMainAdmin) return;
    setLoadingSystem(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication token unavailable.');
      const res = await fetch('/api/system-overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await parseApiJsonResponse<SystemOverviewResponse>(res, '/api/system-overview');
      setSystemOverview(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load backend diagnostics.');
    } finally {
      setLoadingSystem(false);
    }
  }, [isMainAdmin]);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || !isMainAdmin) return;
    setStatusMessage(null);
    void loadAdminUsersAndSettings();
  }, [isOpen, isMainAdmin, loadAdminUsersAndSettings]);

  useEffect(() => {
    if (isOpen && isMainAdmin && tab === 'backend' && !systemOverview && !loadingSystem) {
      void loadSystemOverview();
    }
  }, [isOpen, isMainAdmin, tab, systemOverview, loadingSystem, loadSystemOverview]);

  useModalFocusTrap(isOpen, dialogRef, onClose);

  const roleCounts = useMemo(() => {
    let main_admin = 0;
    let admin = 0;
    let user = 0;
    for (const u of users) {
      if (u.role === 'main_admin') main_admin++;
      else if (u.role === 'admin') admin++;
      else user++;
    }
    return { main_admin, admin, user };
  }, [users]);

  if (!isOpen) return null;

  const handleRoleChange = async (u: UserProfile, nextRole: UserRole) => {
    if (u.uid === currentUid || u.role === nextRole) return;
    setError(null);
    setStatusMessage(null);
    setUpdatingUid(u.uid);
    try {
      await updateUserRoleOrStatus(u.uid, { role: nextRole });
      setUsers((prev) => prev.map((item) => (item.uid === u.uid ? { ...item, role: nextRole } : item)));
      setStatusMessage(`Updated ${u.email} role to ${getRoleDisplayName(nextRole)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleStatusToggle = async (u: UserProfile) => {
    if (u.uid === currentUid) return;
    setError(null);
    setStatusMessage(null);
    setUpdatingUid(u.uid);
    const nextStatus = u.status === 'active' ? 'disabled' : 'active';
    try {
      await updateUserRoleOrStatus(u.uid, { status: nextStatus });
      setUsers((prev) =>
        prev.map((item) => (item.uid === u.uid ? { ...item, status: nextStatus } : item))
      );
      setStatusMessage(`Updated ${u.email} status to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      await saveAppSettings({
        catalogueName,
        defaultPageSize,
        enableAiPatternFallback,
      });
      await onSettingsUpdated();
      setStatusMessage('Application settings saved to Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncGuides = async () => {
    setSyncingGuides(true);
    setError(null);
    try {
      const count = await syncDefaultThreadGuidesToFirestore();
      setStatusMessage(`Synced ${count} verified thread guide standards to Firestore.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync thread guides.');
    } finally {
      setSyncingGuides(false);
    }
  };

  const handleSaveFastMoverRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFastMovers(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await saveFastMoverSettingsAndRecalculate(
        {
          hoseThreshold,
          fittingComponentThreshold: fittingThreshold,
          consumablesThreshold,
          consumablesEnabled,
          unclassifiedEnabled,
          categoryRuleOverrides: fastMoverSettings.categoryRuleOverrides || {},
        },
        stockItems
      );
      await onSettingsUpdated();
      setStatusMessage(
        `Fast Mover thresholds saved. Recalculated ${res.updatedItemsCount} stock item classifications.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Fast Mover rules.');
    } finally {
      setSavingFastMovers(false);
    }
  };

  const handleSyncCategories = async () => {
    setSyncingCategories(true);
    setError(null);
    try {
      const count = await syncDefaultProductCategories();
      setStatusMessage(`Synced ${count} product categories to Firestore.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync product categories.');
    } finally {
      setSyncingCategories(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-panel-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-4xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-surface-1 border border-line rounded-xl focus:outline-none"
      >
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-line">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="admin-panel-title" className="text-xl font-display font-semibold text-text">
                Administration &amp; Access Control
              </h2>
              <p className="text-sm text-text-muted">
                Main Admin workspace for role permissions, Fast Mover rules, system configuration, and backend diagnostics.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isMainAdmin ? (
          <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-3">
            <div className="w-11 h-11 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center">
              <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-text">Main Admin Access Required</h3>
            <p className="text-sm text-text-muted max-w-md">
              Managing user roles, Fast Mover rules, application settings, and backend code inspection is restricted to Main Admin accounts.
            </p>
          </div>
        ) : (
          <>
            <div
              role="tablist"
              aria-label="Administration sections"
              className="shrink-0 px-4 sm:px-6 pt-3 flex items-center gap-2 border-b border-line overflow-x-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'users'}
                onClick={() => setTab('users')}
                className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'users'
                    ? 'border-brand-600 dark:border-brand-400 text-text'
                    : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                <Users className="w-4 h-4" />
                Users &amp; Roles ({users.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'flagged-logs'}
                onClick={() => setTab('flagged-logs')}
                className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'flagged-logs'
                    ? 'border-brand-600 dark:border-brand-400 text-text'
                    : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Flagged Log Bank
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'fast-movers'}
                onClick={() => setTab('fast-movers')}
                className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'fast-movers'
                    ? 'border-brand-600 dark:border-brand-400 text-text'
                    : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                <Flame className="w-4 h-4" />
                Fast Mover Rules
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'settings'}
                onClick={() => setTab('settings')}
                className={`min-h-[44px] sm:min-h-0 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'settings'
                    ? 'border-brand-600 dark:border-brand-400 text-text'
                    : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                Application Settings
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'backend'}
                onClick={() => setTab('backend')}
                className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'backend'
                    ? 'border-brand-600 dark:border-brand-400 text-text'
                    : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                <Code2 className="w-4 h-4" />
                Backend &amp; System
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-xs text-red-800 dark:text-red-200"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                  {tab === 'users' && (
                    <button
                      type="button"
                      onClick={() => void loadAdminUsersAndSettings()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Retry
                    </button>
                  )}
                </div>
              )}

              {statusMessage && (
                <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {tab === 'users' && (
                <div className="space-y-4">
                  {/* 3-Tier Access Summary Strip */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {ROLE_OPTIONS.map((roleKey) => (
                      <div
                        key={roleKey}
                        className="p-3 bg-surface-0 border border-line rounded-md space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-sm ${getRoleBadgeClass(roleKey)}`}>
                            {ROLE_LABELS[roleKey]}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-text-muted">
                            {roleCounts[roleKey]} {roleCounts[roleKey] === 1 ? 'user' : 'users'}
                          </span>
                        </div>
                        <p className="text-xs text-text-muted leading-relaxed">
                          {ROLE_DESCRIPTIONS[roleKey]}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="w-full max-h-96 overflow-y-auto overflow-x-auto border border-line rounded-md">
                    <table className="w-max min-w-full text-left text-sm">
                      <thead className="bg-surface-2 text-sm text-text-muted border-b border-line sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">User</th>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">Current Role</th>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">Status</th>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap text-right">
                            Role &amp; Access
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {loadingUsers ? (
                          Array.from({ length: 5 }).map((_, idx) => (
                            <tr key={`user-skeleton-${idx}`} aria-hidden="true">
                              <td className="px-4 py-3">
                                <div className="h-4 w-32 bg-surface-2 rounded animate-pulse" />
                                <div className="h-3 w-44 bg-surface-2/70 rounded animate-pulse mt-1" />
                              </td>
                              <td className="px-4 py-3">
                                <div className="h-4 w-24 bg-surface-2 rounded animate-pulse" />
                              </td>
                              <td className="px-4 py-3">
                                <div className="h-4 w-16 bg-surface-2 rounded animate-pulse" />
                              </td>
                              <td className="px-4 py-3">
                                <div className="h-7 w-36 bg-surface-2 rounded animate-pulse ml-auto" />
                              </td>
                            </tr>
                          ))
                        ) : users.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-sm text-text-muted">
                              No user profiles registered yet. Users appear here once they sign in.
                            </td>
                          </tr>
                        ) : (
                          users.map((u) => {
                            const isSelf = u.uid === currentUid;
                            const isBusy = updatingUid === u.uid;
                            return (
                              <tr key={u.uid} className="hover:bg-surface-2/60">
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <div className="font-medium text-text">
                                    {u.displayName}
                                    {isSelf && (
                                      <span className="ml-2 text-xs text-text-muted">(You)</span>
                                    )}
                                  </div>
                                  <div className="text-xs text-text-muted font-mono">{u.email}</div>
                                </td>
                                <td className="px-4 py-3 text-sm whitespace-nowrap">
                                  <span className={getRoleBadgeClass(u.role)}>
                                    {getRoleDisplayName(u.role)}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-sm whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1.5 ${
                                      u.status === 'active'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-red-700 dark:text-red-400'
                                    }`}
                                  >
                                    {u.status === 'active' ? (
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    ) : (
                                      <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    )}
                                    <span>{u.status === 'active' ? 'Active' : 'Disabled'}</span>
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <select
                                      aria-label={`Role for ${u.email}`}
                                      disabled={isSelf || isBusy}
                                      value={u.role}
                                      onChange={(e) =>
                                        void handleRoleChange(u, e.target.value as UserRole)
                                      }
                                      className="px-2.5 py-1.5 text-xs bg-surface-2 text-text border border-line rounded-md focus:outline-none focus:border-brand-400 disabled:opacity-40 cursor-pointer"
                                    >
                                      <option value="main_admin">Main Admin</option>
                                      <option value="admin">Admin</option>
                                      <option value="user">Standard User</option>
                                    </select>
                                    <button
                                      type="button"
                                      disabled={isSelf || isBusy}
                                      onClick={() => void handleStatusToggle(u)}
                                      className={`px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40 cursor-pointer ${
                                        u.status === 'active'
                                          ? 'text-red-700 dark:text-red-300 bg-surface-2 hover:bg-red-50 dark:hover:bg-red-950/40 border-red-200 dark:border-red-900/50'
                                          : 'text-emerald-700 dark:text-emerald-300 bg-surface-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'Disable' : 'Activate'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'flagged-logs' && (
                <FlaggedItemsLogPanel
                  isMainAdmin={isMainAdmin}
                  catalogue={catalogue}
                  hazmatStock={hazmatStock}
                  stockItems={stockItems}
                  onOpenAddFitting={onOpenAddFitting}
                  onOpenEditFitting={onOpenEditFitting}
                  onOpenStockItem={onOpenStockItem}
                  onFlaggedCountChanged={onFlaggedCountChanged}
                />
              )}

              {tab === 'fast-movers' && (
                <form onSubmit={handleSaveFastMoverRules} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="fm-hose-threshold" className="block text-xs font-medium text-text mb-1.5">
                        Hydraulic Hoses Fast Mover Threshold (Strict &gt;)
                      </label>
                      <input
                        id="fm-hose-threshold"
                        type="number"
                        min={0}
                        step="0.5"
                        value={hoseThreshold}
                        onChange={(e) => setHoseThreshold(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400 tabular-nums"
                      />
                      <p className="text-xs text-text-muted mt-1">
                        Default: 20. An item with demand exactly equal to {hoseThreshold} will NOT qualify.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="fm-fitting-threshold" className="block text-xs font-medium text-text mb-1.5">
                        Fittings &amp; Components Threshold (Strict &gt;)
                      </label>
                      <input
                        id="fm-fitting-threshold"
                        type="number"
                        min={0}
                        step="0.5"
                        value={fittingThreshold}
                        onChange={(e) => setFittingThreshold(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400 tabular-nums"
                      />
                      <p className="text-xs text-text-muted mt-1">
                        Applies to fittings, adapters, couplings, accessories, and components. Default: 15.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 bg-surface-0 border border-line rounded-md space-y-3">
                    <label htmlFor="fm-consumables-enabled" className="flex items-center gap-2.5 text-sm text-text cursor-pointer">
                      <input
                        id="fm-consumables-enabled"
                        type="checkbox"
                        checked={consumablesEnabled}
                        onChange={(e) => setConsumablesEnabled(e.target.checked)}
                        className="accent-brand-600"
                      />
                      Allow Other Workshop Consumables to qualify for Fast Mover classification
                    </label>

                    {consumablesEnabled && (
                      <div className="pl-6">
                        <label htmlFor="fm-consumables-threshold" className="block text-xs font-medium text-text mb-1">
                          Workshop Consumables Threshold (Strict &gt;)
                        </label>
                        <input
                          id="fm-consumables-threshold"
                          type="number"
                          min={0}
                          step="0.5"
                          value={consumablesThreshold}
                          onChange={(e) => setConsumablesThreshold(Number(e.target.value))}
                          className="w-48 px-3 py-1.5 bg-surface-2 border border-line rounded-md text-sm font-mono text-text tabular-nums"
                        />
                      </div>
                    )}

                    <label htmlFor="fm-unclassified-enabled" className="flex items-center gap-2.5 text-sm text-text cursor-pointer">
                      <input
                        id="fm-unclassified-enabled"
                        type="checkbox"
                        checked={unclassifiedEnabled}
                        onChange={(e) => setUnclassifiedEnabled(e.target.checked)}
                        className="accent-brand-600"
                      />
                      Allow Unclassified stock items to qualify (uses fittings/components threshold)
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
                    <button
                      type="button"
                      disabled={syncingCategories}
                      onClick={() => void handleSyncCategories()}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingCategories ? 'animate-spin' : ''}`} />
                      {syncingCategories ? 'Syncing...' : 'Sync Product Categories to Firestore'}
                    </button>

                    <button
                      type="submit"
                      disabled={savingFastMovers}
                      className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
                    >
                      {savingFastMovers ? 'Recalculating...' : 'Save Rules & Recalculate Stock'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'settings' && (
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <label htmlFor="app-catalogue-name" className="block text-xs font-medium text-text mb-1.5">
                      Catalogue display name
                    </label>
                    <input
                      id="app-catalogue-name"
                      type="text"
                      maxLength={120}
                      value={catalogueName}
                      onChange={(e) => setCatalogueName(e.target.value)}
                      className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="app-default-page-size" className="block text-xs font-medium text-text mb-1.5">
                      Default catalogue page size
                    </label>
                    <select
                      id="app-default-page-size"
                      value={defaultPageSize}
                      onChange={(e) => setDefaultPageSize(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-400"
                    >
                      <option value={25}>25 rows per page</option>
                      <option value={50}>50 rows per page</option>
                      <option value={100}>100 rows per page</option>
                    </select>
                  </div>

                  <label htmlFor="app-ai-fallback" className="flex items-center gap-2.5 text-sm text-text cursor-pointer">
                    <input
                      id="app-ai-fallback"
                      type="checkbox"
                      checked={enableAiPatternFallback}
                      onChange={(e) => setEnableAiPatternFallback(e.target.checked)}
                      className="accent-brand-600"
                    />
                    Enable AI pattern-based interpretation when exact catalogue match is absent
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
                    <button
                      type="button"
                      disabled={syncingGuides}
                      onClick={handleSyncGuides}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingGuides ? 'animate-spin' : ''}`} />
                      {syncingGuides ? 'Syncing...' : 'Sync verified Reference Guides to Firestore'}
                    </button>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
                    >
                      {savingSettings ? 'Saving...' : 'Save Settings'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'backend' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-text">
                      <Server className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>Server Runtime &amp; Core Security Architecture</span>
                    </div>
                    <button
                      type="button"
                      disabled={loadingSystem}
                      onClick={() => void loadSystemOverview()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingSystem ? 'animate-spin' : ''}`} />
                      Refresh Diagnostics
                    </button>
                  </div>

                  {loadingSystem && !systemOverview ? (
                    <div className="space-y-4" aria-hidden="true">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <div key={`sys-skel-${i}`} className="p-3 bg-surface-0 border border-line rounded-md">
                            <div className="h-3 w-16 bg-surface-2 rounded animate-pulse" />
                            <div className="h-4 w-24 bg-surface-2 rounded animate-pulse mt-2" />
                          </div>
                        ))}
                      </div>
                      <div className="h-32 bg-surface-0 border border-line rounded-md animate-pulse" />
                    </div>
                  ) : !systemOverview ? (
                    <div className="p-6 bg-surface-0 border border-line rounded-md text-center space-y-2">
                      <p className="text-sm text-text-muted">
                        System runtime diagnostics have not loaded yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => void loadSystemOverview()}
                        className="px-3.5 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
                      >
                        Load Diagnostics
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                        <div className="p-3 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Node Runtime</div>
                          <div className="mt-1 font-mono text-text">
                            {systemOverview.runtime.nodeVersion}
                          </div>
                        </div>
                        <div className="p-3 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Environment</div>
                          <div className="mt-1 font-mono text-text">
                            {systemOverview.runtime.environment} :{systemOverview.runtime.port}
                          </div>
                        </div>
                        <div className="p-3 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Gemini API</div>
                          <div
                            className={`mt-1 inline-flex items-center gap-1 font-medium ${
                              systemOverview.geminiConfigured
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {systemOverview.geminiConfigured ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{systemOverview.geminiConfigured ? 'Configured (Server)' : 'Missing Key'}</span>
                          </div>
                        </div>
                        <div className="p-3 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Firebase Project</div>
                          <div
                            className="mt-1 font-mono text-text truncate"
                            title={systemOverview.firebase.projectId}
                          >
                            {systemOverview.firebase.projectId}
                          </div>
                        </div>
                        <div className="p-3 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Verified Session</div>
                          <div
                            className="mt-1 font-mono text-amber-700 dark:text-amber-300 truncate"
                            title={systemOverview.verifiedEmail}
                          >
                            {systemOverview.verifiedEmail}
                          </div>
                        </div>
                      </div>

                      {/* Registered Express API Endpoints */}
                      <div className="border border-line rounded-md overflow-hidden">
                        <div className="px-3.5 py-2 bg-surface-2 border-b border-line text-xs font-medium text-text">
                          Registered API Routes &amp; Access Controls
                        </div>
                        <div className="divide-y divide-line text-xs">
                          {systemOverview.registeredEndpoints.map((ep) => (
                            <div
                              key={`${ep.method}-${ep.path}`}
                              className="px-3.5 py-2 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 font-mono">
                                <span className="text-brand-700 dark:text-brand-400 font-semibold w-10">{ep.method}</span>
                                <span className="text-text">{ep.path}</span>
                              </div>
                              <span className="text-text-muted">{ep.access}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <div className="shrink-0 flex items-center justify-end px-4 sm:px-6 py-3 border-t border-line bg-surface-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 px-4 py-1.5 text-sm font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
