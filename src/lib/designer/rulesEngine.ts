import {
  ApprovedCombo,
  AssemblyReadiness,
  CheckResult,
  ConnectionSpec,
  CrimpSpec,
  DataLayerFitting,
  DataLayerHose,
  DesignerAssemblyState,
  DesignerPolicy,
  EndAssemblyChain,
  HARD_CHECK_OK,
  Provenance,
  RuleId,
  RulesEvaluationResult,
  RuleSeverity,
  RuleStatus,
  UserRole,
  VersionedDataLayer,
} from '../../types/designer';

function isHardProvenanceOk(p: Provenance | undefined): boolean {
  return Boolean(p && (HARD_CHECK_OK as readonly string[]).includes(p));
}

function normalizeStd(std?: string | null): string {
  return (std || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isNptVsBspPair(a: string, b: string): boolean {
  const nA = normalizeStd(a);
  const nB = normalizeStd(b);
  const isNptA = nA === 'NPT' || nA === 'NPTF';
  const isNptB = nB === 'NPT' || nB === 'NPTF';
  const isBspA = nA === 'BSPP' || nA === 'BSPT' || nA === 'BSP';
  const isBspB = nB === 'BSPP' || nB === 'BSPT' || nB === 'BSP';
  if ((isNptA && isBspB) || (isBspA && isNptB)) return true;
  if ((nA === 'BSPP' && nB === 'BSPT') || (nA === 'BSPT' && nB === 'BSPP')) return true;
  return false;
}

function isJicVsSae45Pair(a: string, b: string): boolean {
  const nA = normalizeStd(a);
  const nB = normalizeStd(b);
  return (nA === 'JIC' && nB === 'SAE45') || (nA === 'SAE45' && nB === 'JIC');
}

function is24DegVsOrfsVsBsppPair(a: string, b: string): boolean {
  const nA = normalizeStd(a);
  const nB = normalizeStd(b);
  const group = ['DIN24L', 'DIN24S', 'ORFS', 'BSPP'];
  return nA !== nB && group.includes(nA) && group.includes(nB);
}

function isIso6149VsJ1926Pair(a: string, b: string): boolean {
  const nA = normalizeStd(a);
  const nB = normalizeStd(b);
  const is6149A = nA === 'ISO6149';
  const is6149B = nB === 'ISO6149';
  const isOrbA = nA === 'SAEJ1926' || nA === 'SAEORB' || nA === 'ORB';
  const isOrbB = nB === 'SAEJ1926' || nB === 'SAEORB' || nB === 'ORB';
  return (is6149A && isOrbB) || (isOrbA && is6149B);
}

interface InterfaceComparison {
  label: string;
  mated: boolean;
  pendingReason: string | null;
  failReason: string | null;
  lookalikePendingReason: string | null;
  lookalikeFailReason: string | null;
}

function compareMatingInterface(
  label: string,
  left: ConnectionSpec | null,
  leftProv: Provenance,
  right: ConnectionSpec | null,
  rightProv: Provenance
): InterfaceComparison {
  if (!left || !right || normalizeStd(left.standard) === 'UNKNOWN' || normalizeStd(right.standard) === 'UNKNOWN' || !left.standard || !right.standard) {
    return {
      label,
      mated: false,
      pendingReason: `${label}: Port/fitting connection standard is unknown or unconfirmed.`,
      failReason: null,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  // Look-alike checks first
  if (isNptVsBspPair(left.standard, right.standard)) {
    return {
      label,
      mated: true,
      pendingReason: null,
      failReason: `${label}: Thread standard mismatch (${left.standard} vs ${right.standard}).`,
      lookalikePendingReason: null,
      lookalikeFailReason: `${label}: R-INT-03 Look-alike failure — ${left.standard} and ${right.standard} threads are NEVER interchangeable (different pitch/thread form/taper).`,
    };
  }

  // JIC 37° vs SAE 45° lookalike handling (T02)
  const jicSae45 = isJicVsSae45Pair(left.standard, right.standard);
  const angleConfirmed =
    (left.seatAngleDeg !== null && left.seatAngleDeg !== undefined && isHardProvenanceOk(leftProv)) ||
    leftProv === 'tech_confirmed';
  const rightAngleConfirmed =
    (right.seatAngleDeg !== null && right.seatAngleDeg !== undefined && (isHardProvenanceOk(rightProv) || rightProv === 'tech_confirmed'));

  if (jicSae45) {
    if (!angleConfirmed || !rightAngleConfirmed || left.seatAngleDeg === null || left.seatAngleDeg === undefined) {
      return {
        label,
        mated: left.gender !== right.gender,
        pendingReason: `${label}: JIC 37° vs SAE 45° share identical thread; awaiting confirmed seat angle measurement.`,
        failReason: null,
        lookalikePendingReason: `${label}: Look-alike warning — JIC 37° vs SAE 45° flare share UNF thread diameter & pitch. Confirm seat angle (measured or tech_confirmed with angle gauge).`,
        lookalikeFailReason: null,
      };
    }
    return {
      label,
      mated: left.gender !== right.gender,
      pendingReason: null,
      failReason: `${label}: Seat angle mismatch (${left.seatAngleDeg ?? 'unknown'}° vs ${right.seatAngleDeg ?? 'unknown'}°).`,
      lookalikePendingReason: null,
      lookalikeFailReason: `${label}: Confirmed 37° JIC vs 45° SAE flare mismatch — flares will not seal.`,
    };
  }

  if (is24DegVsOrfsVsBsppPair(left.standard, right.standard)) {
    const sealConfirmed =
      (isHardProvenanceOk(leftProv) || leftProv === 'tech_confirmed') &&
      left.seatAngleDeg !== undefined;
    if (!sealConfirmed) {
      return {
        label,
        mated: left.gender !== right.gender,
        pendingReason: `${label}: Confirm 24° cone vs ORFS flat-face vs BSPP 60° cone sealing method.`,
        failReason: null,
        lookalikePendingReason: `${label}: Look-alike overlap (24° cone vs ORFS vs BSPP) — confirm sealing geometry & pitch.`,
        lookalikeFailReason: null,
      };
    }
    return {
      label,
      mated: left.gender !== right.gender,
      pendingReason: null,
      failReason: `${label}: Incompatible standards (${left.standard} vs ${right.standard}).`,
      lookalikePendingReason: null,
      lookalikeFailReason: `${label}: Look-alike conflict (${left.standard} vs ${right.standard}) — incompatible sealing geometry.`,
    };
  }

  if (isIso6149VsJ1926Pair(left.standard, right.standard)) {
    const pitchConfirmed = Boolean(left.measuredPitchOrTpi) || isHardProvenanceOk(leftProv) || leftProv === 'tech_confirmed';
    if (!pitchConfirmed) {
      return {
        label,
        mated: left.gender !== right.gender,
        pendingReason: `${label}: ISO 6149 vs SAE J1926 port overlap — confirm metric pitch vs UN TPI.`,
        failReason: null,
        lookalikePendingReason: `${label}: Look-alike warning — ISO 6149 metric O-ring boss and SAE J1926 UN O-ring boss share similar ODs. Confirm pitch with gauge.`,
        lookalikeFailReason: null,
      };
    }
    return {
      label,
      mated: left.gender !== right.gender,
      pendingReason: null,
      failReason: `${label}: Metric ISO 6149 port cannot mate SAE J1926 UN thread.`,
      lookalikePendingReason: null,
      lookalikeFailReason: `${label}: ISO 6149 vs SAE J1926 mismatch confirmed.`,
    };
  }

  // Standard, size, pitch, seat angle, sealing method checks
  const stdA = normalizeStd(left.standard);
  const stdB = normalizeStd(right.standard);
  if (stdA !== stdB) {
    return {
      label,
      mated: false,
      pendingReason: null,
      failReason: `${label}: Standard mismatch (${left.standard} vs ${right.standard}).`,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  if ((left.dashSize || 0) !== (right.dashSize || 0)) {
    return {
      label,
      mated: false,
      pendingReason: null,
      failReason: `${label}: Dash/thread size mismatch (-${left.dashSize ?? '?'} vs -${right.dashSize ?? '?'}).`,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  if (left.pitchOrTpi && right.pitchOrTpi && left.pitchOrTpi.trim().toLowerCase() !== right.pitchOrTpi.trim().toLowerCase()) {
    return {
      label,
      mated: false,
      pendingReason: null,
      failReason: `${label}: Thread pitch mismatch (${left.pitchOrTpi} vs ${right.pitchOrTpi}).`,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  if (
    left.seatAngleDeg !== undefined &&
    left.seatAngleDeg !== null &&
    right.seatAngleDeg !== undefined &&
    right.seatAngleDeg !== null &&
    left.seatAngleDeg !== right.seatAngleDeg
  ) {
    return {
      label,
      mated: false,
      pendingReason: null,
      failReason: `${label}: Seat angle mismatch (${left.seatAngleDeg}° vs ${right.seatAngleDeg}°).`,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  if (
    left.sealMethod !== 'unknown' &&
    right.sealMethod !== 'unknown' &&
    left.sealMethod !== right.sealMethod &&
    !(left.sealMethod === 'bonded-seal' && right.sealMethod === 'flare' && stdA === 'BSPP') &&
    !(right.sealMethod === 'bonded-seal' && left.sealMethod === 'flare' && stdA === 'BSPP')
  ) {
    return {
      label,
      mated: false,
      pendingReason: null,
      failReason: `${label}: Sealing method mismatch (${left.sealMethod} vs ${right.sealMethod}).`,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  // Gender mating check
  const gA = left.gender;
  const gB = right.gender;
  if (gA === 'unknown' || gB === 'unknown') {
    return {
      label,
      mated: false,
      pendingReason: `${label}: Gender not confirmed.`,
      failReason: null,
      lookalikePendingReason: null,
      lookalikeFailReason: null,
    };
  }

  const genderMates =
    (gA === 'male' && gB === 'female') ||
    (gA === 'female' && gB === 'male') ||
    (gA === 'flange' && gB === 'flange');

  return {
    label,
    mated: genderMates,
    pendingReason: null,
    failReason: null,
    lookalikePendingReason: null,
    lookalikeFailReason: null,
  };
}

function getEndChainComparisons(
  endLabel: 'End A' | 'End B',
  chain: EndAssemblyChain,
  fittingsById: Map<string, DataLayerFitting>
): {
  comparisons: InterfaceComparison[];
  adapterIssues: string[];
  missingParts: boolean;
  adapters: DataLayerFitting[];
  hoseFitting: DataLayerFitting | null;
} {
  const hoseFitting = chain.hoseEndFittingId ? fittingsById.get(chain.hoseEndFittingId) || null : null;
  const adapters = chain.adapterIds.map((id) => fittingsById.get(id)).filter((f): f is DataLayerFitting => Boolean(f));
  const port = chain.portSpec.value;

  if (!port || !hoseFitting) {
    return {
      comparisons: [],
      adapterIssues: [],
      missingParts: true,
      adapters,
      hoseFitting,
    };
  }

  const comparisons: InterfaceComparison[] = [];
  const adapterIssues: string[] = [];

  if (adapters.length === 0) {
    comparisons.push(
      compareMatingInterface(
        `${endLabel} Port ↔ Hose Fitting (${hoseFitting.manufacturerCode})`,
        port,
        chain.portSpec.provenance,
        hoseFitting.connection,
        'manufacturer_data'
      )
    );
  } else {
    // Port -> first adapter input
    const firstAdp = adapters[0];
    const portToAdp = compareMatingInterface(
      `${endLabel} Port ↔ Adapter ${firstAdp.manufacturerCode}`,
      port,
      chain.portSpec.provenance,
      firstAdp.connection,
      'manufacturer_data'
    );
    comparisons.push(portToAdp);
    if (portToAdp.failReason || !portToAdp.mated) {
      adapterIssues.push(`${firstAdp.manufacturerCode} input side mismatch against ${endLabel} port.`);
    }

    // Adapter -> next adapter
    for (let i = 0; i < adapters.length - 1; i++) {
      const curr = adapters[i];
      const next = adapters[i + 1];
      if (!curr.secondaryConnection) {
        adapterIssues.push(`${curr.manufacturerCode} lacks a secondary output port in data layer.`);
        continue;
      }
      const adpToAdp = compareMatingInterface(
        `${endLabel} ${curr.manufacturerCode} ↔ ${next.manufacturerCode}`,
        curr.secondaryConnection,
        'manufacturer_data',
        next.connection,
        'manufacturer_data'
      );
      comparisons.push(adpToAdp);
      if (adpToAdp.failReason || !adpToAdp.mated) {
        adapterIssues.push(`${curr.manufacturerCode} ↔ ${next.manufacturerCode} interface mismatch.`);
      }
    }

    // Last adapter output -> hose fitting
    const lastAdp = adapters[adapters.length - 1];
    if (!lastAdp.secondaryConnection) {
      adapterIssues.push(`${lastAdp.manufacturerCode} lacks secondary port specification.`);
    } else {
      const adpToHose = compareMatingInterface(
        `${endLabel} ${lastAdp.manufacturerCode} ↔ Hose Fitting ${hoseFitting.manufacturerCode}`,
        lastAdp.secondaryConnection,
        'manufacturer_data',
        hoseFitting.connection,
        'manufacturer_data'
      );
      comparisons.push(adpToHose);
      if (adpToHose.failReason || !adpToHose.mated) {
        adapterIssues.push(`${lastAdp.manufacturerCode} output side mismatch against ${hoseFitting.manufacturerCode}.`);
      }
    }
  }

  return {
    comparisons,
    adapterIssues,
    missingParts: false,
    adapters,
    hoseFitting,
  };
}

function getTempDeratingFactor(
  hose: DataLayerHose,
  tempC: number | null
): { factor: number | null; note: string } {
  if (tempC === null || !hose.pressureDeratingByTemp || hose.pressureDeratingByTemp.length === 0) {
    return { factor: null, note: 'Temperature or derating curve not supplied.' };
  }
  const curve = [...hose.pressureDeratingByTemp].sort((a, b) => a.tempC - b.tempC);
  if (tempC <= curve[0].tempC) {
    return { factor: curve[0].factor, note: `Factor ${curve[0].factor} at ≤${curve[0].tempC}°C (${hose.sourceDoc})` };
  }
  const last = curve[curve.length - 1];
  if (tempC > last.tempC) {
    return { factor: null, note: `Operating temp ${tempC}°C exceeds derating table max ${last.tempC}°C.` };
  }
  for (let i = 0; i < curve.length - 1; i++) {
    const low = curve[i];
    const high = curve[i + 1];
    if (tempC >= low.tempC && tempC <= high.tempC) {
      const ratio = (tempC - low.tempC) / (high.tempC - low.tempC || 1);
      const interp = Number((low.factor + ratio * (high.factor - low.factor)).toFixed(3));
      return { factor: interp, note: `Derating factor ${interp} at ${tempC}°C (${hose.sourceDoc})` };
    }
  }
  return { factor: last.factor, note: `Derating factor ${last.factor}` };
}

function findExactCrimpSpec(
  dataLayer: VersionedDataLayer,
  hose: DataLayerHose | null,
  fitting: DataLayerFitting | null,
  chain: EndAssemblyChain
): { spec: CrimpSpec | null; reason: string } {
  if (!hose || !fitting) {
    return { spec: null, reason: 'Hose or fitting not selected.' };
  }
  if (!chain.selectedDieSet || !chain.selectedMachine) {
    return { spec: null, reason: `Crimping die set and machine must be selected for ${fitting.manufacturerCode}.` };
  }

  const activeSpecs = dataLayer.crimpSpecs.filter((s) => !s.retired);
  const match = activeSpecs.find(
    (s) =>
      s.hoseId === hose.id &&
      s.fittingId === fitting.id &&
      (!chain.ferruleId || !s.ferruleId || s.ferruleId === chain.ferruleId) &&
      s.dieSet.trim().toLowerCase() === chain.selectedDieSet!.trim().toLowerCase() &&
      s.machine.trim().toLowerCase() === chain.selectedMachine!.trim().toLowerCase()
  );

  if (!match) {
    return {
      spec: null,
      reason: `No CrimpSpec record exists for ${hose.partNumber} + ${fitting.manufacturerCode} + ${chain.ferruleId || '(default ferrule)'} + ${chain.selectedDieSet} + ${chain.selectedMachine}.`,
    };
  }
  if (!match.source || !match.sourceDoc) {
    return {
      spec: null,
      reason: 'CrimpSpec record lacks required source/document reference.',
    };
  }
  return { spec: match, reason: `Verified via ${match.source} (${match.sourceDoc})` };
}

export function evaluateAssemblyRules(
  state: DesignerAssemblyState,
  dataLayer: VersionedDataLayer,
  policy: DesignerPolicy,
  currentUserRole: UserRole = 'Builder'
): RulesEvaluationResult {
  const hosesById = new Map(dataLayer.hoses.filter((h) => !h.retired).map((h) => [h.id, h]));
  const fittingsById = new Map(dataLayer.fittings.filter((f) => !f.retired).map((f) => [f.id, f]));
  const activeCombos = dataLayer.approvedCombos.filter((c) => !c.retired);

  const selectedHose = state.selectedHoseId ? hosesById.get(state.selectedHoseId) || null : null;
  const endAInfo = getEndChainComparisons('End A', state.endA, fittingsById);
  const endBInfo = getEndChainComparisons('End B', state.endB, fittingsById);
  const allComparisons = [...endAInfo.comparisons, ...endBInfo.comparisons];

  const checks: CheckResult[] = [];
  let blockerRuleId: RuleId | null = null;

  const pushCheck = (chk: CheckResult) => {
    checks.push(chk);
    if (chk.status === 'Fail' && chk.severity === 'hard' && !blockerRuleId) {
      blockerRuleId = chk.ruleId;
    }
  };

  const pushBlockedCheck = (
    ruleId: RuleId,
    group: CheckResult['group'],
    title: string,
    severity: RuleSeverity = 'hard'
  ) => {
    checks.push({
      ruleId,
      group,
      title,
      status: 'Pending',
      severity,
      message: `blocked by ${blockerRuleId}`,
      evidence: [`Upstream check ${blockerRuleId} failed; resolve ${blockerRuleId} first.`],
      requiredAction: `Resolve ${blockerRuleId}`,
      blockedBy: blockerRuleId!,
    });
  };

  // ============================================================================
  // GROUP A: INTERFACE COMPATIBILITY (HARD)
  // ============================================================================
  // R-INT-01
  const int01Fails = allComparisons.map((c) => c.failReason).filter((x): x is string => Boolean(x));
  const int01Pendings = allComparisons.map((c) => c.pendingReason).filter((x): x is string => Boolean(x));
  const missingPortOrFit = endAInfo.missingParts || endBInfo.missingParts;

  let rInt01Status: RuleStatus = 'Pass';
  let rInt01Msg = 'All mating interfaces match on standard, size, pitch, seat angle, and sealing method.';
  const rInt01Evidence: string[] = [];
  if (int01Fails.length > 0) {
    rInt01Status = 'Fail';
    rInt01Msg = int01Fails[0];
    rInt01Evidence.push(...int01Fails);
  } else if (missingPortOrFit || int01Pendings.length > 0) {
    rInt01Status = 'Pending';
    rInt01Msg = missingPortOrFit
      ? 'Select End A & End B ports and hose-end fittings to verify interfaces.'
      : int01Pendings[0];
    if (int01Pendings.length > 0) rInt01Evidence.push(...int01Pendings);
  } else {
    rInt01Evidence.push(
      `End A: ${state.endA.portSpec.value?.standard} -${state.endA.portSpec.value?.dashSize} (${state.endA.portSpec.provenance})`,
      `End B: ${state.endB.portSpec.value?.standard} -${state.endB.portSpec.value?.dashSize} (${state.endB.portSpec.provenance})`
    );
  }
  const rInt01Check: CheckResult = {
    ruleId: 'R-INT-01',
    group: 'A',
    title: 'Mating Interface Standard, Size, Pitch, Seat Angle & Seal',
    status: rInt01Status,
    severity: 'hard',
    message: rInt01Msg,
    evidence: rInt01Evidence,
    requiredAction: rInt01Status === 'Pass' ? undefined : 'Confirm port and fitting interface specifications in Phase 2/3.',
  };

  // R-INT-02
  const genderMismatches = allComparisons
    .filter((c) => !c.mated && !c.pendingReason && !c.failReason)
    .map((c) => `${c.label}: Gender mismatch (must mate male ↔ female or flange ↔ flange).`);

  // Also check direct gender mismatch even if standard also failed
  const directGenderIssues: string[] = [];
  if (state.endA.portSpec.value && endAInfo.hoseFitting && state.endA.adapterIds.length === 0) {
    const g1 = state.endA.portSpec.value.gender;
    const g2 = endAInfo.hoseFitting.connection.gender;
    if (g1 !== 'unknown' && g2 !== 'unknown' && !((g1 === 'male' && g2 === 'female') || (g1 === 'female' && g2 === 'male') || (g1 === 'flange' && g2 === 'flange'))) {
      directGenderIssues.push(`End A: ${g1} cannot mate directly to ${g2}.`);
    }
  }
  if (state.endB.portSpec.value && endBInfo.hoseFitting && state.endB.adapterIds.length === 0) {
    const g1 = state.endB.portSpec.value.gender;
    const g2 = endBInfo.hoseFitting.connection.gender;
    if (g1 !== 'unknown' && g2 !== 'unknown' && !((g1 === 'male' && g2 === 'female') || (g1 === 'female' && g2 === 'male') || (g1 === 'flange' && g2 === 'flange'))) {
      directGenderIssues.push(`End B: ${g1} cannot mate directly to ${g2}.`);
    }
  }
  const allGenderFails = Array.from(new Set([...genderMismatches, ...directGenderIssues]));
  const rInt02Status: RuleStatus =
    allGenderFails.length > 0
      ? 'Fail'
      : missingPortOrFit || state.endA.portSpec.value?.gender === 'unknown' || state.endB.portSpec.value?.gender === 'unknown'
        ? 'Pending'
        : 'Pass';
  const rInt02Check: CheckResult = {
    ruleId: 'R-INT-02',
    group: 'A',
    title: 'Gender Mating Compatibility',
    status: rInt02Status,
    severity: 'hard',
    message:
      allGenderFails.length > 0
        ? allGenderFails[0]
        : rInt02Status === 'Pending'
          ? 'Port or fitting gender awaiting confirmation.'
          : 'All interfaces mate male-to-female or flange-to-flange.',
    evidence: allGenderFails.length > 0 ? allGenderFails : ['Male/Female/Flange mating verified across End A & End B.'],
    requiredAction: rInt02Status === 'Pass' ? undefined : 'Verify gender or insert an adapter with matching mating gender.',
  };

  // R-INT-03 Look-alike guard
  const lookFails = allComparisons.map((c) => c.lookalikeFailReason).filter((x): x is string => Boolean(x));
  const lookPendings = allComparisons.map((c) => c.lookalikePendingReason).filter((x): x is string => Boolean(x));
  // Also guard same-port lookalikes even when hose fitting matches the port standard (e.g. if thread matches JIC/SAE45 or ISO6149/ORB and port angle unconfirmed)
  const checkLookalikePortConfirmation = (endName: string, chain: EndAssemblyChain) => {
    const p = chain.portSpec.value;
    if (!p) return;
    const std = normalizeStd(p.standard);
    if ((std === 'JIC' || std === 'SAE45') && (p.seatAngleDeg === null || p.seatAngleDeg === undefined || (!isHardProvenanceOk(chain.portSpec.provenance) && chain.portSpec.provenance !== 'tech_confirmed'))) {
      lookPendings.push(`${endName}: ${p.standard} flare seat angle (37° vs 45°) requires gauge measurement or tech_confirmed provenance.`);
    }
    if ((std === 'ISO6149' || std === 'SAEJ1926' || std === 'SAEORB') && !isHardProvenanceOk(chain.portSpec.provenance) && chain.portSpec.provenance !== 'tech_confirmed') {
      lookPendings.push(`${endName}: Confirm ISO 6149 metric vs SAE J1926 UN thread pitch.`);
    }
  };
  checkLookalikePortConfirmation('End A', state.endA);
  checkLookalikePortConfirmation('End B', state.endB);

  const rInt03Status: RuleStatus =
    lookFails.length > 0
      ? 'Fail'
      : lookPendings.length > 0 || missingPortOrFit
        ? 'Pending'
        : 'Pass';
  const rInt03Check: CheckResult = {
    ruleId: 'R-INT-03',
    group: 'A',
    title: 'Look-Alike Thread & Seat Guard',
    status: rInt03Status,
    severity: 'hard',
    message:
      lookFails.length > 0
        ? lookFails[0]
        : lookPendings.length > 0
          ? lookPendings[0]
          : missingPortOrFit
            ? 'Awaiting End A / End B port identification for look-alike screening.'
            : 'No unconfirmed look-alike thread or seat-angle conflicts.',
    evidence: lookFails.length > 0 ? lookFails : lookPendings.length > 0 ? lookPendings : ['NPT/BSP, JIC 37°/SAE 45°, 24°/ORFS/BSPP, ISO 6149/J1926 cleared.'],
    requiredAction: rInt03Status === 'Pass' ? undefined : 'Measure thread pitch & seat angle with gauge and confirm in Phase 2.',
  };

  // R-INT-04 Adapter chain checks
  const allAdapterIssues = [...endAInfo.adapterIssues, ...endBInfo.adapterIssues];
  const hasAdapters = endAInfo.adapters.length > 0 || endBInfo.adapters.length > 0;
  const rInt04Status: RuleStatus =
    allAdapterIssues.length > 0
      ? 'Fail'
      : missingPortOrFit
        ? 'Pending'
        : 'Pass';
  const rInt04Check: CheckResult = {
    ruleId: 'R-INT-04',
    group: 'A',
    title: 'Adapter, Reducer & Elbow Chain Both-Sides Match',
    status: rInt04Status,
    severity: 'hard',
    message:
      allAdapterIssues.length > 0
        ? allAdapterIssues[0]
        : rInt04Status === 'Pending'
          ? 'Awaiting port/fitting selection to verify adapter chains.'
          : hasAdapters
            ? 'All adapters, reducers, and elbows mate cleanly on both input and output sides.'
            : 'Direct port-to-hose fitting connection; no intermediate adapters required.',
    evidence: allAdapterIssues.length > 0 ? allAdapterIssues : [`End A adapters: ${endAInfo.adapters.length}, End B adapters: ${endBInfo.adapters.length}`],
    requiredAction: rInt04Status === 'Pass' ? undefined : 'Fix incompatible adapter/reducer side in Phase 3.',
  };

  // Push all Group A checks (set blockerRuleId after Group A completes so R-INT-01..04 are all visible)
  checks.push(rInt01Check, rInt02Check, rInt03Check, rInt04Check);
  const groupAFail = [rInt01Check, rInt02Check, rInt03Check, rInt04Check].find((c) => c.status === 'Fail');
  if (groupAFail) {
    blockerRuleId = groupAFail.ruleId;
  }

  // ============================================================================
  // GROUP B: COMPONENT APPROVAL (HARD, POLICY-CONTROLLED)
  // ============================================================================
  let comboA: ApprovedCombo | null = null;
  let comboB: ApprovedCombo | null = null;

  if (blockerRuleId) {
    pushBlockedCheck('R-APP-01', 'B', 'Manufacturer Approved Hose + Fitting (+ Ferrule) Matrix');
    pushBlockedCheck('R-APP-02', 'B', 'Fitting Hose Dash Size Matches Hose Bore Dash');
  } else {
    // Evaluate R-APP-02 first or alongside R-APP-01
    const dashMismatches: string[] = [];
    if (selectedHose && endAInfo.hoseFitting && endAInfo.hoseFitting.hoseDash !== selectedHose.dashSize) {
      dashMismatches.push(`End A fitting hose dash (-${endAInfo.hoseFitting.hoseDash}) != hose dash (-${selectedHose.dashSize}).`);
    }
    if (selectedHose && endBInfo.hoseFitting && endBInfo.hoseFitting.hoseDash !== selectedHose.dashSize) {
      dashMismatches.push(`End B fitting hose dash (-${endBInfo.hoseFitting.hoseDash}) != hose dash (-${selectedHose.dashSize}).`);
    }

    const rApp02Status: RuleStatus =
      dashMismatches.length > 0
        ? 'Fail'
        : !selectedHose || !endAInfo.hoseFitting || !endBInfo.hoseFitting
          ? 'Pending'
          : 'Pass';

    // R-APP-01: ApprovedCombo
    if (selectedHose && endAInfo.hoseFitting && endBInfo.hoseFitting) {
      comboA =
        activeCombos.find(
          (c) =>
            c.hoseId === selectedHose.id &&
            c.fittingId === endAInfo.hoseFitting!.id &&
            (!state.endA.ferruleId || !c.ferruleId || c.ferruleId === state.endA.ferruleId)
        ) || null;
      comboB =
        activeCombos.find(
          (c) =>
            c.hoseId === selectedHose.id &&
            c.fittingId === endBInfo.hoseFitting!.id &&
            (!state.endB.ferruleId || !c.ferruleId || c.ferruleId === state.endB.ferruleId)
        ) || null;
    }

    const activeApp01Override = state.overrides.find(
      (o) => o.ruleId === 'R-APP-01' && o.active && Boolean(o.approverId) && o.reason.trim().length > 0
    );

    let rApp01Status: RuleStatus = 'Pass';
    let rApp01Msg = 'Hose, fittings, and ferrules confirmed in ApprovedCombo matrix.';
    const rApp01Ev: string[] = [];

    if (!selectedHose || !endAInfo.hoseFitting || !endBInfo.hoseFitting) {
      rApp01Status = 'Pending';
      rApp01Msg = 'Select hose and both hose-end fittings to check ApprovedCombo matrix.';
    } else if (!comboA || !comboB) {
      const missingEnds = [
        !comboA ? `End A (${selectedHose.partNumber} + ${endAInfo.hoseFitting.manufacturerCode})` : '',
        !comboB ? `End B (${selectedHose.partNumber} + ${endBInfo.hoseFitting.manufacturerCode})` : '',
      ].filter(Boolean);

      if (!policy.approved_combinations_only && activeApp01Override) {
        rApp01Status = 'Pending'; // Remains Pending for Verified gate until proof test passed (readiness <= Compatible)
        rApp01Msg = `Supervisor override active (${activeApp01Override.approverName}): ${activeApp01Override.reason}. Readiness capped at Compatible until proof test recorded.`;
        rApp01Ev.push(...missingEnds, `Override ID: ${activeApp01Override.id}`);
      } else {
        rApp01Status = 'Fail';
        rApp01Msg = `Not in ApprovedCombo: ${missingEnds.join(' & ')}.`;
        rApp01Ev.push(...missingEnds);
      }
    } else {
      rApp01Ev.push(
        `End A combo: ${comboA.id} (${comboA.source} ${comboA.sourceDoc})`,
        `End B combo: ${comboB.id} (${comboB.source} ${comboB.sourceDoc})`
      );
    }

    const rApp01Check: CheckResult = {
      ruleId: 'R-APP-01',
      group: 'B',
      title: 'Manufacturer Approved Hose + Fitting (+ Ferrule) Matrix',
      status: rApp01Status,
      severity: !policy.approved_combinations_only && activeApp01Override ? 'advisory' : 'hard',
      message: rApp01Msg,
      evidence: rApp01Ev,
      requiredAction:
        rApp01Status === 'Fail'
          ? policy.approved_combinations_only
            ? 'Select an approved hose + fitting combination (policy approved_combinations_only is ON).'
            : 'Select an approved combo OR obtain Approver supervisor override with typed reason.'
          : undefined,
    };

    const rApp02Check: CheckResult = {
      ruleId: 'R-APP-02',
      group: 'B',
      title: 'Fitting Hose Dash Size Matches Hose Bore Dash',
      status: rApp02Status,
      severity: 'hard',
      message:
        dashMismatches.length > 0
          ? dashMismatches[0]
          : rApp02Status === 'Pending'
            ? 'Awaiting hose and fitting selection.'
            : `Both ends match hose bore -${selectedHose?.dashSize}.`,
      evidence: dashMismatches.length > 0 ? dashMismatches : [`Hose -${selectedHose?.dashSize ?? '?'}`],
      requiredAction: rApp02Status === 'Pass' ? undefined : 'Match fitting stem dash size to hose bore dash size.',
    };

    pushCheck(rApp01Check);
    pushCheck(rApp02Check);
  }

  // ============================================================================
  // GROUP C: RATING & ENVIRONMENT (HARD)
  // ============================================================================
  let effectiveAssemblyRatingBar: number | null = null;
  let limitingComponent: string | null = null;

  if (blockerRuleId) {
    pushBlockedCheck('R-PRS-01', 'C', 'Effective Assembly Pressure Rating = min(components, combo)');
    pushBlockedCheck('R-PRS-02', 'C', 'Assembly Rating ≥ Relief Valve + Expected Surge');
    pushBlockedCheck('R-PRS-03', 'C', 'Temperature Pressure Derating Applied');
    pushBlockedCheck('R-FLD-01', 'C', 'Fluid Compatibility (Tube, Cover, Seals)');
    pushBlockedCheck('R-TMP-01', 'C', 'Operating Temperature Within Hose & Seal Range');
    pushBlockedCheck('R-IMP-01', 'C', 'Impulse / Duty Cycle Qualification');
  } else {
    // R-PRS-03 first internally so derated hose rating feeds R-PRS-01
    let deratedHoseBar: number | null = selectedHose ? selectedHose.workingPressureBar : null;
    let rPrs03Status: RuleStatus = 'Pending';
    let rPrs03Msg = 'Missing working temperature or hose derating curve.';
    const rPrs03Ev: string[] = [];

    if (selectedHose && state.workingTempC.value !== null) {
      const derating = getTempDeratingFactor(selectedHose, state.workingTempC.value);
      if (derating.factor !== null) {
        deratedHoseBar = Math.floor(selectedHose.workingPressureBar * derating.factor);
        const tempProvOk =
          isHardProvenanceOk(state.workingTempC.provenance) ||
          state.workingTempC.provenance === 'tech_confirmed';
        rPrs03Status = tempProvOk ? 'Pass' : 'Pending';
        rPrs03Msg = tempProvOk
          ? `Derated hose rating: ${deratedHoseBar} bar (${derating.note}).`
          : `Temperature ${state.workingTempC.value}°C is ${state.workingTempC.provenance}; confirm measured/operating temp.`;
        rPrs03Ev.push(derating.note);
      } else {
        rPrs03Status = 'Pending';
        rPrs03Msg = derating.note;
        rPrs03Ev.push(derating.note);
      }
    }

    // R-PRS-01: effectiveAssemblyRatingBar = min(derated hose, fittings, adapters, combos)
    if (selectedHose && endAInfo.hoseFitting && endBInfo.hoseFitting && deratedHoseBar !== null) {
      const candidates: Array<{ name: string; bar: number }> = [
        { name: `Hose ${selectedHose.partNumber} (derated)`, bar: deratedHoseBar },
        { name: `End A Fitting ${endAInfo.hoseFitting.manufacturerCode}`, bar: endAInfo.hoseFitting.ratedPressureBar },
        { name: `End B Fitting ${endBInfo.hoseFitting.manufacturerCode}`, bar: endBInfo.hoseFitting.ratedPressureBar },
        ...endAInfo.adapters.map((a) => ({ name: `End A Adapter ${a.manufacturerCode}`, bar: a.ratedPressureBar })),
        ...endBInfo.adapters.map((a) => ({ name: `End B Adapter ${a.manufacturerCode}`, bar: a.ratedPressureBar })),
      ];
      if (comboA) candidates.push({ name: `ApprovedCombo ${comboA.id}`, bar: comboA.assemblyRatedPressureBar });
      if (comboB) candidates.push({ name: `ApprovedCombo ${comboB.id}`, bar: comboB.assemblyRatedPressureBar });

      candidates.sort((x, y) => x.bar - y.bar);
      effectiveAssemblyRatingBar = candidates[0].bar;
      limitingComponent = `${candidates[0].name} (${candidates[0].bar} bar)`;
    }

    const rPrs01Status: RuleStatus =
      effectiveAssemblyRatingBar === null
        ? 'Pending'
        : 'Pass';
    pushCheck({
      ruleId: 'R-PRS-01',
      group: 'C',
      title: 'Effective Assembly Rating (Limiting Component)',
      status: rPrs01Status,
      severity: 'hard',
      message:
        effectiveAssemblyRatingBar !== null
          ? `Effective assembly rating: ${effectiveAssemblyRatingBar} bar — limited by ${limitingComponent}.`
          : 'Select hose, fittings, and temperature to establish effective assembly rating.',
      evidence: limitingComponent ? [`Limiting component: ${limitingComponent}`] : ['Missing hose/fitting/temperature'],
    });

    // R-PRS-02: Compare against relief valve + expected surge; flag customer pressure < relief setting (T05)
    const reliefVal = state.reliefValveBar.value;
    const surgeVal = state.expectedSurgeBar.value ?? 0;
    const customerVal = state.reportedPressureBar.value;

    let rPrs02Status: RuleStatus = 'Pending';
    let rPrs02Severity: RuleSeverity = 'hard';
    let rPrs02Msg = 'Relief valve setting is unknown; design pressure comparison Pending.';
    const rPrs02Ev: string[] = [];
    let rPrs02Action: string | undefined = 'Confirm system relief valve setting (measured or manufacturer datasheet).';

    if (reliefVal !== null && customerVal !== null && customerVal < reliefVal) {
      rPrs02Status = 'Fail';
      rPrs02Severity = 'advisory';
      rPrs02Msg = `Flag: Customer-stated pressure (${customerVal} bar) is below relief valve setting (${reliefVal} bar). Tech must confirm design pressure.`;
      rPrs02Ev.push(`Customer stated: ${customerVal} bar (${state.reportedPressureBar.provenance})`, `Relief valve: ${reliefVal} bar`);
      rPrs02Action = 'Confirm design pressure against relief valve setting.';
    }

    if (reliefVal !== null && effectiveAssemblyRatingBar !== null) {
      const requiredTotalBar = reliefVal + surgeVal;
      if (effectiveAssemblyRatingBar < requiredTotalBar) {
        rPrs02Status = 'Fail';
        rPrs02Severity = 'hard';
        rPrs02Msg = `Assembly rating (${effectiveAssemblyRatingBar} bar) is below relief + expected surge (${requiredTotalBar} bar).`;
        rPrs02Ev.push(`Assembly cap: ${effectiveAssemblyRatingBar} bar`, `Relief ${reliefVal} + Surge ${surgeVal} = ${requiredTotalBar} bar`);
        rPrs02Action = 'Upgrade hose/fittings or verify relief valve & surge pressure.';
      } else if (rPrs02Status !== 'Fail') {
        const reliefProvOk = isHardProvenanceOk(state.reliefValveBar.provenance);
        if (!reliefProvOk) {
          rPrs02Status = 'Pending';
          rPrs02Msg = `Relief valve (${reliefVal} bar) has provenance '${state.reliefValveBar.provenance}'; requires measured or manufacturer_data verification.`;
          rPrs02Ev.push(`Assembly cap ${effectiveAssemblyRatingBar} bar ≥ ${requiredTotalBar} bar, awaiting relief verification.`);
        } else {
          rPrs02Status = 'Pass';
          rPrs02Msg = `Assembly rating (${effectiveAssemblyRatingBar} bar) meets relief + surge (${requiredTotalBar} bar).`;
          rPrs02Ev.push(`Relief ${reliefVal} bar (${state.reliefValveBar.provenance}) + Surge ${surgeVal} bar`);
          rPrs02Action = undefined;
        }
      }
    }

    pushCheck({
      ruleId: 'R-PRS-02',
      group: 'C',
      title: 'Assembly Rating vs Relief Valve & Surge Pressure',
      status: rPrs02Status,
      severity: rPrs02Severity,
      message: rPrs02Msg,
      evidence: rPrs02Ev,
      requiredAction: rPrs02Action,
    });

    pushCheck({
      ruleId: 'R-PRS-03',
      group: 'C',
      title: 'Temperature Pressure Derating',
      status: rPrs03Status,
      severity: 'hard',
      message: rPrs03Msg,
      evidence: rPrs03Ev,
      requiredAction: rPrs03Status === 'Pass' ? undefined : 'Enter verified working temperature within hose derating curve.',
    });

    // R-FLD-01: Fluid compatibility (T04)
    let rFldStatus: RuleStatus = 'Pending';
    let rFldMsg = 'Fluid medium is unknown; compatibility check Pending.';
    const rFldEv: string[] = [];
    if (!state.fluidType.value || state.fluidType.value.trim().toLowerCase() === 'unknown') {
      rFldStatus = 'Pending';
      rFldMsg = 'Unknown / not specified hydraulic fluid; check Pending.';
    } else if (!selectedHose) {
      rFldStatus = 'Pending';
      rFldMsg = 'Select hose to verify tube/cover fluid compatibility.';
    } else {
      const fNorm = state.fluidType.value.trim().toLowerCase().replace(/[\s-]+/g, '_');
      const compat = selectedHose.fluidCompat.map((c) => c.toLowerCase());
      if (!compat.includes(fNorm)) {
        rFldStatus = 'Fail';
        rFldMsg = `Hose ${selectedHose.partNumber} tube/cover is not rated for '${state.fluidType.value}'.`;
        rFldEv.push(`Supported fluids: ${selectedHose.fluidCompat.join(', ')}`);
      } else if (!isHardProvenanceOk(state.fluidType.provenance) && state.fluidType.provenance !== 'tech_confirmed') {
        rFldStatus = 'Pending';
        rFldMsg = `Fluid '${state.fluidType.value}' is '${state.fluidType.provenance}'; confirm fluid compatibility against machine spec.`;
        rFldEv.push(`Hose compat: ${selectedHose.fluidCompat.join(', ')}`);
      } else {
        rFldStatus = 'Pass';
        rFldMsg = `Fluid '${state.fluidType.value}' compatible with ${selectedHose.partNumber} tube/cover and seals.`;
        rFldEv.push(`${selectedHose.sourceDoc}`);
      }
    }
    pushCheck({
      ruleId: 'R-FLD-01',
      group: 'C',
      title: 'Fluid Compatibility (Tube, Cover, Seals)',
      status: rFldStatus,
      severity: 'hard',
      message: rFldMsg,
      evidence: rFldEv,
      requiredAction: rFldStatus === 'Pass' ? undefined : 'Confirm hydraulic medium in Phase 1.',
    });

    // R-TMP-01: Operating temp within hose & seal range (T04)
    let rTmpStatus: RuleStatus = 'Pending';
    let rTmpMsg = 'Operating temperature is unknown; check Pending.';
    const rTmpEv: string[] = [];
    if (state.workingTempC.value === null) {
      rTmpStatus = 'Pending';
    } else if (!selectedHose) {
      rTmpStatus = 'Pending';
      rTmpMsg = 'Select hose to verify operating temperature limits.';
    } else {
      const t = state.workingTempC.value;
      const fittingsToCheck = [
        endAInfo.hoseFitting,
        endBInfo.hoseFitting,
        ...endAInfo.adapters,
        ...endBInfo.adapters,
      ].filter((f): f is DataLayerFitting => Boolean(f));

      const outOfRangeParts: string[] = [];
      if (t < selectedHose.tempMinC || t > selectedHose.tempMaxC) {
        outOfRangeParts.push(`${selectedHose.partNumber} (${selectedHose.tempMinC}..${selectedHose.tempMaxC}°C)`);
      }
      for (const ft of fittingsToCheck) {
        if (
          ft.sealTempMinC !== undefined &&
          ft.sealTempMaxC !== undefined &&
          (t < ft.sealTempMinC || t > ft.sealTempMaxC)
        ) {
          outOfRangeParts.push(`${ft.manufacturerCode} seal (${ft.sealTempMinC}..${ft.sealTempMaxC}°C)`);
        }
      }

      if (outOfRangeParts.length > 0) {
        rTmpStatus = 'Fail';
        rTmpMsg = `Operating temp ${t}°C outside limits for: ${outOfRangeParts.join(', ')}.`;
        rTmpEv.push(...outOfRangeParts);
      } else if (!isHardProvenanceOk(state.workingTempC.provenance) && state.workingTempC.provenance !== 'tech_confirmed') {
        rTmpStatus = 'Pending';
        rTmpMsg = `Temperature ${t}°C has '${state.workingTempC.provenance}' provenance; confirm measured/machine temperature.`;
      } else {
        rTmpStatus = 'Pass';
        rTmpMsg = `Operating temp ${t}°C within hose (${selectedHose.tempMinC}..${selectedHose.tempMaxC}°C) and all seal limits.`;
        rTmpEv.push(`Temp ${t}°C (${state.workingTempC.provenance})`);
      }
    }
    pushCheck({
      ruleId: 'R-TMP-01',
      group: 'C',
      title: 'Operating Temperature Within Hose & Seal Limits',
      status: rTmpStatus,
      severity: 'hard',
      message: rTmpMsg,
      evidence: rTmpEv,
      requiredAction: rTmpStatus === 'Pass' ? undefined : 'Confirm operating temperature in Phase 1.',
    });

    // R-IMP-01: Duty cycle
    let rImpStatus: RuleStatus = 'Pending';
    let rImpMsg = 'Duty cycle (impulse vs steady) not specified.';
    if (state.dutyCycle.value === 'impulse') {
      if (!selectedHose) {
        rImpStatus = 'Pending';
        rImpMsg = 'Select hose to verify impulse rating.';
      } else if (selectedHose.impulseRated !== true) {
        rImpStatus = 'Pending';
        rImpMsg = `Impulse duty selected, but ${selectedHose.standard} (${selectedHose.partNumber}) does not state an impulse rating in data layer.`;
      } else {
        rImpStatus = 'Pass';
        rImpMsg = `${selectedHose.partNumber} (${selectedHose.standard}) states impulse qualification.`;
      }
    } else if (state.dutyCycle.value === 'steady') {
      rImpStatus = 'Pass';
      rImpMsg = 'Steady-state duty confirmed.';
    }
    pushCheck({
      ruleId: 'R-IMP-01',
      group: 'C',
      title: 'Duty Cycle / Impulse Qualification',
      status: rImpStatus,
      severity: 'hard',
      message: rImpMsg,
      evidence: [selectedHose ? `${selectedHose.standard}: impulseRated=${String(Boolean(selectedHose.impulseRated))}` : 'No hose selected'],
      requiredAction: rImpStatus === 'Pass' ? undefined : 'Select an impulse-rated spiral hose or verify duty cycle.',
    });
  }

  // ============================================================================
  // GROUP D: GEOMETRY & FABRICATION (HARD)
  // ============================================================================
  let cutLengthResult: RulesEvaluationResult['cutLengthResult'] = {
    cutLengthMm: null,
    formulaText: 'Cut length pending overall length and fitting deductions.',
    sources: [],
  };
  let crimpEndARes: RulesEvaluationResult['crimpEndA'] = {
    spec: null,
    blocked: true,
    reason: 'Crimp spec not evaluated.',
  };
  let crimpEndBRes: RulesEvaluationResult['crimpEndB'] = {
    spec: null,
    blocked: true,
    reason: 'Crimp spec not evaluated.',
  };

  if (blockerRuleId) {
    pushBlockedCheck('R-GEO-01', 'D', 'Minimum Bend Radius & Straight Length Behind Fitting');
    pushBlockedCheck('R-GEO-02', 'D', 'Cut Length Calculation & Data Sources');
    pushBlockedCheck('R-CRP-01', 'D', 'Verified Crimp Specification (Hose + Fitting + Ferrule + Die + Machine)');
  } else {
    // R-GEO-01
    let rGeo01Status: RuleStatus = 'Pending';
    let rGeo01Msg = 'Routed bend radius or straight length behind fitting missing.';
    const rGeo01Ev: string[] = [];

    if (selectedHose && endAInfo.hoseFitting && endBInfo.hoseFitting) {
      const mbr = selectedHose.minBendRadiusMm;
      const reqStrA = endAInfo.hoseFitting.straightLengthBehindMm;
      const reqStrB = endBInfo.hoseFitting.straightLengthBehindMm;
      const routedBend = state.routedBendRadiusMm.value;
      const strA = state.endA.straightLengthBehindMm;
      const strB = state.endB.straightLengthBehindMm;

      if (routedBend !== null && routedBend < mbr) {
        rGeo01Status = 'Fail';
        rGeo01Msg = `Routed bend radius (${routedBend} mm) is tighter than hose minimum (${mbr} mm).`;
        rGeo01Ev.push(rGeo01Msg);
      } else if ((strA !== null && strA < reqStrA) || (strB !== null && strB < reqStrB)) {
        rGeo01Status = 'Fail';
        rGeo01Msg = `Straight length behind fitting below minimum (End A req ${reqStrA} mm, End B req ${reqStrB} mm).`;
        rGeo01Ev.push(rGeo01Msg);
      } else if (routedBend === null || strA === null || strB === null) {
        rGeo01Status = 'Pending';
        rGeo01Msg = `Enter routed bend radius (min ${mbr} mm) and straight lengths behind End A (${reqStrA} mm) & End B (${reqStrB} mm).`;
      } else {
        rGeo01Status = 'Pass';
        rGeo01Msg = `Bend radius ${routedBend} mm ≥ ${mbr} mm; straight length End A ${strA} mm / End B ${strB} mm OK.`;
        rGeo01Ev.push(`MBR ${mbr} mm (${selectedHose.sourceDoc})`);
      }
    }
    pushCheck({
      ruleId: 'R-GEO-01',
      group: 'D',
      title: 'Bend Radius & Straight Length Behind Fitting',
      status: rGeo01Status,
      severity: 'hard',
      message: rGeo01Msg,
      evidence: rGeo01Ev,
      requiredAction: rGeo01Status === 'Pass' ? undefined : 'Confirm routed bend radius and straight clamping length behind fittings.',
    });

    // R-GEO-02 Cut length calculation
    let rGeo02Status: RuleStatus = 'Pending';
    let rGeo02Msg = 'Overall assembly length required to compute cut hose length.';
    const rGeo02Ev: string[] = [];

    if (state.overallLengthMm.value !== null && state.overallLengthMm.value > 0 && selectedHose && endAInfo.hoseFitting && endBInfo.hoseFitting) {
      const oal = state.overallLengthMm.value;
      const dedA = endAInfo.hoseFitting.deductionMm;
      const dedB = endBInfo.hoseFitting.deductionMm;
      const pct = selectedHose.lengthChangePctAtMaxWp ?? 0;
      const allowanceMm = pct !== 0 ? Math.round((oal - dedA - dedB) * (pct / 100) * 10) / 10 : 0;
      const cut = Math.round((oal - dedA - dedB - allowanceMm) * 10) / 10;

      const formulaText =
        pct !== 0
          ? `${oal} mm (OAL) − ${dedA} mm (${endAInfo.hoseFitting.manufacturerCode}) − ${dedB} mm (${endBInfo.hoseFitting.manufacturerCode}) − ${allowanceMm} mm (${pct}% pressure change allowance) = ${cut} mm`
          : `${oal} mm (OAL) − ${dedA} mm (${endAInfo.hoseFitting.manufacturerCode}) − ${dedB} mm (${endBInfo.hoseFitting.manufacturerCode}) = ${cut} mm`;

      cutLengthResult = {
        cutLengthMm: cut,
        formulaText,
        sources: [
          { label: 'Overall Length', value: `${oal} mm`, provenance: state.overallLengthMm.provenance },
          { label: `End A Deduction (${endAInfo.hoseFitting.manufacturerCode})`, value: `${dedA} mm (${endAInfo.hoseFitting.sourceDoc})`, provenance: 'manufacturer_data' },
          { label: `End B Deduction (${endBInfo.hoseFitting.manufacturerCode})`, value: `${dedB} mm (${endBInfo.hoseFitting.sourceDoc})`, provenance: 'manufacturer_data' },
          ...(pct !== 0
            ? [{ label: 'Pressure Length Change Allowance', value: `${pct}% (${selectedHose.sourceDoc})`, provenance: 'manufacturer_data' as Provenance }]
            : []),
        ],
      };

      if (cut <= 0) {
        rGeo02Status = 'Fail';
        rGeo02Msg = `Computed cut length (${cut} mm) is ≤ 0; overall length is shorter than fitting deductions.`;
      } else if (!isHardProvenanceOk(state.overallLengthMm.provenance) && state.overallLengthMm.provenance !== 'tech_confirmed') {
        rGeo02Status = 'Pending';
        rGeo02Msg = `Cut length ${cut} mm computed, but OAL provenance is '${state.overallLengthMm.provenance}' — confirm measured/verified OAL.`;
      } else {
        rGeo02Status = 'Pass';
        rGeo02Msg = formulaText;
      }
      rGeo02Ev.push(formulaText);
    }

    pushCheck({
      ruleId: 'R-GEO-02',
      group: 'D',
      title: 'Cut Length Formula & Input Sources',
      status: rGeo02Status,
      severity: 'hard',
      message: rGeo02Msg,
      evidence: rGeo02Ev,
      requiredAction: rGeo02Status === 'Pass' ? undefined : 'Enter measured overall assembly length (OAL).',
    });

    // R-CRP-01: Crimp specification exact match (T07)
    const crpA = findExactCrimpSpec(dataLayer, selectedHose, endAInfo.hoseFitting, state.endA);
    const crpB = findExactCrimpSpec(dataLayer, selectedHose, endBInfo.hoseFitting, state.endB);

    crimpEndARes = {
      spec: crpA.spec,
      blocked: !crpA.spec,
      reason: crpA.reason,
    };
    crimpEndBRes = {
      spec: crpB.spec,
      blocked: !crpB.spec,
      reason: crpB.reason,
    };

    const rCrp01Status: RuleStatus =
      !selectedHose || !endAInfo.hoseFitting || !endBInfo.hoseFitting
        ? 'Pending'
        : crpA.spec && crpB.spec
          ? 'Pass'
          : 'Fail';

    pushCheck({
      ruleId: 'R-CRP-01',
      group: 'D',
      title: 'Crimp Specification (Hose + Fitting + Ferrule + Die + Machine)',
      status: rCrp01Status,
      severity: 'hard',
      message:
        rCrp01Status === 'Pass'
          ? `Verified crimp specs: End A ${crpA.spec!.crimpDiameterMm}±${crpA.spec!.tolMm}mm (${crpA.spec!.sourceDoc}); End B ${crpB.spec!.crimpDiameterMm}±${crpB.spec!.tolMm}mm.`
          : rCrp01Status === 'Pending'
            ? 'Select hose, fittings, die set, and crimping machine.'
            : !crpA.spec
              ? crpA.reason
              : crpB.reason,
      evidence: [crpA.reason, crpB.reason],
      requiredAction:
        rCrp01Status === 'Pass'
          ? undefined
          : 'Load verified CrimpSpec matching hose + fitting + ferrule + die set + machine before crimping.',
    });
  }

  // ============================================================================
  // GROUP E: RELEASE GATE & READINESS COMPUTATION
  // ============================================================================
  const groupAChecks = checks.filter((c) => c.group === 'A');
  const groupBCDChecks = checks.filter((c) => c.group === 'B' || c.group === 'C' || c.group === 'D');

  const anyGroupAFail = groupAChecks.some((c) => c.status === 'Fail');
  const anyGroupAPending = groupAChecks.some((c) => c.status === 'Pending');
  const anyHardFail = checks.some((c) => c.status === 'Fail' && c.severity === 'hard');
  const anyAdvisoryFail = checks.some((c) => c.status === 'Fail' && c.severity === 'advisory');
  const allHardBCDPass = groupBCDChecks.every((c) => c.status === 'Pass');

  const hasActiveOverride = state.overrides.some((o) => o.active && Boolean(o.approverId) && o.reason.trim().length > 0);
  const overrideBlocksVerified = hasActiveOverride && !state.postBuild.proofTestPassed;

  // Enforce strict HARD_CHECK_OK provenance on safety-critical inputs for Verified readiness
  const criticalProvenanceOk =
    isHardProvenanceOk(state.reliefValveBar.provenance) &&
    isHardProvenanceOk(state.workingTempC.provenance) &&
    isHardProvenanceOk(state.fluidType.provenance) &&
    isHardProvenanceOk(state.overallLengthMm.provenance) &&
    isHardProvenanceOk(state.endA.portSpec.provenance) &&
    isHardProvenanceOk(state.endB.portSpec.provenance);

  let readiness: AssemblyReadiness = 'Draft';
  if (anyHardFail || anyGroupAFail || anyGroupAPending) {
    readiness = 'Draft';
  } else if (
    allHardBCDPass &&
    !anyAdvisoryFail &&
    !overrideBlocksVerified &&
    criticalProvenanceOk
  ) {
    readiness = 'Verified';
  } else {
    // Group A passed, interfaces physically/standards compatible, ratings or provenance pending or override active
    readiness = 'Compatible';
  }

  // R-REL-01
  const rRel01Status: RuleStatus =
    readiness === 'Verified'
      ? 'Pass'
      : anyHardFail
        ? 'Fail'
        : 'Pending';

  checks.push({
    ruleId: 'R-REL-01',
    group: 'E',
    title: 'Build Sheet & Release Readiness Gate (All Hard Checks + Provenance)',
    status: rRel01Status,
    severity: 'hard',
    message:
      rRel01Status === 'Pass'
        ? 'All hard engineering checks Pass using verified provenance. Assembly is Verified for build sheet issue.'
        : !criticalProvenanceOk && !anyHardFail && allHardBCDPass
          ? 'All specs match, but one or more safety-critical fields lack measured / manufacturer_data / layline_read provenance.'
          : overrideBlocksVerified
            ? 'Supervisor override active — readiness capped at Compatible until proof test is recorded.'
            : 'Build sheet blocked until all hard checks Pass with verified provenance.',
    evidence: [
      `Readiness: ${readiness}`,
      `Critical provenance ok: ${String(criticalProvenanceOk)}`,
    ],
    requiredAction: rRel01Status === 'Pass' ? undefined : 'Resolve outstanding Fail/Pending checks or verify provenance.',
  });

  // R-REL-02: Approver sign-off by a different user with Approver role
  const approverValid = Boolean(
    state.approverId &&
      state.approverId !== state.builderId &&
      state.releasedAt &&
      rRel01Status === 'Pass'
  );
  if (approverValid) {
    readiness = 'Released';
  }

  checks.push({
    ruleId: 'R-REL-02',
    group: 'E',
    title: 'Independent Approver Sign-Off (Approver ≠ Builder)',
    status: approverValid ? 'Pass' : rRel01Status === 'Fail' ? 'Pending' : 'Pending',
    severity: 'hard',
    message: approverValid
      ? `Released by ${state.approverName || state.approverId} (independent of builder ${state.builderName}).`
      : state.approverId === state.builderId
        ? 'Blocked: Builder cannot release their own job.'
        : 'Awaiting independent Approver sign-off (different user with Approver role).',
    evidence: [
      `Builder: ${state.builderName} (${state.builderId})`,
      `Approver: ${state.approverName || 'Pending'}`,
      `Current UI Role: ${currentUserRole}`,
    ],
    requiredAction: approverValid ? undefined : 'Switch to an Approver account (different from Builder) to sign off and release.',
  });

  // R-REL-03: Post-build record complete
  const pb = state.postBuild;
  const tolA = crimpEndARes.spec ? crimpEndARes.spec.tolMm : null;
  const nomA = crimpEndARes.spec ? crimpEndARes.spec.crimpDiameterMm : null;
  const tolB = crimpEndBRes.spec ? crimpEndBRes.spec.tolMm : null;
  const nomB = crimpEndBRes.spec ? crimpEndBRes.spec.crimpDiameterMm : null;

  const odAOk =
    pb.measuredCrimpOdEndAMm !== null &&
    nomA !== null &&
    tolA !== null &&
    Math.abs(pb.measuredCrimpOdEndAMm - nomA) <= tolA;
  const odBOk =
    pb.measuredCrimpOdEndBMm !== null &&
    nomB !== null &&
    tolB !== null &&
    Math.abs(pb.measuredCrimpOdEndBMm - nomB) <= tolB;
  const lenOk =
    pb.measuredLengthMm !== null &&
    state.overallLengthMm.value !== null &&
    Math.abs(pb.measuredLengthMm - state.overallLengthMm.value) <= 5;
  const postBuildComplete =
    odAOk && odBOk && lenOk && pb.proofTestPassed && pb.cleanlinessConfirmed && pb.traceabilityId.trim().length > 0;

  let rRel03Status: RuleStatus = 'Pending';
  let rRel03Msg = 'Post-build inspection record incomplete (crimp OD, OAL, proof test, cleanliness, traceability ID).';
  if (
    (pb.measuredCrimpOdEndAMm !== null && nomA !== null && tolA !== null && !odAOk) ||
    (pb.measuredCrimpOdEndBMm !== null && nomB !== null && tolB !== null && !odBOk) ||
    (pb.measuredLengthMm !== null && state.overallLengthMm.value !== null && !lenOk)
  ) {
    rRel03Status = 'Fail';
    rRel03Msg = 'Post-build measurement out of tolerance! Quarantine assembly for re-work or scrap.';
  } else if (postBuildComplete) {
    rRel03Status = 'Pass';
    rRel03Msg = `Post-build QA verified (Traceability ID: ${pb.traceabilityId}, proof test passed).`;
  }

  checks.push({
    ruleId: 'R-REL-03',
    group: 'E',
    title: 'Post-Build Inspection, Proof Test, Cleanliness & Traceability',
    status: rRel03Status,
    severity: 'advisory',
    message: rRel03Msg,
    evidence: [
      `Crimp OD A: ${pb.measuredCrimpOdEndAMm ?? '—'} mm | Crimp OD B: ${pb.measuredCrimpOdEndBMm ?? '—'} mm`,
      `Measured OAL: ${pb.measuredLengthMm ?? '—'} mm | Proof test: ${pb.proofTestPassed ? 'PASSED' : 'Pending'} | Cleanliness: ${pb.cleanlinessConfirmed ? 'Confirmed' : 'Pending'} | ID: ${pb.traceabilityId || '—'}`,
    ],
    requiredAction: rRel03Status === 'Pass' ? undefined : 'Complete post-build measurements, proof test, cleanliness, and traceability ID in Phase 5.',
  });

  const counts = {
    pass: checks.filter((c) => c.status === 'Pass').length,
    pending: checks.filter((c) => c.status === 'Pending').length,
    fail: checks.filter((c) => c.status === 'Fail').length,
  };

  const firstFail = checks.find((c) => c.status === 'Fail');
  const firstPending = checks.find((c) => c.status === 'Pending' && !c.blockedBy);
  const nextRequiredAction =
    readiness === 'Released'
      ? 'Assembly Released — record Post-Build QA (R-REL-03).'
      : firstFail
        ? `${firstFail.ruleId}: ${firstFail.requiredAction || firstFail.message}`
        : firstPending
          ? `${firstPending.ruleId}: ${firstPending.requiredAction || firstPending.message}`
          : 'Ready for independent Approver sign-off.';

  return {
    checks,
    readiness,
    effectiveAssemblyRatingBar,
    limitingComponent,
    cutLengthResult,
    crimpEndA: crimpEndARes,
    crimpEndB: crimpEndBRes,
    nextRequiredAction,
    counts,
  };
}
