import { StockItemRecord, StockMainCategory } from '../types/fitting';
import { normalizeBrandName } from './brandNormalization';

export interface FastMoversKpis {
  totalFastMovingHoses: number;
  totalFastMovingFittings: number;
  totalFastMovingComponents: number;
  totalNonFastMovingItems: number;
  itemsWithZeroMonthlyDemand: number;
  itemsRequiringReplenishment: number;
  totalStockItems: number;
  totalStockValue: number;
}

export interface DemandGroupRow {
  label: string;
  itemCount: number;
  fastMoverCount: number;
  totalMonthlyDemand: number;
  totalQtyOnHand: number;
  criticalOrReorderCount: number;
}

export interface InventoryAnalyticsReport {
  kpis: FastMoversKpis;
  top20Hoses: StockItemRecord[];
  top20Fittings: StockItemRecord[];
  top20Components: StockItemRecord[];
  fastMoversInsufficientStock: StockItemRecord[];
  highDemandZeroStock: StockItemRecord[];
  zeroMonthlyDemandItems: StockItemRecord[];
  demandByCategory: DemandGroupRow[];
  demandByBrand: DemandGroupRow[];
}

export function isFittingStockCategory(cat: StockMainCategory): boolean {
  return (
    cat === 'Hydraulic fittings and adapters' ||
    cat === 'Hydraulic couplings' ||
    cat === 'Hydraulic accessories'
  );
}

export function requiresReplenishmentAlert(item: StockItemRecord): boolean {
  return (
    item.stockAlertStatus === 'CRITICAL' ||
    item.stockAlertStatus === 'REORDER' ||
    item.stockAlertStatus === 'LOW STOCK'
  );
}

export function computeFastMoversKpis(items: StockItemRecord[]): FastMoversKpis {
  let totalFastMovingHoses = 0;
  let totalFastMovingFittings = 0;
  let totalFastMovingComponents = 0;
  let totalNonFastMovingItems = 0;
  let itemsWithZeroMonthlyDemand = 0;
  let itemsRequiringReplenishment = 0;
  let totalStockValue = 0;

  for (const item of items) {
    if (item.fastMoverStatus === 'FAST MOVER') {
      if (item.mainCategory === 'Hydraulic hoses') {
        totalFastMovingHoses++;
      } else if (isFittingStockCategory(item.mainCategory)) {
        totalFastMovingFittings++;
      } else if (item.mainCategory === 'Hydraulic components') {
        totalFastMovingComponents++;
      }
    } else {
      totalNonFastMovingItems++;
    }

    if (item.avgMonthlyDemand <= 0) {
      itemsWithZeroMonthlyDemand++;
    }
    if (requiresReplenishmentAlert(item)) {
      itemsRequiringReplenishment++;
    }
    if (item.qtyOnHand > 0 && item.averageCost > 0) {
      totalStockValue += item.qtyOnHand * item.averageCost;
    }
  }

  return {
    totalFastMovingHoses,
    totalFastMovingFittings,
    totalFastMovingComponents,
    totalNonFastMovingItems,
    itemsWithZeroMonthlyDemand,
    itemsRequiringReplenishment,
    totalStockItems: items.length,
    totalStockValue: Math.round(totalStockValue * 100) / 100,
  };
}

export function computeInventoryAnalytics(items: StockItemRecord[]): InventoryAnalyticsReport {
  const kpis = computeFastMoversKpis(items);
  const byDemandDesc = [...items].sort((a, b) => b.avgMonthlyDemand - a.avgMonthlyDemand);

  const top20Hoses = byDemandDesc
    .filter((i) => i.mainCategory === 'Hydraulic hoses')
    .slice(0, 20);

  const top20Fittings = byDemandDesc
    .filter((i) => isFittingStockCategory(i.mainCategory))
    .slice(0, 20);

  const top20Components = byDemandDesc
    .filter((i) => i.mainCategory === 'Hydraulic components')
    .slice(0, 20);

  const fastMoversInsufficientStock = byDemandDesc.filter(
    (i) => i.fastMoverStatus === 'FAST MOVER' && requiresReplenishmentAlert(i)
  );

  const highDemandZeroStock = byDemandDesc.filter(
    (i) => i.avgMonthlyDemand > 0 && i.qtyOnHand <= 0
  );

  const zeroMonthlyDemandItems = items
    .filter((i) => i.avgMonthlyDemand <= 0)
    .sort((a, b) => b.qtyOnHand - a.qtyOnHand);

  const categoryMap = new Map<string, DemandGroupRow>();
  const brandMap = new Map<string, DemandGroupRow>();

  for (const item of items) {
    const catKey = item.mainCategory;
    const catEntry = categoryMap.get(catKey) || {
      label: catKey,
      itemCount: 0,
      fastMoverCount: 0,
      totalMonthlyDemand: 0,
      totalQtyOnHand: 0,
      criticalOrReorderCount: 0,
    };
    catEntry.itemCount++;
    if (item.fastMoverStatus === 'FAST MOVER') catEntry.fastMoverCount++;
    catEntry.totalMonthlyDemand += item.avgMonthlyDemand;
    catEntry.totalQtyOnHand += item.qtyOnHand;
    if (requiresReplenishmentAlert(item)) catEntry.criticalOrReorderCount++;
    categoryMap.set(catKey, catEntry);

    const brandKey = normalizeBrandName(item.brand) || '(Unbranded / Blank)';
    const brandEntry = brandMap.get(brandKey) || {
      label: brandKey,
      itemCount: 0,
      fastMoverCount: 0,
      totalMonthlyDemand: 0,
      totalQtyOnHand: 0,
      criticalOrReorderCount: 0,
    };
    brandEntry.itemCount++;
    if (item.fastMoverStatus === 'FAST MOVER') brandEntry.fastMoverCount++;
    brandEntry.totalMonthlyDemand += item.avgMonthlyDemand;
    brandEntry.totalQtyOnHand += item.qtyOnHand;
    if (requiresReplenishmentAlert(item)) brandEntry.criticalOrReorderCount++;
    brandMap.set(brandKey, brandEntry);
  }

  const demandByCategory = Array.from(categoryMap.values())
    .map((r) => ({
      ...r,
      totalMonthlyDemand: Math.round(r.totalMonthlyDemand * 100) / 100,
      totalQtyOnHand: Math.round(r.totalQtyOnHand * 100) / 100,
    }))
    .sort((a, b) => b.totalMonthlyDemand - a.totalMonthlyDemand);

  const demandByBrand = Array.from(brandMap.values())
    .map((r) => ({
      ...r,
      totalMonthlyDemand: Math.round(r.totalMonthlyDemand * 100) / 100,
      totalQtyOnHand: Math.round(r.totalQtyOnHand * 100) / 100,
    }))
    .sort((a, b) => b.totalMonthlyDemand - a.totalMonthlyDemand);

  return {
    kpis,
    top20Hoses,
    top20Fittings,
    top20Components,
    fastMoversInsufficientStock,
    highDemandZeroStock,
    zeroMonthlyDemandItems,
    demandByCategory,
    demandByBrand,
  };
}
