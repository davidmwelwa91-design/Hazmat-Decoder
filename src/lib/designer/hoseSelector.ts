import {
  CustomerDesignRequirements,
  HoseCutCalculation,
  LengthUnit,
  ManufacturerFittingSpec,
  ManufacturerHoseSpec,
  PressureUnit,
} from '../../types/designer';
import { MANUFACTURER_HOSE_DATABASE } from '../../data/designerTechnicalDb';
import { MANUFACTURER_CRIMP_DATABASE } from '../../data/designerCrimpDb';

export function convertPressureToPsi(value: number, unit: PressureUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return unit === 'BAR' ? Math.round(value * 14.5038) : Math.round(value);
}

export function convertPressureToBar(value: number, unit: PressureUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return unit === 'PSI' ? Math.round((value / 14.5038) * 10) / 10 : Math.round(value * 10) / 10;
}

export function convertLengthToMm(value: number, unit: LengthUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  switch (unit) {
    case 'MM':
      return Math.round(value);
    case 'M':
      return Math.round(value * 1000);
    case 'IN':
      return Math.round(value * 25.4);
    case 'FT':
      return Math.round(value * 304.8);
    default:
      return Math.round(value * 1000);
  }
}

export interface EvaluatedHoseCandidate {
  hose: ManufacturerHoseSpec;
  eligible: boolean;
  score: number;
  passReasons: string[];
  disqualifyReasons: string[];
  advisoryNotes: string[];
}

export function evaluateHoseSelection(
  req: CustomerDesignRequirements,
  preferredHoseId?: string
): {
  candidates: EvaluatedHoseCandidate[];
  recommended: EvaluatedHoseCandidate | null;
  requiredPressurePsi: number;
  targetDash: string;
} {
  const operatingPsi = convertPressureToPsi(req.operatingPressure, req.pressureUnit);
  const spikePsi = req.maxSpikePressure
    ? convertPressureToPsi(req.maxSpikePressure, req.pressureUnit)
    : operatingPsi;
  const requiredPressurePsi = Math.max(operatingPsi, spikePsi);
  const targetDash = (req.preferredHoseDash || req.endA.dashSize || '-12').trim();

  const evaluated: EvaluatedHoseCandidate[] = MANUFACTURER_HOSE_DATABASE.map((hose) => {
    const passReasons: string[] = [];
    const disqualifyReasons: string[] = [];
    const advisoryNotes: string[] = [];
    let score = 100;

    // 1. Dash Size / Bore ID check
    if (hose.dashSize === targetDash) {
      score += 40;
      passReasons.push(`Exact hose dash match (${hose.dashSize} / ${hose.idInches})`);
    } else {
      disqualifyReasons.push(`Dash ${hose.dashSize} does not match target hose ID ${targetDash}`);
      score -= 80;
    }

    // 2. Maximum Working Pressure vs Operating & Surge Pressure
    if (requiredPressurePsi > 0) {
      if (hose.maxWorkingPressurePsi >= requiredPressurePsi) {
        const marginPct = Math.round(((hose.maxWorkingPressurePsi - requiredPressurePsi) / requiredPressurePsi) * 100);
        score += marginPct <= 25 ? 20 : 12;
        passReasons.push(
          `Rated ${hose.maxWorkingPressurePsi} PSI (${hose.maxWorkingPressureBar} bar) exceeds ${requiredPressurePsi} PSI demand (+${marginPct}%)`
        );
      } else {
        disqualifyReasons.push(
          `UNDER-RATED PRESSURE: ${hose.family} ${hose.dashSize} max WP is ${hose.maxWorkingPressurePsi} PSI (${hose.maxWorkingPressureBar} bar), below required ${requiredPressurePsi} PSI`
        );
        score -= 120;
      }
    }

    // 3. Hydraulic Medium Compatibility
    if (hose.compatibleMedia.includes(req.hydraulicMedium)) {
      score += 15;
      passReasons.push(`Tube compound approved for ${req.hydraulicMedium.replace(/_/g, ' ')}`);
    } else {
      disqualifyReasons.push(
        `Inner tube not approved for ${req.hydraulicMedium.replace(/_/g, ' ')}`
      );
      score -= 90;
    }

    // 4. Temperature Envelope Check
    if (req.operatingTempMinC < hose.minTempC) {
      disqualifyReasons.push(
        `Required low temp (${req.operatingTempMinC}°C) is below hose rating (${hose.minTempC}°C)`
      );
      score -= 70;
    }
    if (req.operatingTempMaxC > hose.maxTempC) {
      disqualifyReasons.push(
        `Required high temp (${req.operatingTempMaxC}°C) exceeds hose continuous limit (${hose.maxTempC}°C)`
      );
      score -= 70;
    }

    // 5. Special Environment (Non-conductive SAE 100R8 / Underground MSHA / High Abrasion)
    if (req.abrasionEnvironment === 'NON_CONDUCTIVE_ELECTRICAL' && !hose.nonConductive) {
      disqualifyReasons.push('Non-conductive SAE 100R7/R8 required for energized/aerial work');
      score -= 90;
    }
    if (req.abrasionEnvironment === 'UNDERGROUND_MSHA' && !hose.flameResistantMsha) {
      disqualifyReasons.push('MSHA flame-resistant cover required for underground mining');
      score -= 60;
    }
    if (req.abrasionEnvironment === 'HIGH_ABRASION_MINING' && /RockMaster|GoldenIso|MegaTuff|ToughCover|ShieldMaster/i.test(hose.abrasionCover)) {
      score += 18;
      passReasons.push(`Heavy-duty abrasion cover (${hose.abrasionCover})`);
    }

    // 6. Vacuum check
    if (req.vacuumRequired && hose.vacuumInHg < 15) {
      disqualifyReasons.push('Helical vacuum-rated hose (e.g. SAE 100R4) required for suction duty');
      score -= 80;
    }

    // 7. Minimum Bend Radius vs Routing Clearance
    if (req.minimumClearanceRadiusMm && req.minimumClearanceRadiusMm > 0) {
      if (req.minimumClearanceRadiusMm < hose.minBendRadiusMm) {
        disqualifyReasons.push(
          `Tight routing clearance (${req.minimumClearanceRadiusMm} mm) violates hose min bend radius (${hose.minBendRadiusMm} mm) — add 90°/45° elbow or compact hose`
        );
        score -= 45;
      } else {
        passReasons.push(`Bend radius ${hose.minBendRadiusMm} mm fits within ${req.minimumClearanceRadiusMm} mm clearance`);
      }
    }

    // 8. High Impulse Duty preference
    if (req.highImpulseDuty && hose.impulseCycles < 500000) {
      advisoryNotes.push(
        `Impulse endurance (${hose.impulseCycles.toLocaleString()} cycles) is standard braid; multi-spiral (1,000,000 cycles) recommended for heavy shock loads.`
      );
      score -= 10;
    }

    // Prefer hoses with verified manufacturer crimp charts & Hazmat/Gates/Manuli stock families
    const hasVerifiedCrimpChart = MANUFACTURER_CRIMP_DATABASE.some(
      (c) =>
        c.dashSize === hose.dashSize &&
        (c.hoseFamily.toUpperCase() === hose.family.toUpperCase() ||
          hose.family.toUpperCase().includes(c.hoseFamily.toUpperCase().split(' ')[0]))
    );
    if (hasVerifiedCrimpChart) {
      score += 6;
      passReasons.push('Verified manufacturer crimp chart available');
    }
    if (!hose.isDemoCatalogue) score += 20;
    if (/Hazmat|Gates|Manuli/i.test(hose.manufacturer)) score += 8;

    return {
      hose,
      eligible: disqualifyReasons.length === 0,
      score,
      passReasons,
      disqualifyReasons,
      advisoryNotes,
    };
  });

  evaluated.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.score - a.score;
  });

  const explicitPick = preferredHoseId
    ? evaluated.find((c) => c.hose.id === preferredHoseId) || null
    : null;

  const recommended = explicitPick || evaluated.find((c) => c.eligible) || evaluated[0] || null;

  return {
    candidates: evaluated,
    recommended,
    requiredPressurePsi,
    targetDash,
  };
}

export function calculateHoseCutLength(
  req: CustomerDesignRequirements,
  fittingA: ManufacturerFittingSpec,
  fittingB: ManufacturerFittingSpec,
  clockingDeg?: number
): HoseCutCalculation {
  const rawLengthMm =
    req.hoseLengthValue && req.hoseLengthValue > 0
      ? convertLengthToMm(req.hoseLengthValue, req.hoseLengthUnit)
      : 0;
  const endACutOffMm = fittingA.cutOffFactorMm || 38;
  const endBCutOffMm = fittingB.cutOffFactorMm || 38;
  const overallLengthMm = rawLengthMm;
  const cutHoseLengthMm =
    overallLengthMm > 0
      ? Math.max(50, overallLengthMm - endACutOffMm - endBCutOffMm)
      : 0;

  const toleranceMm = overallLengthMm <= 600 ? 3 : overallLengthMm <= 1500 ? 6 : 12;
  const effectiveClocking =
    clockingDeg !== undefined
      ? clockingDeg
      : req.orientationClockingDeg !== undefined
        ? req.orientationClockingDeg
        : fittingA.geometry !== 'Straight' && fittingB.geometry !== 'Straight'
          ? 0
          : undefined;

  return {
    overallLengthMm,
    endACutOffMm,
    endBCutOffMm,
    cutHoseLengthMm,
    toleranceMm,
    endAOrientationDeg: fittingA.geometry === '90°' ? 90 : fittingA.geometry === '45°' ? 45 : 0,
    endBOrientationDeg: fittingB.geometry === '90°' ? 90 : fittingB.geometry === '45°' ? 45 : 0,
    orientationClockingDeg: effectiveClocking,
  };
}
