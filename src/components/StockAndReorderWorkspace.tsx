import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Flame,
  Layers,
  Loader2,
  PackageCheck,
  PackageX,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  FastMoverSettings,
  FittingRecord,
  StockAlertStatus,
  StockItemRecord,
  StockMainCategory,
} from '../types/fitting';
import { QuoteLineItem } from '../types/quote';
import {
  computeFastMoversKpis,
  computeInventoryAnalytics,
  DemandGroupRow,
  getFastMoverBadgeClasses,
  getStockAlertBadgeClasses,
  isFittingStockCategory,
} from '../lib/stockAnalytics';
import {
  exportClientRestockReportToCsv,
  exportClientRestockReportToExcel,
  exportFastMoversToCsv,
  exportFastMoversToExcel,
} from '../lib/spreadsheet';
import { STOCK_MAIN_CATEGORIES } from '../lib/stockClassifier';
import { normalizeBrandName } from '../lib/brandNormalization';
import {
  analyzeClientStockRows,
  ClientStockAnalysisResult,
  ClientStockAnalyzedItem,
  parseClientStockFile,
} from '../lib/clientStock';
import { applyClientStockQuantitiesToFirestore } from '../lib/firestoreService';
import { ScrollableContainer } from './ScrollableContainer';

interface StockAndReorderWorkspaceProps {
  stockItems: StockItemRecord[];
  catalogue: FittingRecord[];
  fastMoverSettings: FastMoverSettings;
  isAdmin: boolean;
  canViewFastMovers?: boolean;
  canViewInventoryAnalytics?: boolean;
  canViewPrices?: boolean;
  canConfigureThresholds?: boolean;
  clientAnalysis: ClientStockAnalysisResult | null;
  onClientAnalysisChange: (result: ClientStockAnalysisResult | null) => void;
  onOpenStockItem: (item: StockItemRecord) => void;
  onOpenThresholdSettings: () => void;
  onStockUpdated: () => Promise<void>;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
}

type WorkspaceSubView = 'REPLENISHMENT' | 'ANALYTICS';
type FastMoversFilterAlert = 'ALL' | 'NEEDS_REPLENISHMENT' | StockAlertStatus;
type ClientViewScope = 'ALL' | 'NEEDS_RESTOCKING' | 'MATCHED' | 'UNMATCHED';

type InsightTab = 'RESTOCK_PRIORITY' | 'TOP_MOVERS' | 'ZERO_DEMAND';
type MetricMode = 'totalMonthlyDemand' | 'fastMoverCount' | 'criticalOrReorderCount';
type SortKey = 'itemCode' | 'avgMonthlyDemand' | 'qtyOnHand' | 'restockOrValue';

interface TableRowEntry {
  item: StockItemRecord;
  clientMeta?: ClientStockAnalyzedItem;
}

interface StockTableSectionProps {
  title: string;
  subtitle: string;
  rowsData: TableRowEntry[];
  isClientMode: boolean;
  canViewPrices: boolean;
  pageSize: number;
  onSelect: (item: StockItemRecord) => void;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
}

const FastMoverTableSection: React.FC<StockTableSectionProps> = ({
  title,
  subtitle,
  rowsData,
  isClientMode,
  canViewPrices,
  pageSize,
  onSelect,
  onAddToQuote,
}) => {
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [rowsData.length, isClientMode]);

  const totalPages = Math.max(1, Math.ceil(rowsData.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const rows = rowsData.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <section className="bg-surface-1 border border-line rounded-lg overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2 bg-surface-0">
        <div>
          <h2 className="text-base font-semibold text-text">{title}</h2>
          <p className="text-sm text-text-muted">{subtitle}</p>
        </div>
        <div className="text-sm font-mono tabular-nums text-brand-700 dark:text-brand-300">
          {rowsData.length.toLocaleString()} items
        </div>
      </div>

      <ScrollableContainer direction="both" maxHeightClass="max-h-[32rem]">
        <table className="w-max min-w-full text-left text-sm border-collapse">
          <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Item Code</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Description</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Brand</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Avg Mthly Demand</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap text-right">
                {isClientMode ? 'Client Qty on Hand' : 'Qty on Hand'}
              </th>
              <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Min Stock</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Max Stock</th>
              {canViewPrices && (
                <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Average Cost</th>
              )}
              <th className="px-4 py-3 font-medium whitespace-nowrap">Fast Mover Status</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Stock Alert &amp; Replenish</th>
              {onAddToQuote && <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Quote</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={onAddToQuote ? 11 : 10} className="px-4 py-8 text-center text-text-muted">
                  No stock items match the active filters in this group.
                </td>
              </tr>
            ) : (
              rows.map(({ item, clientMeta }) => (
                <tr
                  key={clientMeta ? clientMeta.rowId : item.id}
                  onClick={() => onSelect(item)}
                  className="hover:bg-surface-2/60 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-mono font-semibold text-brand-700 dark:text-brand-300">
                      {item.itemCode || <span className="text-amber-600 dark:text-amber-400">(Missing)</span>}
                    </div>
                    {item.supplierItemCode &&
                      item.supplierItemCode.toUpperCase() !== item.itemCode.toUpperCase() && (
                        <div className="text-xs font-mono text-brand-700 dark:text-brand-300">
                          Supplier: {item.supplierItemCode}
                        </div>
                      )}
                    {clientMeta && clientMeta.matchedBy === 'UNMATCHED' && (
                      <div className="text-xs text-amber-600 dark:text-amber-400">Unmatched client item</div>
                    )}
                  </td>
                  <td className="px-4 py-3 max-w-[340px]">
                    <div className="text-text truncate" title={item.description}>
                      {item.description || <span className="text-text-muted">—</span>}
                    </div>
                    <div className="text-xs text-text-muted truncate">
                      {item.mainCategory} · {item.subcategory}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-text">
                    {normalizeBrandName(item.brand) || <span className="text-text-muted">—</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono font-semibold tabular-nums text-text">
                    {item.avgMonthlyDemand.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums">
                    <div
                      className={`font-semibold ${
                        item.qtyOnHand <= 0
                          ? 'text-red-700 dark:text-red-300'
                          : item.minStock > 0 && item.qtyOnHand <= item.minStock
                          ? 'text-orange-700 dark:text-orange-300'
                          : 'text-text'
                      }`}
                    >
                      {item.qtyOnHand.toLocaleString()}
                    </div>
                    {clientMeta && clientMeta.monthsOfCover !== null && (
                      <div className="text-xs text-text-muted">
                        {clientMeta.monthsOfCover} mo cover
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-text-muted">
                    {item.minStock.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-text-muted">
                    {item.maxStock.toLocaleString()}
                  </td>
                  {canViewPrices && (
                    <td className="px-4 py-3 whitespace-nowrap text-right font-mono tabular-nums text-text">
                      {item.averageCost.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  )}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded ${getFastMoverBadgeClasses(
                        item.fastMoverStatus,
                      )}`}
                    >
                      {item.fastMoverStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded ${getStockAlertBadgeClasses(
                          item.stockAlertStatus,
                        )}`}
                      >
                        {item.stockAlertStatus}
                      </span>
                      {(clientMeta ? clientMeta.suggestedRestockQty : item.recommendedReplenishment ?? 0) >
                        0 && (
                        <span className="text-xs font-mono tabular-nums text-orange-700 dark:text-orange-300 font-semibold">
                          +
                          {(clientMeta
                            ? clientMeta.suggestedRestockQty
                            : item.recommendedReplenishment ?? 0
                          ).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </td>
                  {onAddToQuote && (
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const qty = Math.max(
                            1,
                            clientMeta
                              ? clientMeta.suggestedRestockQty
                              : item.recommendedReplenishment ?? 1,
                          );
                          onAddToQuote([
                            {
                              source: 'catalogue',
                              itemCode: item.itemCode || '',
                              partNumber: item.gatesCode || item.regularCode || '',
                              supplierCode: item.supplierItemCode || item.jachrisCode || '',
                              description: item.description || item.itemCode,
                              brand: normalizeBrandName(item.brand) || 'Stock',
                              category: item.subcategory || item.mainCategory,
                              qty,
                              unit: item.uomCode || 'EA',
                              unitPrice:
                                canViewPrices && item.averageCost > 0 ? item.averageCost : null,
                              notes: `Stock Alert: ${item.stockAlertStatus}`,
                            },
                          ]);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-surface-2 hover:bg-brand-600/15 hover:text-brand-700 dark:hover:text-brand-300 text-text border border-line rounded cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        Quote
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </ScrollableContainer>

      {totalPages > 1 && (
        <div className="px-4 py-3 border-t border-line bg-surface-0 flex items-center justify-between text-sm text-text-muted">
          <span className="tabular-nums">
            Page {safePage + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-2 hover:bg-line text-text border border-line rounded disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              type="button"
              disabled={safePage + 1 >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-2 hover:bg-line text-text border border-line rounded disabled:opacity-40 cursor-pointer"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

function getAlertTextClass(status: StockItemRecord['stockAlertStatus']): string {
  switch (status) {
    case 'CRITICAL':
      return 'text-red-700 dark:text-red-400';
    case 'REORDER':
      return 'text-amber-700 dark:text-amber-300';
    case 'LOW STOCK':
      return 'text-amber-700 dark:text-amber-400';
    case 'ADEQUATE':
      return 'text-emerald-700 dark:text-emerald-400';
    default:
      return 'text-text-muted';
  }
}

function renderHorizontalBars(
  rows: Array<{ label: string; value: number; detail: string }>,
  barColor: string,
) {
  const maxVal = Math.max(1, ...rows.map((r) => r.value));
  const rowH = 34;
  const height = Math.max(76, rows.length * rowH + 8);

  return (
    <svg
      viewBox={`0 0 640 ${height}`}
      className="w-full h-auto overflow-visible"
      role="img"
      aria-label="Inventory breakdown bar chart"
    >
      {rows.map((r, idx) => {
        const y = idx * rowH + 6;
        const pct = r.value > 0 ? Math.max(0.02, r.value / maxVal) : 0;
        const barW = Math.round(pct * 290);
        return (
          <g key={`${r.label}-${idx}`}>
            <text
              x="0"
              y={y + 15}
              fill="var(--color-text)"
              fontSize="12"
              fontFamily="IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
            >
              {r.label.length > 28 ? `${r.label.slice(0, 26)}…` : r.label}
            </text>
            <rect x="215" y={y + 3} width="290" height="16" rx="2" fill="var(--color-surface-0)" />
            {barW > 0 && <rect x="215" y={y + 3} width={barW} height="16" rx="2" fill={barColor} />}
            <text
              x="515"
              y={y + 15}
              fill="var(--color-text)"
              fontSize="12"
              fontFamily="IBM Plex Mono, ui-monospace, monospace"
            >
              {r.detail}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export const StockAndReorderWorkspace: React.FC<StockAndReorderWorkspaceProps> = ({
  stockItems,
  catalogue,
  fastMoverSettings,
  isAdmin,
  canViewFastMovers = true,
  canViewInventoryAnalytics = true,
  canViewPrices = true,
  canConfigureThresholds = false,
  clientAnalysis,
  onClientAnalysisChange,
  onOpenStockItem,
  onOpenThresholdSettings,
  onStockUpdated,
  onAddToQuote,
}) => {
  const clientFileInputRef = useRef<HTMLInputElement | null>(null);

  const [subView, setSubView] = useState<WorkspaceSubView>(
    canViewFastMovers ? 'REPLENISHMENT' : 'ANALYTICS',
  );

  // Replenishment states
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | StockMainCategory>('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [alertFilter, setAlertFilter] = useState<FastMoversFilterAlert>('ALL');
  const [clientScope, setClientScope] = useState<ClientViewScope>('ALL');
  const [showFastMoversOnly, setShowFastMoversOnly] = useState(true);
  const [pageSize, setPageSize] = useState(25);
  const [parsingClientFile, setParsingClientFile] = useState(false);
  const [clientUploadError, setClientUploadError] = useState<string | null>(null);
  const [syncingToFirestore, setSyncingToFirestore] = useState(false);
  const [firestoreSyncResult, setFirestoreSyncResult] = useState<{
    stockUpdated: number;
    fittingsUpdated: number;
  } | null>(null);

  // Analytics states
  const [insightTab, setInsightTab] = useState<InsightTab>('RESTOCK_PRIORITY');
  const [metricMode, setMetricMode] = useState<MetricMode>('totalMonthlyDemand');
  const [sortKey, setSortKey] = useState<SortKey>('avgMonthlyDemand');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const isClientMode = Boolean(clientAnalysis);

  const activeEntries: TableRowEntry[] = useMemo(() => {
    if (clientAnalysis) {
      return clientAnalysis.items.map((ci) => ({
        item: ci.record,
        clientMeta: ci,
      }));
    }
    return stockItems.map((item) => ({ item }));
  }, [clientAnalysis, stockItems]);

  const activeStockList = useMemo(() => activeEntries.map((e) => e.item), [activeEntries]);
  const kpis = useMemo(() => computeFastMoversKpis(activeStockList), [activeStockList]);

  const { brands, brandCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of activeStockList) {
      const nb = normalizeBrandName(item.brand);
      if (nb) counts.set(nb, (counts.get(nb) || 0) + 1);
    }
    return {
      brands: Array.from(counts.keys()).sort((a, b) => a.localeCompare(b)),
      brandCounts: counts,
    };
  }, [activeStockList]);

  const filteredSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEntries
      .filter(({ item, clientMeta }) => {
        if (isClientMode && clientMeta) {
          if (clientScope === 'NEEDS_RESTOCKING' && !clientMeta.needsRestocking) return false;
          if (clientScope === 'MATCHED' && clientMeta.matchedBy === 'UNMATCHED') return false;
          if (clientScope === 'UNMATCHED' && clientMeta.matchedBy !== 'UNMATCHED') return false;
        }
        if (showFastMoversOnly && item.fastMoverStatus !== 'FAST MOVER') return false;
        if (categoryFilter !== 'ALL' && item.mainCategory !== categoryFilter) return false;
        if (brandFilter !== 'ALL' && normalizeBrandName(item.brand) !== brandFilter) return false;
        if (alertFilter === 'NEEDS_REPLENISHMENT') {
          if (
            item.stockAlertStatus !== 'CRITICAL' &&
            item.stockAlertStatus !== 'REORDER' &&
            item.stockAlertStatus !== 'LOW STOCK'
          ) {
            return false;
          }
        } else if (alertFilter !== 'ALL' && item.stockAlertStatus !== alertFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.itemCode.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          item.jachrisCode.toLowerCase().includes(q) ||
          item.regularCode.toLowerCase().includes(q) ||
          item.gatesCode.toLowerCase().includes(q) ||
          item.supplierItemCode.toLowerCase().includes(q) ||
          (clientMeta?.clientCode.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.item.avgMonthlyDemand - a.item.avgMonthlyDemand);
  }, [
    activeEntries,
    isClientMode,
    clientScope,
    showFastMoversOnly,
    categoryFilter,
    brandFilter,
    alertFilter,
    searchQuery,
  ]);

  const hoseItems = useMemo(
    () => filteredSorted.filter((e) => e.item.mainCategory === 'Hydraulic hoses'),
    [filteredSorted],
  );

  const fittingsAndComponentItems = useMemo(
    () =>
      filteredSorted.filter(
        ({ item }) =>
          isFittingStockCategory(item.mainCategory) ||
          item.mainCategory === 'Hydraulic components' ||
          (!showFastMoversOnly &&
            (item.mainCategory === 'Other workshop consumables' ||
              item.mainCategory === 'Unclassified')),
      ),
    [filteredSorted, showFastMoversOnly],
  );

  // Analytics calculations
  const effectiveMetricMode: MetricMode =
    !canViewFastMovers && metricMode === 'fastMoverCount' ? 'totalMonthlyDemand' : metricMode;
  const report = useMemo(() => computeInventoryAnalytics(stockItems), [stockItems]);
  const totalUnitsOnHand = useMemo(
    () => stockItems.reduce((sum, item) => sum + item.qtyOnHand, 0),
    [stockItems],
  );
  const totalMonthlyDemand = useMemo(
    () =>
      Math.round(
        report.demandByCategory.reduce((sum, c) => sum + c.totalMonthlyDemand, 0) * 10,
      ) / 10,
    [report.demandByCategory],
  );

  const restockPriorityItems = useMemo(() => {
    const map = new Map<string, StockItemRecord>();
    for (const item of report.highDemandZeroStock) map.set(item.id, item);
    for (const item of report.fastMoversInsufficientStock) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values()).sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand);
  }, [report.fastMoversInsufficientStock, report.highDemandZeroStock]);

  const topMoversItems = useMemo(() => {
    const map = new Map<string, StockItemRecord>();
    for (const item of [...report.top20Hoses, ...report.top20Fittings, ...report.top20Components]) {
      map.set(item.id, item);
    }
    return Array.from(map.values())
      .sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand)
      .slice(0, 25);
  }, [report.top20Hoses, report.top20Fittings, report.top20Components]);

  const zeroDemandItems = useMemo(() => {
    return [...report.zeroMonthlyDemandItems]
      .sort((a, b) =>
        canViewPrices
          ? b.qtyOnHand * b.averageCost - a.qtyOnHand * a.averageCost
          : b.qtyOnHand - a.qtyOnHand,
      )
      .slice(0, 50);
  }, [report.zeroMonthlyDemandItems, canViewPrices]);

  const rawTabItems = useMemo(() => {
    switch (insightTab) {
      case 'RESTOCK_PRIORITY':
        return restockPriorityItems;
      case 'TOP_MOVERS':
        return topMoversItems;
      case 'ZERO_DEMAND':
        return zeroDemandItems;
    }
  }, [insightTab, restockPriorityItems, topMoversItems, zeroDemandItems]);

  const sortedAnalyticsItems = useMemo(() => {
    const list = [...rawTabItems];
    list.sort((a, b) => {
      if (sortKey === 'itemCode') {
        const cmp = a.itemCode.localeCompare(b.itemCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortKey === 'restockOrValue') {
        const av =
          insightTab === 'ZERO_DEMAND'
            ? canViewPrices
              ? a.qtyOnHand * a.averageCost
              : a.qtyOnHand
            : a.recommendedReplenishment ?? 0;
        const bv =
          insightTab === 'ZERO_DEMAND'
            ? canViewPrices
              ? b.qtyOnHand * b.averageCost
              : b.qtyOnHand
            : b.recommendedReplenishment ?? 0;
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const diff = a[sortKey] - b[sortKey];
      return sortDir === 'asc' ? diff : -diff;
    });
    return list;
  }, [rawTabItems, sortKey, sortDir, insightTab, canViewPrices]);

  const sortedCategories: DemandGroupRow[] = useMemo(
    () =>
      [...report.demandByCategory].sort(
        (a, b) => b[effectiveMetricMode] - a[effectiveMetricMode],
      ),
    [report.demandByCategory, effectiveMetricMode],
  );

  const sortedBrands: DemandGroupRow[] = useMemo(
    () =>
      [...report.demandByBrand]
        .sort((a, b) => b[effectiveMetricMode] - a[effectiveMetricMode])
        .slice(0, 8),
    [report.demandByBrand, effectiveMetricMode],
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const formatMetricDetail = (row: DemandGroupRow) => {
    if (effectiveMetricMode === 'totalMonthlyDemand') {
      return `${row.totalMonthlyDemand.toLocaleString(undefined, { maximumFractionDigits: 1 })}/mo`;
    }
    if (effectiveMetricMode === 'fastMoverCount') {
      return `${row.fastMoverCount} fast`;
    }
    return `${row.criticalOrReorderCount} alerts`;
  };

  const handleClientFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setClientUploadError(null);
    setFirestoreSyncResult(null);
    setParsingClientFile(true);
    try {
      const parsed = await parseClientStockFile(file);
      if (parsed.rows.length === 0) {
        throw new Error('No valid stock rows were found in the uploaded file.');
      }
      const analysis = analyzeClientStockRows(
        file.name,
        parsed.rows,
        stockItems,
        catalogue,
        fastMoverSettings,
      );
      onClientAnalysisChange(analysis);
      setShowFastMoversOnly(false);
      setClientScope(analysis.summary.needsRestockingCount > 0 ? 'NEEDS_RESTOCKING' : 'ALL');
      setAlertFilter('ALL');
      setCategoryFilter('ALL');
      setBrandFilter('ALL');
    } catch (err) {
      setClientUploadError(
        err instanceof Error ? err.message : 'Unable to parse the uploaded client stock file.',
      );
    } finally {
      setParsingClientFile(false);
    }
  };

  const handleClearClientFile = () => {
    onClientAnalysisChange(null);
    setClientUploadError(null);
    setFirestoreSyncResult(null);
    setClientScope('ALL');
    setShowFastMoversOnly(true);
    setAlertFilter('ALL');
  };

  const handleApplyClientStockToFirestore = async () => {
    if (!isAdmin || !clientAnalysis) return;
    const matchedUpdates = clientAnalysis.items
      .filter((ci) => Boolean(ci.matchedStockId))
      .map((ci) => ({
        matchedStockId: ci.matchedStockId,
        matchedFittingId: ci.matchedFittingId,
        record: ci.record,
      }));

    if (matchedUpdates.length === 0) return;
    setSyncingToFirestore(true);
    setClientUploadError(null);
    try {
      const res = await applyClientStockQuantitiesToFirestore(matchedUpdates);
      setFirestoreSyncResult(res);
      await onStockUpdated();
    } catch (err) {
      setClientUploadError(
        err instanceof Error ? err.message : 'Failed to update Firestore stock quantities.',
      );
    } finally {
      setSyncingToFirestore(false);
    }
  };

  if (!canViewFastMovers && !canViewInventoryAnalytics) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-surface-1 border border-line rounded-lg p-6 space-y-2.5">
        <h2 className="text-lg font-semibold text-text">Stock &amp; Reorder Restricted</h2>
        <p className="text-sm text-text-muted">
          Fast movers, reorder intelligence, and inventory analytics are restricted to Admin and Main Admin accounts.
        </p>
      </div>
    );
  }

  const effectiveView: WorkspaceSubView =
    !canViewFastMovers
      ? 'ANALYTICS'
      : !canViewInventoryAnalytics
        ? 'REPLENISHMENT'
        : subView;

  return (
    <div className="space-y-6">
      <input
        ref={clientFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.txt"
        onChange={handleClientFileSelected}
        className="hidden"
      />

      {/* Unified Header + Sub-View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-text tracking-tight">
            Stock &amp; Reorder Intelligence
          </h1>
          <p className="text-sm text-text-muted mt-1 tabular-nums">
            Fast movers (&gt;{fastMoverSettings.hoseThreshold}/mo hoses · &gt;
            {fastMoverSettings.fittingComponentThreshold}/mo fittings) &amp; demand velocity across{' '}
            {stockItems.length.toLocaleString()} SKUs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewFastMovers && canViewInventoryAnalytics && (
            <div
              role="tablist"
              aria-label="Stock workspace view"
              className="inline-flex rounded-md border border-line bg-surface-1 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveView === 'REPLENISHMENT'}
                onClick={() => setSubView('REPLENISHMENT')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded transition-colors cursor-pointer ${
                  effectiveView === 'REPLENISHMENT'
                    ? 'bg-brand-600 text-white'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                <Flame className="w-4 h-4" />
                Replenishment &amp; Client Stock
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveView === 'ANALYTICS'}
                onClick={() => setSubView('ANALYTICS')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded transition-colors cursor-pointer ${
                  effectiveView === 'ANALYTICS'
                    ? 'bg-brand-600 text-white'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                Demand Analytics &amp; Charts
              </button>
            </div>
          )}

          {effectiveView === 'REPLENISHMENT' && (
            <>
              <button
                type="button"
                disabled={parsingClientFile}
                onClick={() => clientFileInputRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md disabled:opacity-50 cursor-pointer"
              >
                {parsingClientFile ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                {clientAnalysis ? 'Upload New Client Stock' : 'Upload Client Stock'}
              </button>

              {canConfigureThresholds && (
                <button
                  type="button"
                  onClick={onOpenThresholdSettings}
                  className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Thresholds
                </button>
              )}

              {clientAnalysis ? (
                <>
                  <button
                    type="button"
                    onClick={() => exportClientRestockReportToCsv(clientAnalysis.items)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportClientRestockReportToExcel(clientAnalysis.items)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Restock (.xlsx)
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={stockItems.length === 0}
                    onClick={() => exportFastMoversToCsv(stockItems)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    CSV
                  </button>
                  <button
                    type="button"
                    disabled={stockItems.length === 0}
                    onClick={() => exportFastMoversToExcel(stockItems)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Excel (.xlsx)
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {effectiveView === 'REPLENISHMENT' ? (
        <>
          {clientUploadError && (
            <div className="flex items-start justify-between gap-3 p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-lg text-sm text-red-800 dark:text-red-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{clientUploadError}</span>
              </div>
              <button
                type="button"
                onClick={() => setClientUploadError(null)}
                className="p-1 text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {clientAnalysis && (
            <div className="p-4 sm:p-5 bg-surface-1 border border-emerald-300 dark:border-emerald-700/50 rounded-lg space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700/60 rounded-md shrink-0">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-text truncate">
                        Client Stock Analysis: {clientAnalysis.summary.fileName}
                      </h2>
                      <span className="px-2 py-0.5 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 rounded">
                        Active Client View
                      </span>
                    </div>
                    <p className="text-sm text-text-muted mt-0.5 tabular-nums">
                      {clientAnalysis.summary.uniqueItemsCount.toLocaleString()} items analyzed ·{' '}
                      <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                        {clientAnalysis.summary.matchedCount.toLocaleString()} matched
                      </span>{' '}
                      to master catalogue ·{' '}
                      <span className="text-amber-700 dark:text-amber-300 font-medium">
                        {clientAnalysis.summary.unmatchedCount.toLocaleString()} unmatched
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isAdmin && clientAnalysis.summary.matchedCount > 0 && (
                    <button
                      type="button"
                      disabled={syncingToFirestore}
                      onClick={() => void handleApplyClientStockToFirestore()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
                    >
                      {syncingToFirestore ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      Apply Client Qtys to Firestore
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClearClientFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Return to Master Stock
                  </button>
                </div>
              </div>

              {firestoreSyncResult && (
                <div className="flex items-center gap-2 p-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded text-xs text-emerald-800 dark:text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    Firestore updated: {firestoreSyncResult.stockUpdated} stock items and{' '}
                    {firestoreSyncResult.fittingsUpdated} linked fittings now reflect uploaded client quantities.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="p-2.5 bg-surface-0 border border-line rounded">
                  <div className="text-text-muted">Needs Restocking</div>
                  <div className="text-lg font-bold font-mono text-orange-700 dark:text-orange-300 tabular-nums">
                    {clientAnalysis.summary.needsRestockingCount.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 bg-surface-0 border border-line rounded">
                  <div className="text-text-muted">Out of Stock (Critical)</div>
                  <div className="text-lg font-bold font-mono text-red-700 dark:text-red-300 tabular-nums">
                    {clientAnalysis.summary.criticalCount.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 bg-surface-0 border border-line rounded">
                  <div className="text-text-muted">Below Min (Reorder)</div>
                  <div className="text-lg font-bold font-mono text-amber-700 dark:text-amber-300 tabular-nums">
                    {(
                      clientAnalysis.summary.reorderCount + clientAnalysis.summary.lowStockCount
                    ).toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 bg-surface-0 border border-line rounded">
                  <div className="text-text-muted">Fast Movers Low</div>
                  <div className="text-lg font-bold font-mono text-brand-700 dark:text-brand-300 tabular-nums">
                    {clientAnalysis.summary.fastMoversNeedingRestockCount.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 bg-surface-0 border border-line rounded">
                  <div className="text-text-muted">Units to Restock</div>
                  <div className="text-lg font-bold font-mono text-text tabular-nums">
                    +{clientAnalysis.summary.totalRecommendedUnits.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 bg-surface-0 border border-line rounded">
                  <div className="text-text-muted">Adequate Stock</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {clientAnalysis.summary.adequateCount.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {(
                  [
                    {
                      id: 'NEEDS_RESTOCKING',
                      label: `Needs Restocking (${clientAnalysis.summary.needsRestockingCount})`,
                    },
                    {
                      id: 'ALL',
                      label: `All Client Items (${clientAnalysis.summary.uniqueItemsCount})`,
                    },
                    {
                      id: 'MATCHED',
                      label: `Matched to Catalogue (${clientAnalysis.summary.matchedCount})`,
                    },
                    {
                      id: 'UNMATCHED',
                      label: `Unmatched Items (${clientAnalysis.summary.unmatchedCount})`,
                    },
                  ] as Array<{ id: ClientViewScope; label: string }>
                ).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setClientScope(btn.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      clientScope === btn.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-surface-0 text-text-muted hover:text-text border border-line'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="p-4 bg-surface-1 border border-line border-t-2 border-t-brand-600/60 dark:border-t-brand-400/60 rounded-lg">
              <div className="flex items-center justify-between text-xs font-medium text-brand-700 dark:text-brand-300 uppercase tracking-wider">
                <span>Fast-Moving Hoses</span>
                <TrendingUp className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-text font-mono tabular-nums">
                {kpis.totalFastMovingHoses.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-text-muted">
                Demand &gt; {fastMoverSettings.hoseThreshold} / mo
              </div>
            </div>

            <div className="p-4 bg-surface-1 border border-line border-t-2 border-t-brand-600/60 dark:border-t-brand-400/60 rounded-lg">
              <div className="flex items-center justify-between text-xs font-medium text-brand-700 dark:text-brand-300 uppercase tracking-wider">
                <span>Fast-Moving Fittings</span>
                <Layers className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-text font-mono tabular-nums">
                {kpis.totalFastMovingFittings.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-text-muted">
                Demand &gt; {fastMoverSettings.fittingComponentThreshold} / mo
              </div>
            </div>

            <div className="p-4 bg-surface-1 border border-line border-t-2 border-t-brand-600/60 dark:border-t-brand-400/60 rounded-lg">
              <div className="flex items-center justify-between text-xs font-medium text-brand-700 dark:text-brand-300 uppercase tracking-wider">
                <span>Fast-Moving Components</span>
                <Flame className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-text font-mono tabular-nums">
                {kpis.totalFastMovingComponents.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-text-muted">
                Demand &gt; {fastMoverSettings.fittingComponentThreshold} / mo
              </div>
            </div>

            <div className="p-4 bg-surface-1 border border-line rounded-lg">
              <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
                Non-Fast-Moving
              </div>
              <div className="mt-2 text-2xl font-bold text-text font-mono tabular-nums">
                {kpis.totalNonFastMovingItems.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-text-muted">At or below threshold</div>
            </div>

            <div className="p-4 bg-surface-1 border border-line rounded-lg">
              <div className="flex items-center justify-between text-xs font-medium text-text-muted uppercase tracking-wider">
                <span>Zero Monthly Demand</span>
                <PackageX className="w-4 h-4 text-text-muted" />
              </div>
              <div className="mt-2 text-2xl font-bold text-text font-mono tabular-nums">
                {kpis.itemsWithZeroMonthlyDemand.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-text-muted">Avg Mth Demand = 0</div>
            </div>

            <div className="p-4 bg-surface-1 border border-orange-300 dark:border-orange-900/60 rounded-lg">
              <div className="flex items-center justify-between text-xs font-medium text-orange-700 dark:text-orange-300 uppercase tracking-wider">
                <span>Needs Replenishment</span>
                <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-orange-700 dark:text-orange-300 font-mono tabular-nums">
                {kpis.itemsRequiringReplenishment.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-text-muted">Critical, Reorder &amp; Low Stock</div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="p-4 bg-surface-1 border border-line rounded-lg space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2 relative">
                <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Item Code, Supplier Code, Description, or Brand..."
                  className="w-full pl-9 pr-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-brand-600 dark:focus:border-brand-400"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | StockMainCategory)}
                className="px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-600 dark:focus:border-brand-400"
              >
                <option value="ALL">All categories</option>
                {STOCK_MAIN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-600 dark:focus:border-brand-400"
              >
                <option value="ALL">All brands ({brands.length})</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b} ({(brandCounts.get(b) || 0).toLocaleString()})
                  </option>
                ))}
              </select>

              <select
                value={alertFilter}
                onChange={(e) => setAlertFilter(e.target.value as FastMoversFilterAlert)}
                className="px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-600 dark:focus:border-brand-400"
              >
                <option value="ALL">All stock statuses</option>
                <option value="NEEDS_REPLENISHMENT">Requiring replenishment (All alerts)</option>
                <option value="CRITICAL">CRITICAL (Qty = 0)</option>
                <option value="REORDER">REORDER (Qty &lt; Min)</option>
                <option value="LOW STOCK">LOW STOCK (Qty = Min)</option>
                <option value="ADEQUATE">ADEQUATE (Qty &gt; Min)</option>
                <option value="NO MIN">NO MIN (Zero Min &amp; Demand)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="inline-flex items-center gap-2 text-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFastMoversOnly}
                    onChange={(e) => setShowFastMoversOnly(e.target.checked)}
                    className="accent-brand-600"
                  />
                  Show Fast Movers only
                </label>
                <span className="text-xs text-text-muted">
                  Color guide: <span className="text-red-700 dark:text-red-400 font-medium">Red = Critical</span> ·{' '}
                  <span className="text-orange-700 dark:text-orange-400 font-medium">Orange = Reorder / Low stock</span> ·{' '}
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">Green = Adequate</span>
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {!isClientMode && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-text-muted">
                    <PackageCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Upload a client CSV/Excel stock file to check restocking
                  </span>
                )}
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2.5 py-1.5 bg-surface-0 border border-line rounded text-sm text-text"
                >
                  <option value={15}>15 rows / page</option>
                  <option value={25}>25 rows / page</option>
                  <option value={50}>50 rows / page</option>
                  <option value={100}>100 rows / page</option>
                </select>
              </div>
            </div>
          </div>

          <FastMoverTableSection
            title={isClientMode ? 'Client stock — hydraulic hoses' : 'Fast-moving hoses'}
            subtitle={`Hydraulic hoses sorted by Average Monthly Demand · Threshold > ${fastMoverSettings.hoseThreshold}/mo`}
            rowsData={hoseItems}
            isClientMode={isClientMode}
            canViewPrices={canViewPrices}
            pageSize={pageSize}
            onSelect={onOpenStockItem}
            onAddToQuote={onAddToQuote}
          />

          <FastMoverTableSection
            title={
              isClientMode
                ? 'Client stock — fittings, couplings & components'
                : 'Fast-moving fittings and components'
            }
            subtitle={`Hydraulic fittings, couplings, accessories & components · Threshold > ${fastMoverSettings.fittingComponentThreshold}/mo`}
            rowsData={fittingsAndComponentItems}
            isClientMode={isClientMode}
            canViewPrices={canViewPrices}
            pageSize={pageSize}
            onSelect={onOpenStockItem}
            onAddToQuote={onAddToQuote}
          />
        </>
      ) : (
        <>
          {/* Metric Switcher for Charts */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-text-muted">
              Category &amp; brand velocity breakdown
            </span>
            <div className="inline-flex bg-surface-0 border border-line rounded-md p-0.5">
              {(
                [
                  { id: 'totalMonthlyDemand', label: 'Monthly Demand' },
                  ...(canViewFastMovers
                    ? [{ id: 'fastMoverCount' as MetricMode, label: 'Fast Movers' }]
                    : []),
                  { id: 'criticalOrReorderCount', label: 'Reorder Alerts' },
                ] as Array<{ id: MetricMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetricMode(m.id)}
                  className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    effectiveMetricMode === m.id
                      ? 'bg-brand-600 text-white'
                      : 'text-text-muted hover:text-text'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4-Metric Analytics KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-surface-1 border border-line border-t-2 border-t-line rounded-lg p-4">
              <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
                {canViewPrices ? 'Stock On-Hand Value' : 'Total Units On Hand'}
              </div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-text">
                {canViewPrices
                  ? report.kpis.totalStockValue.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  : totalUnitsOnHand.toLocaleString()}
              </div>
            </div>

            <div className="bg-surface-1 border border-line border-t-2 border-t-brand-600/60 dark:border-t-brand-400/60 rounded-lg p-4">
              <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
                Monthly Demand Units
              </div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-brand-700 dark:text-brand-400">
                {totalMonthlyDemand.toLocaleString()}
              </div>
            </div>

            <div className="bg-surface-1 border border-line border-t-2 border-t-amber-500/60 rounded-lg p-4">
              <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
                Urgent Restock SKUs
              </div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {restockPriorityItems.length.toLocaleString()}
              </div>
            </div>

            <div className="bg-surface-1 border border-line border-t-2 border-t-line rounded-lg p-4">
              <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
                Zero-Demand SKUs
              </div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-text">
                {report.kpis.itemsWithZeroMonthlyDemand.toLocaleString()}
              </div>
            </div>
          </div>

          {/* 2-Column Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-surface-1 border border-line rounded-lg p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-text">By Product Category</h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Hydraulic category breakdown across active stock
                </p>
              </div>
              {sortedCategories.length > 0 ? (
                renderHorizontalBars(
                  sortedCategories.map((c) => ({
                    label: c.label,
                    value: c[effectiveMetricMode],
                    detail: formatMetricDetail(c),
                  })),
                  effectiveMetricMode === 'criticalOrReorderCount' ? '#f59e0b' : '#0F7D6F',
                )
              ) : (
                <div className="text-sm text-text-muted py-6 text-center">No stock data available.</div>
              )}
            </section>

            <section className="bg-surface-1 border border-line rounded-lg p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-text">Top 8 Brands</h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Leading manufacturer &amp; supplier lines
                </p>
              </div>
              {sortedBrands.length > 0 ? (
                renderHorizontalBars(
                  sortedBrands.map((b) => ({
                    label: b.label,
                    value: b[effectiveMetricMode],
                    detail: formatMetricDetail(b),
                  })),
                  effectiveMetricMode === 'criticalOrReorderCount' ? '#f59e0b' : '#10b981',
                )
              ) : (
                <div className="text-sm text-text-muted py-6 text-center">No brand data available.</div>
              )}
            </section>
          </div>

          {/* Actionable Stock Insights Table */}
          <section className="bg-surface-1 border border-line rounded-lg overflow-hidden">
            <div className="px-4 border-b border-line bg-surface-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    {
                      id: 'RESTOCK_PRIORITY',
                      label: 'Restock Priority',
                      count: restockPriorityItems.length,
                    },
                    {
                      id: 'TOP_MOVERS',
                      label: 'Top Movers',
                      count: topMoversItems.length,
                    },
                    {
                      id: 'ZERO_DEMAND',
                      label: canViewPrices ? 'Zero Demand (Top Value)' : 'Zero Demand SKUs',
                      count: report.zeroMonthlyDemandItems.length,
                    },
                  ] as Array<{ id: InsightTab; label: string; count: number }>
                ).map((t) => {
                  const active = insightTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setInsightTab(t.id);
                        setSortKey(t.id === 'ZERO_DEMAND' ? 'restockOrValue' : 'avgMonthlyDemand');
                        setSortDir('desc');
                      }}
                      className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-brand-600 dark:border-brand-400 text-text'
                          : 'border-transparent text-text-muted hover:text-text'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`ml-2 font-mono text-xs tabular-nums ${
                          active ? 'text-brand-700 dark:text-brand-400' : 'text-text-muted'
                        }`}
                      >
                        {t.count.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-text-muted py-2">
                Click any row to inspect or classify in Hoses &amp; Fittings
              </span>
            </div>

            <ScrollableContainer direction="both" maxHeightClass="max-h-[30rem]">
              <table className="w-max min-w-full text-left text-sm border-collapse">
                <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                  <tr>
                    <th
                      onClick={() => toggleSort('itemCode')}
                      className="px-4 py-3 font-medium whitespace-nowrap cursor-pointer hover:text-text"
                    >
                      <span className="inline-flex items-center gap-1">
                        Item Code <ArrowDownUp className="w-3.5 h-3.5" />
                      </span>
                    </th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Description</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Category</th>
                    <th
                      onClick={() => toggleSort('avgMonthlyDemand')}
                      className="px-4 py-3 font-medium whitespace-nowrap text-right cursor-pointer hover:text-text"
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        Demand / mo <ArrowDownUp className="w-3.5 h-3.5" />
                      </span>
                    </th>
                    <th
                      onClick={() => toggleSort('qtyOnHand')}
                      className="px-4 py-3 font-medium whitespace-nowrap text-right cursor-pointer hover:text-text"
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        On Hand <ArrowDownUp className="w-3.5 h-3.5" />
                      </span>
                    </th>
                    <th
                      onClick={() => toggleSort('restockOrValue')}
                      className="px-4 py-3 font-medium whitespace-nowrap text-right cursor-pointer hover:text-text"
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        {insightTab === 'ZERO_DEMAND'
                          ? canViewPrices
                            ? 'Stock Value'
                            : 'Min / Max'
                          : 'Restock Qty'}
                        <ArrowDownUp className="w-3.5 h-3.5" />
                      </span>
                    </th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
                    {onAddToQuote && <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Quote</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sortedAnalyticsItems.length === 0 ? (
                    <tr>
                      <td colSpan={onAddToQuote ? 8 : 7} className="px-4 py-10 text-center text-text-muted">
                        No records in this view.
                      </td>
                    </tr>
                  ) : (
                    sortedAnalyticsItems.slice(0, 100).map((item) => {
                      const tiedValue = item.qtyOnHand * item.averageCost;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => onOpenStockItem(item)}
                          className="hover:bg-surface-2 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-2.5 whitespace-nowrap font-mono font-semibold text-brand-700 dark:text-brand-400">
                            {item.itemCode || <span className="text-amber-700 dark:text-amber-400">(Missing)</span>}
                          </td>
                          <td
                            className="px-4 py-2.5 max-w-[340px] truncate text-text"
                            title={item.description}
                          >
                            {item.description || '—'}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <div className="text-text">{item.subcategory}</div>
                            {item.brand && <div className="text-xs text-text-muted">{item.brand}</div>}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-right font-mono font-semibold tabular-nums text-text">
                            {item.avgMonthlyDemand.toFixed(1)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-right font-mono tabular-nums text-text">
                            {item.qtyOnHand.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                            {insightTab === 'ZERO_DEMAND' ? (
                              canViewPrices ? (
                                <span className="text-text">
                                  {tiedValue.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </span>
                              ) : (
                                <span className="text-text-muted">
                                  {item.minStock.toLocaleString()} / {item.maxStock.toLocaleString()}
                                </span>
                              )
                            ) : item.recommendedReplenishment !== null &&
                              item.recommendedReplenishment > 0 ? (
                              `+${item.recommendedReplenishment.toLocaleString()}`
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold uppercase tracking-wide ${getAlertTextClass(
                                item.stockAlertStatus,
                              )}`}
                            >
                              {item.stockAlertStatus}
                            </span>
                          </td>
                          {onAddToQuote && (
                            <td className="px-4 py-2.5 whitespace-nowrap text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAddToQuote([
                                    {
                                      source: 'catalogue',
                                      itemCode: item.itemCode || '',
                                      partNumber: item.gatesCode || item.regularCode || '',
                                      supplierCode: item.supplierItemCode || item.jachrisCode || '',
                                      description: item.description || item.itemCode,
                                      brand: normalizeBrandName(item.brand) || 'Stock',
                                      category: item.subcategory || item.mainCategory,
                                      qty: Math.max(1, item.recommendedReplenishment ?? 1),
                                      unit: item.uomCode || 'EA',
                                      unitPrice:
                                        canViewPrices && item.averageCost > 0
                                          ? item.averageCost
                                          : null,
                                    },
                                  ]);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-surface-2 hover:bg-brand-600/15 hover:text-brand-700 dark:hover:text-brand-300 text-text border border-line rounded cursor-pointer transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                                Quote
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </ScrollableContainer>
          </section>
        </>
      )}
    </div>
  );
};
