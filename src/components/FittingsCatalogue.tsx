import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  FileSpreadsheet,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { FastMoverSettings, FittingRecord, StockItemRecord } from '../types/fitting';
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
  onAddFitting: () => void;
  onViewFitting: (record: FittingRecord) => void;
  onEditFitting: (record: FittingRecord) => void;
  onDeleteFitting: (record: FittingRecord) => Promise<void>;
  onOpenImportExport: () => void;
  onStockUpdated: () => Promise<void>;
  selectedStockItemExternally?: StockItemRecord | null;
  onClearExternalStockSelection?: () => void;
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

function getStatusTextClass(status: string): string {
  switch (status) {
    case 'CRITICAL':
      return 'text-red-400';
    case 'REORDER':
      return 'text-orange-400';
    case 'LOW STOCK':
      return 'text-amber-400';
    case 'ADEQUATE':
      return 'text-emerald-400';
    case 'FAST MOVER':
      return 'text-blue-400';
    case 'REVIEW':
      return 'text-amber-300';
    default:
      return 'text-slate-400';
  }
}

export const FittingsCatalogue: React.FC<FittingsCatalogueProps> = ({
  catalogue,
  stockItems = [],
  fastMoverSettings,
  defaultPageSize,
  isAdmin,
  canViewFastMovers = true,
  onAddFitting,
  onViewFitting,
  onEditFitting,
  onDeleteFitting,
  onOpenImportExport,
  onStockUpdated,
  selectedStockItemExternally,
  onClearExternalStockSelection,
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
  const [editingStockItem, setEditingStockItem] = useState<StockItemRecord | null>(null);

  useEffect(() => {
    if (selectedStockItemExternally) {
      setEditingStockItem(selectedStockItemExternally);
    }
  }, [selectedStockItemExternally]);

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
      if (
        s.mainCategory === 'Unclassified' ||
        s.requiresReview ||
        (!s.jachrisCode && !s.regularCode && !s.gatesCode)
      ) {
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
        .filter(
          (s) =>
            s.mainCategory === 'Unclassified' ||
            s.requiresReview ||
            (!s.jachrisCode && !s.regularCode && !s.gatesCode)
        )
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

  const renderDash = (val: string, mono = false) =>
    val && val.trim() ? (
      <span className={mono ? 'font-mono text-slate-200' : 'text-slate-200'}>{val}</span>
    ) : (
      <span className="text-slate-600">—</span>
    );

  const totalUnifiedCount = catalogue.length + unlinkedStockItems.length;

  return (
    <div className="space-y-5 min-w-0 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#1E2430]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Catalogue
          </h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            {totalUnifiedCount.toLocaleString()} unified items ·{' '}
            {catalogue.length.toLocaleString()} fittings &amp; hoses ·{' '}
            {stockItems.length.toLocaleString()} ERP stock records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenImportExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-200 bg-[#12161F] hover:bg-[#1A202D] border border-[#262D3B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-400" />
            Import / Export
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onAddFitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add fitting
            </button>
          )}
        </div>
      </div>

      {/* Unified Scope Switcher */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#222834]">
        {(
          [
            { id: 'ALL', label: 'All Items', count: totalUnifiedCount },
            { id: 'FITTINGS', label: 'Fittings & Hoses', count: catalogue.length },
            { id: 'STOCK', label: 'ERP Stock', count: stockItems.length },
            { id: 'NEEDS_REVIEW', label: 'Needs Review', count: reviewCount },
          ] as Array<{ id: ScopeTab; label: string; count: number }>
        ).map((tab) => {
          const active = scopeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setScopeTab(tab.id);
                setCategoryFilter('ALL');
                setBrandFilter('ALL');
                setPage(0);
              }}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`ml-2 font-mono text-xs tabular-nums ${
                  active ? 'text-blue-400' : 'text-slate-500'
                }`}
              >
                {tab.count.toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>

      {/* Unified Search & Filter Row */}
      <div className="bg-[#12161F] border border-[#222834] rounded-lg p-3.5 sm:p-4 space-y-3 min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 min-w-0">
          <div className="lg:col-span-2 relative min-w-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search code, Jachris, Gates, Regular, brand, size, or description..."
              className="w-full pl-9 pr-8 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(0);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by category"
            className="w-full min-w-0 px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => {
              setBrandFilter(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by brand"
            className="w-full min-w-0 px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All brands ({brands.length})</option>
            {brands.map((br) => (
              <option key={br} value={br}>
                {br} ({(brandCounts.get(br) || 0).toLocaleString()})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              setPage(0);
            }}
            aria-label="Filter by status"
            className="w-full min-w-0 px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-slate-200 focus:outline-none focus:border-blue-500"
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

        {hasActiveFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1D2330] text-sm text-slate-400">
            <span className="tabular-nums">
              {filteredRows.length.toLocaleString()} matching record(s)
              {categoryFilter !== 'ALL' ? ` · ${categoryFilter}` : ''}
              {brandFilter !== 'ALL' ? ` · ${brandFilter}` : ''}
              {statusFilter !== 'ALL' ? ` · ${statusFilter}` : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('ALL');
                setBrandFilter('ALL');
                setStatusFilter('ALL');
                setPage(0);
              }}
              className="text-sm font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Unified Catalogue Table */}
      <div className="bg-[#12161F] border border-[#222834] rounded-lg overflow-hidden min-w-0">
        <ScrollableContainer direction="both" maxHeightClass="max-h-[65vh]">
          <table className="w-max min-w-full text-left text-sm border-collapse">
            <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('primaryCode')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Item / Primary Code
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Brand</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('regularCode')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Regular Code
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Gates Code</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Supplier / Hazmat</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('category')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Category
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('size')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Size
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('qtyOnHand')}
                    className="inline-flex items-center justify-end gap-1 hover:text-white cursor-pointer"
                  >
                    On Hand
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('avgDemand')}
                    className="inline-flex items-center justify-end gap-1 hover:text-white cursor-pointer"
                  >
                    Avg Demand
                    <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D2330]">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center space-y-1.5">
                    <div className="text-base text-slate-300 font-medium">
                      No matching catalogue records found
                    </div>
                    <div className="text-sm text-slate-500">
                      Adjust your search, scope tab, or import a stock sheet via Import / Export.
                    </div>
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

                  return (
                    <tr
                      key={row.rowKey}
                      onClick={() => handleRowClick(row)}
                      className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 max-w-[340px]">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <span
                            className={`font-mono font-medium ${
                              row.jachrisCode ? 'text-blue-400' : 'text-sky-300'
                            }`}
                          >
                            {row.primaryCode}
                          </span>
                          {row.stockItemCode && row.stockItemCode !== row.primaryCode && (
                            <span className="font-mono text-xs text-slate-400">
                              · {row.stockItemCode}
                            </span>
                          )}
                        </div>
                        {row.description && (
                          <div
                            className="text-xs text-slate-400 truncate mt-0.5"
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
                        <div className="text-slate-200">{row.category}</div>
                        {row.subcategory && row.subcategory !== row.category && (
                          <div className="text-xs text-slate-400">{row.subcategory}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div>{renderDash(row.size, true)}</div>
                        {analyzeJumpSize({
                          size: row.size,
                          code: row.primaryCode || row.supplierItemCode || row.gatesCode || row.regularCode,
                          description: row.description,
                        }).isJumpSize && (
                          <div className="text-[11px] font-medium text-amber-300 mt-0.5">
                            Jump size
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-slate-200">
                        {row.qtyOnHand !== null ? (
                          row.qtyOnHand.toLocaleString()
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-slate-200">
                        {row.avgMonthlyDemand !== null ? (
                          `${row.avgMonthlyDemand.toFixed(1)}/mo`
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          {statusLabel ? (
                            <span
                              className={`text-xs font-semibold uppercase tracking-wide ${getStatusTextClass(
                                statusLabel
                              )}`}
                            >
                              {statusLabel}
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                          {canViewFastMovers &&
                            row.fastMoverStatus === 'FAST MOVER' &&
                            statusLabel !== 'FAST MOVER' && (
                              <span className="text-[11px] font-medium text-blue-400">
                                FAST MOVER
                              </span>
                            )}
                        </div>
                      </td>
                      <td
                        className="px-4 py-3 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {row.fitting && (
                            <button
                              type="button"
                              onClick={() => onViewFitting(row.fitting!)}
                              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded cursor-pointer"
                              title="View fitting details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {row.stock && (
                            <button
                              type="button"
                              onClick={() => setEditingStockItem(row.stock!)}
                              className="p-1.5 text-slate-400 hover:text-sky-300 hover:bg-white/5 rounded cursor-pointer"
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
                                className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-white/5 rounded cursor-pointer"
                                title="Edit fitting"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              {confirmDeleteId === row.fitting.id ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteFitting(row.fitting!);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 text-xs bg-red-600 hover:bg-red-500 text-white rounded cursor-pointer"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.fitting!.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-white/5 rounded cursor-pointer"
                                  title="Delete fitting"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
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
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[#222834] bg-[#0E1219] text-sm text-slate-400">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="px-2.5 py-1 bg-[#090B0F] border border-[#262D3B] rounded text-slate-200 focus:outline-none focus:border-blue-500"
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
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#12161F] hover:bg-[#1B2230] border border-[#262D3B] rounded text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <span className="tabular-nums text-slate-300">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage + 1 >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#12161F] hover:bg-[#1B2230] border border-[#262D3B] rounded text-slate-200 disabled:opacity-40 cursor-pointer"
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
