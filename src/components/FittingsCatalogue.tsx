import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Eye,
  FileSpreadsheet,
  Flame,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { FastMoverSettings, FittingRecord, StockItemRecord } from '../types/fitting';
import { QuoteLineItem } from '../types/quote';
import { BinLabelItem } from '../lib/barcode';
import { CANONICAL_CATEGORIES, inferFittingCategory } from '../lib/fittingClassifier';
import { normalizeBrandName } from '../lib/brandNormalization';
import { analyzeJumpSize } from '../lib/jumpSize';
import { StockItemEditModal } from './StockItemEditModal';
import { ScrollableContainer } from './ScrollableContainer';

interface FittingsCatalogueProps {
  catalogue: FittingRecord[];
  stockItems?: StockItemRecord[];
  fastMoverSettings: FastMoverSettings;
  defaultPageSize: number;
  isAdmin: boolean;
  canViewFastMovers?: boolean;
  loading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onAddFitting: () => void;
  onViewFitting: (record: FittingRecord) => void;
  onEditFitting: (record: FittingRecord) => void;
  onDeleteFitting: (record: FittingRecord) => Promise<void>;
  onOpenImportExport: () => void;
  onStockUpdated: () => Promise<void>;
  selectedStockItemExternally?: StockItemRecord | null;
  onClearExternalStockSelection?: () => void;
  externalSearchQuery?: string | null;
  onClearExternalSearch?: () => void;
  externalScopeTab?: ScopeTab | null;
  onClearExternalScopeTab?: () => void;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
  onPrintLabels?: (items: BinLabelItem[]) => void;
  onOpenBarcodeScan?: () => void;
}

type ScopeTab = 'ALL' | 'FITTINGS' | 'STOCK' | 'NEEDS_REVIEW';
type SortField = 'primaryCode' | 'regularCode' | 'category' | 'size' | 'avgDemand' | 'qtyOnHand';
type StatusFilter =
  | 'ALL'
  | 'FAST MOVER'
  | 'CRITICAL'
  | 'REORDER'
  | 'LOW STOCK'
  | 'ADEQUATE'
  | 'UNCLASSIFIED';

interface UnifiedCatalogueRow {
  rowKey: string;
  primaryCode: string;
  description: string;
  brand: string;
  jachrisCode: string;
  regularCode: string;
  gatesCode: string;
  supplierItemCode: string;
  stockItemCode: string;
  category: string;
  subcategory: string;
  size: string;
  threadType: string;
  technicalNotes: string;
  qtyOnHand: number | null;
  avgMonthlyDemand: number | null;
  fastMoverStatus?: StockItemRecord['fastMoverStatus'];
  stockAlertStatus?: StockItemRecord['stockAlertStatus'];
  requiresReview: boolean;
  reviewReason: string;
  fitting?: FittingRecord;
  stock?: StockItemRecord;
}

const PREFERRED_CATEGORY_ORDER: string[] = [
  'Hose',
  'Hydraulic hoses',
  'Adapter / plug',
  'Hydraulic fittings and adapters',
  'Quick coupler',
  'Hydraulic couplings',
  'Hose ferrule',
  'Hydraulic accessories',
  'Hydraulic components',
  'Other workshop consumables',
  'Unclassified',
  ...CANONICAL_CATEGORIES.filter(
    (c) => c !== 'Hose' && c !== 'Adapter / plug' && c !== 'Quick coupler' && c !== 'Hose ferrule'
  ),
];

function getFittingCategory(f: FittingRecord): string {
  const explicit = f.category?.trim();
  if (explicit) return explicit;
  return inferFittingCategory({
    category: f.category,
    description: f.description,
    threadType: f.threadType,
    connectionType: f.connectionType,
    code: f.jachrisCode || f.regularCode || f.gatesCode || f.supplierItemCode,
  });
}

function getStatusDisplay(status: string): {
  textClass: string;
  icon: React.ReactNode;
} {
  switch (status) {
    case 'CRITICAL':
      return {
        textClass: 'text-red-700 dark:text-red-400',
        icon: <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    case 'REORDER':
      return {
        textClass: 'text-amber-700 dark:text-amber-300',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    case 'LOW STOCK':
      return {
        textClass: 'text-amber-700 dark:text-amber-400',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    case 'ADEQUATE':
      return {
        textClass: 'text-emerald-700 dark:text-emerald-400',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    case 'FAST MOVER':
      return {
        textClass: 'text-brand-700 dark:text-brand-400',
        icon: <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    case 'REVIEW':
      return {
        textClass: 'text-amber-700 dark:text-amber-300',
        icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      };
    default:
      return {
        textClass: 'text-text-muted',
        icon: null,
      };
  }
}

export const FittingsCatalogue: React.FC<FittingsCatalogueProps> = ({
  catalogue,
  stockItems = [],
  fastMoverSettings,
  defaultPageSize,
  isAdmin,
  canViewFastMovers = true,
  loading = false,
  errorMessage = null,
  onRetry,
  onAddFitting,
  onViewFitting,
  onEditFitting,
  onDeleteFitting,
  onOpenImportExport,
  onStockUpdated,
  selectedStockItemExternally,
  onClearExternalStockSelection,
  externalSearchQuery,
  onClearExternalSearch,
  externalScopeTab,
  onClearExternalScopeTab,
  onAddToQuote,
  onPrintLabels,
  onOpenBarcodeScan,
}) => {
  const [scopeTab, setScopeTab] = useState<ScopeTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('primaryCode');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState(defaultPageSize || 25);
  const [page, setPage] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingStockItem, setEditingStockItem] = useState<StockItemRecord | null>(null);

  useEffect(() => {
    if (selectedStockItemExternally) {
      setEditingStockItem(selectedStockItemExternally);
    }
  }, [selectedStockItemExternally]);

  useEffect(() => {
    if (externalSearchQuery && externalSearchQuery.trim()) {
      setScopeTab('ALL');
      setCategoryFilter('ALL');
      setBrandFilter('ALL');
      setStatusFilter('ALL');
      setSearchQuery(externalSearchQuery.trim());
      setPage(0);
      onClearExternalSearch?.();
    }
  }, [externalSearchQuery, onClearExternalSearch]);

  useEffect(() => {
    if (externalScopeTab) {
      setScopeTab(externalScopeTab);
      setCategoryFilter('ALL');
      setBrandFilter('ALL');
      setStatusFilter('ALL');
      setSearchQuery('');
      setPage(0);
      onClearExternalScopeTab?.();
    }
  }, [externalScopeTab, onClearExternalScopeTab]);

  const closeStockEditor = () => {
    setEditingStockItem(null);
    onClearExternalStockSelection?.();
  };

  // Build bidirectional lookups between FittingRecord and StockItemRecord
  const { getLinkedStock, getLinkedFitting, unlinkedStockItems, reviewCount } = useMemo(() => {
    const stockByFittingId = new Map<string, StockItemRecord>();
    const stockByCode = new Map<string, StockItemRecord>();
    const fittingById = new Map<string, FittingRecord>();
    const fittingByCode = new Map<string, FittingRecord>();

    for (const f of catalogue) {
      fittingById.set(f.id, f);
      for (const c of [f.stockItemCode, f.jachrisCode, f.regularCode, f.gatesCode, f.supplierItemCode]) {
        const key = c?.trim().toUpperCase();
        if (key && !fittingByCode.has(key)) fittingByCode.set(key, f);
      }
    }

    for (const s of stockItems) {
      if (s.fittingId) stockByFittingId.set(s.fittingId, s);
      for (const c of [s.itemCode, s.jachrisCode, s.regularCode, s.gatesCode, s.supplierItemCode]) {
        const key = c?.trim().toUpperCase();
        if (key && !stockByCode.has(key)) stockByCode.set(key, s);
      }
    }

    const resolveStock = (f: FittingRecord): StockItemRecord | undefined => {
      const byId = stockByFittingId.get(f.id);
      if (byId) return byId;
      for (const c of [f.stockItemCode, f.jachrisCode, f.gatesCode, f.regularCode, f.supplierItemCode]) {
        const key = c?.trim().toUpperCase();
        if (key && stockByCode.has(key)) return stockByCode.get(key);
      }
      return undefined;
    };

    const resolveFitting = (s: StockItemRecord): FittingRecord | undefined => {
      if (s.fittingId && fittingById.has(s.fittingId)) return fittingById.get(s.fittingId);
      for (const c of [s.itemCode, s.jachrisCode, s.regularCode, s.gatesCode, s.supplierItemCode]) {
        const key = c?.trim().toUpperCase();
        if (key && fittingByCode.has(key)) return fittingByCode.get(key);
      }
      return undefined;
    };

    const linkedStockIds = new Set<string>();
    for (const f of catalogue) {
      const linked = resolveStock(f);
      if (linked) linkedStockIds.add(linked.id);
    }

    const unlinked = stockItems.filter((s) => !linkedStockIds.has(s.id));
    let review = 0;
    for (const s of stockItems) {
      if (s.mainCategory === 'Unclassified' || s.requiresReview) {
        review++;
      }
    }

    return {
      getLinkedStock: resolveStock,
      getLinkedFitting: resolveFitting,
      unlinkedStockItems: unlinked,
      reviewCount: review,
    };
  }, [catalogue, stockItems]);

  const toRowFromFitting = (f: FittingRecord, linked?: StockItemRecord): UnifiedCatalogueRow => {
    const stockCode = f.stockItemCode || linked?.itemCode || '';
    const primaryCode =
      f.jachrisCode || stockCode || f.supplierItemCode || f.gatesCode || f.regularCode || '—';
    return {
      rowKey: `fit-${f.id}`,
      primaryCode,
      description: f.description || linked?.description || '',
      brand: normalizeBrandName(f.brand || linked?.brand || ''),
      jachrisCode: f.jachrisCode || linked?.jachrisCode || '',
      regularCode: f.regularCode || linked?.regularCode || '',
      gatesCode: f.gatesCode || linked?.gatesCode || '',
      supplierItemCode: f.supplierItemCode || linked?.supplierItemCode || '',
      stockItemCode: stockCode,
      category: getFittingCategory(f),
      subcategory: f.subcategory || linked?.subcategory || '',
      size: f.size || linked?.size || '',
      threadType: f.threadType || linked?.threadType || '',
      technicalNotes: f.technicalNotes || '',
      qtyOnHand: f.qtyOnHand ?? linked?.qtyOnHand ?? null,
      avgMonthlyDemand: f.avgMonthlyDemand ?? linked?.avgMonthlyDemand ?? null,
      fastMoverStatus: f.fastMoverStatus ?? linked?.fastMoverStatus,
      stockAlertStatus: f.stockAlertStatus ?? linked?.stockAlertStatus,
      requiresReview: Boolean(linked?.requiresReview),
      reviewReason: linked?.reviewReason || '',
      fitting: f,
      stock: linked,
    };
  };

  const toRowFromStock = (s: StockItemRecord, linkedFitting?: FittingRecord): UnifiedCatalogueRow => {
    const primaryCode =
      s.itemCode || s.jachrisCode || s.supplierItemCode || s.gatesCode || s.regularCode || '—';
    return {
      rowKey: `stk-${s.id}`,
      primaryCode,
      description: s.description || linkedFitting?.description || '',
      brand: normalizeBrandName(s.brand || linkedFitting?.brand || ''),
      jachrisCode: s.jachrisCode || linkedFitting?.jachrisCode || '',
      regularCode: s.regularCode || linkedFitting?.regularCode || '',
      gatesCode: s.gatesCode || linkedFitting?.gatesCode || '',
      supplierItemCode: s.supplierItemCode || linkedFitting?.supplierItemCode || '',
      stockItemCode: s.itemCode,
      category: s.mainCategory,
      subcategory: s.subcategory || '',
      size: s.size || linkedFitting?.size || '',
      threadType: s.threadType || linkedFitting?.threadType || '',
      technicalNotes: linkedFitting?.technicalNotes || '',
      qtyOnHand: s.qtyOnHand,
      avgMonthlyDemand: s.avgMonthlyDemand,
      fastMoverStatus: s.fastMoverStatus,
      stockAlertStatus: s.stockAlertStatus,
      requiresReview: s.requiresReview,
      reviewReason: s.reviewReason || '',
      fitting: linkedFitting,
      stock: s,
    };
  };

  // Build scope rows
  const scopeRows = useMemo(() => {
    if (scopeTab === 'FITTINGS') {
      return catalogue.map((f) => toRowFromFitting(f, getLinkedStock(f)));
    }
    if (scopeTab === 'STOCK') {
      return stockItems.map((s) => toRowFromStock(s, getLinkedFitting(s)));
    }
    if (scopeTab === 'NEEDS_REVIEW') {
      return stockItems
        .filter((s) => s.mainCategory === 'Unclassified' || s.requiresReview)
        .map((s) => toRowFromStock(s, getLinkedFitting(s)));
    }
    // ALL: merged fittings + unlinked stock items
    const fittingRows = catalogue.map((f) => toRowFromFitting(f, getLinkedStock(f)));
    const unlinkedRows = unlinkedStockItems.map((s) => toRowFromStock(s));
    return [...fittingRows, ...unlinkedRows];
  }, [scopeTab, catalogue, stockItems, unlinkedStockItems, getLinkedStock, getLinkedFitting]);

  // Distinct categories and brands for current scope
  const { categories, brands, brandCounts } = useMemo(() => {
    const catSet = new Set<string>();
    const counts = new Map<string, number>();
    for (const row of scopeRows) {
      if (row.category) catSet.add(row.category);
      if (row.brand) {
        counts.set(row.brand, (counts.get(row.brand) || 0) + 1);
      }
    }
    const sortedCats = Array.from(catSet).sort((a, b) => {
      const ia = PREFERRED_CATEGORY_ORDER.indexOf(a);
      const ib = PREFERRED_CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return {
      categories: sortedCats,
      brands: Array.from(counts.keys()).sort((a, b) => a.localeCompare(b)),
      brandCounts: counts,
    };
  }, [scopeRows]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'ALL' ||
    brandFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setBrandFilter('ALL');
    setStatusFilter('ALL');
    setPage(0);
  };

  // Filter + Sort
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = scopeRows.filter((row) => {
      if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false;
      if (brandFilter !== 'ALL' && row.brand !== brandFilter) return false;
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'FAST MOVER' && row.fastMoverStatus !== 'FAST MOVER') return false;
        if (statusFilter === 'UNCLASSIFIED' && row.category !== 'Unclassified') return false;
        if (
          statusFilter !== 'FAST MOVER' &&
          statusFilter !== 'UNCLASSIFIED' &&
          row.stockAlertStatus !== statusFilter
        ) {
          return false;
        }
      }
      if (!q) return true;
      const isJumpMatch =
        (q === 'jump' || q === 'jump size' || q === 'jump-size') &&
        analyzeJumpSize({
          size: row.size,
          code: row.primaryCode || row.supplierItemCode || row.gatesCode || row.regularCode,
          description: row.description,
        }).isJumpSize;
      return (
        isJumpMatch ||
        row.primaryCode.toLowerCase().includes(q) ||
        row.stockItemCode.toLowerCase().includes(q) ||
        row.jachrisCode.toLowerCase().includes(q) ||
        row.regularCode.toLowerCase().includes(q) ||
        row.gatesCode.toLowerCase().includes(q) ||
        row.supplierItemCode.toLowerCase().includes(q) ||
        row.brand.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.subcategory.toLowerCase().includes(q) ||
        row.size.toLowerCase().includes(q) ||
        row.threadType.toLowerCase().includes(q) ||
        row.technicalNotes.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      if (sortField === 'avgDemand') {
        const av = a.avgMonthlyDemand ?? -1;
        const bv = b.avgMonthlyDemand ?? -1;
        return sortDirection === 'asc' ? av - bv : bv - av;
      }
      if (sortField === 'qtyOnHand') {
        const av = a.qtyOnHand ?? -1;
        const bv = b.qtyOnHand ?? -1;
        return sortDirection === 'asc' ? av - bv : bv - av;
      }
      const av = (a[sortField] || '').toLowerCase();
      const bv = (b[sortField] || '').toLowerCase();
      return sortDirection === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [
    scopeRows,
    categoryFilter,
    brandFilter,
    statusFilter,
    searchQuery,
    sortField,
    sortDirection,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const displayedRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'avgDemand' || field === 'qtyOnHand' ? 'desc' : 'asc');
    }
    setPage(0);
  };

  const handleRowClick = (row: UnifiedCatalogueRow) => {
    if ((scopeTab === 'STOCK' || scopeTab === 'NEEDS_REVIEW') && row.stock) {
      setEditingStockItem(row.stock);
      return;
    }
    if (row.fitting) {
      onViewFitting(row.fitting);
      return;
    }
    if (row.stock) {
      setEditingStockItem(row.stock);
    }
  };

  const handleDeleteRow = async (fitting: FittingRecord) => {
    setDeletingId(fitting.id);
    setActionError(null);
    try {
      await onDeleteFitting(fitting);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete fitting record.');
    } finally {
      setDeletingId(null);
    }
  };

  const renderDash = (val: string, mono = false) =>
    val && val.trim() ? (
      <span className={mono ? 'font-mono text-text' : 'text-text'}>{val}</span>
    ) : (
      <span className="text-text-muted">—</span>
    );

  const totalUnifiedCount = catalogue.length + unlinkedStockItems.length;
  const isInitialLoading = loading && scopeRows.length === 0;

  return (
    <div className="space-y-5 min-w-0 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-text tracking-tight">
            Hoses &amp; Fittings
          </h1>
          <p className="text-sm text-text-muted mt-1 tabular-nums">
            {totalUnifiedCount.toLocaleString()} unified items ·{' '}
            {catalogue.length.toLocaleString()} hoses &amp; fittings ·{' '}
            {stockItems.length.toLocaleString()} ERP stock records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenImportExport}
            className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isAdmin
                ? 'text-text bg-surface-1 hover:bg-surface-2 border border-line'
                : 'text-white bg-brand-600 hover:bg-brand-700'
            }`}
          >
            <FileSpreadsheet className={`w-4 h-4 ${isAdmin ? 'text-text-muted' : ''}`} />
            Import / Export
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onAddFitting}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add fitting
            </button>
          )}
        </div>
      </div>

      {/* Explicit Load / Action Error State */}
      {(errorMessage || actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-lg text-sm text-red-800 dark:text-red-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{actionError || errorMessage}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {errorMessage && onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
            {actionError && (
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Dismiss catalogue error"
                className="p-1.5 text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unified Scope Switcher */}
      <div
        role="tablist"
        aria-label="Hoses & Fittings scopes"
        className="flex items-center gap-1 border-b border-line overflow-x-auto"
      >
        {(
          [
            { id: 'ALL', label: 'All Items', count: totalUnifiedCount },
            { id: 'FITTINGS', label: 'Hoses & Fittings', count: catalogue.length },
            { id: 'STOCK', label: 'ERP Stock', count: stockItems.length },
            { id: 'NEEDS_REVIEW', label: 'Needs Review', count: reviewCount },
          ] as Array<{ id: ScopeTab; label: string; count: number }>
        ).map((tab) => {
          const active = scopeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setScopeTab(tab.id);
                setCategoryFilter('ALL');
                setBrandFilter('ALL');
                setPage(0);
              }}
              className={`min-h-[44px] px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-brand-600 dark:border-brand-400 text-text'
                  : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`ml-2 font-mono text-xs tabular-nums ${
                  active ? 'text-brand-700 dark:text-brand-400' : 'text-text-muted'
                }`}
              >
                {tab.count.toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>

      {/* Unified Search & Filter Bar */}
      <div className="bg-surface-1 border border-line rounded-lg p-3.5 sm:p-4 space-y-3 min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 min-w-0">
          <div className="lg:col-span-2 min-w-0">
            <label htmlFor="catalogue-search" className="block text-xs font-medium text-text-muted mb-1">
              Search codes or descriptions
            </label>
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="catalogue-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Jachris, Gates, Regular, brand, size..."
                  className="w-full min-h-[44px] sm:min-h-0 pl-9 pr-9 py-2 bg-surface-2 border border-line rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-brand-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setPage(0);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-text-muted hover:text-text rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {onOpenBarcodeScan && (
                <button
                  type="button"
                  onClick={onOpenBarcodeScan}
                  title="Scan barcode or QR label"
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 bg-surface-2 hover:bg-line border border-line rounded-md text-xs font-medium text-text cursor-pointer shrink-0"
                >
                  <ScanLine className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  <span className="hidden sm:inline">Scan</span>
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor="catalogue-category-filter" className="block text-xs font-medium text-text-muted mb-1">
              Category
            </label>
            <select
              id="catalogue-category-filter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(0);
              }}
              className="w-full min-h-[44px] sm:min-h-0 min-w-0 px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-400 cursor-pointer"
            >
              <option value="ALL">All categories ({categories.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="catalogue-brand-filter" className="block text-xs font-medium text-text-muted mb-1">
              Brand
            </label>
            <select
              id="catalogue-brand-filter"
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setPage(0);
              }}
              className="w-full min-h-[44px] sm:min-h-0 min-w-0 px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-400 cursor-pointer"
            >
              <option value="ALL">All brands ({brands.length})</option>
              {brands.map((br) => (
                <option key={br} value={br}>
                  {br} ({(brandCounts.get(br) || 0).toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="catalogue-status-filter" className="block text-xs font-medium text-text-muted mb-1">
              Stock status
            </label>
            <select
              id="catalogue-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setPage(0);
              }}
              className="w-full min-h-[44px] sm:min-h-0 min-w-0 px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-400 cursor-pointer"
            >
              <option value="ALL">All stock statuses</option>
              {canViewFastMovers && <option value="FAST MOVER">Fast Movers</option>}
              <option value="CRITICAL">Critical (Zero Stock)</option>
              <option value="REORDER">Reorder (Below Min)</option>
              <option value="LOW STOCK">Low Stock</option>
              <option value="ADEQUATE">Adequate</option>
              <option value="UNCLASSIFIED">Unclassified</option>
            </select>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-line text-sm text-text-muted">
            <span className="tabular-nums">
              {filteredRows.length.toLocaleString()} matching record(s)
              {categoryFilter !== 'ALL' ? ` · ${categoryFilter}` : ''}
              {brandFilter !== 'ALL' ? ` · ${brandFilter}` : ''}
              {statusFilter !== 'ALL' ? ` · ${statusFilter}` : ''}
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-medium text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Unified Catalogue Table */}
      <div className="bg-surface-1 border border-line rounded-lg overflow-hidden min-w-0">
        <ScrollableContainer direction="both" maxHeightClass="max-h-[65vh]">
          <table className="w-max min-w-full text-left text-sm border-collapse">
            <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('primaryCode')}
                    className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                  >
                    Item / Primary Code
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Brand</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('regularCode')}
                    className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                  >
                    Regular Code
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Gates Code</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Supplier Code</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('category')}
                    className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                  >
                    Category
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('size')}
                    className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                  >
                    Size
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('qtyOnHand')}
                    className="inline-flex items-center justify-end gap-1 hover:text-text cursor-pointer"
                  >
                    On Hand
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('avgDemand')}
                    className="inline-flex items-center justify-end gap-1 hover:text-text cursor-pointer"
                  >
                    Avg Demand
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isInitialLoading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} aria-hidden="true">
                    <td className="px-4 py-3">
                      <div className="h-4 w-32 bg-surface-2 rounded animate-pulse" />
                      <div className="h-3 w-48 bg-surface-2/70 rounded animate-pulse mt-1.5" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-20 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-24 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-24 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-24 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-28 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-12 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-12 bg-surface-2 rounded animate-pulse ml-auto" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-16 bg-surface-2 rounded animate-pulse ml-auto" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-20 bg-surface-2 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-20 bg-surface-2 rounded animate-pulse ml-auto" />
                    </td>
                  </tr>
                ))
              ) : displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center space-y-2.5">
                    <div className="text-base text-text font-medium">
                      {hasActiveFilter
                        ? 'No matching catalogue records found'
                        : scopeTab === 'NEEDS_REVIEW'
                          ? 'No items currently require review'
                          : 'No records available in this scope yet'}
                    </div>
                    <div className="text-sm text-text-muted max-w-md mx-auto">
                      {hasActiveFilter
                        ? 'Try clearing or broadening your search query, category, brand, or stock status filter.'
                        : 'Import a fittings or stock sheet via Import / Export or switch to another scope tab.'}
                    </div>
                    {hasActiveFilter && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="px-3.5 py-2 text-xs font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer"
                        >
                          Reset filters
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                displayedRows.map((row) => {
                  const statusLabel =
                    row.stockAlertStatus && row.stockAlertStatus !== 'NO MIN'
                      ? row.stockAlertStatus
                      : canViewFastMovers && row.fastMoverStatus === 'FAST MOVER'
                        ? 'FAST MOVER'
                        : row.requiresReview
                          ? 'REVIEW'
                          : '';
                  const statusDisplay = statusLabel ? getStatusDisplay(statusLabel) : null;

                  return (
                    <tr
                      key={row.rowKey}
                      tabIndex={0}
                      onClick={() => handleRowClick(row)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleRowClick(row);
                        }
                      }}
                      className="hover:bg-surface-2 focus-visible:outline-none focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 max-w-[340px]">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <span
                            className={`font-mono font-medium ${
                              row.jachrisCode ? 'text-brand-700 dark:text-brand-400' : 'text-brand-700 dark:text-brand-300'
                            }`}
                          >
                            {row.primaryCode}
                          </span>
                          {row.stockItemCode && row.stockItemCode !== row.primaryCode && (
                            <span className="font-mono text-xs text-text-muted">
                              · {row.stockItemCode}
                            </span>
                          )}
                        </div>
                        {row.description && (
                          <div
                            className="text-xs text-text-muted truncate mt-0.5"
                            title={row.description}
                          >
                            {row.description}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{renderDash(row.brand)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderDash(row.regularCode, true)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderDash(row.gatesCode, true)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {renderDash(row.supplierItemCode, true)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-text">{row.category}</div>
                        {row.subcategory && row.subcategory !== row.category && (
                          <div className="text-xs text-text-muted">{row.subcategory}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div>{renderDash(row.size, true)}</div>
                        {analyzeJumpSize({
                          size: row.size,
                          code: row.primaryCode || row.supplierItemCode || row.gatesCode || row.regularCode,
                          description: row.description,
                        }).isJumpSize && (
                          <div className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Jump size</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-text">
                        {row.qtyOnHand !== null ? (
                          row.qtyOnHand.toLocaleString()
                        ) : (
                          <span className="text-text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-text">
                        {row.avgMonthlyDemand !== null ? (
                          `${row.avgMonthlyDemand.toFixed(1)}/mo`
                        ) : (
                          <span className="text-text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {statusLabel && statusDisplay ? (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide ${statusDisplay.textClass}`}
                            >
                              {statusDisplay.icon}
                              <span>{statusLabel}</span>
                            </span>
                          ) : (
                            <span className="text-text-muted">—</span>
                          )}
                          {canViewFastMovers &&
                            row.fastMoverStatus === 'FAST MOVER' &&
                            statusLabel !== 'FAST MOVER' && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-400">
                                <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>FAST MOVER</span>
                              </span>
                            )}
                        </div>
                      </td>
                      <td
                        className="px-4 py-3 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {onAddToQuote && (
                            <button
                              type="button"
                              onClick={() =>
                                onAddToQuote([
                                  {
                                    source: 'catalogue',
                                    itemCode: row.stockItemCode || row.jachrisCode || row.primaryCode,
                                    partNumber:
                                      row.gatesCode || row.regularCode || row.primaryCode,
                                    supplierCode: row.supplierItemCode || '',
                                    brand: row.brand || '',
                                    category: row.category || '',
                                    description: row.description || row.category,
                                    qty: 1,
                                    unit: row.stock?.uomCode || row.fitting?.uom || 'EA',
                                    unitPrice: row.stock?.averageCost ?? row.fitting?.averageCost ?? null,
                                    notes: [row.threadType, row.size].filter(Boolean).join(' · '),
                                  },
                                ])
                              }
                              aria-label={`Add ${row.primaryCode} to quote`}
                              className="p-2 text-brand-700 dark:text-brand-300 hover:bg-surface-2 rounded-md cursor-pointer"
                              title="Add to Quote / RFQ"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          )}
                          {onPrintLabels && (
                            <button
                              type="button"
                              onClick={() =>
                                onPrintLabels([
                                  {
                                    id: row.rowKey,
                                    itemCode: row.primaryCode,
                                    secondaryCode:
                                      row.supplierItemCode && row.supplierItemCode !== row.primaryCode
                                        ? row.supplierItemCode
                                        : row.gatesCode || row.regularCode || '',
                                    description: row.description || row.category,
                                    binLocation: row.stock?.binLocation || '',
                                    brand: row.brand || '',
                                  },
                                ])
                              }
                              aria-label={`Print bin label for ${row.primaryCode}`}
                              className="p-2 text-text-muted hover:text-text hover:bg-surface-2 rounded-md cursor-pointer"
                              title="Print bin label"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                          )}
                          {row.fitting && (
                            <button
                              type="button"
                              onClick={() => onViewFitting(row.fitting!)}
                              aria-label={`View fitting details for ${row.primaryCode}`}
                              className="p-2 text-text-muted hover:text-text hover:bg-surface-2 rounded-md cursor-pointer"
                              title="View fitting details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {row.stock && (
                            <button
                              type="button"
                              onClick={() => setEditingStockItem(row.stock!)}
                              aria-label={
                                isAdmin
                                  ? `Classify or map stock codes for ${row.primaryCode}`
                                  : `Inspect stock item ${row.primaryCode}`
                              }
                              className="p-2 text-text-muted hover:text-brand-700 dark:hover:text-brand-300 hover:bg-surface-2 rounded-md cursor-pointer"
                              title={isAdmin ? 'Classify / map stock codes' : 'Inspect stock item'}
                            >
                              <SlidersHorizontal className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && row.fitting && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditFitting(row.fitting!)}
                                aria-label={`Edit fitting ${row.primaryCode}`}
                                className="p-2 text-text-muted hover:text-brand-700 dark:hover:text-brand-400 hover:bg-surface-2 rounded-md cursor-pointer"
                                title="Edit fitting"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <span className="ml-1 pl-1.5 border-l border-line inline-flex items-center gap-1">
                                {confirmDeleteId === row.fitting.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={deletingId === row.fitting.id}
                                      onClick={() => void handleDeleteRow(row.fitting!)}
                                      className="px-2.5 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                                    >
                                      {deletingId === row.fitting.id ? 'Deleting...' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1.5 text-xs text-text-muted hover:text-text rounded-md cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(row.fitting!.id)}
                                    aria-label={`Delete fitting ${row.primaryCode}`}
                                    className="p-2 text-red-600/80 dark:text-red-400/80 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                                    title="Delete fitting"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollableContainer>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-line bg-surface-0 text-sm text-text-muted">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="catalogue-page-size">Rows per page:</label>
            <select
              id="catalogue-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="min-h-[40px] sm:min-h-0 px-2.5 py-1 bg-surface-1 border border-line rounded-md text-text focus:outline-none focus:border-brand-400 cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="ml-2 tabular-nums">
              {filteredRows.length === 0
                ? '0 results'
                : `${safePage * pageSize + 1}–${Math.min(
                    (safePage + 1) * pageSize,
                    filteredRows.length
                  )} of ${filteredRows.length.toLocaleString()}`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 bg-surface-1 hover:bg-surface-2 border border-line rounded-md text-text disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <span className="tabular-nums text-text px-1">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage + 1 >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 bg-surface-1 hover:bg-surface-2 border border-line rounded-md text-text disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Integrated Stock Classification & Code Mapping Modal */}
      <StockItemEditModal
        item={editingStockItem}
        fastMoverSettings={fastMoverSettings}
        isAdmin={isAdmin}
        onClose={closeStockEditor}
        onStockUpdated={onStockUpdated}
      />
    </div>
  );
};
