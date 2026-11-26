import React, { useMemo, useState } from 'react';
import { ArrowDownUp, BarChart3 } from 'lucide-react';
import { StockItemRecord } from '../types/fitting';
import { computeInventoryAnalytics, DemandGroupRow } from '../lib/stockAnalytics';
import { ScrollableContainer } from './ScrollableContainer';

interface InventoryAnalyticsProps {
  stockItems: StockItemRecord[];
  canViewInventoryAnalytics?: boolean;
  canViewFastMovers?: boolean;
  canViewPrices?: boolean;
  onOpenStockItem: (item: StockItemRecord) => void;
}

type InsightTab = 'RESTOCK_PRIORITY' | 'TOP_MOVERS' | 'ZERO_DEMAND';
type MetricMode = 'totalMonthlyDemand' | 'fastMoverCount' | 'criticalOrReorderCount';
type SortKey = 'itemCode' | 'avgMonthlyDemand' | 'qtyOnHand' | 'restockOrValue';

function getAlertTextClass(status: StockItemRecord['stockAlertStatus']): string {
  switch (status) {
    case 'CRITICAL':
      return 'text-red-400';
    case 'REORDER':
      return 'text-orange-400';
    case 'LOW STOCK':
      return 'text-amber-400';
    case 'ADEQUATE':
      return 'text-emerald-400';
    default:
      return 'text-slate-400';
  }
}

function renderHorizontalBars(
  rows: Array<{ label: string; value: number; detail: string }>,
  barColor: string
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
              fill="#cbd5e1"
              fontSize="12"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {r.label.length > 28 ? `${r.label.slice(0, 26)}…` : r.label}
            </text>
            <rect x="215" y={y + 3} width="290" height="16" rx="2" fill="#090B0F" />
            {barW > 0 && <rect x="215" y={y + 3} width={barW} height="16" rx="2" fill={barColor} />}
            <text
              x="515"
              y={y + 15}
              fill="#f8fafc"
              fontSize="12"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {r.detail}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export const InventoryAnalytics: React.FC<InventoryAnalyticsProps> = ({
  stockItems,
  canViewInventoryAnalytics = true,
  canViewFastMovers = true,
  canViewPrices = true,
  onOpenStockItem,
}) => {
  const [activeTab, setActiveTab] = useState<InsightTab>('RESTOCK_PRIORITY');
  const [metricMode, setMetricMode] = useState<MetricMode>('totalMonthlyDemand');
  const [sortKey, setSortKey] = useState<SortKey>('avgMonthlyDemand');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const effectiveMetricMode: MetricMode =
    !canViewFastMovers && metricMode === 'fastMoverCount' ? 'totalMonthlyDemand' : metricMode;

  const report = useMemo(() => computeInventoryAnalytics(stockItems), [stockItems]);

  const totalUnitsOnHand = useMemo(
    () => stockItems.reduce((sum, item) => sum + item.qtyOnHand, 0),
    [stockItems]
  );

  const totalMonthlyDemand = useMemo(
    () =>
      Math.round(
        report.demandByCategory.reduce((sum, c) => sum + c.totalMonthlyDemand, 0) * 10
      ) / 10,
    [report.demandByCategory]
  );

  // Deduplicated priority list: urgent fast movers + zero-stock demand items
  const restockPriorityItems = useMemo(() => {
    const map = new Map<string, StockItemRecord>();
    for (const item of report.highDemandZeroStock) {
      map.set(item.id, item);
    }
    for (const item of report.fastMoversInsufficientStock) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values()).sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand);
  }, [report.fastMoversInsufficientStock, report.highDemandZeroStock]);

  // Combined top 25 movers across hoses, fittings & components
  const topMoversItems = useMemo(() => {
    const map = new Map<string, StockItemRecord>();
    for (const item of [...report.top20Hoses, ...report.top20Fittings, ...report.top20Components]) {
      map.set(item.id, item);
    }
    return Array.from(map.values())
      .sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand)
      .slice(0, 25);
  }, [report.top20Hoses, report.top20Fittings, report.top20Components]);

  // Top stagnant stock ranked by tied-up capital (or on-hand qty when prices are hidden)
  const zeroDemandItems = useMemo(() => {
    return [...report.zeroMonthlyDemandItems]
      .sort((a, b) =>
        canViewPrices
          ? b.qtyOnHand * b.averageCost - a.qtyOnHand * a.averageCost
          : b.qtyOnHand - a.qtyOnHand
      )
      .slice(0, 50);
  }, [report.zeroMonthlyDemandItems, canViewPrices]);

  const rawTabItems = useMemo(() => {
    switch (activeTab) {
      case 'RESTOCK_PRIORITY':
        return restockPriorityItems;
      case 'TOP_MOVERS':
        return topMoversItems;
      case 'ZERO_DEMAND':
        return zeroDemandItems;
    }
  }, [activeTab, restockPriorityItems, topMoversItems, zeroDemandItems]);

  const sortedItems = useMemo(() => {
    const list = [...rawTabItems];
    list.sort((a, b) => {
      if (sortKey === 'itemCode') {
        const cmp = a.itemCode.localeCompare(b.itemCode);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortKey === 'restockOrValue') {
        const av =
          activeTab === 'ZERO_DEMAND'
            ? canViewPrices
              ? a.qtyOnHand * a.averageCost
              : a.qtyOnHand
            : a.recommendedReplenishment ?? 0;
        const bv =
          activeTab === 'ZERO_DEMAND'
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
  }, [rawTabItems, sortKey, sortDir, activeTab, canViewPrices]);

  const sortedCategories: DemandGroupRow[] = useMemo(
    () =>
      [...report.demandByCategory].sort(
        (a, b) => b[effectiveMetricMode] - a[effectiveMetricMode]
      ),
    [report.demandByCategory, effectiveMetricMode]
  );

  const sortedBrands: DemandGroupRow[] = useMemo(
    () =>
      [...report.demandByBrand]
        .sort((a, b) => b[effectiveMetricMode] - a[effectiveMetricMode])
        .slice(0, 8),
    [report.demandByBrand, effectiveMetricMode]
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

  if (!canViewInventoryAnalytics) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-[#12161F] border border-[#252C3A] rounded-lg p-6 space-y-2.5">
        <h2 className="text-lg font-semibold text-white">Inventory Analytics Restricted</h2>
        <p className="text-sm text-slate-400">
          Inventory Analytics and demand velocity reports are restricted to Admin and Main Admin accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-[#1E2430]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-blue-400" />
            Inventory Analytics
          </h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            Demand velocity and restock signals across {stockItems.length.toLocaleString()} stock records
          </p>
        </div>

        {/* Segmented Metric Switcher */}
        <div className="inline-flex bg-[#0E1118] border border-[#262D3B] rounded-md p-0.5 self-start">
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
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Metric KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#12161F] border border-[#222834] rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            {canViewPrices ? 'Stock On-Hand Value' : 'Total Units On Hand'}
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-white">
            {canViewPrices
              ? report.kpis.totalStockValue.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              : totalUnitsOnHand.toLocaleString()}
          </div>
        </div>

        <div className="bg-[#12161F] border border-[#222834] rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Monthly Demand Units
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-blue-400">
            {totalMonthlyDemand.toLocaleString()}
          </div>
        </div>

        <div className="bg-[#12161F] border border-[#222834] rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Urgent Restock SKUs
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-orange-400">
            {restockPriorityItems.length.toLocaleString()}
          </div>
        </div>

        <div className="bg-[#12161F] border border-[#222834] rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Zero-Demand SKUs
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-300">
            {report.kpis.itemsWithZeroMonthlyDemand.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Focused 2-Column Visual Charts (No duplicate tables beneath) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="bg-[#12161F] border border-[#222834] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">By Product Category</h2>
            <p className="text-xs text-slate-400 mt-0.5">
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
              effectiveMetricMode === 'criticalOrReorderCount' ? '#f97316' : '#2563eb'
            )
          ) : (
            <div className="text-sm text-slate-400 py-6 text-center">No stock data available.</div>
          )}
        </section>

        <section className="bg-[#12161F] border border-[#222834] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">Top 8 Brands</h2>
            <p className="text-xs text-slate-400 mt-0.5">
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
              effectiveMetricMode === 'criticalOrReorderCount' ? '#f97316' : '#10b981'
            )
          ) : (
            <div className="text-sm text-slate-400 py-6 text-center">No brand data available.</div>
          )}
        </section>
      </div>

      {/* Actionable Stock Insights Table (3 Focused Tabs) */}
      <section className="bg-[#12161F] border border-[#222834] rounded-lg overflow-hidden">
        <div className="px-4 border-b border-[#222834] bg-[#0E1118] flex flex-wrap items-center justify-between gap-2">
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
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setSortKey(t.id === 'ZERO_DEMAND' ? 'restockOrValue' : 'avgMonthlyDemand');
                    setSortDir('desc');
                  }}
                  className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-blue-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`ml-2 font-mono text-xs tabular-nums ${
                      active ? 'text-blue-400' : 'text-slate-500'
                    }`}
                  >
                    {t.count.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500 py-2">
            Click any row to inspect or classify in Catalogue
          </span>
        </div>

        <ScrollableContainer direction="both" maxHeightClass="max-h-[30rem]">
          <table className="w-max min-w-full text-left text-sm border-collapse">
            <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
              <tr>
                <th
                  onClick={() => toggleSort('itemCode')}
                  className="px-4 py-3 font-medium whitespace-nowrap cursor-pointer hover:text-white"
                >
                  <span className="inline-flex items-center gap-1">
                    Item Code <ArrowDownUp className="w-3.5 h-3.5" />
                  </span>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Description</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Category</th>
                <th
                  onClick={() => toggleSort('avgMonthlyDemand')}
                  className="px-4 py-3 font-medium whitespace-nowrap text-right cursor-pointer hover:text-white"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Demand / mo <ArrowDownUp className="w-3.5 h-3.5" />
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('qtyOnHand')}
                  className="px-4 py-3 font-medium whitespace-nowrap text-right cursor-pointer hover:text-white"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    On Hand <ArrowDownUp className="w-3.5 h-3.5" />
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('restockOrValue')}
                  className="px-4 py-3 font-medium whitespace-nowrap text-right cursor-pointer hover:text-white"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    {activeTab === 'ZERO_DEMAND'
                      ? canViewPrices
                        ? 'Stock Value'
                        : 'Min / Max'
                      : 'Restock Qty'}
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  </span>
                </th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D2330]">
              {sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No records in this view.
                  </td>
                </tr>
              ) : (
                sortedItems.slice(0, 100).map((item) => {
                  const tiedValue = item.qtyOnHand * item.averageCost;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onOpenStockItem(item)}
                      className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap font-mono font-semibold text-blue-400">
                        {item.itemCode || <span className="text-amber-400">(Missing)</span>}
                      </td>
                      <td
                        className="px-4 py-2.5 max-w-[340px] truncate text-slate-200"
                        title={item.description}
                      >
                        {item.description || '—'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="text-slate-200">{item.subcategory}</div>
                        {item.brand && (
                          <div className="text-xs text-slate-400">{item.brand}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-right font-mono font-semibold tabular-nums text-white">
                        {item.avgMonthlyDemand.toFixed(1)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-right font-mono tabular-nums text-slate-200">
                        {item.qtyOnHand.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-right font-mono tabular-nums text-orange-300">
                        {activeTab === 'ZERO_DEMAND' ? (
                          canViewPrices ? (
                            <span className="text-slate-200">
                              {tiedValue.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                          ) : (
                            <span className="text-slate-300">
                              {item.minStock.toLocaleString()} / {item.maxStock.toLocaleString()}
                            </span>
                          )
                        ) : item.recommendedReplenishment !== null &&
                          item.recommendedReplenishment > 0 ? (
                          `+${item.recommendedReplenishment.toLocaleString()}`
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold uppercase tracking-wide ${getAlertTextClass(
                            item.stockAlertStatus
                          )}`}
                        >
                          {item.stockAlertStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollableContainer>
      </section>
    </div>
  );
};
