import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  Database,
  FileSpreadsheet,
  FileText,
  Flame,
  Layers,
  Link as LinkIcon,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCw,
  Ruler,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { FittingRecord, HazmatStockRecord, StockItemRecord } from '../../types/fitting';
import { QuoteLineItem } from '../../types/quote';
import {
  ChainNode,
  ComponentGeometryAngle,
  ConnectionSpec,
  DataLayerFitting,
  DataLayerHose,
  DataLayerStockItem,
  DesignerAssemblyState,
  DesignerPolicy,
  DesignerUserIdentity,
  HoseAssemblyDesign,
  ManufacturerFittingSpec,
  ManufacturerHoseSpec,
  SealMethod,
  StockImportReport,
  StockMatchResult,
  ThreadStandardKey,
  UserRole,
  VersionedDataLayer,
} from '../../types/designer';
import {
  isUsingSampleData,
  loadDataLayerFromStorage,
  saveDataLayerToStorage,
} from '../../data/designerDataLayer';
import { lookupThreadProfile } from '../../data/designerTechnicalDb';
import {
  createInitialAssemblyState,
  DesignerAction,
  designerReducer,
  loadDraftAssemblyState,
  saveDraftAssemblyState,
} from '../../lib/designer/designerReducer';
import { evaluateAssemblyRules } from '../../lib/designer/rulesEngine';
import {
  DesignerInventoryContext,
  resolveStockItemForFitting,
  resolveStockItemForHose,
} from '../../lib/designer/stockMatcher';
import { interpretIntakeViaGemini } from '../../lib/designer/intakeClient';
import {
  exportWorkbenchBomToExcel,
  exportWorkbenchReportToPdf,
} from '../../lib/designer/reportExport';
import {
  createConnectingFitting,
  CustomFittingChainEvaluation,
  evaluateCustomFittingChain,
  FittingCombinationSolution,
  FittingComponentItem,
  FittingSideSpec,
  seedCustomChainFromSolution,
  solveFittingCombination,
} from '../../lib/designer/fittingCombiner';
import {
  autoConfigureHoseAssembly,
  AutoHoseConfigResult,
} from '../../lib/designer/hoseAutoConfigurator';
import { VisualAssemblyCanvas } from './VisualAssemblyCanvas';
import { FittingCombinationSvg } from './FittingCombinationSvg';
import { DataLayerAdminModal } from './DataLayerAdminModal';
import { StampedAssistantModal } from './StampedAssistantModal';
import { ThreadGaugeReferenceModal } from './ThreadGaugeReferenceModal';

interface HoseDesignerWorkspaceProps {
  catalogue: FittingRecord[];
  stockItems: StockItemRecord[];
  hazmatStock: HazmatStockRecord[];
  isMainAdmin?: boolean;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
}

const POLICY_STORAGE_KEY = 'hydraforge_designer_policy_v1';
const DASH_SIZE_OPTIONS = ['02', '04', '06', '08', '10', '12', '16', '20', '24', '32'] as const;

const ROLE_IDENTITIES: Record<UserRole, DesignerUserIdentity> = {
  Builder: { id: 'tech-builder-1', name: 'Workshop Technician', role: 'Builder' },
  Approver: { id: 'lead-approver-2', name: 'Lead Hydraulics Approver', role: 'Approver' },
  Admin: { id: 'sys-admin-3', name: 'Engineering Admin', role: 'Admin' },
};

const COMMON_STANDARDS: Array<{ key: ThreadStandardKey; label: string }> = [
  { key: 'JIC_37', label: 'JIC 37° Flare' },
  { key: 'BSPP', label: 'BSPP (Parallel 60° Cone / Dowty)' },
  { key: 'BSPT', label: 'BSPT (Taper R-Thread)' },
  { key: 'NPT', label: 'NPT (Taper Pipe)' },
  { key: 'SAE_ORFS', label: 'SAE ORFS (Flat O-Ring Face)' },
  { key: 'SAE_ORB', label: 'SAE ORB (O-Ring Boss Port)' },
  { key: 'DIN_24_LIGHT', label: 'DIN 24° Light (DKOL)' },
  { key: 'DIN_24_HEAVY', label: 'DIN 24° Heavy (DKOS)' },
  { key: 'SAE_FLANGE_61', label: 'SAE Code 61 Flange (3000 PSI)' },
  { key: 'SAE_FLANGE_62', label: 'SAE Code 62 Flange (6000 PSI / CAT)' },
  { key: 'KOMATSU_30', label: 'Komatsu 30° Metric Flare' },
  { key: 'GREASE_NIPPLE', label: 'Grease Nipple (Hydraulic / DIN 71412)' },
];

const QUICK_HOSE_PRESETS = [
  {
    label: 'Excavator Boom (-12 JIC 5000 PSI)',
    dash: '12',
    std: 'JIC_37' as ThreadStandardKey,
    endAGeo: 'Straight' as ComponentGeometryAngle,
    endBGeo: '90°' as ComponentGeometryAngle,
    pressureBar: 350,
    lenMm: 1500,
    highImpulse: true,
    env: 'HIGH_ABRASION' as const,
    desc: 'Excavator main boom cylinder pressure line. 350 bar / 5000 PSI, -12 hose, straight to 90° elbow.',
  },
  {
    label: 'Wheel Loader Lift (-08 JIC 90° / Straight)',
    dash: '08',
    std: 'JIC_37' as ThreadStandardKey,
    endAGeo: '90°' as ComponentGeometryAngle,
    endBGeo: 'Straight' as ComponentGeometryAngle,
    pressureBar: 275,
    lenMm: 1200,
    highImpulse: false,
    env: 'STANDARD' as const,
    desc: 'Loader lift arm cylinder hose with 90° JIC female on End A and straight JIC on End B.',
  },
  {
    label: 'Rock Breaker (-12 High Impulse)',
    dash: '12',
    std: 'JIC_37' as ThreadStandardKey,
    endAGeo: '90°' as ComponentGeometryAngle,
    endBGeo: '90°' as ComponentGeometryAngle,
    pressureBar: 400,
    lenMm: 1800,
    highImpulse: true,
    env: 'HIGH_ABRASION' as const,
    desc: 'Excavator rock breaker hammer line. Severe impulse spikes and heavy abrasion.',
  },
  {
    label: 'Dump Truck Steering (-16 Code 62 Flange)',
    dash: '16',
    std: 'SAE_FLANGE_62' as ThreadStandardKey,
    endAGeo: 'Straight' as ComponentGeometryAngle,
    endBGeo: '45°' as ComponentGeometryAngle,
    pressureBar: 350,
    lenMm: 2200,
    highImpulse: false,
    env: 'HIGH_HEAT' as const,
    desc: 'Articulated dump truck steering pump pressure line. Code 62 heavy flange near exhaust.',
  },
];

const QUICK_FITTING_PRESETS = [
  {
    label: 'Jump-Size: -12 JIC to -10 JIC',
    sideA: { standard: 'JIC_37' as ThreadStandardKey, dashSize: '12', gender: 'MALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'JIC_37' as ThreadStandardKey, dashSize: '10', gender: 'MALE' as const, geometry: 'Straight' as const },
    pressureBar: 350,
  },
  {
    label: 'BSP Port to JIC Hose: G 3/4 to -12 JIC',
    sideA: { standard: 'BSPP' as ThreadStandardKey, dashSize: '12', gender: 'MALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'JIC_37' as ThreadStandardKey, dashSize: '12', gender: 'MALE' as const, geometry: 'Straight' as const },
    pressureBar: 250,
  },
  {
    label: 'Socket Reducer: 1" NPT to 1/2" NPT',
    sideA: { standard: 'NPT' as ThreadStandardKey, dashSize: '16', gender: 'MALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'NPT' as ThreadStandardKey, dashSize: '08', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    pressureBar: 240,
  },
  {
    label: 'Gender Changer: -08 JIC Female to Female',
    sideA: { standard: 'JIC_37' as ThreadStandardKey, dashSize: '08', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'JIC_37' as ThreadStandardKey, dashSize: '08', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    pressureBar: 350,
  },
  {
    label: 'Look-Alike Check: NPT vs BSPP',
    sideA: { standard: 'NPT' as ThreadStandardKey, dashSize: '08', gender: 'MALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'BSPP' as ThreadStandardKey, dashSize: '08', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    pressureBar: 200,
  },
  {
    label: '3-Piece Chain: 1" NPT → -12 JIC 90°',
    sideA: { standard: 'NPT' as ThreadStandardKey, dashSize: '16', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'JIC_37' as ThreadStandardKey, dashSize: '12', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    pressureBar: 240,
    buildThreePiece: true as const,
  },
  {
    label: 'Grease Nipple: 1/8" BSP Port to H1-2-BP',
    sideA: { standard: 'BSPP' as ThreadStandardKey, dashSize: '02', gender: 'FEMALE' as const, geometry: 'Straight' as const },
    sideB: { standard: 'GREASE_NIPPLE' as ThreadStandardKey, dashSize: '02', gender: 'MALE' as const, geometry: 'Straight' as const },
    pressureBar: 250,
  },
];

function cleanDashNum(d: string): number {
  const n = parseInt(d.replace(/[^0-9]/g, ''), 10);
  return isNaN(n) ? 12 : n;
}

function padDash(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function isFlangeStandard(std: ThreadStandardKey): boolean {
  return std === 'SAE_FLANGE_61' || std === 'SAE_FLANGE_62';
}

function toGeo(angleDeg?: number): ComponentGeometryAngle {
  if (angleDeg === 90) return '90°';
  if (angleDeg === 45) return '45°';
  return 'Straight';
}

function toThreadStandardKey(std: string): ThreadStandardKey {
  const upper = (std || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper.includes('JIC')) return 'JIC_37';
  if (upper.includes('ORFS')) return 'SAE_ORFS';
  if (upper.includes('BSPP')) return 'BSPP';
  if (upper.includes('BSPT')) return 'BSPT';
  if (upper.includes('NPT')) return 'NPT';
  if (upper.includes('ORB') || upper.includes('J1926')) return 'SAE_ORB';
  if (upper.includes('DKOL') || upper.includes('DIN24L')) return 'DIN_24_LIGHT';
  if (upper.includes('DKOS') || upper.includes('DIN24S')) return 'DIN_24_HEAVY';
  if (upper.includes('C61') || upper.includes('FLANGE61') || upper.includes('CODE61')) return 'SAE_FLANGE_61';
  if (upper.includes('C62') || upper.includes('FLANGE62') || upper.includes('CODE62')) return 'SAE_FLANGE_62';
  if (upper.includes('KOMATSU')) return 'KOMATSU_30';
  if (upper.includes('GREASE') || upper.includes('NIPPLE') || upper.includes('71412') || upper.includes('1486')) return 'GREASE_NIPPLE';
  return 'JIC_37';
}

function toRulesStandardToken(std: ThreadStandardKey): string {
  switch (std) {
    case 'JIC_37':
      return 'JIC';
    case 'SAE_ORFS':
      return 'ORFS';
    case 'DIN_24_LIGHT':
      return 'DIN24L';
    case 'DIN_24_HEAVY':
      return 'DIN24S';
    default:
      return std;
  }
}

function buildConnectionSpecForEnd(
  std: ThreadStandardKey,
  dashNum: number,
  genderChoice: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'
): ConnectionSpec {
  const dashStr = `-${padDash(dashNum)}`;
  const profile = lookupThreadProfile(std, dashStr);

  let seatAngleDeg: number | undefined;
  let sealMethod: SealMethod = 'other';

  switch (std) {
    case 'JIC_37':
      seatAngleDeg = 37;
      sealMethod = 'flare';
      break;
    case 'BSPP':
      seatAngleDeg = 60;
      sealMethod = genderChoice === 'MALE' ? 'bonded-seal' : 'flare';
      break;
    case 'BSPT':
    case 'NPT':
    case 'GREASE_NIPPLE':
      sealMethod = 'taper-thread';
      break;
    case 'SAE_ORFS':
      seatAngleDeg = 0;
      sealMethod = 'oring-face';
      break;
    case 'SAE_ORB':
      sealMethod = 'oring-boss';
      break;
    case 'DIN_24_LIGHT':
    case 'DIN_24_HEAVY':
      seatAngleDeg = 24;
      sealMethod = 'cone24';
      break;
    case 'SAE_FLANGE_61':
    case 'SAE_FLANGE_62':
      sealMethod = 'flange';
      break;
    case 'KOMATSU_30':
      seatAngleDeg = 30;
      sealMethod = 'flare';
      break;
    default:
      sealMethod = 'other';
  }

  return {
    standard: toRulesStandardToken(std),
    threadSize: profile?.threadDesignation || `Dash -${padDash(dashNum)}`,
    pitchOrTpi: profile?.pitchOrTpi || 'Standard',
    gender: isFlangeStandard(std) || genderChoice === 'FLANGE_HEAD'
      ? 'flange'
      : genderChoice === 'MALE'
        ? 'male'
        : 'female',
    seatAngleDeg,
    sealMethod,
    dashSize: dashNum,
  };
}

function makeFittingSpec(df: DataLayerFitting): ManufacturerFittingSpec {
  return {
    id: df.id,
    manufacturer: df.source,
    series: df.stemType,
    partNumber: df.manufacturerCode,
    description: df.description,
    threadStandard: toThreadStandardKey(df.connection.standard),
    geometry: toGeo(df.angleDeg),
    gender: df.connection.gender === 'female' ? 'FEMALE' : df.connection.gender === 'flange' ? 'FLANGE_HEAD' : 'MALE',
    dashSize: `-${padDash(df.connection.dashSize || df.hoseDash || 12)}`,
    hoseDashSize: `-${padDash(df.hoseDash || 12)}`,
    threadSpec: df.connection.threadSize,
    seatAngleDeg: df.connection.seatAngleDeg ?? null,
    sealingMethod: df.connection.sealMethod,
    maxWorkingPressureBar: df.ratedPressureBar,
    maxWorkingPressurePsi: Math.round(df.ratedPressureBar * 14.5038),
    cutOffFactorMm: df.deductionMm,
    role: df.role === 'hose_end' ? 'HOSE_END' : 'ADAPTER',
    compatibleHoseSeries: [df.stemType],
    sourceReference: df.sourceDoc,
    isDemoCatalogue: df.source === 'PLACEHOLDER',
  };
}

function mapCrimp(c: { spec: any; blocked: boolean; reason: string } | undefined, fitting: DataLayerFitting | null) {
  const s = c?.spec;
  if (!s || c?.blocked) {
    return {
      verified: false,
      statusMessage: c?.reason || 'Awaiting verified manufacturer CrimpSpec for this hose + fitting.',
      hoseManufacturer: 'Not Verified',
      hoseSeries: '—',
      hoseIdAndDash: fitting ? `-${padDash(fitting.hoseDash)}` : '—',
      fittingManufacturer: fitting?.source || '—',
      fittingSeriesAndPart: fitting?.manufacturerCode || '—',
      fittingConnectionType: fitting?.connection.standard || '—',
      fittingDashSize: fitting ? `-${padDash(fitting.connection.dashSize || fitting.hoseDash)}` : '—',
      ferrulePartNumber: 'Awaiting CrimpSpec',
      crimpingMachine: 'Verify Chart',
      dieSet: 'Verify Chart',
      crimpDiameterDisplay: 'UNVERIFIED',
      crimpToleranceDisplay: '—',
      skiveRequirement: 'Verify Hose Spec',
      insertionDepthDisplay: '—',
      assemblyInstructions: ['Verify manufacturer crimp specification before crimping.'],
      inspectionRequirements: ['Do not crimp until verified die set & OD are confirmed.'],
      sourceReference: 'Missing from loaded CrimpSpec table',
    };
  }
  return {
    verified: true,
    statusMessage: 'Verified manufacturer crimp specification',
    hoseManufacturer: s.source,
    hoseSeries: s.machine,
    hoseIdAndDash: `-${padDash(fitting?.hoseDash || 12)}`,
    fittingManufacturer: fitting?.source || s.source,
    fittingSeriesAndPart: fitting?.manufacturerCode || s.fittingId,
    fittingConnectionType: fitting?.connection.standard || '—',
    fittingDashSize: `-${padDash(fitting?.connection.dashSize || fitting?.hoseDash || 12)}`,
    ferrulePartNumber: s.ferruleId || 'Integral / Non-Skive',
    crimpingMachine: s.machine,
    dieSet: s.dieSet,
    crimpDiameterDisplay: `${s.crimpDiameterMm} mm`,
    crimpToleranceDisplay: `± ${s.tolMm} mm`,
    skiveRequirement: s.skiveRequirement,
    insertionDepthDisplay: s.insertionDepthMm ? `${s.insertionDepthMm} mm` : 'Check chart',
    assemblyInstructions: s.assemblySteps || ['Clean bore and insert stem to full insertion mark.'],
    inspectionRequirements: s.inspectionSteps || ['Measure crimp OD across 2 perpendicular planes.'],
    sourceReference: s.sourceDoc,
  };
}

function toStockMatchResult(item: DataLayerStockItem | null, defaultDesc: string): StockMatchResult {
  if (!item) {
    return {
      priorityTier: 4,
      availabilityStatus: 'TECHNICAL VERIFICATION REQUIRED',
      confirmedHazmatStock: false,
      hazmatStockCode: '',
      erpItemCode: '',
      jachrisCode: '',
      gatesCode: '',
      regularCode: '',
      manufacturer: 'External / Verify',
      manufacturerPartNumber: 'EXTERNAL',
      description: defaultDesc,
      qtyOnHand: null,
      minStock: 0,
      warehouseLocation: 'External Procurement',
      binLocation: '—',
      uom: 'EA',
      pressureRatingPsi: null,
      sourceLabel: 'Not in current stock list',
    };
  }
  const isIn = item.status === 'in_stock';
  return {
    priorityTier: isIn ? 1 : 3,
    availabilityStatus: isIn ? 'IN STOCK' : 'TECHNICAL VERIFICATION REQUIRED',
    confirmedHazmatStock: item.status === 'in_stock' || item.status === 'qty_unverified',
    hazmatStockCode: item.sku,
    erpItemCode: item.sku,
    jachrisCode: '',
    gatesCode: '',
    regularCode: '',
    manufacturer: 'Warehouse Inventory',
    manufacturerPartNumber: item.sku,
    description: item.description || defaultDesc,
    qtyOnHand: item.qtyOnHand ?? null,
    minStock: 2,
    warehouseLocation: item.warehouseLocation || 'Main Warehouse',
    binLocation: item.binLocation || 'Check Bin',
    uom: 'EA',
    pressureRatingPsi: null,
    sourceLabel: 'Warehouse Inventory',
  };
}

function buildCanvasDesignAdapter(params: {
  state: DesignerAssemblyState;
  dataLayer: VersionedDataLayer;
  stockPool: DataLayerStockItem[];
  stockItems: StockItemRecord[];
  evaluation: ReturnType<typeof evaluateAssemblyRules>;
  autoConfig: AutoHoseConfigResult;
  hoseDash: number;
  endASpec: { standard: ThreadStandardKey; dashSize: number; gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'; angle: ComponentGeometryAngle };
  endBSpec: { standard: ThreadStandardKey; dashSize: number; gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'; angle: ComponentGeometryAngle };
  clockingDeg: number;
  abrasionEnvironment: 'STANDARD' | 'HIGH_ABRASION' | 'HIGH_HEAT';
}): HoseAssemblyDesign {
  const {
    state,
    dataLayer,
    stockPool,
    stockItems,
    evaluation,
    autoConfig,
    hoseDash,
    endASpec,
    endBSpec,
    clockingDeg,
    abrasionEnvironment,
  } = params;

  const fallbackHose: DataLayerHose = autoConfig.bestHose || {
    source: 'EXTERNAL',
    sourceDoc: 'Not in data layer',
    effectiveDate: '2026-01-01',
    dataVersion: '1.0',
    id: `ext-hose-${hoseDash}`,
    manufacturer: 'Source Externally',
    series: `-${padDash(hoseDash)}`,
    partNumber: `EXT-HOSE-${padDash(hoseDash)}`,
    standard: 'Verify Hose Spec',
    dashSize: hoseDash,
    idMm: Math.round((hoseDash / 16) * 25.4 * 10) / 10,
    odMm: Math.round(((hoseDash / 16) * 25.4 + 10) * 10) / 10,
    workingPressureBar: state.reportedPressureBar.value || 250,
    burstPressureBar: (state.reportedPressureBar.value || 250) * 4,
    tempMinC: -40,
    tempMaxC: 100,
    minBendRadiusMm: hoseDash * 18,
    fluidCompat: ['hydraulic_oil'],
  };

  const makeFallbackFitting = (
    end: 'A' | 'B',
    spec: typeof endASpec
  ): DataLayerFitting => ({
    source: 'EXTERNAL',
    sourceDoc: 'Verify Manufacturer Catalogue',
    effectiveDate: '2026-01-01',
    dataVersion: '1.0',
    id: `ext-fit-${end}-${spec.standard}-${spec.dashSize}`,
    manufacturerCode:
      end === 'A' ? autoConfig.endA.hoseEndDisplayCode : autoConfig.endB.hoseEndDisplayCode,
    description:
      end === 'A' ? autoConfig.endA.hoseEndDescription : autoConfig.endB.hoseEndDescription,
    hoseDash,
    role: 'hose_end',
    connection: buildConnectionSpecForEnd(spec.standard, spec.dashSize, spec.gender),
    angleDeg: spec.angle === '90°' ? 90 : spec.angle === '45°' ? 45 : 0,
    stemType: 'VERIFY',
    ratedPressureBar: state.reportedPressureBar.value || 250,
    deductionMm: 35,
    straightLengthBehindMm: 45,
  });

  const fA = autoConfig.endA.hoseEndFitting || makeFallbackFitting('A', endASpec);
  const fB = autoConfig.endB.hoseEndFitting || makeFallbackFitting('B', endBSpec);

  const stHose = toStockMatchResult(
    autoConfig.bestHose ? resolveStockItemForHose(fallbackHose, stockPool, stockItems) : null,
    fallbackHose.series
  );
  const stFitA = toStockMatchResult(
    autoConfig.endA.hoseEndFitting ? resolveStockItemForFitting(fA, stockPool, stockItems) : null,
    fA.description
  );
  const stFitB = toStockMatchResult(
    autoConfig.endB.hoseEndFitting ? resolveStockItemForFitting(fB, stockPool, stockItems) : null,
    fB.description
  );

  const barCap = autoConfig.effectiveMaxPressureBar ?? fallbackHose.workingPressureBar;
  const psiCap = Math.round(barCap * 14.5038);
  const oal = state.overallLengthMm.value || 1200;
  const cut = autoConfig.cutLengthMm;

  const mfgHose: ManufacturerHoseSpec = {
    id: fallbackHose.id,
    manufacturer: fallbackHose.manufacturer,
    family: fallbackHose.series,
    partNumber: fallbackHose.partNumber,
    standard: fallbackHose.standard as any,
    constructionType: fallbackHose.standard.includes('4S')
      ? '4-Wire Spiral'
      : fallbackHose.standard.includes('R15')
        ? '6-Wire Spiral'
        : '2-Wire Braid',
    dashSize: `-${padDash(fallbackHose.dashSize)}`,
    idInches: `${(fallbackHose.idMm / 25.4).toFixed(2)}"`,
    idMm: fallbackHose.idMm,
    odMm: fallbackHose.odMm,
    maxWorkingPressureBar: fallbackHose.workingPressureBar,
    maxWorkingPressurePsi: Math.round(fallbackHose.workingPressureBar * 14.5038),
    minBurstPressurePsi: Math.round(fallbackHose.burstPressureBar * 14.5038),
    minTempC: fallbackHose.tempMinC,
    maxTempC: fallbackHose.tempMaxC,
    minBendRadiusMm: fallbackHose.minBendRadiusMm,
    impulseCycles: fallbackHose.impulseRated ? 1000000 : 200000,
    vacuumInHg: 0,
    abrasionCover:
      abrasionEnvironment === 'HIGH_ABRASION'
        ? 'Spiral Guard Recommended'
        : abrasionEnvironment === 'HIGH_HEAT'
          ? 'Firesleeve Recommended'
          : fallbackHose.abrasionCover || 'Standard Cover',
    flameResistantMsha: true,
    nonConductive: false,
    compatibleMedia: ['HYDRAULIC_OIL'],
    compatibleFittingSeries: [fA.stemType],
    ferruleSeries: autoConfig.endA.crimpSpec?.ferruleId ? [autoConfig.endA.crimpSpec.ferruleId] : [],
    skiveRequirement: autoConfig.skiveRequirement.toUpperCase().includes('INTERNAL')
      ? 'INTERNAL & EXTERNAL SKIVE'
      : autoConfig.skiveRequirement.toUpperCase().includes('EXTERNAL')
        ? 'EXTERNAL SKIVE'
        : 'NO-SKIVE',
    sourceReference: fallbackHose.sourceDoc,
    isDemoCatalogue: fallbackHose.source === 'PLACEHOLDER',
  };

  const buildChain = (
    end: 'A' | 'B',
    fit: DataLayerFitting,
    stockMatch: StockMatchResult,
    spec: typeof endASpec,
    autoEnd: AutoHoseConfigResult['endA']
  ): ChainNode[] => {
    const chain: ChainNode[] = [
      {
        id: fit.id,
        end,
        order: 1,
        kind: 'HOSE_FITTING',
        label: fit.description,
        partNumber: fit.manufacturerCode,
        manufacturer: fit.source,
        geometry: spec.angle,
        inputPort: {
          threadStandard: toThreadStandardKey(fit.connection.standard),
          gender:
            fit.connection.gender === 'male'
              ? 'MALE'
              : fit.connection.gender === 'flange'
                ? 'FLANGE_HEAD'
                : 'FEMALE',
          dashSize: `-${padDash(fit.connection.dashSize || hoseDash)}`,
          sealingMethod: fit.connection.sealMethod,
          threadSpec: fit.connection.threadSize,
          confirmed: true,
        },
        outputPort: {
          threadStandard: toThreadStandardKey(fit.connection.standard),
          gender: 'FEMALE',
          dashSize: `-${padDash(hoseDash)}`,
          sealingMethod: fit.connection.sealMethod,
          threadSpec: fit.connection.threadSize,
          confirmed: true,
        },
        maxPressurePsi: Math.round(fit.ratedPressureBar * 14.5038),
        maxPressureBar: fit.ratedPressureBar,
        cutOffMm: fit.deductionMm,
        stockMatch,
      },
    ];

    if (autoEnd.inBetweenSolution) {
      autoEnd.inBetweenSolution.components.forEach((comp, i) => {
        chain.push({
          id: `${fit.id}-adp-${i}`,
          end,
          order: i + 2,
          kind: comp.role === 'JUMP_FITTING' || comp.role === 'SOCKET_REDUCER' ? 'REDUCER' : 'ADAPTER',
          label: comp.name,
          partNumber: comp.partNumber,
          manufacturer: 'Inventory / Catalogue',
          geometry: spec.angle,
          inputPort: {
            threadStandard: spec.standard,
            gender: spec.gender,
            dashSize: `-${padDash(spec.dashSize)}`,
            sealingMethod: comp.sealNote,
            threadSpec: comp.sideAConnection,
            confirmed: true,
          },
          outputPort: {
            threadStandard: toThreadStandardKey(fit.connection.standard),
            gender: fit.connection.gender === 'male' ? 'MALE' : 'FEMALE',
            dashSize: `-${padDash(fit.connection.dashSize || hoseDash)}`,
            sealingMethod: comp.sealNote,
            threadSpec: comp.sideBConnection,
            confirmed: true,
          },
          maxPressurePsi: Math.round(comp.ratedPressureBar * 14.5038),
          maxPressureBar: comp.ratedPressureBar,
          cutOffMm: 0,
          stockMatch: toStockMatchResult(null, comp.name),
        });
      });
    }
    return chain;
  };

  return {
    designId: state.assemblyId,
    createdAtIso: new Date().toISOString(),
    requirements: {
      customerName: state.customerName.value || 'Workshop Job',
      machineModel: state.equipment.value || 'Hydraulic Equipment',
      applicationLocation: state.application.value || 'Pressure Line',
      hydraulicMedium: 'HYDRAULIC_OIL',
      operatingPressure: state.reportedPressureBar.value || 250,
      pressureUnit: 'BAR',
      maxSpikePressure: null,
      operatingTempMinC: -40,
      operatingTempMaxC: state.workingTempC.value || 100,
      hoseLengthValue: oal,
      hoseLengthUnit: 'MM',
      preferredHoseDash: `-${padDash(hoseDash)}`,
      routingBendNote: '',
      minimumClearanceRadiusMm: fallbackHose.minBendRadiusMm,
      abrasionEnvironment:
        abrasionEnvironment === 'HIGH_ABRASION'
          ? 'HIGH_ABRASION_MINING'
          : abrasionEnvironment === 'HIGH_HEAT'
            ? 'HIGH_HEAT_EXHAUST'
            : 'STANDARD',
      highImpulseDuty: state.dutyCycle.value === 'impulse',
      vacuumRequired: false,
      quantity: 1,
      orientationClockingDeg: autoConfig.needsClockingConfirmation ? clockingDeg : undefined,
      plainLanguageInput: state.rawIntakeText,
      endA: {
        standard: endASpec.standard as any,
        threadStandard: endASpec.standard,
        gender: endASpec.gender,
        dashSize: `-${padDash(endASpec.dashSize)}`,
        geometry: endASpec.angle,
        portOrMatingDetail: fA.description,
        adapterRequiredNote: autoConfig.endA.isDirectConnection ? '' : autoConfig.endA.inBetweenSummary,
        portConfirmed: true,
      },
      endB: {
        standard: endBSpec.standard as any,
        threadStandard: endBSpec.standard,
        gender: endBSpec.gender,
        dashSize: `-${padDash(endBSpec.dashSize)}`,
        geometry: endBSpec.angle,
        portOrMatingDetail: fB.description,
        adapterRequiredNote: autoConfig.endB.isDirectConnection ? '' : autoConfig.endB.inBetweenSummary,
        portConfirmed: true,
      },
    },
    selectedHose: mfgHose,
    hoseStockMatch: stHose,
    endAChain: buildChain('A', fA, stFitA, endASpec, autoConfig.endA),
    endBChain: buildChain('B', fB, stFitB, endBSpec, autoConfig.endB),
    endAHoseFitting: makeFittingSpec(fA),
    endBHoseFitting: makeFittingSpec(fB),
    endAFittingStock: stFitA,
    endBFittingStock: stFitB,
    endAFerruleStock: stFitA,
    endBFerruleStock: stFitB,
    crimpEndA: mapCrimp(evaluation.crimpEndA, autoConfig.endA.hoseEndFitting),
    crimpEndB: mapCrimp(evaluation.crimpEndB, autoConfig.endB.hoseEndFitting),
    cutCalculation: {
      overallLengthMm: oal,
      endACutOffMm: autoConfig.endADeductionMm,
      endBCutOffMm: autoConfig.endBDeductionMm,
      cutHoseLengthMm: cut,
      toleranceMm: 3,
      endAOrientationDeg: 0,
      endBOrientationDeg: autoConfig.needsClockingConfirmation ? clockingDeg : 0,
      orientationClockingDeg: autoConfig.needsClockingConfirmation ? clockingDeg : undefined,
    },
    validation: {
      overallOutcome:
        autoConfig.pressureExceeded || evaluation.counts.fail > 0
          ? 'RED'
          : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'
            ? 'GREEN'
            : 'AMBER',
      approvedForWorkshop:
        !autoConfig.pressureExceeded &&
        (evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'),
      effectiveAssemblyMaxPsi: psiCap,
      effectiveAssemblyMaxBar: barCap,
      limitingComponent: evaluation.limitingComponent || `${fallbackHose.partNumber} (${barCap} bar)`,
      blockingReasons: autoConfig.pressureWarning ? [autoConfig.pressureWarning] : [],
      advisoryWarnings: [],
      checks: [],
    },
    bom: [],
    clarificationQuestions: [],
  };
}

export const HoseDesignerWorkspace: React.FC<HoseDesignerWorkspaceProps> = ({
  catalogue = [],
  stockItems = [],
  hazmatStock = [],
  isMainAdmin = false,
  onAddToQuote,
}) => {
  const [activeMode, setActiveMode] = useState<'hose' | 'fitting'>('hose');

  const [dataLayer, setDataLayer] = useState<VersionedDataLayer>(() => loadDataLayerFromStorage());
  const [policy, setPolicy] = useState<DesignerPolicy>(() => {
    if (typeof window === 'undefined') return { approved_combinations_only: true };
    try {
      const raw = window.localStorage.getItem(POLICY_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as DesignerPolicy;
    } catch {
      // ignore
    }
    return { approved_combinations_only: true };
  });

  const [currentRole, setCurrentRole] = useState<UserRole>('Builder');
  const currentActor = ROLE_IDENTITIES[currentRole];

  const [state, dispatch] = useReducer(
    (prev: DesignerAssemblyState, action: DesignerAction) =>
      designerReducer(prev, action, dataLayer, policy, currentActor),
    undefined,
    () => {
      const saved = loadDraftAssemblyState(ROLE_IDENTITIES.Builder);
      const initial = saved || createInitialAssemblyState(ROLE_IDENTITIES.Builder);
      return designerReducer(
        initial,
        { type: 'RECOMPUTE' },
        loadDataLayerFromStorage(),
        { approved_combinations_only: true },
        ROLE_IDENTITIES.Builder
      );
    }
  );

  useEffect(() => {
    saveDataLayerToStorage(dataLayer);
    dispatch({ type: 'RECOMPUTE' });
  }, [dataLayer]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(policy));
    }
    dispatch({ type: 'RECOMPUTE' });
  }, [policy]);

  useEffect(() => {
    saveDraftAssemblyState(state);
  }, [state]);

  const [importedStockReport] = useState<StockImportReport | null>(null);
  const stockPool = useMemo(() => importedStockReport?.items || [], [importedStockReport]);

  const inventoryContext = useMemo<DesignerInventoryContext>(
    () => ({
      stockItems,
      catalogue,
      hazmatStock,
      importedOverrideItems: importedStockReport?.legacyRecords,
    }),
    [stockItems, catalogue, hazmatStock, importedStockReport]
  );

  // Modals & Shared Controls
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [stampedModalOpen, setStampedModalOpen] = useState(false);
  const [gaugeModalOpen, setGaugeModalOpen] = useState(false);
  const [showEngineeringDrawer, setShowEngineeringDrawer] = useState(false);
  const [pressureUnit, setPressureUnit] = useState<'BAR' | 'PSI'>('BAR');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Quick Intake State
  const [intakeInputText, setIntakeInputText] = useState('');
  const [interpreting, setInterpreting] = useState(false);
  const [intakeBanner, setIntakeBanner] = useState<string | null>(null);

  // Mode 1: Workshop Hose Inputs (kept crisp & independent of missing dataLayer hose dash sizes)
  const [hoseDash, setHoseDash] = useState<number>(() => {
    const h = dataLayer.hoses.find((x) => x.id === state.selectedHoseId);
    return h?.dashSize ?? state.endA.portSpec.value?.dashSize ?? 12;
  });
  const [manualHoseId, setManualHoseId] = useState<string | null>(null);
  const [endAAngle, setEndAAngle] = useState<ComponentGeometryAngle>('Straight');
  const [endBAngle, setEndBAngle] = useState<ComponentGeometryAngle>('Straight');
  const [clockingDeg, setClockingDeg] = useState<0 | 90 | 180 | 270>(0);
  const [endARotated180, setEndARotated180] = useState<boolean>(false);
  const [endBRotated180, setEndBRotated180] = useState<boolean>(false);
  const [highImpulseDuty, setHighImpulseDuty] = useState<boolean>(state.dutyCycle.value === 'impulse');
  const [abrasionEnvironment, setAbrasionEnvironment] = useState<'STANDARD' | 'HIGH_ABRASION' | 'HIGH_HEAT'>('STANDARD');

  const endASpec = useMemo(() => {
    const std = toThreadStandardKey(state.endA.portSpec.value?.standard || 'JIC_37');
    const dash = state.endA.portSpec.value?.dashSize || hoseDash;
    const rawGender = state.endA.portSpec.value?.gender;
    const gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' = isFlangeStandard(std)
      ? 'FLANGE_HEAD'
      : rawGender === 'male'
        ? 'MALE'
        : 'FEMALE';
    return { standard: std, dashSize: dash, gender, angle: endAAngle };
  }, [state.endA.portSpec.value, hoseDash, endAAngle]);

  const endBSpec = useMemo(() => {
    const std = toThreadStandardKey(state.endB.portSpec.value?.standard || 'JIC_37');
    const dash = state.endB.portSpec.value?.dashSize || hoseDash;
    const rawGender = state.endB.portSpec.value?.gender;
    const gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' = isFlangeStandard(std)
      ? 'FLANGE_HEAD'
      : rawGender === 'male'
        ? 'MALE'
        : 'FEMALE';
    return { standard: std, dashSize: dash, gender, angle: endBAngle };
  }, [state.endB.portSpec.value, hoseDash, endBAngle]);

  const targetPressureBar = state.reportedPressureBar.value || 250;
  const overallLengthMm = state.overallLengthMm.value || 1200;

  // Deterministic Auto-Configuration for Hose Assembly
  const autoConfig = useMemo(() => {
    return autoConfigureHoseAssembly({
      hoseDash,
      requiredPressureBar: targetPressureBar,
      overallLengthMm,
      highImpulseDuty,
      abrasionEnvironment,
      endA: endASpec,
      endB: endBSpec,
      dataLayer,
      stockPool,
      erpRecords: stockItems,
      inventoryContext,
      manualHoseId,
    });
  }, [
    hoseDash,
    targetPressureBar,
    overallLengthMm,
    highImpulseDuty,
    abrasionEnvironment,
    endASpec,
    endBSpec,
    dataLayer,
    stockPool,
    stockItems,
    inventoryContext,
    manualHoseId,
  ]);

  // Equality-guarded sync so Rules Engine, PDF Export & BOM Excel match the auto-configured build
  useEffect(() => {
    const targetHoseId = autoConfig.bestHose?.id ?? null;
    if (state.selectedHoseId !== targetHoseId) {
      dispatch({ type: 'SELECT_HOSE', hoseId: targetHoseId });
    }

    const fitAId = autoConfig.endA.hoseEndFitting?.id ?? null;
    const adpAIds = autoConfig.endA.adapterLayerFittings.map((f) => f.id);
    const crimpA = autoConfig.endA.crimpSpec;
    if (
      state.endA.hoseEndFittingId !== fitAId ||
      state.endA.selectedDieSet !== (crimpA?.dieSet ?? null) ||
      state.endA.selectedMachine !== (crimpA?.machine ?? null) ||
      state.endA.ferruleId !== (crimpA?.ferruleId ?? null) ||
      JSON.stringify(state.endA.adapterIds) !== JSON.stringify(adpAIds)
    ) {
      dispatch({
        type: 'SET_END_CONFIG',
        end: 'A',
        patch: {
          hoseEndFittingId: fitAId,
          adapterIds: adpAIds,
          ferruleId: crimpA?.ferruleId ?? null,
          selectedDieSet: crimpA?.dieSet ?? null,
          selectedMachine: crimpA?.machine ?? null,
        },
      });
    }

    const fitBId = autoConfig.endB.hoseEndFitting?.id ?? null;
    const adpBIds = autoConfig.endB.adapterLayerFittings.map((f) => f.id);
    const crimpB = autoConfig.endB.crimpSpec;
    const targetClocking = autoConfig.needsClockingConfirmation ? clockingDeg : 0;
    if (
      state.endB.hoseEndFittingId !== fitBId ||
      state.endB.selectedDieSet !== (crimpB?.dieSet ?? null) ||
      state.endB.selectedMachine !== (crimpB?.machine ?? null) ||
      state.endB.ferruleId !== (crimpB?.ferruleId ?? null) ||
      state.endB.orientationDeg !== targetClocking ||
      JSON.stringify(state.endB.adapterIds) !== JSON.stringify(adpBIds)
    ) {
      dispatch({
        type: 'SET_END_CONFIG',
        end: 'B',
        patch: {
          hoseEndFittingId: fitBId,
          adapterIds: adpBIds,
          ferruleId: crimpB?.ferruleId ?? null,
          selectedDieSet: crimpB?.dieSet ?? null,
          selectedMachine: crimpB?.machine ?? null,
          orientationDeg: targetClocking,
        },
      });
    }
  }, [
    autoConfig,
    clockingDeg,
    state.selectedHoseId,
    state.endA.hoseEndFittingId,
    state.endA.selectedDieSet,
    state.endA.selectedMachine,
    state.endA.ferruleId,
    state.endA.adapterIds,
    state.endB.hoseEndFittingId,
    state.endB.selectedDieSet,
    state.endB.selectedMachine,
    state.endB.ferruleId,
    state.endB.orientationDeg,
    state.endB.adapterIds,
  ]);

  // Mode 2: Fitting Combination State
  const [sideA, setSideA] = useState<FittingSideSpec>({
    standard: 'JIC_37',
    dashSize: '12',
    gender: 'MALE',
    geometry: 'Straight',
  });
  const [sideB, setSideB] = useState<FittingSideSpec>({
    standard: 'JIC_37',
    dashSize: '10',
    gender: 'MALE',
    geometry: 'Straight',
  });
  const [fittingPressureBar, setFittingPressureBar] = useState<number>(350);
  const [useCustomChain, setUseCustomChain] = useState<boolean>(false);
  const [customChain, setCustomChain] = useState<FittingComponentItem[]>([]);
  const [showAddFittingForm, setShowAddFittingForm] = useState<boolean>(false);
  const [draftEndA, setDraftEndA] = useState<FittingSideSpec>({
    standard: 'JIC_37',
    dashSize: '12',
    gender: 'FEMALE',
  });
  const [draftEndB, setDraftEndB] = useState<FittingSideSpec>({
    standard: 'JIC_37',
    dashSize: '10',
    gender: 'MALE',
  });
  const [draftGeometry, setDraftGeometry] = useState<ComponentGeometryAngle>('Straight');
  const [draftPartNumber, setDraftPartNumber] = useState<string>('');

  const autoFittingSolution: FittingCombinationSolution = useMemo(() => {
    return solveFittingCombination(sideA, sideB, inventoryContext, fittingPressureBar);
  }, [sideA, sideB, inventoryContext, fittingPressureBar]);

  const customChainEval: CustomFittingChainEvaluation | null = useMemo(() => {
    if (!useCustomChain) return null;
    return evaluateCustomFittingChain(sideA, sideB, customChain, inventoryContext, fittingPressureBar);
  }, [useCustomChain, sideA, sideB, customChain, inventoryContext, fittingPressureBar]);

  const fittingSolution: FittingCombinationSolution = customChainEval
    ? customChainEval.solution
    : autoFittingSolution;

  const flipGender = (g: FittingSideSpec['gender']): FittingSideSpec['gender'] => {
    if (g === 'MALE') return 'FEMALE';
    if (g === 'FEMALE') return 'MALE';
    return 'FLANGE_HEAD';
  };

  const primeDraftFromChainTail = (items: FittingComponentItem[], baseSideA: FittingSideSpec) => {
    const tailSpec: FittingSideSpec =
      items.length > 0 && items[items.length - 1].sideBSpec
        ? items[items.length - 1].sideBSpec!
        : baseSideA;
    const nextIn: FittingSideSpec = {
      standard: tailSpec.standard,
      dashSize: tailSpec.dashSize,
      gender: isFlangeStandard(tailSpec.standard) ? 'FLANGE_HEAD' : flipGender(tailSpec.gender),
    };
    setDraftEndA(nextIn);
    setDraftEndB({
      standard: nextIn.standard,
      dashSize: nextIn.dashSize,
      gender: isFlangeStandard(nextIn.standard) ? 'FLANGE_HEAD' : flipGender(nextIn.gender),
    });
    setDraftGeometry('Straight');
    setDraftPartNumber('');
  };

  const handleLoadAutoIntoCustom = () => {
    const seeded = seedCustomChainFromSolution(autoFittingSolution, sideA, sideB);
    setCustomChain(seeded);
    setUseCustomChain(true);
    primeDraftFromChainTail(seeded, sideA);
  };

  const handleAddCustomFitting = (
    end1: FittingSideSpec,
    end2: FittingSideSpec,
    geometry: ComponentGeometryAngle,
    partNumber?: string,
    labelHint?: string
  ) => {
    const item = createConnectingFitting(end1, end2, inventoryContext, {
      geometry,
      partNumber,
      labelHint,
    });
    setCustomChain((prev) => {
      const next = [...prev, item];
      primeDraftFromChainTail(next, sideA);
      return next;
    });
    setUseCustomChain(true);
  };

  const handleQuickAddBlock = (kind: 'REDUCER' | 'CONVERTER' | 'NIPPLE' | 'UNION' | 'ELBOW90' | 'ELBOW45' | 'BULKHEAD' | 'FLANGE' | 'GREASE_NIPPLE') => {
    const tailSpec: FittingSideSpec =
      customChain.length > 0 && customChain[customChain.length - 1].sideBSpec
        ? customChain[customChain.length - 1].sideBSpec!
        : sideA;
    const inStd = tailSpec.standard;
    const inDash = tailSpec.dashSize;
    const inGender: FittingSideSpec['gender'] = isFlangeStandard(inStd) ? 'FLANGE_HEAD' : flipGender(tailSpec.gender);

    if (kind === 'REDUCER') {
      const nextDashNum = Math.max(4, cleanDashNum(inDash) - 4);
      handleAddCustomFitting(
        { standard: inStd, dashSize: inDash, gender: inGender },
        { standard: inStd, dashSize: padDash(nextDashNum), gender: isFlangeStandard(inStd) ? 'FLANGE_HEAD' : 'MALE' },
        'Straight',
        undefined,
        'Reducer'
      );
    } else if (kind === 'CONVERTER') {
      handleAddCustomFitting(
        { standard: inStd, dashSize: inDash, gender: inGender },
        { standard: sideB.standard, dashSize: inDash, gender: isFlangeStandard(sideB.standard) ? 'FLANGE_HEAD' : flipGender(sideB.gender) },
        'Straight',
        undefined,
        'Adapter'
      );
    } else if (kind === 'NIPPLE') {
      const std = isFlangeStandard(inStd) ? 'JIC_37' : inStd;
      handleAddCustomFitting(
        { standard: std, dashSize: inDash, gender: 'MALE' },
        { standard: std, dashSize: inDash, gender: 'MALE' },
        'Straight',
        undefined,
        'Hex Nipple'
      );
    } else if (kind === 'UNION') {
      const std = isFlangeStandard(inStd) ? 'JIC_37' : inStd;
      handleAddCustomFitting(
        { standard: std, dashSize: inDash, gender: 'FEMALE' },
        { standard: std, dashSize: inDash, gender: 'FEMALE' },
        'Straight',
        undefined,
        'Swivel Union'
      );
    } else if (kind === 'ELBOW90' || kind === 'ELBOW45') {
      handleAddCustomFitting(
        { standard: inStd, dashSize: inDash, gender: inGender },
        { standard: inStd, dashSize: inDash, gender: isFlangeStandard(inStd) ? 'FLANGE_HEAD' : flipGender(inGender) },
        kind === 'ELBOW90' ? '90°' : '45°',
        undefined,
        kind === 'ELBOW90' ? '90° Elbow' : '45° Elbow'
      );
    } else if (kind === 'BULKHEAD') {
      handleAddCustomFitting(
        { standard: inStd, dashSize: inDash, gender: inGender },
        { standard: inStd, dashSize: inDash, gender: isFlangeStandard(inStd) ? 'FLANGE_HEAD' : 'MALE' },
        'Bulkhead',
        undefined,
        'Bulkhead'
      );
    } else if (kind === 'GREASE_NIPPLE') {
      const gnDash = cleanDashNum(inDash) <= 8 ? inDash : '04';
      handleAddCustomFitting(
        { standard: 'GREASE_NIPPLE', dashSize: gnDash, gender: 'MALE' },
        { standard: 'GREASE_NIPPLE', dashSize: gnDash, gender: 'MALE' },
        'Straight',
        undefined,
        'Grease Nipple'
      );
    } else {
      const flStd: ThreadStandardKey = inStd === 'SAE_FLANGE_61' ? 'SAE_FLANGE_61' : 'SAE_FLANGE_62';
      handleAddCustomFitting(
        { standard: flStd, dashSize: inDash, gender: 'FLANGE_HEAD' },
        { standard: flStd, dashSize: inDash, gender: 'FLANGE_HEAD' },
        'Straight',
        undefined,
        'Flange Kit'
      );
    }
  };

  const handleMoveChainItem = (index: number, delta: -1 | 1) => {
    setCustomChain((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleRemoveChainItem = (index: number) => {
    setCustomChain((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateChainItemAngle = (index: number, geometry: ComponentGeometryAngle) => {
    setCustomChain((prev) =>
      prev.map((item, i) => {
        if (i !== index || !item.sideASpec || !item.sideBSpec) return item;
        return createConnectingFitting(item.sideASpec, item.sideBSpec, inventoryContext, {
          id: item.id,
          geometry,
        });
      })
    );
  };

  const handleToggleChainItemRotate180 = (index: number) => {
    setCustomChain((prev) =>
      prev.map((item, i) => {
        if (i !== index || !item.sideASpec || !item.sideBSpec) return item;
        const nextRotated = !(item.sideASpec.rotated180 || item.sideBSpec.rotated180);
        return createConnectingFitting(
          { ...item.sideASpec, rotated180: nextRotated },
          { ...item.sideBSpec, rotated180: nextRotated },
          inventoryContext,
          {
            id: item.id,
            geometry: item.geometry || 'Straight',
          }
        );
      })
    );
  };

  const evaluation = useMemo(
    () => state.evaluation || evaluateAssemblyRules(state, dataLayer, policy, currentRole),
    [state, dataLayer, policy, currentRole]
  );

  const canvasDesign = useMemo(
    () =>
      buildCanvasDesignAdapter({
        state,
        dataLayer,
        stockPool,
        stockItems,
        evaluation,
        autoConfig,
        hoseDash,
        endASpec,
        endBSpec,
        clockingDeg,
        abrasionEnvironment,
      }),
    [state, dataLayer, stockPool, stockItems, evaluation, autoConfig, hoseDash, endASpec, endBSpec, clockingDeg, abrasionEnvironment]
  );

  const schematicSvgRef = useRef<SVGSVGElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const availableHosesForDash = useMemo(
    () => dataLayer.hoses.filter((h) => !h.retired && h.dashSize === hoseDash),
    [dataLayer.hoses, hoseDash]
  );

  const handleRunQuickFill = async (promptText: string) => {
    if (!promptText.trim()) return;
    setInterpreting(true);
    setIntakeBanner(null);
    try {
      const res = await interpretIntakeViaGemini({ description: promptText });
      const ext = res.extraction;
      dispatch({ type: 'APPLY_INTAKE_EXTRACTION', extraction: ext });

      if (ext.hoseSize.value) {
        const parsedDash = cleanDashNum(ext.hoseSize.value);
        setHoseDash(parsedDash);
        setManualHoseId(null);
      }
      if (ext.endA.value) {
        const stdA = ext.endA.value.standard ? toThreadStandardKey(ext.endA.value.standard) : endASpec.standard;
        const dashA = ext.endA.value.dashSize || cleanDashNum(ext.hoseSize.value || String(hoseDash));
        const genA = isFlangeStandard(stdA)
          ? 'FLANGE_HEAD'
          : ext.endA.value.gender === 'male'
            ? 'MALE'
            : 'FEMALE';
        dispatch({
          type: 'SET_PORT_SPEC',
          end: 'A',
          spec: buildConnectionSpecForEnd(stdA, dashA, genA),
          provenance: 'ai_inferred',
        });
      }
      if (ext.endB.value) {
        const stdB = ext.endB.value.standard ? toThreadStandardKey(ext.endB.value.standard) : endBSpec.standard;
        const dashB = ext.endB.value.dashSize || cleanDashNum(ext.hoseSize.value || String(hoseDash));
        const genB = isFlangeStandard(stdB)
          ? 'FLANGE_HEAD'
          : ext.endB.value.gender === 'male'
            ? 'MALE'
            : 'FEMALE';
        dispatch({
          type: 'SET_PORT_SPEC',
          end: 'B',
          spec: buildConnectionSpecForEnd(stdB, dashB, genB),
          provenance: 'ai_inferred',
        });
      }

      const lower = promptText.toLowerCase();
      if (lower.includes('90')) {
        setEndB(lower.includes('both') ? '90°' : endAAngle, '90°');
      } else if (lower.includes('45')) {
        setEndBAngle('45°');
      }
      if (lower.includes('breaker') || lower.includes('hammer') || lower.includes('impulse') || lower.includes('spike')) {
        setHighImpulseDuty(true);
        dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: 'impulse', provenance: 'ai_inferred' });
      }
      if (lower.includes('rub') || lower.includes('abrasion') || lower.includes('mining')) {
        setAbrasionEnvironment('HIGH_ABRASION');
      } else if (lower.includes('heat') || lower.includes('exhaust') || lower.includes('turbo')) {
        setAbrasionEnvironment('HIGH_HEAT');
      }

      setIntakeBanner(
        `Applied from description: ${ext.equipment.value || 'Hydraulic Line'} · ${ext.hoseSize.value ? `-${cleanDashNum(ext.hoseSize.value)}` : `-${padDash(hoseDash)}`} · ${ext.reportedPressure.value?.value ?? targetPressureBar} ${ext.reportedPressure.value?.unit ?? 'bar'}`
      );
    } catch (err: any) {
      setIntakeBanner(`Quick-fill notice: ${err.message || 'Parsed available fields'}`);
    } finally {
      setInterpreting(false);
    }
  };

  function setEndB(aAngle: ComponentGeometryAngle, bAngle: ComponentGeometryAngle) {
    setEndAAngle(aAngle);
    setEndBAngle(bAngle);
  }

  const handleApplyHosePreset = (preset: (typeof QUICK_HOSE_PRESETS)[0]) => {
    setIntakeInputText(preset.desc);
    const dNum = cleanDashNum(preset.dash);
    const defaultGender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' = isFlangeStandard(preset.std) ? 'FLANGE_HEAD' : 'FEMALE';

    setHoseDash(dNum);
    setManualHoseId(null);
    setEndAAngle(preset.endAGeo);
    setEndBAngle(preset.endBGeo);
    setHighImpulseDuty(preset.highImpulse);
    setAbrasionEnvironment(preset.env);

    dispatch({
      type: 'SET_PORT_SPEC',
      end: 'A',
      spec: buildConnectionSpecForEnd(preset.std, dNum, defaultGender),
      provenance: 'tech_confirmed',
    });
    dispatch({
      type: 'SET_PORT_SPEC',
      end: 'B',
      spec: buildConnectionSpecForEnd(preset.std, dNum, defaultGender),
      provenance: 'tech_confirmed',
    });
    dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'reportedPressureBar', value: preset.pressureBar, provenance: 'customer_stated' });
    dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'overallLengthMm', value: preset.lenMm, provenance: 'customer_stated' });
    dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: preset.highImpulse ? 'impulse' : 'steady', provenance: 'tech_confirmed' });
  };

  const handleApplyFittingPreset = (p: (typeof QUICK_FITTING_PRESETS)[0]) => {
    setSideA(p.sideA);
    setSideB(p.sideB);
    setFittingPressureBar(p.pressureBar);
    if ('buildThreePiece' in p && p.buildThreePiece) {
      const f1 = createConnectingFitting(
        { standard: 'NPT', dashSize: '16', gender: 'MALE' },
        { standard: 'NPT', dashSize: '12', gender: 'FEMALE' },
        inventoryContext,
        { labelHint: 'Stage 1 Reducer' }
      );
      const f2 = createConnectingFitting(
        { standard: 'NPT', dashSize: '12', gender: 'MALE' },
        { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
        inventoryContext,
        { labelHint: 'Stage 2 Adapter' }
      );
      const f3 = createConnectingFitting(
        { standard: 'JIC_37', dashSize: '12', gender: 'FEMALE' },
        { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
        inventoryContext,
        { geometry: '90°', labelHint: 'Stage 3 90° Elbow' }
      );
      setCustomChain([f1, f2, f3]);
      setUseCustomChain(true);
      setShowAddFittingForm(true);
      primeDraftFromChainTail([f1, f2, f3], p.sideA);
    } else {
      setUseCustomChain(false);
      setCustomChain([]);
      setShowAddFittingForm(false);
    }
  };

  const handleSameAsEndA = () => {
    dispatch({
      type: 'SET_PORT_SPEC',
      end: 'B',
      spec: buildConnectionSpecForEnd(endASpec.standard, endASpec.dashSize, endASpec.gender),
      provenance: state.endA.portSpec.provenance,
    });
    setEndBAngle(endAAngle);
  };

  const handleExportBomExcel = async () => {
    setExporting(true);
    setExportNotice(null);
    try {
      await exportWorkbenchBomToExcel(state, evaluation, dataLayer, stockPool, stockItems);
    } catch (e: any) {
      setExportNotice(`BOM export failed: ${e.message}`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    setExportNotice(null);
    try {
      await exportWorkbenchReportToPdf(state, evaluation, dataLayer, stockPool, stockItems, schematicSvgRef.current);
    } catch (e: any) {
      setExportNotice(`PDF export failed: ${e.message}`);
    } finally {
      setExporting(false);
    }
  };

  const hosePressureDisplay =
    pressureUnit === 'BAR'
      ? targetPressureBar
      : Math.round(targetPressureBar * 14.5038);

  const fittingPressureDisplay =
    pressureUnit === 'BAR'
      ? fittingPressureBar
      : Math.round(fittingPressureBar * 14.5038);

  const sampleModeActive = isUsingSampleData(dataLayer);

  const hoseHasSafetyStop = autoConfig.pressureExceeded || evaluation.counts.fail > 0;
  const hoseMissingCrimp = !autoConfig.endA.crimpSpec || !autoConfig.endB.crimpSpec;
  const hoseNeedsAdapter = !autoConfig.endA.isDirectConnection || !autoConfig.endB.isDirectConnection;
  const hoseHasWarning =
    !hoseHasSafetyStop &&
    (evaluation.counts.pending > 0 || hoseMissingCrimp || hoseNeedsAdapter || autoConfig.needsClockingConfirmation);

  const fittingHasSafetyStop = fittingSolution.verdict === 'RED' || !fittingSolution.pressureSufficient;
  const fittingHasWarning =
    !fittingHasSafetyStop && (fittingSolution.verdict === 'AMBER' || Boolean(fittingSolution.lookalikeWarning));

  const nonPassChecks = useMemo(
    () => evaluation.checks.filter((c) => c.status !== 'Pass'),
    [evaluation.checks]
  );

  return (
    <div className="space-y-5 text-text pb-16 min-w-0">
      {/* ===================================================================== */}
      {/* 1. TOP HEADER & MODE SWITCHER                                         */}
      {/* ===================================================================== */}
      <div className="p-4 rounded-lg bg-surface-1 border border-line flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl font-display font-semibold tracking-tight text-text flex items-center gap-2">
              <Wrench className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
              Workbench
            </h1>
            <span className="text-xs text-text-muted sm:border-l sm:border-line sm:pl-3">
              Hydraulic Hose &amp; Fitting Pathfinder
            </span>
            {sampleModeActive && stockItems.length === 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-700 dark:text-amber-300 sm:border-l sm:border-line sm:pl-3">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Sample Data Active (Verify Manufacturer Charts)
              </span>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-0 border border-line w-full sm:w-auto"
          role="group"
          aria-label="Workbench design mode"
        >
          <button
            type="button"
            aria-pressed={activeMode === 'hose'}
            onClick={() => setActiveMode('hose')}
            className={`flex-1 sm:flex-initial px-4 py-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer transition-colors border ${
              activeMode === 'hose'
                ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600/70 dark:border-brand-400/70 text-brand-700 dark:text-brand-300'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            Hose Assembly
          </button>
          <button
            type="button"
            aria-pressed={activeMode === 'fitting'}
            onClick={() => setActiveMode('fitting')}
            className={`flex-1 sm:flex-initial px-4 py-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer transition-colors border ${
              activeMode === 'fitting'
                ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600/70 dark:border-brand-400/70 text-brand-700 dark:text-brand-300'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            Fitting Combination
          </button>
        </div>

        {/* Utility & Export Actions (single primary CTA: PDF Report) */}
        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          <button
            type="button"
            onClick={() => setStampedModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs font-medium text-text cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
            S.T.A.M.P.E.D.
          </button>
          <button
            type="button"
            onClick={() => setGaugeModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs font-medium text-text cursor-pointer transition-colors"
          >
            <Ruler className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Thread Gauge
          </button>
          {(stockItems.length === 0 || isMainAdmin) && (
            <button
              type="button"
              onClick={() => setAdminModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs font-medium text-text cursor-pointer transition-colors"
            >
              <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Stock &amp; Data
            </button>
          )}
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportBomExcel}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line disabled:opacity-60 text-xs font-semibold text-text cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            BOM Excel
          </button>
          {onAddToQuote && (
            <button
              type="button"
              onClick={() => {
                if (activeMode === 'hose') {
                  onAddToQuote(
                    autoConfig.bomRows.map((row) => {
                      const numMatch = row.qtyDisplay.match(/[\d.]+/);
                      const parsedQty = numMatch ? Number(numMatch[0]) : 1;
                      const unit = row.qtyDisplay.toLowerCase().includes('m') ? 'M' : 'EA';
                      return {
                        source: 'workbench',
                        itemCode: row.partNumber || row.role,
                        partNumber: row.partNumber || '',
                        supplierCode: '',
                        brand: '',
                        category: row.role,
                        description: row.description,
                        qty: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1,
                        unit,
                        unitPrice: null,
                        notes: row.stockLabel,
                      };
                    }),
                  );
                } else {
                  onAddToQuote(
                    fittingSolution.components.map((c) => ({
                      source: 'workbench',
                      itemCode: c.partNumber || c.id,
                      partNumber: c.partNumber || '',
                      supplierCode: c.hazmatCode || c.supplierCode || '',
                      brand: '',
                      category: 'Hydraulic Adapter',
                      description: c.name || c.description,
                      qty: 1,
                      unit: 'EA',
                      unitPrice: null,
                      notes: c.sealNote || c.stockStatusLabel,
                    })),
                  );
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-brand-600/40 dark:border-brand-500/40 text-xs font-semibold text-brand-700 dark:text-brand-300 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              + Quote
            </button>
          )}
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF Report
          </button>
        </div>
      </div>

      {exportNotice && (
        <div role="alert" className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/75 border-2 border-red-500 text-xs text-red-900 dark:text-red-100 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. LOUD COMPATIBILITY & SAFETY WARNING BANNER (ONLY WHEN PRESENT)     */}
      {/* ===================================================================== */}
      {activeMode === 'hose' && (hoseHasSafetyStop || hoseHasWarning) && (
        <div
          role="alert"
          className={`p-4 rounded-lg border-2 flex items-start gap-3.5 ${
            hoseHasSafetyStop
              ? 'bg-red-50 dark:bg-red-950/85 border-red-500 text-red-950 dark:text-red-50'
              : 'bg-amber-50 dark:bg-amber-950/75 border-amber-500 dark:border-amber-400 text-amber-950 dark:text-amber-50'
          }`}
        >
          {hoseHasSafetyStop ? (
            <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider ${
                  hoseHasSafetyStop ? 'bg-red-600 text-white' : 'bg-amber-400 text-stone-950'
                }`}
              >
                {hoseHasSafetyStop ? 'SAFETY STOP' : 'COMPATIBILITY ALERT'}
              </span>
              <h2 className="text-sm sm:text-base font-bold">
                {autoConfig.pressureExceeded
                  ? 'Operating Pressure Exceeds Hose or Fitting Rating'
                  : evaluation.counts.fail > 0
                    ? 'Interface Mismatch or Approval Hold — Do Not Fabricate'
                    : hoseMissingCrimp
                      ? 'Unverified Crimp Spec — Confirm Die Set & Crimp OD Before Crimping'
                      : 'Configuration Requires Workshop Verification'}
              </h2>
            </div>
            <p className="text-xs sm:text-sm opacity-95">
              {autoConfig.pressureWarning || evaluation.nextRequiredAction}
            </p>
            {(hoseNeedsAdapter || autoConfig.needsClockingConfirmation) && !hoseHasSafetyStop && (
              <p className="text-xs font-mono opacity-90 pt-0.5">
                {hoseNeedsAdapter ? `Adapters required: ${autoConfig.endA.inBetweenSummary} / ${autoConfig.endB.inBetweenSummary}` : ''}
                {hoseNeedsAdapter && autoConfig.needsClockingConfirmation ? ' · ' : ''}
                {autoConfig.needsClockingConfirmation ? `Dual angled ends require ${clockingDeg}° clocking verification.` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {activeMode === 'fitting' && (fittingHasSafetyStop || fittingHasWarning) && (
        <div
          role="alert"
          className={`p-4 rounded-lg border-2 flex items-start gap-3.5 ${
            fittingHasSafetyStop
              ? 'bg-red-50 dark:bg-red-950/85 border-red-500 text-red-950 dark:text-red-50'
              : 'bg-amber-50 dark:bg-amber-950/75 border-amber-500 dark:border-amber-400 text-amber-950 dark:text-amber-50'
          }`}
        >
          {fittingHasSafetyStop ? (
            <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider ${
                  fittingHasSafetyStop ? 'bg-red-600 text-white' : 'bg-amber-400 text-stone-950'
                }`}
              >
                {fittingHasSafetyStop ? 'SAFETY STOP' : 'PHYSICAL VERIFICATION ALERT'}
              </span>
              <h2 className="text-sm sm:text-base font-bold">{fittingSolution.headline}</h2>
            </div>
            <p className="text-xs sm:text-sm opacity-95">{fittingSolution.summaryExplanation}</p>
            {!fittingSolution.pressureSufficient && fittingSolution.pressureWarning && (
              <p className="text-xs font-semibold text-red-800 dark:text-red-200 pt-0.5">
                Pressure Exceeded: {fittingSolution.pressureWarning}
              </p>
            )}
            {fittingSolution.lookalikeWarning && (
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 pt-0.5">
                Look-Alike Check: {fittingSolution.lookalikeWarning}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. MODE 1: HOSE ASSEMBLY — 3 CLEAR ZONES                              */}
      {/* ===================================================================== */}
      {activeMode === 'hose' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
          {/* LEFT ZONE: Parts & Options */}
          <aside aria-label="Hose assembly parts and options" className="lg:col-span-5 xl:col-span-3 min-w-0 space-y-4">
            {/* Quick Intake & Presets */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="quick-intake-input"
                  className="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                  Quick Fill from Description
                </label>
                <div className="flex flex-col sm:flex-row xl:flex-col gap-2">
                  <input
                    id="quick-intake-input"
                    type="text"
                    value={intakeInputText}
                    onChange={(e) => setIntakeInputText(e.target.value)}
                    placeholder="e.g. 5000 PSI, -12 JIC straight to 90°, 1500mm"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-xs text-text placeholder:text-text-muted"
                  />
                  <button
                    type="button"
                    disabled={interpreting || !intakeInputText.trim()}
                    onClick={() => handleRunQuickFill(intakeInputText)}
                    className="px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line disabled:opacity-50 text-brand-700 dark:text-brand-300 text-xs font-semibold cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {interpreting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Quick Fill
                  </button>
                </div>
                {intakeBanner && (
                  <div className="text-xs text-brand-700 dark:text-brand-300 font-mono bg-surface-0 p-2 rounded-md border border-line">
                    {intakeBanner}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-line space-y-1.5">
                <span className="block text-xs font-medium text-text-muted">Workshop Presets</span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_HOSE_PRESETS.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleApplyHosePreset(p)}
                      className="px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs text-text-muted hover:text-text cursor-pointer transition-colors text-left"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Parts & Options Form Card */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-5">
              {/* END A */}
              <div className="flex items-center justify-between border-b border-line pb-2.5">
                <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  1. End A Fitting
                </h2>
                <span className="text-xs font-mono text-text-muted">First End</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2 space-y-1">
                  <label htmlFor="end-a-standard" className="block text-text-muted font-medium">Thread / Flange Standard</label>
                  <select
                    id="end-a-standard"
                    value={endASpec.standard}
                    onChange={(e) => {
                      const newStd = e.target.value as ThreadStandardKey;
                      const newGender = isFlangeStandard(newStd)
                        ? 'FLANGE_HEAD'
                        : endASpec.gender === 'FLANGE_HEAD'
                          ? 'FEMALE'
                          : endASpec.gender;
                      dispatch({
                        type: 'SET_PORT_SPEC',
                        end: 'A',
                        spec: buildConnectionSpecForEnd(newStd, endASpec.dashSize, newGender),
                        provenance: 'tech_confirmed',
                      });
                    }}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                  >
                    {COMMON_STANDARDS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="end-a-dash" className="block text-text-muted font-medium">End Dash Size</label>
                  <select
                    id="end-a-dash"
                    value={padDash(endASpec.dashSize)}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_PORT_SPEC',
                        end: 'A',
                        spec: buildConnectionSpecForEnd(endASpec.standard, cleanDashNum(e.target.value), endASpec.gender),
                        provenance: 'tech_confirmed',
                      })
                    }
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono"
                  >
                    {DASH_SIZE_OPTIONS.map((d) => (
                      <option key={d} value={d}>-{d}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="end-a-gender" className="block text-text-muted font-medium">Gender</label>
                  {isFlangeStandard(endASpec.standard) ? (
                    <div id="end-a-gender" className="w-full min-h-[44px] sm:min-h-0 flex items-center px-3 py-2 rounded-md bg-surface-2 border border-line text-brand-700 dark:text-brand-300 font-medium">
                      Flange Head (4-Bolt)
                    </div>
                  ) : (
                    <select
                      id="end-a-gender"
                      value={endASpec.gender}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_PORT_SPEC',
                          end: 'A',
                          spec: buildConnectionSpecForEnd(
                            endASpec.standard,
                            endASpec.dashSize,
                            e.target.value as 'MALE' | 'FEMALE'
                          ),
                          provenance: 'tech_confirmed',
                        })
                      }
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                    >
                      <option value="FEMALE">Female Swivel</option>
                      <option value="MALE">Male Rigid</option>
                    </select>
                  )}
                </div>

                <div className="col-span-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-text-muted font-medium">Elbow Angle</span>
                    <button
                      type="button"
                      aria-pressed={endARotated180}
                      aria-label="Rotate entire End A side and fittings 180 degrees"
                      onClick={() => setEndARotated180((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                        endARotated180
                          ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                          : 'bg-surface-2 border-line text-text-muted hover:text-text'
                      }`}
                    >
                      <RotateCw className="w-3 h-3" />
                      Rotate 180°
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="End A elbow angle">
                    {(['Straight', '45°', '90°'] as ComponentGeometryAngle[]).map((ang) => (
                      <button
                        key={ang}
                        type="button"
                        aria-pressed={endAAngle === ang}
                        onClick={() => setEndAAngle(ang)}
                        className={`py-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                          endAAngle === ang
                            ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                            : 'bg-surface-2 border-line text-text-muted hover:text-text'
                        }`}
                      >
                        {ang}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* END B */}
              <div className="flex items-center justify-between border-t border-b border-line py-2.5">
                <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  2. End B Fitting
                </h2>
                <button
                  type="button"
                  onClick={handleSameAsEndA}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs text-brand-700 dark:text-brand-300 cursor-pointer transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  Same as End A
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2 space-y-1">
                  <label htmlFor="end-b-standard" className="block text-text-muted font-medium">Thread / Flange Standard</label>
                  <select
                    id="end-b-standard"
                    value={endBSpec.standard}
                    onChange={(e) => {
                      const newStd = e.target.value as ThreadStandardKey;
                      const newGender = isFlangeStandard(newStd)
                        ? 'FLANGE_HEAD'
                        : endBSpec.gender === 'FLANGE_HEAD'
                          ? 'FEMALE'
                          : endBSpec.gender;
                      dispatch({
                        type: 'SET_PORT_SPEC',
                        end: 'B',
                        spec: buildConnectionSpecForEnd(newStd, endBSpec.dashSize, newGender),
                        provenance: 'tech_confirmed',
                      });
                    }}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                  >
                    {COMMON_STANDARDS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="end-b-dash" className="block text-text-muted font-medium">End Dash Size</label>
                  <select
                    id="end-b-dash"
                    value={padDash(endBSpec.dashSize)}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_PORT_SPEC',
                        end: 'B',
                        spec: buildConnectionSpecForEnd(endBSpec.standard, cleanDashNum(e.target.value), endBSpec.gender),
                        provenance: 'tech_confirmed',
                      })
                    }
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono"
                  >
                    {DASH_SIZE_OPTIONS.map((d) => (
                      <option key={d} value={d}>-{d}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="end-b-gender" className="block text-text-muted font-medium">Gender</label>
                  {isFlangeStandard(endBSpec.standard) ? (
                    <div id="end-b-gender" className="w-full min-h-[44px] sm:min-h-0 flex items-center px-3 py-2 rounded-md bg-surface-2 border border-line text-emerald-700 dark:text-emerald-300 font-medium">
                      Flange Head (4-Bolt)
                    </div>
                  ) : (
                    <select
                      id="end-b-gender"
                      value={endBSpec.gender}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_PORT_SPEC',
                          end: 'B',
                          spec: buildConnectionSpecForEnd(
                            endBSpec.standard,
                            endBSpec.dashSize,
                            e.target.value as 'MALE' | 'FEMALE'
                          ),
                          provenance: 'tech_confirmed',
                        })
                      }
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                    >
                      <option value="FEMALE">Female Swivel</option>
                      <option value="MALE">Male Rigid</option>
                    </select>
                  )}
                </div>

                <div className="col-span-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-text-muted font-medium">Elbow Angle</span>
                    <button
                      type="button"
                      aria-pressed={endBRotated180}
                      aria-label="Rotate entire End B side and fittings 180 degrees"
                      onClick={() => setEndBRotated180((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                        endBRotated180
                          ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                          : 'bg-surface-2 border-line text-text-muted hover:text-text'
                      }`}
                    >
                      <RotateCw className="w-3 h-3" />
                      Rotate 180°
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="End B elbow angle">
                    {(['Straight', '45°', '90°'] as ComponentGeometryAngle[]).map((ang) => (
                      <button
                        key={ang}
                        type="button"
                        aria-pressed={endBAngle === ang}
                        onClick={() => setEndBAngle(ang)}
                        className={`py-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                          endBAngle === ang
                            ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                            : 'bg-surface-2 border-line text-text-muted hover:text-text'
                        }`}
                      >
                        {ang}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Conditional Elbow Clocking Selector */}
              {autoConfig.needsClockingConfirmation && (
                <div className="p-3.5 rounded-lg bg-surface-0 border border-amber-400 dark:border-amber-500/70 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <RotateCw className="w-3.5 h-3.5" />
                      Elbow Orientation / Clocking
                    </span>
                    <span className="font-mono text-text font-bold tabular-nums">{clockingDeg}° CW</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Clocking angle degrees">
                    {([0, 90, 180, 270] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        aria-pressed={clockingDeg === deg}
                        onClick={() => setClockingDeg(deg)}
                        className={`py-1.5 min-h-[40px] sm:min-h-0 rounded-md font-mono text-xs font-bold cursor-pointer border transition-colors ${
                          clockingDeg === deg
                            ? 'bg-amber-500/20 dark:bg-amber-600/30 border-amber-600 dark:border-amber-400 text-amber-900 dark:text-amber-200'
                            : 'bg-surface-2 border-line text-text-muted hover:text-text'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">
                    Sight through End A pointing away (6 o&apos;clock) and rotate End B clockwise to prevent twist stress.
                  </p>
                </div>
              )}

              {/* 3. HOSE BODY, PRESSURE & DUTY */}
              <div className="border-t border-line pt-4 space-y-4">
                <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  3. Hose, Pressure &amp; Duty
                </h2>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label htmlFor="hose-dash-select" className="block text-text-muted font-medium">Hose Dash Size</label>
                    <select
                      id="hose-dash-select"
                      value={hoseDash}
                      onChange={(e) => {
                        setHoseDash(parseInt(e.target.value, 10));
                        setManualHoseId(null);
                      }}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono"
                    >
                      {[4, 6, 8, 10, 12, 16, 20, 24, 32].map((d) => (
                        <option key={d} value={d}>-{padDash(d)} ({(d / 16).toFixed(2).replace(/\.00$/, '')}&quot;)</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label htmlFor="hose-working-pressure" className="text-text-muted font-medium">Working Pressure</label>
                      <div className="flex text-xs rounded-md bg-surface-0 border border-line" role="group" aria-label="Pressure unit">
                        <button
                          type="button"
                          aria-pressed={pressureUnit === 'BAR'}
                          onClick={() => setPressureUnit('BAR')}
                          className={`px-2 py-0.5 rounded-md cursor-pointer ${pressureUnit === 'BAR' ? 'bg-brand-600/15 dark:bg-brand-600/25 text-brand-700 dark:text-brand-300 font-semibold' : 'text-text-muted hover:text-text'}`}
                        >
                          BAR
                        </button>
                        <button
                          type="button"
                          aria-pressed={pressureUnit === 'PSI'}
                          onClick={() => setPressureUnit('PSI')}
                          className={`px-2 py-0.5 rounded-md cursor-pointer ${pressureUnit === 'PSI' ? 'bg-brand-600/15 dark:bg-brand-600/25 text-brand-700 dark:text-brand-300 font-semibold' : 'text-text-muted hover:text-text'}`}
                        >
                          PSI
                        </button>
                      </div>
                    </div>
                    <input
                      id="hose-working-pressure"
                      type="number"
                      value={hosePressureDisplay}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value) || 0;
                        const bar = pressureUnit === 'BAR' ? v : Math.round(v / 14.5038);
                        dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'reportedPressureBar', value: bar, provenance: 'customer_stated' });
                      }}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="hose-overall-length" className="block text-text-muted font-medium">Overall Length (mm)</label>
                    <input
                      id="hose-overall-length"
                      type="number"
                      value={overallLengthMm}
                      onChange={(e) =>
                        dispatch({
                          type: 'UPDATE_SCALAR_FIELD',
                          field: 'overallLengthMm',
                          value: parseFloat(e.target.value) || 1200,
                          provenance: 'customer_stated',
                        })
                      }
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="hose-series-select" className="block text-text-muted font-medium">Hose Series</label>
                    <select
                      id="hose-series-select"
                      value={manualHoseId || ''}
                      onChange={(e) => setManualHoseId(e.target.value || null)}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                    >
                      <option value="">Auto-Pick Best Hose</option>
                      {availableHosesForDash.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.partNumber} ({h.standard} · {h.workingPressureBar} bar)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2 space-y-1">
                    <span className="block text-text-muted font-medium">Duty Cycle</span>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Hose duty cycle">
                      <button
                        type="button"
                        aria-pressed={!highImpulseDuty}
                        onClick={() => {
                          setHighImpulseDuty(false);
                          dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: 'steady', provenance: 'tech_confirmed' });
                        }}
                        className={`py-2 px-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                          !highImpulseDuty
                            ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                            : 'bg-surface-2 border-line text-text-muted hover:text-text'
                        }`}
                      >
                        Steady Flow
                      </button>
                      <button
                        type="button"
                        aria-pressed={highImpulseDuty}
                        onClick={() => {
                          setHighImpulseDuty(true);
                          dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: 'impulse', provenance: 'tech_confirmed' });
                        }}
                        className={`py-2 px-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                          highImpulseDuty
                            ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                            : 'bg-surface-2 border-line text-text-muted hover:text-text'
                        }`}
                      >
                        High Impulse
                      </button>
                    </div>
                  </div>

                  <div className="col-span-2 space-y-1">
                    <span className="block text-text-muted font-medium">Outer Protection / Environment</span>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Outer protection environment">
                      {[
                        { key: 'STANDARD', label: 'Standard' },
                        { key: 'HIGH_ABRASION', label: 'Abrasion' },
                        { key: 'HIGH_HEAT', label: 'High Heat' },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={abrasionEnvironment === opt.key}
                          onClick={() => setAbrasionEnvironment(opt.key as any)}
                          className={`py-2 px-2 min-h-[44px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                            abrasionEnvironment === opt.key
                              ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                              : 'bg-surface-2 border-line text-text-muted hover:text-text'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* CENTRE ZONE: Visual CAD Canvas & Build Sheet */}
          <section aria-label="Assembly canvas and workshop build sheet" className="lg:col-span-7 xl:col-span-5 min-w-0 space-y-4">
            {/* Auto-Selected Hose & In-Between Connections Summary */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <h2 className="font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2 text-sm">
                  <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Auto-Configured Path
                </h2>
                <span className="font-mono text-text-muted tabular-nums">
                  Max: {autoConfig.effectiveMaxPressureBar ?? '—'} bar ({autoConfig.effectiveMaxPressureBar ? Math.round(autoConfig.effectiveMaxPressureBar * 14.5038) : '—'} PSI)
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="p-2.5 rounded-md bg-surface-0 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-text-muted font-medium shrink-0">Hose Selection:</span>
                  <span className="text-text font-mono text-right sm:text-left break-words">{autoConfig.hoseSelectionReason}</span>
                </div>
                <div className="p-2.5 rounded-md bg-surface-0 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-brand-700 dark:text-brand-300 font-medium shrink-0">End A Path:</span>
                  <span className={`inline-flex items-center gap-1.5 ${autoConfig.endA.isDirectConnection ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
                    {autoConfig.endA.isDirectConnection ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{autoConfig.endA.inBetweenSummary}</span>
                  </span>
                </div>
                <div className="p-2.5 rounded-md bg-surface-0 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-emerald-700 dark:text-emerald-300 font-medium shrink-0">End B Path:</span>
                  <span className={`inline-flex items-center gap-1.5 ${autoConfig.endB.isDirectConnection ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
                    {autoConfig.endB.isDirectConnection ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{autoConfig.endB.inBetweenSummary}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Visual CAD Canvas */}
            <VisualAssemblyCanvas
              design={canvasDesign}
              svgRef={schematicSvgRef}
              dimensionsVerifiedFromDataLayer={evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'}
              endARotated180={endARotated180}
              endBRotated180={endBRotated180}
            />

            {/* Step-by-Step Workshop Build Sheet */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-3.5">
              <h3 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                <Wrench className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                Technician Workshop Build Sheet
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-md bg-surface-0 border border-line space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-700 dark:text-brand-300 uppercase tracking-wider">Step 1 · Cut Hose</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                      {autoConfig.cutLengthMm} mm
                    </span>
                  </div>
                  <div className="text-text font-mono text-xs tabular-nums">
                    OAL {overallLengthMm} − A ({autoConfig.endADeductionMm} mm) − B ({autoConfig.endBDeductionMm} mm)
                  </div>
                  <div className="text-text-muted">
                    Cut square with toothless saw and clean bore with foam projectile before assembly.
                  </div>
                </div>

                <div className="p-3 rounded-md bg-surface-0 border border-line space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-700 dark:text-brand-300 uppercase tracking-wider">Step 2 · Skive &amp; Bend</span>
                    <span className="font-mono text-text font-bold tabular-nums">
                      Min {autoConfig.bestHose?.minBendRadiusMm ?? 'Verify'} mm
                    </span>
                  </div>
                  <div className="text-amber-700 dark:text-amber-300 font-mono text-xs">
                    Skiving: {autoConfig.skiveRequirement}
                  </div>
                  <div className="text-text-muted">
                    Mark insertion depth{autoConfig.endA.crimpSpec?.insertionDepthMm ? ` (${autoConfig.endA.crimpSpec.insertionDepthMm} mm)` : ' per manufacturer chart'} on hose cover.
                  </div>
                </div>

                <div className="p-3 rounded-md bg-surface-0 border border-line space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-700 dark:text-brand-300 uppercase tracking-wider">Step 3 · Crimp OD &amp; Die</span>
                    <span className={`font-mono font-bold tabular-nums ${autoConfig.endA.crimpSpec ? 'text-text' : 'text-amber-700 dark:text-amber-300'}`}>
                      {autoConfig.endA.crimpSpec
                        ? `${autoConfig.endA.crimpSpec.crimpDiameterMm} ± ${autoConfig.endA.crimpSpec.tolMm} mm`
                        : 'Verify Crimp Chart'}
                    </span>
                  </div>
                  {autoConfig.endA.crimpSpec ? (
                    <div className="text-text font-mono text-xs">
                      Die: {autoConfig.endA.crimpSpec.dieSet} · Mach: {autoConfig.endA.crimpSpec.machine}
                    </div>
                  ) : (
                    <div className="text-amber-700 dark:text-amber-300 text-xs">
                      Confirm die set &amp; crimp OD in manufacturer chart before crimping.
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-md bg-surface-0 border border-line space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-700 dark:text-brand-300 uppercase tracking-wider">Step 4 · Clock &amp; Inspect</span>
                    <span className="font-mono text-text font-bold tabular-nums">
                      {autoConfig.needsClockingConfirmation ? `${clockingDeg}° CW` : 'Standard'}
                    </span>
                  </div>
                  <div className="text-text-muted">
                    Verify crimp OD at 2 points 90° apart, cap ends, and never use PTFE on JIC/BSPP/ORFS flares.
                  </div>
                </div>
              </div>

              {autoConfig.recommendedAccessories.length > 0 && (
                <div className="p-3 rounded-md bg-surface-0 border border-line space-y-2 text-xs">
                  <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" />
                    Recommended Protection &amp; Seal Accessories
                  </div>
                  <div className="space-y-1.5">
                    {autoConfig.recommendedAccessories.map((acc, i) => (
                      <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-t border-line pt-1.5 first:border-t-0 first:pt-0">
                        <span className="font-semibold text-text">{acc.name}</span>
                        <span className="text-text-muted">{acc.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* RIGHT ZONE: Compatibility, Bill of Materials & Governance */}
          <aside aria-label="Compatibility status and bill of materials" className="lg:col-span-12 xl:col-span-4 min-w-0 space-y-4">
            {/* Compatibility Status Card */}
            <div
              className={`p-4 rounded-lg border space-y-3 ${
                hoseHasSafetyStop
                  ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700/80'
                  : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'
                    ? 'bg-surface-1 border-line border-t-2 border-t-emerald-500'
                    : 'bg-amber-50 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {hoseHasSafetyStop ? (
                    <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  ) : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released' ? (
                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text">
                      Compatibility &amp; Safety
                    </h2>
                    <p className="text-xs text-text-muted mt-0.5">
                      {autoConfig.pressureExceeded
                        ? 'Safety Stop — Pressure Rating Exceeded'
                        : evaluation.counts.fail > 0
                          ? 'Safety Hold — Interface or Approval Mismatch'
                          : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'
                            ? 'Verified Build — Approved for Fabrication'
                            : 'Configured — Verify Crimp & Operating Checks'}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-semibold shrink-0 border ${
                    hoseHasSafetyStop
                      ? 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300 border-red-300 dark:border-red-700'
                      : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'
                        ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
                        : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                  }`}
                >
                  {hoseHasSafetyStop ? 'FAIL' : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released' ? 'PASS' : 'CHECK'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-line">
                <div className="p-2 rounded bg-surface-0 border border-line">
                  <div className="text-text-muted">Max Working Pressure</div>
                  <div className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {autoConfig.effectiveMaxPressureBar ?? '—'} bar / {autoConfig.effectiveMaxPressureBar ? Math.round(autoConfig.effectiveMaxPressureBar * 14.5038) : '—'} PSI
                  </div>
                </div>
                <div className="p-2 rounded bg-surface-0 border border-line">
                  <div className="text-text-muted">Rules Summary</div>
                  <div className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {evaluation.counts.pass} Pass · {evaluation.counts.pending} Pend · {evaluation.counts.fail} Fail
                  </div>
                </div>
              </div>

              {nonPassChecks.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                    Checks Requiring Attention
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {nonPassChecks.map((chk) => (
                      <div
                        key={chk.ruleId}
                        className={`p-2 rounded-md border text-xs ${
                          chk.status === 'Fail'
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-700/70 text-red-900 dark:text-red-100'
                            : 'bg-surface-0 border-amber-300 dark:border-amber-700/50 text-amber-900 dark:text-amber-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono font-semibold">
                          <span>{chk.ruleId} · {chk.title}</span>
                          <span className={chk.status === 'Fail' ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'}>
                            {chk.status.toUpperCase()}
                          </span>
                        </div>
                        <div className="text-xs text-text-muted mt-0.5">{chk.message}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bill of Materials Table */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Bill of Materials &amp; Stock
                </h3>
                <span className="text-xs font-mono text-text-muted tabular-nums">
                  {autoConfig.bomRows.length} Item{autoConfig.bomRows.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="overflow-x-auto max-h-96 border border-line rounded-md">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5 font-medium whitespace-nowrap">Component</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Part / SKU</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Qty</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Stock</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Bin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono">
                    {autoConfig.bomRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-surface-2 transition-colors">
                        <td className="p-2.5 font-sans min-w-[140px]">
                          <div className="font-medium text-text">{row.role}</div>
                          <div className="text-xs text-text-muted">{row.description}</div>
                        </td>
                        <td className="p-2.5 text-brand-700 dark:text-brand-300 whitespace-nowrap">{row.partNumber}</td>
                        <td className="p-2.5 text-text tabular-nums whitespace-nowrap">{row.qtyDisplay}</td>
                        <td className="p-2.5 font-sans whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              row.inStock
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : row.stockLabel.includes('Verify')
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-red-700 dark:text-red-300'
                            }`}
                          >
                            {row.inStock ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : row.stockLabel.includes('Verify') ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{row.stockLabel}</span>
                          </span>
                        </td>
                        <td className="p-2.5 text-text-muted whitespace-nowrap">{row.warehouseBin}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. MODE 2: FITTING COMBINATION — 3 CLEAR ZONES                        */}
      {/* ===================================================================== */}
      {activeMode === 'fitting' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
          {/* LEFT ZONE: Parts & Options */}
          <aside aria-label="Fitting combination parts and options" className="lg:col-span-5 xl:col-span-3 min-w-0 space-y-4">
            {/* Quick Presets */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                Workshop Fitting Scenarios
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_FITTING_PRESETS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyFittingPreset(p)}
                    className="px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs text-text-muted hover:text-text cursor-pointer transition-colors text-left"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Side A & Side B inputs */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-5">
              <div className="border-b border-line pb-2.5">
                <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <LinkIcon className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  1. Side A (Port or Fitting)
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2 space-y-1">
                  <label htmlFor="side-a-standard" className="block text-text-muted font-medium">Standard</label>
                  <select
                    id="side-a-standard"
                    value={sideA.standard}
                    onChange={(e) => {
                      const newStd = e.target.value as ThreadStandardKey;
                      setSideA({
                        ...sideA,
                        standard: newStd,
                        gender: isFlangeStandard(newStd)
                          ? 'FLANGE_HEAD'
                          : sideA.gender === 'FLANGE_HEAD'
                            ? 'MALE'
                            : sideA.gender,
                      });
                    }}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                  >
                    {COMMON_STANDARDS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="side-a-dash" className="block text-text-muted font-medium">Dash Size</label>
                  <select
                    id="side-a-dash"
                    value={sideA.dashSize}
                    onChange={(e) => setSideA({ ...sideA, dashSize: e.target.value })}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono"
                  >
                    {DASH_SIZE_OPTIONS.map((d) => (
                      <option key={d} value={d}>-{d}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="side-a-gender" className="block text-text-muted font-medium">Gender</label>
                  {isFlangeStandard(sideA.standard) ? (
                    <div id="side-a-gender" className="w-full min-h-[44px] sm:min-h-0 flex items-center px-3 py-2 rounded-md bg-surface-2 border border-line text-brand-700 dark:text-brand-300 font-medium">
                      Flange Head (4-Bolt)
                    </div>
                  ) : (
                    <select
                      id="side-a-gender"
                      value={sideA.gender}
                      onChange={(e) => setSideA({ ...sideA, gender: e.target.value as any })}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                    >
                      <option value="MALE">Male (External)</option>
                      <option value="FEMALE">Female (Swivel)</option>
                    </select>
                  )}
                </div>

                <div className="col-span-2 flex items-center justify-end">
                  <button
                    type="button"
                    aria-pressed={Boolean(sideA.rotated180)}
                    aria-label="Rotate entire Side A and fittings 180 degrees"
                    onClick={() => setSideA({ ...sideA, rotated180: !sideA.rotated180 })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                      sideA.rotated180
                        ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                        : 'bg-surface-2 border-line text-text-muted hover:text-text'
                    }`}
                  >
                    <RotateCw className="w-3 h-3" />
                    Rotate 180°
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-b border-line py-2.5">
                <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <LinkIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  2. Side B (Target End)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setSideB({
                      ...sideB,
                      standard: sideA.standard,
                      gender: isFlangeStandard(sideA.standard)
                        ? 'FLANGE_HEAD'
                        : sideB.gender === 'FLANGE_HEAD'
                          ? 'MALE'
                          : sideB.gender,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-xs text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  Same Standard
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2 space-y-1">
                  <label htmlFor="side-b-standard" className="block text-text-muted font-medium">Standard</label>
                  <select
                    id="side-b-standard"
                    value={sideB.standard}
                    onChange={(e) => {
                      const newStd = e.target.value as ThreadStandardKey;
                      setSideB({
                        ...sideB,
                        standard: newStd,
                        gender: isFlangeStandard(newStd)
                          ? 'FLANGE_HEAD'
                          : sideB.gender === 'FLANGE_HEAD'
                            ? 'MALE'
                            : sideB.gender,
                      });
                    }}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                  >
                    {COMMON_STANDARDS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="side-b-dash" className="block text-text-muted font-medium">Dash Size</label>
                  <select
                    id="side-b-dash"
                    value={sideB.dashSize}
                    onChange={(e) => setSideB({ ...sideB, dashSize: e.target.value })}
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono"
                  >
                    {DASH_SIZE_OPTIONS.map((d) => (
                      <option key={d} value={d}>-{d}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="side-b-gender" className="block text-text-muted font-medium">Gender</label>
                  {isFlangeStandard(sideB.standard) ? (
                    <div id="side-b-gender" className="w-full min-h-[44px] sm:min-h-0 flex items-center px-3 py-2 rounded-md bg-surface-2 border border-line text-emerald-700 dark:text-emerald-300 font-medium">
                      Flange Head (4-Bolt)
                    </div>
                  ) : (
                    <select
                      id="side-b-gender"
                      value={sideB.gender}
                      onChange={(e) => setSideB({ ...sideB, gender: e.target.value as any })}
                      className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text"
                    >
                      <option value="MALE">Male (External)</option>
                      <option value="FEMALE">Female (Swivel)</option>
                    </select>
                  )}
                </div>

                <div className="col-span-2 flex items-center justify-end">
                  <button
                    type="button"
                    aria-pressed={Boolean(sideB.rotated180)}
                    aria-label="Rotate entire Side B and fittings 180 degrees"
                    onClick={() => setSideB({ ...sideB, rotated180: !sideB.rotated180 })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                      sideB.rotated180
                        ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                        : 'bg-surface-2 border-line text-text-muted hover:text-text'
                    }`}
                  >
                    <RotateCw className="w-3 h-3" />
                    Rotate 180°
                  </button>
                </div>
              </div>

              {/* System Pressure with BAR / PSI Switch */}
              <div className="border-t border-line pt-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fitting-system-pressure" className="text-text-muted font-medium">System Operating Pressure</label>
                  <div className="flex text-xs rounded-md bg-surface-0 border border-line" role="group" aria-label="Pressure unit">
                    <button
                      type="button"
                      aria-pressed={pressureUnit === 'BAR'}
                      onClick={() => setPressureUnit('BAR')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${pressureUnit === 'BAR' ? 'bg-brand-600/15 dark:bg-brand-600/25 text-brand-700 dark:text-brand-300 font-semibold' : 'text-text-muted hover:text-text'}`}
                    >
                      BAR
                    </button>
                    <button
                      type="button"
                      aria-pressed={pressureUnit === 'PSI'}
                      onClick={() => setPressureUnit('PSI')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${pressureUnit === 'PSI' ? 'bg-brand-600/15 dark:bg-brand-600/25 text-brand-700 dark:text-brand-300 font-semibold' : 'text-text-muted hover:text-text'}`}
                    >
                      PSI
                    </button>
                  </div>
                </div>
                <input
                  id="fitting-system-pressure"
                  type="number"
                  value={fittingPressureDisplay}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value) || 0;
                    setFittingPressureBar(pressureUnit === 'BAR' ? v : Math.round(v / 14.5038));
                  }}
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-md bg-surface-2 border border-line text-text font-mono tabular-nums"
                />
              </div>
            </div>
          </aside>

          {/* CENTRE ZONE: Visual Connection Pathfinder Canvas & Multi-Fitting Chain Builder */}
          <section aria-label="Visual connection pathfinder and procedure" className="lg:col-span-7 xl:col-span-5 min-w-0 space-y-4">
            {/* Realistic CAD Engineering Schematic */}
            <div className="p-4 sm:p-5 rounded-lg bg-surface-1 border border-line space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text">
                  Engineering Connection Drawing
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="px-2 py-0.5 rounded bg-surface-0 border border-line font-mono text-text-muted tabular-nums">
                    {fittingSolution.components.filter((c) => c.role !== 'DIRECT_MATE').length} fitting{fittingSolution.components.filter((c) => c.role !== 'DIRECT_MATE').length === 1 ? '' : 's'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-surface-0 border border-line font-mono text-text-muted tabular-nums">
                    {fittingSolution.leakPointsCount} joint{fittingSolution.leakPointsCount === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              <FittingCombinationSvg
                sideA={sideA}
                sideB={sideB}
                solution={fittingSolution}
                joints={customChainEval?.joints}
              />

              {/* Mode Switcher: Auto-Solve vs Custom Multi-Fitting Chain */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line">
                <div className="inline-flex rounded-md border border-line overflow-hidden text-xs" role="group" aria-label="Chain builder mode">
                  <button
                    type="button"
                    aria-pressed={!useCustomChain}
                    onClick={() => setUseCustomChain(false)}
                    className={`px-3 py-1.5 min-h-[40px] sm:min-h-0 font-semibold cursor-pointer transition-colors ${
                      !useCustomChain
                        ? 'bg-brand-600/15 dark:bg-brand-600/20 text-brand-700 dark:text-brand-300'
                        : 'bg-surface-2 text-text-muted hover:text-text'
                    }`}
                  >
                    Auto-Solve
                  </button>
                  <button
                    type="button"
                    aria-pressed={useCustomChain}
                    onClick={() => {
                      if (!useCustomChain && customChain.length === 0) {
                        handleLoadAutoIntoCustom();
                      } else {
                        setUseCustomChain(true);
                      }
                    }}
                    className={`px-3 py-1.5 min-h-[40px] sm:min-h-0 font-semibold border-l border-line cursor-pointer transition-colors ${
                      useCustomChain
                        ? 'bg-brand-600/15 dark:bg-brand-600/20 text-brand-700 dark:text-brand-300'
                        : 'bg-surface-2 text-text-muted hover:text-text'
                    }`}
                  >
                    Multi-Fitting Chain ({customChain.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={handleLoadAutoIntoCustom}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-text-muted hover:text-text cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                    Seed from Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!useCustomChain && customChain.length === 0) {
                        handleLoadAutoIntoCustom();
                      } else {
                        setUseCustomChain(true);
                        primeDraftFromChainTail(customChain, sideA);
                      }
                      setShowAddFittingForm((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] sm:min-h-0 rounded-md bg-brand-600 hover:bg-brand-500 text-white font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Fitting
                  </button>
                </div>
              </div>
            </div>

            {/* Multi-Fitting Chain Editor (allows 3, 4, 5, 6+ connecting fittings) */}
            {useCustomChain && (
              <div className="p-4 sm:p-5 rounded-lg bg-surface-1 border border-line space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                  <div>
                    <h3 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                      <Layers className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      Multi-Fitting Chain Builder
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Stack as many connecting fittings as needed (3, 4, 5+). Every joint is checked live for thread, dash size, and gender.
                    </p>
                  </div>
                  {customChain.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomChain([]);
                        primeDraftFromChainTail([], sideA);
                      }}
                      className="text-xs text-red-700 dark:text-red-300 hover:text-red-800 dark:hover:text-red-200 underline cursor-pointer"
                    >
                      Clear chain
                    </button>
                  )}
                </div>

                {/* Quick-Add One-Click Fitting Blocks */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-text-muted">Quick-add next fitting in chain:</div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {[
                      { id: 'REDUCER' as const, label: '+ Step-Down Reducer' },
                      { id: 'CONVERTER' as const, label: '+ Standard Adapter' },
                      { id: 'NIPPLE' as const, label: '+ Male Hex Nipple' },
                      { id: 'UNION' as const, label: '+ Female Swivel Union' },
                      { id: 'ELBOW90' as const, label: '+ 90° Elbow' },
                      { id: 'ELBOW45' as const, label: '+ 45° Elbow' },
                      { id: 'BULKHEAD' as const, label: '+ Bulkhead' },
                      { id: 'FLANGE' as const, label: '+ Flange Kit' },
                      { id: 'GREASE_NIPPLE' as const, label: '+ Grease Nipple' },
                    ].map((blk) => (
                      <button
                        key={blk.id}
                        type="button"
                        onClick={() => handleQuickAddBlock(blk.id)}
                        className="px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-md bg-surface-2 hover:bg-line border border-line text-text hover:text-brand-700 dark:hover:text-brand-300 cursor-pointer transition-colors"
                      >
                        {blk.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Connecting Fitting Form */}
                {showAddFittingForm && (
                  <div className="p-3 rounded-md bg-surface-0 border border-brand-300 dark:border-brand-700/50 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-brand-700 dark:text-brand-300">Add Custom Connecting Fitting</span>
                      <button
                        type="button"
                        onClick={() => setShowAddFittingForm(false)}
                        className="text-text-muted hover:text-text cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="text-text-muted font-medium">Left End (Connects to previous)</div>
                        <select
                          aria-label="Custom fitting left standard"
                          value={draftEndA.standard}
                          onChange={(e) => {
                            const s = e.target.value as ThreadStandardKey;
                            setDraftEndA({ ...draftEndA, standard: s, gender: isFlangeStandard(s) ? 'FLANGE_HEAD' : draftEndA.gender === 'FLANGE_HEAD' ? 'FEMALE' : draftEndA.gender });
                          }}
                          className="w-full min-h-[40px] sm:min-h-0 px-2 py-1.5 rounded bg-surface-2 border border-line text-text"
                        >
                          {COMMON_STANDARDS.map((s) => (
                            <option key={s.key} value={s.key}>{s.label}</option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            aria-label="Custom fitting left dash size"
                            value={draftEndA.dashSize}
                            onChange={(e) => setDraftEndA({ ...draftEndA, dashSize: e.target.value })}
                            className="px-2 py-1.5 rounded bg-surface-2 border border-line text-text font-mono"
                          >
                            {DASH_SIZE_OPTIONS.map((d) => (
                              <option key={d} value={d}>-{d}</option>
                            ))}
                          </select>
                          {isFlangeStandard(draftEndA.standard) ? (
                            <div className="px-2 py-1.5 rounded bg-surface-2 border border-line text-brand-700 dark:text-brand-300 text-center">Flange</div>
                          ) : (
                            <select
                              aria-label="Custom fitting left gender"
                              value={draftEndA.gender}
                              onChange={(e) => setDraftEndA({ ...draftEndA, gender: e.target.value as any })}
                              className="px-2 py-1.5 rounded bg-surface-2 border border-line text-text"
                            >
                              <option value="MALE">Male</option>
                              <option value="FEMALE">Female</option>
                            </select>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-text-muted font-medium">Right End (Connects onward)</div>
                        <select
                          aria-label="Custom fitting right standard"
                          value={draftEndB.standard}
                          onChange={(e) => {
                            const s = e.target.value as ThreadStandardKey;
                            setDraftEndB({ ...draftEndB, standard: s, gender: isFlangeStandard(s) ? 'FLANGE_HEAD' : draftEndB.gender === 'FLANGE_HEAD' ? 'MALE' : draftEndB.gender });
                          }}
                          className="w-full min-h-[40px] sm:min-h-0 px-2 py-1.5 rounded bg-surface-2 border border-line text-text"
                        >
                          {COMMON_STANDARDS.map((s) => (
                            <option key={s.key} value={s.key}>{s.label}</option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            aria-label="Custom fitting right dash size"
                            value={draftEndB.dashSize}
                            onChange={(e) => setDraftEndB({ ...draftEndB, dashSize: e.target.value })}
                            className="px-2 py-1.5 rounded bg-surface-2 border border-line text-text font-mono"
                          >
                            {DASH_SIZE_OPTIONS.map((d) => (
                              <option key={d} value={d}>-{d}</option>
                            ))}
                          </select>
                          {isFlangeStandard(draftEndB.standard) ? (
                            <div className="px-2 py-1.5 rounded bg-surface-2 border border-line text-brand-700 dark:text-brand-300 text-center">Flange</div>
                          ) : (
                            <select
                              aria-label="Custom fitting right gender"
                              value={draftEndB.gender}
                              onChange={(e) => setDraftEndB({ ...draftEndB, gender: e.target.value as any })}
                              className="px-2 py-1.5 rounded bg-surface-2 border border-line text-text"
                            >
                              <option value="MALE">Male</option>
                              <option value="FEMALE">Female</option>
                            </select>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        aria-label="Custom fitting geometry"
                        value={draftGeometry}
                        onChange={(e) => setDraftGeometry(e.target.value as ComponentGeometryAngle)}
                        className="px-2 py-1.5 rounded bg-surface-2 border border-line text-text"
                      >
                        <option value="Straight">Straight</option>
                        <option value="45°">45° Elbow</option>
                        <option value="90°">90° Elbow</option>
                        <option value="Bulkhead">Bulkhead</option>
                      </select>
                      <input
                        type="text"
                        aria-label="Optional part number"
                        placeholder="Part # (optional)"
                        value={draftPartNumber}
                        onChange={(e) => setDraftPartNumber(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-surface-2 border border-line text-text font-mono placeholder:text-text-muted/70"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomFitting(draftEndA, draftEndB, draftGeometry, draftPartNumber || undefined)}
                        className="px-3 py-1.5 min-h-[40px] sm:min-h-0 rounded bg-brand-600 hover:bg-brand-500 text-white font-semibold cursor-pointer"
                      >
                        + Append to Chain
                      </button>
                    </div>
                  </div>
                )}

                {/* Live Ordered Fitting List with Per-Joint Status */}
                <div className="space-y-2 text-xs">
                  {customChain.length === 0 ? (
                    <div className="p-3 rounded-md bg-surface-0 border border-dashed border-line text-text-muted text-center">
                      No intermediate fittings added yet. Use a quick-add button above or &ldquo;Seed from Auto&rdquo;.
                    </div>
                  ) : (
                    customChain.map((item, idx) => {
                      const jointBefore = customChainEval?.joints[idx];
                      return (
                        <div key={item.id} className="space-y-1.5">
                          {jointBefore && (
                            <div
                              className={`px-2.5 py-1 rounded border flex items-center gap-1.5 font-mono ${
                                jointBefore.status === 'RED'
                                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-700/70 text-red-700 dark:text-red-300'
                                  : jointBefore.status === 'AMBER'
                                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {jointBefore.status === 'RED' ? (
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                              ) : jointBefore.status === 'AMBER' ? (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="font-bold">{jointBefore.label}:</span>
                              <span className="font-sans truncate">{jointBefore.message}</span>
                            </div>
                          )}
                          <div className="p-2.5 rounded-md bg-surface-0 border border-line flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-surface-2 border border-line font-mono font-bold text-brand-700 dark:text-brand-300">
                                  #{idx + 1}
                                </span>
                                <span className="font-mono font-semibold text-text truncate">{item.partNumber}</span>
                                <span className="font-mono text-text-muted">{item.ratedPressureBar} bar</span>
                              </div>
                              <div className="text-text-muted mt-0.5 truncate">
                                {item.sideAConnection} → {item.sideBConnection}
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <select
                                aria-label={`Fitting ${idx + 1} angle`}
                                value={item.geometry || 'Straight'}
                                onChange={(e) => handleUpdateChainItemAngle(idx, e.target.value as ComponentGeometryAngle)}
                                className="px-2 py-1 rounded bg-surface-2 border border-line text-text text-xs"
                              >
                                <option value="Straight">Straight</option>
                                <option value="45°">45°</option>
                                <option value="90°">90°</option>
                                <option value="Bulkhead">Bulkhead</option>
                              </select>
                              <button
                                type="button"
                                aria-pressed={Boolean(item.sideASpec?.rotated180 || item.sideBSpec?.rotated180)}
                                aria-label={`Rotate fitting ${idx + 1} 180 degrees`}
                                title="Rotate 180°"
                                onClick={() => handleToggleChainItemRotate180(idx)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold border cursor-pointer transition-colors ${
                                  item.sideASpec?.rotated180 || item.sideBSpec?.rotated180
                                    ? 'bg-brand-600/15 dark:bg-brand-600/20 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                                    : 'bg-surface-2 border-line text-text-muted hover:text-text'
                                }`}
                              >
                                <RotateCw className="w-3 h-3" />
                                180°
                              </button>
                              <button
                                type="button"
                                aria-label={`Move fitting ${idx + 1} earlier`}
                                disabled={idx === 0}
                                onClick={() => handleMoveChainItem(idx, -1)}
                                className="p-1.5 rounded bg-surface-2 border border-line text-text-muted hover:text-text disabled:opacity-40 cursor-pointer"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move fitting ${idx + 1} later`}
                                disabled={idx === customChain.length - 1}
                                onClick={() => handleMoveChainItem(idx, 1)}
                                className="p-1.5 rounded bg-surface-2 border border-line text-text-muted hover:text-text disabled:opacity-40 cursor-pointer"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove fitting ${idx + 1}`}
                                onClick={() => handleRemoveChainItem(idx)}
                                className="p-1.5 rounded bg-surface-2 border border-line text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {customChain.length > 0 && customChainEval?.joints[customChain.length] && (() => {
                    const lastJ = customChainEval.joints[customChain.length];
                    return (
                      <div
                        className={`px-2.5 py-1 rounded border flex items-center gap-1.5 font-mono ${
                          lastJ.status === 'RED'
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-700/70 text-red-700 dark:text-red-300'
                            : lastJ.status === 'AMBER'
                              ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {lastJ.status === 'RED' ? (
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        ) : lastJ.status === 'AMBER' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="font-bold">{lastJ.label}:</span>
                        <span className="font-sans truncate">{lastJ.message}</span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Assembly Procedure & Seal Guidance */}
            <div className="p-4 sm:p-5 rounded-lg bg-surface-1 border border-line space-y-3">
              <h3 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                <Wrench className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                Assembly &amp; Sealing Procedure
              </h3>

              <div className="p-2.5 rounded-md bg-brand-50 dark:bg-surface-0 border border-brand-200 dark:border-brand-700/50 text-xs text-brand-800 dark:text-brand-200">
                <span className="font-bold text-brand-900 dark:text-brand-300">Seal Note: </span>
                {fittingSolution.sealGuidance}
              </div>

              <div className="space-y-2 text-xs">
                {fittingSolution.assemblySteps.map((step, idx) => (
                  <div key={idx} className="p-2.5 rounded-md bg-surface-0 border border-line text-text flex items-start gap-2">
                    <span className="font-bold text-brand-700 dark:text-brand-400 font-mono">{idx + 1}.</span>
                    <span>{step.replace(/^\d+\.\s*/, '')}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Alternative Connection Options */}
            {!useCustomChain && autoFittingSolution.alternatives && autoFittingSolution.alternatives.length > 0 && (
              <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-2 text-xs">
                <div className="font-semibold text-text uppercase tracking-wider">Alternative Multi-Fitting Chains</div>
                {autoFittingSolution.alternatives.map((alt, idx) => (
                  <div key={idx} className="p-3 rounded-md bg-surface-0 border border-line space-y-2">
                    <div className="font-semibold text-text flex flex-wrap items-center justify-between gap-2">
                      <span>{alt.title}</span>
                      <span className="font-mono text-text-muted tabular-nums">{alt.leakPointsCount} joint(s)</span>
                    </div>
                    <div className="text-text-muted">{alt.description}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-brand-700 dark:text-brand-300">
                        {alt.components.map((c) => c.partNumber).join(' → ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomChain(seedCustomChainFromSolution({ ...autoFittingSolution, components: alt.components }, sideA, sideB));
                          setUseCustomChain(true);
                          primeDraftFromChainTail(alt.components, sideA);
                        }}
                        className="px-2.5 py-1 rounded bg-surface-2 hover:bg-line border border-line text-text hover:text-brand-700 dark:hover:text-brand-300 font-semibold cursor-pointer"
                      >
                        Load into Builder
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* RIGHT ZONE: Compatibility & Required Parts BOM */}
          <aside aria-label="Compatibility verdict and required parts" className="lg:col-span-12 xl:col-span-4 min-w-0 space-y-4">
            {/* Compatibility Verdict Card */}
            <div
              className={`p-4 rounded-lg border space-y-3 ${
                fittingHasSafetyStop
                  ? 'bg-red-50 dark:bg-red-950/35 border-red-300 dark:border-red-700/80'
                  : fittingSolution.verdict === 'GREEN'
                    ? 'bg-surface-1 border-line border-t-2 border-t-emerald-500'
                    : 'bg-amber-50 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  {fittingSolution.verdict === 'GREEN' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : fittingHasSafetyStop ? (
                    <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h2 className="text-sm font-display font-semibold uppercase tracking-wider text-text">
                      Compatibility Verdict
                    </h2>
                    <p className="text-xs text-text-muted mt-0.5">{fittingSolution.headline}</p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-mono font-semibold border shrink-0 ${
                    fittingSolution.verdict === 'GREEN'
                      ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
                      : fittingHasSafetyStop
                        ? 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300 border-red-300 dark:border-red-700'
                        : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                  }`}
                >
                  {fittingSolution.verdict}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-line">
                <div className="p-2 rounded bg-surface-0 border border-line">
                  <div className="text-text-muted">Rated Limit</div>
                  <div className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {fittingSolution.maxPressureBar} bar ({Math.round(fittingSolution.maxPressureBar * 14.5038)} PSI)
                  </div>
                </div>
                <div className="p-2 rounded bg-surface-0 border border-line">
                  <div className="text-text-muted">Leak Points</div>
                  <div className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {fittingSolution.leakPointsCount} joint{fittingSolution.leakPointsCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
            </div>

            {/* Parts to Pull From Inventory */}
            <div className="p-4 rounded-lg bg-surface-1 border border-line space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-semibold uppercase tracking-wider text-text flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Required Parts &amp; Stock
                </h3>
                <span className="text-xs font-mono text-text-muted tabular-nums">
                  {fittingSolution.components.length} Part{fittingSolution.components.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="overflow-x-auto max-h-96 border border-line rounded-md">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5 font-medium whitespace-nowrap">Component</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Part #</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Supplier Code</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Stock</th>
                      <th className="p-2.5 font-medium whitespace-nowrap">Bin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono">
                    {fittingSolution.components.map((c) => (
                      <tr key={c.id} className="hover:bg-surface-2 transition-colors">
                        <td className="p-2.5 font-sans min-w-[140px]">
                          <div className="font-medium text-text">{c.name}</div>
                          <div className="text-xs text-text-muted">{c.sealNote}</div>
                        </td>
                        <td className="p-2.5 text-brand-700 dark:text-brand-300 whitespace-nowrap">{c.partNumber}</td>
                        <td className="p-2.5 text-text-muted whitespace-nowrap">{c.hazmatCode || '—'}</td>
                        <td className="p-2.5 font-sans whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              c.inStock
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : c.stockStatusLabel.includes('Verify')
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-red-700 dark:text-red-300'
                            }`}
                          >
                            {c.inStock ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : c.stockStatusLabel.includes('Verify') ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {c.stockStatusLabel}
                              {c.qtyOnHand !== null ? ` (${c.qtyOnHand})` : ''}
                            </span>
                          </span>
                        </td>
                        <td className="p-2.5 text-text-muted whitespace-nowrap">{c.warehouseBin}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 5. COLLAPSIBLE ENGINEERING GOVERNANCE & TRACEABILITY                  */}
      {/* ===================================================================== */}
      <div className="rounded-lg bg-surface-1 border border-line overflow-hidden">
        <button
          type="button"
          aria-expanded={showEngineeringDrawer}
          onClick={() => setShowEngineeringDrawer(!showEngineeringDrawer)}
          className="w-full p-4 min-h-[44px] flex flex-wrap items-center justify-between gap-2 text-left hover:bg-surface-2 cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-text-muted" />
            <span className="text-xs font-semibold uppercase tracking-wider text-text">
              Engineering Rules Audit &amp; Workshop Sign-Off ({evaluation.readiness})
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-text-muted tabular-nums">
            <span>Pass: {evaluation.counts.pass}</span>
            <span>Pending: {evaluation.counts.pending}</span>
            <span>Fail: {evaluation.counts.fail}</span>
            {showEngineeringDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {showEngineeringDrawer && (
          <div className="p-5 border-t border-line space-y-4 text-xs">
            <div className="p-3 rounded-md bg-surface-0 border border-line space-y-1.5">
              <div className="font-semibold text-brand-700 dark:text-brand-300">Cut Length Formula (R-GEO-02)</div>
              <div className="font-mono text-text">{evaluation.cutLengthResult.formulaText}</div>
              {evaluation.cutLengthResult.sources.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-1 font-mono text-text-muted">
                  {evaluation.cutLengthResult.sources.map((s, i) => (
                    <span key={i}>
                      {s.label}: {s.value} ({s.provenance})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-96 overflow-y-auto">
              {evaluation.checks.map((chk) => (
                <div key={chk.ruleId} className="p-2.5 rounded-md bg-surface-0 border border-line space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-text">{chk.ruleId} · {chk.title}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                        chk.status === 'Pass'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : chk.status === 'Fail'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {chk.status === 'Pass' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : chk.status === 'Fail' ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {chk.status}
                    </span>
                  </div>
                  <div className="text-text-muted">{chk.message}</div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-md bg-surface-0 border border-line flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-text-muted">Workshop Role:</span>
                <div className="flex rounded-md bg-surface-1 border border-line" role="group" aria-label="Workshop governance role">
                  {(['Builder', 'Approver', 'Admin'] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={currentRole === r}
                      onClick={() => setCurrentRole(r)}
                      className={`px-3 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-semibold cursor-pointer rounded-md ${
                        currentRole === r ? 'bg-brand-600/15 dark:bg-brand-600/20 text-brand-700 dark:text-brand-300' : 'text-text-muted hover:text-text'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {evaluation.readiness === 'Verified' && currentRole === 'Approver' && (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'RELEASE_ASSEMBLY' })}
                    className="px-3 py-2 min-h-[44px] sm:min-h-0 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    Release Assembly for Workshop
                  </button>
                )}
                {state.readiness === 'Released' && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Released by {state.approverName || 'Approver'}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 6. UTILITY MODALS                                                     */}
      {/* ===================================================================== */}
      {adminModalOpen && (
        <DataLayerAdminModal
          isOpen={adminModalOpen}
          dataLayer={dataLayer}
          policy={policy}
          userRole={currentRole}
          onClose={() => setAdminModalOpen(false)}
          onUpdateDataLayer={(updated: VersionedDataLayer) => setDataLayer(updated)}
          onUpdatePolicy={(p: DesignerPolicy) => setPolicy(p)}
          hasLiveStock={stockItems.length > 0}
        />
      )}

      {stampedModalOpen && (
        <StampedAssistantModal
          isOpen={stampedModalOpen}
          onClose={() => setStampedModalOpen(false)}
          onApplyHoseDash={(dash: string) => {
            const d = cleanDashNum(dash);
            setHoseDash(d);
            setManualHoseId(null);
          }}
        />
      )}

      {gaugeModalOpen && (
        <ThreadGaugeReferenceModal
          isOpen={gaugeModalOpen}
          onClose={() => setGaugeModalOpen(false)}
          initialDash={`-${padDash(endASpec.dashSize)}`}
        />
      )}
    </div>
  );
};
