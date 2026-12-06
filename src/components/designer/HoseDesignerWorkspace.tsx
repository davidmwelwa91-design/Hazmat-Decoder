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
  RefreshCw,
  RotateCw,
  Ruler,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { FittingRecord, HazmatStockRecord, StockItemRecord } from '../../types/fitting';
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
  FittingCombinationSolution,
  FittingSideSpec,
  solveFittingCombination,
} from '../../lib/designer/fittingCombiner';
import {
  autoConfigureHoseAssembly,
  AutoHoseConfigResult,
} from '../../lib/designer/hoseAutoConfigurator';
import { VisualAssemblyCanvas } from './VisualAssemblyCanvas';
import { DataLayerAdminModal } from './DataLayerAdminModal';
import { StampedAssistantModal } from './StampedAssistantModal';
import { ThreadGaugeReferenceModal } from './ThreadGaugeReferenceModal';

interface HoseDesignerWorkspaceProps {
  catalogue: FittingRecord[];
  stockItems: StockItemRecord[];
  hazmatStock: HazmatStockRecord[];
}

const POLICY_STORAGE_KEY = 'hydraforge_designer_policy_v1';
const DASH_SIZE_OPTIONS = ['04', '06', '08', '10', '12', '16', '20', '24', '32'] as const;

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
    manufacturer: 'Hazmat Inventory',
    manufacturerPartNumber: item.sku,
    description: item.description || defaultDesc,
    qtyOnHand: item.qtyOnHand ?? null,
    minStock: 2,
    warehouseLocation: item.warehouseLocation || 'Main Warehouse',
    binLocation: item.binLocation || 'Check Bin',
    uom: 'EA',
    pressureRatingPsi: null,
    sourceLabel: 'Hazmat Inventory',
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
          manufacturer: 'Hazmat / Catalogue',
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

  const fittingSolution: FittingCombinationSolution = useMemo(() => {
    return solveFittingCombination(sideA, sideB, inventoryContext, fittingPressureBar);
  }, [sideA, sideB, inventoryContext, fittingPressureBar]);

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

  return (
    <div className="space-y-6 text-slate-100 pb-16">
      {/* ===================================================================== */}
      {/* 1. TOP HEADER & MODE SWITCHER                                         */}
      {/* ===================================================================== */}
      <div className="p-4 rounded-xl bg-[#111622] border border-[#242D40] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              <Wrench className="w-5 h-5 text-blue-400" />
              Workbench
            </h1>
            <span className="text-xs text-slate-400 border-l border-slate-700 pl-3">
              Hydraulic Hose & Fitting Pathfinder
            </span>
            {sampleModeActive && (
              <span className="text-[11px] font-mono text-amber-300 border-l border-slate-700 pl-3">
                Sample Data Active (Verify Manufacturer Charts Before Build)
              </span>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-[#222B3D]">
          <button
            type="button"
            onClick={() => setActiveMode('hose')}
            className={`px-4 py-2 rounded text-xs font-semibold cursor-pointer transition-colors ${
              activeMode === 'hose'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Hose Assembly
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('fitting')}
            className={`px-4 py-2 rounded text-xs font-semibold cursor-pointer transition-colors ${
              activeMode === 'fitting'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Fitting Combination
          </button>
        </div>

        {/* Utility & Export Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStampedModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161D2C] hover:bg-[#1E273A] border border-[#273248] text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-blue-400" />
            S.T.A.M.P.E.D.
          </button>
          <button
            type="button"
            onClick={() => setGaugeModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161D2C] hover:bg-[#1E273A] border border-[#273248] text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Ruler className="w-3.5 h-3.5 text-amber-400" />
            Thread Gauge
          </button>
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161D2C] hover:bg-[#1E273A] border border-[#273248] text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            Stock & Data
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportBomExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            BOM Excel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 disabled:opacity-60 text-xs font-bold text-white cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF Report
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-700 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. MODE 1: HOSE ASSEMBLY WORKFLOW                                     */}
      {/* ===================================================================== */}
      {activeMode === 'hose' && (
        <div className="space-y-6">
          {/* Quick Intake Helper */}
          <div className="p-4 rounded-xl bg-[#111622] border border-[#242D40] space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-400" />
                Quick Intake from Client Description (Optional)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_HOSE_PRESETS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyHosePreset(p)}
                    className="px-2.5 py-1 rounded bg-[#182133] hover:bg-[#222E47] border border-[#2B3A57] text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={intakeInputText}
                onChange={(e) => setIntakeInputText(e.target.value)}
                placeholder="e.g. 'Boom cylinder hose burst, 5000 PSI, -12 JIC female straight to 90° elbow, 1500mm long'..."
                className="flex-1 px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#28334A] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                disabled={interpreting || !intakeInputText.trim()}
                onClick={() => handleRunQuickFill(intakeInputText)}
                className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1.5"
              >
                {interpreting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Quick Fill
              </button>
            </div>

            {intakeBanner && (
              <div className="text-xs text-purple-200 font-mono bg-purple-950/40 p-2 rounded border border-purple-800/50">
                {intakeBanner}
              </div>
            )}
          </div>

          {/* 2-Column Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Technician Inputs */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 rounded-xl bg-[#111622] border border-[#242D40] space-y-5">
                {/* END A */}
                <div className="flex items-center justify-between border-b border-[#222B3D] pb-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-400" />
                    1. End A Fitting
                  </h2>
                  <span className="text-xs font-mono text-slate-400">First Connection</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2 space-y-1">
                    <label className="text-slate-400 font-medium">Thread / Flange Standard</label>
                    <select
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
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                    >
                      {COMMON_STANDARDS.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">End Dash Size</label>
                    <select
                      value={padDash(endASpec.dashSize)}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_PORT_SPEC',
                          end: 'A',
                          spec: buildConnectionSpecForEnd(endASpec.standard, cleanDashNum(e.target.value), endASpec.gender),
                          provenance: 'tech_confirmed',
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono"
                    >
                      {DASH_SIZE_OPTIONS.map((d) => (
                        <option key={d} value={d}>-{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">Gender</label>
                    {isFlangeStandard(endASpec.standard) ? (
                      <div className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-blue-300 font-medium">
                        Flange Head (4-Bolt)
                      </div>
                    ) : (
                      <select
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
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                      >
                        <option value="FEMALE">Female Swivel</option>
                        <option value="MALE">Male Rigid</option>
                      </select>
                    )}
                  </div>

                  <div className="col-span-2 space-y-1">
                    <label className="text-slate-400 font-medium">Elbow Angle</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Straight', '45°', '90°'] as ComponentGeometryAngle[]).map((ang) => (
                        <button
                          key={ang}
                          type="button"
                          onClick={() => setEndAAngle(ang)}
                          className={`py-2 rounded-lg text-xs font-semibold cursor-pointer border ${
                            endAAngle === ang
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#0B0F17] border-[#253045] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {ang}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* END B */}
                <div className="flex items-center justify-between border-t border-b border-[#222B3D] py-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-emerald-400" />
                    2. End B Fitting
                  </h2>
                  <button
                    type="button"
                    onClick={handleSameAsEndA}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#182133] hover:bg-[#222E47] border border-[#2B3A57] text-[11px] text-blue-300 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Same as End A
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2 space-y-1">
                    <label className="text-slate-400 font-medium">Thread / Flange Standard</label>
                    <select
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
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                    >
                      {COMMON_STANDARDS.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">End Dash Size</label>
                    <select
                      value={padDash(endBSpec.dashSize)}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_PORT_SPEC',
                          end: 'B',
                          spec: buildConnectionSpecForEnd(endBSpec.standard, cleanDashNum(e.target.value), endBSpec.gender),
                          provenance: 'tech_confirmed',
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono"
                    >
                      {DASH_SIZE_OPTIONS.map((d) => (
                        <option key={d} value={d}>-{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">Gender</label>
                    {isFlangeStandard(endBSpec.standard) ? (
                      <div className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-emerald-300 font-medium">
                        Flange Head (4-Bolt)
                      </div>
                    ) : (
                      <select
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
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                      >
                        <option value="FEMALE">Female Swivel</option>
                        <option value="MALE">Male Rigid</option>
                      </select>
                    )}
                  </div>

                  <div className="col-span-2 space-y-1">
                    <label className="text-slate-400 font-medium">Elbow Angle</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Straight', '45°', '90°'] as ComponentGeometryAngle[]).map((ang) => (
                        <button
                          key={ang}
                          type="button"
                          onClick={() => setEndBAngle(ang)}
                          className={`py-2 rounded-lg text-xs font-semibold cursor-pointer border ${
                            endBAngle === ang
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#0B0F17] border-[#253045] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {ang}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Conditional Elbow Clocking Selector (only when BOTH ends are angled) */}
                {autoConfig.needsClockingConfirmation && (
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-amber-700/60 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-300 flex items-center gap-1.5">
                        <RotateCw className="w-3.5 h-3.5" />
                        Elbow Orientation / Clocking Angle
                      </span>
                      <span className="font-mono text-white font-bold tabular-nums">{clockingDeg}° CW</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([0, 90, 180, 270] as const).map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => setClockingDeg(deg)}
                          className={`py-1.5 rounded font-mono text-xs font-bold cursor-pointer border ${
                            clockingDeg === deg
                              ? 'bg-amber-600 border-amber-500 text-white'
                              : 'bg-[#111622] border-[#253045] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Sight through End A pointing away (6 o&apos;clock) and rotate End B clockwise. Prevents twist stress when tightening on the machine.
                    </p>
                  </div>
                )}

                {/* 3. HOSE BODY, PRESSURE & DUTY */}
                <div className="border-t border-[#222B3D] pt-4 space-y-4">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-400" />
                    3. Hose Size, Pressure & Conditions
                  </h2>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="text-slate-400 font-medium">Hose Dash Size</label>
                      <select
                        value={hoseDash}
                        onChange={(e) => {
                          setHoseDash(parseInt(e.target.value, 10));
                          setManualHoseId(null);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono"
                      >
                        {[4, 6, 8, 10, 12, 16, 20, 24, 32].map((d) => (
                          <option key={d} value={d}>-{padDash(d)} ({(d / 16).toFixed(2).replace(/\.00$/, '')}&quot; ID)</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-slate-400 font-medium">Working Pressure</label>
                        <div className="flex text-[10px] rounded bg-[#0A0D14] border border-[#253045]">
                          <button
                            type="button"
                            onClick={() => setPressureUnit('BAR')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${pressureUnit === 'BAR' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'}`}
                          >
                            BAR
                          </button>
                          <button
                            type="button"
                            onClick={() => setPressureUnit('PSI')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${pressureUnit === 'PSI' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'}`}
                          >
                            PSI
                          </button>
                        </div>
                      </div>
                      <input
                        type="number"
                        value={hosePressureDisplay}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          const bar = pressureUnit === 'BAR' ? v : Math.round(v / 14.5038);
                          dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'reportedPressureBar', value: bar, provenance: 'customer_stated' });
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-slate-400 font-medium">Overall Length (mm)</label>
                      <input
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
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-slate-400 font-medium">Hose Series</label>
                      <select
                        value={manualHoseId || ''}
                        onChange={(e) => setManualHoseId(e.target.value || null)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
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
                      <label className="text-slate-400 font-medium">Duty Cycle</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setHighImpulseDuty(false);
                            dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: 'steady', provenance: 'tech_confirmed' });
                          }}
                          className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer border ${
                            !highImpulseDuty
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#0B0F17] border-[#253045] text-slate-300'
                          }`}
                        >
                          Steady Flow
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHighImpulseDuty(true);
                            dispatch({ type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: 'impulse', provenance: 'tech_confirmed' });
                          }}
                          className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer border ${
                            highImpulseDuty
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#0B0F17] border-[#253045] text-slate-300'
                          }`}
                        >
                          High Impulse (Hammer / Boom)
                        </button>
                      </div>
                    </div>

                    <div className="col-span-2 space-y-1">
                      <label className="text-slate-400 font-medium">Outer Protection / Environment</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { key: 'STANDARD', label: 'Standard' },
                          { key: 'HIGH_ABRASION', label: 'Abrasion Guard' },
                          { key: 'HIGH_HEAT', label: 'High Heat' },
                        ].map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setAbrasionEnvironment(opt.key as any)}
                            className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer border ${
                              abrasionEnvironment === opt.key
                                ? 'bg-blue-600 border-blue-500 text-white'
                                : 'bg-[#0B0F17] border-[#253045] text-slate-300'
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
            </div>

            {/* Right: Auto-Configured Solution, Visual CAD & Honest BOM */}
            <div className="lg:col-span-7 space-y-4">
              {/* Verdict / Pressure Safety Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  autoConfig.pressureExceeded || evaluation.counts.fail > 0
                    ? 'bg-rose-950/40 border-rose-700/80 text-rose-200'
                    : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'
                      ? 'bg-emerald-950/40 border-emerald-700/80 text-emerald-200'
                      : 'bg-amber-950/40 border-amber-700/80 text-amber-200'
                }`}
              >
                {autoConfig.pressureExceeded || evaluation.counts.fail > 0 ? (
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                ) : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released' ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">
                    {autoConfig.pressureExceeded
                      ? 'Safety Stop — Pressure Exceeds Hose / Fitting Rating'
                      : evaluation.counts.fail > 0
                        ? 'Safety Hold — Interface or Approval Mismatch'
                        : evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'
                          ? 'Verified Build — Approved for Workshop Fabrication'
                          : 'Assembly Configured — Verify Crimp & Operating Checks'}
                  </div>
                  <div className="text-xs text-slate-300">
                    {autoConfig.pressureWarning || evaluation.nextRequiredAction}
                  </div>
                </div>
              </div>

              {/* Auto-Selected Hose & In-Between Connections Summary */}
              <div className="p-4 rounded-xl bg-[#111622] border border-[#242D40] space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222B3D] pb-2.5">
                  <span className="font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                    Auto-Configured Hose & In-Between Connections
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    Max Rating: {autoConfig.effectiveMaxPressureBar ?? '—'} bar ({autoConfig.effectiveMaxPressureBar ? Math.round(autoConfig.effectiveMaxPressureBar * 14.5038) : '—'} PSI)
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="p-2.5 rounded-lg bg-[#0B0F17] border border-[#212B3D] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-slate-400 font-medium">Hose Selection:</span>
                    <span className="text-slate-200 font-mono">{autoConfig.hoseSelectionReason}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0B0F17] border border-[#212B3D] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-blue-300 font-medium">End A Path:</span>
                    <span className={autoConfig.endA.isDirectConnection ? 'text-emerald-300' : 'text-amber-300'}>
                      {autoConfig.endA.inBetweenSummary}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0B0F17] border border-[#212B3D] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-emerald-300 font-medium">End B Path:</span>
                    <span className={autoConfig.endB.isDirectConnection ? 'text-emerald-300' : 'text-amber-300'}>
                      {autoConfig.endB.inBetweenSummary}
                    </span>
                  </div>
                </div>
              </div>

              {/* Visual CAD Canvas */}
              <div className="rounded-xl overflow-hidden border border-[#242D40] bg-[#0A0E17]">
                <VisualAssemblyCanvas
                  design={canvasDesign}
                  svgRef={schematicSvgRef}
                  dimensionsVerifiedFromDataLayer={evaluation.readiness === 'Verified' || evaluation.readiness === 'Released'}
                />
              </div>

              {/* Step-by-Step Workshop Build Sheet */}
              <div className="p-5 rounded-xl bg-[#111622] border border-[#242D40] space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-blue-400" />
                  Technician Workshop Build Sheet
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Step 1: Cut Length */}
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#232D42] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-300 uppercase tracking-wider">Step 1 · Cut Hose</span>
                      <span className="font-mono text-emerald-400 font-bold tabular-nums">
                        {autoConfig.cutLengthMm} mm
                      </span>
                    </div>
                    <div className="text-slate-300 font-mono text-[11px] tabular-nums">
                      OAL {overallLengthMm} − End A ({autoConfig.endADeductionMm} mm) − End B ({autoConfig.endBDeductionMm} mm)
                    </div>
                    <div className="text-slate-400">
                      Cut square with abrasive/toothless saw and clean bore with foam projectile before assembly.
                    </div>
                  </div>

                  {/* Step 2: Skiving & Bend Radius */}
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#232D42] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-300 uppercase tracking-wider">Step 2 · Skive & Routing</span>
                      <span className="font-mono text-white font-bold tabular-nums">
                        Min Bend: {autoConfig.bestHose?.minBendRadiusMm ?? 'Verify'} mm
                      </span>
                    </div>
                    <div className="text-amber-300 font-mono text-[11px]">
                      Skiving: {autoConfig.skiveRequirement}
                    </div>
                    <div className="text-slate-400">
                      Mark insertion depth{autoConfig.endA.crimpSpec?.insertionDepthMm ? ` (${autoConfig.endA.crimpSpec.insertionDepthMm} mm)` : ' per manufacturer chart'} on hose cover.
                    </div>
                  </div>

                  {/* Step 3: Crimp Spec */}
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#232D42] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-300 uppercase tracking-wider">Step 3 · Crimp OD & Die</span>
                      <span className={`font-mono font-bold tabular-nums ${autoConfig.endA.crimpSpec ? 'text-white' : 'text-amber-400'}`}>
                        {autoConfig.endA.crimpSpec
                          ? `${autoConfig.endA.crimpSpec.crimpDiameterMm} ± ${autoConfig.endA.crimpSpec.tolMm} mm`
                          : 'Verify Crimp Chart'}
                      </span>
                    </div>
                    {autoConfig.endA.crimpSpec ? (
                      <div className="text-slate-300 font-mono text-[11px]">
                        Die: {autoConfig.endA.crimpSpec.dieSet} · Mach: {autoConfig.endA.crimpSpec.machine}
                      </div>
                    ) : (
                      <div className="text-amber-300 text-[11px]">
                        No CrimpSpec loaded for this hose + fitting — confirm die & crimp OD in manufacturer chart before crimping.
                      </div>
                    )}
                  </div>

                  {/* Step 4: Clocking & Final Inspection */}
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#232D42] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-300 uppercase tracking-wider">Step 4 · Clocking & Inspect</span>
                      <span className="font-mono text-slate-200 font-bold tabular-nums">
                        {autoConfig.needsClockingConfirmation ? `${clockingDeg}° CW` : 'Standard'}
                      </span>
                    </div>
                    <div className="text-slate-400">
                      Verify crimp OD at 2 points 90° apart, cap both ends cleanly, and never use PTFE tape on JIC/BSPP/ORFS flares.
                    </div>
                  </div>
                </div>

                {/* Recommended Protection & Seal Accessories */}
                {autoConfig.recommendedAccessories.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-[#232D42] space-y-2 text-xs">
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5" />
                      Recommended Protection & Seal Accessories
                    </div>
                    <div className="space-y-1.5">
                      {autoConfig.recommendedAccessories.map((acc, i) => (
                        <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-t border-[#1B2233] pt-1.5 first:border-t-0 first:pt-0">
                          <span className="font-semibold text-white">{acc.name}</span>
                          <span className="text-slate-400">{acc.reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Honest Bill of Materials Table */}
              <div className="p-5 rounded-xl bg-[#111622] border border-[#242D40] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <PackageCheck className="w-4 h-4 text-emerald-400" />
                    Bill of Materials & Hazmat Stock
                  </h3>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {autoConfig.bomRows.length} Line Item{autoConfig.bomRows.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-[#232D42]">
                    <thead className="bg-[#0B0F17] text-slate-400 border-b border-[#232D42]">
                      <tr>
                        <th className="p-2.5">Component</th>
                        <th className="p-2.5">Part / SKU</th>
                        <th className="p-2.5">Qty</th>
                        <th className="p-2.5">Stock Status</th>
                        <th className="p-2.5">Warehouse Bin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2536] font-mono">
                      {autoConfig.bomRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-2.5 font-sans">
                            <div className="font-medium text-white">{row.role}</div>
                            <div className="text-[11px] text-slate-400">{row.description}</div>
                          </td>
                          <td className="p-2.5 text-blue-300">{row.partNumber}</td>
                          <td className="p-2.5 text-slate-200 tabular-nums">{row.qtyDisplay}</td>
                          <td
                            className={`p-2.5 font-sans font-semibold ${
                              row.inStock
                                ? 'text-emerald-400'
                                : row.stockLabel.includes('Verify')
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                            }`}
                          >
                            {row.stockLabel}
                          </td>
                          <td className="p-2.5 text-slate-300">{row.warehouseBin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. MODE 2: FITTING COMBINATION WORKFLOW (NO HOSE)                     */}
      {/* ===================================================================== */}
      {activeMode === 'fitting' && (
        <div className="space-y-6">
          {/* Quick Presets Bar */}
          <div className="p-4 rounded-xl bg-[#111622] border border-[#242D40] space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <LinkIcon className="w-4 h-4 text-blue-400" />
                Common Workshop Fitting Scenarios
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_FITTING_PRESETS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyFittingPreset(p)}
                    className="px-2.5 py-1 rounded bg-[#182133] hover:bg-[#222E47] border border-[#2B3A57] text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Side A & Side B inputs */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 rounded-xl bg-[#111622] border border-[#242D40] space-y-5">
                <div className="border-b border-[#222B3D] pb-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <LinkIcon className="w-4 h-4 text-blue-400" />
                    Side A (Port or First Fitting)
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2 space-y-1">
                    <label className="text-slate-400 font-medium">Standard</label>
                    <select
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
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                    >
                      {COMMON_STANDARDS.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">Dash Size</label>
                    <select
                      value={sideA.dashSize}
                      onChange={(e) => setSideA({ ...sideA, dashSize: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono"
                    >
                      {DASH_SIZE_OPTIONS.map((d) => (
                        <option key={d} value={d}>-{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">Gender</label>
                    {isFlangeStandard(sideA.standard) ? (
                      <div className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-blue-300 font-medium">
                        Flange Head (4-Bolt)
                      </div>
                    ) : (
                      <select
                        value={sideA.gender}
                        onChange={(e) => setSideA({ ...sideA, gender: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                      >
                        <option value="MALE">Male (External Thread)</option>
                        <option value="FEMALE">Female (Internal / Swivel)</option>
                      </select>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-b border-[#222B3D] py-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <LinkIcon className="w-4 h-4 text-emerald-400" />
                    Side B (Mating Fitting or Target End)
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#182133] hover:bg-[#222E47] border border-[#2B3A57] text-[11px] text-emerald-300 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Same Standard
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2 space-y-1">
                    <label className="text-slate-400 font-medium">Standard</label>
                    <select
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
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                    >
                      {COMMON_STANDARDS.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">Dash Size</label>
                    <select
                      value={sideB.dashSize}
                      onChange={(e) => setSideB({ ...sideB, dashSize: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono"
                    >
                      {DASH_SIZE_OPTIONS.map((d) => (
                        <option key={d} value={d}>-{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-400 font-medium">Gender</label>
                    {isFlangeStandard(sideB.standard) ? (
                      <div className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-emerald-300 font-medium">
                        Flange Head (4-Bolt)
                      </div>
                    ) : (
                      <select
                        value={sideB.gender}
                        onChange={(e) => setSideB({ ...sideB, gender: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white"
                      >
                        <option value="MALE">Male (External Thread)</option>
                        <option value="FEMALE">Female (Internal / Swivel)</option>
                      </select>
                    )}
                  </div>
                </div>

                {/* System Pressure with BAR / PSI Switch */}
                <div className="border-t border-[#222B3D] pt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-400 font-medium">System Operating Pressure</label>
                    <div className="flex text-[10px] rounded bg-[#0A0D14] border border-[#253045]">
                      <button
                        type="button"
                        onClick={() => setPressureUnit('BAR')}
                        className={`px-1.5 py-0.5 rounded cursor-pointer ${pressureUnit === 'BAR' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'}`}
                      >
                        BAR
                      </button>
                      <button
                        type="button"
                        onClick={() => setPressureUnit('PSI')}
                        className={`px-1.5 py-0.5 rounded cursor-pointer ${pressureUnit === 'PSI' ? 'bg-blue-600 text-white font-bold' : 'text-slate-400'}`}
                      >
                        PSI
                      </button>
                    </div>
                  </div>
                  <input
                    type="number"
                    value={fittingPressureDisplay}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFittingPressureBar(pressureUnit === 'BAR' ? v : Math.round(v / 14.5038));
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0F17] border border-[#253045] text-white font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Right: Combination Solution & Guide */}
            <div className="lg:col-span-7 space-y-4">
              {/* Verdict Banner */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  fittingSolution.verdict === 'GREEN'
                    ? 'bg-emerald-950/40 border-emerald-700/80 text-emerald-200'
                    : fittingSolution.verdict === 'AMBER'
                      ? 'bg-amber-950/40 border-amber-700/80 text-amber-200'
                      : 'bg-rose-950/40 border-rose-700/80 text-rose-200'
                }`}
              >
                {fittingSolution.verdict === 'GREEN' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : fittingSolution.verdict === 'RED' ? (
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                    <span>{fittingSolution.headline}</span>
                    <span className="text-xs font-mono text-slate-300 font-normal tabular-nums">
                      · {fittingSolution.leakPointsCount} joint{fittingSolution.leakPointsCount === 1 ? '' : 's'} · {fittingSolution.maxPressureBar} bar max
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">{fittingSolution.summaryExplanation}</div>
                </div>
              </div>

              {/* Pressure Safety Warning */}
              {!fittingSolution.pressureSufficient && fittingSolution.pressureWarning && (
                <div className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-700/80 text-xs text-rose-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-rose-300">Pressure Rating Exceeded</div>
                    <div className="mt-0.5">{fittingSolution.pressureWarning}</div>
                  </div>
                </div>
              )}

              {/* Look-alike Physical Check Warning */}
              {fittingSolution.lookalikeWarning && (
                <div className="p-3.5 rounded-lg bg-amber-950/40 border border-amber-700/80 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-amber-300">Physical Verification Alert</div>
                    <div className="mt-0.5">{fittingSolution.lookalikeWarning}</div>
                  </div>
                </div>
              )}

              {/* Visual Bridge Diagram */}
              <div className="p-6 rounded-xl bg-[#0B0F17] border border-[#232D42] space-y-4">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Visual Connection Pathfinder
                </span>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center">
                  <div className="w-full sm:w-1/3 p-3.5 rounded-lg bg-[#141B2B] border border-[#263554] space-y-1">
                    <div className="text-[11px] uppercase tracking-wider text-blue-400 font-bold">Side A</div>
                    <div className="font-bold text-sm text-white">
                      {sideA.standard.replace(/_/g, ' ')} -{sideA.dashSize}
                    </div>
                    <div className="text-xs text-slate-400">
                      {sideA.gender === 'FLANGE_HEAD' ? 'Flange Head' : sideA.gender}
                    </div>
                  </div>

                  <ArrowRight className="w-5 h-5 text-slate-500 shrink-0 rotate-90 sm:rotate-0" />

                  <div className="w-full sm:w-1/3 p-3.5 rounded-lg bg-[#1A2338] border border-blue-500/50 space-y-1">
                    <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold">
                      {fittingSolution.solutionType.replace(/_/g, ' ')}
                    </div>
                    <div className="font-bold text-sm text-white font-mono">
                      {fittingSolution.components.map((c) => c.partNumber).join(' + ')}
                    </div>
                    <div className="text-xs text-slate-300">
                      {fittingSolution.components.length === 1 && fittingSolution.components[0].role === 'DIRECT_MATE'
                        ? '0 Extra Adapters (Direct)'
                        : `${fittingSolution.components.length} Part(s) · ${
                            fittingSolution.components.every((c) => c.inStock)
                              ? 'In Hazmat Stock'
                              : 'Verify Stock / Source'
                          }`}
                    </div>
                  </div>

                  <ArrowRight className="w-5 h-5 text-slate-500 shrink-0 rotate-90 sm:rotate-0" />

                  <div className="w-full sm:w-1/3 p-3.5 rounded-lg bg-[#141B2B] border border-[#263554] space-y-1">
                    <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold">Side B</div>
                    <div className="font-bold text-sm text-white">
                      {sideB.standard.replace(/_/g, ' ')} -{sideB.dashSize}
                    </div>
                    <div className="text-xs text-slate-400">
                      {sideB.gender === 'FLANGE_HEAD' ? 'Flange Head' : sideB.gender}
                    </div>
                  </div>
                </div>
              </div>

              {/* Assembly Procedure & Seal Guidance */}
              <div className="p-5 rounded-xl bg-[#111622] border border-[#242D40] space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-blue-400" />
                  Technician Assembly & Sealing Procedure
                </h3>

                <div className="p-2.5 rounded bg-blue-950/30 border border-blue-800/40 text-xs text-blue-200">
                  <span className="font-bold">Seal Note: </span>
                  {fittingSolution.sealGuidance}
                </div>

                <div className="space-y-2 text-xs">
                  {fittingSolution.assemblySteps.map((step, idx) => (
                    <div key={idx} className="p-2.5 rounded bg-[#0B0F17] border border-[#212B3D] text-slate-300 flex items-start gap-2">
                      <span className="font-bold text-blue-400 font-mono">{idx + 1}.</span>
                      <span>{step.replace(/^\d+\.\s*/, '')}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Parts to Pull From Hazmat Inventory */}
              <div className="p-5 rounded-xl bg-[#111622] border border-[#242D40] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <PackageCheck className="w-4 h-4 text-emerald-400" />
                    Required Parts & Real Stock Status
                  </h3>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    Rated Limit: {fittingSolution.maxPressureBar} bar
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-[#232D42]">
                    <thead className="bg-[#0B0F17] text-slate-400 border-b border-[#232D42]">
                      <tr>
                        <th className="p-2.5">Component</th>
                        <th className="p-2.5">Part #</th>
                        <th className="p-2.5">Hazmat Code</th>
                        <th className="p-2.5">Stock Status</th>
                        <th className="p-2.5">Warehouse Bin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2536] font-mono">
                      {fittingSolution.components.map((c) => (
                        <tr key={c.id}>
                          <td className="p-2.5 font-sans">
                            <div className="font-medium text-white">{c.name}</div>
                            <div className="text-[11px] text-slate-400">{c.sealNote}</div>
                          </td>
                          <td className="p-2.5 text-blue-300">{c.partNumber}</td>
                          <td className="p-2.5 text-slate-300">{c.hazmatCode || '—'}</td>
                          <td
                            className={`p-2.5 font-sans font-semibold ${
                              c.inStock
                                ? 'text-emerald-400'
                                : c.stockStatusLabel.includes('Verify')
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                            }`}
                          >
                            {c.stockStatusLabel}
                            {c.qtyOnHand !== null ? ` (${c.qtyOnHand} qty)` : ''}
                          </td>
                          <td className="p-2.5 text-slate-300">{c.warehouseBin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Alternative Connection Options */}
              {fittingSolution.alternatives && fittingSolution.alternatives.length > 0 && (
                <div className="p-4 rounded-xl bg-[#0B0F17] border border-[#232D42] space-y-2 text-xs">
                  <div className="font-bold text-slate-300">Alternative Connection Options:</div>
                  {fittingSolution.alternatives.map((alt, idx) => (
                    <div key={idx} className="p-3 rounded bg-[#111622] border border-[#242D40] space-y-1">
                      <div className="font-bold text-white flex items-center justify-between">
                        <span>{alt.title}</span>
                        <span className="font-mono text-slate-400 tabular-nums">{alt.leakPointsCount} joint(s)</span>
                      </div>
                      <div className="text-slate-400">{alt.description}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. COLLAPSIBLE ENGINEERING GOVERNANCE & TRACEABILITY                  */}
      {/* ===================================================================== */}
      <div className="rounded-xl bg-[#111622] border border-[#242D40] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowEngineeringDrawer(!showEngineeringDrawer)}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-[#161D2C] cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Engineering Rules Audit & Workshop Sign-Off ({evaluation.readiness})
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-slate-400 tabular-nums">
            <span>Pass: {evaluation.counts.pass}</span>
            <span>Pending: {evaluation.counts.pending}</span>
            <span>Fail: {evaluation.counts.fail}</span>
            {showEngineeringDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {showEngineeringDrawer && (
          <div className="p-5 border-t border-[#242D40] space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[#0B0F18] border border-[#253045] space-y-1.5">
              <div className="font-bold text-blue-300">Cut Length Formula (R-GEO-02)</div>
              <div className="font-mono text-white">{evaluation.cutLengthResult.formulaText}</div>
              {evaluation.cutLengthResult.sources.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-1 font-mono text-slate-300">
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
                <div key={chk.ruleId} className="p-2.5 rounded bg-[#0B0F17] border border-[#212B3D] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-300">{chk.ruleId} · {chk.title}</span>
                    <span
                      className={`text-[11px] font-bold ${
                        chk.status === 'Pass'
                          ? 'text-emerald-400'
                          : chk.status === 'Fail'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>
                  <div className="text-slate-400">{chk.message}</div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-[#0B0F18] border border-[#253045] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Workshop Role:</span>
                <div className="flex rounded bg-[#111622] border border-[#273248]">
                  {(['Builder', 'Approver', 'Admin'] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCurrentRole(r)}
                      className={`px-3 py-1 text-xs font-semibold cursor-pointer ${
                        currentRole === r ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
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
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                  >
                    Release Assembly for Workshop
                  </button>
                )}
                {state.readiness === 'Released' && (
                  <span className="text-emerald-300 font-bold">
                    Released by {state.approverName || 'Approver'}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 5. UTILITY MODALS                                                     */}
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
