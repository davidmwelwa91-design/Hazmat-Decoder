import * as XLSX from 'xlsx';
import { FittingRecord, HazmatStockRecord, StockItemRecord } from '../../types/fitting';
import {
  ComponentGeometryAngle,
  ConnectionGender,
  ManufacturerFittingSpec,
  ManufacturerHoseSpec,
  StockAvailabilityStatus,
  StockMatchResult,
  ThreadStandardKey,
} from '../../types/designer';
import {
  MANUFACTURER_FITTING_DATABASE,
  MANUFACTURER_HOSE_DATABASE,
} from '../../data/designerTechnicalDb';

export interface DesignerInventoryContext {
  stockItems: StockItemRecord[];
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  importedOverrideItems?: StockItemRecord[];
}

function normCode(value: string | undefined): string {
  return (value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function deriveStockStatusFromQty(qtyOnHand: number, minStock: number): StockAvailabilityStatus {
  if (qtyOnHand <= 0) return 'OUT OF STOCK';
  const lowThreshold = Math.max(minStock, 2);
  if (qtyOnHand <= lowThreshold) return 'LOW STOCK';
  return 'IN STOCK';
}

function findMatchingErpStockItem(
  candidates: string[],
  stockPool: StockItemRecord[],
  threadStandard?: ThreadStandardKey,
  dashSize?: string,
  gender?: ConnectionGender,
  geometry?: ComponentGeometryAngle
): StockItemRecord | null {
  const normCandidates = candidates.map(normCode).filter(Boolean);

  for (const s of stockPool) {
    const keys = [s.itemCode, s.apn, s.supplierItemCode, s.jachrisCode, s.regularCode, s.gatesCode]
      .map(normCode)
      .filter(Boolean);
    if (normCandidates.some((c) => keys.includes(c))) {
      return s;
    }
  }

  // Secondary match on verified stock attributes when thread/dash/gender match unambiguously
  if (threadStandard && threadStandard !== 'UNSPECIFIED' && dashSize) {
    const cleanDash = dashSize.replace('-', '');
    for (const s of stockPool) {
      const descUpper = `${s.description} ${s.supplierItemCode} ${s.regularCode} ${s.threadType}`.toUpperCase();
      const threadMatch =
        (threadStandard === 'JIC_37' && descUpper.includes('JIC')) ||
        (threadStandard === 'SAE_ORFS' && descUpper.includes('ORFS')) ||
        (threadStandard === 'BSPP' && descUpper.includes('BSP')) ||
        (threadStandard === 'NPT' && descUpper.includes('NPT')) ||
        (threadStandard === 'DIN_24_LIGHT' &&
          (descUpper.includes('DKOL') ||
            ((descUpper.includes('DIN') || descUpper.includes('METF') || descUpper.includes('METM')) &&
              /\d{2}L/.test(descUpper)))) ||
        (threadStandard === 'DIN_24_HEAVY' &&
          (descUpper.includes('DKOS') ||
            ((descUpper.includes('DIN') || descUpper.includes('METF') || descUpper.includes('METM')) &&
              /\d{2}S/.test(descUpper)))) ||
        (threadStandard === 'SAE_FLANGE_62' && (descUpper.includes('FL6') || descUpper.includes('C62') || descUpper.includes('CODE 62'))) ||
        (threadStandard === 'KOMATSU_30' && descUpper.includes('KOM'));

      if (!threadMatch) continue;
      if (!new RegExp(`(?:-|\\b|0|[LS])${cleanDash}\\b`).test(descUpper)) continue;

      if (gender === 'FEMALE' && (/\bMALE\b/i.test(descUpper) || /\b(?:METM|BSPM|JICM|ORFSM)\b/.test(descUpper)) && !/\bFEMALE\b/i.test(descUpper)) {
        continue;
      }
      if (gender === 'MALE' && (/\bFEMALE\b/i.test(descUpper) || /\b(?:METF|BSPF|JICF|ORFSF|DKOL|DKOS)\b/.test(descUpper)) && !/\bMALE\b/i.test(descUpper)) {
        continue;
      }
      if (geometry === '90°' && !/90/i.test(descUpper)) continue;
      if (geometry === '45°' && !/45/i.test(descUpper)) continue;
      return s;
    }
  }

  return null;
}

function findMatchingCatalogueRecord(
  candidates: string[],
  catalogue: FittingRecord[]
): FittingRecord | null {
  const normCandidates = candidates.map(normCode).filter(Boolean);
  for (const f of catalogue) {
    if (f.isSample) continue;
    const keys = [f.supplierItemCode, f.regularCode, f.jachrisCode, f.gatesCode, f.stockItemCode]
      .map(normCode)
      .filter(Boolean);
    if (normCandidates.some((c) => keys.includes(c))) {
      return f;
    }
  }
  return null;
}

function findMatchingHazmatListRecord(
  candidates: string[],
  hazmatStock: HazmatStockRecord[]
): HazmatStockRecord | null {
  const normCandidates = candidates.map(normCode).filter(Boolean);
  for (const h of hazmatStock) {
    const keys = [h.hazmatCode, h.stockCode, h.customerStockCode].map(normCode).filter(Boolean);
    if (normCandidates.some((c) => keys.includes(c))) {
      return h;
    }
  }
  return null;
}

export function matchHoseToHazmatStock(
  hose: ManufacturerHoseSpec,
  ctx: DesignerInventoryContext
): StockMatchResult {
  const pool = [...(ctx.importedOverrideItems || []), ...ctx.stockItems];
  const dashDigits = hose.dashSize.replace('-', '');
  const codeAliases = [
    hose.partNumber,
    hose.family.includes('4SP') ? `4SP${dashDigits}` : '',
    hose.family.includes('4SH') ? `4SH${dashDigits}` : '',
    hose.family.includes('4ST') ? `4ST${dashDigits}+` : '',
    hose.standard === 'SAE 100R2' ? `R2AT${dashDigits}` : '',
    hose.standard === 'SAE 100R1' ? `R1AT${dashDigits}` : '',
    hose.standard === 'SAE 100R15' ? `R15-${dashDigits}` : '',
  ].filter(Boolean);

  const erpMatch = findMatchingErpStockItem(codeAliases, pool);
  if (erpMatch) {
    return {
      priorityTier: 1,
      availabilityStatus: deriveStockStatusFromQty(erpMatch.qtyOnHand, erpMatch.minStock),
      confirmedHazmatStock: true,
      hazmatStockCode: erpMatch.supplierItemCode || erpMatch.itemCode,
      erpItemCode: erpMatch.itemCode,
      jachrisCode: erpMatch.jachrisCode,
      gatesCode: erpMatch.gatesCode,
      regularCode: erpMatch.regularCode,
      manufacturer: erpMatch.brand || hose.manufacturer,
      manufacturerPartNumber: hose.partNumber,
      description: erpMatch.description || `${hose.family} ${hose.dashSize}`,
      qtyOnHand: erpMatch.qtyOnHand,
      minStock: erpMatch.minStock,
      warehouseLocation: erpMatch.warehouseCode || 'Hazmat Main',
      binLocation: erpMatch.binLocation || '—',
      uom: erpMatch.uomCode || 'M',
      pressureRatingPsi: hose.maxWorkingPressurePsi,
      sourceLabel: 'Confirmed Hazmat ERP Inventory',
    };
  }

  const hazRef = findMatchingHazmatListRecord(codeAliases, ctx.hazmatStock);
  const catRef = findMatchingCatalogueRecord(codeAliases, ctx.catalogue);
  if (hazRef || catRef) {
    return {
      priorityTier: 3,
      availabilityStatus: 'INDUSTRY STANDARD ALTERNATIVE',
      confirmedHazmatStock: false,
      hazmatStockCode: hazRef?.hazmatCode || catRef?.supplierItemCode || hose.partNumber,
      erpItemCode: catRef?.stockItemCode || '',
      jachrisCode: hazRef?.customerStockCode || catRef?.jachrisCode || '',
      gatesCode: catRef?.gatesCode || '',
      regularCode: hazRef?.stockCode || catRef?.regularCode || '',
      manufacturer: catRef?.brand || hose.manufacturer,
      manufacturerPartNumber: hose.partNumber,
      description: hazRef?.itemDescription || catRef?.description || `${hose.manufacturer} ${hose.family}`,
      qtyOnHand: null,
      minStock: null,
      warehouseLocation: 'Catalogue Cross-Ref (No ERP QOH)',
      binLocation: 'Verify physical stock',
      uom: 'M',
      pressureRatingPsi: hose.maxWorkingPressurePsi,
      sourceLabel: 'Catalogue Reference (Qty unconfirmed in ERP)',
    };
  }

  return {
    priorityTier: hose.isDemoCatalogue ? 3 : 3,
    availabilityStatus: 'INDUSTRY STANDARD ALTERNATIVE',
    confirmedHazmatStock: false,
    hazmatStockCode: '',
    erpItemCode: '',
    jachrisCode: '',
    gatesCode: hose.manufacturer === 'Gates' ? hose.partNumber : '',
    regularCode: '',
    manufacturer: hose.manufacturer,
    manufacturerPartNumber: hose.partNumber,
    description: `${hose.manufacturer} ${hose.family} ${hose.dashSize} (${hose.standard})`,
    qtyOnHand: null,
    minStock: null,
    warehouseLocation: 'External Manufacturer Spec',
    binLocation: 'Special Order / Indent',
    uom: 'M',
    pressureRatingPsi: hose.maxWorkingPressurePsi,
    sourceLabel: hose.isDemoCatalogue ? 'Manufacturer Reference (Demo Catalogue)' : 'Manufacturer Technical Spec',
  };
}

export function matchFittingOrAdapterToHazmatStock(
  spec: Pick<
    ManufacturerFittingSpec,
    'partNumber' | 'description' | 'manufacturer' | 'threadStandard' | 'dashSize' | 'gender' | 'geometry' | 'maxWorkingPressurePsi' | 'role'
  >,
  ctx: DesignerInventoryContext,
  overrideAdapterNote?: string
): StockMatchResult {
  const pool = [...(ctx.importedOverrideItems || []), ...ctx.stockItems];
  const codeAliases = [spec.partNumber];

  const erpMatch = findMatchingErpStockItem(
    codeAliases,
    pool,
    spec.threadStandard,
    spec.dashSize,
    spec.gender,
    spec.geometry
  );

  if (erpMatch) {
    return {
      priorityTier: 1,
      availabilityStatus: deriveStockStatusFromQty(erpMatch.qtyOnHand, erpMatch.minStock),
      confirmedHazmatStock: true,
      hazmatStockCode: erpMatch.supplierItemCode || erpMatch.itemCode,
      erpItemCode: erpMatch.itemCode,
      jachrisCode: erpMatch.jachrisCode,
      gatesCode: erpMatch.gatesCode,
      regularCode: erpMatch.regularCode,
      manufacturer: erpMatch.brand || spec.manufacturer,
      manufacturerPartNumber: spec.partNumber,
      description: erpMatch.description || spec.description,
      qtyOnHand: erpMatch.qtyOnHand,
      minStock: erpMatch.minStock,
      warehouseLocation: erpMatch.warehouseCode || 'Hazmat Main',
      binLocation: erpMatch.binLocation || '—',
      uom: erpMatch.uomCode || 'EA',
      pressureRatingPsi: spec.maxWorkingPressurePsi,
      adapterNote: overrideAdapterNote,
      sourceLabel: 'Confirmed Hazmat ERP Inventory',
    };
  }

  // Tier 2 check: if thread is UNSPECIFIED -> Tier 4 TECHNICAL VERIFICATION REQUIRED
  if (spec.threadStandard === 'UNSPECIFIED') {
    return {
      priorityTier: 4,
      availabilityStatus: 'TECHNICAL VERIFICATION REQUIRED',
      confirmedHazmatStock: false,
      hazmatStockCode: '',
      erpItemCode: '',
      jachrisCode: '',
      gatesCode: '',
      regularCode: '',
      manufacturer: spec.manufacturer,
      manufacturerPartNumber: spec.partNumber,
      description: spec.description,
      qtyOnHand: null,
      minStock: null,
      warehouseLocation: 'Engineering Hold',
      binLocation: 'Port Standard Unverified',
      uom: 'EA',
      pressureRatingPsi: spec.maxWorkingPressurePsi,
      sourceLabel: 'Technical Review Required',
    };
  }

  const hazRef = findMatchingHazmatListRecord(codeAliases, ctx.hazmatStock);
  const catRef = findMatchingCatalogueRecord(codeAliases, ctx.catalogue);
  if (hazRef || catRef) {
    return {
      priorityTier: overrideAdapterNote ? 2 : 3,
      availabilityStatus: 'INDUSTRY STANDARD ALTERNATIVE',
      confirmedHazmatStock: false,
      hazmatStockCode: hazRef?.hazmatCode || catRef?.supplierItemCode || spec.partNumber,
      erpItemCode: catRef?.stockItemCode || '',
      jachrisCode: hazRef?.customerStockCode || catRef?.jachrisCode || '',
      gatesCode: catRef?.gatesCode || '',
      regularCode: hazRef?.stockCode || catRef?.regularCode || '',
      manufacturer: catRef?.brand || spec.manufacturer,
      manufacturerPartNumber: spec.partNumber,
      description: hazRef?.itemDescription || catRef?.description || spec.description,
      qtyOnHand: null,
      minStock: null,
      warehouseLocation: 'Catalogue Reference',
      binLocation: 'Confirm bin QOH',
      uom: 'EA',
      pressureRatingPsi: spec.maxWorkingPressurePsi,
      adapterNote: overrideAdapterNote,
      sourceLabel: 'Catalogue Cross-Ref (ERP Qty not confirmed)',
    };
  }

  return {
    priorityTier: 3,
    availabilityStatus: 'INDUSTRY STANDARD ALTERNATIVE',
    confirmedHazmatStock: false,
    hazmatStockCode: '',
    erpItemCode: '',
    jachrisCode: '',
    gatesCode: /Gates/i.test(spec.manufacturer) ? spec.partNumber : '',
    regularCode: '',
    manufacturer: spec.manufacturer,
    manufacturerPartNumber: spec.partNumber,
    description: spec.description,
    qtyOnHand: null,
    minStock: null,
    warehouseLocation: 'Industry Standard Reference',
    binLocation: 'Procurement / Adapter',
    uom: 'EA',
    pressureRatingPsi: spec.maxWorkingPressurePsi,
    adapterNote: overrideAdapterNote,
    sourceLabel: 'Manufacturer Standard Catalog Reference',
  };
}

export function matchFerruleToHazmatStock(
  ferrulePartNumber: string,
  hoseDash: string,
  ctx: DesignerInventoryContext
): StockMatchResult {
  const pool = [...(ctx.importedOverrideItems || []), ...ctx.stockItems];
  const rawTokens = ferrulePartNumber.split('/').map((t) => t.trim()).filter(Boolean);
  const erpMatch = findMatchingErpStockItem(rawTokens, pool);

  if (erpMatch) {
    return {
      priorityTier: 1,
      availabilityStatus: deriveStockStatusFromQty(erpMatch.qtyOnHand, erpMatch.minStock),
      confirmedHazmatStock: true,
      hazmatStockCode: erpMatch.supplierItemCode || erpMatch.itemCode,
      erpItemCode: erpMatch.itemCode,
      jachrisCode: erpMatch.jachrisCode,
      gatesCode: erpMatch.gatesCode,
      regularCode: erpMatch.regularCode,
      manufacturer: erpMatch.brand || 'Hazmat / Gates',
      manufacturerPartNumber: rawTokens[0] || ferrulePartNumber,
      description: erpMatch.description || `Crimp Collar / Ferrule ${hoseDash}`,
      qtyOnHand: erpMatch.qtyOnHand,
      minStock: erpMatch.minStock,
      warehouseLocation: erpMatch.warehouseCode || 'Hazmat Main',
      binLocation: erpMatch.binLocation || '—',
      uom: erpMatch.uomCode || 'EA',
      pressureRatingPsi: null,
      sourceLabel: 'Confirmed Hazmat ERP Inventory',
    };
  }

  if (!ferrulePartNumber || /UNVERIFIED/i.test(ferrulePartNumber)) {
    return {
      priorityTier: 4,
      availabilityStatus: 'TECHNICAL VERIFICATION REQUIRED',
      confirmedHazmatStock: false,
      hazmatStockCode: '',
      erpItemCode: '',
      jachrisCode: '',
      gatesCode: '',
      regularCode: '',
      manufacturer: 'Unverified',
      manufacturerPartNumber: 'UNVERIFIED',
      description: `Ferrule / Collar for ${hoseDash} — Manufacturer chart required`,
      qtyOnHand: null,
      minStock: null,
      warehouseLocation: 'Engineering Hold',
      binLocation: '—',
      uom: 'EA',
      pressureRatingPsi: null,
      sourceLabel: 'Unverified Crimp Collar',
    };
  }

  return {
    priorityTier: 3,
    availabilityStatus: 'INDUSTRY STANDARD ALTERNATIVE',
    confirmedHazmatStock: false,
    hazmatStockCode: rawTokens[0] || ferrulePartNumber,
    erpItemCode: '',
    jachrisCode: '',
    gatesCode: rawTokens[0] || ferrulePartNumber,
    regularCode: '',
    manufacturer: 'Gates / Manuli',
    manufacturerPartNumber: rawTokens[0] || ferrulePartNumber,
    description: `Matched Ferrule / Crimp Collar (${ferrulePartNumber})`,
    qtyOnHand: null,
    minStock: null,
    warehouseLocation: 'Reference Spec',
    binLocation: 'Verify collar bin',
    uom: 'EA',
    pressureRatingPsi: null,
    sourceLabel: 'Manufacturer Crimp Collar Spec',
  };
}

export interface SearchableCatalogResult {
  kind: 'HOSE' | 'FITTING';
  id: string;
  partNumber: string;
  manufacturer: string;
  description: string;
  dashSize: string;
  pressurePsi: number;
  confirmedStock: boolean;
  stockStatus: StockAvailabilityStatus;
  qtyOnHand: number | null;
  warehouseLocation: string;
  isDemoCatalogue: boolean;
  hoseSpec?: ManufacturerHoseSpec;
  fittingSpec?: ManufacturerFittingSpec;
}

export function searchDesignerDatabases(
  query: string,
  kindFilter: 'ALL' | 'HOSE' | 'FITTING',
  ctx: DesignerInventoryContext
): SearchableCatalogResult[] {
  const q = query.trim().toLowerCase();
  const results: SearchableCatalogResult[] = [];

  if (kindFilter === 'ALL' || kindFilter === 'HOSE') {
    for (const h of MANUFACTURER_HOSE_DATABASE) {
      const hay = `${h.manufacturer} ${h.family} ${h.partNumber} ${h.standard} ${h.dashSize} ${h.abrasionCover}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      const stock = matchHoseToHazmatStock(h, ctx);
      results.push({
        kind: 'HOSE',
        id: h.id,
        partNumber: h.partNumber,
        manufacturer: h.manufacturer,
        description: `${h.family} · ${h.standard} (${h.idInches})`,
        dashSize: h.dashSize,
        pressurePsi: h.maxWorkingPressurePsi,
        confirmedStock: stock.confirmedHazmatStock,
        stockStatus: stock.availabilityStatus,
        qtyOnHand: stock.qtyOnHand,
        warehouseLocation: stock.warehouseLocation,
        isDemoCatalogue: h.isDemoCatalogue,
        hoseSpec: h,
      });
    }
  }

  if (kindFilter === 'ALL' || kindFilter === 'FITTING') {
    for (const f of MANUFACTURER_FITTING_DATABASE) {
      const hay = `${f.manufacturer} ${f.series} ${f.partNumber} ${f.description} ${f.threadStandard} ${f.dashSize} ${f.threadSpec}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      const stock = matchFittingOrAdapterToHazmatStock(f, ctx);
      results.push({
        kind: 'FITTING',
        id: f.id,
        partNumber: f.partNumber,
        manufacturer: f.manufacturer,
        description: f.description,
        dashSize: f.dashSize,
        pressurePsi: f.maxWorkingPressurePsi,
        confirmedStock: stock.confirmedHazmatStock,
        stockStatus: stock.availabilityStatus,
        qtyOnHand: stock.qtyOnHand,
        warehouseLocation: stock.warehouseLocation,
        isDemoCatalogue: f.isDemoCatalogue,
        fittingSpec: f,
      });
    }
  }

  return results.sort((a, b) => {
    if (a.confirmedStock !== b.confirmedStock) return a.confirmedStock ? -1 : 1;
    if (a.isDemoCatalogue !== b.isDemoCatalogue) return a.isDemoCatalogue ? 1 : -1;
    return a.partNumber.localeCompare(b.partNumber);
  });
}

export async function parseDesignerInventoryFile(file: File): Promise<StockItemRecord[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const imported: StockItemRecord[] = [];

  rows.forEach((raw, idx) => {
    const map = new Map<string, string>();
    for (const [k, v] of Object.entries(raw)) {
      map.set(k.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), String(v ?? '').trim());
    }
    const itemCode = map.get('item code') || map.get('stock code') || map.get('part code') || '';
    const description = map.get('description') || map.get('item description') || '';
    const supplierItemCode = map.get('hazmat code') || map.get('supplier item code') || map.get('apn') || itemCode;
    if (!itemCode && !description && !supplierItemCode) return;

    const qty = Number(map.get('qty on hand') || map.get('stock quantity') || map.get('qty') || 0) || 0;
    const minStock = Number(map.get('min') || map.get('min stock') || 2) || 2;

    imported.push({
      id: `designer_csv_${idx}`,
      itemCode: itemCode || supplierItemCode,
      description,
      apn: map.get('apn') || supplierItemCode,
      uomCode: map.get('uom') || 'EA',
      itemTypeCode: 'STOCK',
      movementTypeCode: '',
      buyerCode: '',
      brand: map.get('brand') || map.get('manufacturer') || 'Hazmat',
      conditionCode: 'NEW',
      warehouseCode: map.get('warehouse location') || map.get('warehouse') || 'Workshop Import',
      avgMonthlyDemand: 0,
      averageCost: 0,
      binLocation: map.get('bin location') || map.get('bin') || 'Imported',
      bulkLocation: '',
      minStock,
      maxStock: minStock * 3,
      qtyOnHand: qty,
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'Workshop CSV Import',
      classificationConfidence: 'HIGH',
      categoryOverridden: false,
      requiresReview: false,
      reviewReason: '',
      hasMissingInfo: false,
      missingFields: [],
      fastMoverStatus: 'NON-FAST MOVER',
      stockAlertStatus: qty <= 0 ? 'CRITICAL' : 'ADEQUATE',
      recommendedReplenishment: null,
      jachrisCode: map.get('jachris code') || '',
      regularCode: map.get('regular code') || '',
      gatesCode: map.get('gates code') || '',
      supplierItemCode,
      fittingId: '',
      size: map.get('dash size') || map.get('size') || '',
      angle: map.get('angle') || '',
      hoseType: map.get('hose series') || '',
      threadType: map.get('connection standard') || map.get('thread standard') || '',
      connectionType: map.get('gender') || '',
      importBatchId: 'designer_upload',
      createdBy: 'workshop_csv',
    });
  });

  return imported;
}
