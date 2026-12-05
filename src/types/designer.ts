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


