import {
  BomLineItem,
  ChainNode,
  CrimpLookupResult,
  CustomerDesignRequirements,
  EngineeringCheckItem,
  HoseAssemblyDesign,
  HoseCutCalculation,
  ManufacturerFittingSpec,
  ManufacturerHoseSpec,
  StockMatchResult,
  ValidationOutcome,
  ValidationReport,
} from '../../types/designer';
import { MANUFACTURER_FITTING_DATABASE } from '../../data/designerTechnicalDb';
import { assessPortClarifications } from './fittingIdentifier';
import {
  calculateHoseCutLength,
  convertLengthToMm,
  convertPressureToBar,
  convertPressureToPsi,
  evaluateHoseSelection,
} from './hoseSelector';
import { lookupCrimpSpecification } from './crimpConfigurator';
import {
  DesignerInventoryContext,
  matchFerruleToHazmatStock,
  matchFittingOrAdapterToHazmatStock,
  matchHoseToHazmatStock,
} from './stockMatcher';
import {
  buildEndConnectionChain,
  selectBestHoseFittingForEnd,
} from './chainBuilder';

function worstOutcome(outcomes: ValidationOutcome[]): ValidationOutcome {
  if (outcomes.includes('RED')) return 'RED';
  if (outcomes.includes('AMBER')) return 'AMBER';
  return 'GREEN';
}

export function validateHoseAssemblyDesign(params: {
  requirements: CustomerDesignRequirements;
  selectedHose: ManufacturerHoseSpec;
  endAChain: ChainNode[];
  endBChain: ChainNode[];
  endAHoseFitting: ManufacturerFittingSpec;
  endBHoseFitting: ManufacturerFittingSpec;
  crimpEndA: CrimpLookupResult;
  crimpEndB: CrimpLookupResult;
  cutCalculation: HoseCutCalculation;
}): ValidationReport {
  const {
    requirements,
    selectedHose,
    endAChain,
    endBChain,
    endAHoseFitting,
    endBHoseFitting,
    crimpEndA,
    crimpEndB,
    cutCalculation,
  } = params;

  const operatingPsi = convertPressureToPsi(requirements.operatingPressure, requirements.pressureUnit);
  const spikePsi = requirements.maxSpikePressure
    ? convertPressureToPsi(requirements.maxSpikePressure, requirements.pressureUnit)
    : operatingPsi;
  const requiredPsi = Math.max(operatingPsi, spikePsi);

  const allChainInterfaces = [
    ...endAChain.slice(0, -1).map((n, i) => ({ end: 'A', idx: i, check: n.interfaceToNextCheck!, from: n.label, to: endAChain[i + 1].label })),
    ...endBChain.slice(0, -1).map((n, i) => ({ end: 'B', idx: i, check: n.interfaceToNextCheck!, from: n.label, to: endBChain[i + 1].label })),
  ];

  // Check 1: Connection standard compatibility
  const stdFailures = allChainInterfaces.filter((x) => !x.check.threadMatch);
  const stdOutcome: ValidationOutcome = stdFailures.some((f) => f.check.severity === 'RED')
    ? 'RED'
    : stdFailures.length > 0
      ? 'AMBER'
      : 'GREEN';

  // Check 2: Thread compatibility
  const threadOutcome: ValidationOutcome = stdFailures.some((f) => f.check.severity === 'RED')
    ? 'RED'
    : !requirements.endA.portConfirmed || !requirements.endB.portConfirmed
      ? 'AMBER'
      : 'GREEN';

  // Check 3: Male/female compatibility
  const genderFailures = allChainInterfaces.filter((x) => x.check.threadMatch && x.check.sizeMatch && !x.check.genderMatch);
  const genderOutcome: ValidationOutcome = genderFailures.length > 0
    ? 'RED'
    : allChainInterfaces.some((x) => x.check.severity === 'AMBER')
      ? 'AMBER'
      : 'GREEN';

  // Check 4: Dash size compatibility
  const sizeFailures = allChainInterfaces.filter((x) => x.check.threadMatch && !x.check.sizeMatch);
  const fittingStemA = endAHoseFitting.hoseDashSize || endAHoseFitting.dashSize;
  const fittingStemB = endBHoseFitting.hoseDashSize || endBHoseFitting.dashSize;
  const stemMismatch = fittingStemA !== selectedHose.dashSize || fittingStemB !== selectedHose.dashSize;
  const sizeOutcome: ValidationOutcome =
    sizeFailures.length > 0 || stemMismatch ? 'RED' : 'GREEN';

  // Check 5: Sealing surface compatibility
  const sealOutcome: ValidationOutcome = allChainInterfaces.some((x) => !x.check.sealingMatch && x.check.severity === 'RED')
    ? 'RED'
    : allChainInterfaces.some((x) => !x.check.sealingMatch)
      ? 'AMBER'
      : 'GREEN';

  // Check 6: Hose and fitting compatibility
  const endASeriesOk = endAHoseFitting.compatibleHoseSeries.some((s) =>
    selectedHose.family.toUpperCase().includes(s.split(' ')[0].toUpperCase())
  );
  const endBSeriesOk = endBHoseFitting.compatibleHoseSeries.some((s) =>
    selectedHose.family.toUpperCase().includes(s.split(' ')[0].toUpperCase())
  );
  const hoseFittingOutcome: ValidationOutcome = stemMismatch
    ? 'RED'
    : endASeriesOk && endBSeriesOk
      ? 'GREEN'
      : 'AMBER';

  // Check 7: Maximum working pressure (lowest rated component governs!)
  const ratedComponents: Array<{ name: string; psi: number }> = [
    { name: `Hose: ${selectedHose.manufacturer} ${selectedHose.family} ${selectedHose.dashSize}`, psi: selectedHose.maxWorkingPressurePsi },
    { name: `End A Fitting: ${endAHoseFitting.partNumber}`, psi: endAHoseFitting.maxWorkingPressurePsi },
    { name: `End B Fitting: ${endBHoseFitting.partNumber}`, psi: endBHoseFitting.maxWorkingPressurePsi },
    ...endAChain
      .filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING')
      .map((n) => ({ name: `End A ${n.kind}: ${n.partNumber}`, psi: n.maxPressurePsi })),
    ...endBChain
      .filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING')
      .map((n) => ({ name: `End B ${n.kind}: ${n.partNumber}`, psi: n.maxPressurePsi })),
  ];
  ratedComponents.sort((a, b) => a.psi - b.psi);
  const lowestComp = ratedComponents[0];
  const effectiveAssemblyMaxPsi = lowestComp ? lowestComp.psi : selectedHose.maxWorkingPressurePsi;
  const effectiveAssemblyMaxBar = Math.round((effectiveAssemblyMaxPsi / 14.5038) * 10) / 10;

  const wpOutcome: ValidationOutcome =
    operatingPsi <= 0
      ? 'AMBER'
      : effectiveAssemblyMaxPsi >= operatingPsi
        ? 'GREEN'
        : 'RED';

  // Check 8: Pressure surge suitability
  const surgeOutcome: ValidationOutcome =
    spikePsi > effectiveAssemblyMaxPsi
      ? 'RED'
      : requirements.highImpulseDuty && selectedHose.impulseCycles < 500000
        ? 'AMBER'
        : 'GREEN';

  // Check 9: Hydraulic fluid compatibility
  const fluidOutcome: ValidationOutcome = selectedHose.compatibleMedia.includes(requirements.hydraulicMedium)
    ? 'GREEN'
    : 'RED';

  // Check 10: Operating temperature
  const tempOutcome: ValidationOutcome =
    requirements.operatingTempMinC < selectedHose.minTempC ||
    requirements.operatingTempMaxC > selectedHose.maxTempC
      ? 'RED'
      : 'GREEN';

  // Check 11: Hose bend radius
  const bendOutcome: ValidationOutcome =
    requirements.minimumClearanceRadiusMm &&
    requirements.minimumClearanceRadiusMm > 0 &&
    requirements.minimumClearanceRadiusMm < selectedHose.minBendRadiusMm
      ? 'RED'
      : 'GREEN';

  // Check 12: Hose length & routing
  const overallMm = convertLengthToMm(requirements.hoseLengthValue, requirements.hoseLengthUnit);
  const lengthOutcome: ValidationOutcome =
    overallMm <= 0
      ? 'AMBER'
      : cutCalculation.cutHoseLengthMm < 80
        ? 'RED'
        : cutCalculation.cutHoseLengthMm < 180
          ? 'AMBER'
          : 'GREEN';

  // Check 13: Crimp specification availability
  const crimpOutcome: ValidationOutcome =
    crimpEndA.verified && crimpEndB.verified
      ? 'GREEN'
      : !crimpEndA.verified && !crimpEndB.verified
        ? 'AMBER'
        : 'AMBER';

  // Check 14: Adapter pressure rating
  const adapters = [...endAChain, ...endBChain].filter(
    (n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING'
  );
  const underRatedAdapter = adapters.find((a) => a.maxPressurePsi < requiredPsi);
  const adapterPressureOutcome: ValidationOutcome = underRatedAdapter ? 'RED' : 'GREEN';

  // Check 15: Manufacturer assembly requirements
  const hasSkive = selectedHose.skiveRequirement !== 'NO-SKIVE';
  const hasCatFlangeNote =
    endAHoseFitting.threadStandard === 'SAE_FLANGE_62' ||
    endBHoseFitting.threadStandard === 'SAE_FLANGE_62';
  const mfgReqOutcome: ValidationOutcome =
    requirements.abrasionEnvironment === 'NON_CONDUCTIVE_ELECTRICAL' && !selectedHose.nonConductive
      ? 'RED'
      : 'GREEN';

  const checks: EngineeringCheckItem[] = [
    {
      id: 'chk-1-standard',
      title: '1. Connection Standard Compatibility',
      outcome: stdOutcome,
      ruleDetail:
        stdFailures[0]?.check.reason ||
        'All adjacent end connections share matching verified thread/flange standards.',
      measuredValue: `End A: ${requirements.endA.threadStandard} · End B: ${requirements.endB.threadStandard}`,
      requiredLimit: 'Confirmed Standard Match',
    },
    {
      id: 'chk-2-thread',
      title: '2. Thread Form, Pitch & Taper Check',
      outcome: threadOutcome,
      ruleDetail:
        stdFailures[0]?.check.reason ||
        (!requirements.endA.portConfirmed || !requirements.endB.portConfirmed
          ? 'Port thread pitch/standard requires technician confirmation prior to swaging.'
          : 'Thread pitch and flank geometry verified (BSP != NPT, JIC != ORFS).'),
      measuredValue: `${endAHoseFitting.threadSpec} / ${endBHoseFitting.threadSpec}`,
      requiredLimit: 'Exact Pitch & Angle Match',
    },
    {
      id: 'chk-3-gender',
      title: '3. Male / Female Mating Orientation',
      outcome: genderOutcome,
      ruleDetail:
        genderFailures[0]?.check.reason ||
        'Every chain interface pairs Male ↔ Female (or matched 4-bolt Flange Head).',
      measuredValue: `End A: ${endAHoseFitting.gender} · End B: ${endBHoseFitting.gender}`,
      requiredLimit: 'Opposite Mating Gender',
    },
    {
      id: 'chk-4-dash',
      title: '4. Dash Size & Bore Matching',
      outcome: sizeOutcome,
      ruleDetail: stemMismatch
        ? `Fitting hose stem (${fittingStemA}/${fittingStemB}) mismatches selected hose ${selectedHose.dashSize}.`
        : sizeFailures[0]?.check.reason ||
          `All chain ports and hose stems aligned (${selectedHose.dashSize} hose).`,
      measuredValue: `Hose ${selectedHose.dashSize} · Ends ${endAHoseFitting.dashSize}/${endBHoseFitting.dashSize}`,
      requiredLimit: 'Matched Dash Sizes',
    },
    {
      id: 'chk-5-sealing',
      title: '5. Sealing Surface Geometry',
      outcome: sealOutcome,
      ruleDetail:
        allChainInterfaces.find((x) => !x.check.sealingMatch)?.check.reason ||
        `${endAHoseFitting.sealingMethod} & ${endBHoseFitting.sealingMethod}`,
      measuredValue: `${endAHoseFitting.sealingMethod}`,
      requiredLimit: 'Matched Seat Angle / O-Ring',
    },
    {
      id: 'chk-6-hose-fit',
      title: '6. Hose-to-Fitting Stem Compatibility',
      outcome: hoseFittingOutcome,
      ruleDetail:
        hoseFittingOutcome === 'GREEN'
          ? `Fitting series (${endAHoseFitting.series}) verified for ${selectedHose.family}.`
          : `Verify manufacturer stem approval between ${selectedHose.family} and ${endAHoseFitting.series}.`,
      measuredValue: `${selectedHose.family} × ${endAHoseFitting.series}`,
      requiredLimit: 'Approved Series Match',
    },
    {
      id: 'chk-7-wp',
      title: '7. Assembly Maximum Working Pressure',
      outcome: wpOutcome,
      ruleDetail: `Assembly WP governed by lowest rated component: ${lowestComp?.name || 'Hose'} (${effectiveAssemblyMaxPsi} PSI / ${effectiveAssemblyMaxBar} bar).`,
      measuredValue: `${effectiveAssemblyMaxPsi} PSI (${effectiveAssemblyMaxBar} bar)`,
      requiredLimit: `>= ${operatingPsi} PSI (${convertPressureToBar(operatingPsi, 'PSI')} bar)`,
    },
    {
      id: 'chk-8-surge',
      title: '8. Pressure Surge & Impulse Suitability',
      outcome: surgeOutcome,
      ruleDetail:
        surgeOutcome === 'RED'
          ? `Peak spike pressure (${spikePsi} PSI) exceeds assembly limit (${effectiveAssemblyMaxPsi} PSI).`
          : `Impulse endurance ${selectedHose.impulseCycles.toLocaleString()} cycles vs ${spikePsi} PSI peak.`,
      measuredValue: `${selectedHose.impulseCycles.toLocaleString()} cycles`,
      requiredLimit: `Peak <= ${effectiveAssemblyMaxPsi} PSI`,
    },
    {
      id: 'chk-9-fluid',
      title: '9. Hydraulic Medium Compatibility',
      outcome: fluidOutcome,
      ruleDetail:
        fluidOutcome === 'GREEN'
          ? `Inner tube elastomeric compound approved for ${requirements.hydraulicMedium.replace(/_/g, ' ')}.`
          : `${selectedHose.family} tube is NOT approved for ${requirements.hydraulicMedium.replace(/_/g, ' ')}.`,
      measuredValue: requirements.hydraulicMedium.replace(/_/g, ' '),
      requiredLimit: selectedHose.compatibleMedia.join(', '),
    },
    {
      id: 'chk-10-temp',
      title: '10. Operating Temperature Envelope',
      outcome: tempOutcome,
      ruleDetail: `Required range ${requirements.operatingTempMinC}°C to ${requirements.operatingTempMaxC}°C vs hose spec ${selectedHose.minTempC}°C to ${selectedHose.maxTempC}°C.`,
      measuredValue: `${requirements.operatingTempMinC}°C .. ${requirements.operatingTempMaxC}°C`,
      requiredLimit: `${selectedHose.minTempC}°C .. ${selectedHose.maxTempC}°C`,
    },
    {
      id: 'chk-11-bend',
      title: '11. Minimum Bend Radius Check',
      outcome: bendOutcome,
      ruleDetail:
        requirements.minimumClearanceRadiusMm && requirements.minimumClearanceRadiusMm > 0
          ? `Clearance ${requirements.minimumClearanceRadiusMm} mm vs hose MBR ${selectedHose.minBendRadiusMm} mm.`
          : `Hose minimum bend radius ${selectedHose.minBendRadiusMm} mm (${selectedHose.constructionType}).`,
      measuredValue: `${selectedHose.minBendRadiusMm} mm MBR`,
      requiredLimit: requirements.minimumClearanceRadiusMm
        ? `<= ${requirements.minimumClearanceRadiusMm} mm`
        : 'Standard routing',
    },
    {
      id: 'chk-12-length',
      title: '12. Overall & Cut Hose Length',
      outcome: lengthOutcome,
      ruleDetail:
        overallMm <= 0
          ? 'Overall assembly length not specified — measure face-to-face OAL (or pin-to-pin) before cutting hose.'
          : `Overall ${cutCalculation.overallLengthMm} mm minus Cut-Offs (${cutCalculation.endACutOffMm} + ${cutCalculation.endBCutOffMm} mm) = Cut Hose ${cutCalculation.cutHoseLengthMm} mm.`,
      measuredValue: overallMm <= 0 ? 'UNCONFIRMED' : `Cut ${cutCalculation.cutHoseLengthMm} mm ± ${cutCalculation.toleranceMm} mm`,
      requiredLimit: '>= 80 mm live flex length',
    },
    {
      id: 'chk-13-crimp',
      title: '13. Validated Crimp Specification Check',
      outcome: crimpOutcome,
      ruleDetail:
        crimpOutcome === 'GREEN'
          ? `End A (${crimpEndA.crimpDiameterDisplay}) & End B (${crimpEndB.crimpDiameterDisplay}) verified against manufacturer tables.`
          : 'CRIMP SPECIFICATION NOT VERIFIED – MANUFACTURER DATA REQUIRED.',
      measuredValue: crimpEndA.verified ? crimpEndA.crimpDiameterDisplay : 'UNVERIFIED',
      requiredLimit: 'Validated Manufacturer Crimp Table',
    },
    {
      id: 'chk-14-adapters',
      title: '14. Adapter & Reducer Pressure Ratings',
      outcome: adapterPressureOutcome,
      ruleDetail: underRatedAdapter
        ? `Adapter ${underRatedAdapter.partNumber} rated ${underRatedAdapter.maxPressurePsi} PSI is below demand ${requiredPsi} PSI.`
        : adapters.length > 0
          ? `All ${adapters.length} adapter/reducer node(s) meet pressure requirement.`
          : 'Direct hose-end connection (no external adapter pressure derate).',
      measuredValue: adapters.length > 0 ? `${Math.min(...adapters.map((a) => a.maxPressurePsi))} PSI min adapter` : 'Direct fit',
      requiredLimit: `>= ${requiredPsi} PSI`,
    },
    {
      id: 'chk-15-mfg',
      title: '15. Manufacturer Assembly Requirements',
      outcome: mfgReqOutcome,
      ruleDetail: [
        hasSkive ? `Mandatory ${selectedHose.skiveRequirement}` : 'No-skive assembly',
        hasCatFlangeNote ? 'Verify CAT 14.2 mm heavy shoulder vs standard 9.5 mm Code 62' : null,
        requirements.abrasionEnvironment === 'NON_CONDUCTIVE_ELECTRICAL' && !selectedHose.nonConductive
          ? 'CRITICAL: SAE 100R7/R8 Non-Conductive hose required'
          : null,
      ]
        .filter(Boolean)
        .join(' · '),
      measuredValue: selectedHose.skiveRequirement,
      requiredLimit: 'Manufacturer Assembly Standard',
    },
  ];

  const overallOutcome = worstOutcome(checks.map((c) => c.outcome));
  const blockingReasons = checks
    .filter((c) => c.outcome === 'RED')
    .map((c) => `${c.title}: ${c.ruleDetail}`);
  const advisoryWarnings = checks
    .filter((c) => c.outcome === 'AMBER')
    .map((c) => `${c.title}: ${c.ruleDetail}`);

  return {
    overallOutcome,
    approvedForWorkshop: overallOutcome === 'GREEN',
    effectiveAssemblyMaxPsi,
    effectiveAssemblyMaxBar,
    limitingComponent: lowestComp?.name || selectedHose.family,
    blockingReasons,
    advisoryWarnings,
    checks,
  };
}

export interface DesignOverrides {
  hoseId?: string;
  endAFittingId?: string;
  endBFittingId?: string;
  endAAdapterIds?: string[];
  endBAdapterIds?: string[];
  orientationClockingDeg?: number;
}

export function assembleHoseDesign(
  requirements: CustomerDesignRequirements,
  overrides: DesignOverrides,
  ctx: DesignerInventoryContext
): HoseAssemblyDesign {
  const hoseEval = evaluateHoseSelection(requirements, overrides.hoseId);
  const selectedHose = hoseEval.recommended?.hose!;

  const endAHoseFitting =
    (overrides.endAFittingId
      ? MANUFACTURER_FITTING_DATABASE.find((f) => f.id === overrides.endAFittingId)
      : undefined) || selectBestHoseFittingForEnd(requirements.endA, selectedHose.dashSize, selectedHose.family);

  const endBHoseFitting =
    (overrides.endBFittingId
      ? MANUFACTURER_FITTING_DATABASE.find((f) => f.id === overrides.endBFittingId)
      : undefined) || selectBestHoseFittingForEnd(requirements.endB, selectedHose.dashSize, selectedHose.family);

  const endAChain = buildEndConnectionChain(
    'A',
    requirements,
    requirements.endA,
    endAHoseFitting,
    ctx,
    overrides.endAAdapterIds
  );

  const endBChain = buildEndConnectionChain(
    'B',
    requirements,
    requirements.endB,
    endBHoseFitting,
    ctx,
    overrides.endBAdapterIds
  );

  const hoseStockMatch = matchHoseToHazmatStock(selectedHose, ctx);
  const endAFittingStock = matchFittingOrAdapterToHazmatStock(endAHoseFitting, ctx);
  const endBFittingStock = matchFittingOrAdapterToHazmatStock(endBHoseFitting, ctx);

  const crimpEndA = lookupCrimpSpecification(selectedHose, endAHoseFitting);
  const crimpEndB = lookupCrimpSpecification(selectedHose, endBHoseFitting);

  const endAFerruleStock = matchFerruleToHazmatStock(
    crimpEndA.ferrulePartNumber,
    selectedHose.dashSize,
    ctx
  );
  const endBFerruleStock = matchFerruleToHazmatStock(
    crimpEndB.ferrulePartNumber,
    selectedHose.dashSize,
    ctx
  );

  const cutCalculation = calculateHoseCutLength(
    requirements,
    endAHoseFitting,
    endBHoseFitting,
    overrides.orientationClockingDeg
  );

  const validation = validateHoseAssemblyDesign({
    requirements,
    selectedHose,
    endAChain,
    endBChain,
    endAHoseFitting,
    endBHoseFitting,
    crimpEndA,
    crimpEndB,
    cutCalculation,
  });

  // Build Structured Bill of Materials (BOM)
  const qty = Math.max(1, requirements.quantity || 1);
  const bom: BomLineItem[] = [];
  let lineNo = 1;

  const pushChainAdapters = (chain: ChainNode[], endLabel: 'A' | 'B') => {
    chain
      .filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING')
      .forEach((node) => {
        bom.push({
          lineNo: lineNo++,
          componentRole: `End ${endLabel} ${node.kind}`,
          partNumber: node.partNumber,
          hazmatCode: node.stockMatch.hazmatStockCode || '—',
          erpItemCode: node.stockMatch.erpItemCode || '—',
          manufacturer: node.manufacturer,
          description: node.label,
          quantity: qty,
          uom: 'EA',
          pressureRatingPsi: node.maxPressurePsi,
          stockStatus: node.stockMatch.availabilityStatus,
          priorityTier: node.stockMatch.priorityTier,
          warehouseBin: `${node.stockMatch.warehouseLocation} / ${node.stockMatch.binLocation}`,
          sourceReference: node.stockMatch.sourceLabel,
        });
      });
  };

  const pushFittingAndFerrule = (
    label: 'A' | 'B',
    fit: ManufacturerFittingSpec,
    fitStock: StockMatchResult,
    crimp: CrimpLookupResult,
    ferruleStock: StockMatchResult
  ) => {
    bom.push({
      lineNo: lineNo++,
      componentRole: `End ${label} Hose Fitting`,
      partNumber: fit.partNumber,
      hazmatCode: fitStock.hazmatStockCode || '—',
      erpItemCode: fitStock.erpItemCode || '—',
      manufacturer: fit.manufacturer,
      description: fit.description,
      quantity: qty,
      uom: 'EA',
      pressureRatingPsi: fit.maxWorkingPressurePsi,
      stockStatus: fitStock.availabilityStatus,
      priorityTier: fitStock.priorityTier,
      warehouseBin: `${fitStock.warehouseLocation} / ${fitStock.binLocation}`,
      sourceReference: fit.sourceReference,
    });
    bom.push({
      lineNo: lineNo++,
      componentRole: `End ${label} Ferrule / Collar`,
      partNumber: crimp.ferrulePartNumber,
      hazmatCode: ferruleStock.hazmatStockCode || '—',
      erpItemCode: ferruleStock.erpItemCode || '—',
      manufacturer: ferruleStock.manufacturer,
      description: ferruleStock.description,
      quantity: qty,
      uom: 'EA',
      pressureRatingPsi: selectedHose.maxWorkingPressurePsi,
      stockStatus: ferruleStock.availabilityStatus,
      priorityTier: ferruleStock.priorityTier,
      warehouseBin: `${ferruleStock.warehouseLocation} / ${ferruleStock.binLocation}`,
      sourceReference: crimp.sourceReference,
    });
  };

  pushChainAdapters(endAChain, 'A');
  pushFittingAndFerrule('A', endAHoseFitting, endAFittingStock, crimpEndA, endAFerruleStock);

  const hoseMetresPerAsm = Math.round((cutCalculation.cutHoseLengthMm / 1000) * 1000) / 1000;
  bom.push({
    lineNo: lineNo++,
    componentRole: 'Hydraulic Hose (Cut Length)',
    partNumber: selectedHose.partNumber,
    hazmatCode: hoseStockMatch.hazmatStockCode || '—',
    erpItemCode: hoseStockMatch.erpItemCode || '—',
    manufacturer: selectedHose.manufacturer,
    description: `${selectedHose.family} ${selectedHose.dashSize} (${selectedHose.standard}) — Cut ${cutCalculation.cutHoseLengthMm} mm × ${qty} asm`,
    quantity: Math.round(hoseMetresPerAsm * qty * 100) / 100,
    uom: 'M',
    pressureRatingPsi: selectedHose.maxWorkingPressurePsi,
    stockStatus: hoseStockMatch.availabilityStatus,
    priorityTier: hoseStockMatch.priorityTier,
    warehouseBin: `${hoseStockMatch.warehouseLocation} / ${hoseStockMatch.binLocation}`,
    sourceReference: selectedHose.sourceReference,
  });

  pushFittingAndFerrule('B', endBHoseFitting, endBFittingStock, crimpEndB, endBFerruleStock);
  pushChainAdapters(endBChain, 'B');

  const clarificationQuestions = assessPortClarifications(requirements);

  return {
    designId: `HZD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
    createdAtIso: new Date().toISOString(),
    requirements,
    selectedHose,
    hoseStockMatch,
    endAChain,
    endBChain,
    endAHoseFitting,
    endBHoseFitting,
    endAFittingStock,
    endBFittingStock,
    endAFerruleStock,
    endBFerruleStock,
    crimpEndA,
    crimpEndB,
    cutCalculation,
    validation,
    bom,
    clarificationQuestions,
  };
}
