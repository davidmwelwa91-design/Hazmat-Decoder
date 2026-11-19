export type UserRole = 'admin' | 'user';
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
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FittingInput = Omit<FittingRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;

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
  detectedStandard?: string;
  detectedSize?: string;
  detectedAngle?: string;
  detectedHoseType?: string;
  detectedConnectionType?: string;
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
  hazmatStockMatches?: HazmatStockRecord[];
  autoAddedFitting?: FittingRecord;
  patternInterpretation?: PatternInterpretation;
  missingFields: string[];
  warning?: string;
}

export interface AiOrderLineResult {
  lineNumber: number;
  originalLine: string;
  extractedCode: string;
  matchSource: 'CATALOGUE_EXACT' | 'PATTERN_BASED' | 'AI_ASSISTED' | 'NOT_FOUND';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  uncertain: boolean;
  uncertaintyReason: string;
  fittingDescription: string;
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
  commonDashTable: Array<{
    dash: string;
    nominalInchOrMm: string;
    threadSpec: string;
    pitchOrTpi: string;
  }>;
  diagramImage: string;
  diagramType: 'jic37' | 'orfs' | 'bspp' | 'bspt' | 'npt' | 'sae61' | 'sae62' | 'din_l' | 'din_s' | 'metric' | 'komatsu30';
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
  updatedBy: string;
  updatedAt?: unknown;
}
