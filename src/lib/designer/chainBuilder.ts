import {
  ChainInterfaceCheck,
  ChainNode,
  ChainPortSpec,
  CustomerDesignRequirements,
  EndRequirementSpec,
  ManufacturerFittingSpec,
  ThreadStandardKey,
} from '../../types/designer';
import {
  lookupThreadProfile,
  MANUFACTURER_FITTING_DATABASE,
} from '../../data/designerTechnicalDb';
import {
  DesignerInventoryContext,
  matchFittingOrAdapterToHazmatStock,
} from './stockMatcher';

const NON_INTERCHANGEABLE_MESSAGES: Record<string, string> = {
  'JIC_37|SAE_ORFS': 'JIC 37° cone and SAE ORFS 0° flat O-ring face are NEVER interchangeable (even when -04 ORFS shares 9/16-18 UNF with -06 JIC).',
  'SAE_ORFS|JIC_37': 'SAE ORFS flat O-ring face and JIC 37° flare are NEVER interchangeable.',
  'BSPP|NPT': 'BSPP (55° Whitworth parallel) and NPT (60° Sellers tapered) are NEVER interchangeable.',
  'NPT|BSPP': 'NPT (60° tapered) and BSPP (55° parallel) are NEVER interchangeable.',
  'BSPT|NPT': 'BSPT (55° Whitworth taper) and NPT (60° Sellers taper) are NEVER interchangeable.',
  'NPT|BSPT': 'NPT (60° taper) and BSPT (55° taper) are NEVER interchangeable.',
  'BSPP|BSPT': 'BSPP parallel G-thread (60° seat / Dowty) must not be substituted with BSPT tapered R-thread without sealing confirmation.',
  'BSPT|BSPP': 'BSPT tapered and BSPP parallel require distinct sealing geometries.',
  'DIN_24_LIGHT|DIN_24_HEAVY': 'DIN 24° Light (L) and Heavy (S) share thread pitches (e.g. M22×1.5, M30×2.0) but differ in tube bore, wall pressure, and O-ring cone geometry.',
  'DIN_24_HEAVY|DIN_24_LIGHT': 'DIN 24° Heavy (S) and Light (L) are NOT interchangeable.',
  'SAE_FLANGE_61|SAE_FLANGE_62': 'SAE Code 61 (3000 PSI) and Code 62 (6000 PSI / CAT) have different head diameters, thicknesses, and bolt spacing.',
  'SAE_FLANGE_62|SAE_FLANGE_61': 'SAE Code 62 and Code 61 flange clamps and heads are NEVER interchangeable.',
  'KOMATSU_30|DIN_24_LIGHT': 'Komatsu 30° metric flare and DIN 24° Light (15L) share M22×1.5 in -08 but use completely different cone angles (30° vs 24°).',
  'DIN_24_LIGHT|KOMATSU_30': 'DIN 24° cone and Komatsu 30° flare are NOT interchangeable.',
  'JIC_37|SAE_ORB': 'JIC 37° flare swivel cannot thread directly onto a flat SAE ORB O-ring boss port.',
  'SAE_ORB|JIC_37': 'SAE ORB O-ring boss port requires an ORB-to-JIC male adapter before attaching a JIC hose fitting.',
};

export function evaluateChainInterface(
  upstream: ChainPortSpec,
  downstream: ChainPortSpec
): ChainInterfaceCheck {
  if (!upstream.confirmed || !downstream.confirmed || upstream.threadStandard === 'UNSPECIFIED' || downstream.threadStandard === 'UNSPECIFIED') {
    return {
      compatible: false,
      severity: 'AMBER',
      reason: 'Port standard or sealing geometry unconfirmed — physical thread/cone inspection required.',
      threadMatch: false,
      genderMatch: false,
      sealingMatch: false,
      sizeMatch: upstream.dashSize === downstream.dashSize,
    };
  }

  const pairKey = `${upstream.threadStandard}|${downstream.threadStandard}`;
  const threadMatch = upstream.threadStandard === downstream.threadStandard;

  if (!threadMatch) {
    const specificReason =
      NON_INTERCHANGEABLE_MESSAGES[pairKey] ||
      `Thread/sealing mismatch: ${upstream.threadStandard.replace(/_/g, ' ')} cannot mate directly with ${downstream.threadStandard.replace(/_/g, ' ')}. Insert conversion adapter.`;
    return {
      compatible: false,
      severity: 'RED',
      reason: specificReason,
      threadMatch: false,
      genderMatch: false,
      sealingMatch: false,
      sizeMatch: upstream.dashSize === downstream.dashSize,
    };
  }

  const sizeMatch = upstream.dashSize === downstream.dashSize;
  if (!sizeMatch) {
    return {
      compatible: false,
      severity: 'RED',
      reason: `Nominal dash size mismatch (${upstream.dashSize} vs ${downstream.dashSize}) on ${upstream.threadStandard.replace(/_/g, ' ')} — insert approved reducer/enlarger.`,
      threadMatch: true,
      genderMatch: false,
      sealingMatch: true,
      sizeMatch: false,
    };
  }

  const genderMatch =
    (upstream.gender === 'MALE' && downstream.gender === 'FEMALE') ||
    (upstream.gender === 'FEMALE' && downstream.gender === 'MALE') ||
    (upstream.gender === 'FLANGE_HEAD' && downstream.gender === 'FLANGE_HEAD');

  if (!genderMatch) {
    return {
      compatible: false,
      severity: 'RED',
      reason: `Gender conflict (${upstream.gender} to ${downstream.gender}) — mating connection requires opposite Male/Female interface or gender-changer adapter.`,
      threadMatch: true,
      genderMatch: false,
      sealingMatch: true,
      sizeMatch: true,
    };
  }

  return {
    compatible: true,
    severity: 'GREEN',
    reason: `Verified mate: ${upstream.threadStandard.replace(/_/g, ' ')} ${upstream.dashSize} (${upstream.gender} ↔ ${downstream.gender}) · ${downstream.sealingMethod}`,
    threadMatch: true,
    genderMatch: true,
    sealingMatch: true,
    sizeMatch: true,
  };
}

function makePortSpec(
  threadStandard: ThreadStandardKey,
  gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' | 'UNSPECIFIED',
  dashSize: string,
  confirmed: boolean
): ChainPortSpec {
  const profile = lookupThreadProfile(threadStandard, dashSize);
  return {
    threadStandard,
    gender,
    dashSize,
    sealingMethod: profile?.sealingMethod || (threadStandard === 'UNSPECIFIED' ? 'Unconfirmed Port Geometry' : threadStandard),
    threadSpec: profile?.threadDesignation || dashSize,
    confirmed: confirmed && threadStandard !== 'UNSPECIFIED',
  };
}

export function selectBestHoseFittingForEnd(
  spec: EndRequirementSpec,
  hoseDash: string,
  hoseFamily: string
): ManufacturerFittingSpec {
  const requestsJicAdapter = /\b(?:BSP|ORB)[- ]?to[- ]?JIC\b/i.test(spec.adapterRequiredNote || '');
  const targetStd =
    spec.threadStandard === 'UNSPECIFIED' || requestsJicAdapter ? 'JIC_37' : spec.threadStandard;

  const exactCandidates = MANUFACTURER_FITTING_DATABASE.filter(
    (f) =>
      f.role === 'HOSE_END' &&
      f.threadStandard === targetStd &&
      f.dashSize === spec.dashSize &&
      (f.hoseDashSize || f.dashSize) === hoseDash &&
      f.geometry === spec.geometry
  );
  if (exactCandidates.length > 0) {
    const famMatch = exactCandidates.find((c) =>
      c.compatibleHoseSeries.some((s) => hoseFamily.toUpperCase().includes(s.split(' ')[0].toUpperCase()))
    );
    return famMatch || exactCandidates[0];
  }

  const sameStdAndHose = MANUFACTURER_FITTING_DATABASE.filter(
    (f) =>
      f.role === 'HOSE_END' &&
      f.threadStandard === targetStd &&
      (f.hoseDashSize || f.dashSize) === hoseDash
  );
  if (sameStdAndHose.length > 0) {
    const geoPick = sameStdAndHose.find((c) => c.geometry === spec.geometry);
    return geoPick || sameStdAndHose[0];
  }

  const anyHoseStem = MANUFACTURER_FITTING_DATABASE.filter(
    (f) => f.role === 'HOSE_END' && (f.hoseDashSize || f.dashSize) === hoseDash
  );
  if (anyHoseStem.length > 0) return anyHoseStem[0];

  return MANUFACTURER_FITTING_DATABASE[2]; // JICF1212
}

export function buildEndConnectionChain(
  end: 'A' | 'B',
  req: CustomerDesignRequirements,
  spec: EndRequirementSpec,
  hoseFitting: ManufacturerFittingSpec,
  ctx: DesignerInventoryContext,
  customIntermediateIds?: string[]
): ChainNode[] {
  const nodes: ChainNode[] = [];

  const detail = spec.portOrMatingDetail || '';
  const isBlockOrPort = /block|port|manifold|valve|cylinder/i.test(detail);
  const explicitMaleInDetail = /\bMALE\b/i.test(detail) && !/\bFEMALE\b/i.test(detail);
  const explicitFemaleInDetail = /\bFEMALE\b/i.test(detail) && !/\bMALE\b/i.test(detail);
  const expectedMachineGender =
    spec.threadStandard === 'SAE_FLANGE_61' || spec.threadStandard === 'SAE_FLANGE_62'
      ? 'FLANGE_HEAD'
      : explicitMaleInDetail
        ? 'MALE'
        : explicitFemaleInDetail
          ? 'FEMALE'
          : isBlockOrPort
            ? 'FEMALE'
            : hoseFitting.gender === 'FEMALE'
              ? 'MALE'
              : hoseFitting.gender === 'MALE'
                ? 'FEMALE'
                : 'MALE';

  const machinePortSpec = makePortSpec(
    spec.threadStandard,
    expectedMachineGender,
    spec.dashSize,
    spec.portConfirmed
  );

  const machinePortNode: ChainNode = {
    id: `node-${end}-port`,
    end,
    order: 0,
    kind: 'MACHINE_PORT',
    label:
      spec.threadStandard === 'UNSPECIFIED'
        ? `End ${end} Machine / Block Port (${spec.dashSize} Unspecified)`
        : `End ${end} Mating Port (${spec.threadStandard.replace(/_/g, ' ')} ${expectedMachineGender} ${spec.dashSize})`,
    partNumber: 'CUSTOMER-PORT',
    manufacturer: req.machineModel || 'Customer Equipment',
    geometry: 'Straight',
    inputPort: machinePortSpec,
    outputPort: machinePortSpec,
    maxPressurePsi: 10000,
    maxPressureBar: 690,
    cutOffMm: 0,
    stockMatch: {
      priorityTier: spec.portConfirmed ? 1 : 4,
      availabilityStatus: spec.portConfirmed ? 'IN STOCK' : 'TECHNICAL VERIFICATION REQUIRED',
      confirmedHazmatStock: true,
      hazmatStockCode: 'CUSTOMER PORT',
      erpItemCode: '',
      jachrisCode: '',
      gatesCode: '',
      regularCode: '',
      manufacturer: req.machineModel || 'Equipment Port',
      manufacturerPartNumber: 'EQUIPMENT-PORT',
      description: spec.portOrMatingDetail || `Equipment Port ${spec.dashSize}`,
      qtyOnHand: null,
      minStock: null,
      warehouseLocation: 'Customer Equipment',
      binLocation: '—',
      uom: 'EA',
      pressureRatingPsi: null,
      sourceLabel: spec.portConfirmed ? 'Confirmed Customer Port' : 'Requires Port Verification',
    },
  };
  nodes.push(machinePortNode);

  // Determine intermediate adapters / reducers
  let intermediates: ManufacturerFittingSpec[] = [];
  if (customIntermediateIds && customIntermediateIds.length > 0) {
    intermediates = customIntermediateIds
      .map((id) => MANUFACTURER_FITTING_DATABASE.find((f) => f.id === id))
      .filter((f): f is ManufacturerFittingSpec => Boolean(f));
  } else {
    // Auto-select adapters for Example 1, Example 2, or thread/size conversions
    const needsThreadOrSizeConversion =
      spec.threadStandard !== hoseFitting.threadStandard ||
      spec.dashSize !== hoseFitting.dashSize ||
      (expectedMachineGender === 'FEMALE' && hoseFitting.gender === 'FEMALE');

    if (spec.adapterRequiredNote && /reducer.*-10|NPT.*JIC/i.test(spec.adapterRequiredNote)) {
      // Example 2 chain: BSPP/NPT -12 -> Reducer -12 to -10 -> NPT/JIC adapter
      const bspToNpt = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-bsp12-to-npt12');
      const nptReducer = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-npt12-to-npt10-red');
      const nptToJic = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-npt10-to-jic10');
      if (spec.threadStandard === 'BSPP' && bspToNpt) intermediates.push(bspToNpt);
      if (nptReducer) intermediates.push(nptReducer);
      if (nptToJic) intermediates.push(nptToJic);
    } else if (needsThreadOrSizeConversion && spec.threadStandard !== 'UNSPECIFIED') {
      if (spec.threadStandard === 'SAE_ORB' && spec.dashSize === '-12' && hoseFitting.threadStandard === 'JIC_37' && hoseFitting.dashSize === '-16') {
        const orbJump = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-orb12-to-jic16');
        if (orbJump) intermediates.push(orbJump);
      } else if (spec.threadStandard === 'SAE_ORB' && hoseFitting.threadStandard === 'JIC_37' && spec.dashSize === '-12') {
        const orbStd = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-orb12-to-jic12');
        if (orbStd) intermediates.push(orbStd);
      } else if (spec.threadStandard === 'SAE_ORB' && hoseFitting.threadStandard === 'JIC_37' && spec.dashSize === '-08') {
        const orb08 = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-orb08-to-jic08');
        if (orb08) intermediates.push(orb08);
      } else if (spec.threadStandard === 'BSPP' && hoseFitting.threadStandard === 'JIC_37' && spec.dashSize === '-12') {
        const bspJic = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-bsp12-to-jic12');
        if (bspJic) intermediates.push(bspJic);
      } else if (spec.threadStandard === 'BSPP' && hoseFitting.threadStandard === 'JIC_37' && spec.dashSize === '-08') {
        const bspJic08 = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-bsp08-to-jic08');
        if (bspJic08) intermediates.push(bspJic08);
      } else if (spec.threadStandard === 'BSPT' && hoseFitting.threadStandard === 'JIC_37' && spec.dashSize === '-12') {
        const bsptJic = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-bspt12-to-jic12');
        if (bsptJic) intermediates.push(bsptJic);
      } else if (spec.threadStandard === 'JIC_37' && spec.dashSize === '-12' && hoseFitting.threadStandard === 'JIC_37' && hoseFitting.dashSize === '-16') {
        const jicJump = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'adp-jic12-to-jic16');
        if (jicJump) intermediates.push(jicJump);
      }
    }
  }

  intermediates.forEach((adp, idx) => {
    const inPort = makePortSpec(
      adp.threadStandard,
      adp.gender,
      adp.dashSize,
      true
    );
    const outPort = makePortSpec(
      adp.secondaryThreadStandard || adp.threadStandard,
      adp.secondaryGender || adp.gender,
      adp.secondaryDashSize || adp.dashSize,
      true
    );
    nodes.push({
      id: `node-${end}-adp-${idx}-${adp.id}`,
      end,
      order: idx + 1,
      kind: adp.role === 'REDUCER' ? 'REDUCER' : adp.role === 'BULKHEAD' ? 'BULKHEAD' : 'ADAPTER',
      label: adp.description,
      partNumber: adp.partNumber,
      manufacturer: adp.manufacturer,
      geometry: adp.geometry,
      inputPort: inPort,
      outputPort: outPort,
      maxPressurePsi: adp.maxWorkingPressurePsi,
      maxPressureBar: adp.maxWorkingPressureBar,
      cutOffMm: adp.cutOffFactorMm,
      stockMatch: matchFittingOrAdapterToHazmatStock(
        adp,
        ctx,
        `Bridge ${inPort.threadStandard} ${inPort.dashSize} → ${outPort.threadStandard} ${outPort.dashSize}`
      ),
    });
  });

  // Final Hose Fitting node
  const fittingPort = makePortSpec(
    hoseFitting.threadStandard,
    hoseFitting.gender,
    hoseFitting.dashSize,
    true
  );
  nodes.push({
    id: `node-${end}-hose-fitting`,
    end,
    order: nodes.length,
    kind: 'HOSE_FITTING',
    label: hoseFitting.description,
    partNumber: hoseFitting.partNumber,
    manufacturer: hoseFitting.manufacturer,
    geometry: hoseFitting.geometry,
    inputPort: fittingPort,
    outputPort: fittingPort,
    maxPressurePsi: hoseFitting.maxWorkingPressurePsi,
    maxPressureBar: hoseFitting.maxWorkingPressureBar,
    cutOffMm: hoseFitting.cutOffFactorMm,
    stockMatch: matchFittingOrAdapterToHazmatStock(hoseFitting, ctx),
  });

  // Link interface checks between consecutive nodes
  for (let i = 0; i < nodes.length - 1; i++) {
    nodes[i].interfaceToNextCheck = evaluateChainInterface(
      nodes[i].outputPort,
      nodes[i + 1].inputPort
    );
  }

  return nodes;
}

export function getAvailableAdaptersAndReducers(): ManufacturerFittingSpec[] {
  return MANUFACTURER_FITTING_DATABASE.filter(
    (f) => f.role === 'ADAPTER' || f.role === 'REDUCER' || f.role === 'BULKHEAD' || f.role === 'ELBOW'
  );
}
