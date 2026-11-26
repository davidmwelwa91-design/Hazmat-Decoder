import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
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
import { FastMoverSettings, StockItemRecord, UserProfile, UserRole } from '../types/fitting';

interface AdminPanelModalProps {
  isOpen: boolean;
  isMainAdmin: boolean;
  currentUid: string;
  stockItems: StockItemRecord[];
  fastMoverSettings: FastMoverSettings;
  onClose: () => void;
  onSettingsUpdated: () => Promise<void>;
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
  coreFiles: string[];
}

interface SystemFileResponse {
  fileName: string;
  content: string;
  lineCount: number;
  byteSize: number;
}

const ROLE_OPTIONS: UserRole[] = ['main_admin', 'admin', 'user'];

function getRoleBadgeClass(role: UserRole): string {
  switch (role) {
    case 'main_admin':
      return 'text-amber-300 font-semibold';
    case 'admin':
      return 'text-blue-400 font-medium';
    default:
      return 'text-slate-300';
  }
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  isMainAdmin,
  currentUid,
  stockItems,
  fastMoverSettings,
  onClose,
  onSettingsUpdated,
}) => {
  const [tab, setTab] = useState<'users' | 'fast-movers' | 'settings' | 'backend'>('users');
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
  const [selectedFile, setSelectedFile] = useState<string>('server.ts');
  const [fileData, setFileData] = useState<SystemFileResponse | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);

  useEffect(() => {
    setHoseThreshold(fastMoverSettings.hoseThreshold);
    setFittingThreshold(fastMoverSettings.fittingComponentThreshold);
    setConsumablesThreshold(fastMoverSettings.consumablesThreshold);
    setConsumablesEnabled(fastMoverSettings.consumablesEnabled);
    setUnclassifiedEnabled(fastMoverSettings.unclassifiedEnabled);
  }, [fastMoverSettings]);

  const loadBackendFile = useCallback(async (fileName: string) => {
    setSelectedFile(fileName);
    setLoadingFile(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication token unavailable.');
      const res = await fetch(`/api/system-file?name=${encodeURIComponent(fileName)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await parseApiJsonResponse<SystemFileResponse>(res, '/api/system-file');
      setFileData(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read backend file.');
    } finally {
      setLoadingFile(false);
    }
  }, []);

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
      const initialFile = parsed.coreFiles[0] || 'server.ts';
      await loadBackendFile(initialFile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load backend diagnostics.');
    } finally {
      setLoadingSystem(false);
    }
  }, [isMainAdmin, loadBackendFile]);

  useEffect(() => {
    if (!isOpen || !isMainAdmin) return;
    setError(null);
    setStatusMessage(null);
    const load = async () => {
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
    };
    void load();
  }, [isOpen, isMainAdmin]);

  useEffect(() => {
    if (isOpen && isMainAdmin && tab === 'backend' && !systemOverview && !loadingSystem) {
      void loadSystemOverview();
    }
  }, [isOpen, isMainAdmin, tab, systemOverview, loadingSystem, loadSystemOverview]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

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

  const handleCopySource = () => {
    if (!fileData?.content) return;
    navigator.clipboard.writeText(fileData.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-4xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222834]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-white">Administration &amp; Access Control</h2>
              <p className="text-sm text-slate-400">
                Main Admin workspace for role permissions, Fast Mover rules, system configuration, and backend diagnostics.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isMainAdmin ? (
          <div className="p-6 sm:p-8 flex flex-col items-center text-center space-y-3">
            <div className="w-11 h-11 rounded-lg bg-amber-950/50 border border-amber-800/60 flex items-center justify-center">
              <Lock className="w-5 h-5 text-amber-400" />
            </div>
            <h3 className="text-lg font-semibold text-white">Main Admin Access Required</h3>
            <p className="text-sm text-slate-400 max-w-md">
              Managing user roles, Fast Mover rules, application settings, and backend code inspection is restricted to Main Admin accounts.
            </p>
          </div>
        ) : (
          <>
            <div className="shrink-0 px-4 sm:px-6 pt-3 flex items-center gap-2 border-b border-[#222834] overflow-x-auto">
              <button
                type="button"
                onClick={() => setTab('users')}
                className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'users'
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="w-4 h-4" />
                Users &amp; Roles ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('fast-movers')}
                className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'fast-movers'
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Flame className="w-4 h-4" />
                Fast Mover Rules
              </button>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'settings'
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Application Settings
              </button>
              <button
                type="button"
                onClick={() => setTab('backend')}
                className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'backend'
                    ? 'border-amber-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Code2 className="w-4 h-4" />
                Backend &amp; System
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-4">
              {error && (
                <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {statusMessage && (
                <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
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
                        className="p-3 bg-[#090B0F] border border-[#222834] rounded-md space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-sm ${getRoleBadgeClass(roleKey)}`}>
                            {ROLE_LABELS[roleKey]}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-slate-400">
                            {roleCounts[roleKey]} {roleCounts[roleKey] === 1 ? 'user' : 'users'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {ROLE_DESCRIPTIONS[roleKey]}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="w-full overflow-x-auto border border-[#222834] rounded-md">
                    <table className="w-max min-w-full text-left text-sm">
                      <thead className="bg-[#0B0E14] text-sm text-slate-400 border-b border-[#222834]">
                        <tr>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">User</th>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">Current Role</th>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">Status</th>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap text-right">
                            Role &amp; Access
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1D2330]">
                        {loadingUsers ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-400">
                              Loading users...
                            </td>
                          </tr>
                        ) : users.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-400">
                              No user profiles registered yet.
                            </td>
                          </tr>
                        ) : (
                          users.map((u) => {
                            const isSelf = u.uid === currentUid;
                            const isBusy = updatingUid === u.uid;
                            return (
                              <tr key={u.uid} className="hover:bg-white/[0.02]">
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <div className="font-medium text-slate-100">
                                    {u.displayName}
                                    {isSelf && (
                                      <span className="ml-2 text-xs text-slate-400">(You)</span>
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-400 font-mono">{u.email}</div>
                                </td>
                                <td className="px-4 py-3 text-sm whitespace-nowrap">
                                  <span className={getRoleBadgeClass(u.role)}>
                                    {getRoleDisplayName(u.role)}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-sm whitespace-nowrap">
                                  <span
                                    className={
                                      u.status === 'active' ? 'text-emerald-400' : 'text-red-400'
                                    }
                                  >
                                    {u.status === 'active' ? 'Active' : 'Disabled'}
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
                                      className="px-2.5 py-1 text-xs bg-[#090B0F] text-slate-200 border border-[#2A3242] rounded focus:outline-none focus:border-blue-500 disabled:opacity-40 cursor-pointer"
                                    >
                                      <option value="main_admin">Main Admin</option>
                                      <option value="admin">Admin</option>
                                      <option value="user">Standard User</option>
                                    </select>
                                    <button
                                      type="button"
                                      disabled={isSelf || isBusy}
                                      onClick={() => void handleStatusToggle(u)}
                                      className="px-2.5 py-1 text-xs bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded disabled:opacity-40 cursor-pointer"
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

              {tab === 'fast-movers' && (
                <form onSubmit={handleSaveFastMoverRules} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Hydraulic Hoses Fast Mover Threshold (Strict &gt;)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={hoseThreshold}
                        onChange={(e) => setHoseThreshold(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                      />
                      <p className="text-xs text-slate-400 mt-1">
                        Default: 20. An item with demand exactly equal to {hoseThreshold} will NOT qualify.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Fittings &amp; Components Threshold (Strict &gt;)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={fittingThreshold}
                        onChange={(e) => setFittingThreshold(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                      />
                      <p className="text-xs text-slate-400 mt-1">
                        Applies to fittings, adapters, couplings, accessories, and components. Default: 15.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 bg-[#090B0F] border border-[#222834] rounded-md space-y-3">
                    <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consumablesEnabled}
                        onChange={(e) => setConsumablesEnabled(e.target.checked)}
                        className="accent-blue-600"
                      />
                      Allow Other Workshop Consumables to qualify for Fast Mover classification
                    </label>

                    {consumablesEnabled && (
                      <div className="pl-6">
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Workshop Consumables Threshold (Strict &gt;)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={consumablesThreshold}
                          onChange={(e) => setConsumablesThreshold(Number(e.target.value))}
                          className="w-48 px-3 py-1.5 bg-[#12161F] border border-[#262D3B] rounded text-sm font-mono text-white"
                        />
                      </div>
                    )}

                    <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={unclassifiedEnabled}
                        onChange={(e) => setUnclassifiedEnabled(e.target.checked)}
                        className="accent-blue-600"
                      />
                      Allow Unclassified stock items to qualify (uses fittings/components threshold)
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#222834]">
                    <button
                      type="button"
                      disabled={syncingCategories}
                      onClick={() => void handleSyncCategories()}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#181D28] hover:bg-[#222938] border border-[#2A3242] rounded-md cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingCategories ? 'animate-spin' : ''}`} />
                      {syncingCategories ? 'Syncing...' : 'Sync Product Categories to Firestore'}
                    </button>

                    <button
                      type="submit"
                      disabled={savingFastMovers}
                      className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                    >
                      {savingFastMovers ? 'Recalculating...' : 'Save Rules & Recalculate Stock'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'settings' && (
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Catalogue display name
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={catalogueName}
                      onChange={(e) => setCatalogueName(e.target.value)}
                      className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Default catalogue page size
                    </label>
                    <select
                      value={defaultPageSize}
                      onChange={(e) => setDefaultPageSize(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white focus:outline-none focus:border-blue-500"
                    >
                      <option value={25}>25 rows per page</option>
                      <option value={50}>50 rows per page</option>
                      <option value={100}>100 rows per page</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableAiPatternFallback}
                      onChange={(e) => setEnableAiPatternFallback(e.target.checked)}
                      className="accent-blue-600"
                    />
                    Enable AI pattern-based interpretation when exact catalogue match is absent
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#222834]">
                    <button
                      type="button"
                      disabled={syncingGuides}
                      onClick={handleSyncGuides}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#181D28] hover:bg-[#222938] border border-[#2A3242] rounded-md cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingGuides ? 'animate-spin' : ''}`} />
                      {syncingGuides ? 'Syncing...' : 'Sync verified Reference Guides to Firestore'}
                    </button>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                    >
                      {savingSettings ? 'Saving...' : 'Save Settings'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'backend' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-slate-300">
                      <Server className="w-4 h-4 text-amber-400" />
                      <span>Server Runtime &amp; Core Security Architecture</span>
                    </div>
                    <button
                      type="button"
                      disabled={loadingSystem}
                      onClick={() => void loadSystemOverview()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingSystem ? 'animate-spin' : ''}`} />
                      Refresh Diagnostics
                    </button>
                  </div>

                  {systemOverview && (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                        <div className="p-3 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Node Runtime</div>
                          <div className="mt-1 font-mono text-white">
                            {systemOverview.runtime.nodeVersion}
                          </div>
                        </div>
                        <div className="p-3 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Environment</div>
                          <div className="mt-1 font-mono text-slate-200">
                            {systemOverview.runtime.environment} :{systemOverview.runtime.port}
                          </div>
                        </div>
                        <div className="p-3 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Gemini API</div>
                          <div
                            className={`mt-1 font-medium ${
                              systemOverview.geminiConfigured ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {systemOverview.geminiConfigured ? 'Configured (Server)' : 'Missing Key'}
                          </div>
                        </div>
                        <div className="p-3 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Firebase Project</div>
                          <div
                            className="mt-1 font-mono text-slate-200 truncate"
                            title={systemOverview.firebase.projectId}
                          >
                            {systemOverview.firebase.projectId}
                          </div>
                        </div>
                        <div className="p-3 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Verified Session</div>
                          <div
                            className="mt-1 font-mono text-amber-300 truncate"
                            title={systemOverview.verifiedEmail}
                          >
                            {systemOverview.verifiedEmail}
                          </div>
                        </div>
                      </div>

                      {/* Registered Express API Endpoints */}
                      <div className="border border-[#222834] rounded-md overflow-hidden">
                        <div className="px-3.5 py-2 bg-[#0B0E14] border-b border-[#222834] text-xs font-medium text-slate-300">
                          Registered Express Backend Routes
                        </div>
                        <div className="divide-y divide-[#1D2330] text-xs">
                          {systemOverview.registeredEndpoints.map((ep) => (
                            <div
                              key={`${ep.method}-${ep.path}`}
                              className="px-3.5 py-2 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 font-mono">
                                <span className="text-blue-400 font-semibold w-10">{ep.method}</span>
                                <span className="text-slate-200">{ep.path}</span>
                              </div>
                              <span className="text-slate-400">{ep.access}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Core Source Inspector */}
                      <div className="border border-[#222834] rounded-md overflow-hidden bg-[#090B0F]">
                        <div className="px-3.5 py-2.5 bg-[#0B0E14] border-b border-[#222834] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {systemOverview.coreFiles.map((file) => (
                              <button
                                key={file}
                                type="button"
                                onClick={() => void loadBackendFile(file)}
                                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                                  selectedFile === file
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-[#12161F] text-slate-300 hover:text-white border border-[#252D3D]'
                                }`}
                              >
                                {file}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            {fileData && (
                              <span className="font-mono tabular-nums">
                                {fileData.lineCount} lines · {(fileData.byteSize / 1024).toFixed(1)} KB
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={!fileData?.content}
                              onClick={handleCopySource}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded cursor-pointer disabled:opacity-40"
                            >
                              {copiedFile ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="max-h-80 overflow-auto p-3.5 font-mono text-xs text-slate-200 leading-relaxed">
                          {loadingFile ? (
                            <div className="text-slate-400 py-8 text-center">Loading source file...</div>
                          ) : fileData ? (
                            <pre className="whitespace-pre">{fileData.content}</pre>
                          ) : (
                            <div className="text-slate-400 py-8 text-center">
                              Select a backend file to inspect.
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <div className="shrink-0 flex items-center justify-end px-4 sm:px-6 py-3 border-t border-[#222834] bg-[#12161F]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-sm font-medium text-slate-300 hover:text-white bg-[#181D28] hover:bg-[#202736] border border-[#2A3242] rounded-md transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
