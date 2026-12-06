import * as XLSX from 'xlsx';
import { FittingRecord, HazmatStockRecord, StockItemRecord } from '../../types/fitting';
import {
  AssemblyOptionCandidate,
  AssemblyRecommendationResult,
  ComponentGeometryAngle,
  ConnectionGender,
  ConnectionSpec,
  DataLayerFitting,
  DataLayerHose,
  DataLayerStockItem,
  DesignerAssemblyState,
  DesignerPolicy,
  ExactStockStatus,
  ManufacturerFittingSpec,
  ManufacturerHoseSpec,
  StockAvailabilityStatus,
  StockImportReport,
  StockImportUnmatchedRow,
  StockMatchResult,
  ThreadStandardKey,
  VersionedDataLayer,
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

// ============================================================================
// DATA LAYER STOCK MAPPING (5 EXACT STATUSES, NO-GUESS IMPORT REPORT, ATTRIBUTE SEARCH)
// ============================================================================

export function parseCsvRowsForStockImport(
  rows: Array<Record<string, unknown>>,
  dataLayer: VersionedDataLayer,
  fileName = 'inventory_import.csv'
): StockImportReport {
  const items: DataLayerStockItem[] = [];
  const legacyRecords: StockItemRecord[] = [];
  const unmatchedRows: StockImportUnmatchedRow[] = [];
  const nowIso = new Date().toISOString();

  const activeHoses = dataLayer.hoses.filter((h) => !h.retired);
  const activeFittings = dataLayer.fittings.filter((f) => !f.retired);

  rows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed + header
    const map = new Map<string, string>();
    for (const [k, v] of Object.entries(raw)) {
      map.set(k.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), String(v ?? '').trim());
    }

    const sku =
      map.get('sku') ||
      map.get('item code') ||
      map.get('stock code') ||
      map.get('hazmat code') ||
      map.get('part code') ||
      map.get('manufacturer code') ||
      '';
    const description =
      map.get('description') ||
      map.get('item description') ||
      map.get('product description') ||
      '';
    const qtyRaw =
      map.get('qty on hand') ||
      map.get('qty') ||
      map.get('stock quantity') ||
      map.get('quantity') ||
      '';
    const qtyParsed = qtyRaw === '' ? undefined : Number(qtyRaw);
    const stdRaw = (map.get('connection standard') || map.get('thread standard') || map.get('standard') || '').toUpperCase();
    const dashRaw = map.get('dash size') || map.get('size') || '';
    const dashNum = dashRaw ? parseInt(dashRaw.replace(/[^0-9]/g, ''), 10) || undefined : undefined;
    const genderRaw = (map.get('gender') || '').toLowerCase();
    const angleRaw = map.get('angle') || '';
    const angleNum = angleRaw ? parseInt(angleRaw.replace(/[^0-9]/g, ''), 10) : undefined;
    const hoseSeries = map.get('hose series') || map.get('hose family') || '';

    const rawSummary = Object.entries(raw)
      .filter(([, v]) => String(v ?? '').trim() !== '')
      .map(([k, v]) => `${k}=${String(v).trim()}`)
      .join(', ');

    if (!sku && !description) {
      unmatchedRows.push({
        rowNumber,
        rawSummary: rawSummary || '(empty row)',
        reason: 'Missing both SKU/part code and description; row skipped without guessing.',
      });
      return;
    }

    const normSku = normCode(sku);
    const matchedHose = activeHoses.find(
      (h) => normCode(h.partNumber) === normSku || normCode(h.id) === normSku
    );
    const matchedFitting = activeFittings.find(
      (f) => normCode(f.manufacturerCode) === normSku || normCode(f.id) === normSku
    );

    // If neither data-layer SKU match NOR explicit technical attributes exist, do NOT guess
    const hasUnambiguousAttributes = Boolean(
      (stdRaw && dashNum) || (hoseSeries && dashNum)
    );

    if (!matchedHose && !matchedFitting && !hasUnambiguousAttributes) {
      unmatchedRows.push({
        rowNumber,
        rawSummary,
        sku: sku || undefined,
        description: description || undefined,
        reason:
          'No exact SKU match in data layer and insufficient unambiguous engineering attributes (standard + dash size or hose series + dash size). Not guessed.',
      });
      return;
    }

    let status: ExactStockStatus = 'qty_unverified';
    if (qtyParsed !== undefined && !Number.isNaN(qtyParsed)) {
      status = qtyParsed > 0 ? 'in_stock' : 'out_of_stock';
    }

    const gender: ConnectionSpec['gender'] | undefined =
      genderRaw.includes('fem')
        ? 'female'
        : genderRaw.includes('mal')
          ? 'male'
          : genderRaw.includes('flang')
            ? 'flange'
            : undefined;

    items.push({
      sku: sku || matchedFitting?.manufacturerCode || matchedHose?.partNumber || `ROW-${rowNumber}`,
      description:
        description ||
        matchedFitting?.description ||
        (matchedHose ? `${matchedHose.manufacturer} ${matchedHose.series} -${matchedHose.dashSize}` : ''),
      attributes: {
        standard: stdRaw || matchedFitting?.connection.standard,
        dashSize: dashNum ?? matchedFitting?.connection.dashSize ?? matchedHose?.dashSize ?? undefined,
        gender: gender ?? matchedFitting?.connection.gender,
        sealMethod: matchedFitting?.connection.sealMethod,
        hoseSeries: hoseSeries || matchedHose?.series,
        angleDeg: angleNum ?? matchedFitting?.angleDeg,
      },
      fittingId: matchedFitting?.id,
      hoseId: matchedHose?.id,
      qtyOnHand: qtyParsed !== undefined && !Number.isNaN(qtyParsed) ? qtyParsed : undefined,
      warehouseLocation: map.get('warehouse location') || map.get('warehouse') || undefined,
      binLocation: map.get('bin location') || map.get('bin') || undefined,
      status,
      lastSyncedAt: nowIso,
    });

    legacyRecords.push({
      id: `imported_${rowNumber}`,
      itemCode: sku || `ROW-${rowNumber}`,
      description,
      apn: map.get('apn') || sku,
      uomCode: map.get('uom') || (matchedHose ? 'M' : 'EA'),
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
      minStock: 2,
      maxStock: 6,
      qtyOnHand: qtyParsed !== undefined && !Number.isNaN(qtyParsed) ? qtyParsed : 0,
      mainCategory: matchedHose ? 'Hydraulic hoses' : 'Hydraulic fittings and adapters',
      subcategory: 'Imported CSV/Excel',
      classificationConfidence: 'HIGH',
      categoryOverridden: false,
      requiresReview: false,
      reviewReason: '',
      hasMissingInfo: false,
      missingFields: [],
      fastMoverStatus: 'NON-FAST MOVER',
      stockAlertStatus: (qtyParsed ?? 0) <= 0 ? 'CRITICAL' : 'ADEQUATE',
      recommendedReplenishment: null,
      jachrisCode: map.get('jachris code') || '',
      regularCode: map.get('regular code') || '',
      gatesCode: map.get('gates code') || '',
      supplierItemCode: sku,
      fittingId: matchedFitting?.id || '',
      size: dashNum ? `-${dashNum}` : '',
      angle: angleRaw,
      hoseType: hoseSeries,
      threadType: stdRaw,
      connectionType: genderRaw,
      importBatchId: 'designer_upload',
      createdBy: 'workshop_csv',
    });
  });

  return {
    fileName,
    importedAt: nowIso,
    totalRows: rows.length,
    matchedCount: items.length,
    items,
    legacyRecords,
    unmatchedRows,
  };
}

export async function importStockWithReport(
  file: File,
  dataLayer: VersionedDataLayer
): Promise<StockImportReport> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) {
    return {
      fileName: file.name,
      importedAt: new Date().toISOString(),
      totalRows: 0,
      matchedCount: 0,
      items: [],
      legacyRecords: [],
      unmatchedRows: [],
    };
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  return parseCsvRowsForStockImport(rows, dataLayer, file.name);
}

export function resolveStockItemForHose(
  hose: DataLayerHose,
  stockPool: DataLayerStockItem[],
  erpRecords: StockItemRecord[] = []
): DataLayerStockItem {
  const normPart = normCode(hose.partNumber);
  const direct = stockPool.find(
    (s) => s.hoseId === hose.id || normCode(s.sku) === normPart
  );
  if (direct) return direct;

  const erp = erpRecords.find((r) => {
    const keys = [r.itemCode, r.supplierItemCode, r.apn, r.gatesCode, r.regularCode].map(normCode);
    return keys.includes(normPart);
  });
  if (erp) {
    return {
      sku: erp.supplierItemCode || erp.itemCode,
      description: erp.description || `${hose.manufacturer} ${hose.series} -${hose.dashSize}`,
      attributes: {
        hoseSeries: hose.series,
        dashSize: hose.dashSize,
      },
      hoseId: hose.id,
      qtyOnHand: erp.qtyOnHand,
      warehouseLocation: erp.warehouseCode,
      binLocation: erp.binLocation,
      status: erp.qtyOnHand > 0 ? 'in_stock' : 'out_of_stock',
      lastSyncedAt: new Date().toISOString(),
    };
  }

  return {
    sku: hose.partNumber,
    description: `${hose.manufacturer} ${hose.series} ${hose.standard} (-${hose.dashSize})`,
    attributes: { hoseSeries: hose.series, dashSize: hose.dashSize },
    hoseId: hose.id,
    status: hose.source.toUpperCase() === 'PLACEHOLDER' ? 'catalogue_only' : 'not_listed',
    lastSyncedAt: hose.effectiveDate,
  };
}

export function resolveStockItemForFitting(
  fitting: DataLayerFitting,
  stockPool: DataLayerStockItem[],
  erpRecords: StockItemRecord[] = []
): DataLayerStockItem {
  const normCodeStr = normCode(fitting.manufacturerCode);
  const direct = stockPool.find(
    (s) =>
      s.fittingId === fitting.id ||
      normCode(s.sku) === normCodeStr ||
      (s.attributes.standard &&
        s.attributes.standard.toUpperCase() === fitting.connection.standard.toUpperCase() &&
        s.attributes.dashSize === fitting.connection.dashSize &&
        s.attributes.gender === fitting.connection.gender &&
        (s.attributes.angleDeg ?? 0) === (fitting.angleDeg ?? 0))
  );
  if (direct) return direct;

  const erp = erpRecords.find((r) => {
    const keys = [r.itemCode, r.supplierItemCode, r.apn, r.gatesCode, r.regularCode, r.jachrisCode].map(normCode);
    return keys.includes(normCodeStr);
  });
  if (erp) {
    return {
      sku: erp.supplierItemCode || erp.itemCode,
      description: erp.description || fitting.description,
      attributes: {
        standard: fitting.connection.standard,
        dashSize: fitting.connection.dashSize ?? undefined,
        gender: fitting.connection.gender,
        sealMethod: fitting.connection.sealMethod,
        angleDeg: fitting.angleDeg,
      },
      fittingId: fitting.id,
      qtyOnHand: erp.qtyOnHand,
      warehouseLocation: erp.warehouseCode,
      binLocation: erp.binLocation,
      status: erp.qtyOnHand > 0 ? 'in_stock' : 'out_of_stock',
      lastSyncedAt: new Date().toISOString(),
    };
  }

  return {
    sku: fitting.manufacturerCode,
    description: fitting.description,
    attributes: {
      standard: fitting.connection.standard,
      dashSize: fitting.connection.dashSize ?? undefined,
      gender: fitting.connection.gender,
      sealMethod: fitting.connection.sealMethod,
      angleDeg: fitting.angleDeg,
    },
    fittingId: fitting.id,
    status: fitting.source.toUpperCase() === 'PLACEHOLDER' ? 'catalogue_only' : 'not_listed',
    lastSyncedAt: fitting.effectiveDate,
  };
}

export function searchStockByAttributes(
  filter: {
    query?: string;
    standard?: string;
    dashSize?: number | null;
    gender?: ConnectionSpec['gender'] | 'all';
    angleDeg?: number | null;
    hoseSeries?: string;
  },
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[],
  erpRecords: StockItemRecord[] = []
): DataLayerStockItem[] {
  const results: DataLayerStockItem[] = [];
  const q = (filter.query || '').trim().toLowerCase();

  for (const h of dataLayer.hoses.filter((x) => !x.retired)) {
    if (filter.dashSize && h.dashSize !== filter.dashSize) continue;
    if (filter.hoseSeries && !h.series.toLowerCase().includes(filter.hoseSeries.toLowerCase())) continue;
    if (filter.standard && filter.standard !== 'ALL') continue; // hose doesn't have thread standard
    const item = resolveStockItemForHose(h, stockPool, erpRecords);
    const hay = `${item.sku} ${item.description} ${h.standard} ${h.series} -${h.dashSize}`.toLowerCase();
    if (q && !hay.includes(q)) continue;
    results.push(item);
  }

  for (const f of dataLayer.fittings.filter((x) => !x.retired)) {
    if (filter.standard && filter.standard !== 'ALL' && f.connection.standard.toUpperCase() !== filter.standard.toUpperCase() && f.secondaryConnection?.standard.toUpperCase() !== filter.standard.toUpperCase()) {
      continue;
    }
    if (filter.dashSize && f.connection.dashSize !== filter.dashSize && f.hoseDash !== filter.dashSize) continue;
    if (filter.gender && filter.gender !== 'all' && f.connection.gender !== filter.gender) continue;
    if (filter.angleDeg !== null && filter.angleDeg !== undefined && (f.angleDeg ?? 0) !== filter.angleDeg) continue;
    const item = resolveStockItemForFitting(f, stockPool, erpRecords);
    const hay = `${item.sku} ${item.description} ${f.connection.standard} ${f.connection.threadSize} ${f.connection.sealMethod}`.toLowerCase();
    if (q && !hay.includes(q)) continue;
    results.push(item);
  }

  const order: Record<ExactStockStatus, number> = {
    in_stock: 0,
    qty_unverified: 1,
    out_of_stock: 2,
    not_listed: 3,
    catalogue_only: 4,
  };

  return results.sort((a, b) => order[a.status] - order[b.status]);
}

function canMatePorts(port: ConnectionSpec, target: ConnectionSpec): boolean {
  if (!port.standard || port.standard === 'UNKNOWN' || !target.standard || target.standard === 'UNKNOWN') {
    return false;
  }
  if (port.standard.toUpperCase() !== target.standard.toUpperCase()) return false;
  if ((port.dashSize || 0) !== (target.dashSize || 0)) return false;
  if (port.sealMethod !== 'unknown' && target.sealMethod !== 'unknown' && port.sealMethod !== target.sealMethod) {
    return false;
  }
  if (
    port.seatAngleDeg !== undefined &&
    port.seatAngleDeg !== null &&
    target.seatAngleDeg !== undefined &&
    target.seatAngleDeg !== null &&
    port.seatAngleDeg !== target.seatAngleDeg
  ) {
    return false;
  }
  if (port.gender === 'male' && target.gender === 'female') return true;
  if (port.gender === 'female' && target.gender === 'male') return true;
  if (port.gender === 'flange' && target.gender === 'flange') return true;
  return false;
}

export function buildStockAwareAssemblyOptions(
  state: DesignerAssemblyState,
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[],
  erpRecords: StockItemRecord[],
  policy: DesignerPolicy
): AssemblyRecommendationResult {
  const activeHoses = dataLayer.hoses.filter((h) => !h.retired);
  const activeFittings = dataLayer.fittings.filter((f) => !f.retired);
  const activeCombos = dataLayer.approvedCombos.filter((c) => !c.retired);

  const requiredPressureBar = Math.max(
    state.reliefValveBar.value ?? 0,
    state.reportedPressureBar.value ?? 0
  ) + (state.expectedSurgeBar.value ?? 0);

  const portA = state.endA.portSpec.value;
  const portB = state.endB.portSpec.value;
  const reasons: string[] = [];

  if (!portA || portA.standard === 'UNKNOWN' || !portB || portB.standard === 'UNKNOWN') {
    return {
      options: [],
      noSafeStockSolution: true,
      reasons: ['End A and/or End B connection standard is not yet confirmed.'],
      procurementAdvice: ['Confirm both machine/mating port standards, gender, seat angle, and dash size in Phase 2 first.'],
    };
  }

  const hoseEnds = activeFittings.filter((f) => f.role === 'hose_end');
  const adapters = activeFittings.filter((f) => f.role !== 'hose_end');

  const findChainForPort = (
    port: ConnectionSpec,
    hoseDash: number
  ): Array<{ fitting: DataLayerFitting; adapters: DataLayerFitting[] }> => {
    const matches: Array<{ fitting: DataLayerFitting; adapters: DataLayerFitting[] }> = [];
    // Direct hose-end match (0 adapters)
    for (const f of hoseEnds) {
      if (f.hoseDash === hoseDash && canMatePorts(port, f.connection)) {
        matches.push({ fitting: f, adapters: [] });
      }
    }
    // Single-adapter match (1 adapter/reducer/elbow)
    for (const adp of adapters) {
      if (!adp.secondaryConnection) continue;
      if (canMatePorts(port, adp.connection)) {
        for (const f of hoseEnds) {
          if (f.hoseDash === hoseDash && canMatePorts(adp.secondaryConnection, f.connection)) {
            matches.push({ fitting: f, adapters: [adp] });
          }
        }
      } else if (canMatePorts(port, adp.secondaryConnection)) {
        for (const f of hoseEnds) {
          if (f.hoseDash === hoseDash && canMatePorts(adp.connection, f.connection)) {
            matches.push({ fitting: f, adapters: [adp] });
          }
        }
      }
    }
    return matches;
  };

  const options: AssemblyOptionCandidate[] = [];

  for (const hose of activeHoses) {
    if (requiredPressureBar > 0 && hose.workingPressureBar < requiredPressureBar) {
      continue;
    }
    if (
      state.workingTempC.value !== null &&
      (state.workingTempC.value < hose.tempMinC || state.workingTempC.value > hose.tempMaxC)
    ) {
      continue;
    }
    if (
      state.fluidType.value &&
      !hose.fluidCompat.includes(state.fluidType.value.toLowerCase())
    ) {
      continue;
    }

    const chainsA = findChainForPort(portA, hose.dashSize);
    const chainsB = findChainForPort(portB, hose.dashSize);
    if (chainsA.length === 0 || chainsB.length === 0) continue;

    for (const cA of chainsA) {
      for (const cB of chainsB) {
        const comboA = activeCombos.find(
          (c) => c.hoseId === hose.id && c.fittingId === cA.fitting.id
        );
        const comboB = activeCombos.find(
          (c) => c.hoseId === hose.id && c.fittingId === cB.fitting.id
        );

        if (policy.approved_combinations_only && (!comboA || !comboB)) {
          continue;
        }

        const effectiveMaxBar = Math.min(
          hose.workingPressureBar,
          cA.fitting.ratedPressureBar,
          cB.fitting.ratedPressureBar,
          ...cA.adapters.map((a) => a.ratedPressureBar),
          ...cB.adapters.map((a) => a.ratedPressureBar),
          comboA?.assemblyRatedPressureBar ?? hose.workingPressureBar,
          comboB?.assemblyRatedPressureBar ?? hose.workingPressureBar
        );

        if (requiredPressureBar > 0 && effectiveMaxBar < requiredPressureBar) {
          continue;
        }

        const stockHose = resolveStockItemForHose(hose, stockPool, erpRecords);
        const stockA = resolveStockItemForFitting(cA.fitting, stockPool, erpRecords);
        const stockB = resolveStockItemForFitting(cB.fitting, stockPool, erpRecords);
        const adapterStocks = [...cA.adapters, ...cB.adapters].map((a) =>
          resolveStockItemForFitting(a, stockPool, erpRecords)
        );

        const allStocks = [stockHose, stockA, stockB, ...adapterStocks];
        const allInStock = allStocks.every((s) => s.status === 'in_stock');
        const hasOutOfStock = allStocks.some((s) => s.status === 'out_of_stock');
        const hasUnlisted = allStocks.some((s) => s.status === 'not_listed' || s.status === 'catalogue_only');
        const summaryStatus: ExactStockStatus = allInStock
          ? 'in_stock'
          : hasOutOfStock
            ? 'out_of_stock'
            : hasUnlisted
              ? 'catalogue_only'
              : 'qty_unverified';

        // If stock is strictly required (when stock items exist in ERP/import and none of these are in stock), still only keep technically valid builds.
        // We never invent options or pad to 3; rank in_stock first, then fewest components.
        options.push({
          optionId: `${hose.id}__${cA.fitting.id}__${cB.fitting.id}__${cA.adapters.length + cB.adapters.length}`,
          hose,
          endAFitting: cA.fitting,
          endBFitting: cB.fitting,
          endAAdapters: cA.adapters,
          endBAdapters: cB.adapters,
          componentCount: 1 + 2 + cA.adapters.length + cB.adapters.length,
          allInStock,
          stockSummaryStatus: summaryStatus,
          notes: [
            `Rated ${effectiveMaxBar} bar max assembly cap`,
            allInStock ? 'All parts in stock and available' : `Stock status: ${summaryStatus.replace(/_/g, ' ')}`,
          ],
        });
      }
    }
  }

  // Deduplicate by hose+fittings+adapters, rank: 1. allInStock, 2. fewer components, 3. higher rated pressure
  const deduped = options.sort((a, b) => {
    if (a.allInStock !== b.allInStock) return a.allInStock ? -1 : 1;
    if (a.componentCount !== b.componentCount) return a.componentCount - b.componentCount;
    return b.hose.workingPressureBar - a.hose.workingPressureBar;
  });

  // Check whether any option is actually in stock
  const stockedOptions = deduped.filter((o) => o.allInStock);
  if (deduped.length === 0) {
    reasons.push(
      requiredPressureBar > 0
        ? `No verified hose/fitting combination in the data layer meets ${requiredPressureBar} bar with compatible port interfaces.`
        : 'No verified hose/fitting combination in the data layer matches both End A and End B port interfaces.'
    );
    return {
      options: [],
      noSafeStockSolution: true,
      reasons,
      procurementAdvice: [
        'Source an engineering-approved hose & fitting series externally rated for the system pressure and port standards.',
        'Do NOT substitute an unapproved or lower-rated component from stock.',
      ],
    };
  }

  if (stockedOptions.length === 0) {
    return {
      options: deduped,
      noSafeStockSolution: true,
      reasons: [
        'No safe stock solution: all technically compatible assemblies have missing, out-of-stock, or catalogue-only components.',
      ],
      procurementAdvice: [
        `External procurement required for: ${deduped[0].hose.partNumber} / ${deduped[0].endAFitting.manufacturerCode} / ${deduped[0].endBFitting.manufacturerCode}.`,
        'Verify physical stock or raise a purchase order before fabricating.',
      ],
    };
  }

  return {
    options: deduped,
    noSafeStockSolution: false,
    reasons: [],
    procurementAdvice: [],
  };
}

