import {
  AiParsedRequirementsResponse,
  AssemblyBuildOption,
  ChainNode,
  CustomerDesignRequirements,
  HoseAssemblyDesign,
  ManufacturerFittingSpec,
  ProvenanceEntry,
  RecommendedAccessoryOption,
  RecommendedAccessorySpec,
  RecommendedFittingOption,
  RecommendedHoseOption,
  ScenarioRecommendationReport,
} from '../../types/designer';
import { MANUFACTURER_FITTING_DATABASE } from '../../data/designerTechnicalDb';
import { analyzeFailureDescription, enrichScenarioInterpretation } from './fittingIdentifier';
import { convertPressureToPsi, evaluateHoseSelection } from './hoseSelector';
import {
  DesignerInventoryContext,
  matchFittingOrAdapterToHazmatStock,
  matchHoseToHazmatStock,
} from './stockMatcher';

function scoreAccessoryCandidateText(
  haystack: string,
  spec: RecommendedAccessorySpec,
  hoseDash: string,
  hoseOdMm: number
): number {
  const upper = haystack.toUpperCase();
  let score = 0;

  for (const kw of spec.searchKeywords) {
    if (upper.includes(kw.toUpperCase())) {
      score += 20;
    }
  }
  if (score === 0) return 0;

  const dashDigits = hoseDash.replace('-', '');
  if (upper.includes(`ID-${dashDigits}`) || upper.includes(`-${dashDigits}`)) {
    score += 25;
  }

  // Match spiral guard nominal OD (e.g. SGX-20mm, SGX-25, SGX-32, SGX-40, SGX-50)
  if (spec.category === 'SPIRAL_GUARD') {
    const sgxMatch = upper.match(/SGX\s*-?\s*(\d{2,3})/);
    if (sgxMatch && hoseOdMm > 0) {
      const guardMm = Number(sgxMatch[1]);
      const diff = Math.abs(guardMm - hoseOdMm);
      if (diff <= 4) score += 30;
      else if (diff <= 9) score += 15;
    }
  }

  // Match Dowty washer nominal bore (LWB 16, LWB 20, etc.)
  if (spec.category === 'SEAL_OR_ORING_KIT') {
    const lwbMatch = upper.match(/\bLWB\s*(\d{2})/);
    if (lwbMatch && dashDigits) {
      if (lwbMatch[1] === dashDigits) score += 20;
    }
  }

  return score;
}

function findBestAccessoryStockMatch(
  spec: RecommendedAccessorySpec,
  hoseDash: string,
  hoseOdMm: number,
  ctx: DesignerInventoryContext
): RecommendedAccessoryOption['matchedStock'] {
  const erpPool = [...(ctx.importedOverrideItems || []), ...ctx.stockItems];

  let bestErp: { score: number; item: (typeof erpPool)[number] } | null = null;
  for (const item of erpPool) {
    const hay = `${item.itemCode} ${item.supplierItemCode} ${item.apn} ${item.description}`;
    const score = scoreAccessoryCandidateText(hay, spec, hoseDash, hoseOdMm);
    if (score > 0 && (!bestErp || score > bestErp.score)) {
      bestErp = { score, item };
    }
  }
  if (bestErp) {
    const { item } = bestErp;
    return {
      itemCode: item.itemCode,
      supplierCode: item.supplierItemCode || item.apn || item.itemCode,
      description: item.description,
      qtyOnHand: item.qtyOnHand,
      uom: item.uomCode || 'EA',
      warehouseBin: `${item.warehouseCode || 'Main'} / ${item.binLocation || '—'}`,
      source: 'ERP Inventory',
    };
  }

  let bestHazmat: { score: number; item: (typeof ctx.hazmatStock)[number] } | null = null;
  for (const h of ctx.hazmatStock) {
    const hay = `${h.stockCode} ${h.customerStockCode} ${h.hazmatCode} ${h.itemDescription}`;
    const score = scoreAccessoryCandidateText(hay, spec, hoseDash, hoseOdMm);
    if (score > 0 && (!bestHazmat || score > bestHazmat.score)) {
      bestHazmat = { score, item: h };
    }
  }
  if (bestHazmat) {
    const { item } = bestHazmat;
    return {
      itemCode: item.stockCode || item.hazmatCode,
      supplierCode: item.customerStockCode || item.hazmatCode || item.stockCode,
      description: item.itemDescription || item.hazmatCode || item.stockCode,
      qtyOnHand: null,
      uom: 'EA',
      warehouseBin: item.section || 'Client Stock List',
      source: 'Client Stock List',
    };
  }

  let bestCat: { score: number; item: (typeof ctx.catalogue)[number] } | null = null;
  for (const c of ctx.catalogue) {
    if (c.isSample) continue;
    const hay = `${c.supplierItemCode} ${c.regularCode} ${c.jachrisCode} ${c.description}`;
    const score = scoreAccessoryCandidateText(hay, spec, hoseDash, hoseOdMm);
    if (score > 0 && (!bestCat || score > bestCat.score)) {
      bestCat = { score, item: c };
    }
  }
  if (bestCat) {
    const { item } = bestCat;
    return {
      itemCode: item.stockItemCode || item.supplierItemCode || item.regularCode,
      supplierCode: item.jachrisCode || item.supplierItemCode || item.regularCode,
      description: item.description,
      qtyOnHand: item.qtyOnHand ?? null,
      uom: item.uom || 'EA',
      warehouseBin: item.binLocation || 'Master Catalogue',
      source: 'Master Catalogue',
    };
  }

  return null;
}

function buildFittingRecommendation(
  end: 'A' | 'B',
  primary: ManufacturerFittingSpec,
  primaryStock: RecommendedFittingOption['primaryStock'],
  ferrulePartNumber: string,
  ferruleStock: RecommendedFittingOption['ferruleStock'],
  chain: ChainNode[],
  hoseDash: string,
  ctx: DesignerInventoryContext
): RecommendedFittingOption {
  const adapterChain = chain.filter(
    (n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING'
  );

  const candidates = MANUFACTURER_FITTING_DATABASE.filter((f) => {
    if (f.role !== 'HOSE_END' || f.id === primary.id) return false;
    const stemMatch = (f.hoseDashSize || f.dashSize) === hoseDash;
    const threadMatch = f.threadStandard === primary.threadStandard;
    return stemMatch && threadMatch;
  })
    .map((fitting) => {
      const stock = matchFittingOrAdapterToHazmatStock(fitting, ctx);
      const reasons: string[] = [];
      if (stock.confirmedHazmatStock) reasons.push('In client ERP stock');
      if (fitting.geometry === primary.geometry) reasons.push(`Same ${fitting.geometry} geometry`);
      else reasons.push(`${fitting.geometry} alternative`);
      reasons.push(`${fitting.maxWorkingPressurePsi} PSI rated`);
      return {
        fitting,
        stock,
        reason: reasons.join(' · '),
      };
    })
    .sort((a, b) => {
      if (a.stock.confirmedHazmatStock !== b.stock.confirmedHazmatStock) {
        return a.stock.confirmedHazmatStock ? -1 : 1;
      }
      if ((a.fitting.geometry === primary.geometry) !== (b.fitting.geometry === primary.geometry)) {
        return a.fitting.geometry === primary.geometry ? -1 : 1;
      }
      return b.fitting.maxWorkingPressurePsi - a.fitting.maxWorkingPressurePsi;
    })
    .slice(0, 3);

  return {
    end,
    primary,
    primaryStock,
    ferrulePartNumber,
    ferruleStock,
    adapterChain,
    alternatives: candidates,
  };
}

function deriveAccessorySpecsFromRequirements(
  req: CustomerDesignRequirements,
  parsed?: AiParsedRequirementsResponse | null
): RecommendedAccessorySpec[] {
  const enriched = enrichScenarioInterpretation(
    parsed || {
      operatingPressure: req.operatingPressure,
      pressureUnit: req.pressureUnit,
      maxSpikePressure: req.maxSpikePressure,
      operatingTempMinC: req.operatingTempMinC,
      operatingTempMaxC: req.operatingTempMaxC,
      abrasionEnvironment: req.abrasionEnvironment,
      highImpulseDuty: req.highImpulseDuty,
      vacuumRequired: req.vacuumRequired,
      endA: req.endA,
      endB: req.endB,
      clarificationQuestions: [],
      engineeringSummary: '',
      confidence: 'HIGH',
    },
    req.plainLanguageInput || `${req.machineModel} ${req.applicationLocation} ${req.routingBendNote}`,
    req
  );

  return enriched.recommendedAccessories || [];
}

export function buildScenarioRecommendations(
  design: HoseAssemblyDesign,
  ctx: DesignerInventoryContext,
  parsed?: AiParsedRequirementsResponse | null
): ScenarioRecommendationReport {
  const req = design.requirements;
  const liveInput: AiParsedRequirementsResponse = {
    ...(parsed || {
      clarificationQuestions: design.clarificationQuestions,
      engineeringSummary: '',
      confidence: design.clarificationQuestions.length > 0 ? 'MEDIUM' : 'HIGH',
    }),
    machineModel: req.machineModel,
    applicationLocation: req.applicationLocation,
    routingBendNote: req.routingBendNote,
    operatingPressure: req.operatingPressure,
    pressureUnit: req.pressureUnit,
    maxSpikePressure: req.maxSpikePressure,
    operatingTempMinC: req.operatingTempMinC,
    operatingTempMaxC: req.operatingTempMaxC,
    abrasionEnvironment: req.abrasionEnvironment,
    highImpulseDuty: req.highImpulseDuty,
    vacuumRequired: req.vacuumRequired,
    endA: req.endA,
    endB: req.endB,
    // Recompute category, insights, and accessories cleanly from live requirements
    scenarioCategory: undefined,
    scenarioInsights: parsed?.scenarioInsights,
    recommendedAccessories: undefined,
  };

  const enrichedScenario = enrichScenarioInterpretation(
    liveInput,
    req.plainLanguageInput || `${req.machineModel} ${req.applicationLocation} ${req.routingBendNote}`,
    req
  );

  const hoseEval = evaluateHoseSelection(req, design.selectedHose.id);
  const operatingPsi = convertPressureToPsi(req.operatingPressure, req.pressureUnit);
  const spikePsi = req.maxSpikePressure ? convertPressureToPsi(req.maxSpikePressure, req.pressureUnit) : operatingPsi;
  const requiredPsi = Math.max(operatingPsi, spikePsi);

  const eligiblePool = hoseEval.candidates.filter((c) => c.eligible);
  const poolToRank = eligiblePool.length > 0 ? eligiblePool : hoseEval.candidates.slice(0, 3);

  const enrichedCandidates = poolToRank.map((cand) => ({
    cand,
    stockMatch: matchHoseToHazmatStock(cand.hose, ctx),
  }));

  enrichedCandidates.sort((a, b) => {
    if (a.cand.eligible !== b.cand.eligible) return a.cand.eligible ? -1 : 1;
    const aInStock = a.stockMatch.confirmedHazmatStock && a.stockMatch.availabilityStatus === 'IN STOCK';
    const bInStock = b.stockMatch.confirmedHazmatStock && b.stockMatch.availabilityStatus === 'IN STOCK';
    if (aInStock !== bInStock) return aInStock ? -1 : 1;
    return b.cand.score - a.cand.score;
  });

  const topHoses: RecommendedHoseOption[] = enrichedCandidates.slice(0, 3).map(({ cand, stockMatch }, idx) => {
    const safetyMarginPct =
      requiredPsi > 0
        ? Math.round(((cand.hose.maxWorkingPressurePsi - requiredPsi) / requiredPsi) * 100)
        : 100;

    let badge = 'Alternative Fit';
    if (!cand.eligible) {
      badge = 'Requires Spec Adjustment';
    } else if (idx === 0 && stockMatch.confirmedHazmatStock && stockMatch.availabilityStatus === 'IN STOCK') {
      badge = 'Best Stocked Match';
    } else if (idx === 0) {
      badge = 'Best Engineering Fit';
    } else if (cand.hose.impulseCycles >= 1000000) {
      badge = 'High-Impulse Spiral';
    } else if (cand.hose.minBendRadiusMm <= 160) {
      badge = 'Compact Bend Radius';
    } else if (stockMatch.confirmedHazmatStock) {
      badge = 'Stocked Alternative';
    }

    const reasonSummary = cand.eligible
      ? `${cand.hose.standard} (${cand.hose.constructionType}), ${cand.hose.maxWorkingPressurePsi} PSI (+${safetyMarginPct}% margin), ${cand.hose.impulseCycles.toLocaleString()} impulse cycles.`
      : cand.disqualifyReasons[0] || 'Does not meet all baseline criteria.';

    return {
      hose: cand.hose,
      rank: idx + 1,
      badge,
      safetyMarginPct,
      reasonSummary,
      passReasons: cand.passReasons,
      advisoryNotes: cand.advisoryNotes,
      stockMatch,
      isSelected: cand.hose.id === design.selectedHose.id,
    };
  });

  const endA = buildFittingRecommendation(
    'A',
    design.endAHoseFitting,
    design.endAFittingStock,
    design.crimpEndA.ferrulePartNumber,
    design.endAFerruleStock,
    design.endAChain,
    design.selectedHose.dashSize,
    ctx
  );

  const endB = buildFittingRecommendation(
    'B',
    design.endBHoseFitting,
    design.endBFittingStock,
    design.crimpEndB.ferrulePartNumber,
    design.endBFerruleStock,
    design.endBChain,
    design.selectedHose.dashSize,
    ctx
  );

  const accessorySpecs = deriveAccessorySpecsFromRequirements(req, parsed);
  const accessories: RecommendedAccessoryOption[] = accessorySpecs.map((spec) => {
    const matchedStock = findBestAccessoryStockMatch(
      spec,
      design.selectedHose.dashSize,
      design.selectedHose.odMm,
      ctx
    );
    const priority: RecommendedAccessoryOption['priority'] =
      spec.category === 'SPIRAL_GUARD' ||
      spec.category === 'FIRE_SLEEVE' ||
      spec.category === 'PROTECTION_SLEEVE' ||
      spec.category === 'FLANGE_CLAMP_KIT' ||
      spec.category === 'SEAL_OR_ORING_KIT'
        ? 'ESSENTIAL'
        : 'RECOMMENDED';

    return {
      category: spec.category,
      title: spec.title,
      reason: spec.reason,
      priority,
      matchedStock,
    };
  });

  const readinessLabel =
    design.validation.overallOutcome === 'GREEN'
      ? 'Ready for Fabrication'
      : design.validation.overallOutcome === 'AMBER'
        ? 'Port / Spec Verification Needed'
        : 'Engineering Hold — Resolve Blocking Check';

  const inventoryConnected =
    ctx.stockItems.length > 0 ||
    ctx.hazmatStock.length > 0 ||
    (ctx.importedOverrideItems?.length ?? 0) > 0;

  const inventoryStatusNote = inventoryConnected
    ? `Connected to live client inventory (${ctx.stockItems.length + (ctx.importedOverrideItems?.length ?? 0)} ERP stock items · ${ctx.hazmatStock.length} cross-reference lines).`
    : 'Live Hazmat ERP inventory is not currently connected — stock quantities and bin locations cannot be confirmed. Recommendations below rely on verified manufacturer catalogues.';

  const adapterCount =
    design.endAChain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING').length +
    design.endBChain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING').length;

  const allPrimaryStocked =
    design.hoseStockMatch.confirmedHazmatStock &&
    design.endAFittingStock.confirmedHazmatStock &&
    design.endBFittingStock.confirmedHazmatStock;

  const anyPrimaryStocked =
    design.hoseStockMatch.confirmedHazmatStock ||
    design.endAFittingStock.confirmedHazmatStock ||
    design.endBFittingStock.confirmedHazmatStock;

  let stockPriorityTier: 1 | 2 | 3 | 4 | 5 = 4;
  let stockPriorityLabel = 'Priority 4 – External Product Recommendation';
  if (design.validation.overallOutcome === 'RED') {
    stockPriorityTier = 5;
    stockPriorityLabel = 'Priority 5 – Engineering Review Required (Unsafe / Unverified Spec)';
  } else if (allPrimaryStocked && adapterCount === 0) {
    stockPriorityTier = 1;
    stockPriorityLabel = 'Priority 1 – Exact Stock Match';
  } else if (allPrimaryStocked && adapterCount > 0) {
    stockPriorityTier = 2;
    stockPriorityLabel = 'Priority 2 – Compatible Stock Combination (With Adapters)';
  } else if (anyPrimaryStocked) {
    stockPriorityTier = 3;
    stockPriorityLabel = 'Priority 3 – Alternative Stock Solution';
  }

  const failureAnalysis = analyzeFailureDescription(
    req.plainLanguageInput || `${req.machineModel} ${req.applicationLocation} ${req.routingBendNote}`,
    {
      requiredPsi,
      assemblyMaxPsi: design.validation.effectiveAssemblyMaxPsi,
      dashSize: design.selectedHose.dashSize,
    }
  );

  // Build 3-option comparison cleanly (never invent unsafe/inferior filler options)
  const buildOptions: AssemblyBuildOption[] = [];
  const endAAdapters = design.endAChain
    .filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING')
    .map((n) => n.partNumber);
  const endBAdapters = design.endBChain
    .filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING')
    .map((n) => n.partNumber);
  const adaptersList = [...endAAdapters, ...endBAdapters];

  buildOptions.push({
    kind: 'BEST_RECOMMENDED',
    title:
      design.validation.overallOutcome === 'RED'
        ? 'Engineering Review Hold (Primary Evaluation)'
        : 'Best Recommended Build',
    priorityTier: stockPriorityTier,
    badge:
      design.validation.overallOutcome === 'RED'
        ? 'DO NOT APPROVE'
        : topHoses[0]?.badge || 'Best Engineering Fit',
    hoseId: design.selectedHose.id,
    hoseSummary: `${design.selectedHose.manufacturer} ${design.selectedHose.family} (${design.selectedHose.partNumber}) · ${design.selectedHose.maxWorkingPressurePsi} PSI`,
    endASummary: `${design.endAHoseFitting.partNumber} (${design.endAHoseFitting.geometry} ${design.endAHoseFitting.threadStandard.replace(/_/g, ' ')})`,
    endBSummary: `${design.endBHoseFitting.partNumber} (${design.endBHoseFitting.geometry} ${design.endBHoseFitting.threadStandard.replace(/_/g, ' ')})`,
    adaptersSummary: adaptersList.length > 0 ? adaptersList.join(' + ') : 'Direct hose-end connection (no external adapters)',
    whySelected:
      design.validation.overallOutcome === 'RED'
        ? design.validation.blockingReasons[0] || 'Critical engineering block prevents safe approval.'
        : topHoses[0]?.reasonSummary || 'Highest-ranked technically verified hose & fitting configuration.',
    advantages: [
      ...(design.validation.overallOutcome !== 'RED'
        ? [`Effective assembly rating ${design.validation.effectiveAssemblyMaxPsi.toLocaleString()} PSI`]
        : []),
      ...(allPrimaryStocked ? ['Prioritizes confirmed client inventory'] : []),
      ...(design.crimpEndA.verified && design.crimpEndB.verified
        ? ['Manufacturer-verified crimp diameters and dies attached']
        : []),
    ],
    disadvantages: [
      ...design.validation.blockingReasons,
      ...design.validation.advisoryWarnings.slice(0, 2),
      ...(adaptersList.length > 0
        ? [`Adds ${adaptersList.length} adapter/reducer joint(s) — inspect torque and clearance`]
        : []),
    ],
    stockStatusLabel: allPrimaryStocked
      ? 'Stock Verified'
      : anyPrimaryStocked
        ? 'Partial Stock / Catalogue'
        : inventoryConnected
          ? 'External Sourcing Needed'
          : 'Inventory Verification Required',
    safetyOutcome: design.validation.overallOutcome,
  });

  // Option 2: Only show a distinct ELIGIBLE hose candidate if one genuinely exists
  const eligibleAlt = enrichedCandidates.find(
    (c) => c.cand.eligible && c.cand.hose.id !== design.selectedHose.id
  );
  if (eligibleAlt) {
    const altHose = eligibleAlt.cand.hose;
    const altMargin =
      requiredPsi > 0
        ? Math.round(((altHose.maxWorkingPressurePsi - requiredPsi) / requiredPsi) * 100)
        : 100;
    const altAdvantages: string[] = [
      `${altHose.maxWorkingPressurePsi.toLocaleString()} PSI WP (${altMargin >= 0 ? `+${altMargin}%` : `${altMargin}%`} margin)`,
    ];
    if (altHose.minBendRadiusMm < design.selectedHose.minBendRadiusMm) {
      altAdvantages.push(`Tighter bend radius (${altHose.minBendRadiusMm} mm vs ${design.selectedHose.minBendRadiusMm} mm)`);
    }
    if (altHose.impulseCycles > design.selectedHose.impulseCycles) {
      altAdvantages.push(`Higher impulse endurance (${altHose.impulseCycles.toLocaleString()} cycles)`);
    }
    if (eligibleAlt.stockMatch.confirmedHazmatStock) {
      altAdvantages.push(`In stock (${eligibleAlt.stockMatch.hazmatStockCode})`);
    }
    const altDisadvantages: string[] = [];
    if (altHose.minBendRadiusMm > design.selectedHose.minBendRadiusMm) {
      altDisadvantages.push(`Larger min bend radius (${altHose.minBendRadiusMm} mm)`);
    }
    if (altHose.skiveRequirement !== 'NO-SKIVE') {
      altDisadvantages.push(`Requires ${altHose.skiveRequirement}`);
    }
    if (!eligibleAlt.stockMatch.confirmedHazmatStock) {
      altDisadvantages.push('Not confirmed in local ERP stock');
    }

    buildOptions.push({
      kind: 'ALTERNATIVE',
      title: 'Alternative Build',
      priorityTier: eligibleAlt.stockMatch.confirmedHazmatStock ? 3 : 4,
      badge: eligibleAlt.stockMatch.confirmedHazmatStock ? 'Stocked Alternative' : 'Technical Alternative',
      hoseId: altHose.id,
      hoseSummary: `${altHose.manufacturer} ${altHose.family} (${altHose.partNumber}) · ${altHose.maxWorkingPressurePsi} PSI`,
      endASummary: `${design.endAHoseFitting.partNumber} (${design.endAHoseFitting.geometry})`,
      endBSummary: `${design.endBHoseFitting.partNumber} (${design.endBHoseFitting.geometry})`,
      adaptersSummary: adaptersList.length > 0 ? adaptersList.join(' + ') : 'Direct hose-end connection',
      whySelected: `${altHose.standard} (${altHose.constructionType}) meets all engineering pressure, fluid, and temperature criteria.`,
      advantages: altAdvantages,
      disadvantages: altDisadvantages.length > 0 ? altDisadvantages : ['Secondary preference vs primary ranked selection'],
      stockStatusLabel: eligibleAlt.stockMatch.availabilityStatus,
      safetyOutcome: design.validation.overallOutcome === 'RED' ? 'AMBER' : design.validation.overallOutcome,
    });
  }

  // Option 3: External Procurement Option when stock does not fully cover the build
  if (!allPrimaryStocked || !inventoryConnected) {
    const missingItems: string[] = [];
    if (!design.hoseStockMatch.confirmedHazmatStock) {
      missingItems.push(`${design.selectedHose.manufacturer} ${design.selectedHose.partNumber}`);
    }
    if (!design.endAFittingStock.confirmedHazmatStock) {
      missingItems.push(`End A ${design.endAHoseFitting.partNumber}`);
    }
    if (!design.endBFittingStock.confirmedHazmatStock) {
      missingItems.push(`End B ${design.endBHoseFitting.partNumber}`);
    }

    buildOptions.push({
      kind: 'EXTERNAL_PROCUREMENT',
      title: 'External Procurement Option',
      priorityTier: 4,
      badge: 'External Manufacturer Sourcing',
      hoseId: design.selectedHose.id,
      hoseSummary: `${design.selectedHose.manufacturer} ${design.selectedHose.family} (${design.selectedHose.partNumber})`,
      endASummary: `${design.endAHoseFitting.manufacturer} ${design.endAHoseFitting.partNumber}`,
      endBSummary: `${design.endBHoseFitting.manufacturer} ${design.endBHoseFitting.partNumber}`,
      adaptersSummary: adaptersList.length > 0 ? adaptersList.join(' + ') : 'None required',
      whySelected: !inventoryConnected
        ? 'ERP stock database is disconnected; confirm local bin stock or procure directly from Gates / Manuli / Parker distributor.'
        : `Required components (${missingItems.join(', ')}) are not confirmed in local stock and must be procured externally.`,
      advantages: [
        'Uses full manufacturer-approved series and impulse ratings without compromise',
        'Preserves exact crimp compatibility and safety margin',
      ],
      disadvantages: [
        'Subject to external supplier lead time',
        'Verify pricing and local stock check before raising PO',
      ],
      stockStatusLabel: 'External Procurement / Verify Stock',
      safetyOutcome: design.validation.overallOutcome,
    });
  }

  // Build explicit Provenance Ledger (Customer vs Confirmed vs Assumed vs Inventory vs Manufacturer)
  const provenance: ProvenanceEntry[] = [
    {
      field: 'Machine & Circuit',
      value: [req.machineModel, req.applicationLocation].filter(Boolean).join(' · ') || 'Not specified',
      provenance: req.plainLanguageInput ? 'AI_INTERPRETED' : 'CUSTOMER_PROVIDED',
    },
    {
      field: 'Working Pressure',
      value: req.operatingPressure > 0 ? `${req.operatingPressure} ${req.pressureUnit}` : 'Unconfirmed — awaiting gauge/relief check',
      provenance: req.operatingPressure > 0 ? 'CUSTOMER_PROVIDED' : 'ENGINEERING_ASSUMPTION',
    },
    {
      field: 'Overall Length (OAL)',
      value: req.hoseLengthValue > 0 ? `${req.hoseLengthValue} ${req.hoseLengthUnit}` : 'Unconfirmed — measure face-to-face OAL',
      provenance: req.hoseLengthValue > 0 ? 'CUSTOMER_PROVIDED' : 'ENGINEERING_ASSUMPTION',
    },
    {
      field: 'End A Port Standard',
      value: `${req.endA.threadStandard.replace(/_/g, ' ')} ${req.endA.dashSize} (${req.endA.geometry})`,
      provenance: req.endA.portConfirmed ? 'TECHNICIAN_CONFIRMED' : 'AI_INTERPRETED',
      note: req.endA.portConfirmed ? undefined : 'Requires pitch/cone verification before swaging',
    },
    {
      field: 'End B Port Standard',
      value: `${req.endB.threadStandard.replace(/_/g, ' ')} ${req.endB.dashSize} (${req.endB.geometry})`,
      provenance: req.endB.portConfirmed ? 'TECHNICIAN_CONFIRMED' : 'AI_INTERPRETED',
      note: req.endB.portConfirmed ? undefined : 'Requires pitch/cone verification before swaging',
    },
    {
      field: 'Hydraulic Medium & Temp',
      value: `${req.hydraulicMedium.replace(/_/g, ' ')} · ${req.operatingTempMinC}°C to ${req.operatingTempMaxC}°C`,
      provenance:
        parsed?.assumptions && parsed.assumptions.length > 0
          ? 'ENGINEERING_ASSUMPTION'
          : 'CUSTOMER_PROVIDED',
      note: parsed?.assumptions?.[0],
    },
    {
      field: 'Hose & Crimp Spec',
      value: `${design.selectedHose.partNumber} · ${design.crimpEndA.verified ? design.crimpEndA.crimpDiameterDisplay : 'Awaiting crimp table'}`,
      provenance: 'MANUFACTURER_VERIFIED',
      note: design.selectedHose.sourceReference,
    },
    {
      field: 'Stock Verification',
      value: allPrimaryStocked
        ? `ERP Confirmed (${design.hoseStockMatch.hazmatStockCode})`
        : inventoryConnected
          ? 'Partial / Catalogue fallback'
          : 'Inventory database not connected',
      provenance: inventoryConnected ? 'INVENTORY_VERIFIED' : 'ENGINEERING_ASSUMPTION',
    },
  ];

  return {
    scenarioCategory: enrichedScenario.scenarioCategory || 'Hydraulic Assembly',
    readinessLabel,
    inventoryConnected,
    inventoryStatusNote,
    stockPriorityTier,
    stockPriorityLabel,
    insights: enrichedScenario.scenarioInsights || [],
    failureAnalysis,
    buildOptions,
    provenance,
    topHoses,
    endA,
    endB,
    accessories,
  };
}
