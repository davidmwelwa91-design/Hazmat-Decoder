import { describe, expect, it } from 'vitest';
import {
  assembleHoseDesign,
  buildEndConnectionChain,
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
});
