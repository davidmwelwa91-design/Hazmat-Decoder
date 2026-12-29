import type { StockItemRecord } from './fitting';

export type FittingStandardId =
  | 'JIC_37'
  | 'SAE_ORB'
  | 'SAE_ORFS'
  | 'NPT'
  | 'BSPP'
  | 'BSPT'
  | 'DIN_24_LIGHT'
  | 'DIN_24_HEAVY'
  | 'METRIC_STRAIGHT'
  | 'SAE_FLANGE_61'
  | 'SAE_FLANGE_62'
  | 'KOMATSU_30'
  | 'BANJO'
  | 'QUICK_COUPLING'
  | 'ADAPTER_STRAIGHT'
  | 'ELBOW_45'
  | 'ELBOW_90'
  | 'TEE_CROSS'
  | 'REDUCER_ENLARGER'
  | 'BULKHEAD'
  | 'GREASE_NIPPLE'
  | 'UNSPECIFIED';

export type ThreadStandardKey =
  | 'JIC_37'
  | 'SAE_ORB'
  | 'SAE_ORFS'
  | 'NPT'
  | 'BSPP'
  | 'BSPT'
  | 'DIN_24_LIGHT'
  | 'DIN_24_HEAVY'
  | 'METRIC_STRAIGHT'
  | 'SAE_FLANGE_61'
  | 'SAE_FLANGE_62'
  | 'KOMATSU_30'
  | 'JIS_30_BSPP'
  | 'BANJO_BSP'
  | 'BANJO_METRIC'
  | 'QUICK_COUPLING_ISO_A'
  | 'QUICK_COUPLING_FLAT_FACE'
  | 'GREASE_NIPPLE'
  | 'UNSPECIFIED';

export type ComponentGeometryAngle =
  | 'Straight'
  | '45°'
  | '90°'
  | 'Tee'
  | 'Cross'
  | 'Reducer'
  | 'Bulkhead'
  | 'Banjo';

export type ConnectionGender = 'FEMALE' | 'MALE' | 'FLANGE_HEAD' | 'UNSPECIFIED';

export type HydraulicMedium =
  | 'HYDRAULIC_OIL'
  | 'WATER_GLYCOL'
  | 'SYNTHETIC_ESTER'
  | 'PHOSPHATE_ESTER'
  | 'DIESEL_FUEL'
  | 'COMPRESSED_AIR'
  | 'WATER_EMULSION';

export type PressureUnit = 'PSI' | 'BAR';
export type LengthUnit = 'MM' | 'M' | 'IN' | 'FT';

export type StockAvailabilityStatus =
  | 'IN STOCK'
  | 'LOW STOCK'
  | 'OUT OF STOCK'
  | 'INDUSTRY STANDARD ALTERNATIVE'
  | 'TECHNICAL VERIFICATION REQUIRED';

export type MatchPriorityTier = 1 | 2 | 3 | 4;

export type ValidationOutcome = 'GREEN' | 'AMBER' | 'RED';

export type AbrasionEnvironment = 'STANDARD' | 'HIGH_ABRASION_MINING' | 'HIGH_HEAT_EXHAUST' | 'NON_CONDUCTIVE_ELECTRICAL' | 'UNDERGROUND_MSHA';

export type HoseStandardCategory =
  | 'SAE 100R1'
  | 'SAE 100R2'
  | 'SAE 100R3'
  | 'SAE 100R4'
  | 'SAE 100R5'
  | 'SAE 100R6'
  | 'SAE 100R7'
  | 'SAE 100R8'
  | 'SAE 100R12'
  | 'SAE 100R13'
  | 'SAE 100R15'
  | 'EN 853'
  | 'EN 856'
  | 'EN 857'
  | 'ISO 18752';

export interface EndRequirementSpec {
  standard: FittingStandardId;
  threadStandard: ThreadStandardKey;
  gender: ConnectionGender;
  dashSize: string;
  geometry: ComponentGeometryAngle;
  portOrMatingDetail: string;
  adapterRequiredNote: string;
  portConfirmed: boolean;
}

export interface CustomerDesignRequirements {
  customerName: string;
  machineModel: string;
  applicationLocation: string;
  hydraulicMedium: HydraulicMedium;
  operatingPressure: number;
  pressureUnit: PressureUnit;
  maxSpikePressure: number | null;
  operatingTempMinC: number;
  operatingTempMaxC: number;
  hoseLengthValue: number;
  hoseLengthUnit: LengthUnit;
  preferredHoseDash: string;
  routingBendNote: string;
  minimumClearanceRadiusMm: number | null;
  abrasionEnvironment: AbrasionEnvironment;
  highImpulseDuty: boolean;
  vacuumRequired: boolean;
  quantity: number;
  orientationClockingDeg?: number;
  plainLanguageInput: string;
  endA: EndRequirementSpec;
  endB: EndRequirementSpec;
}

export interface ThreadProfileSpec {
  standard: ThreadStandardKey;
  dashSize: string;
  nominalLabel: string;
  threadDesignation: string;
  threadForm: string;
  pitchOrTpi: string;
  maleOdMm: number | null;
  femaleIdMm: number | null;
  seatAngleDeg: number | null;
  sealingMethod: string;
  taperRatio: string | null;
  maxRecommendedPsi: number;
  maxRecommendedBar: number;
  incompatibleLookalikes: Array<{
    otherStandard: ThreadStandardKey;
    reason: string;
  }>;
}

export interface ManufacturerHoseSpec {
  id: string;
  manufacturer: string;
  family: string;
  partNumber: string;
  standard: HoseStandardCategory;
  constructionType: '1-Wire Braid' | '2-Wire Braid' | 'Textile Braid' | 'Helical Suction' | 'Thermoplastic' | '4-Wire Spiral' | '6-Wire Spiral';
  dashSize: string;
  idInches: string;
  idMm: number;
  odMm: number;
  maxWorkingPressureBar: number;
  maxWorkingPressurePsi: number;
  minBurstPressurePsi: number;
  minTempC: number;
  maxTempC: number;
  minBendRadiusMm: number;
  impulseCycles: number;
  vacuumInHg: number;
  abrasionCover: string;
  flameResistantMsha: boolean;
  nonConductive: boolean;
  compatibleMedia: HydraulicMedium[];
  compatibleFittingSeries: string[];
  ferruleSeries: string[];
  skiveRequirement: 'NO-SKIVE' | 'EXTERNAL SKIVE' | 'INTERNAL & EXTERNAL SKIVE';
  sourceReference: string;
  isDemoCatalogue: boolean;
}

export interface ManufacturerFittingSpec {
  id: string;
  manufacturer: string;
  series: string;
  partNumber: string;
  description: string;
  threadStandard: ThreadStandardKey;
  secondaryThreadStandard?: ThreadStandardKey;
  geometry: ComponentGeometryAngle;
  gender: ConnectionGender;
  secondaryGender?: ConnectionGender;
  dashSize: string;
  secondaryDashSize?: string;
  hoseDashSize?: string;
  threadSpec: string;
  seatAngleDeg: number | null;
  sealingMethod: string;
  maxWorkingPressureBar: number;
  maxWorkingPressurePsi: number;
  cutOffFactorMm: number;
  role: 'HOSE_END' | 'ADAPTER' | 'REDUCER' | 'ELBOW' | 'TEE' | 'BULKHEAD' | 'QUICK_COUPLER';
  compatibleHoseSeries: string[];
  requiredFerruleSeries?: string;
  sourceReference: string;
  isDemoCatalogue: boolean;
}

export interface CrimpSpecificationRecord {
  id: string;
  hoseManufacturer: string;
  hoseFamily: string;
  hoseStandard: string;
  dashSize: string;
  fittingManufacturer: string;
  fittingSeries: string;
  fittingPartNumbers: string[];
  ferrulePartNumber: string;
  crimpingMachine: string;
  dieSet: string;
  crimpDiameterMm: number;
  toleranceMm: number;
  skiveRequirement: 'NO-SKIVE' | 'EXTERNAL SKIVE' | 'INTERNAL & EXTERNAL SKIVE';
  skiveLengthMm: number | null;
  insertionDepthMm: number;
  assemblyInstructions: string[];
  inspectionRequirements: string[];
  sourceReference: string;
}

export interface CrimpLookupResult {
  verified: boolean;
  statusMessage: string;
  hoseManufacturer: string;
  hoseSeries: string;
  hoseIdAndDash: string;
  fittingManufacturer: string;
  fittingSeriesAndPart: string;
  fittingConnectionType: string;
  fittingDashSize: string;
  ferrulePartNumber: string;
  crimpingMachine: string;
  dieSet: string;
  crimpDiameterDisplay: string;
  crimpToleranceDisplay: string;
  skiveRequirement: string;
  insertionDepthDisplay: string;
  assemblyInstructions: string[];
  inspectionRequirements: string[];
  sourceReference: string;
}

export interface StockMatchResult {
  priorityTier: MatchPriorityTier;
  availabilityStatus: StockAvailabilityStatus;
  confirmedHazmatStock: boolean;
  hazmatStockCode: string;
  erpItemCode: string;
  jachrisCode: string;
  gatesCode: string;
  regularCode: string;
  manufacturer: string;
  manufacturerPartNumber: string;
  description: string;
  qtyOnHand: number | null;
  minStock: number | null;
  warehouseLocation: string;
  binLocation: string;
  uom: string;
  pressureRatingPsi: number | null;
  adapterNote?: string;
  sourceLabel: string;
}

export interface ChainInterfaceCheck {
  compatible: boolean;
  severity: ValidationOutcome;
  reason: string;
  threadMatch: boolean;
  genderMatch: boolean;
  sealingMatch: boolean;
  sizeMatch: boolean;
}

export interface ChainPortSpec {
  threadStandard: ThreadStandardKey;
  gender: ConnectionGender;
  dashSize: string;
  sealingMethod: string;
  threadSpec: string;
  confirmed: boolean;
}

export interface ChainNode {
  id: string;
  end: 'A' | 'B';
  order: number;
  kind: 'MACHINE_PORT' | 'ADAPTER' | 'REDUCER' | 'ELBOW' | 'BULKHEAD' | 'HOSE_FITTING';
  label: string;
  partNumber: string;
  manufacturer: string;
  geometry: ComponentGeometryAngle;
  inputPort: ChainPortSpec;
  outputPort: ChainPortSpec;
  maxPressurePsi: number;
  maxPressureBar: number;
  cutOffMm: number;
  stockMatch: StockMatchResult;
  interfaceToNextCheck?: ChainInterfaceCheck;
}

export interface EngineeringCheckItem {
  id: string;
  title: string;
  outcome: ValidationOutcome;
  ruleDetail: string;
  measuredValue: string;
  requiredLimit: string;
}

export interface ValidationReport {
  overallOutcome: ValidationOutcome;
  approvedForWorkshop: boolean;
  effectiveAssemblyMaxPsi: number;
  effectiveAssemblyMaxBar: number;
  limitingComponent: string;
  blockingReasons: string[];
  advisoryWarnings: string[];
  checks: EngineeringCheckItem[];
}

export interface BomLineItem {
  lineNo: number;
  componentRole: string;
  partNumber: string;
  hazmatCode: string;
  erpItemCode: string;
  manufacturer: string;
  description: string;
  quantity: number;
  uom: string;
  pressureRatingPsi: number | null;
  stockStatus: StockAvailabilityStatus;
  priorityTier: MatchPriorityTier;
  warehouseBin: string;
  sourceReference: string;
}

export interface HoseCutCalculation {
  overallLengthMm: number;
  endACutOffMm: number;
  endBCutOffMm: number;
  cutHoseLengthMm: number;
  toleranceMm: number;
  endAOrientationDeg: number;
  endBOrientationDeg: number;
  orientationClockingDeg?: number;
}

export interface HoseAssemblyDesign {
  designId: string;
  createdAtIso: string;
  requirements: CustomerDesignRequirements;
  selectedHose: ManufacturerHoseSpec;
  hoseStockMatch: StockMatchResult;
  endAChain: ChainNode[];
  endBChain: ChainNode[];
  endAHoseFitting: ManufacturerFittingSpec;
  endBHoseFitting: ManufacturerFittingSpec;
  endAFittingStock: StockMatchResult;
  endBFittingStock: StockMatchResult;
  endAFerruleStock: StockMatchResult;
  endBFerruleStock: StockMatchResult;
  crimpEndA: CrimpLookupResult;
  crimpEndB: CrimpLookupResult;
  cutCalculation: HoseCutCalculation;
  validation: ValidationReport;
  bom: BomLineItem[];
  clarificationQuestions: string[];
}

export interface RecommendedAccessorySpec {
  category:
    | 'SPIRAL_GUARD'
    | 'SPRING_GUARD'
    | 'FIRE_SLEEVE'
    | 'FLANGE_CLAMP_KIT'
    | 'SEAL_OR_ORING_KIT'
    | 'THREAD_SEALANT'
    | 'QUICK_COUPLING'
    | 'PROTECTION_SLEEVE';
  title: string;
  reason: string;
  searchKeywords: string[];
}

export type FailureMechanism =
  | 'ABRASION'
  | 'EXCESSIVE_PRESSURE'
  | 'PRESSURE_SPIKES'
  | 'EXCESSIVE_BENDING_KINKING'
  | 'TWISTING'
  | 'HEAT_DAMAGE'
  | 'CHEMICAL_DETERIORATION'
  | 'EXTERNAL_IMPACT'
  | 'VIBRATION_FATIGUE'
  | 'CORROSION'
  | 'IMPROPER_INSTALLATION';

export interface FailureAnalysisFinding {
  mechanism: FailureMechanism;
  label: string;
  certainty: 'CONFIRMED_SYMPTOM' | 'SUSPECTED_CAUSE';
  evidence: string;
  preventiveActions: string[];
}

export interface FailureAnalysisReport {
  hasFailureDescription: boolean;
  symptomSummary: string;
  findings: FailureAnalysisFinding[];
  recommendedPreventiveActions: string[];
}

export type ProvenanceTag =
  | 'CUSTOMER_PROVIDED'
  | 'TECHNICIAN_CONFIRMED'
  | 'AI_INTERPRETED'
  | 'ENGINEERING_ASSUMPTION'
  | 'INVENTORY_VERIFIED'
  | 'MANUFACTURER_VERIFIED';

export interface ProvenanceEntry {
  field: string;
  value: string;
  provenance: ProvenanceTag;
  note?: string;
}

export type AssemblyBuildOptionKind =
  | 'BEST_RECOMMENDED'
  | 'ALTERNATIVE'
  | 'EXTERNAL_PROCUREMENT';

export interface AssemblyBuildOption {
  kind: AssemblyBuildOptionKind;
  title: string;
  priorityTier: 1 | 2 | 3 | 4 | 5;
  badge: string;
  hoseId?: string;
  hoseSummary: string;
  endASummary: string;
  endBSummary: string;
  adaptersSummary: string;
  whySelected: string;
  advantages: string[];
  disadvantages: string[];
  stockStatusLabel: string;
  safetyOutcome: ValidationOutcome;
}

export type MissingCriticalField =
  | 'OPERATING_PRESSURE'
  | 'HOSE_LENGTH'
  | 'END_A_STANDARD'
  | 'END_B_STANDARD'
  | 'HYDRAULIC_MEDIUM'
  | 'HOSE_SIZE';

export interface AiParsedRequirementsResponse {
  customerName?: string;
  machineModel?: string;
  applicationLocation?: string;
  hydraulicMedium?: HydraulicMedium;
  operatingPressure?: number;
  pressureUnit?: PressureUnit;
  maxSpikePressure?: number | null;
  operatingTempMinC?: number;
  operatingTempMaxC?: number;
  abrasionEnvironment?: AbrasionEnvironment;
  highImpulseDuty?: boolean;
  vacuumRequired?: boolean;
  hoseLengthValue?: number;
  hoseLengthUnit?: LengthUnit;
  preferredHoseDash?: string;
  routingBendNote?: string;
  quantity?: number;
  endA?: Partial<EndRequirementSpec>;
  endB?: Partial<EndRequirementSpec>;
  scenarioCategory?: string;
  scenarioInsights?: string[];
  recommendedAccessories?: RecommendedAccessorySpec[];
  failureSymptom?: string;
  failureAnalysis?: FailureAnalysisReport;
  missingCriticalFields?: MissingCriticalField[];
  assumptions?: string[];
  clarificationQuestions: string[];
  engineeringSummary: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface RecommendedHoseOption {
  hose: ManufacturerHoseSpec;
  rank: number;
  badge: string;
  safetyMarginPct: number;
  reasonSummary: string;
  passReasons: string[];
  advisoryNotes: string[];
  stockMatch: StockMatchResult;
  isSelected: boolean;
}

export interface RecommendedFittingOption {
  end: 'A' | 'B';
  primary: ManufacturerFittingSpec;
  primaryStock: StockMatchResult;
  ferrulePartNumber: string;
  ferruleStock: StockMatchResult;
  adapterChain: ChainNode[];
  alternatives: Array<{
    fitting: ManufacturerFittingSpec;
    stock: StockMatchResult;
    reason: string;
  }>;
}

export interface RecommendedAccessoryOption {
  category: RecommendedAccessorySpec['category'];
  title: string;
  reason: string;
  priority: 'ESSENTIAL' | 'RECOMMENDED';
  matchedStock?: {
    itemCode: string;
    supplierCode: string;
    description: string;
    qtyOnHand: number | null;
    uom: string;
    warehouseBin: string;
    source: string;
  } | null;
}

export interface ScenarioRecommendationReport {
  scenarioCategory: string;
  readinessLabel: string;
  inventoryConnected: boolean;
  inventoryStatusNote: string;
  stockPriorityTier: 1 | 2 | 3 | 4 | 5;
  stockPriorityLabel: string;
  insights: string[];
  failureAnalysis: FailureAnalysisReport;
  buildOptions: AssemblyBuildOption[];
  provenance: ProvenanceEntry[];
  topHoses: RecommendedHoseOption[];
  endA: RecommendedFittingOption;
  endB: RecommendedFittingOption;
  accessories: RecommendedAccessoryOption[];
}

// ============================================================================
// HYDRAFORGE ASSEMBLY DESIGNER — VERSIONED DATA LAYER, RULES ENGINE & STATE
// ============================================================================

export type Provenance =
  | 'customer_stated'
  | 'tech_confirmed'
  | 'measured'
  | 'layline_read'
  | 'inventory_record'
  | 'manufacturer_data'
  | 'ai_inferred'
  | 'assumption';

export const HARD_CHECK_OK: readonly Provenance[] = [
  'manufacturer_data',
  'measured',
  'layline_read',
] as const;

export type AssemblyReadiness = 'Draft' | 'Compatible' | 'Verified' | 'Released';

export type RuleStatus = 'Pass' | 'Pending' | 'Fail';
export type RuleSeverity = 'hard' | 'advisory';

export type RuleId =
  | 'R-INT-01'
  | 'R-INT-02'
  | 'R-INT-03'
  | 'R-INT-04'
  | 'R-APP-01'
  | 'R-APP-02'
  | 'R-PRS-01'
  | 'R-PRS-02'
  | 'R-PRS-03'
  | 'R-FLD-01'
  | 'R-TMP-01'
  | 'R-IMP-01'
  | 'R-GEO-01'
  | 'R-GEO-02'
  | 'R-CRP-01'
  | 'R-REL-01'
  | 'R-REL-02'
  | 'R-REL-03';

export interface CheckResult {
  ruleId: RuleId;
  group: 'A' | 'B' | 'C' | 'D' | 'E';
  title: string;
  status: RuleStatus;
  severity: RuleSeverity;
  message: string;
  evidence: string[];
  requiredAction?: string;
  blockedBy?: RuleId;
}

export interface DataRecordMeta {
  source: string; // manufacturer name, "Hazmat inventory", or "PLACEHOLDER"
  sourceDoc: string; // catalogue / datasheet ref + page
  effectiveDate: string; // ISO date
  dataVersion: string;
  retired?: boolean;
  retiredAt?: string;
}

export type SealMethod =
  | 'flare'
  | 'oring-face'
  | 'oring-boss'
  | 'bonded-seal'
  | 'taper-thread'
  | 'cone24'
  | 'flange'
  | 'other';

export interface ConnectionSpec {
  standard: string; // "JIC", "SAE45", "ORFS", "BSPP", "BSPT", "NPT", "ISO6149", "SAE_J1926", "DIN24L", "DIN24S", "SAE_C61", "SAE_C62", "KOMATSU30", "UNKNOWN"
  threadSize: string; // e.g. "3/4-16 UNF", "G 1/2", "1/2 NPT", "M22x1.5"
  pitchOrTpi: string; // e.g. "16 TPI", "14 TPI", "1.5 mm"
  gender: 'male' | 'female' | 'flange' | 'unknown';
  seatAngleDeg?: number | null;
  sealMethod: SealMethod | 'unknown';
  dashSize?: number | null; // e.g. 8, 12, 16
  measuredOdMm?: number | null;
  measuredIdMm?: number | null;
  measuredPitchOrTpi?: string | null;
  sealSpec?: string; // e.g. "NBR" | "FKM" | "PTFE"
  tempMinC?: number;
  tempMaxC?: number;
}

export interface DataLayerHose extends DataRecordMeta {
  id: string;
  manufacturer: string;
  series: string;
  partNumber: string;
  standard: string; // e.g. "SAE 100R2", "EN 857 2SC"
  dashSize: number;
  idMm: number;
  odMm: number;
  workingPressureBar: number;
  burstPressureBar: number;
  tempMinC: number;
  tempMaxC: number;
  minBendRadiusMm: number;
  fluidCompat: string[]; // tube/cover compatibility tags
  impulseRated?: boolean;
  pressureDeratingByTemp?: { tempC: number; factor: number }[];
  lengthChangePctAtMaxWp?: number; // +/- elongation/contraction factor if provided by datasheet
  abrasionCover?: string;
}

export interface DataLayerFitting extends DataRecordMeta {
  id: string;
  manufacturerCode: string;
  description: string;
  hoseDash: number; // 0 for non-hose adapters/reducers/elbows
  role: 'hose_end' | 'adapter' | 'reducer' | 'elbow';
  connection: ConnectionSpec; // primary / hose-facing or port-A connection
  secondaryConnection?: ConnectionSpec; // for adapters/reducers/elbows (port-B / mating end)
  angleDeg?: 0 | 45 | 90 | 135 | 180;
  stemType: string;
  ratedPressureBar: number;
  deductionMm: number; // length deduction (cut-off factor)
  straightLengthBehindMm: number;
  sealMaterial?: string; // e.g. "Carbon Steel / NBR", "Carbon Steel / FKM", "Metal-to-Metal"
  sealTempMinC?: number;
  sealTempMaxC?: number;
}

export interface ApprovedCombo extends DataRecordMeta {
  id: string;
  hoseId: string;
  fittingId: string;
  ferruleId?: string;
  assemblyRatedPressureBar: number;
  notes?: string;
}

export interface CrimpSpec extends DataRecordMeta {
  id: string;
  hoseId: string;
  fittingId: string;
  ferruleId?: string;
  dieSet: string;
  machine: string;
  crimpDiameterMm: number;
  tolMm: number;
  insertionDepthMm?: number;
  skiveRequirement?: string;
  assemblySteps?: string[];
  inspectionSteps?: string[];
}

export type ExactStockStatus =
  | 'in_stock'
  | 'qty_unverified'
  | 'out_of_stock'
  | 'not_listed'
  | 'catalogue_only';

export const EXACT_STOCK_STATUS_LABELS: Record<ExactStockStatus, string> = {
  in_stock: 'In stock and available',
  qty_unverified: 'In stock quantity unverified',
  out_of_stock: 'Out of stock',
  not_listed: 'Not in inventory',
  catalogue_only: 'In manufacturer catalogue only',
};

export interface DataLayerStockItem {
  sku: string;
  description: string;
  attributes: Partial<ConnectionSpec> & {
    hoseSeries?: string;
    dashSize?: number;
    angleDeg?: number;
  };
  fittingId?: string;
  hoseId?: string;
  ferruleId?: string;
  qtyOnHand?: number;
  warehouseLocation?: string;
  binLocation?: string;
  status: ExactStockStatus;
  lastSyncedAt: string;
}

export interface StockImportUnmatchedRow {
  rowNumber: number;
  rawSummary: string;
  sku?: string;
  description?: string;
  reason: string;
}

export interface StockImportReport {
  fileName: string;
  importedAt: string;
  totalRows: number;
  matchedCount: number;
  items: DataLayerStockItem[];
  legacyRecords: StockItemRecord[];
  unmatchedRows: StockImportUnmatchedRow[];
}

export interface VersionedDataLayer {
  version: string;
  updatedAt: string;
  isSampleData: boolean;
  hoses: DataLayerHose[];
  fittings: DataLayerFitting[];
  approvedCombos: ApprovedCombo[];
  crimpSpecs: CrimpSpec[];
}

export interface TrackedField<T> {
  value: T | null;
  provenance: Provenance;
  confidence?: number;
  evidence?: string;
  needsConfirmation?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LaylineReading {
  manufacturer: TrackedField<string>;
  type: TrackedField<string>;
  size: TrackedField<string>;
  standard: TrackedField<string>;
  pressure: TrackedField<string>;
  dateCode: TrackedField<string>;
  rawText?: string;
}

export interface FailureRecord {
  observedDamage: TrackedField<string>;
  suspectedCause: TrackedField<string>;
  confirmedCause: TrackedField<string>; // AI may NEVER write this field
  rootCauseCategory: 'abrasion' | 'heat' | 'over_bending' | 'pressure_spikes' | 'wrong_hose' | 'other' | null;
  preventiveActionTaken: string;
}

export interface IntakeField<T> {
  value: T | null;
  confidence: number;
  evidence: string;
  provenance: 'customer_stated' | 'ai_inferred' | 'layline_read';
}

export interface IntakeExtraction {
  equipment: IntakeField<string>;
  application: IntakeField<string>;
  hoseFunction: IntakeField<string>;
  reportedPressure: IntakeField<{ value: number; unit: 'bar' | 'psi' | 'MPa' }>;
  hoseSize: IntakeField<string>;
  endA: IntakeField<Partial<ConnectionSpec>>;
  endB: IntakeField<Partial<ConnectionSpec>>;
  fluid: IntakeField<string>;
  tempC: IntakeField<number>;
  lengthMm: IntakeField<number>;
  failure: {
    observed: string | null;
    suspected: string | null;
    // confirmed is NEVER set by AI
  };
  layline?: {
    manufacturer: { value: string | null; confidence: number };
    type: { value: string | null; confidence: number };
    size: { value: string | null; confidence: number };
    standard: { value: string | null; confidence: number };
    pressure: { value: string | null; confidence: number };
    dateCode: { value: string | null; confidence: number };
  } | null;
  urgency: 'breakdown' | 'planned' | 'unknown';
  missing: { field: string; question: string; blocks: string[] }[];
}

export interface CaliperMeasurementInput {
  end: 'A' | 'B';
  measuredOdMm: number | null;
  measuredIdMm: number | null;
  pitchOrTpi: string;
  seatAngleDeg: number | null;
  sealHint: SealMethod | 'unknown';
  usedThreadGauge: boolean;
}

export interface ThreadCandidateMatch {
  standard: string;
  threadSize: string;
  pitchOrTpi: string;
  dashSize: number;
  seatAngleDeg: number | null;
  sealMethod: SealMethod;
  nominalMaleOdMm: number;
  confidence: number; // 0..100
  matchNotes: string;
  lookalikeWarning?: string;
}

export interface EndAssemblyChain {
  portSpec: TrackedField<ConnectionSpec>;
  adapterIds: string[]; // adapter / reducer / elbow DataLayerFitting IDs from port -> hose-end
  hoseEndFittingId: string | null;
  ferruleId: string | null;
  orientationDeg: number; // simple degrees 0..359
  straightLengthBehindMm: number | null;
  straightLengthProvenance: Provenance;
  selectedDieSet: string | null;
  selectedMachine: string | null;
}

export type UserRole = 'Builder' | 'Approver' | 'Admin';

export interface DesignerUserIdentity {
  id: string;
  name: string;
  role: UserRole;
}

export interface DesignerPolicy {
  approved_combinations_only: boolean; // default true
}

export interface OverrideRecord {
  id: string;
  ruleId: RuleId;
  approverId: string;
  approverName: string;
  reason: string;
  timestamp: string;
  active: boolean;
}

export interface PostBuildRecord {
  measuredCrimpOdEndAMm: number | null;
  measuredCrimpOdEndBMm: number | null;
  measuredLengthMm: number | null;
  proofTestPassed: boolean;
  proofTestPressureBar: number | null;
  proofTestStandard: string;
  cleanlinessConfirmed: boolean;
  traceabilityId: string;
  recordedAt: string | null;
  recordedBy: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  eventType: 'field_change' | 'check_change' | 'export' | 'override' | 'release' | 'ai_intake' | 'policy_change';
  field?: string;
  oldValue?: string;
  newValue?: string;
  provenance?: Provenance;
  summary: string;
}

export interface InstrumentationMetrics {
  intakeStartedAt: string | null;
  buildSheetGeneratedAt: string | null;
  aiPopulatedFieldsCount: number;
  techCorrectedAiFieldsCount: number;
  falseVerifiedAttemptsBlocked: number;
  completedJobsCount: number;
  firstPassCorrectCount: number;
  noMissingFieldsAtReleaseCount: number;
}

export interface RulesEvaluationResult {
  checks: CheckResult[];
  readiness: AssemblyReadiness;
  effectiveAssemblyRatingBar: number | null;
  limitingComponent: string | null;
  cutLengthResult: {
    cutLengthMm: number | null;
    formulaText: string;
    sources: Array<{ label: string; value: string; provenance: Provenance }>;
  };
  crimpEndA: {
    spec: CrimpSpec | null;
    blocked: boolean;
    reason: string;
  };
  crimpEndB: {
    spec: CrimpSpec | null;
    blocked: boolean;
    reason: string;
  };
  nextRequiredAction: string;
  counts: { pass: number; pending: number; fail: number };
}

export interface DesignerAssemblyState {
  assemblyId: string;
  builderId: string;
  builderName: string;
  approverId: string | null;
  approverName: string | null;
  releasedAt: string | null;
  activePhase: 1 | 2 | 3 | 4 | 5;
  noSampleAvailable: boolean;
  rawIntakeText: string;
  intakeAttachmentName: string | null;
  intakeAttachmentPreviewUrl: string | null;
  equipment: TrackedField<string>;
  application: TrackedField<string>;
  hoseFunction: TrackedField<string>;
  customerName: TrackedField<string>;
  urgency: 'breakdown' | 'planned' | 'unknown';
  reportedPressureBar: TrackedField<number>;
  reliefValveBar: TrackedField<number>;
  expectedSurgeBar: TrackedField<number>;
  dutyCycle: TrackedField<'impulse' | 'steady'>;
  workingTempC: TrackedField<number>;
  fluidType: TrackedField<string>;
  overallLengthMm: TrackedField<number>;
  routedBendRadiusMm: TrackedField<number>;
  selectedHoseId: string | null;
  endA: EndAssemblyChain;
  endB: EndAssemblyChain;
  failure: FailureRecord;
  layline: LaylineReading | null;
  missingQuestions: Array<{ field: string; question: string; blocks: string[] }>;
  aiCorrectedFields: string[];
  aiPopulatedFields: string[];
  overrides: OverrideRecord[];
  postBuild: PostBuildRecord;
  auditLog: AuditLogEntry[];
  metrics: InstrumentationMetrics;
  lastCheckSnapshot: Record<string, RuleStatus>;
  readiness: AssemblyReadiness;
  evaluation: RulesEvaluationResult | null;
  rejectedActionReason: string | null;
}

export interface AssemblyOptionCandidate {
  optionId: string;
  hose: DataLayerHose;
  endAFitting: DataLayerFitting;
  endBFitting: DataLayerFitting;
  endAAdapters: DataLayerFitting[];
  endBAdapters: DataLayerFitting[];
  componentCount: number;
  allInStock: boolean;
  stockSummaryStatus: ExactStockStatus;
  notes: string[];
}

export interface AssemblyRecommendationResult {
  options: AssemblyOptionCandidate[];
  noSafeStockSolution: boolean;
  reasons: string[];
  procurementAdvice: string[];
}



