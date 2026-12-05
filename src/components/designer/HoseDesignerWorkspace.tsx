import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Loader2,
  PackageCheck,
  RotateCcw,
  RotateCw,
  Ruler,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { FittingRecord, HazmatStockRecord, StockItemRecord } from '../../types/fitting';
import {
  AbrasionEnvironment,
  AiParsedRequirementsResponse,
  ComponentGeometryAngle,
  ConnectionGender,
  CustomerDesignRequirements,
  FittingStandardId,
  HydraulicMedium,
  LengthUnit,
  PressureUnit,
  StockAvailabilityStatus,
  ValidationOutcome,
} from '../../types/designer';
import {
  FITTING_STANDARDS_CATALOG,
  lookupThreadProfile,
  MANUFACTURER_FITTING_DATABASE,
  THREAD_PROFILES,
} from '../../data/designerTechnicalDb';
import {
  applyStandardSelectionToEnd,
  assembleHoseDesign,
  buildScenarioRecommendations,
  DesignOverrides,
  enrichScenarioInterpretation,
  evaluateHoseSelection,
  lookupCrimpSpecification,
  parseDesignerInventoryFile,
  parsePlainLanguageRequirements,
  searchDesignerDatabases,
} from '../../lib/designer';
import { exportDesignBomToExcel, exportDesignReportToPdf } from '../../lib/designer/reportExport';
import { DEFAULT_DESIGN_REQUIREMENTS, DESIGN_PRESET_EXAMPLES } from './DesignPresets';
import { VisualAssemblyCanvas } from './VisualAssemblyCanvas';
import { ChainBuilderPanel } from './ChainBuilderPanel';
import { StampedAssistantModal } from './StampedAssistantModal';
import { ThreadGaugeReferenceModal } from './ThreadGaugeReferenceModal';
import { ClockingAngleDial } from './ClockingAngleDial';

interface StageGuidance {
  title: string;
  subtitle: string;
  workshopTips: string[];
  pitfallsToAvoid: string[];
}

const STAGE_GUIDANCE_MAP: Record<number, StageGuidance> = {
  1: {
    title: 'Stage 1: Customer Requirements & S.T.A.M.P.E.D. Baseline',
    subtitle: 'Accurate operating conditions prevent catastrophic premature assembly blowouts.',
    workshopTips: [
      'Confirm continuous working pressure vs surge spikes — relief valve chatter or excavator hammer circuits spike 30%–50% above nominal.',
      'Check temperature limits: Standard nitrile rubber hardens and cracks if fluid exceeds 100°C; cold hydraulic starts below -20°C require low-temp covers.',
      'Always allow 2%–4% slack for pressurized hose contraction (never route a taut hose between fixed points).',
    ],
    pitfallsToAvoid: [
      'Never match a hose purely by fitting size (e.g. a -16 fitting can be crimped on a -12 hose with a jump-size fitting).',
      'Never ignore phosphate-ester or water-glycol fluids — standard nitrile inner tubes will dissolve.',
    ],
  },
  2: {
    title: 'Stage 2: Connection Standards & Caliper Pitch Verification',
    subtitle: 'Measure thread OD, female ID, and pitch with vernier caliper before specifying adapters.',
    workshopTips: [
      'Check sealing face geometry: JIC seals on 37° metal cone, ORFS on elastomer O-ring face, BSPP/DIN on bonded seal or 60°/24° cone, NPT on thread taper.',
      'Use the Caliper & Thread Quick Sheet button above to compare measured mm dimensions against dash standards.',
      'Look for machined flat spot on female swivel nuts (indicates BSPP or metric parallel threads).',
    ],
    pitfallsToAvoid: [
      'BSPP and NPT are NOT interchangeable — 1/2" NPT has 14 TPI with 60° pitch, while 1/2" BSP has 14 TPI with 55° Whitworth form.',
      'SAE 45° and JIC 37° have identical threads in -04, -05, -08, and -10, but will crush and leak if mated due to 8° cone angle difference.',
    ],
  },
  3: {
    title: 'Stage 3: Hydraulic Hose Selection & Pressure Envelope',
    subtitle: 'Ensure wire reinforcement, impulse rating, and bend radius meet OEM duty cycle.',
    workshopTips: [
      'Use 2-wire braided (100R2/EN857) for medium-pressure flexible boom lines; use 4-wire or 6-wire spiral (100R12/R13/R15) for high-impulse severe hydrostatic drives.',
      'When routing around excavator pins or articulation joints, verify minimum bend radius (MBR) at full articulation.',
      'For high-wear mining environments, prioritize MSHA-approved abrasion covers (RockMaster / ShieldMaster).',
    ],
    pitfallsToAvoid: [
      'Never bend a hose tighter than manufacturer MBR — wire reinforcement buckles and bursts under pressure.',
      'Never exceed manufacturer working pressure rating, regardless of hose burst safety factor (4:1 is for shock absorption, not continuous use).',
    ],
  },
  4: {
    title: 'Stage 4: Fitting Configuration & Cut-Off Deduction',
    subtitle: 'Select exact hose stems and account for cut-off factors to achieve accurate overall length.',
    workshopTips: [
      'Hose Cut Length = Desired Overall Assembly Length (OAL) minus End A Cut-Off (C) minus End B Cut-Off (C).',
      'Elbow fittings (45° and 90°) provide smoother hydraulic flow and reduce hose stress around sharp corners.',
      'When both ends have elbows, set the Phase Clocking Angle (0° to 360°) to eliminate installation twist.',
    ],
    pitfallsToAvoid: [
      'Never cut the hose to the OAL without subtracting fitting cut-off factors — the resulting hose will be too long and cause kinking.',
      'Never mix series stems (e.g. spiral interlock stems on wire braid hose) unless explicitly validated by manufacturer crimp matrix.',
    ],
  },
  5: {
    title: 'Stage 5: Adapter Chains & Port Interfacing',
    subtitle: 'Construct verified adapter paths when hose ends cannot connect directly to the manifold.',
    workshopTips: [
      'Keep adapter chains as short as possible (maximum 1 to 2 adapters) to minimize potential leak paths and flow resistance.',
      'Always install solid male adapters into ports first, torquing to specification, before attaching female swivel hose ends.',
      'Use SAE ORB or DIN heavy stud fittings for manifold blocks rather than tapered pipe threads.',
    ],
    pitfallsToAvoid: [
      'Never use thread tape (PTFE) on flared or O-ring fittings — loose tape shreds can enter proportional valves and seize spools.',
      'Never force an adapter with incorrect thread pitch into an aluminum or steel manifold port.',
    ],
  },
  6: {
    title: 'Crimp Specification Verification',
    subtitle: 'Manufacturer crimp diameters, dies, and insertion depths.',
    workshopTips: [
      'Mark the insertion depth with a paint pen before inserting the stem to the shoulder.',
      'Measure crimp diameter across the middle of the collar ribs at two points 90° apart.',
      'Inspect ferrule after crimping to verify it is centered and no wire braid was damaged.',
    ],
    pitfallsToAvoid: [
      'Never extrapolate crimp diameters — under-crimping blows off the stem; over-crimping crushes the tube.',
      'Never mix ferrules across brands (e.g. Manuli ferrule on Parker hose or vice-versa).',
    ],
  },
  7: {
    title: 'Engineering Safety Audit',
    subtitle: 'Working pressure, surge, fluid compatibility, and bend radius checks.',
    workshopTips: [
      'Assembly pressure capacity is governed by its lowest-rated component.',
      'Resolve all verification items before releasing the assembly to fabrication.',
    ],
    pitfallsToAvoid: [
      'Do not fabricate any assembly with a failing pressure, fluid, or bend-radius check.',
      'Never disregard fluid compatibility warnings on synthetic or water-glycol circuits.',
    ],
  },
  8: {
    title: 'Visual Schematic & Clocking',
    subtitle: 'Engineering drawing and elbow phase angle alignment.',
    workshopTips: [
      'For dual-elbow hoses, look from End A (12 o\'clock reference) and measure End B clockwise.',
      'Even a 5°–7° installation twist sharply reduces hose fatigue life.',
    ],
    pitfallsToAvoid: [
      'Never twist a hose during installation to align an elbow — adjust clocking before crimping.',
    ],
  },
  9: {
    title: 'Bill of Materials & Stock',
    subtitle: 'Confirmed workshop inventory and manufacturer catalogue parts.',
    workshopTips: [
      'Use Copy BOM (TSV) to paste line items directly into ERP or spreadsheets.',
      'Verify hose roll batch numbers before cutting.',
    ],
    pitfallsToAvoid: [
      'Do not substitute parts without re-checking pressure rating and thread standard.',
    ],
  },
  10: {
    title: 'Final Engineering Summary',
    subtitle: 'Export PDF job sheets and Excel BOMs for workshop sign-off.',
    workshopTips: [
      'Attach the PDF report to the customer job card and tag the completed hose assembly.',
      'Perform hydrostatic proof testing per workshop procedure prior to dispatch.',
    ],
    pitfallsToAvoid: [
      'Never dispatch an untagged high-pressure hydraulic assembly.',
    ],
  },
};

interface GuidanceCardProps {
  stageId: number;
  expanded: boolean;
  onToggle: () => void;
  onOpenStamped: () => void;
  onOpenThreadGauge: () => void;
}

const TechnicianGuidanceCard: React.FC<GuidanceCardProps> = ({
  stageId,
  expanded,
  onToggle,
  onOpenStamped,
  onOpenThreadGauge,
}) => {
  const guide = STAGE_GUIDANCE_MAP[stageId];
  if (!guide) return null;

  return (
    <div className="bg-[#0E131D] border border-[#1E2738] rounded-lg px-3.5 py-2.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
        >
          <GraduationCap className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-medium text-slate-200 group-hover:text-white truncate">
            Workshop Tips: {guide.title}
          </span>
          <span className="text-xs text-slate-400 hidden md:inline truncate">
            · {guide.subtitle}
          </span>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          {stageId === 1 && (
            <button
              type="button"
              onClick={onOpenStamped}
              className="px-2.5 py-1 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-blue-300 border border-[#283348] rounded inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3 h-3" />
              S.T.A.M.P.E.D.
            </button>
          )}
          {stageId === 2 && (
            <button
              type="button"
              onClick={onOpenThreadGauge}
              className="px-2.5 py-1 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-blue-300 border border-[#283348] rounded inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Ruler className="w-3 h-3" />
              Caliper Sheet
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-400 hover:text-white rounded hover:bg-[#1A2335] cursor-pointer whitespace-nowrap"
          >
            <span>{expanded ? 'Hide' : 'Tips'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#1D2536] text-xs">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-emerald-400">Best Practices</div>
            <ul className="space-y-1 text-slate-300 list-disc list-inside">
              {guide.workshopTips.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-rose-400">Avoid</div>
            <ul className="space-y-1 text-slate-300 list-disc list-inside">
              {guide.pitfallsToAvoid.map((pitfall, idx) => (
                <li key={idx}>{pitfall}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

interface HoseDesignerWorkspaceProps {
  catalogue: FittingRecord[];
  stockItems: StockItemRecord[];
  hazmatStock: HazmatStockRecord[];
}

const WORKFLOW_STAGES = [
  { id: 1, label: 'Requirements' },
  { id: 2, label: 'Connection ID' },
  { id: 3, label: 'Hose' },
  { id: 4, label: 'Fittings' },
  { id: 5, label: 'Adapters' },
  { id: 6, label: 'Crimp Specs' },
  { id: 7, label: 'Safety Audit' },
  { id: 8, label: 'Drawing' },
  { id: 9, label: 'BOM' },
  { id: 10, label: 'Summary' },
] as const;

const DASH_OPTIONS = ['-04', '-06', '-08', '-10', '-12', '-16', '-20', '-24', '-32'];
const QUICK_PORT_STANDARD_OPTIONS: Array<{ id: FittingStandardId; label: string }> = [
  { id: 'JIC_37', label: 'JIC 37° Flare' },
  { id: 'BSPP', label: 'BSPP (Parallel)' },
  { id: 'BSPT', label: 'BSPT (Tapered)' },
  { id: 'SAE_ORB', label: 'SAE ORB (O-Ring Boss)' },
  { id: 'SAE_ORFS', label: 'SAE ORFS (Flat Face)' },
  { id: 'NPT', label: 'NPT Tapered' },
  { id: 'DIN_24_HEAVY', label: 'DIN 24° Heavy (S)' },
];
const BEGINNER_SCENARIO_STARTERS: Array<{ label: string; text: string }> = [
  {
    label: 'Hose burst from rubbing (-32 @ 8000 PSI)',
    text: 'A -32 hydraulic hose supplying an excavator swing motor has ruptured due to abrasion. Customer states 8,000 PSI and JIC female fittings at both ends.',
  },
  {
    label: 'Mix BSP port to JIC hose',
    text: 'A customer needs to connect a BSP hydraulic port to a JIC hose fitting (-08, 3500 PSI, 1.2 m).',
  },
  {
    label: 'Loader cylinder (90° & straight)',
    text: 'A customer needs a replacement hose for a loader lift cylinder. The original hose has a 90-degree fitting at one end and a straight fitting at the other.',
  },
  {
    label: 'Rock breaker vibration & surge',
    text: 'A customer needs a replacement hydraulic hose for an excavator rock breaker. High impulse, severe vibration, abrasion, and pressure surges, -12 5000 PSI, 2m, JIC female both ends.',
  },
];
const PROVENANCE_LABELS: Record<string, string> = {
  CUSTOMER_PROVIDED: 'Customer Provided',
  TECHNICIAN_CONFIRMED: 'Technician Confirmed',
  AI_INTERPRETED: 'AI Interpreted',
  ENGINEERING_ASSUMPTION: 'Engineering Assumption',
  INVENTORY_VERIFIED: 'Inventory Verified',
  MANUFACTURER_VERIFIED: 'Manufacturer Verified',
};
const GEOMETRY_OPTIONS: ComponentGeometryAngle[] = [
  'Straight',
  '45°',
  '90°',
  'Tee',
  'Cross',
  'Reducer',
  'Bulkhead',
  'Banjo',
];

function outcomeBadgeClasses(outcome: ValidationOutcome): string {
  if (outcome === 'GREEN') return 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50';
  if (outcome === 'AMBER') return 'bg-amber-950/60 text-amber-300 border-amber-700/50';
  return 'bg-rose-950/65 text-rose-300 border-rose-700/60';
}

function stockBadgeClasses(status: StockAvailabilityStatus): string {
  switch (status) {
    case 'IN STOCK':
      return 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50';
    case 'LOW STOCK':
      return 'bg-amber-950/60 text-amber-300 border-amber-700/50';
    case 'OUT OF STOCK':
    case 'TECHNICAL VERIFICATION REQUIRED':
      return 'bg-rose-950/60 text-rose-300 border-rose-700/50';
    default:
      return 'bg-sky-950/60 text-sky-300 border-sky-700/50';
  }
}

export const HoseDesignerWorkspace: React.FC<HoseDesignerWorkspaceProps> = ({
  catalogue,
  stockItems,
  hazmatStock,
}) => {
  const [activeStage, setActiveStage] = useState<number>(1);
  const [requirements, setRequirements] = useState<CustomerDesignRequirements>(
    DEFAULT_DESIGN_REQUIREMENTS
  );
  const [overrides, setOverrides] = useState<DesignOverrides>({});
  const [importedOverrideItems, setImportedOverrideItems] = useState<StockItemRecord[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogKindFilter, setCatalogKindFilter] = useState<'ALL' | 'HOSE' | 'FITTING'>('ALL');
  const [aiInterpreting, setAiInterpreting] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);
  const [lastParsedScenario, setLastParsedScenario] = useState<AiParsedRequirementsResponse | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);

  const [jobIntent, setJobIntent] = useState<'HOSE_ASSEMBLY' | 'FITTING_COMBO'>('HOSE_ASSEMBLY');
  const [showMoreConditions, setShowMoreConditions] = useState(false);
  const [caliperSearchMm, setCaliperSearchMm] = useState('');
  const [caliperSearchTpi, setCaliperSearchTpi] = useState('');
  const [hoseSearchQuery, setHoseSearchQuery] = useState('');
  const [hoseEligibleOnly, setHoseEligibleOnly] = useState(true);
  const [showAllFittingBores, setShowAllFittingBores] = useState(false);
  const [showCrimpSteps, setShowCrimpSteps] = useState(false);
  const [auditIssuesOnly, setAuditIssuesOnly] = useState(false);
  const [showSummaryDrawing, setShowSummaryDrawing] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [experienceMode, setExperienceMode] = useState<'BEGINNER' | 'STANDARD' | 'PRO'>(() => {
    try {
      const saved = localStorage.getItem('hazmat_designer_experience_mode');
      if (saved === 'BEGINNER' || saved === 'STANDARD' || saved === 'PRO') return saved;
      if (saved === 'POWER') return 'PRO';
      return 'STANDARD';
    } catch {
      return 'STANDARD';
    }
  });
  const [showStampedModal, setShowStampedModal] = useState(false);
  const [showThreadGaugeModal, setShowThreadGaugeModal] = useState(false);
  const [copiedBom, setCopiedBom] = useState(false);
  const [expandedGuides, setExpandedGuides] = useState<Record<number, boolean>>({ 1: true });
  const [showPresetsDrawer, setShowPresetsDrawer] = useState(false);

  const handleSetExperienceMode = (mode: 'BEGINNER' | 'STANDARD' | 'PRO') => {
    setExperienceMode(mode);
    if (mode === 'BEGINNER') {
      setExpandedGuides((prev) => ({ ...prev, [activeStage]: true }));
    }
    try {
      localStorage.setItem('hazmat_designer_experience_mode', mode);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (experienceMode !== 'PRO') return;
      if (e.key >= '1' && e.key <= '9') {
        setActiveStage(Number(e.key));
      } else if (e.key === '0') {
        setActiveStage(10);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [experienceMode]);

  const handleCopyBomTable = async () => {
    const headers = ['Line', 'Role', 'Part Number', 'Hazmat / ERP Code', 'Description', 'Qty', 'UOM', 'Stock Status', 'Tier', 'Warehouse / Bin'];
    const rows = design.bom.map((b) => [
      b.lineNo,
      b.componentRole,
      b.partNumber,
      `${b.hazmatCode || ''} ${b.erpItemCode ? `(${b.erpItemCode})` : ''}`.trim(),
      b.description,
      b.quantity,
      b.uom,
      b.stockStatus,
      `Tier ${b.priorityTier}`,
      b.warehouseBin,
    ]);
    const tsv = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedBom(true);
      setTimeout(() => setCopiedBom(false), 2500);
    } catch {
      // fallback
    }
  };

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const inventoryContext = useMemo(
    () => ({
      stockItems,
      catalogue,
      hazmatStock,
      importedOverrideItems,
    }),
    [stockItems, catalogue, hazmatStock, importedOverrideItems]
  );

  const design = useMemo(
    () => assembleHoseDesign(requirements, overrides, inventoryContext),
    [requirements, overrides, inventoryContext]
  );

  const hoseEval = useMemo(
    () => evaluateHoseSelection(requirements, overrides.hoseId),
    [requirements, overrides.hoseId]
  );

  const searchResults = useMemo(
    () => searchDesignerDatabases(catalogSearch, catalogKindFilter, inventoryContext),
    [catalogSearch, catalogKindFilter, inventoryContext]
  );

  const recommendations = useMemo(
    () => buildScenarioRecommendations(design, inventoryContext, lastParsedScenario),
    [design, inventoryContext, lastParsedScenario]
  );

  const endAThreadProfile = useMemo(
    () => lookupThreadProfile(requirements.endA.threadStandard, requirements.endA.dashSize),
    [requirements.endA.threadStandard, requirements.endA.dashSize]
  );
  const endBThreadProfile = useMemo(
    () => lookupThreadProfile(requirements.endB.threadStandard, requirements.endB.dashSize),
    [requirements.endB.threadStandard, requirements.endB.dashSize]
  );

  const mergeParsedResponse = (parsed: AiParsedRequirementsResponse, sourceNote: string) => {
    setLastParsedScenario(parsed);
    const missingPressure = parsed.missingCriticalFields?.includes('OPERATING_PRESSURE');
    const missingLength = parsed.missingCriticalFields?.includes('HOSE_LENGTH');
    setRequirements((prev) => ({
      ...prev,
      customerName: parsed.customerName || prev.customerName,
      machineModel: parsed.machineModel || prev.machineModel,
      applicationLocation: parsed.applicationLocation || prev.applicationLocation,
      hydraulicMedium: parsed.hydraulicMedium || prev.hydraulicMedium,
      operatingPressure:
        parsed.operatingPressure !== undefined
          ? parsed.operatingPressure
          : missingPressure
            ? 0
            : prev.operatingPressure,
      pressureUnit: parsed.pressureUnit || prev.pressureUnit,
      maxSpikePressure:
        parsed.maxSpikePressure !== undefined
          ? parsed.maxSpikePressure
          : missingPressure
            ? null
            : prev.maxSpikePressure,
      operatingTempMinC: parsed.operatingTempMinC ?? prev.operatingTempMinC,
      operatingTempMaxC: parsed.operatingTempMaxC ?? prev.operatingTempMaxC,
      abrasionEnvironment: parsed.abrasionEnvironment || prev.abrasionEnvironment,
      highImpulseDuty:
        parsed.highImpulseDuty !== undefined ? parsed.highImpulseDuty : prev.highImpulseDuty,
      vacuumRequired:
        parsed.vacuumRequired !== undefined ? parsed.vacuumRequired : prev.vacuumRequired,
      hoseLengthValue:
        parsed.hoseLengthValue !== undefined
          ? parsed.hoseLengthValue
          : missingLength
            ? 0
            : prev.hoseLengthValue,
      hoseLengthUnit: parsed.hoseLengthUnit || prev.hoseLengthUnit,
      preferredHoseDash: parsed.preferredHoseDash || prev.preferredHoseDash,
      routingBendNote: parsed.routingBendNote || prev.routingBendNote,
      quantity: parsed.quantity ?? prev.quantity,
      endA: parsed.endA ? { ...prev.endA, ...parsed.endA } : prev.endA,
      endB: parsed.endB ? { ...prev.endB, ...parsed.endB } : prev.endB,
    }));
    setOverrides({});
    setAiFeedback(
      `${sourceNote}: ${parsed.engineeringSummary}${
        parsed.clarificationQuestions.length > 0
          ? ` (${parsed.clarificationQuestions.length} confirmation check(s) raised)`
          : ''
      }`
    );
  };

  const handleInterpretNaturalLanguage = async (overrideText?: string) => {
    const text = (overrideText ?? requirements.plainLanguageInput).trim();
    if (!text) return;
    setAiInterpreting(true);
    setAiFeedback(null);

    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        const res = await fetch('/api/designer-interpret', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            description: text,
            currentRequirements: requirements,
          }),
        });
        if (res.ok) {
          const parsed = (await res.json()) as AiParsedRequirementsResponse;
          const enriched = enrichScenarioInterpretation(parsed, text, requirements);
          mergeParsedResponse(enriched, 'AI Scenario Interpreter + Engineering Rules');
          setAiInterpreting(false);
          return;
        }
      }
      const localParsed = parsePlainLanguageRequirements(text);
      mergeParsedResponse(localParsed, 'Scenario Engineering Rules Interpreter');
    } catch {
      const localParsed = parsePlainLanguageRequirements(text);
      mergeParsedResponse(localParsed, 'Scenario Engineering Rules Interpreter');
    } finally {
      setAiInterpreting(false);
    }
  };

  const handleLoadPreset = (presetReq: CustomerDesignRequirements) => {
    setRequirements(presetReq);
    setOverrides({});
    setLastParsedScenario(null);
    setAiFeedback(null);
  };

  const handleClearClientJob = () => {
    setRequirements({
      ...DEFAULT_DESIGN_REQUIREMENTS,
      customerName: '',
      machineModel: '',
      applicationLocation: '',
      operatingPressure: 0,
      maxSpikePressure: null,
      hoseLengthValue: 0,
      routingBendNote: '',
      plainLanguageInput: '',
      endA: {
        standard: 'UNSPECIFIED',
        threadStandard: 'UNSPECIFIED',
        gender: 'FEMALE',
        dashSize: '-12',
        geometry: 'Straight',
        portOrMatingDetail: '',
        adapterRequiredNote: '',
        portConfirmed: false,
      },
      endB: {
        standard: 'UNSPECIFIED',
        threadStandard: 'UNSPECIFIED',
        gender: 'FEMALE',
        dashSize: '-12',
        geometry: 'Straight',
        portOrMatingDetail: '',
        adapterRequiredNote: '',
        portConfirmed: false,
      },
    });
    setOverrides({});
    setLastParsedScenario(null);
    setAiFeedback(null);
  };

  const handleCopyEndAToEndB = () => {
    setRequirements((prev) => ({
      ...prev,
      endB: {
        ...prev.endA,
        portOrMatingDetail: prev.endA.portOrMatingDetail
          ? `${prev.endA.portOrMatingDetail} (Matched End A)`
          : '',
      },
    }));
    setOverrides((o) => ({
      ...o,
      endBFittingId: o.endAFittingId,
      endBAdapterIds: o.endAAdapterIds ? [...o.endAAdapterIds] : undefined,
    }));
  };

  const handleCopyCounterSummary = async () => {
    const lines = [
      `HydraForge Job Sheet — ${design.designId}`,
      `Customer: ${design.requirements.customerName || 'Walk-In Counter'} | Equipment: ${design.requirements.machineModel || 'Unspecified'}`,
      `Status: ${design.validation.approvedForWorkshop ? 'APPROVED (GREEN)' : `${design.validation.overallOutcome} — VERIFICATION REQUIRED`}`,
      `Assembly Max WP: ${design.validation.effectiveAssemblyMaxPsi} PSI (${design.validation.effectiveAssemblyMaxBar} bar)`,
      jobIntent === 'FITTING_COMBO'
        ? `Fitting Combination: End A Chain [${design.endAChain.map((n) => n.partNumber).join(' -> ')}] | End B Chain [${design.endBChain.map((n) => n.partNumber).join(' -> ')}]`
        : `Hose: ${design.selectedHose.manufacturer} ${design.selectedHose.family} (${design.selectedHose.partNumber}) ${design.selectedHose.dashSize} | Cut: ${design.cutCalculation.cutHoseLengthMm} mm (OAL ${design.cutCalculation.overallLengthMm} mm)`,
      `End A: ${design.endAHoseFitting.partNumber} (${design.endAHoseFitting.threadSpec}) | Ferrule: ${design.crimpEndA.ferrulePartNumber}`,
      `End B: ${design.endBHoseFitting.partNumber} (${design.endBHoseFitting.threadSpec}) | Ferrule: ${design.crimpEndB.ferrulePartNumber}`,
      `Crimp A: ${design.crimpEndA.verified ? `${design.crimpEndA.crimpDiameterDisplay} (${design.crimpEndA.dieSet})` : 'UNVERIFIED — CHART REQUIRED'}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // fallback
    }
  };

  const stageHealthMap = useMemo(() => {
    const worstOf = (ids: string[]): ValidationOutcome => {
      const matched = design.validation.checks.filter((c) => ids.includes(c.id)).map((c) => c.outcome);
      if (matched.includes('RED')) return 'RED';
      if (matched.includes('AMBER')) return 'AMBER';
      return 'GREEN';
    };
    const stage1Alert: ValidationOutcome =
      !requirements.operatingPressure ||
      requirements.operatingPressure <= 0 ||
      (jobIntent === 'HOSE_ASSEMBLY' && (!requirements.hoseLengthValue || requirements.hoseLengthValue <= 0))
        ? 'AMBER'
        : 'GREEN';
    const stage2Worst = worstOf(['chk-1-standard', 'chk-2-thread', 'chk-3-gender', 'chk-5-sealing']);
    const stage2Alert: ValidationOutcome =
      stage2Worst === 'RED'
        ? 'RED'
        : !requirements.endA.portConfirmed || !requirements.endB.portConfirmed || stage2Worst === 'AMBER'
          ? 'AMBER'
          : 'GREEN';
    const chainIssues = [...design.endAChain.slice(0, -1), ...design.endBChain.slice(0, -1)]
      .map((n) => n.interfaceToNextCheck?.severity || 'GREEN');
    const stage5Base = worstOf(['chk-14-adapters']);
    const stage5Alert: ValidationOutcome =
      chainIssues.includes('RED') || stage5Base === 'RED'
        ? 'RED'
        : chainIssues.includes('AMBER') || stage5Base === 'AMBER'
          ? 'AMBER'
          : 'GREEN';

    return {
      1: stage1Alert,
      2: stage2Alert,
      3: worstOf(['chk-7-wp', 'chk-8-surge', 'chk-9-fluid', 'chk-10-temp', 'chk-11-bend', 'chk-15-mfg']),
      4: worstOf(['chk-4-dash', 'chk-6-hose-fit']),
      5: stage5Alert,
      6: !design.crimpEndA.verified || !design.crimpEndB.verified ? ('AMBER' as ValidationOutcome) : ('GREEN' as ValidationOutcome),
      7: design.validation.overallOutcome,
    } as Record<number, ValidationOutcome>;
  }, [design, requirements, jobIntent]);

  const caliperMatches = useMemo(() => {
    const mm = Number(caliperSearchMm);
    const tpi = caliperSearchTpi.trim().toLowerCase();
    if ((!caliperSearchMm.trim() || Number.isNaN(mm)) && !tpi) return [];
    return THREAD_PROFILES.filter((p) => {
      const mmMatch =
        !caliperSearchMm.trim() || Number.isNaN(mm)
          ? true
          : (p.maleOdMm !== null && Math.abs(p.maleOdMm - mm) <= 1.2) ||
            (p.femaleIdMm !== null && Math.abs(p.femaleIdMm - mm) <= 1.2);
      const tpiMatch = !tpi
        ? true
        : p.pitchOrTpi.toLowerCase().includes(tpi) || p.threadDesignation.toLowerCase().includes(tpi);
      return mmMatch && tpiMatch;
    }).slice(0, 8);
  }, [caliperSearchMm, caliperSearchTpi]);

  const filteredHoseCandidates = useMemo(() => {
    const q = hoseSearchQuery.trim().toLowerCase();
    let list = hoseEval.candidates.filter((c) => {
      if (hoseEligibleOnly && !c.eligible) return false;
      if (!q) return true;
      return (
        c.hose.manufacturer.toLowerCase().includes(q) ||
        c.hose.family.toLowerCase().includes(q) ||
        c.hose.partNumber.toLowerCase().includes(q) ||
        c.hose.standard.toLowerCase().includes(q) ||
        c.hose.dashSize.toLowerCase().includes(q) ||
        String(c.hose.maxWorkingPressurePsi).includes(q)
      );
    });
    if (hoseEligibleOnly && list.length === 0 && !q) {
      list = hoseEval.candidates.slice(0, 12);
    }
    return list.slice(0, 18);
  }, [hoseEval.candidates, hoseSearchQuery, hoseEligibleOnly]);

  const mapCheckIdToStage = (checkId: string): number => {
    if (['chk-1-standard', 'chk-2-thread', 'chk-3-gender', 'chk-5-sealing'].includes(checkId)) return 2;
    if (['chk-7-wp', 'chk-8-surge', 'chk-9-fluid', 'chk-10-temp', 'chk-11-bend', 'chk-15-mfg'].includes(checkId)) return 3;
    if (['chk-4-dash', 'chk-6-hose-fit'].includes(checkId)) return 4;
    if (checkId === 'chk-14-adapters') return 5;
    if (checkId === 'chk-13-crimp') return 6;
    return 1;
  };

  const handleInventoryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseDesignerInventoryFile(file);
      setImportedOverrideItems(parsed);
      setUploadStatusMsg(`Loaded ${parsed.length} workshop stock rows from ${file.name}`);
    } catch {
      setUploadStatusMsg(`Could not parse ${file.name}. Verify Excel/CSV headers.`);
    } finally {
      e.target.value = '';
    }
  };

  const handlePdfExport = async () => {
    setExportingPdf(true);
    try {
      await exportDesignReportToPdf(design, svgRef.current, recommendations);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExcelExport = async () => {
    setExportingExcel(true);
    try {
      await exportDesignBomToExcel(design, recommendations);
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hidden CSV/Excel upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={handleInventoryUpload}
      />

      {/* Compact Engineering Header */}
      <div className="bg-[#0E1118] border border-[#232A38] rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
              Workbench
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border ${outcomeBadgeClasses(
                design.validation.overallOutcome
              )}`}
            >
              {design.validation.overallOutcome === 'GREEN' && <CheckCircle2 className="w-3.5 h-3.5" />}
              {design.validation.overallOutcome === 'AMBER' && <AlertTriangle className="w-3.5 h-3.5" />}
              {design.validation.overallOutcome === 'RED' && <AlertOctagon className="w-3.5 h-3.5" />}
              {design.validation.approvedForWorkshop
                ? 'Approved for Fabrication'
                : design.validation.overallOutcome === 'AMBER'
                  ? 'Verification Required'
                  : 'Blocked'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 bg-[#0A0D13] border border-[#232A38] rounded-md mr-1" role="group" aria-label="Technician experience level">
              <button
                type="button"
                onClick={() => handleSetExperienceMode('BEGINNER')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  experienceMode === 'BEGINNER'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Plain-English step checklist, starter prompts & expanded guidance"
              >
                Beginner
              </button>
              <button
                type="button"
                onClick={() => handleSetExperienceMode('STANDARD')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  experienceMode === 'STANDARD'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Streamlined counter & bench workflow"
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => handleSetExperienceMode('PRO')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  experienceMode === 'PRO'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Compact layout · Keyboard shortcuts 1-9, 0 switch stages"
              >
                Pro
              </button>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-slate-200 border border-[#2A354A] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-blue-400" />
              Import Stock
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handlePdfExport()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Export PDF
            </button>
          </div>
        </div>

        {uploadStatusMsg && (
          <div className="px-3 py-2 bg-blue-950/35 border border-blue-800/50 rounded text-xs text-blue-200 flex items-center justify-between">
            <span>{uploadStatusMsg}</span>
            <button
              type="button"
              onClick={() => setUploadStatusMsg(null)}
              className="text-blue-300 hover:text-white underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Slim Assembly Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1E2534] pt-2.5 border-t border-[#1D2432] text-xs">
          <div className="pr-3 py-1">
            <span className="text-slate-400 block">
              {jobIntent === 'FITTING_COMBO' ? 'Target Bore / Series' : 'Selected Hose'}
            </span>
            <span className="font-mono font-semibold text-white truncate block mt-0.5">
              {design.selectedHose.manufacturer} {design.selectedHose.family} ({design.selectedHose.dashSize})
            </span>
          </div>
          <div className="px-0 lg:px-3 py-1">
            <span className="text-slate-400 block">Max Assembly WP</span>
            <span className="font-mono font-semibold text-emerald-300 tabular-nums block mt-0.5">
              {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} bar)
            </span>
          </div>
          <div className="pr-3 lg:px-3 py-1">
            <span className="text-slate-400 block">
              {jobIntent === 'FITTING_COMBO' ? 'Adapter Nodes' : 'Hose Cut / Overall Length'}
            </span>
            <span className="font-mono font-semibold text-blue-300 tabular-nums block mt-0.5">
              {jobIntent === 'FITTING_COMBO'
                ? `${design.endAChain.length + design.endBChain.length - 4} adapter(s) configured`
                : `${design.cutCalculation.cutHoseLengthMm} mm cut / ${design.cutCalculation.overallLengthMm} mm OAL`}
            </span>
          </div>
          <div className="px-0 lg:pl-3 py-1">
            <span className="text-slate-400 block">Crimp Spec &amp; Limiting Part</span>
            <span
              className={`font-mono font-semibold truncate block mt-0.5 ${
                design.crimpEndA.verified && design.crimpEndB.verified ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {design.crimpEndA.verified && design.crimpEndB.verified ? 'Verified Table' : 'Verify Crimp'} · {design.validation.limitingComponent}
            </span>
          </div>
        </div>
      </div>

      {/* Workflow Stepper with Live Health Indicators */}
      <div className="bg-[#0E1118] border border-[#232A38] rounded-lg p-1.5 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {WORKFLOW_STAGES.map((stage) => {
            const active = activeStage === stage.id;
            const health = stageHealthMap[stage.id];
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveStage(stage.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-[#171E2C]'
                }`}
              >
                <span className="font-mono opacity-75 tabular-nums">{stage.id}.</span>
                <span>{stage.label}</span>
                {health === 'RED' && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-rose-200' : 'bg-rose-400'}`}
                    title="Blocking issue in this stage"
                  />
                )}
                {health === 'AMBER' && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-amber-200' : 'bg-amber-400'}`}
                    title="Confirmation needed in this stage"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Workshop Guidance (Beginner Mode Only — keeps Standard/Pro crisp) */}
      {experienceMode === 'BEGINNER' && (
        <TechnicianGuidanceCard
          stageId={activeStage}
          expanded={expandedGuides[activeStage] !== false}
          onToggle={() =>
            setExpandedGuides((prev) => ({
              ...prev,
              [activeStage]: prev[activeStage] === false,
            }))
          }
          onOpenStamped={() => setShowStampedModal(true)}
          onOpenThreadGauge={() => setShowThreadGaugeModal(true)}
        />
      )}

      {/* Honest Compact Inventory Connection Disclosure */}
      {!recommendations.inventoryConnected && (
        <div className="px-3.5 py-2 bg-[#11151F] border border-amber-700/40 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-amber-200/90">
            <strong className="text-amber-300">Stock Unconnected:</strong> {recommendations.inventoryStatusNote}
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs font-medium text-blue-300 hover:text-white underline cursor-pointer shrink-0 whitespace-nowrap"
          >
            Import Client Stock (CSV / XLSX)
          </button>
        </div>
      )}

      {/* Blocking & Interactive Quick-Fix Confirmation Alerts */}
      {(design.clarificationQuestions.length > 0 || design.validation.blockingReasons.length > 0) && (
        <div className="space-y-2.5">
          {design.validation.blockingReasons.length > 0 && (
            <div className="p-3.5 bg-rose-950/30 border border-rose-700/60 rounded-lg space-y-1.5">
              <div className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                <AlertOctagon className="w-4 h-4 shrink-0" />
                Engineering Review Hold — Do Not Fabricate
              </div>
              <ul className="text-xs text-rose-200 space-y-1 list-disc list-inside">
                {design.validation.blockingReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {design.clarificationQuestions.length > 0 && (
            <div className="p-3.5 bg-amber-950/25 border border-amber-700/50 rounded-lg space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Technician Confirmation Required Before Release
                </div>
                <ul className="text-xs text-amber-100/90 space-y-1 list-disc list-inside">
                  {design.clarificationQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>

              {/* Inline 1-Click Quick-Fixes for Beginners & Busy Technicians */}
              {(!requirements.endA.portConfirmed ||
                requirements.endA.threadStandard === 'UNSPECIFIED' ||
                !requirements.endB.portConfirmed ||
                requirements.endB.threadStandard === 'UNSPECIFIED' ||
                !requirements.operatingPressure ||
                requirements.operatingPressure <= 0 ||
                !requirements.hoseLengthValue ||
                requirements.hoseLengthValue <= 0) && (
                <div className="pt-2.5 border-t border-amber-800/40 space-y-2.5 text-xs">
                  {(!requirements.endA.portConfirmed || requirements.endA.threadStandard === 'UNSPECIFIED') && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-amber-200 mr-1">Confirm End A Standard:</span>
                      {QUICK_PORT_STANDARD_OPTIONS.map((opt) => (
                        <button
                          key={`qa-a-${opt.id}`}
                          type="button"
                          onClick={() =>
                            setRequirements((p) => ({
                              ...p,
                              endA: { ...applyStandardSelectionToEnd(p.endA, opt.id), portConfirmed: true },
                            }))
                          }
                          className="px-2 py-1 text-[11px] font-medium bg-[#141925] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {(!requirements.endB.portConfirmed || requirements.endB.threadStandard === 'UNSPECIFIED') && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-amber-200 mr-1">Confirm End B Standard:</span>
                      {QUICK_PORT_STANDARD_OPTIONS.map((opt) => (
                        <button
                          key={`qa-b-${opt.id}`}
                          type="button"
                          onClick={() =>
                            setRequirements((p) => ({
                              ...p,
                              endB: { ...applyStandardSelectionToEnd(p.endB, opt.id), portConfirmed: true },
                            }))
                          }
                          className="px-2 py-1 text-[11px] font-medium bg-[#141925] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {(!requirements.operatingPressure || requirements.operatingPressure <= 0) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-amber-200 mr-1">Set Working Pressure:</span>
                      {[2500, 3000, 4000, 5000, 6000].map((psi) => (
                        <button
                          key={`qpsi-${psi}`}
                          type="button"
                          onClick={() =>
                            setRequirements((p) => ({ ...p, operatingPressure: psi, pressureUnit: 'PSI' }))
                          }
                          className="px-2 py-1 text-[11px] font-mono bg-[#141925] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                        >
                          {psi} PSI
                        </button>
                      ))}
                    </div>
                  )}

                  {(!requirements.hoseLengthValue || requirements.hoseLengthValue <= 0) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-amber-200 mr-1">Set Overall Length (OAL):</span>
                      {[0.8, 1.0, 1.5, 2.0, 2.5].map((len) => (
                        <button
                          key={`qlen-${len}`}
                          type="button"
                          onClick={() =>
                            setRequirements((p) => ({ ...p, hoseLengthValue: len, hoseLengthUnit: 'M' }))
                          }
                          className="px-2 py-1 text-[11px] font-mono bg-[#141925] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                        >
                          {len.toFixed(1)} m
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STAGE 1: CUSTOMER REQUIREMENTS + PLAIN LANGUAGE PARSER */}
      {activeStage === 1 && (
        <div className="space-y-4">
          {experienceMode === 'BEGINNER' && (
            <div className="bg-[#111724] border border-blue-800/40 rounded-lg p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-white">
                  Beginner Walkthrough — 4 Simple Steps to a Safe Hose Assembly
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStage(jobIntent === 'FITTING_COMBO' ? 5 : 3)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded cursor-pointer whitespace-nowrap"
                >
                  {jobIntent === 'FITTING_COMBO' ? 'Continue to Adapter Chain' : 'Continue to Hose Selection'}
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-slate-300">
                <div><span className="font-semibold text-blue-300">1. Describe:</span> Type what failed or what the customer brought to the counter.</div>
                <div><span className="font-semibold text-blue-300">2. Confirm:</span> Answer any yellow confirmation buttons above (ports, PSI, length).</div>
                <div><span className="font-semibold text-blue-300">3. Compare:</span> Pick the Best Recommended or Stocked Alternative build below.</div>
                <div><span className="font-semibold text-blue-300">4. Fabricate:</span> Review Crimp Specs (Stage 6) and Export PDF job sheet.</div>
              </div>
            </div>
          )}

          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-sm font-semibold text-white">
                  Counter Intake &amp; Scenario Interpreter
                </h2>
                <div className="inline-flex p-0.5 bg-[#0A0D13] border border-[#232A38] rounded text-[11px]" role="group" aria-label="Job Type">
                  <button
                    type="button"
                    onClick={() => setJobIntent('HOSE_ASSEMBLY')}
                    className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                      jobIntent === 'HOSE_ASSEMBLY'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Hose Assembly
                  </button>
                  <button
                    type="button"
                    onClick={() => setJobIntent('FITTING_COMBO')}
                    className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                      jobIntent === 'FITTING_COMBO'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Fitting / Adapter Combo
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowStampedModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#171E2C] hover:bg-[#1E273A] text-blue-300 border border-[#283142] rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  S.T.A.M.P.E.D.
                </button>
                <button
                  type="button"
                  onClick={() => setShowPresetsDrawer((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#171E2C] hover:bg-[#1E273A] text-slate-300 hover:text-white border border-[#283142] rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{showPresetsDrawer ? 'Hide Examples' : 'Sample Scenarios'}</span>
                  {showPresetsDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleClearClientJob}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#171E2C] hover:bg-rose-950/60 text-slate-300 hover:text-rose-200 border border-[#283142] rounded transition-colors cursor-pointer whitespace-nowrap"
                  title="Reset fields for a new walk-in client"
                >
                  <RotateCcw className="w-3 h-3" />
                  New Client
                </button>
              </div>
            </div>

            {showPresetsDrawer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 pt-1 pb-2 border-b border-[#1E2534]">
                {DESIGN_PRESET_EXAMPLES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      handleLoadPreset(preset.requirements);
                      setShowPresetsDrawer(false);
                    }}
                    className="text-left p-2.5 bg-[#0B0E14] hover:bg-[#151C29] border border-[#222B3B] hover:border-blue-500/60 rounded transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-mono text-blue-300">{preset.badge}</div>
                    <div className="text-xs font-semibold text-white line-clamp-1 mt-0.5">{preset.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">{preset.subtitle}</div>
                  </button>
                ))}
              </div>
            )}

            {experienceMode === 'BEGINNER' && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400 mr-1">Try a real counter description:</span>
                {BEGINNER_SCENARIO_STARTERS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => {
                      setRequirements((prev) => ({ ...prev, plainLanguageInput: starter.text }));
                      void handleInterpretNaturalLanguage(starter.text);
                    }}
                    className="px-2 py-1 text-[11px] bg-[#161D2B] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#283348] rounded transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {starter.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={requirements.plainLanguageInput}
                onChange={(e) =>
                  setRequirements((prev) => ({ ...prev, plainLanguageInput: e.target.value }))
                }
                placeholder='Describe client machine, failure symptom (e.g. burst/rubbing), pressure (PSI/bar), end connections or adapter requirement...'
                className="flex-1 bg-[#0A0D13] border border-[#283142] rounded-md px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
              <button
                type="button"
                disabled={aiInterpreting}
                onClick={() => void handleInterpretNaturalLanguage()}
                className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                {aiInterpreting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Interpret &amp; Recommend
              </button>
            </div>
            {aiFeedback && (
              <div className="p-2.5 bg-blue-950/30 border border-blue-800/50 rounded text-xs text-blue-200">
                {aiFeedback}
              </div>
            )}
          </div>

          {/* Scenario-Based Engineering Recommendations (Focused on Build Comparison & Failure Prevention) */}
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#1E2534]">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-white">
                    Stock-First Build Comparison
                  </h3>
                  <span className="text-xs text-slate-400">
                    · {recommendations.scenarioCategory} · <span className="text-blue-300">{recommendations.stockPriorityLabel}</span>
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className={`px-2 py-0.5 text-[11px] font-medium rounded border ${outcomeBadgeClasses(
                    design.validation.overallOutcome
                  )}`}
                >
                  {recommendations.readinessLabel}
                </span>
                {jobIntent === 'FITTING_COMBO' ? (
                  <button
                    type="button"
                    onClick={() => setActiveStage(5)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded cursor-pointer whitespace-nowrap"
                  >
                    Open Adapter Builder
                    <ArrowRight className="w-3 h-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveStage(3)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-slate-200 border border-[#283348] rounded cursor-pointer whitespace-nowrap"
                  >
                    Hose &amp; Fittings
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveStage(9)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-emerald-300 border border-emerald-800/50 rounded cursor-pointer whitespace-nowrap"
                >
                  BOM ({design.bom.length})
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Root-Cause Failure Analysis & Preventive Actions */}
            {recommendations.failureAnalysis.hasFailureDescription && (
              <div className="p-3 bg-[#0B0E14] border border-amber-800/40 rounded-md space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-300">
                    Root-Cause Failure Diagnosis &amp; Preventive Actions
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Confirmed symptoms vs suspected causes
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {recommendations.failureAnalysis.findings.map((finding) => (
                    <div
                      key={finding.mechanism}
                      className="p-2.5 bg-[#111621] border border-[#1E2738] rounded space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{finding.label}</span>
                        <span className="text-[11px] font-mono text-amber-300">
                          {finding.certainty === 'CONFIRMED_SYMPTOM' ? 'Confirmed Symptom' : 'Suspected Cause'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300">{finding.evidence}</p>
                      <ul className="text-[11px] text-slate-400 list-disc list-inside space-y-0.5 pt-0.5">
                        {finding.preventiveActions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3-Option Ranked Build Comparison */}
            {recommendations.buildOptions.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {recommendations.buildOptions.map((opt) => (
                  <div
                    key={opt.kind}
                    className={`p-3 rounded-md border flex flex-col justify-between gap-2.5 ${
                      opt.kind === 'BEST_RECOMMENDED'
                        ? opt.safetyOutcome === 'RED'
                          ? 'bg-rose-950/20 border-rose-700/60'
                          : 'bg-blue-950/25 border-blue-500/70'
                        : 'bg-[#0B0E14] border-[#1E2534]'
                    }`}
                  >
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{opt.title}</span>
                        <span className="text-[11px] font-mono text-blue-300 tabular-nums">
                          Tier {opt.priorityTier}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {opt.badge} · {opt.stockStatusLabel}
                      </div>
                      <div className="font-mono text-[11px] text-slate-200">{opt.hoseSummary}</div>
                      <div className="text-[11px] text-slate-300">{opt.whySelected}</div>
                      {opt.advantages.length > 0 && (
                        <div className="text-[11px] text-emerald-300/90">
                          + {opt.advantages.slice(0, 2).join(' · ')}
                        </div>
                      )}
                      {opt.disadvantages.length > 0 && (
                        <div className="text-[11px] text-amber-300/90">
                          − {opt.disadvantages.slice(0, 2).join(' · ')}
                        </div>
                      )}
                    </div>
                    {opt.hoseId && opt.hoseId !== design.selectedHose.id && (
                      <button
                        type="button"
                        onClick={() => setOverrides((o) => ({ ...o, hoseId: opt.hoseId }))}
                        className="w-full py-1.5 text-xs font-semibold bg-[#182030] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2A354A] rounded transition-colors cursor-pointer"
                      >
                        Use This Build
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {recommendations.insights.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {recommendations.insights.map((insight, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 px-3 py-2 bg-[#0B0E14] border border-[#1E2534] rounded text-xs text-slate-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                    <span>{insight}</span>
                  </div>
                ))}
              </div>
            )}

            {recommendations.accessories.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B0E14] border border-[#1E2534] rounded text-xs">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <PackageCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    <strong className="text-white">{recommendations.accessories.length} accessory kit(s):</strong>{' '}
                    {recommendations.accessories.map((a) => a.title).join(', ')}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveStage(9)}
                  className="text-blue-300 hover:text-white font-medium cursor-pointer whitespace-nowrap"
                >
                  Pick in BOM (Stage 9) →
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Customer & Operating Conditions */}
            <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">Operating Conditions</h3>
                <button
                  type="button"
                  onClick={() => setShowMoreConditions((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-blue-300 hover:text-white cursor-pointer"
                >
                  <span>
                    {showMoreConditions
                      ? 'Hide Customer, Surge & Temp'
                      : `More (${requirements.operatingTempMinC}..${requirements.operatingTempMaxC}°C${
                          requirements.maxSpikePressure ? ` · Surge ${requirements.maxSpikePressure}` : ''
                        })`}
                  </span>
                  {showMoreConditions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Machine / Equipment Model</span>
                  <input
                    type="text"
                    value={requirements.machineModel}
                    onChange={(e) => setRequirements((p) => ({ ...p, machineModel: e.target.value }))}
                    placeholder="e.g. CAT 336D Excavator"
                    className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Application / Circuit Location</span>
                  <input
                    type="text"
                    value={requirements.applicationLocation}
                    onChange={(e) => setRequirements((p) => ({ ...p, applicationLocation: e.target.value }))}
                    placeholder="e.g. Boom Lift Cylinder"
                    className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-slate-400">Operating Pressure</span>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      value={requirements.operatingPressure}
                      onChange={(e) =>
                        setRequirements((p) => ({ ...p, operatingPressure: Number(e.target.value) || 0 }))
                      }
                      className="flex-1 bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                    />
                    <select
                      value={requirements.pressureUnit}
                      onChange={(e) =>
                        setRequirements((p) => ({ ...p, pressureUnit: e.target.value as PressureUnit }))
                      }
                      className="bg-[#0A0D13] border border-[#283142] rounded px-2 py-1.5 font-mono text-white"
                    >
                      <option value="PSI">PSI</option>
                      <option value="BAR">BAR</option>
                    </select>
                  </div>
                </div>
                {jobIntent === 'HOSE_ASSEMBLY' ? (
                  <div className="space-y-1">
                    <span className="text-slate-400">Overall Assembly Length</span>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        value={requirements.hoseLengthValue}
                        onChange={(e) =>
                          setRequirements((p) => ({
                            ...p,
                            hoseLengthValue: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className="flex-1 bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                      />
                      <select
                        value={requirements.hoseLengthUnit}
                        onChange={(e) =>
                          setRequirements((p) => ({ ...p, hoseLengthUnit: e.target.value as LengthUnit }))
                        }
                        className="bg-[#0A0D13] border border-[#283142] rounded px-2 py-1.5 font-mono text-white"
                      >
                        <option value="M">M</option>
                        <option value="MM">MM</option>
                        <option value="IN">IN</option>
                        <option value="FT">FT</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <span className="text-slate-400">Service Scope</span>
                    <div className="px-2.5 py-1.5 bg-[#0A0D13] border border-[#283142] rounded text-blue-300 font-medium">
                      Fitting / Adapter Combination Only
                    </div>
                  </div>
                )}
                <label className="space-y-1">
                  <span className="text-slate-400">Target Hose / Bore Dash</span>
                  <select
                    value={requirements.preferredHoseDash}
                    onChange={(e) => {
                      setOverrides((o) => ({ ...o, hoseId: undefined }));
                      setRequirements((p) => ({ ...p, preferredHoseDash: e.target.value }));
                    }}
                    className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                  >
                    {DASH_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Hydraulic Medium</span>
                  <select
                    value={requirements.hydraulicMedium}
                    onChange={(e) =>
                      setRequirements((p) => ({ ...p, hydraulicMedium: e.target.value as HydraulicMedium }))
                    }
                    className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="HYDRAULIC_OIL">Hydraulic Mineral Oil</option>
                    <option value="WATER_GLYCOL">Water-Glycol (HFC)</option>
                    <option value="SYNTHETIC_ESTER">Synthetic Ester (HEES)</option>
                    <option value="PHOSPHATE_ESTER">Phosphate Ester</option>
                    <option value="DIESEL_FUEL">Diesel Fuel</option>
                    <option value="WATER_EMULSION">Water Emulsion (HFA/HFB)</option>
                    <option value="COMPRESSED_AIR">Compressed Air</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-400">Environment / Cover Duty</span>
                  <select
                    value={requirements.abrasionEnvironment}
                    onChange={(e) =>
                      setRequirements((p) => ({
                        ...p,
                        abrasionEnvironment: e.target.value as AbrasionEnvironment,
                      }))
                    }
                    className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="STANDARD">Standard Industrial</option>
                    <option value="HIGH_ABRASION_MINING">High Abrasion / Mining</option>
                    <option value="UNDERGROUND_MSHA">Underground MSHA Flame Resistant</option>
                    <option value="NON_CONDUCTIVE_ELECTRICAL">Non-Conductive (SAE 100R7/R8)</option>
                    <option value="HIGH_HEAT_EXHAUST">High Ambient / Heat Proximity</option>
                  </select>
                </label>

                {showMoreConditions && (
                  <>
                    <label className="space-y-1">
                      <span className="text-slate-400">Customer Name</span>
                      <input
                        type="text"
                        value={requirements.customerName}
                        onChange={(e) => setRequirements((p) => ({ ...p, customerName: e.target.value }))}
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Max Surge / Spike ({requirements.pressureUnit})</span>
                      <input
                        type="number"
                        value={requirements.maxSpikePressure ?? ''}
                        placeholder="Optional"
                        onChange={(e) =>
                          setRequirements((p) => ({
                            ...p,
                            maxSpikePressure: e.target.value ? Number(e.target.value) : null,
                          }))
                        }
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Min Temp (°C)</span>
                      <input
                        type="number"
                        value={requirements.operatingTempMinC}
                        onChange={(e) =>
                          setRequirements((p) => ({ ...p, operatingTempMinC: Number(e.target.value) || -20 }))
                        }
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Max Temp (°C)</span>
                      <input
                        type="number"
                        value={requirements.operatingTempMaxC}
                        onChange={(e) =>
                          setRequirements((p) => ({ ...p, operatingTempMaxC: Number(e.target.value) || 95 }))
                        }
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                      />
                    </label>
                  </>
                )}

                <div className="col-span-full flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requirements.highImpulseDuty}
                      onChange={(e) => setRequirements((p) => ({ ...p, highImpulseDuty: e.target.checked }))}
                    />
                    High-Impulse Heavy Duty (1M cycles)
                  </label>
                  <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requirements.vacuumRequired}
                      onChange={(e) => setRequirements((p) => ({ ...p, vacuumRequired: e.target.checked }))}
                    />
                    Suction / Vacuum Duty (SAE 100R4)
                  </label>
                </div>
              </div>
            </div>

            {/* End A & End B Specifications */}
            <div className="space-y-4">
              {(['A', 'B'] as const).map((end) => {
                const spec = end === 'A' ? requirements.endA : requirements.endB;
                const updateEnd = (patch: Partial<typeof spec>) =>
                  setRequirements((p) => ({
                    ...p,
                    [end === 'A' ? 'endA' : 'endB']: { ...spec, ...patch },
                  }));

                return (
                  <div key={end} className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">End {end} Connection Specification</h3>
                      <div className="flex items-center gap-3">
                        {end === 'B' && (
                          <button
                            type="button"
                            onClick={handleCopyEndAToEndB}
                            className="px-2 py-0.5 text-[11px] font-medium bg-[#182030] hover:bg-blue-600 text-blue-300 hover:text-white border border-[#2A354A] rounded transition-colors cursor-pointer"
                          >
                            Same as End A
                          </button>
                        )}
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={spec.portConfirmed}
                            onChange={(e) => updateEnd({ portConfirmed: e.target.checked })}
                          />
                          Port Confirmed
                        </label>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-slate-400">Connection Standard</span>
                        <select
                          value={spec.standard}
                          onChange={(e) => {
                            const updated = applyStandardSelectionToEnd(
                              spec,
                              e.target.value as FittingStandardId
                            );
                            updateEnd(updated);
                          }}
                          className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                        >
                          <option value="UNSPECIFIED">Unspecified — Port Verification Required</option>
                          {FITTING_STANDARDS_CATALOG.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                          {spec.standard !== 'UNSPECIFIED' &&
                            !FITTING_STANDARDS_CATALOG.some((opt) => opt.id === spec.standard) && (
                              <option value={spec.standard}>{spec.standard.replace(/_/g, ' ')}</option>
                            )}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Dash Size</span>
                        <select
                          value={spec.dashSize}
                          onChange={(e) => updateEnd({ dashSize: e.target.value })}
                          className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                        >
                          {DASH_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Gender</span>
                        <select
                          value={spec.gender}
                          onChange={(e) => updateEnd({ gender: e.target.value as ConnectionGender })}
                          className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                        >
                          <option value="FEMALE">Female (Swivel / Port)</option>
                          <option value="MALE">Male (Rigid / Stud)</option>
                          <option value="FLANGE_HEAD">Flange Clamp Head</option>
                          <option value="UNSPECIFIED">Unspecified</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Body Geometry / Angle</span>
                        <select
                          value={spec.geometry}
                          onChange={(e) => updateEnd({ geometry: e.target.value as ComponentGeometryAngle })}
                          className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                        >
                          {GEOMETRY_OPTIONS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">Port / Mating Component</span>
                        <input
                          type="text"
                          value={spec.portOrMatingDetail}
                          onChange={(e) => updateEnd({ portOrMatingDetail: e.target.value })}
                          className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 text-white"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: HYDRAULIC FITTINGS IDENTIFICATION ENGINE */}
      {activeStage === 2 && (
        <div className="space-y-4">
          {/* Quick Caliper OD & Pitch Thread Finder */}
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Quick Caliper Thread ID Finder</h3>
                <p className="text-xs text-slate-400">
                  Enter measured OD/ID (mm) or TPI/pitch to match physical threads and apply directly to End A or End B.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowThreadGaugeModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-amber-300 border border-[#2A354A] rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                <Ruler className="w-3.5 h-3.5" />
                Thread Caliper Sheet
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Measured OD / ID (mm)</span>
                <input
                  type="number"
                  step="0.1"
                  value={caliperSearchMm}
                  onChange={(e) => setCaliperSearchMm(e.target.value)}
                  placeholder="e.g. 27.0 or 26.4"
                  className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Pitch / TPI (Optional)</span>
                <input
                  type="text"
                  value={caliperSearchTpi}
                  onChange={(e) => setCaliperSearchTpi(e.target.value)}
                  placeholder="e.g. 12 TPI, 14 TPI, 1.5"
                  className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2.5 py-1.5 font-mono text-white"
                />
              </label>
              <div className="flex items-end">
                {(caliperSearchMm || caliperSearchTpi) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCaliperSearchMm('');
                      setCaliperSearchTpi('');
                    }}
                    className="px-3 py-1.5 text-xs bg-[#182030] hover:bg-[#232D42] text-slate-300 border border-[#2C374C] rounded cursor-pointer"
                  >
                    Clear Caliper Filter
                  </button>
                )}
              </div>
            </div>

            {caliperMatches.length > 0 && (
              <div className="divide-y divide-[#1E2534] border border-[#1E2534] rounded overflow-hidden">
                {caliperMatches.map((prof) => {
                  const stdId = prof.standard as FittingStandardId;
                  const canApply = FITTING_STANDARDS_CATALOG.some((c) => c.id === stdId);
                  return (
                    <div
                      key={`${prof.standard}-${prof.dashSize}`}
                      className="px-3 py-2 bg-[#0B0E14] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-white font-semibold tabular-nums">
                          {prof.standard.replace(/_/g, ' ')} {prof.dashSize} · {prof.threadDesignation}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          OD {prof.maleOdMm ?? '—'} mm · ID {prof.femaleIdMm ?? '—'} mm · {prof.pitchOrTpi} · {prof.sealingMethod}
                        </div>
                      </div>
                      {canApply && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setRequirements((p) => ({
                                ...p,
                                endA: {
                                  ...applyStandardSelectionToEnd(p.endA, stdId),
                                  dashSize: prof.dashSize,
                                  portConfirmed: true,
                                },
                              }))
                            }
                            className="px-2 py-1 text-[11px] font-medium bg-[#182030] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded cursor-pointer"
                          >
                            Apply End A
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRequirements((p) => ({
                                ...p,
                                endB: {
                                  ...applyStandardSelectionToEnd(p.endB, stdId),
                                  dashSize: prof.dashSize,
                                  portConfirmed: true,
                                },
                              }))
                            }
                            className="px-2 py-1 text-[11px] font-medium bg-[#182030] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded cursor-pointer"
                          >
                            Apply End B
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive End A & End B Port Confirmation + Geometry */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              { end: 'A' as const, title: 'End A Thread & Sealing Geometry', spec: requirements.endA, prof: endAThreadProfile },
              { end: 'B' as const, title: 'End B Thread & Sealing Geometry', spec: requirements.endB, prof: endBThreadProfile },
            ].map(({ end, title, spec, prof }) => {
              const updateEnd = (patch: Partial<typeof spec>) =>
                setRequirements((p) => ({
                  ...p,
                  [end === 'A' ? 'endA' : 'endB']: { ...spec, ...patch },
                }));

              return (
                <div key={end} className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{title}</h3>
                    <div className="flex items-center gap-3">
                      {end === 'B' && (
                        <button
                          type="button"
                          onClick={handleCopyEndAToEndB}
                          className="px-2 py-0.5 text-[11px] font-medium bg-[#182030] hover:bg-blue-600 text-blue-300 hover:text-white border border-[#2A354A] rounded transition-colors cursor-pointer"
                        >
                          Same as End A
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={spec.portConfirmed}
                          onChange={(e) => updateEnd({ portConfirmed: e.target.checked })}
                        />
                        Confirmed
                      </label>
                    </div>
                  </div>

                  {/* Direct End Editor right inside Stage 2 */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <label className="space-y-1 col-span-2">
                      <span className="text-slate-400">Standard</span>
                      <select
                        value={spec.standard}
                        onChange={(e) =>
                          updateEnd({
                            ...applyStandardSelectionToEnd(spec, e.target.value as FittingStandardId),
                            portConfirmed: e.target.value !== 'UNSPECIFIED',
                          })
                        }
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2 py-1.5 text-white"
                      >
                        <option value="UNSPECIFIED">Unspecified — Verify Port</option>
                        {FITTING_STANDARDS_CATALOG.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Dash</span>
                      <select
                        value={spec.dashSize}
                        onChange={(e) => updateEnd({ dashSize: e.target.value })}
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2 py-1.5 font-mono text-white"
                      >
                        {DASH_OPTIONS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Angle</span>
                      <select
                        value={spec.geometry}
                        onChange={(e) => updateEnd({ geometry: e.target.value as ComponentGeometryAngle })}
                        className="w-full bg-[#0A0D13] border border-[#283142] rounded px-2 py-1.5 text-white"
                      >
                        {GEOMETRY_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {prof ? (
                    <div className="space-y-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-3 bg-[#0A0D13] p-3 rounded border border-[#1E2534] font-mono tabular-nums">
                        <div>
                          <span className="text-slate-400 block">Thread Designation</span>
                          <span className="text-white font-semibold">{prof.threadDesignation}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Thread Form &amp; Pitch</span>
                          <span className="text-blue-300 font-semibold">{prof.threadForm} · {prof.pitchOrTpi}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Male OD / Female ID</span>
                          <span className="text-white">{prof.maleOdMm ?? '—'} mm / {prof.femaleIdMm ?? '—'} mm</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Seat Angle / Max WP</span>
                          <span className="text-emerald-300">
                            {prof.seatAngleDeg !== null ? `${prof.seatAngleDeg}°` : prof.taperRatio || 'Flat'} · {prof.maxRecommendedPsi} PSI
                          </span>
                        </div>
                      </div>
                      <div className="text-slate-200">
                        <span className="font-semibold text-slate-400">Sealing Method: </span>
                        {prof.sealingMethod}
                      </div>
                      {prof.incompatibleLookalikes.length > 0 && (
                        <div className="p-2.5 bg-rose-950/25 border border-rose-800/50 rounded space-y-1">
                          <div className="font-semibold text-rose-300">Non-Interchangeable Lookalikes</div>
                          {prof.incompatibleLookalikes.map((lk, idx) => (
                            <div key={idx} className="text-rose-200/90">
                              • vs {lk.otherStandard.replace(/_/g, ' ')}: {lk.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-950/25 border border-amber-700/50 rounded text-xs text-amber-200">
                      {spec.threadStandard === 'UNSPECIFIED'
                        ? `Port standard is unspecified (${spec.dashSize}). Use the selector above or Quick Caliper ID Finder to confirm thread & sealing geometry.`
                        : `No caliper table profile matched ${spec.threadStandard.replace(/_/g, ' ')} at ${spec.dashSize}. Verify thread pitch and sealing geometry with vernier calipers before fabrication.`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STAGE 3: HYDRAULIC HOSE SELECTION ENGINE */}
      {activeStage === 3 && (
        <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Hydraulic Hose Selection
              </h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Target Bore {hoseEval.targetDash} · Required WP &ge; {hoseEval.requiredPressurePsi} PSI
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={hoseSearchQuery}
                  onChange={(e) => setHoseSearchQuery(e.target.value)}
                  placeholder="Filter Gates, Manuli, 4SH..."
                  className="pl-8 pr-3 py-1 bg-[#0A0D13] border border-[#283142] rounded text-xs text-white"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={hoseEligibleOnly}
                  onChange={(e) => setHoseEligibleOnly(e.target.checked)}
                />
                Eligible &amp; Bore Match Only
              </label>
            </div>
          </div>

          <div className="space-y-2">
            {filteredHoseCandidates.map((cand) => {
              const selected = design.selectedHose.id === cand.hose.id;
              const crimpPreviewA = lookupCrimpSpecification(cand.hose, design.endAHoseFitting);
              return (
                <div
                  key={cand.hose.id}
                  className={`p-3 rounded-md border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    selected
                      ? 'bg-blue-950/30 border-blue-500'
                      : cand.eligible
                        ? 'bg-[#0B0E14] border-[#222A3A]'
                        : 'bg-[#120D11] border-rose-900/50 opacity-85'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="text-sm font-semibold text-white">
                        {cand.hose.manufacturer} {cand.hose.family}
                      </span>
                      <span className="font-mono text-blue-300 tabular-nums">
                        {cand.hose.partNumber} · {cand.hose.dashSize} ({cand.hose.idInches})
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        · {cand.hose.standard} · {cand.hose.maxWorkingPressurePsi} PSI ({cand.hose.maxWorkingPressureBar} bar)
                      </span>
                      <span
                        className={`font-mono ${
                          crimpPreviewA.verified ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        · {crimpPreviewA.verified ? 'Crimp Table Verified' : 'Verify Crimp'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums">
                      MBR: {cand.hose.minBendRadiusMm} mm · Temp: {cand.hose.minTempC}..{cand.hose.maxTempC}°C · {cand.hose.skiveRequirement} · {cand.hose.abrasionCover}
                    </div>
                    {cand.eligible ? (
                      <div className="text-xs text-emerald-300">{cand.passReasons.join(' · ')}</div>
                    ) : (
                      <div className="text-xs text-rose-300 font-medium">
                        {cand.disqualifyReasons.join(' | ')}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOverrides((o) => ({ ...o, hoseId: cand.hose.id }))}
                    className={`px-3 py-1.5 text-xs font-semibold rounded shrink-0 cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#1A2233] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C]'
                    }`}
                  >
                    {selected ? 'Selected' : 'Select Hose'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STAGE 4: FITTING CONFIGURATOR & SEARCHABLE STOCK/CATALOGUE SELECTOR */}
      {activeStage === 4 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-xs text-slate-400">
              Showing hose-end stems matching <strong className="text-white font-mono">{design.selectedHose.dashSize}</strong> bore ({design.selectedHose.manufacturer} {design.selectedHose.family}).
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showAllFittingBores}
                onChange={(e) => setShowAllFittingBores(e.target.checked)}
              />
              Show All Bore / Jump-Size Stems
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(['A', 'B'] as const).map((end) => {
              const currentFit = end === 'A' ? design.endAHoseFitting : design.endBHoseFitting;
              const currentStock = end === 'A' ? design.endAFittingStock : design.endBFittingStock;
              const currentCrimp = end === 'A' ? design.crimpEndA : design.crimpEndB;
              const compatibleEndFittings = MANUFACTURER_FITTING_DATABASE.filter((f) => {
                if (f.role !== 'HOSE_END') return false;
                if (showAllFittingBores) return true;
                const stemDash = f.hoseDashSize || f.dashSize;
                return stemDash === design.selectedHose.dashSize || f.id === currentFit.id;
              });

              return (
                <div key={end} className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">End {end} Hose Fitting</h3>
                      <span
                        className={`text-[11px] font-mono ${
                          currentCrimp.verified ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {currentCrimp.verified ? 'Crimp Verified' : 'Unverified Crimp'}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded border ${stockBadgeClasses(currentStock.availabilityStatus)}`}>
                      {currentStock.availabilityStatus}
                    </span>
                  </div>
                  <select
                    value={currentFit.id}
                    onChange={(e) =>
                      setOverrides((o) => ({
                        ...o,
                        [end === 'A' ? 'endAFittingId' : 'endBFittingId']: e.target.value,
                      }))
                    }
                    className="w-full bg-[#0A0D13] border border-[#283142] rounded px-3 py-2 text-xs text-white"
                  >
                    {compatibleEndFittings.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.partNumber} — {f.description} (Stem {f.hoseDashSize || f.dashSize} · {f.maxWorkingPressurePsi} PSI)
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-[#0A0D13] p-2.5 rounded border border-[#1E2534] tabular-nums">
                    <div><span className="text-slate-400">Series:</span> <span className="text-white">{currentFit.series}</span></div>
                    <div><span className="text-slate-400">Cut-Off:</span> <span className="text-blue-300">{currentFit.cutOffFactorMm} mm</span></div>
                    <div><span className="text-slate-400">ERP / Hazmat:</span> <span className="text-emerald-300">{currentStock.hazmatStockCode || currentStock.erpItemCode || 'Catalog Ref'}</span></div>
                    <div><span className="text-slate-400">Stock QOH:</span> <span className="text-white">{currentStock.qtyOnHand !== null ? `${currentStock.qtyOnHand} ${currentStock.uom}` : 'Unconfirmed'}</span></div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Searchable Multi-Database Selector */}
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-semibold text-white">
                  Search Hazmat ERP &amp; Manufacturer Catalogue
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search Manuli, Gates, JIC, -12..."
                    className="pl-8 pr-3 py-1 bg-[#0A0D13] border border-[#283142] rounded text-xs text-white"
                  />
                </div>
                <select
                  value={catalogKindFilter}
                  onChange={(e) => setCatalogKindFilter(e.target.value as 'ALL' | 'HOSE' | 'FITTING')}
                  className="bg-[#0A0D13] border border-[#283142] rounded px-2 py-1 text-xs text-white"
                >
                  <option value="ALL">All Types</option>
                  <option value="HOSE">Hoses Only</option>
                  <option value="FITTING">Fittings &amp; Adapters</option>
                </select>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-[#1D2432] border border-[#1E2534] rounded">
              {searchResults.slice(0, 30).map((row) => (
                <div key={row.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs bg-[#0B0E14]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-white">{row.partNumber}</span>
                      <span className="text-blue-300">{row.manufacturer}</span>
                      <span className="font-mono text-slate-400 tabular-nums">{row.dashSize} · {row.pressurePsi} PSI</span>
                    </div>
                    <div className="text-slate-400 truncate">{row.description}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 text-[10px] font-mono rounded border ${stockBadgeClasses(row.stockStatus)}`}>
                      {row.confirmedStock ? `IN STOCK (${row.qtyOnHand ?? 0})` : row.stockStatus}
                    </span>
                    {row.hoseSpec && (
                      <button
                        type="button"
                        onClick={() => setOverrides((o) => ({ ...o, hoseId: row.hoseSpec!.id }))}
                        className="px-2 py-1 bg-blue-600/80 hover:bg-blue-500 text-white rounded cursor-pointer"
                      >
                        Use Hose
                      </button>
                    )}
                    {row.fittingSpec && row.fittingSpec.role === 'HOSE_END' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setOverrides((o) => ({ ...o, endAFittingId: row.fittingSpec!.id }))}
                          className="px-2 py-1 bg-slate-700 hover:bg-blue-600 text-white rounded cursor-pointer"
                        >
                          Set End A
                        </button>
                        <button
                          type="button"
                          onClick={() => setOverrides((o) => ({ ...o, endBFittingId: row.fittingSpec!.id }))}
                          className="px-2 py-1 bg-slate-700 hover:bg-blue-600 text-white rounded cursor-pointer"
                        >
                          Set End B
                        </button>
                      </>
                    )}
                    {row.fittingSpec && row.fittingSpec.role !== 'HOSE_END' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setOverrides((o) => ({
                              ...o,
                              endAAdapterIds: [...(o.endAAdapterIds || []), row.fittingSpec!.id],
                            }));
                            setActiveStage(5);
                          }}
                          className="px-2 py-1 bg-slate-700 hover:bg-blue-600 text-white rounded cursor-pointer"
                        >
                          + End A Chain
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOverrides((o) => ({
                              ...o,
                              endBAdapterIds: [...(o.endBAdapterIds || []), row.fittingSpec!.id],
                            }));
                            setActiveStage(5);
                          }}
                          className="px-2 py-1 bg-slate-700 hover:bg-blue-600 text-white rounded cursor-pointer"
                        >
                          + End B Chain
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Compact Clocking Bar (Full live dial in Drawing stage) */}
          {(requirements.endA.geometry !== 'Straight' || requirements.endB.geometry !== 'Straight') && (
            <div className="bg-[#12161F] border border-[#232A38] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <RotateCw className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="font-semibold text-white">Elbow Phase Clocking:</span>
                <span className="font-mono text-blue-300 tabular-nums">
                  {overrides.orientationClockingDeg ?? design.cutCalculation.orientationClockingDeg ?? 0}° CW
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveStage(8)}
                className="px-3 py-1 text-xs font-medium bg-[#182030] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded transition-colors cursor-pointer"
              >
                Adjust on Drawing
              </button>
            </div>
          )}
        </div>
      )}

      {/* STAGE 5: ADAPTERS & VISUAL CONNECTION CHAIN BUILDER */}
      {activeStage === 5 && (
        <ChainBuilderPanel
          design={design}
          endAAdapterIds={overrides.endAAdapterIds || []}
          endBAdapterIds={overrides.endBAdapterIds || []}
          onChangeEndAAdapters={(ids) => setOverrides((o) => ({ ...o, endAAdapterIds: ids }))}
          onChangeEndBAdapters={(ids) => setOverrides((o) => ({ ...o, endBAdapterIds: ids }))}
          onOpenThreadGauge={() => setShowThreadGaugeModal(true)}
          onConfirmPortStandard={(end, std) => {
            setRequirements((prev) => ({
              ...prev,
              [end === 'A' ? 'endA' : 'endB']: {
                ...(end === 'A' ? prev.endA : prev.endB),
                standard: std as FittingStandardId,
                threadStandard: std,
                portConfirmed: true,
              },
            }));
          }}
        />
      )}

      {/* STAGE 6: AUTOMATIC HOSE CRIMPING CONFIGURATOR */}
      {activeStage === 6 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-xs text-slate-400">
              Bench setup for <strong className="text-white font-mono">{design.selectedHose.manufacturer} {design.selectedHose.family} ({design.selectedHose.dashSize})</strong> · Cut Hose <strong className="text-blue-300 font-mono">{design.cutCalculation.cutHoseLengthMm} mm</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowCrimpSteps((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-slate-200 border border-[#283348] rounded cursor-pointer"
            >
              <span>{showCrimpSteps ? 'Hide Assembly & Inspection Steps' : 'Show Assembly & Inspection Steps'}</span>
              {showCrimpSteps ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              { label: 'End A Crimp Specification', crimp: design.crimpEndA },
              { label: 'End B Crimp Specification', crimp: design.crimpEndB },
            ].map(({ label, crimp }) => (
              <div key={label} className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-amber-400" />
                    {label}
                  </h3>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      crimp.verified ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {crimp.verified ? 'Validated Table' : 'Unverified'}
                  </span>
                </div>

                {!crimp.verified && (
                  <div className="p-2.5 bg-rose-950/35 border border-rose-700/60 rounded flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-rose-200">{crimp.statusMessage}</span>
                    <button
                      type="button"
                      onClick={() => setActiveStage(3)}
                      className="px-2.5 py-1 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded cursor-pointer whitespace-nowrap"
                    >
                      Pick Verified Hose (Stage 3)
                    </button>
                  </div>
                )}

                {/* 4 Critical Bench Targets */}
                <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#0B1018] p-3 rounded border border-[#243044] tabular-nums">
                  <div>
                    <span className="text-slate-400 block">Target Crimp OD</span>
                    <span className="text-emerald-300 font-mono font-bold text-sm">{crimp.crimpDiameterDisplay}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Die Set &amp; Machine</span>
                    <span className="text-white font-mono font-semibold">{crimp.dieSet}</span>
                    <span className="text-slate-400 block text-[11px]">{crimp.crimpingMachine}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Ferrule / Collar</span>
                    <span className="text-amber-300 font-mono font-semibold">{crimp.ferrulePartNumber}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Insertion &amp; Skive</span>
                    <span className="text-blue-300 font-mono font-semibold">{crimp.insertionDepthDisplay}</span>
                    <span className="text-amber-200 font-mono block text-[11px]">{crimp.skiveRequirement}</span>
                  </div>
                </div>

                {/* Compact Secondary Metadata */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs bg-[#0A0D13] px-3 py-2 rounded border border-[#1E2534] tabular-nums">
                  <div className="text-slate-300 truncate"><span className="text-slate-500">Hose:</span> {crimp.hoseSeries}</div>
                  <div className="text-slate-300 font-mono truncate"><span className="text-slate-500 font-sans">Fitting:</span> {crimp.fittingSeriesAndPart}</div>
                  <div className="text-slate-300 truncate"><span className="text-slate-500">Thread:</span> {crimp.fittingConnectionType}</div>
                  <div className="text-slate-300 font-mono"><span className="text-slate-500 font-sans">Tol:</span> {crimp.crimpToleranceDisplay}</div>
                </div>

                {(showCrimpSteps || experienceMode === 'BEGINNER') && (
                  <div className="text-xs space-y-2 pt-1 border-t border-[#1D2432]">
                    <div>
                      <div className="font-semibold text-slate-300">Assembly Steps</div>
                      <ol className="list-decimal list-inside text-slate-400 space-y-0.5 mt-1">
                        {crimp.assemblyInstructions.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-300">Inspection</div>
                      <ul className="list-disc list-inside text-slate-400 space-y-0.5 mt-1">
                        {crimp.inspectionRequirements.map((reqItem, i) => (
                          <li key={i}>{reqItem}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STAGE 7: ENGINEERING SAFETY AUDIT + PROVENANCE LEDGER */}
      {activeStage === 7 && (
        <div className="space-y-4">
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-semibold text-white">
                  Engineering Compatibility Audit
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer mr-1">
                  <input
                    type="checkbox"
                    checked={auditIssuesOnly}
                    onChange={(e) => setAuditIssuesOnly(e.target.checked)}
                  />
                  Issues Only ({design.validation.checks.filter((c) => c.outcome !== 'GREEN').length})
                </label>
                <span className={`px-2 py-0.5 text-xs font-mono font-semibold rounded border ${outcomeBadgeClasses(design.validation.overallOutcome)}`}>
                  {design.validation.overallOutcome === 'GREEN'
                    ? 'PASS (GREEN)'
                    : design.validation.overallOutcome === 'AMBER'
                      ? 'VERIFY (AMBER)'
                      : 'BLOCKED (RED)'}
                </span>
              </div>
            </div>
            <div className="divide-y divide-[#1E2534] border border-[#1E2534] rounded-md overflow-hidden">
              {design.validation.checks
                .filter((chk) => !auditIssuesOnly || chk.outcome !== 'GREEN')
                .map((chk) => {
                  const targetStage = mapCheckIdToStage(chk.id);
                  return (
                    <div key={chk.id} className="px-3.5 py-2.5 bg-[#0A0D13] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-white">{chk.title}</div>
                        <div className="text-xs text-slate-400">{chk.ruleDetail}</div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                        <div className="text-right text-slate-400">
                          <div>{chk.measuredValue}</div>
                          <div className="text-slate-500">Limit: {chk.requiredLimit}</div>
                        </div>
                        <span className={`px-2 py-0.5 text-[11px] font-bold rounded border ${outcomeBadgeClasses(chk.outcome)}`}>
                          {chk.outcome}
                        </span>
                        {chk.outcome !== 'GREEN' && (
                          <button
                            type="button"
                            onClick={() => setActiveStage(targetStage)}
                            className="px-2 py-0.5 text-[11px] font-sans font-semibold bg-[#182030] hover:bg-blue-600 text-blue-300 hover:text-white border border-[#2C374C] rounded cursor-pointer whitespace-nowrap"
                          >
                            Fix in Stage {targetStage}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Specification Provenance & Verification Ledger */}
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">Specification Provenance &amp; Assumptions Ledger</span>
              <span className="text-[11px] text-slate-400">
                Distinguishes confirmed inputs from AI interpretation &amp; engineering assumptions
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              {recommendations.provenance.map((entry) => (
                <div key={entry.field} className="p-2.5 bg-[#0B0E14] border border-[#1E2534] rounded space-y-0.5">
                  <div className="text-[11px] text-slate-400">
                    {entry.field} ·{' '}
                    <span
                      className={
                        entry.provenance === 'ENGINEERING_ASSUMPTION'
                          ? 'text-amber-300'
                          : entry.provenance === 'INVENTORY_VERIFIED' || entry.provenance === 'TECHNICIAN_CONFIRMED'
                            ? 'text-emerald-300'
                            : 'text-blue-300'
                      }
                    >
                      {PROVENANCE_LABELS[entry.provenance] || entry.provenance}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-white truncate" title={entry.value}>
                    {entry.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STAGE 8: VISUAL HYDRAULIC ASSEMBLY DESIGNER */}
      {activeStage === 8 && (
        <div className="space-y-4">
          <VisualAssemblyCanvas design={design} svgRef={svgRef} />

          {(requirements.endA.geometry !== 'Straight' || requirements.endB.geometry !== 'Straight') && (
            <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RotateCw className="w-4 h-4 text-blue-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Live Elbow Phase Clocking Angle (0° to 360°)
                  </h3>
                </div>
                <span className="text-xs font-mono text-blue-300">
                  {overrides.orientationClockingDeg ?? design.cutCalculation.orientationClockingDeg ?? 0}° CW
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Adjust the dial to rotate the far elbow relative to the near elbow. Notice the schematic update immediately.
              </p>
              <ClockingAngleDial
                angleDeg={overrides.orientationClockingDeg ?? design.cutCalculation.orientationClockingDeg ?? 0}
                onChange={(deg) => setOverrides((o) => ({ ...o, orientationClockingDeg: deg }))}
                endAGeometry={requirements.endA.geometry}
                endBGeometry={requirements.endB.geometry}
              />
            </div>
          )}
        </div>
      )}

      {/* STAGE 9: STRUCTURED BILL OF MATERIALS (BOM) & ACCESSORIES PICK LIST */}
      {activeStage === 9 && (
        <div className="space-y-4">
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  Bill of Materials ({design.cutCalculation.cutHoseLengthMm} mm Cut Hose)
                </h3>
                <p className="text-xs text-slate-400">
                  Confirmed warehouse stock matches and manufacturer part numbers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyBomTable()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#182030] hover:bg-[#222D42] text-slate-200 border border-[#2C374C] rounded cursor-pointer transition-colors whitespace-nowrap"
                >
                  {copiedBom ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-blue-400" />}
                  {copiedBom ? 'Copied!' : 'Copy BOM (TSV)'}
                </button>
                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={() => void handleExcelExport()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {exportingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                  Export Excel BOM
                </button>
              </div>
            </div>
            <div className="overflow-x-auto border border-[#1E2534] rounded-md">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-[#0B0E14] text-slate-300 font-mono">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Mfg Code</th>
                    <th className="px-3 py-2">Hazmat / ERP Code</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2">Stock Status</th>
                    <th className="px-3 py-2">Warehouse / Bin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2534]">
                  {design.bom.map((row) => (
                    <tr key={row.lineNo} className="bg-[#0E131C]">
                      <td className="px-3 py-2 font-mono text-slate-400">{row.lineNo}</td>
                      <td className="px-3 py-2 text-slate-200 font-medium">{row.componentRole}</td>
                      <td className="px-3 py-2 font-mono text-blue-300">{row.partNumber}</td>
                      <td className="px-3 py-2 font-mono text-white">{row.hazmatCode} / {row.erpItemCode}</td>
                      <td className="px-3 py-2 text-slate-300">{row.description}</td>
                      <td className="px-3 py-2 text-right font-mono text-white">{row.quantity} {row.uom}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 text-[10px] font-mono rounded border ${stockBadgeClasses(row.stockStatus)}`}>
                          {row.stockStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-400">{row.warehouseBin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {recommendations.accessories.length > 0 && (
            <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-2.5">
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-emerald-400" />
                Protection, Guards &amp; Sealing Accessories
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {recommendations.accessories.map((acc) => (
                  <div
                    key={acc.category}
                    className="p-2.5 bg-[#0B0E14] border border-[#1E2534] rounded-md space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{acc.title}</span>
                      <span
                        className={`text-[11px] font-mono ${
                          acc.priority === 'ESSENTIAL' ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        {acc.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{acc.reason}</p>
                    {acc.matchedStock ? (
                      <div className="pt-1 border-t border-[#19202E] text-[11px] font-mono text-emerald-300">
                        {acc.matchedStock.itemCode}
                        {acc.matchedStock.qtyOnHand !== null
                          ? ` · QOH ${acc.matchedStock.qtyOnHand} ${acc.matchedStock.uom}`
                          : ` · ${acc.matchedStock.source}`}
                      </div>
                    ) : (
                      <div className="pt-1 border-t border-[#19202E] text-[11px] text-slate-500">
                        Pick from workshop consumables / procurement
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STAGE 10: ENGINEERING SUMMARY & EXPORT */}
      {activeStage === 10 && (
        <div className="space-y-4">
          <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-white">
                Final Engineering Summary &amp; Counter Sign-Off
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCounterSummary()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#182030] hover:bg-[#222D42] text-slate-200 border border-[#2C374C] rounded cursor-pointer whitespace-nowrap"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-blue-400" />}
                  {copiedSummary ? 'Copied Summary!' : 'Copy Summary'}
                </button>
                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={() => void handleExcelExport()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#182030] hover:bg-[#222D42] text-emerald-300 border border-emerald-700/50 rounded cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {exportingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                  Excel BOM
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handlePdfExport()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Export Full PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs tabular-nums">
              <div className="p-3 bg-[#0B0E14] border border-[#1E2534] rounded space-y-2">
                <div className="font-semibold text-blue-300">Job &amp; Operating Envelope</div>
                <div className="space-y-1 text-slate-300">
                  <div><span className="text-slate-400">Customer:</span> {design.requirements.customerName || 'Walk-In Counter'}</div>
                  <div><span className="text-slate-400">Equipment:</span> {design.requirements.machineModel || 'Unspecified'}</div>
                  <div><span className="text-slate-400">Circuit:</span> {design.requirements.applicationLocation || 'Unspecified'}</div>
                  <div><span className="text-slate-400">Medium &amp; Temp:</span> {design.requirements.hydraulicMedium.replace(/_/g, ' ')} · {design.requirements.operatingTempMinC}..{design.requirements.operatingTempMaxC}°C</div>
                  <div><span className="text-slate-400">Required Pressure:</span> {design.requirements.operatingPressure} {design.requirements.pressureUnit} (Assembly Cap: {design.validation.effectiveAssemblyMaxPsi} PSI)</div>
                </div>
              </div>

              <div className="p-3 bg-[#0B0E14] border border-[#1E2534] rounded space-y-2">
                <div className="font-semibold text-blue-300">Hose &amp; End Connections</div>
                <div className="space-y-1 text-slate-300 font-mono">
                  <div><span className="text-slate-400 font-sans">Hose:</span> {design.selectedHose.manufacturer} {design.selectedHose.family} ({design.selectedHose.partNumber})</div>
                  <div><span className="text-slate-400 font-sans">End A:</span> {design.endAHoseFitting.partNumber} · {design.endAHoseFitting.threadSpec}</div>
                  <div><span className="text-slate-400 font-sans">End B:</span> {design.endBHoseFitting.partNumber} · {design.endBHoseFitting.threadSpec}</div>
                  <div><span className="text-slate-400 font-sans">Adapters:</span> A: {design.endAChain.map((n) => n.partNumber).join('→')} | B: {design.endBChain.map((n) => n.partNumber).join('→')}</div>
                </div>
              </div>

              <div className="p-3 bg-[#0B0E14] border border-[#1E2534] rounded space-y-2">
                <div className="font-semibold text-blue-300">Cutting &amp; Crimping</div>
                <div className="space-y-1 text-slate-300 font-mono">
                  <div><span className="text-slate-400 font-sans">Cut Length:</span> {design.cutCalculation.cutHoseLengthMm} mm ± {design.cutCalculation.toleranceMm} mm (OAL {design.cutCalculation.overallLengthMm} mm)</div>
                  <div><span className="text-slate-400 font-sans">Ferrules:</span> {design.crimpEndA.ferrulePartNumber} / {design.crimpEndB.ferrulePartNumber}</div>
                  <div><span className="text-slate-400 font-sans">Crimp Target:</span> {design.crimpEndA.crimpDiameterDisplay} ({design.crimpEndA.dieSet})</div>
                  {design.cutCalculation.orientationClockingDeg ? (
                    <div><span className="text-slate-400 font-sans">Clocking:</span> {design.cutCalculation.orientationClockingDeg}° CW</div>
                  ) : null}
                </div>
              </div>

              <div className="p-3 bg-[#0B0E14] border border-[#1E2534] rounded space-y-2">
                <div className="font-semibold text-blue-300">Audit, Provenance &amp; Stock Sign-Off</div>
                <div className="space-y-1 text-slate-300">
                  <div><span className="text-slate-400">Safety Checks:</span> {design.validation.checks.filter((c) => c.outcome === 'GREEN').length} of {design.validation.checks.length} passed</div>
                  <div><span className="text-slate-400">BOM Lines:</span> {design.bom.length} line item(s) · Hose {design.hoseStockMatch.availabilityStatus}</div>
                  <div>
                    <span className="text-slate-400">Assumptions:</span>{' '}
                    {recommendations.provenance.filter((p) => p.provenance === 'ENGINEERING_ASSUMPTION').length} unverified/assumed field(s)
                  </div>
                  <div className={design.validation.approvedForWorkshop ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                    Status: {design.validation.approvedForWorkshop ? 'Approved for Workshop Fabrication' : `${design.validation.overallOutcome} — Verification Required`}
                  </div>
                </div>
              </div>
            </div>

            {recommendations.failureAnalysis.recommendedPreventiveActions.length > 0 && (
              <div className="p-3 bg-[#0B0E14] border border-amber-800/40 rounded space-y-1.5 text-xs">
                <div className="font-semibold text-amber-300">Failure Prevention Checklist for Installation</div>
                <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                  {recommendations.failureAnalysis.recommendedPreventiveActions.map((act, idx) => (
                    <li key={idx}>{act}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSummaryDrawing((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#182030] hover:bg-[#222D42] text-slate-200 border border-[#2C374C] rounded cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-blue-400" />
                {showSummaryDrawing ? 'Hide Engineering Drawing Preview' : 'Show Engineering Drawing Preview'}
              </button>
            </div>
          </div>

          {showSummaryDrawing && <VisualAssemblyCanvas design={design} svgRef={svgRef} />}
        </div>
      )}

      {/* Stage Footer Navigation */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={activeStage <= 1}
          onClick={() => setActiveStage((s) => Math.max(1, s - 1))}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#12161F] hover:bg-[#1A202E] text-slate-300 border border-[#232A38] rounded disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <div className="text-xs font-mono text-slate-400 tabular-nums">
          Stage {activeStage} / {WORKFLOW_STAGES.length}
        </div>
        <button
          type="button"
          disabled={activeStage >= WORKFLOW_STAGES.length}
          onClick={() => setActiveStage((s) => Math.min(WORKFLOW_STAGES.length, s + 1))}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded disabled:opacity-40 cursor-pointer"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* S.T.A.M.P.E.D. Method Interactive Workshop Modal */}
      <StampedAssistantModal
        isOpen={showStampedModal}
        onClose={() => setShowStampedModal(false)}
        onApplyHoseDash={(dash) => {
          setOverrides((o) => ({ ...o, hoseId: undefined }));
          setRequirements((p) => ({ ...p, preferredHoseDash: dash }));
        }}
      />

      {/* Vernier Caliper & Thread Quick Reference Modal */}
      <ThreadGaugeReferenceModal
        isOpen={showThreadGaugeModal}
        onClose={() => setShowThreadGaugeModal(false)}
        initialDash={requirements.endA.dashSize || '-12'}
      />
    </div>
  );
};
