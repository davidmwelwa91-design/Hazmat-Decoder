export type UserRole = 'main_admin' | 'admin' | 'user';
export type UserStatus = 'active' | 'disabled';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  status: UserStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StockMainCategory =
  | 'Hydraulic hoses'
  | 'Hydraulic fittings and adapters'
  | 'Hydraulic couplings'
  | 'Hydraulic accessories'
  | 'Hydraulic components'
  | 'Other workshop consumables'
  | 'Unclassified';

export type FastMoverStatus = 'FAST MOVER' | 'NON-FAST MOVER';

export type StockAlertStatus = 'CRITICAL' | 'REORDER' | 'LOW STOCK' | 'ADEQUATE' | 'NO MIN';

export interface FittingRecord {
  id: string;
  jachrisCode: string;
  regularCode: string;
  category: string;
  description: string;
  size: string;
  angle: string;
  hoseType: string;
  gatesCode: string;
  supplierItemCode: string;
  threadType: string;
  connectionType: string;
  technicalNotes: string;
  isSample: boolean;
  // Integrated Stock Catalogue fields (optional, populated when linked/imported from stock list)
  stockItemCode?: string;
  mainCategory?: StockMainCategory;
  subcategory?: string;
  brand?: string;
  uom?: string;
  avgMonthlyDemand?: number;
  averageCost?: number;
  qtyOnHand?: number;
  minStock?: number;
  maxStock?: number;
  binLocation?: string;
  bulkLocation?: string;
  fastMoverStatus?: FastMoverStatus;
  stockAlertStatus?: StockAlertStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FittingInput = Omit<FittingRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;

export interface StockItemRecord {
  id: string;
  itemCode: string;
  description: string;
  apn: string;
  uomCode: string;
  itemTypeCode: string;
  movementTypeCode: string;
  buyerCode: string;
  brand: string;
  conditionCode: string;
  warehouseCode: string;
  avgMonthlyDemand: number;
  averageCost: number;
  binLocation: string;
  bulkLocation: string;
  minStock: number;
  maxStock: number;
  qtyOnHand: number;
  // Classification & Fitting Integration
  mainCategory: StockMainCategory;
  subcategory: string;
  classificationConfidence: 'HIGH' | 'MEDIUM' | 'LOW';
  categoryOverridden: boolean;
  requiresReview: boolean;
  reviewReason: string;
  hasMissingInfo: boolean;
  missingFields: string[];
  // Fast Mover & Stock Replenishment
  fastMoverStatus: FastMoverStatus;
  stockAlertStatus: StockAlertStatus;
  recommendedReplenishment: number | null;
  // Linked fitting cross-reference & inferred engineering attributes
  jachrisCode: string;
  regularCode: string;
  gatesCode: string;
  supplierItemCode: string;
  fittingId: string;
  size: string;
  angle: string;
  hoseType: string;
  threadType: string;
  connectionType: string;
  importBatchId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StockItemInput = Omit<StockItemRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;

export interface ProductCategoryRecord {
  id: string;
  mainCategory: StockMainCategory;
  subcategories: string[];
  fastMoverRuleGroup: 'HOSE' | 'FITTING_COMPONENT' | 'CONSUMABLE' | 'UNCLASSIFIED';
  description: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface FastMoverSettings {
  id: string;
  hoseThreshold: number;
  fittingComponentThreshold: number;
  consumablesThreshold: number;
  consumablesEnabled: boolean;
  unclassifiedEnabled: boolean;
  categoryRuleOverrides: Record<string, { enabled: boolean; threshold: number }>;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface StockImportHistoryEntry {
  id: string;
  fileName: string;
  sourceType: 'EXCEL' | 'CSV' | 'DEFAULT_SEED';
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  skippedDuplicateCount: number;
  requiresReviewCount: number;
  missingInfoCount: number;
  fastMoversDetected: number;
  importedBy: string;
  importedByEmail: string;
  createdAt?: unknown;
}

export interface RawStockSpreadsheetRow {
  rowNumber: number;
  itemCode: string;
  description: string;
  apn: string;
  uomCode: string;
  itemTypeCode: string;
  movementTypeCode: string;
  buyerCode: string;
  brand: string;
  conditionCode: string;
  warehouseCode: string;
  avgMonthlyDemand: number;
  averageCost: number;
  binLocation: string;
  bulkLocation: string;
  minStock: number;
  maxStock: number;
  qtyOnHand: number;
  missingFields: string[];
  rawWarnings: string[];
}

export interface StockImportPreviewItem {
  docId: string;
  action: 'INSERT' | 'UPDATE' | 'SKIP_DUPLICATE';
  record: StockItemInput;
  existingDocId?: string;
}

export interface StockImportPreviewResult {
  fileName: string;
  totalRows: number;
  validRows: number;
  toInsertCount: number;
  toUpdateCount: number;
  duplicateInFileCount: number;
  unchangedSkippedCount: number;
  requiresReviewCount: number;
  missingInfoCount: number;
  fastMoversCount: number;
  categoryBreakdown: Record<StockMainCategory, number>;
  previewItems: StockImportPreviewItem[];
}

export interface HazmatStockRecord {
  id: string;
  stockCode: string;
  customerStockCode: string;
  hazmatCode: string;
  itemDescription: string;
  section: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HazmatStockInput = Omit<HazmatStockRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;

export interface GatesReferenceRecord {
  id: string;
  abbreviation: string;
  number: string;
  description: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export type GatesReferenceInput = Omit<GatesReferenceRecord, 'id' | 'updatedBy' | 'updatedAt'>;

export type MatchPriorityType =
  | 'EXACT_JACHRIS'
  | 'EXACT_REGULAR'
  | 'EXACT_SUPPLIER'
  | 'EXACT_GATES'
  | 'PARTIAL'
  | 'PATTERN'
  | 'AI_SUGGESTION'
  | 'NOT_FOUND';

export interface PatternInterpretation {
  detectedBrand?: string;
  detectedStandard?: string;
  detectedSize?: string;
  detectedAngle?: string;
  detectedHoseType?: string;
  detectedConnectionType?: string;
  isJumpSize?: boolean;
  jumpSizeLabel?: string;
  recommendedCategory?: string;
  classificationSummary?: string;
  tokenBreakdown: Array<{ token: string; meaning: string }>;
  reasoning: string;
}

export interface SingleDecodeResult {
  query: string;
  matchType: MatchPriorityType;
  confidence: 'CONFIRMED' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
  exactMatch?: FittingRecord;
  partialMatches: FittingRecord[];
  similarMatches: FittingRecord[];
  crossBrandMatches?: FittingRecord[];
  hazmatStockMatches?: HazmatStockRecord[];
  autoAddedFitting?: FittingRecord;
  patternInterpretation?: PatternInterpretation;
  missingFields: string[];
  warning?: string;
}

export interface HazmatPriceRecord {
  id: string;
  hazmatCode: string;
  compactCode: string;
  description: string;
  unitPrice: number;
  currency: string;
  uom: string;
  notes: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HazmatPriceInput = Omit<
  HazmatPriceRecord,
  'id' | 'compactCode' | 'updatedBy' | 'createdAt' | 'updatedAt'
> & { compactCode?: string };

export type ExportPricingSource = 'NONE' | 'MINING' | 'HAZMAT';

export const CURRENCY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'USD', label: 'USD — US Dollar' },
  { code: 'ZMW', label: 'ZMW — Zambian Kwacha' },
  { code: 'ZAR', label: 'ZAR — South African Rand' },
  { code: 'EUR', label: 'EUR — Euro' },
  { code: 'GBP', label: 'GBP — British Pound' },
];

export interface AiOrderLineResult {
  lineNumber: number;
  originalLine: string;
  extractedCode: string;
  matchSource: 'CATALOGUE_EXACT' | 'PATTERN_BASED' | 'AI_ASSISTED' | 'NOT_FOUND';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  uncertain: boolean;
  uncertaintyReason: string;
  fittingDescription: string;
  brand?: string;
  category?: string;
  jachrisCode: string;
  regularCode: string;
  supplierItemCode: string;
  gatesCode: string;
  size: string;
  angle: string;
  hoseType: string;
  threadType: string;
  connectionType: string;
  matchedFittingId?: string;
  autoAddedToCatalogue?: boolean;
  clientQty?: number;
  notes: string;
}

export interface ThreadStandard {
  id: string;
  standardName: string;
  shortCode: string;
  family: 'Flare & Face Seal' | 'Pipe & Tapered' | 'Metric & DIN' | 'Flange';
  governingNorms: string;
  threadAngle: string;
  sealingMethod: string;
  identification: string;
  measurementGuidance: string;
  applicableFittings: string;
  compatibilityWarning: string;
  calloutSpecs?: {
    maleFeature: string;
    femaleFeature: string;
    sealMechanism: string;
    threadPitchForm: string;
  };
  commonDashTable: Array<{
    dash: string;
    nominalInchOrMm: string;
    threadSpec: string;
    pitchOrTpi: string;
    maleOdMm?: string;
    femaleIdMm?: string;
    extraSpec?: string;
  }>;
  diagramImage?: string;
  diagramType:
    | 'jic37'
    | 'sae45'
    | 'orfs'
    | 'orb'
    | 'bspp'
    | 'bspt'
    | 'npt'
    | 'sae61'
    | 'sae62'
    | 'din_l'
    | 'din_s'
    | 'metric'
    | 'komatsu30'
    | 'jis30_bspp';
}

export type HoseCategory =
  | 'Wire Braid'
  | 'Heavy Multi-Spiral'
  | 'Suction & Return'
  | 'Specialty & Non-Conductive'
  | 'Air, Solvent & Protection';

export interface HoseTypeGuide {
  id: string;
  name: string;
  shortCode: string;
  category: HoseCategory;
  standards: string;
  construction: string;
  tubeAndCover: string;
  pressureRange: string;
  temperatureRange: string;
  bendRadiusNote: string;
  compatibleFittings: string;
  applications: string[];
  hazmatCodes: string;
  jachrisCodes: string;
  gatesManuliCrossRef: string;
  selectionWarning: string;
  diagramVariant:
    | 'braid_1'
    | 'braid_2'
    | 'spiral_4'
    | 'spiral_6'
    | 'suction_helix'
    | 'thermoplastic'
    | 'air_gp'
    | 'sleeve_guard';
  sizeSpecTable: Array<{
    dash: string;
    idInch: string;
    idMm: string;
    maxWpBar: string;
    maxWpPsi: string;
    minBurstPsi: string;
    minBendMm: string;
  }>;
}

export interface SearchHistoryEntry {
  id: string;
  userId: string;
  query: string;
  matchType: Exclude<MatchPriorityType, 'AI_SUGGESTION'>;
  matchedFittingId?: string;
  matchedJachrisCode?: string;
  createdAt?: unknown;
}

export interface AiDecodingHistoryEntry {
  id: string;
  userId: string;
  sourceType: 'TEXT' | 'OCR_DOCUMENT';
  inputLinesCount: number;
  confirmedCount: number;
  aiSuggestedCount: number;
  notFoundCount: number;
  summaryPreview: string;
  results: AiOrderLineResult[];
  createdAt?: unknown;
}

export interface AppSettings {
  id: string;
  catalogueName: string;
  defaultPageSize: number;
  enableAiPatternFallback: boolean;
  catalogueSeedVersion?: number;
  updatedBy: string;
  updatedAt?: unknown;
}

export type FlaggedItemSource =
  | 'SINGLE_DECODE'
  | 'ORDER_DECODE'
  | 'STOCK_FLAG'
  | 'MANUAL_FLAG';

export type FlaggedItemType =
  | 'NOT_FOUND'
  | 'UNCONFIRMED_PATTERN'
  | 'MISSING_HAZMAT_CODE'
  | 'THREAD_MISMATCH'
  | 'AI_UNCERTAIN'
  | 'MANUAL_INVESTIGATION';

export type FlaggedItemSeverity = 'HIGH' | 'MEDIUM' | 'LOW';
export type FlaggedItemStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'DISMISSED';

export interface FlaggedItemInput {
  rawInput: string;
  normalizedCode?: string;
  source: FlaggedItemSource;
  flagType: FlaggedItemType;
  severity: FlaggedItemSeverity;
  reason: string;
  detectedSummary?: string;
  suggestedHazmatCode?: string;
  matchedFittingId?: string;
}

export interface FlaggedItemRecord {
  id: string;
  rawInput: string;
  normalizedCode: string;
  source: FlaggedItemSource;
  flagType: FlaggedItemType;
  severity: FlaggedItemSeverity;
  status: FlaggedItemStatus;
  reason: string;
  detectedSummary: string;
  suggestedHazmatCode: string;
  matchedFittingId: string;
  investigationNotes: string;
  resolvedHazmatCode: string;
  resolvedCatalogueCode: string;
  resolvedBy: string;
  resolvedAt: unknown;
  reportedBy: string;
  reportedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}


