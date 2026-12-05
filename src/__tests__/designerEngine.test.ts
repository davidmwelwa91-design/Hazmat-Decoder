import { describe, expect, it } from 'vitest';
import {
  analyzeFailureDescription,
  assembleHoseDesign,
  buildEndConnectionChain,
  buildScenarioRecommendations,
  evaluateChainInterface,
  evaluateHoseSelection,
  lookupCrimpSpecification,
  matchFittingOrAdapterToHazmatStock,
  matchHoseToHazmatStock,
  parsePlainLanguageRequirements,
  DesignerInventoryContext,
} from '../lib/designer';
import {
  MANUFACTURER_FITTING_DATABASE,
  MANUFACTURER_HOSE_DATABASE,
} from '../data/designerTechnicalDb';
import { DEFAULT_DESIGN_REQUIREMENTS, DESIGN_PRESET_EXAMPLES } from '../components/designer/DesignPresets';
import { StockItemRecord } from '../types/fitting';

function makeStockItem(overrides: Partial<StockItemRecord>): StockItemRecord {
  return {
    id: 'stk-1',
    itemCode: 'ITEM-001',
    description: 'Hydraulic Item',
    apn: '',
    uomCode: 'EA',
    itemTypeCode: 'STOCK',
    movementTypeCode: 'FAST',
    buyerCode: '',
    brand: 'Hazmat / Gates',
    conditionCode: 'NEW',
    warehouseCode: 'MAIN-WH',
    avgMonthlyDemand: 10,
    averageCost: 25,
    binLocation: 'A-01',
    bulkLocation: 'B-01',
    minStock: 2,
    maxStock: 20,
    qtyOnHand: 15,
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC',
    classificationConfidence: 'HIGH',
    categoryOverridden: false,
    requiresReview: false,
    reviewReason: '',
    hasMissingInfo: false,
    missingFields: [],
    fastMoverStatus: 'FAST MOVER',
    stockAlertStatus: 'ADEQUATE',
    recommendedReplenishment: null,
    jachrisCode: '',
    regularCode: '',
    gatesCode: '',
    supplierItemCode: '',
    fittingId: '',
    size: '-12',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC',
    connectionType: 'FEMALE',
    importBatchId: 'test',
    createdBy: 'test',
    ...overrides,
  };
}

const EMPTY_CTX: DesignerInventoryContext = {
  stockItems: [],
  catalogue: [],
  hazmatStock: [],
};

describe('Hazmat Hydraulic Hose & Fittings Designer Engines', () => {
  it('Example 1: flags unspecified -12 hydraulic block port, rejects 2-wire at 4500 PSI, and unlocks GREEN once port is confirmed', () => {
    const parsed = parsePlainLanguageRequirements(
      'JIC female -16, hydraulic oil, 4500 PSI, connecting to a hydraulic block with a -12 port.'
    );
    expect(parsed.operatingPressure).toBe(4500);
    expect(parsed.endA?.threadStandard).toBe('JIC_37');
    expect(parsed.endA?.dashSize).toBe('-16');
    expect(parsed.endB?.threadStandard).toBe('UNSPECIFIED');
    expect(parsed.endB?.portConfirmed).toBe(false);
    expect(parsed.clarificationQuestions.length).toBeGreaterThan(0);

    const ex1 = structuredClone(DESIGN_PRESET_EXAMPLES[0].requirements);
    const hoseEval = evaluateHoseSelection(ex1);
    const g2Dash12 = hoseEval.candidates.find((c) => c.hose.id === 'gates-g2-12');
    const g2Dash16 = hoseEval.candidates.find((c) => c.hose.id === 'gates-g2-16');
    expect(g2Dash12?.eligible).toBe(false);
    expect(g2Dash16?.eligible).toBe(false);
    expect(hoseEval.recommended?.eligible).toBe(true);
    expect(hoseEval.recommended?.hose.maxWorkingPressurePsi).toBeGreaterThanOrEqual(4500);

    // While End B port is unconfirmed, assembly must NOT be approved
    const unconfirmedDesign = assembleHoseDesign(ex1, {}, EMPTY_CTX);
    expect(unconfirmedDesign.validation.overallOutcome).toBe('AMBER');
    expect(unconfirmedDesign.validation.approvedForWorkshop).toBe(false);
    expect(unconfirmedDesign.clarificationQuestions.length).toBeGreaterThan(0);

    // Confirm End B port as SAE ORB -12 hydraulic block port
    ex1.endB.standard = 'SAE_ORB';
    ex1.endB.threadStandard = 'SAE_ORB';
    ex1.endB.gender = 'FEMALE';
    ex1.endB.portOrMatingDetail = 'Hydraulic block SAE ORB -12 port (1-1/16-12 UN)';
    ex1.endB.portConfirmed = true;

    const confirmedDesign = assembleHoseDesign(ex1, {}, EMPTY_CTX);
    expect(confirmedDesign.endBChain.some((n) => n.partNumber === 'WC5315X12X12')).toBe(true);
    expect(confirmedDesign.validation.overallOutcome).toBe('GREEN');
    expect(confirmedDesign.validation.approvedForWorkshop).toBe(true);
  });

  it('Example 2: enforces BSP/NPT clarification and builds verified multi-step BSPP -> NPT reducer -> JIC -10 chain', () => {
    const parsed = parsePlainLanguageRequirements(
      'Initial connection: BSP or NPT -12. Intermediate connection: Reducer fitting to -10. Final connection: NPT/JIC adapter.'
    );
    expect(parsed.endA?.threadStandard).toBe('UNSPECIFIED');
    expect(parsed.endA?.portConfirmed).toBe(false);
    expect(parsed.endB?.threadStandard).toBe('JIC_37');
    expect(parsed.endB?.dashSize).toBe('-10');

    const ex2 = structuredClone(DESIGN_PRESET_EXAMPLES[1].requirements);
    const jic10End = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'fit-jicf-10-str')!;
    const chain = buildEndConnectionChain('A', ex2, ex2.endA, jic10End, EMPTY_CTX);

    // Expect: Machine Port (BSPP -12) -> D1BT3232-12 -> WC3109X12X10 -> WC5205X10X10 -> JICF1010
    expect(chain.map((n) => n.partNumber)).toEqual([
      'CUSTOMER-PORT',
      'D1BT3232-12',
      'WC3109X12X10',
      'WC5205X10X10',
      'JICF1010',
    ]);
    for (let i = 0; i < chain.length - 1; i++) {
      expect(chain[i].interfaceToNextCheck?.compatible).toBe(true);
      expect(chain[i].interfaceToNextCheck?.severity).toBe('GREEN');
    }
  });

  it('Example 3: produces complete GREEN 5000 PSI 1.5m assembly with exact cut length and verified crimp table', () => {
    const req = structuredClone(DEFAULT_DESIGN_REQUIREMENTS);
    const design = assembleHoseDesign(req, {}, EMPTY_CTX);

    expect(design.selectedHose.maxWorkingPressurePsi).toBeGreaterThanOrEqual(5000);
    expect(design.selectedHose.dashSize).toBe('-12');
    expect(design.endAHoseFitting.partNumber).toBe('JICF901212');
    expect(design.endBHoseFitting.partNumber).toBe('JICF1212');

    // 1500 mm OAL - 68 mm (90 deg) - 42 mm (straight) = 1390 mm cut hose
    expect(design.cutCalculation.overallLengthMm).toBe(1500);
    expect(design.cutCalculation.endACutOffMm).toBe(68);
    expect(design.cutCalculation.endBCutOffMm).toBe(42);
    expect(design.cutCalculation.cutHoseLengthMm).toBe(1390);

    expect(design.crimpEndA.verified).toBe(true);
    expect(design.crimpEndB.verified).toBe(true);
    expect(design.validation.checks).toHaveLength(15);
    expect(design.validation.overallOutcome).toBe('GREEN');
    expect(design.validation.approvedForWorkshop).toBe(true);
  });

  it('Non-Interchangeability Rules: rejects lookalike thread/sealing combinations with RED', () => {
    const pairs: Array<
      [Parameters<typeof evaluateChainInterface>[0]['threadStandard'], Parameters<typeof evaluateChainInterface>[0]['threadStandard']]
    > = [
      ['JIC_37', 'SAE_ORFS'],
      ['BSPP', 'NPT'],
      ['BSPT', 'NPT'],
      ['BSPP', 'BSPT'],
      ['DIN_24_LIGHT', 'DIN_24_HEAVY'],
      ['SAE_FLANGE_61', 'SAE_FLANGE_62'],
      ['KOMATSU_30', 'DIN_24_LIGHT'],
      ['JIC_37', 'SAE_ORB'],
    ];

    for (const [stdA, stdB] of pairs) {
      const check = evaluateChainInterface(
        {
          threadStandard: stdA,
          gender: stdA.includes('FLANGE') ? 'FLANGE_HEAD' : 'MALE',
          dashSize: '-12',
          sealingMethod: stdA,
          threadSpec: stdA,
          confirmed: true,
        },
        {
          threadStandard: stdB,
          gender: stdB.includes('FLANGE') ? 'FLANGE_HEAD' : 'FEMALE',
          dashSize: '-12',
          sealingMethod: stdB,
          threadSpec: stdB,
          confirmed: true,
        }
      );
      expect(check.compatible).toBe(false);
      expect(check.severity).toBe('RED');
      expect(check.threadMatch).toBe(false);
    }
  });

  it('Pressure Capping & Safety Lock: caps assembly WP at lowest-rated fitting and blocks approval if RED', () => {
    const req = structuredClone(DEFAULT_DESIGN_REQUIREMENTS);
    req.operatingPressure = 5000;
    req.maxSpikePressure = 5000;

    // Force 4SH hose (6090 PSI) + NPTM1212 fitting (3500 PSI) -> must cap at 3500 PSI and fail WP check
    const design = assembleHoseDesign(
      req,
      {
        hoseId: 'hazmat-4sh-12',
        endAFittingId: 'fit-nptm-12-str',
        endBFittingId: 'fit-jicf-12-str',
      },
      EMPTY_CTX
    );

    expect(design.validation.effectiveAssemblyMaxPsi).toBe(3500);
    expect(design.validation.limitingComponent).toContain('NPTM1212');
    const wpCheck = design.validation.checks.find((c) => c.id === 'chk-7-wp');
    expect(wpCheck?.outcome).toBe('RED');
    expect(design.validation.overallOutcome).toBe('RED');
    expect(design.validation.approvedForWorkshop).toBe(false);
  });

  it('Unverified Crimp Fallback: never invents crimp data when manufacturer table entry is absent', () => {
    const parkerHose = MANUFACTURER_HOSE_DATABASE.find((h) => h.id === 'parker-797tc-16')!;
    const gatesFitting = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'fit-jicf-16-str')!;

    const crimp = lookupCrimpSpecification(parkerHose, gatesFitting);
    expect(crimp.verified).toBe(false);
    expect(crimp.statusMessage).toBe('CRIMP SPECIFICATION NOT VERIFIED – MANUFACTURER DATA REQUIRED.');
  });

  it('4-Tier Hazmat Stock Separation: distinguishes confirmed ERP stock from catalogue alternatives', () => {
    const hose = MANUFACTURER_HOSE_DATABASE.find((h) => h.id === 'gates-efg5k-12')!;
    const fitting = MANUFACTURER_FITTING_DATABASE.find((f) => f.id === 'fit-jicf-12-str')!;

    // Catalogue only (no ERP stock)
    const noStockHose = matchHoseToHazmatStock(hose, EMPTY_CTX);
    expect(noStockHose.confirmedHazmatStock).toBe(false);
    expect(noStockHose.availabilityStatus).toBe('INDUSTRY STANDARD ALTERNATIVE');
    expect(noStockHose.qtyOnHand).toBeNull();

    // Confirmed ERP Stock (IN STOCK, LOW STOCK, OUT OF STOCK)
    const ctxInStock: DesignerInventoryContext = {
      stockItems: [
        makeStockItem({ itemCode: '12EFG5K', supplierItemCode: '12EFG5K', qtyOnHand: 45, minStock: 10, uomCode: 'M' }),
        makeStockItem({ itemCode: 'JICF1212', supplierItemCode: 'JICF1212', qtyOnHand: 2, minStock: 4 }),
      ],
      catalogue: [],
      hazmatStock: [],
    };
    const inStockHose = matchHoseToHazmatStock(hose, ctxInStock);
    expect(inStockHose.confirmedHazmatStock).toBe(true);
    expect(inStockHose.priorityTier).toBe(1);
    expect(inStockHose.availabilityStatus).toBe('IN STOCK');
    expect(inStockHose.qtyOnHand).toBe(45);

    const lowStockFit = matchFittingOrAdapterToHazmatStock(fitting, ctxInStock);
    expect(lowStockFit.confirmedHazmatStock).toBe(true);
    expect(lowStockFit.priorityTier).toBe(1);
    expect(lowStockFit.availabilityStatus).toBe('LOW STOCK');
    expect(lowStockFit.qtyOnHand).toBe(2);

    const outOfStockFit = matchFittingOrAdapterToHazmatStock(fitting, {
      stockItems: [makeStockItem({ itemCode: 'JICF1212', qtyOnHand: 0, minStock: 5 })],
      catalogue: [],
      hazmatStock: [],
    });
    expect(outOfStockFit.confirmedHazmatStock).toBe(true);
    expect(outOfStockFit.availabilityStatus).toBe('OUT OF STOCK');
  });

  it('Scenario Interpreter: parses MPa, fractional sizes, OEM model, mining/MSHA/heat/non-conductive/suction scenarios', () => {
    const miningParsed = parsePlainLanguageRequirements(
      'CAT 777G excavator boom cylinder line, 3/4" JIC female 90-deg to straight JIC female, 35 MPa, 2.4m, heavy mining abrasion.'
    );
    expect(miningParsed.operatingPressure).toBe(350);
    expect(miningParsed.pressureUnit).toBe('BAR');
    expect(miningParsed.machineModel).toContain('CAT 777G');
    expect(miningParsed.endA?.dashSize).toBe('-12');
    expect(miningParsed.endA?.geometry).toBe('90°');
    expect(miningParsed.endB?.threadStandard).toBe('JIC_37');
    expect(miningParsed.abrasionEnvironment).toBe('HIGH_ABRASION_MINING');
    expect(miningParsed.highImpulseDuty).toBe(true);
    expect(miningParsed.recommendedAccessories?.some((a) => a.category === 'SPIRAL_GUARD')).toBe(true);
    expect(miningParsed.recommendedAccessories?.some((a) => a.category === 'SPRING_GUARD')).toBe(true);

    const mshaParsed = parsePlainLanguageRequirements(
      'Underground coal tunnel jumbo drill, -12 ORFS both ends, 300 BAR, flame resistant MSHA cover.'
    );
    expect(mshaParsed.abrasionEnvironment).toBe('UNDERGROUND_MSHA');
    expect(mshaParsed.recommendedAccessories?.some((a) => a.category === 'SPIRAL_GUARD')).toBe(true);

    const heatParsed = parsePlainLanguageRequirements(
      'Turbo exhaust proximity line, 1/2" BSPP, 200 BAR, 125C ambient.'
    );
    expect(heatParsed.abrasionEnvironment).toBe('HIGH_HEAT_EXHAUST');
    expect(heatParsed.operatingTempMaxC).toBe(125);
    expect(heatParsed.recommendedAccessories?.some((a) => a.category === 'PROTECTION_SLEEVE')).toBe(true);

    const aerialParsed = parsePlainLanguageRequirements(
      'Bucket truck aerial lift non-conductive 100R8 -08 line, 3000 PSI, JIC -08.'
    );
    expect(aerialParsed.abrasionEnvironment).toBe('NON_CONDUCTIVE_ELECTRICAL');

    const suctionParsed = parsePlainLanguageRequirements(
      'Pump intake suction 100R4 line, 1" (-16), vacuum duty, Code 61 flange -16.'
    );
    expect(suctionParsed.vacuumRequired).toBe(true);
    expect(suctionParsed.recommendedAccessories?.some((a) => a.category === 'FLANGE_CLAMP_KIT')).toBe(true);
  });

  it('Scenario Recommender: ranks stocked hoses first and matches spiral/spring/sleeve accessories from client stock', () => {
    const req = structuredClone(DEFAULT_DESIGN_REQUIREMENTS);
    req.abrasionEnvironment = 'HIGH_HEAT_EXHAUST';
    req.operatingTempMaxC = 115;

    const ctxWithAccessories: DesignerInventoryContext = {
      stockItems: [
        makeStockItem({
          itemCode: '12EFG5K',
          supplierItemCode: '12EFG5K',
          description: 'Gates EFG5K 3/4 Hydraulic Hose',
          qtyOnHand: 30,
          minStock: 5,
          uomCode: 'M',
        }),
      ],
      catalogue: [],
      hazmatStock: [
        {
          id: 'hz-sgx-32',
          stockCode: 'SGX-32',
          customerStockCode: 'CAHU0035',
          hazmatCode: 'SGX-32',
          itemDescription: 'Spiral Guards',
          section: 'FIRE SLEEVES AND GAURDS',
          createdBy: 'test',
        },
        {
          id: 'hz-spr-12',
          stockCode: '32.5MM ID-12',
          customerStockCode: '',
          hazmatCode: '32.5MM ID-12',
          itemDescription: 'SPRING GUARD',
          section: 'HOSE FITTINGS',
          createdBy: 'test',
        },
        {
          id: 'hz-slv',
          stockCode: 'S-B100-66MM',
          customerStockCode: 'SLEEVE NYLON',
          hazmatCode: '',
          itemDescription: 'SLEEVE NYLON',
          section: 'FIRE SLEEVES AND GAURDS',
          createdBy: 'test',
        },
      ],
    };

    const design = assembleHoseDesign(req, {}, ctxWithAccessories);
    const report = buildScenarioRecommendations(design, ctxWithAccessories);

    expect(report.topHoses.length).toBeGreaterThan(0);
    expect(report.topHoses[0].hose.partNumber).toBe('12EFG5K');
    expect(report.topHoses[0].badge).toBe('Best Stocked Match');
    expect(report.endA.primary.partNumber).toBe('JICF901212');
    expect(report.endA.alternatives.length).toBeGreaterThan(0);

    const springAcc = report.accessories.find((a) => a.category === 'SPRING_GUARD');
    expect(springAcc?.matchedStock?.itemCode).toBe('32.5MM ID-12');

    const sleeveAcc = report.accessories.find((a) => a.category === 'PROTECTION_SLEEVE');
    expect(sleeveAcc?.matchedStock?.itemCode).toBe('S-B100-66MM');
  });

  it('PDF Case A: -32 swing motor abrasion rupture at 8000 PSI detects failure causes, flags missing OAL, blocks unsafe build with RED & Tier 5', () => {
    const parsed = parsePlainLanguageRequirements(
      'A -32 hydraulic hose supplying an excavator swing motor has ruptured due to abrasion. Customer states 8,000 PSI and JIC female fittings at both ends.'
    );
    expect(parsed.endA?.dashSize).toBe('-32');
    expect(parsed.endB?.dashSize).toBe('-32');
    expect(parsed.operatingPressure).toBe(8000);
    expect(parsed.missingCriticalFields).toContain('HOSE_LENGTH');
    expect(parsed.failureAnalysis?.hasFailureDescription).toBe(true);
    expect(
      parsed.failureAnalysis?.findings.some(
        (f) => f.mechanism === 'ABRASION' && f.certainty === 'CONFIRMED_SYMPTOM'
      )
    ).toBe(true);
    expect(
      parsed.failureAnalysis?.findings.some(
        (f) => f.mechanism === 'EXCESSIVE_PRESSURE' && f.certainty === 'SUSPECTED_CAUSE'
      )
    ).toBe(true);

    const caseA = structuredClone(
      DESIGN_PRESET_EXAMPLES.find((p) => p.id === 'case-a-swing-motor-32')!.requirements
    );
    const design = assembleHoseDesign(caseA, {}, EMPTY_CTX);
    expect(design.validation.overallOutcome).toBe('RED');
    expect(design.validation.approvedForWorkshop).toBe(false);
    expect(design.cutCalculation.overallLengthMm).toBe(0);

    const report = buildScenarioRecommendations(design, EMPTY_CTX, parsed);
    expect(report.inventoryConnected).toBe(false);
    expect(report.stockPriorityTier).toBe(5);
    expect(report.failureAnalysis.findings.some((f) => f.mechanism === 'ABRASION')).toBe(true);
    expect(
      report.failureAnalysis.findings.some(
        (f) => f.mechanism === 'EXCESSIVE_PRESSURE' && f.certainty === 'CONFIRMED_SYMPTOM'
      )
    ).toBe(true);
    // Must not fabricate an unsafe ALTERNATIVE hose option when none exists
    expect(report.buildOptions.some((o) => o.kind === 'ALTERNATIVE')).toBe(false);
  });

  it('PDF Case B: mixed BSP port to JIC fitting demands BSPP vs BSPT clarification before building verified adapter chain', () => {
    const parsed = parsePlainLanguageRequirements(
      'A customer needs to connect a BSP hydraulic port to a JIC hose fitting.'
    );
    expect(parsed.endA?.standard).toBe('BSPP');
    expect(parsed.endA?.threadStandard).toBe('UNSPECIFIED');
    expect(parsed.endA?.portConfirmed).toBe(false);
    expect(parsed.endB?.threadStandard).toBe('JIC_37');
    expect(parsed.clarificationQuestions.some((q) => /BSPP.*BSPT/i.test(q))).toBe(true);

    const caseB = structuredClone(
      DESIGN_PRESET_EXAMPLES.find((p) => p.id === 'case-b-bsp-to-jic')!.requirements
    );
    const unconfirmed = assembleHoseDesign(caseB, {}, EMPTY_CTX);
    expect(unconfirmed.validation.overallOutcome).toBe('AMBER');
    expect(unconfirmed.validation.approvedForWorkshop).toBe(false);

    caseB.endA.standard = 'BSPP';
    caseB.endA.threadStandard = 'BSPP';
    caseB.endA.portConfirmed = true;
    const confirmed = assembleHoseDesign(caseB, {}, EMPTY_CTX);
    expect(confirmed.endAChain.some((n) => n.partNumber === 'D1BJ0808')).toBe(true);
    expect(confirmed.validation.overallOutcome).toBe('GREEN');
    expect(confirmed.validation.approvedForWorkshop).toBe(true);
  });

  it('PDF Case C: loader lift cylinder with 90° one end & straight other flags missing pressure and OAL with AMBER hold', () => {
    const parsed = parsePlainLanguageRequirements(
      'A customer needs a replacement hose for a loader lift cylinder. The original hose has a 90-degree fitting at one end and a straight fitting at the other.'
    );
    expect(parsed.machineModel?.toLowerCase()).toContain('loader');
    expect(parsed.applicationLocation?.toLowerCase()).toContain('lift cylinder');
    expect(parsed.endA?.geometry).toBe('90°');
    expect(parsed.endB?.geometry).toBe('Straight');
    expect(parsed.missingCriticalFields).toContain('OPERATING_PRESSURE');
    expect(parsed.missingCriticalFields).toContain('HOSE_LENGTH');

    const caseC = structuredClone(
      DESIGN_PRESET_EXAMPLES.find((p) => p.id === 'case-c-loader-lift-cylinder')!.requirements
    );
    const design = assembleHoseDesign(caseC, {}, EMPTY_CTX);
    expect(design.validation.overallOutcome).toBe('AMBER');
    expect(design.validation.approvedForWorkshop).toBe(false);
    expect(design.cutCalculation.overallLengthMm).toBe(0);
    const lengthChk = design.validation.checks.find((c) => c.id === 'chk-12-length');
    expect(lengthChk?.outcome).toBe('AMBER');
  });

  it('PDF Case D: rock breaker high impulse, vibration & surges selects 1M-cycle spiral hose and protective accessories', () => {
    const parsed = parsePlainLanguageRequirements(
      'A customer needs a replacement hydraulic hose for an excavator rock breaker. High impulse, severe vibration, abrasion, and pressure surges, -12 5000 PSI, 2m, JIC female both ends.'
    );
    expect(parsed.highImpulseDuty).toBe(true);
    expect(parsed.abrasionEnvironment).toBe('HIGH_ABRASION_MINING');
    expect(parsed.recommendedAccessories?.some((a) => a.category === 'SPIRAL_GUARD')).toBe(true);
    expect(parsed.recommendedAccessories?.some((a) => a.category === 'SPRING_GUARD')).toBe(true);

    const failure = analyzeFailureDescription(
      'Excavator rock breaker hose subjected to high impulse, vibration, abrasion, and pressure surges.'
    );
    expect(failure.findings.some((f) => f.mechanism === 'PRESSURE_SPIKES')).toBe(true);
    expect(failure.findings.some((f) => f.mechanism === 'VIBRATION_FATIGUE')).toBe(true);
    expect(failure.recommendedPreventiveActions.length).toBeGreaterThan(0);

    const caseD = structuredClone(
      DESIGN_PRESET_EXAMPLES.find((p) => p.id === 'case-d-rock-breaker')!.requirements
    );
    const design = assembleHoseDesign(caseD, {}, EMPTY_CTX);
    expect(design.selectedHose.impulseCycles).toBeGreaterThanOrEqual(1000000);
    expect(design.validation.overallOutcome).toBe('GREEN');
  });

  it('PDF Case E: searches compatible stock adapters first and surfaces honest External Procurement Option when stock is unverified', () => {
    const caseE = structuredClone(
      DESIGN_PRESET_EXAMPLES.find((p) => p.id === 'case-e-external-procurement')!.requirements
    );
    const design = assembleHoseDesign(caseE, {}, EMPTY_CTX);
    expect(design.endAChain.some((n) => n.partNumber === 'WC5315X08X08')).toBe(true);
    expect(design.endAChain.some((n) => n.partNumber === 'JICF0808')).toBe(true);
    expect(design.validation.overallOutcome).toBe('GREEN');

    const report = buildScenarioRecommendations(design, EMPTY_CTX);
    expect(report.inventoryConnected).toBe(false);
    expect(report.buildOptions.some((o) => o.kind === 'EXTERNAL_PROCUREMENT')).toBe(true);
    expect(report.provenance.some((p) => p.field === 'Stock Verification' && p.provenance === 'ENGINEERING_ASSUMPTION')).toBe(true);
  });
});

