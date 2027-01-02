import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import {
  FittingInput,
  FittingRecord,
  FlaggedItemRecord,
  FlaggedItemSeverity,
  FlaggedItemStatus,
  FlaggedItemType,
  HazmatStockRecord,
  StockItemRecord,
} from '../../types/fitting';
import {
  deleteFlaggedItem,
  fetchFlaggedItems,
  logFlaggedItem,
  updateFlaggedItem,
} from '../../lib/firestoreService';
import {
  createCatalogueDecoderIndex,
  decodeSingleCodeFast,
} from '../../lib/decodingEngine';

interface FlaggedItemsLogPanelProps {
  isMainAdmin: boolean;
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  stockItems: StockItemRecord[];
  onOpenAddFitting?: (prefill?: Partial<FittingInput>) => void;
  onOpenEditFitting?: (rec: FittingRecord) => void;
  onOpenStockItem?: (item: StockItemRecord) => void;
  onFlaggedCountChanged?: (openCount: number) => void;
}

const FLAG_TYPE_LABELS: Record<FlaggedItemType, string> = {
  NOT_FOUND: 'Not Found',
  UNCONFIRMED_PATTERN: 'Pattern Only',
  MISSING_HAZMAT_CODE: 'Missing Hazmat Code',
  THREAD_MISMATCH: 'Thread Mismatch',
  AI_UNCERTAIN: 'AI Uncertain',
  MANUAL_INVESTIGATION: 'Manual Flag',
};

const SOURCE_LABELS: Record<FlaggedItemRecord['source'], string> = {
  SINGLE_DECODE: 'Single Decode',
  ORDER_DECODE: 'Order / AI Decode',
  STOCK_FLAG: 'Stock / Catalogue Gap',
  MANUAL_FLAG: 'Manual Report',
};

function formatLogTimestamp(val: unknown): string {
  if (!val) return 'Just now';
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const sec = Number((val as { seconds?: unknown }).seconds);
    if (Number.isFinite(sec)) {
      return new Date(sec * 1000).toLocaleString([], {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return 'Recorded';
}

function statusBadgeStyle(status: FlaggedItemStatus): string {
  switch (status) {
    case 'OPEN':
      return 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60';
    case 'INVESTIGATING':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-700/60';
    case 'RESOLVED':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60';
    case 'DISMISSED':
      return 'bg-surface-2 text-text-muted border-line';
  }
}

function severityBadgeStyle(sev: FlaggedItemSeverity): string {
  switch (sev) {
    case 'HIGH':
      return 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/50';
    case 'MEDIUM':
      return 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/50';
    case 'LOW':
      return 'text-text-muted bg-surface-2 border-line';
  }
}

export const FlaggedItemsLogPanel: React.FC<FlaggedItemsLogPanelProps> = ({
  isMainAdmin,
  catalogue,
  hazmatStock,
  stockItems,
  onOpenAddFitting,
  onOpenEditFitting,
  onOpenStockItem,
  onFlaggedCountChanged,
}) => {
  const [subView, setSubView] = useState<'logs' | 'gaps'>('logs');
  const [logs, setLogs] = useState<FlaggedItemRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FlaggedItemStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | FlaggedItemType>('ALL');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<FlaggedItemStatus>('OPEN');
  const [editSeverity, setEditSeverity] = useState<FlaggedItemSeverity>('MEDIUM');
  const [editResolvedHazmat, setEditResolvedHazmat] = useState('');
  const [editResolvedCatalogue, setEditResolvedCatalogue] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [promotingGapKey, setPromotingGapKey] = useState<string | null>(null);

  const decoderIndex = useMemo(
    () => createCatalogueDecoderIndex(catalogue, hazmatStock, [], stockItems),
    [catalogue, hazmatStock, stockItems]
  );

  const loadLogs = useCallback(async () => {
    if (!isMainAdmin) return;
    setLoadingLogs(true);
    setError(null);
    try {
      const rows = await fetchFlaggedItems(200);
      setLogs(rows);
      const openCnt = rows.filter(
        (r) => r.status === 'OPEN' || r.status === 'INVESTIGATING'
      ).length;
      onFlaggedCountChanged?.(openCnt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load flagged items log.');
    } finally {
      setLoadingLogs(false);
    }
  }, [isMainAdmin, onFlaggedCountChanged]);

  useEffect(() => {
    if (isMainAdmin) {
      void loadLogs();
    }
  }, [isMainAdmin, loadLogs]);

  const selectedLog = useMemo(
    () => logs.find((l) => l.id === selectedId) ?? null,
    [logs, selectedId]
  );

  useEffect(() => {
    if (!selectedLog) return;
    setEditStatus(selectedLog.status);
    setEditSeverity(selectedLog.severity);
    setEditResolvedHazmat(selectedLog.resolvedHazmatCode || selectedLog.suggestedHazmatCode || '');
    setEditResolvedCatalogue(
      selectedLog.resolvedCatalogueCode || selectedLog.normalizedCode || ''
    );
    setEditNotes(selectedLog.investigationNotes || '');
    setConfirmDeleteId(null);
  }, [selectedLog]);

  // Live investigation cross-reference lookup for the currently selected flagged item
  const investigationLookup = useMemo(() => {
    if (!selectedLog) return null;
    const probe = (
      selectedLog.normalizedCode ||
      selectedLog.rawInput ||
      selectedLog.suggestedHazmatCode
    ).trim();
    if (!probe) return null;
    const decoded = decodeSingleCodeFast(probe, decoderIndex, true);
    const linkedRecord = selectedLog.matchedFittingId
      ? catalogue.find((f) => f.id === selectedLog.matchedFittingId)
      : decoded.exactMatch;
    return {
      decoded,
      linkedRecord,
    };
  }, [selectedLog, decoderIndex, catalogue]);

  // Live in-memory gaps derived from already-loaded ERP stockItems and catalogue (0 Firestore reads)
  const liveGaps = useMemo(() => {
    const stockReviewGaps = stockItems
      .filter((s) => s.requiresReview || s.mainCategory === 'Unclassified')
      .map((s) => ({
        key: `stk_${s.id}`,
        kind: 'STOCK_REVIEW' as const,
        code: s.itemCode,
        secondaryCode: s.supplierItemCode || s.apn || s.jachrisCode || '',
        description: s.description,
        reason: s.reviewReason || `Main category: ${s.mainCategory}`,
        stockItem: s,
        fitting: undefined as FittingRecord | undefined,
      }));

    const catalogueMissingHazmat = catalogue
      .filter((f) => !f.isSample && !f.supplierItemCode?.trim())
      .map((f) => ({
        key: `fit_${f.id}`,
        kind: 'MISSING_HAZMAT' as const,
        code: f.jachrisCode || f.regularCode || f.gatesCode || f.stockItemCode || f.id,
        secondaryCode: f.regularCode || f.gatesCode || '',
        description: f.description,
        reason: 'Catalogue record has no Hazmat supplier code linked.',
        stockItem: undefined as StockItemRecord | undefined,
        fitting: f,
      }));

    return [...stockReviewGaps, ...catalogueMissingHazmat];
  }, [stockItems, catalogue]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && item.flagType !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        item.rawInput,
        item.normalizedCode,
        item.reason,
        item.detectedSummary,
        item.suggestedHazmatCode,
        item.resolvedHazmatCode,
        item.resolvedCatalogueCode,
        item.investigationNotes,
        item.reportedByEmail,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [logs, searchQuery, statusFilter, typeFilter]);

  const filteredGaps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return liveGaps.slice(0, 120);
    return liveGaps
      .filter((g) =>
        `${g.code} ${g.secondaryCode} ${g.description} ${g.reason}`.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [liveGaps, searchQuery]);

  const kpis = useMemo(() => {
    let open = 0;
    let investigating = 0;
    let resolved = 0;
    for (const r of logs) {
      if (r.status === 'OPEN') open++;
      else if (r.status === 'INVESTIGATING') investigating++;
      else resolved++;
    }
    return {
      open,
      investigating,
      resolved,
      liveGapCount: liveGaps.length,
    };
  }, [logs, liveGaps.length]);

  if (!isMainAdmin) {
    return null;
  }

  const handleSaveInvestigation = async (overrideStatus?: FlaggedItemStatus) => {
    if (!selectedLog) return;
    setSavingEdit(true);
    setError(null);
    setFeedback(null);
    const nextStatus = overrideStatus ?? editStatus;
    try {
      const updated = await updateFlaggedItem(selectedLog.id, {
        status: nextStatus,
        severity: editSeverity,
        resolvedHazmatCode: editResolvedHazmat,
        resolvedCatalogueCode: editResolvedCatalogue,
        investigationNotes: editNotes,
      });
      setLogs((prev) => {
        const next = prev.map((l) => (l.id === updated.id ? updated : l));
        onFlaggedCountChanged?.(
          next.filter((r) => r.status === 'OPEN' || r.status === 'INVESTIGATING').length
        );
        return next;
      });
      setEditStatus(updated.status);
      setFeedback(`Saved investigation for "${updated.normalizedCode || updated.rawInput}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update flagged item.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    setDeletingId(id);
    setError(null);
    setFeedback(null);
    try {
      await deleteFlaggedItem(id);
      setLogs((prev) => {
        const next = prev.filter((l) => l.id !== id);
        onFlaggedCountChanged?.(
          next.filter((r) => r.status === 'OPEN' || r.status === 'INVESTIGATING').length
        );
        return next;
      });
      if (selectedId === id) setSelectedId(null);
      setConfirmDeleteId(null);
      setFeedback('Flagged log entry deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete flagged log.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogLiveGap = async (gap: (typeof liveGaps)[number]) => {
    setPromotingGapKey(gap.key);
    setError(null);
    try {
      await logFlaggedItem(
        {
          rawInput: `${gap.code}${gap.description ? ` — ${gap.description}` : ''}`,
          normalizedCode: gap.code.toUpperCase(),
          source: 'STOCK_FLAG',
          flagType: gap.kind === 'MISSING_HAZMAT' ? 'MISSING_HAZMAT_CODE' : 'UNCONFIRMED_PATTERN',
          severity: 'MEDIUM',
          reason: gap.reason,
          detectedSummary: gap.description || '',
          suggestedHazmatCode: gap.secondaryCode || '',
          matchedFittingId: gap.fitting?.id || gap.stockItem?.fittingId || '',
        },
        { skipSessionDedup: true }
      );
      await loadLogs();
      setFeedback(`Logged "${gap.code}" into Flagged Log Bank.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log gap entry.');
    } finally {
      setPromotingGapKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-text flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Flagged Items Investigation Log Bank</span>
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            Main Admin exclusive investigation queue for unresolved codes, pattern-only decodes, thread mismatches, and stock/catalogue gaps.
          </p>
        </div>

        <button
          type="button"
          disabled={loadingLogs}
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
          Refresh Log Bank
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-xs text-red-800 dark:text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 bg-surface-0 border border-line rounded-md">
          <div className="text-xs text-text-muted">Open Flags</div>
          <div className="mt-1 text-xl font-mono font-semibold text-red-700 dark:text-red-300 tabular-nums">
            {kpis.open}
          </div>
        </div>
        <div className="p-3 bg-surface-0 border border-line rounded-md">
          <div className="text-xs text-text-muted">Investigating</div>
          <div className="mt-1 text-xl font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
            {kpis.investigating}
          </div>
        </div>
        <div className="p-3 bg-surface-0 border border-line rounded-md">
          <div className="text-xs text-text-muted">Resolved / Dismissed</div>
          <div className="mt-1 text-xl font-mono font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {kpis.resolved}
          </div>
        </div>
        <div className="p-3 bg-surface-0 border border-line rounded-md">
          <div className="text-xs text-text-muted">Live Stock &amp; Catalogue Gaps</div>
          <div className="mt-1 text-xl font-mono font-semibold text-brand-700 dark:text-brand-300 tabular-nums">
            {kpis.liveGapCount}
          </div>
        </div>
      </div>

      {/* Sub-view switcher & Filters */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pt-1">
        <div className="inline-flex items-center gap-1 p-1 bg-surface-0 border border-line rounded-md self-start">
          <button
            type="button"
            onClick={() => setSubView('logs')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              subView === 'logs'
                ? 'bg-surface-2 text-text border border-line'
                : 'text-text-muted hover:text-text border border-transparent'
            }`}
          >
            Logged Events ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('gaps')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              subView === 'gaps'
                ? 'bg-surface-2 text-text border border-line'
                : 'text-text-muted hover:text-text border border-transparent'
            }`}
          >
            Live Catalogue &amp; Stock Gaps ({liveGaps.length})
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-2 flex-1 md:justify-end">
          <div className="min-w-[200px] flex-1 md:max-w-xs">
            <label htmlFor="flagged-search" className="block text-xs text-text-muted mb-1">
              Search queue
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="flagged-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Code, reason, reporter..."
                className="w-full pl-8 pr-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400"
              />
            </div>
          </div>

          {subView === 'logs' && (
            <>
              <div>
                <label htmlFor="flagged-status-filter" className="block text-xs text-text-muted mb-1">
                  Status
                </label>
                <select
                  id="flagged-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | FlaggedItemStatus)}
                  className="px-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs text-text focus:outline-none focus:border-brand-400 cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="OPEN">Open</option>
                  <option value="INVESTIGATING">Investigating</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="DISMISSED">Dismissed</option>
                </select>
              </div>

              <div>
                <label htmlFor="flagged-type-filter" className="block text-xs text-text-muted mb-1">
                  Flag type
                </label>
                <select
                  id="flagged-type-filter"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'ALL' | FlaggedItemType)}
                  className="px-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs text-text focus:outline-none focus:border-brand-400 cursor-pointer"
                >
                  <option value="ALL">All Types</option>
                  <option value="NOT_FOUND">Not Found</option>
                  <option value="UNCONFIRMED_PATTERN">Pattern Only</option>
                  <option value="MISSING_HAZMAT_CODE">Missing Hazmat Code</option>
                  <option value="THREAD_MISMATCH">Thread Mismatch</option>
                  <option value="AI_UNCERTAIN">AI Uncertain</option>
                  <option value="MANUAL_INVESTIGATION">Manual Flag</option>
                </select>
              </div>
            </>
          )}
        </div>
      </div>

      {subView === 'logs' ? (
        <div className="space-y-3">
          {loadingLogs && logs.length === 0 ? (
            <div className="space-y-2" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={`flagged-skel-${idx}`}
                  className="p-4 bg-surface-0 border border-line rounded-md space-y-2"
                >
                  <div className="h-4 w-44 bg-surface-2 rounded animate-pulse" />
                  <div className="h-4 w-64 bg-surface-2 rounded animate-pulse" />
                  <div className="h-3 w-80 bg-surface-2/70 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-6 bg-surface-0 border border-line rounded-md text-center space-y-1.5">
              <div className="text-sm font-medium text-text">No flagged items match this filter</div>
              <p className="text-xs text-text-muted">
                Unresolved decodes, thread verification alerts, AI uncertainties, and manually flagged items are automatically logged here for investigation.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredLogs.map((item) => {
                const isSelected = selectedId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`bg-surface-0 border rounded-md transition-colors ${
                      isSelected ? 'border-brand-600/70 dark:border-brand-400/70' : 'border-line hover:border-text-muted/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(isSelected ? null : item.id)}
                      className="w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium border rounded ${statusBadgeStyle(
                              item.status
                            )}`}
                          >
                            {item.status === 'RESOLVED' ? (
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>{item.status}</span>
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-xs font-medium border rounded ${severityBadgeStyle(
                              item.severity
                            )}`}
                          >
                            {item.severity}
                          </span>
                          <span className="text-xs text-brand-700 dark:text-brand-300 font-medium">
                            {FLAG_TYPE_LABELS[item.flagType]}
                          </span>
                          <span className="text-xs text-text-muted">·</span>
                          <span className="text-xs text-text-muted">
                            {SOURCE_LABELS[item.source]}
                          </span>
                        </div>
                        <div className="font-mono text-sm text-text break-all">
                          {item.rawInput}
                        </div>
                        <div className="text-xs text-text-muted">{item.reason}</div>
                      </div>

                      <div className="shrink-0 flex sm:flex-col items-start sm:items-end gap-1 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {formatLogTimestamp(item.createdAt)}
                        </span>
                        {item.reportedByEmail && (
                          <span className="font-mono text-xs text-text-muted">
                            {item.reportedByEmail}
                          </span>
                        )}
                        {item.resolvedHazmatCode && (
                          <span className="font-mono text-xs text-emerald-700 dark:text-emerald-300">
                            Resolved: {item.resolvedHazmatCode}
                          </span>
                        )}
                      </div>
                    </button>

                    {isSelected && (
                      <div className="px-4 pb-4 pt-3 border-t border-line space-y-4 bg-surface-1">
                        {/* Automatic In-Memory Cross-Reference Probe */}
                        {investigationLookup && (
                          <div className="p-3 bg-surface-0 border border-line rounded-md space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-text uppercase tracking-wider">
                                Live Cross-Reference Investigation
                              </span>
                              <span className="text-xs font-mono text-brand-700 dark:text-brand-300">
                                {investigationLookup.decoded.matchType} · Confidence:{' '}
                                {investigationLookup.decoded.confidence}
                              </span>
                            </div>

                            {investigationLookup.decoded.patternInterpretation && (
                              <div className="text-xs text-text-muted space-y-1">
                                {investigationLookup.decoded.patternInterpretation
                                  .classificationSummary && (
                                  <div className="font-medium text-text">
                                    {
                                      investigationLookup.decoded.patternInterpretation
                                        .classificationSummary
                                    }
                                  </div>
                                )}
                                <div className="text-text-muted">
                                  {investigationLookup.decoded.patternInterpretation.reasoning}
                                </div>
                              </div>
                            )}

                            {investigationLookup.decoded.hazmatStockMatches &&
                              investigationLookup.decoded.hazmatStockMatches.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="text-xs font-medium text-brand-700 dark:text-brand-300">
                                    Matching Stock Candidates:
                                  </div>
                                  <div className="space-y-1">
                                    {investigationLookup.decoded.hazmatStockMatches
                                      .slice(0, 4)
                                      .map((st) => (
                                        <div
                                          key={st.id}
                                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-surface-1 border border-line rounded text-xs"
                                        >
                                          <div className="min-w-0">
                                            <span className="font-mono text-brand-700 dark:text-brand-300 font-medium">
                                              {st.hazmatCode || st.stockCode}
                                            </span>
                                            {st.customerStockCode && (
                                              <span className="font-mono text-text ml-2">
                                                ({st.customerStockCode})
                                              </span>
                                            )}
                                            <span className="text-text-muted ml-2">
                                              {st.itemDescription}
                                            </span>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditResolvedHazmat(st.hazmatCode || st.stockCode);
                                              if (st.customerStockCode) {
                                                setEditResolvedCatalogue(st.customerStockCode);
                                              }
                                            }}
                                            className="text-xs text-brand-700 dark:text-brand-400 hover:underline cursor-pointer shrink-0"
                                          >
                                            Apply Code
                                          </button>
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              )}

                            {(investigationLookup.linkedRecord ||
                              investigationLookup.decoded.partialMatches.length > 0) && (
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="text-text-muted">Catalogue match:</span>
                                {[
                                  ...(investigationLookup.linkedRecord
                                    ? [investigationLookup.linkedRecord]
                                    : []),
                                  ...investigationLookup.decoded.partialMatches.slice(0, 2),
                                ].map((rec) => (
                                  <button
                                    key={rec.id}
                                    type="button"
                                    onClick={() => {
                                      if (rec.supplierItemCode) {
                                        setEditResolvedHazmat(rec.supplierItemCode);
                                      }
                                      const c =
                                        rec.jachrisCode || rec.regularCode || rec.gatesCode;
                                      if (c) setEditResolvedCatalogue(c);
                                    }}
                                    className="px-2 py-0.5 font-mono bg-surface-2 border border-line hover:border-brand-400/60 rounded text-text cursor-pointer"
                                    title={rec.description}
                                  >
                                    {rec.jachrisCode || rec.regularCode || rec.gatesCode}{' '}
                                    {rec.supplierItemCode ? `→ ${rec.supplierItemCode}` : '(No Supplier Code)'}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Editable Investigation Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label
                              htmlFor={`inv-status-${item.id}`}
                              className="block text-xs font-medium text-text-muted mb-1"
                            >
                              Investigation Status
                            </label>
                            <select
                              id={`inv-status-${item.id}`}
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value as FlaggedItemStatus)}
                              className="w-full px-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs text-text focus:outline-none focus:border-brand-400 cursor-pointer"
                            >
                              <option value="OPEN">OPEN</option>
                              <option value="INVESTIGATING">INVESTIGATING</option>
                              <option value="RESOLVED">RESOLVED</option>
                              <option value="DISMISSED">DISMISSED</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`inv-severity-${item.id}`}
                              className="block text-xs font-medium text-text-muted mb-1"
                            >
                              Severity
                            </label>
                            <select
                              id={`inv-severity-${item.id}`}
                              value={editSeverity}
                              onChange={(e) =>
                                setEditSeverity(e.target.value as FlaggedItemSeverity)
                              }
                              className="w-full px-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs text-text focus:outline-none focus:border-brand-400 cursor-pointer"
                            >
                              <option value="HIGH">HIGH</option>
                              <option value="MEDIUM">MEDIUM</option>
                              <option value="LOW">LOW</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`inv-hazmat-${item.id}`}
                              className="block text-xs font-medium text-text-muted mb-1"
                            >
                              Resolved Supplier Code
                            </label>
                            <input
                              id={`inv-hazmat-${item.id}`}
                              type="text"
                              maxLength={120}
                              value={editResolvedHazmat}
                              onChange={(e) => setEditResolvedHazmat(e.target.value)}
                              placeholder="e.g. D220000-32NS"
                              className="w-full px-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs font-mono text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`inv-catalogue-${item.id}`}
                              className="block text-xs font-medium text-text-muted mb-1"
                            >
                              Resolved Item / Catalogue Code
                            </label>
                            <input
                              id={`inv-catalogue-${item.id}`}
                              type="text"
                              maxLength={120}
                              value={editResolvedCatalogue}
                              onChange={(e) => setEditResolvedCatalogue(e.target.value)}
                              placeholder="e.g. 32GSP1F-2"
                              className="w-full px-2.5 py-1.5 bg-surface-2 border border-line rounded-md text-xs font-mono text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`inv-notes-${item.id}`}
                            className="block text-xs font-medium text-text-muted mb-1"
                          >
                            Investigation Notes
                          </label>
                          <textarea
                            id={`inv-notes-${item.id}`}
                            rows={2}
                            maxLength={1500}
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Record root cause, supplier confirmation, typo correction, or follow-up decision..."
                            className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-xs text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                          <div className="flex flex-wrap items-center gap-2">
                            {confirmDeleteId === item.id ? (
                              <div className="inline-flex items-center gap-1.5 p-1 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-md">
                                <button
                                  type="button"
                                  disabled={deletingId === item.id}
                                  onClick={() => void handleDeleteLog(item.id)}
                                  className="px-2.5 py-1 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded cursor-pointer disabled:opacity-50"
                                >
                                  {deletingId === item.id ? 'Deleting...' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-xs text-text-muted hover:text-text cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 bg-surface-2 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Log
                              </button>
                            )}

                            {investigationLookup?.linkedRecord && onOpenEditFitting ? (
                              <button
                                type="button"
                                onClick={() => onOpenEditFitting(investigationLookup.linkedRecord!)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-brand-700 dark:text-brand-300 border border-line rounded-md cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Edit Linked Catalogue Record
                              </button>
                            ) : (
                              onOpenAddFitting && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenAddFitting({
                                      jachrisCode:
                                        editResolvedCatalogue ||
                                        item.normalizedCode ||
                                        item.rawInput.slice(0, 60),
                                      supplierItemCode:
                                        editResolvedHazmat || item.suggestedHazmatCode || '',
                                      description:
                                        investigationLookup?.decoded.hazmatStockMatches?.[0]
                                          ?.itemDescription ||
                                        item.detectedSummary ||
                                        '',
                                      category:
                                        investigationLookup?.decoded.patternInterpretation
                                          ?.recommendedCategory || 'Adapter / plug',
                                      size:
                                        investigationLookup?.decoded.patternInterpretation
                                          ?.detectedSize || '',
                                      angle:
                                        investigationLookup?.decoded.patternInterpretation
                                          ?.detectedAngle || 'Straight',
                                      threadType:
                                        investigationLookup?.decoded.patternInterpretation
                                          ?.detectedStandard || '',
                                      connectionType:
                                        investigationLookup?.decoded.patternInterpretation
                                          ?.detectedConnectionType || '',
                                      technicalNotes: `Added from Main Admin Flagged Log Bank (${item.rawInput.slice(0, 120)}).`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-brand-700 dark:text-brand-300 border border-line rounded-md cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Add to Catalogue
                                </button>
                              )
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {editStatus !== 'RESOLVED' && (
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => void handleSaveInvestigation('RESOLVED')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 rounded-md cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Mark Resolved
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveInvestigation()}
                              className="px-3.5 py-1.5 text-xs font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer disabled:opacity-50"
                            >
                              {savingEdit ? 'Saving...' : 'Save Investigation'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="text-xs text-text-muted">
            Showing up to {filteredGaps.length} of {liveGaps.length} derived ERP stock items needing review and catalogue records missing Supplier codes. Log any item into the investigation bank to track resolution.
          </div>
          {filteredGaps.length === 0 ? (
            <div className="p-6 bg-surface-0 border border-line rounded-md text-center text-sm text-text-muted">
              No stock review flags or missing supplier links found for this search.
            </div>
          ) : (
            <div className="border border-line rounded-md overflow-hidden">
              <div className="max-h-[420px] overflow-y-auto overflow-x-auto">
                <table className="w-max min-w-full text-left text-xs">
                  <thead className="bg-surface-2 text-text-muted border-b border-line sticky top-0 z-10">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Source</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Code</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Description</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Flag Reason</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-surface-0">
                    {filteredGaps.map((gap) => (
                      <tr key={gap.key} className="hover:bg-surface-2/60">
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border text-xs font-medium ${
                              gap.kind === 'STOCK_REVIEW'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                                : 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800/50'
                            }`}
                          >
                            {gap.kind === 'STOCK_REVIEW' ? 'ERP Stock Review' : 'No Supplier Code'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-text whitespace-nowrap">
                          {gap.code}
                        </td>
                        <td className="px-3.5 py-2.5 text-text max-w-[260px] truncate">
                          {gap.description || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-text-muted max-w-[260px] truncate">
                          {gap.reason}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap text-right space-x-2">
                          {gap.stockItem && onOpenStockItem && (
                            <button
                              type="button"
                              onClick={() => onOpenStockItem(gap.stockItem!)}
                              className="text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                            >
                              Inspect Stock
                            </button>
                          )}
                          {gap.fitting && onOpenEditFitting && (
                            <button
                              type="button"
                              onClick={() => onOpenEditFitting(gap.fitting!)}
                              className="text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                            >
                              Edit Fitting
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={promotingGapKey === gap.key}
                            onClick={() => void handleLogLiveGap(gap)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-surface-2 hover:bg-line text-amber-800 dark:text-amber-300 border border-line rounded cursor-pointer disabled:opacity-50"
                          >
                            <Layers className="w-3 h-3" />
                            {promotingGapKey === gap.key ? 'Logging...' : 'Log Investigation'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
