import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, Shield, Users, X } from 'lucide-react';
import {
  fetchAllUsers,
  fetchAppSettings,
  saveAppSettings,
  syncDefaultThreadGuidesToFirestore,
  updateUserRoleOrStatus,
} from '../lib/firestoreService';
import { UserProfile } from '../types/fitting';

interface AdminPanelModalProps {
  isOpen: boolean;
  currentUid: string;
  onClose: () => void;
  onSettingsUpdated: () => Promise<void>;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  currentUid,
  onClose,
  onSettingsUpdated,
}) => {
  const [tab, setTab] = useState<'users' | 'settings'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [catalogueName, setCatalogueName] = useState('Hazmat Fittings Catalogue');
  const [defaultPageSize, setDefaultPageSize] = useState(25);
  const [enableAiPatternFallback, setEnableAiPatternFallback] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingGuides, setSyncingGuides] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRoleToggle = async (u: UserProfile) => {
    setError(null);
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await updateUserRoleOrStatus(u.uid, { role: nextRole });
      setUsers((prev) => prev.map((item) => (item.uid === u.uid ? { ...item, role: nextRole } : item)));
      setStatusMessage(`Updated ${u.email} role to ${nextRole}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    }
  };

  const handleStatusToggle = async (u: UserProfile) => {
    setError(null);
    const nextStatus = u.status === 'active' ? 'disabled' : 'active';
    try {
      await updateUserRoleOrStatus(u.uid, { status: nextStatus });
      setUsers((prev) =>
        prev.map((item) => (item.uid === u.uid ? { ...item, status: nextStatus } : item))
      );
      setStatusMessage(`Updated ${u.email} status to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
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

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      <div className="w-full max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222834]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-blue-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-white">Administration & Access Control</h2>
              <p className="text-xs text-slate-400">
                Manage user roles, application settings, and Firestore thread reference sync.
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

        <div className="shrink-0 px-4 sm:px-6 pt-3 flex items-center gap-2 border-b border-[#222834] overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'users'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'settings'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Application Settings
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

          {tab === 'users' ? (
            <div className="w-full overflow-x-auto border border-[#222834] rounded-md">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-[#0B0E14] text-xs text-slate-400 border-b border-[#222834]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">User</th>
                    <th className="px-4 py-2.5 font-medium">Role</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2330]">
                  {loadingUsers ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                        Loading users...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                        No user profiles registered yet.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.uid} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">{u.displayName}</div>
                          <div className="text-xs text-slate-400 font-mono">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={u.role === 'admin' ? 'text-blue-400 font-medium' : 'text-slate-300'}>
                            {u.role === 'admin' ? 'Administrator' : 'Standard user'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={u.status === 'active' ? 'text-emerald-400' : 'text-red-400'}>
                            {u.status === 'active' ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            type="button"
                            disabled={u.uid === currentUid}
                            onClick={() => handleRoleToggle(u)}
                            className="px-2.5 py-1 text-xs bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded disabled:opacity-40 cursor-pointer"
                          >
                            {u.role === 'admin' ? 'Make Standard' : 'Make Admin'}
                          </button>
                          <button
                            type="button"
                            disabled={u.uid === currentUid}
                            onClick={() => handleStatusToggle(u)}
                            className="px-2.5 py-1 text-xs bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded disabled:opacity-40 cursor-pointer"
                          >
                            {u.status === 'active' ? 'Disable' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Catalogue display name</label>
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
                  {syncingGuides ? 'Syncing...' : 'Sync verified Thread Guides to Firestore'}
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
        </div>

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
