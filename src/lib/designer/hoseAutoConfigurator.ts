import {
  ComponentGeometryAngle,
  CrimpSpec,
  DataLayerFitting,
  DataLayerHose,
  DataLayerStockItem,
  EXACT_STOCK_STATUS_LABELS,
  ThreadStandardKey,
  VersionedDataLayer,
} from '../../types/designer';
import { StockItemRecord } from '../../types/fitting';
import {
  DesignerInventoryContext,
  resolveStockItemForFitting,
  resolveStockItemForHose,
} from './stockMatcher';
import {
  FittingCombinationSolution,
  FittingComponentItem,
  formatStandardName,
  solveFittingCombination,
} from './fittingCombiner';
import { findGreaseNippleForSpec } from '../../data/greaseNipplesCatalogue';

export interface HoseEndDesiredSpec {
  standard: ThreadStandardKey;
  dashSize: number; // e.g. 8, 12, 16
  gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD';
  angle: ComponentGeometryAngle; // 'Straight' | '45°' | '90°'
}

export interface AutoConfiguredEndResult {
  end: 'A' | 'B';
  hoseEndFitting: DataLayerFitting | null;
  hoseEndDisplayCode: string;
  hoseEndDescription: string;
  hoseEndStock: DataLayerStockItem | null;
  adapterLayerFittings: DataLayerFitting[]; // matching dataLayer adapter IDs when present
  inBetweenSolution: FittingCombinationSolution | null; // non-null if an in-between adapter/jump fitting/reducer is needed
  inBetweenSummary: string;
  crimpSpec: CrimpSpec | null;
  isDirectConnection: boolean;
}

export interface HoseBomRow {
  role: string;
  partNumber: string;
  description: string;
  qtyDisplay: string;
  inStock: boolean;
  stockLabel: string;
  warehouseBin: string;
}

export interface AutoHoseConfigResult {
  bestHose: DataLayerHose | null;
  hoseStock: DataLayerStockItem | null;
  hoseSelectionReason: string;
  pressureExceeded: boolean;
  pressureWarning: string | null;
  endA: AutoConfiguredEndResult;
  endB: AutoConfiguredEndResult;
  effectiveMaxPressureBar: number | null;
  cutLengthMm: number;
  endADeductionMm: number;
  endBDeductionMm: number;
  skiveRequirement: string;
  needsClockingConfirmation: boolean;
  recommendedAccessories: Array<{ name: string; reason: string }>;
  bomRows: HoseBomRow[];
}

function normalizeStdToken(std: string): ThreadStandardKey {
  const u = (std || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (u === 'JIC' || u === 'JIC37') return 'JIC_37';
  if (u === 'ORFS' || u === 'SAEORFS') return 'SAE_ORFS';
  if (u === 'BSPP' || u === 'BSP') return 'BSPP';
  if (u === 'BSPT') return 'BSPT';
  if (u === 'NPT' || u === 'NPTF') return 'NPT';
  if (u === 'SAEJ1926' || u === 'SAEORB' || u === 'ORB') return 'SAE_ORB';
  if (u === 'DIN24L' || u === 'DKOL') return 'DIN_24_LIGHT';
  if (u === 'DIN24S' || u === 'DKOS') return 'DIN_24_HEAVY';
  if (u === 'SAEC61' || u === 'SAEFLANGE61') return 'SAE_FLANGE_61';
  if (u === 'SAEC62' || u === 'SAEFLANGE62') return 'SAE_FLANGE_62';
  if (u === 'KOMATSU30') return 'KOMATSU_30';
  if (u.includes('GREASE') || u.includes('NIPPLE') || u.includes('71412')) return 'GREASE_NIPPLE';
  return 'JIC_37';
}

function angleToDeg(angle: ComponentGeometryAngle): 0 | 45 | 90 {
  if (angle === '90°') return 90;
  if (angle === '45°') return 45;
  return 0;
}

function formatDash(d: number): string {
  return d < 10 ? `0${d}` : `${d}`;
}

function resolveBestEndConfiguration(
  end: 'A' | 'B',
  desired: HoseEndDesiredSpec,
  hose: DataLayerHose | null,
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[],
  erpRecords: StockItemRecord[],
  inventoryContext: DesignerInventoryContext,
  requiredPressureBar: number
): AutoConfiguredEndResult {
  const targetHoseDash = hose?.dashSize ?? desired.dashSize;
  const targetAngleDeg = angleToDeg(desired.angle);
  const hoseEnds = dataLayer.fittings.filter((f) => !f.retired && f.role === 'hose_end' && f.hoseDash === targetHoseDash);
  const activeAdapters = dataLayer.fittings.filter((f) => !f.retired && f.role !== 'hose_end');

  const isApprovedForHose = (f: DataLayerFitting): boolean => {
    if (!hose) return false;
    return dataLayer.approvedCombos.some((c) => !c.retired && c.hoseId === hose.id && c.fittingId === f.id);
  };

  const hasCrimpForHose = (f: DataLayerFitting): CrimpSpec | null => {
    if (!hose) return null;
    return dataLayer.crimpSpecs.find((c) => !c.retired && c.hoseId === hose.id && c.fittingId === f.id) || null;
  };

  // 1. Score direct hose-end fittings matching desired standard, dash, gender, and angle
  const scoreHoseEnd = (f: DataLayerFitting): number => {
    let score = 0;
    const fStd = normalizeStdToken(f.connection.standard);
    const fDash = f.connection.dashSize ?? f.hoseDash;
    const fGender = f.connection.gender === 'male' ? 'MALE' : f.connection.gender === 'flange' ? 'FLANGE_HEAD' : 'FEMALE';
    const fAngle = f.angleDeg ?? 0;

    if (fStd === desired.standard) score += 100;
    if (fDash === desired.dashSize) score += 50;
    if (fGender === desired.gender) score += 30;
    if (fAngle === targetAngleDeg) score += 25;
    if (isApprovedForHose(f)) score += 20;
    if (hasCrimpForHose(f)) score += 15;
    if (f.ratedPressureBar >= requiredPressureBar) score += 10;
    const stock = resolveStockItemForFitting(f, stockPool, erpRecords);
    if (stock.status === 'in_stock') score += 8;
    return score;
  };

  const sortedEnds = [...hoseEnds].sort((a, b) => scoreHoseEnd(b) - scoreHoseEnd(a));
  const bestEnd = sortedEnds[0] || null;

  if (bestEnd) {
    const fStd = normalizeStdToken(bestEnd.connection.standard);
    const fDash = bestEnd.connection.dashSize ?? bestEnd.hoseDash;
    const fGender = bestEnd.connection.gender === 'male' ? 'MALE' : bestEnd.connection.gender === 'flange' ? 'FLANGE_HEAD' : 'FEMALE';
    const fAngle = bestEnd.angleDeg ?? 0;
    const crimp = hasCrimpForHose(bestEnd);
    const stock = resolveStockItemForFitting(bestEnd, stockPool, erpRecords);

    const exactMatch =
      fStd === desired.standard &&
      fDash === desired.dashSize &&
      fGender === desired.gender &&
      fAngle === targetAngleDeg;

    if (exactMatch) {
      return {
        end,
        hoseEndFitting: bestEnd,
        hoseEndDisplayCode: bestEnd.manufacturerCode,
        hoseEndDescription: bestEnd.description,
        hoseEndStock: stock,
        adapterLayerFittings: [],
        inBetweenSolution: null,
        inBetweenSummary: `Direct crimp fitting (${bestEnd.manufacturerCode}) — no in-between adapters required.`,
        crimpSpec: crimp,
        isDirectConnection: true,
      };
    }

    // Need an in-between connection (adapter / jump fitting / reducer / gender changer / angle)
    // First check if a single DataLayerFitting adapter already bridges the port & hose end
    const dataAdapterMatch = activeAdapters.find((a) => {
      const s1 = normalizeStdToken(a.connection.standard);
      const d1 = a.connection.dashSize ?? 0;
      const s2 = a.secondaryConnection ? normalizeStdToken(a.secondaryConnection.standard) : s1;
      const d2 = a.secondaryConnection?.dashSize ?? d1;
      return (
        ((s1 === desired.standard && d1 === desired.dashSize) && (s2 === fStd && d2 === fDash)) ||
        ((s2 === desired.standard && d2 === desired.dashSize) && (s1 === fStd && d1 === fDash))
      );
    });

    // Solve cleanly using fittingCombiner between the desired End connection and the available hose-end fitting
    // Notice: if desired is e.g. BSPP Male -12 and hose end is JIC Female -12, we bridge desired port (female/male mate) to hose end!
    const inBetweenSolution = solveFittingCombination(
      {
        standard: desired.standard,
        dashSize: formatDash(desired.dashSize),
        gender: desired.gender,
        geometry: desired.angle,
      },
      {
        standard: fStd,
        dashSize: formatDash(fDash),
        gender: fGender,
        geometry: fAngle === 90 ? '90°' : fAngle === 45 ? '45°' : 'Straight',
      },
      inventoryContext,
      requiredPressureBar
    );

    const needsAngleNote =
      fAngle !== targetAngleDeg
        ? ` (Includes ${desired.angle} sweep / swivel elbow)`
        : '';

    return {
      end,
      hoseEndFitting: bestEnd,
      hoseEndDisplayCode: bestEnd.manufacturerCode,
      hoseEndDescription: bestEnd.description,
      hoseEndStock: stock,
      adapterLayerFittings: dataAdapterMatch ? [dataAdapterMatch] : [],
      inBetweenSolution,
      inBetweenSummary: `${inBetweenSolution.headline}${needsAngleNote} — bridges ${formatStandardName(desired.standard)} -${formatDash(desired.dashSize)} (${desired.gender}) to hose fitting ${bestEnd.manufacturerCode}.`,
      crimpSpec: crimp,
      isDirectConnection: false,
    };
  }

  // Fallback when dataLayer has no hose-end fitting for this dash size (e.g., -02, -04, -06, -20, -24, -32 in sample layer)
  if (desired.standard === 'GREASE_NIPPLE') {
    const spec = findGreaseNippleForSpec(formatDash(desired.dashSize), desired.angle);
    if (spec) {
      const displayCode = spec.nippleShopCode || spec.umetaSteel || `GREASE-${formatDash(desired.dashSize)}`;
      const isJumpHoseEnd = desired.dashSize !== targetHoseDash;
      return {
        end,
        hoseEndFitting: null,
        hoseEndDisplayCode: displayCode,
        hoseEndDescription: `${spec.description}${spec.umetaSteel && spec.nippleShopCode ? ` (UMETA: ${spec.umetaSteel})` : ''}`,
        hoseEndStock: null,
        adapterLayerFittings: [],
        inBetweenSolution: isJumpHoseEnd
          ? solveFittingCombination(
              { standard: 'GREASE_NIPPLE', dashSize: formatDash(desired.dashSize), gender: desired.gender },
              { standard: 'BSPP', dashSize: formatDash(targetHoseDash), gender: desired.gender === 'MALE' ? 'FEMALE' : 'MALE' },
              inventoryContext,
              requiredPressureBar
            )
          : null,
        inBetweenSummary: isJumpHoseEnd
          ? `Connect -${formatDash(targetHoseDash)} hose end via adapter to ${displayCode} (${spec.threadOrShank}).`
          : `Verified ${spec.series} grease nipple (${displayCode}, ${spec.threadOrShank}, ${spec.angle}) — ${spec.source}.`,
        crimpSpec: null,
        isDirectConnection: !isJumpHoseEnd,
      };
    }
  }

  const fallbackCode = `${desired.standard.split('_')[0]}${desired.gender === 'MALE' ? 'M' : 'F'}${desired.angle === '90°' ? '90' : desired.angle === '45°' ? '45' : ''}-${formatDash(desired.dashSize)}-${formatDash(targetHoseDash)}`;
  const isJumpHoseEnd = desired.dashSize !== targetHoseDash;

  return {
    end,
    hoseEndFitting: null,
    hoseEndDisplayCode: fallbackCode,
    hoseEndDescription: `${formatStandardName(desired.standard)} ${desired.gender === 'MALE' ? 'Male' : 'Female'} ${desired.angle} (-${formatDash(desired.dashSize)} end on -${formatDash(targetHoseDash)} hose)`,
    hoseEndStock: null,
    adapterLayerFittings: [],
    inBetweenSolution: isJumpHoseEnd
      ? solveFittingCombination(
          { standard: desired.standard, dashSize: formatDash(desired.dashSize), gender: desired.gender },
          { standard: desired.standard, dashSize: formatDash(targetHoseDash), gender: desired.gender === 'MALE' ? 'FEMALE' : 'MALE' },
          inventoryContext,
          requiredPressureBar
        )
      : null,
    inBetweenSummary: isJumpHoseEnd
      ? `Use jump-size hose tail (-${formatDash(targetHoseDash)} hose to -${formatDash(desired.dashSize)} ${formatStandardName(desired.standard)}) or verify manufacturer crimp spec externally.`
      : `Standard -${formatDash(targetHoseDash)} ${formatStandardName(desired.standard)} ${desired.angle} hose insert (Verify CrimpSpec & stock before building).`,
    crimpSpec: null,
    isDirectConnection: !isJumpHoseEnd,
  };
}

/**
 * Automatically configures the best hydraulic hose, end fittings, in-between adapters/jump fittings,
 * ferrule, crimp specs, and real stock BOM based on simple technician inputs.
 */
export function autoConfigureHoseAssembly(params: {
  hoseDash: number;
  requiredPressureBar: number;
  overallLengthMm: number;
  highImpulseDuty: boolean;
  abrasionEnvironment: 'STANDARD' | 'HIGH_ABRASION' | 'HIGH_HEAT';
  endA: HoseEndDesiredSpec;
  endB: HoseEndDesiredSpec;
  dataLayer: VersionedDataLayer;
  stockPool: DataLayerStockItem[];
  erpRecords: StockItemRecord[];
  inventoryContext: DesignerInventoryContext;
  manualHoseId?: string | null;
}): AutoHoseConfigResult {
  const {
    hoseDash,
    requiredPressureBar,
    overallLengthMm,
    highImpulseDuty,
    abrasionEnvironment,
    endA,
    endB,
    dataLayer,
    stockPool,
    erpRecords,
    inventoryContext,
    manualHoseId,
  } = params;

  const activeHoses = dataLayer.hoses.filter((h) => !h.retired);
  const hosesForDash = activeHoses.filter((h) => h.dashSize === hoseDash);

  // Pick best hose:
  // 1. Must match dashSize (or manual if matching dashSize)
  // 2. Prefer hoses that meet requiredPressureBar
  // 3. If highImpulseDuty, prefer impulseRated hoses
  // 4. Prefer hoses in stock, then lowest sufficient pressure (avoid excessive bend radius / stiffness)
  let bestHose: DataLayerHose | null = null;
  let pressureExceeded = false;
  let pressureWarning: string | null = null;
  let hoseSelectionReason = '';

  const manualMatch = manualHoseId
    ? hosesForDash.find((h) => h.id === manualHoseId)
    : undefined;

  if (hosesForDash.length > 0) {
    const meetingPressure = hosesForDash.filter((h) => h.workingPressureBar >= requiredPressureBar);
    if (meetingPressure.length === 0) {
      pressureExceeded = true;
      // Pick highest available pressure hose for that dash size to show the deficit clearly
      bestHose = [...hosesForDash].sort((a, b) => b.workingPressureBar - a.workingPressureBar)[0];
      pressureWarning = `PRESSURE EXCEEDS DATA LAYER: Requested ${requiredPressureBar} bar exceeds highest -${formatDash(hoseDash)} hose in data layer (${bestHose.partNumber} @ ${bestHose.workingPressureBar} bar). Upgrade hose spec externally or step up hose size/series.`;
      hoseSelectionReason = `${bestHose.partNumber} selected as highest-rated -${formatDash(hoseDash)} (${bestHose.workingPressureBar} bar), but it is BELOW ${requiredPressureBar} bar.`;
    } else if (manualMatch && manualMatch.workingPressureBar >= requiredPressureBar && (!highImpulseDuty || manualMatch.impulseRated)) {
      bestHose = manualMatch;
      hoseSelectionReason = `${bestHose.partNumber} (${bestHose.standard}) meets ${requiredPressureBar} bar (rated ${bestHose.workingPressureBar} bar).`;
    } else {
      const scored = [...meetingPressure].sort((a, b) => {
        if (highImpulseDuty && Boolean(a.impulseRated) !== Boolean(b.impulseRated)) {
          return a.impulseRated ? -1 : 1;
        }
        const stA = resolveStockItemForHose(a, stockPool, erpRecords).status === 'in_stock' ? 1 : 0;
        const stB = resolveStockItemForHose(b, stockPool, erpRecords).status === 'in_stock' ? 1 : 0;
        if (stA !== stB) return stB - stA;
        return a.workingPressureBar - b.workingPressureBar;
      });
      bestHose = scored[0];
      hoseSelectionReason = `Auto-picked ${bestHose.partNumber} (${bestHose.standard}, rated ${bestHose.workingPressureBar} bar) for -${formatDash(hoseDash)} @ ${requiredPressureBar} bar${highImpulseDuty && bestHose.impulseRated ? ' + impulse duty' : ''}.`;
    }
  } else {
    hoseSelectionReason = `No -${formatDash(hoseDash)} hose loaded in data layer — verify hose series & crimp chart externally.`;
  }

  const hoseStock = bestHose ? resolveStockItemForHose(bestHose, stockPool, erpRecords) : null;

  const endAResult = resolveBestEndConfiguration(
    'A',
    endA,
    bestHose,
    dataLayer,
    stockPool,
    erpRecords,
    inventoryContext,
    requiredPressureBar
  );
  const endBResult = resolveBestEndConfiguration(
    'B',
    endB,
    bestHose,
    dataLayer,
    stockPool,
    erpRecords,
    inventoryContext,
    requiredPressureBar
  );

  // Effective assembly max pressure = min(hose, End A fitting, End B fitting, in-between adapters)
  const caps: number[] = [];
  if (bestHose) caps.push(bestHose.workingPressureBar);
  if (endAResult.hoseEndFitting) caps.push(endAResult.hoseEndFitting.ratedPressureBar);
  if (endBResult.hoseEndFitting) caps.push(endBResult.hoseEndFitting.ratedPressureBar);
  if (endAResult.inBetweenSolution) caps.push(endAResult.inBetweenSolution.maxPressureBar);
  if (endBResult.inBetweenSolution) caps.push(endBResult.inBetweenSolution.maxPressureBar);
  const effectiveMaxPressureBar = caps.length > 0 ? Math.min(...caps) : null;

  if (!pressureWarning && effectiveMaxPressureBar !== null && effectiveMaxPressureBar < requiredPressureBar) {
    pressureExceeded = true;
    pressureWarning = `COMPONENT PRESSURE LIMIT: Limiting fitting/adapter is rated ${effectiveMaxPressureBar} bar, below requested ${requiredPressureBar} bar.`;
  }

  const endADeductionMm = endAResult.hoseEndFitting?.deductionMm ?? 35;
  const endBDeductionMm = endBResult.hoseEndFitting?.deductionMm ?? 35;
  const cutLengthMm = Math.max(80, overallLengthMm - endADeductionMm - endBDeductionMm);

  const skiveRequirement =
    endAResult.crimpSpec?.skiveRequirement ||
    endBResult.crimpSpec?.skiveRequirement ||
    (bestHose?.standard.includes('4SH') || bestHose?.standard.includes('4SP')
      ? 'Check Skive Chart (Spiral Hose)'
      : 'Check Hose Spec (Typical No-Skive)');

  const needsClockingConfirmation =
    endA.angle !== 'Straight' && endB.angle !== 'Straight';

  // Recommended accessories
  const recommendedAccessories: Array<{ name: string; reason: string }> = [];
  if (abrasionEnvironment === 'HIGH_ABRASION') {
    recommendedAccessories.push({
      name: `Heavy-Duty Spiral Abrasion Guard (-${formatDash(hoseDash)} OD fit)`,
      reason: 'Prevents premature outer cover wear against booms, brackets, or frame edges.',
    });
  }
  if (abrasionEnvironment === 'HIGH_HEAT') {
    recommendedAccessories.push({
      name: `Silicone Coated Firesleeve (-${formatDash(hoseDash)})`,
      reason: 'Protects hydraulic tube & cover near exhaust manifolds, turbos, or hot engines.',
    });
  }
  if (endA.standard === 'BSPP' && endA.gender === 'MALE' || endB.standard === 'BSPP' && endB.gender === 'MALE') {
    recommendedAccessories.push({
      name: 'Dowty Bonded Seal Washer(s)',
      reason: 'Required under BSPP parallel male shoulder to seal flat port faces.',
    });
  }
  if (
    endA.standard === 'SAE_FLANGE_61' ||
    endA.standard === 'SAE_FLANGE_62' ||
    endB.standard === 'SAE_FLANGE_61' ||
    endB.standard === 'SAE_FLANGE_62'
  ) {
    recommendedAccessories.push({
      name: 'Split Flange Clamp Halves + Bolts + AS568 O-Ring Kit',
      reason: 'Matched to Code 61 / Code 62 bolt pattern and O-ring groove.',
    });
  }

  // Real Honest BOM Rows
  const bomRows: HoseBomRow[] = [];

  if (bestHose && hoseStock) {
    bomRows.push({
      role: `Hydraulic Hose (-${formatDash(hoseDash)})`,
      partNumber: hoseStock.sku || bestHose.partNumber,
      description: `${bestHose.manufacturer} ${bestHose.series} (${bestHose.standard}) · ${bestHose.workingPressureBar} bar`,
      qtyDisplay: `${(cutLengthMm / 1000).toFixed(2)} m (${cutLengthMm} mm cut)`,
      inStock: hoseStock.status === 'in_stock',
      stockLabel: EXACT_STOCK_STATUS_LABELS[hoseStock.status],
      warehouseBin: hoseStock.binLocation || hoseStock.warehouseLocation || 'Check Hose Rack',
    });
  } else {
    bomRows.push({
      role: `Hydraulic Hose (-${formatDash(hoseDash)})`,
      partNumber: `HOSE-${formatDash(hoseDash)}`,
      description: `Not in current data layer (${requiredPressureBar} bar required)`,
      qtyDisplay: `${(cutLengthMm / 1000).toFixed(2)} m`,
      inStock: false,
      stockLabel: 'Source Externally',
      warehouseBin: 'External Procurement',
    });
  }

  // End A Fitting
  bomRows.push({
    role: `End A Fitting (${endA.angle})`,
    partNumber: endAResult.hoseEndDisplayCode,
    description: endAResult.hoseEndDescription,
    qtyDisplay: '1 EA',
    inStock: endAResult.hoseEndStock?.status === 'in_stock',
    stockLabel: endAResult.hoseEndStock
      ? EXACT_STOCK_STATUS_LABELS[endAResult.hoseEndStock.status]
      : 'Verify Stock / Catalogue',
    warehouseBin: endAResult.hoseEndStock?.binLocation || endAResult.hoseEndStock?.warehouseLocation || 'Check Fitting Bin',
  });

  // End A In-Between Adapters/Jump Fittings
  if (endAResult.inBetweenSolution) {
    endAResult.inBetweenSolution.components.forEach((c: FittingComponentItem) => {
      bomRows.push({
        role: 'End A Adapter / Reducer',
        partNumber: c.partNumber,
        description: c.name,
        qtyDisplay: '1 EA',
        inStock: c.inStock,
        stockLabel: c.stockStatusLabel,
        warehouseBin: c.warehouseBin,
      });
    });
  }

  // End B Fitting
  bomRows.push({
    role: `End B Fitting (${endB.angle})`,
    partNumber: endBResult.hoseEndDisplayCode,
    description: endBResult.hoseEndDescription,
    qtyDisplay: '1 EA',
    inStock: endBResult.hoseEndStock?.status === 'in_stock',
    stockLabel: endBResult.hoseEndStock
      ? EXACT_STOCK_STATUS_LABELS[endBResult.hoseEndStock.status]
      : 'Verify Stock / Catalogue',
    warehouseBin: endBResult.hoseEndStock?.binLocation || endBResult.hoseEndStock?.warehouseLocation || 'Check Fitting Bin',
  });

  // End B In-Between Adapters/Jump Fittings
  if (endBResult.inBetweenSolution) {
    endBResult.inBetweenSolution.components.forEach((c: FittingComponentItem) => {
      bomRows.push({
        role: 'End B Adapter / Reducer',
        partNumber: c.partNumber,
        description: c.name,
        qtyDisplay: '1 EA',
        inStock: c.inStock,
        stockLabel: c.stockStatusLabel,
        warehouseBin: c.warehouseBin,
      });
    });
  }

  // Ferrules (only when verified from CrimpSpec!)
  const ferruleA = endAResult.crimpSpec?.ferruleId;
  const ferruleB = endBResult.crimpSpec?.ferruleId;
  if (ferruleA || ferruleB) {
    const label = ferruleA && ferruleB && ferruleA !== ferruleB ? `${ferruleA} / ${ferruleB}` : ferruleA || ferruleB || '';
    bomRows.push({
      role: 'Crimp Ferrule(s)',
      partNumber: label,
      description: 'Matched manufacturer crimp collar(s)',
      qtyDisplay: '2 EA',
      inStock: false,
      stockLabel: 'Verify Collar Shelf / Matched CrimpSpec',
      warehouseBin: `Ferrule Bin (-${formatDash(hoseDash)})`,
    });
  }

  return {
    bestHose,
    hoseStock,
    hoseSelectionReason,
    pressureExceeded,
    pressureWarning,
    endA: endAResult,
    endB: endBResult,
    effectiveMaxPressureBar,
    cutLengthMm,
    endADeductionMm,
    endBDeductionMm,
    skiveRequirement,
    needsClockingConfirmation,
    recommendedAccessories,
    bomRows,
  };
}
