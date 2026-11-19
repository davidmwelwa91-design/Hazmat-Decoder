import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { DocumentSnapshot } from 'firebase/firestore';
import { FittingRecord } from '../types/fitting';
import { fetchFittingsPage } from '../lib/firestoreService';
import { CANONICAL_CATEGORIES, inferFittingCategory } from '../lib/fittingClassifier';

interface FittingsCatalogueProps {
  catalogue: FittingRecord[];
  totalCount: number;
  defaultPageSize: number;
  isAdmin: boolean;
  refreshToken: number;
  onAddFitting: () => void;
  onViewFitting: (record: FittingRecord) => void;
  onEditFitting: (record: FittingRecord) => void;
  onDeleteFitting: (record: FittingRecord) => Promise<void>;
  onOpenImportExport: () => void;
}

type SortField = 'jachrisCode' | 'regularCode' | 'category' | 'size' | 'angle';
type ViewMode = 'table' | 'grouped';

const PREFERRED_CATEGORY_ORDER: string[] = [
  'Hose',
  'Adapter / plug',
  'Quick coupler',
  'Hose ferrule',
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

export const FittingsCatalogue: React.FC<FittingsCatalogueProps> = ({
  catalogue,
  totalCount,
  defaultPageSize,
  isAdmin,
  refreshToken,
  onAddFitting,
  onViewFitting,
  onEditFitting,
  onDeleteFitting,
  onOpenImportExport,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [angleFilter, setAngleFilter] = useState('ALL');
  const [hoseTypeFilter, setHoseTypeFilter] = useState('ALL');
  const [sortField, setSortField] = useState<SortField>('jachrisCode');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState(defaultPageSize || 25);

  // Server-side cursor pagination state (used when unfiltered and searchQuery is empty)
  const [serverRows, setServerRows] = useState<FittingRecord[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [cursorStack, setCursorStack] = useState<Array<DocumentSnapshot | null>>([null]);
  const [nextCursor, setNextCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreServer, setHasMoreServer] = useState(false);
  const [loadingPage, setLoadingPage] = useState(false);

  // Client page index when searching or filtering across full index
  const [clientPage, setClientPage] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Grouped view state
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [expandedLimits, setExpandedLimits] = useState<Record<string, number>>({});

  // Derive distinct filter options and per-category counts from loaded catalogue
  const { categoryCounts, categories, angles, hoseTypes } = useMemo(() => {
    const catMap = new Map<string, number>();
    const angSet = new Set<string>();
    const hoseSet = new Set<string>();
    for (const f of catalogue) {
      const cat = getFittingCategory(f);
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
      if (f.angle?.trim()) angSet.add(f.angle.trim());
      if (f.hoseType?.trim()) hoseSet.add(f.hoseType.trim());
    }

    const sortedCategories = Array.from(catMap.keys()).sort((a, b) => {
      const ia = PREFERRED_CATEGORY_ORDER.indexOf(a);
      const ib = PREFERRED_CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    return {
      categoryCounts: sortedCategories.map((name) => ({ name, count: catMap.get(name) || 0 })),
      categories: sortedCategories,
      angles: Array.from(angSet).sort(),
      hoseTypes: Array.from(hoseSet).sort(),
    };
  }, [catalogue]);

  const isFreeTextSearching = searchQuery.trim().length > 0;
  const hasActiveFilter =
    categoryFilter !== 'ALL' || angleFilter !== 'ALL' || hoseTypeFilter !== 'ALL';
  const useClientPagination = isFreeTextSearching || hasActiveFilter;

  // Fetch server-side paginated page from Firestore when unfiltered & no text search
  useEffect(() => {
    if (viewMode !== 'table' || useClientPagination) return;
    let active = true;

    const loadPage = async () => {
      setLoadingPage(true);
      try {
        const cursor = cursorStack[pageIndex] ?? null;
        const result = await fetchFittingsPage({
          pageSize,
          sortField,
          sortDirection,
          cursor,
        });
        if (!active) return;
        setServerRows(result.items);
        setNextCursor(result.lastDoc);
        setHasMoreServer(result.hasMore);
      } catch {
        if (!active) return;
        const sorted = [...catalogue].sort((a, b) => {
          const av = (a[sortField] || '').toLowerCase();
          const bv = (b[sortField] || '').toLowerCase();
          return sortDirection === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
        });
        const start = pageIndex * pageSize;
        setServerRows(sorted.slice(start, start + pageSize));
        setHasMoreServer(start + pageSize < sorted.length);
      } finally {
        if (active) setLoadingPage(false);
      }
    };

    void loadPage();
    return () => {
      active = false;
    };
  }, [
    viewMode,
    useClientPagination,
    pageSize,
    sortField,
    sortDirection,
    pageIndex,
    cursorStack,
    refreshToken,
    catalogue,
  ]);

  const resetPagination = () => {
    setPageIndex(0);
    setCursorStack([null]);
    setClientPage(0);
  };

  // Multi-field client filtering & sorting across all indexed records
  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = catalogue.filter((f) => {
      const cat = getFittingCategory(f);
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      if (angleFilter !== 'ALL' && f.angle !== angleFilter) return false;
      if (hoseTypeFilter !== 'ALL' && f.hoseType !== hoseTypeFilter) return false;
      if (!q) return true;
      return (
        f.jachrisCode.toLowerCase().includes(q) ||
        f.regularCode.toLowerCase().includes(q) ||
        f.supplierItemCode.toLowerCase().includes(q) ||
        f.gatesCode.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.threadType.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        f.size.toLowerCase().includes(q) ||
        f.technicalNotes.toLowerCase().includes(q)
      );
    });
    return filtered.sort((a, b) => {
      const av = (sortField === 'category' ? getFittingCategory(a) : a[sortField] || '').toLowerCase();
      const bv = (sortField === 'category' ? getFittingCategory(b) : b[sortField] || '').toLowerCase();
      return sortDirection === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [
    searchQuery,
    catalogue,
    categoryFilter,
    angleFilter,
    hoseTypeFilter,
    sortField,
    sortDirection,
  ]);

  // Grouped view sections
  const groupedSections = useMemo(() => {
    if (viewMode !== 'grouped') return [];
    const byCat = new Map<string, FittingRecord[]>();
    for (const item of filteredResults) {
      const cat = getFittingCategory(item);
      const list = byCat.get(cat);
      if (list) list.push(item);
      else byCat.set(cat, [item]);
    }
    return Array.from(byCat.entries())
      .sort(([a], [b]) => {
        const ia = PREFERRED_CATEGORY_ORDER.indexOf(a);
        const ib = PREFERRED_CATEGORY_ORDER.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      })
      .map(([category, items]) => ({ category, items }));
  }, [viewMode, filteredResults]);

  const displayedRows = useClientPagination
    ? filteredResults.slice(clientPage * pageSize, (clientPage + 1) * pageSize)
    : serverRows;

  const canGoPrev = useClientPagination ? clientPage > 0 : pageIndex > 0;
  const canGoNext = useClientPagination
    ? (clientPage + 1) * pageSize < filteredResults.length
    : hasMoreServer;

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    resetPagination();
  };

  const renderMissing = (val: string, mono = false) => {
    if (val && val.trim()) {
      return <span className={mono ? 'font-mono text-slate-200' : 'text-slate-200'}>{val}</span>;
    }
    return <span className="text-slate-600 italic">Missing</span>;
  };

  const renderTableRows = (rows: FittingRecord[]) =>
    rows.map((row) => (
      <tr
        key={row.id}
        onClick={() => onViewFitting(row)}
        className="hover:bg-white/[0.025] transition-colors cursor-pointer"
      >
        <td className="px-4 py-2.5 whitespace-nowrap">
          {row.jachrisCode ? (
            <div className="font-mono font-medium text-blue-400">{row.jachrisCode}</div>
          ) : (
            <span className="text-slate-600 italic">Missing</span>
          )}
          {row.isSample && <div className="text-[10px] text-amber-400">Sample</div>}
        </td>
        <td className="px-4 py-2.5 whitespace-nowrap">{renderMissing(row.regularCode, true)}</td>
        <td className="px-4 py-2.5 whitespace-nowrap">{renderMissing(getFittingCategory(row))}</td>
        <td className="px-4 py-2.5 whitespace-nowrap">{renderMissing(row.size, true)}</td>
        <td className="px-4 py-2.5 whitespace-nowrap">{renderMissing(row.angle)}</td>
        <td className="px-4 py-2.5 whitespace-nowrap">{renderMissing(row.hoseType)}</td>
        <td className="px-4 py-2.5 whitespace-nowrap">{renderMissing(row.gatesCode, true)}</td>
        <td className="px-4 py-2.5 whitespace-nowrap">
          {renderMissing(row.supplierItemCode, true)}
        </td>
        <td
          className="px-4 py-2.5 whitespace-nowrap text-right"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onViewFitting(row)}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded cursor-pointer"
              title="View details"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onEditFitting(row)}
                  className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-white/5 rounded cursor-pointer"
                  title="Edit fitting"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                {confirmDeleteId === row.id ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteFitting(row);
                      setConfirmDeleteId(null);
                    }}
                    className="px-2 py-1 text-[11px] bg-red-600 hover:bg-red-500 text-white rounded cursor-pointer"
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(row.id)}
                    className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-white/5 rounded cursor-pointer"
                    title="Delete fitting"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        </td>
      </tr>
    ));

  const renderTableHead = () => (
    <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
      <tr>
        <th className="px-4 py-3 font-medium whitespace-nowrap">
          <button
            type="button"
            onClick={() => handleSort('jachrisCode')}
            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
          >
            Jachris code
            <ArrowDownUp className="w-3 h-3" />
          </button>
        </th>
        <th className="px-4 py-3 font-medium whitespace-nowrap">
          <button
            type="button"
            onClick={() => handleSort('regularCode')}
            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
          >
            Regular code
            <ArrowDownUp className="w-3 h-3" />
          </button>
        </th>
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
        <th className="px-4 py-3 font-medium whitespace-nowrap">
          <button
            type="button"
            onClick={() => handleSort('angle')}
            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
          >
            Angle
            <ArrowDownUp className="w-3 h-3" />
          </button>
        </th>
        <th className="px-4 py-3 font-medium whitespace-nowrap">Hose type</th>
        <th className="px-4 py-3 font-medium whitespace-nowrap">Gates code</th>
        <th className="px-4 py-3 font-medium whitespace-nowrap">Hazmat / Supplier code</th>
        <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Actions</th>
      </tr>
    </thead>
  );

  return (
    <div className="space-y-5 min-w-0 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#1E2430]">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Fittings</h1>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {useClientPagination || viewMode === 'grouped'
              ? `${filteredResults.length.toLocaleString()} matching record(s) across ${
                  viewMode === 'grouped'
                    ? `${groupedSections.length} categor${groupedSections.length === 1 ? 'y' : 'ies'}`
                    : `${categories.length} categories`
                }`
              : `${totalCount.toLocaleString()} total records in Cloud Firestore`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Table vs By Category Segmented Toggle */}
          <div className="inline-flex bg-[#0E1118] border border-[#262D3B] rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                viewMode === 'grouped'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              By Category
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenImportExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#12161F] hover:bg-[#1A202D] border border-[#262D3B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Category Separation Strip */}
      {categoryCounts.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 max-w-full min-w-0">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('ALL');
              resetPagination();
            }}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#12161F] border-[#222834] text-slate-300 hover:text-white hover:border-[#343E52]'
            }`}
          >
            <span>All categories</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                categoryFilter === 'ALL' ? 'text-blue-100' : 'text-slate-500'
              }`}
            >
              {catalogue.length.toLocaleString()}
            </span>
          </button>

          {categoryCounts.map((cat) => {
            const active = categoryFilter === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat.name);
                  resetPagination();
                }}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#12161F] border-[#222834] text-slate-300 hover:text-white hover:border-[#343E52]'
                }`}
              >
                <span>{cat.name}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {cat.count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="bg-[#12161F] border border-[#222834] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 min-w-0">
        <div className="lg:col-span-2 relative min-w-0">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setClientPage(0);
            }}
            placeholder="Search fittings..."
            className="w-full pl-9 pr-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            resetPagination();
          }}
          aria-label="Filter by category"
          className="w-full min-w-0 px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-slate-200 focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">Any category</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={angleFilter}
          onChange={(e) => {
            setAngleFilter(e.target.value);
            resetPagination();
          }}
          aria-label="Filter by angle"
          className="w-full min-w-0 px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-slate-200 focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">Any angle</option>
          {angles.map((ang) => (
            <option key={ang} value={ang}>
              {ang}
            </option>
          ))}
        </select>

        <select
          value={hoseTypeFilter}
          onChange={(e) => {
            setHoseTypeFilter(e.target.value);
            resetPagination();
          }}
          aria-label="Filter by hose type"
          className="w-full min-w-0 px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-slate-200 focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">Any hose type</option>
          {hoseTypes.map((hose) => (
            <option key={hose} value={hose}>
              {hose}
            </option>
          ))}
        </select>
      </div>

      {/* Category-Separated View vs Flat 9-Column Table View */}
      {viewMode === 'grouped' ? (
        <div className="space-y-4">
          {groupedSections.length === 0 ? (
            <div className="bg-[#12161F] border border-[#222834] rounded-lg px-4 py-12 text-center space-y-2">
              <div className="text-sm text-slate-300 font-medium">No matching fittings found</div>
              <div className="text-xs text-slate-500">
                Adjust your search or category filters to view fittings.
              </div>
            </div>
          ) : (
            groupedSections.map((section) => {
              const isCollapsed = Boolean(collapsedGroups[section.category]);
              const limitCount =
                categoryFilter !== 'ALL'
                  ? expandedLimits[section.category] || 50
                  : expandedLimits[section.category] || 10;
              const visibleItems = section.items.slice(0, limitCount);
              const hasMoreInSection = section.items.length > visibleItems.length;

              return (
                <div
                  key={section.category}
                  className="bg-[#12161F] border border-[#222834] rounded-lg overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#0E121A] border-b border-[#222834]">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [section.category]: !prev[section.category],
                        }))
                      }
                      className="inline-flex items-center gap-2.5 text-left cursor-pointer group"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-white" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-white" />
                      )}
                      <span className="text-sm font-semibold text-white">{section.category}</span>
                      <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums text-slate-300 bg-[#171D29] border border-[#262F40] rounded">
                        {section.items.length.toLocaleString()}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter(section.category);
                        setViewMode('table');
                        resetPagination();
                      }}
                      className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      Open in table →
                    </button>
                  </div>

                  {!isCollapsed && (
                    <>
                      <div className="w-full overflow-x-auto max-h-[60vh] overflow-y-auto">
                        <table className="w-full min-w-[960px] text-left text-xs">
                          {renderTableHead()}
                          <tbody className="divide-y divide-[#1D2330]">
                            {renderTableRows(visibleItems)}
                          </tbody>
                        </table>
                      </div>

                      {hasMoreInSection && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0E1219] border-t border-[#222834] text-xs text-slate-400">
                          <span className="tabular-nums">
                            Showing {visibleItems.length.toLocaleString()} of{' '}
                            {section.items.length.toLocaleString()} in {section.category}
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLimits((prev) => ({
                                  ...prev,
                                  [section.category]: limitCount + 25,
                                }))
                              }
                              className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                            >
                              Show 25 more
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCategoryFilter(section.category);
                                setViewMode('table');
                                resetPagination();
                              }}
                              className="text-slate-300 hover:text-white cursor-pointer"
                            >
                              View full category table →
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Exact 9-Column Fittings Data Table */
        <div className="bg-[#12161F] border border-[#222834] rounded-lg overflow-hidden min-w-0">
          <div className="w-full overflow-x-auto max-h-[65vh] overflow-y-auto">
            <table className="w-full min-w-[960px] text-left text-xs">
              {renderTableHead()}
              <tbody className="divide-y divide-[#1D2330]">
                {loadingPage && !useClientPagination ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={9} className="px-4 py-3">
                        <div className="h-4 bg-[#191F2C] rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : displayedRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center space-y-2">
                      <div className="text-sm text-slate-300 font-medium">
                        No matching fittings found
                      </div>
                      <div className="text-xs text-slate-500">
                        Adjust your filters or import your Softr catalogue CSV/Excel file.
                      </div>
                    </td>
                  </tr>
                ) : (
                  renderTableRows(displayedRows)
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[#222834] bg-[#0E1219] text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  resetPagination();
                }}
                className="px-2 py-1 bg-[#090B0F] border border-[#262D3B] rounded text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="ml-2 tabular-nums">
                Page {(useClientPagination ? clientPage : pageIndex) + 1}
                {useClientPagination && filteredResults.length > 0
                  ? ` of ${Math.ceil(filteredResults.length / pageSize)}`
                  : ''}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => {
                  if (useClientPagination) {
                    setClientPage((p) => Math.max(0, p - 1));
                  } else {
                    setPageIndex((p) => Math.max(0, p - 1));
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#12161F] hover:bg-[#1B2230] border border-[#262D3B] rounded text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => {
                  if (useClientPagination) {
                    setClientPage((p) => p + 1);
                  } else if (nextCursor) {
                    setCursorStack((prev) => {
                      const updated = [...prev];
                      updated[pageIndex + 1] = nextCursor;
                      return updated;
                    });
                    setPageIndex((p) => p + 1);
                  } else {
                    setPageIndex((p) => p + 1);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#12161F] hover:bg-[#1B2230] border border-[#262D3B] rounded text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
