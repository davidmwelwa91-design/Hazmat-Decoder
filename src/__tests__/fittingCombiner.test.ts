import { describe, expect, it } from 'vitest';
import {
  createConnectingFitting,
  evaluateCustomFittingChain,
  solveFittingCombination,
} from '../lib/designer/fittingCombiner';
import { autoConfigureHoseAssembly } from '../lib/designer/hoseAutoConfigurator';
import { createSampleDataLayer } from '../data/designerDataLayer';
import { DesignerInventoryContext } from '../lib/designer/stockMatcher';
import { HazmatStockRecord } from '../types/fitting';

describe('Fitting Combination & In-Between Connection Solver', () => {
  const dummyCtx: DesignerInventoryContext = {
    stockItems: [],
    catalogue: [],
    hazmatStock: [
      {
        id: 'hz-jump-1',
        hazmatCode: 'WC5205X12X10',
        stockCode: 'C5205X12X10',
        customerStockCode: 'NIP 12J10N',
        itemDescription: 'Male JIC -12 to Male -10 Jump Size Reducer Adapter',
        section: 'Adapters',
      } as HazmatStockRecord,
    ],
  };

  it('identifies direct mate when standards, sizes match and genders are opposite', () => {
    const solution = solveFittingCombination(
      { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
      { standard: 'JIC_37', dashSize: '12', gender: 'FEMALE' },
      dummyCtx,
      300
    );

    expect(solution.solutionType).toBe('DIRECT_MATE');
    expect(solution.verdict).toBe('GREEN');
    expect(solution.leakPointsCount).toBe(0);
    expect(solution.pressureSufficient).toBe(true);
    expect(solution.headline).toContain('Direct Mate');
    expect(solution.components.length).toBe(1);
    expect(solution.components[0].role).toBe('DIRECT_MATE');
  });

  it('selects jump-size fitting from real Hazmat stock when dash sizes differ', () => {
    const solution = solveFittingCombination(
      { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
      { standard: 'JIC_37', dashSize: '10', gender: 'MALE' },
      dummyCtx,
      250
    );

    expect(solution.solutionType).toBe('JUMP_FITTING');
    expect(solution.verdict).toBe('GREEN');
    expect(solution.leakPointsCount).toBe(1);
    expect(solution.headline).toContain('Jump-Size');
    expect(solution.components[0].partNumber).toContain('WC5205X12X10');
    expect(solution.components[0].inStock).toBe(true);
    expect(solution.alternatives && solution.alternatives.length > 0).toBe(true);
  });

  it('decides socket reducer with honest external stock status when unstocked', () => {
    const solution = solveFittingCombination(
      { standard: 'NPT', dashSize: '16', gender: 'FEMALE' },
      { standard: 'NPT', dashSize: '08', gender: 'MALE' },
      dummyCtx,
      200
    );

    expect(solution.solutionType).toBe('SOCKET_REDUCER_CHAIN');
    expect(solution.verdict).toBe('GREEN');
    expect(solution.headline).toContain('Socket Reducer');
    expect(solution.components.some((c) => c.role === 'SOCKET_REDUCER')).toBe(true);
    expect(solution.components[0].inStock).toBe(false);
    expect(solution.components[0].stockStatusLabel).toContain('Not in Hazmat Stock');
  });

  it('decides gender changer (hex nipple or swivel union) when genders are identical', () => {
    const solution = solveFittingCombination(
      { standard: 'JIC_37', dashSize: '08', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '08', gender: 'FEMALE' },
      dummyCtx,
      250
    );

    expect(solution.solutionType).toBe('GENDER_CHANGER');
    expect(solution.headline).toContain('Male Hex Nipple');
    expect(solution.components[0].role).toBe('GENDER_CHANGER');
  });

  it('flags look-alike incompatible threads (NPT vs BSPP) and requires conversion adapter', () => {
    const solution = solveFittingCombination(
      { standard: 'NPT', dashSize: '08', gender: 'MALE' },
      { standard: 'BSPP', dashSize: '08', gender: 'FEMALE' },
      dummyCtx,
      200
    );

    expect(solution.verdict).toBe('AMBER');
    expect(solution.headline).toContain('Conversion Adapter Required');
    expect(solution.lookalikeWarning).toContain('NPT');
    expect(solution.lookalikeWarning).toContain('BSPP');
  });

  it('forces RED verdict and pressure warning when required pressure exceeds component rating', () => {
    const solution = solveFittingCombination(
      { standard: 'NPT', dashSize: '16', gender: 'FEMALE' },
      { standard: 'NPT', dashSize: '08', gender: 'MALE' },
      dummyCtx,
      420
    );

    expect(solution.verdict).toBe('RED');
    expect(solution.pressureSufficient).toBe(false);
    expect(solution.pressureWarning).toContain('PRESSURE RATING EXCEEDED');
  });

  it('handles SAE Flange Code 62 clamp kit and warns against mixing Code 61 and Code 62', () => {
    const directFlange = solveFittingCombination(
      { standard: 'SAE_FLANGE_62', dashSize: '16', gender: 'FLANGE_HEAD' },
      { standard: 'SAE_FLANGE_62', dashSize: '16', gender: 'FLANGE_HEAD' },
      dummyCtx,
      400
    );
    expect(directFlange.verdict).toBe('GREEN');
    expect(directFlange.components[0].role).toBe('FLANGE_KIT');

    const mixedFlange = solveFittingCombination(
      { standard: 'SAE_FLANGE_61', dashSize: '16', gender: 'FLANGE_HEAD' },
      { standard: 'SAE_FLANGE_62', dashSize: '16', gender: 'FLANGE_HEAD' },
      dummyCtx,
      300
    );
    expect(mixedFlange.lookalikeWarning).toContain('Code 61');
    expect(mixedFlange.lookalikeWarning).toContain('Code 62');
  });

  it('auto-selects 4SH-12 (420 bar) over 4SP-12 (350 bar) when 400 bar is required and warns if pressure exceeds all hoses', () => {
    const layer = createSampleDataLayer();
    const res400 = autoConfigureHoseAssembly({
      hoseDash: 12,
      requiredPressureBar: 400,
      overallLengthMm: 1500,
      highImpulseDuty: true,
      abrasionEnvironment: 'HIGH_ABRASION',
      endA: { standard: 'JIC_37', dashSize: 12, gender: 'FEMALE', angle: 'Straight' },
      endB: { standard: 'JIC_37', dashSize: 12, gender: 'FEMALE', angle: '90°' },
      dataLayer: layer,
      stockPool: [],
      erpRecords: [],
      inventoryContext: dummyCtx,
    });

    expect(res400.bestHose?.id).toBe('hose-4sh-12');
    expect(res400.pressureExceeded).toBe(false);
    expect(res400.endA.isDirectConnection).toBe(true);
    expect(res400.endB.hoseEndFitting?.id).toBe('fit-jicf-12-90');
    expect(res400.cutLengthMm).toBe(1500 - 42 - 68);
    expect(res400.recommendedAccessories.some((a) => a.name.includes('Spiral Abrasion Guard'))).toBe(true);

    const resOver = autoConfigureHoseAssembly({
      hoseDash: 12,
      requiredPressureBar: 500,
      overallLengthMm: 1500,
      highImpulseDuty: true,
      abrasionEnvironment: 'STANDARD',
      endA: { standard: 'JIC_37', dashSize: 12, gender: 'FEMALE', angle: '90°' },
      endB: { standard: 'JIC_37', dashSize: 12, gender: 'FEMALE', angle: '90°' },
      dataLayer: layer,
      stockPool: [],
      erpRecords: [],
      inventoryContext: dummyCtx,
    });

    expect(resOver.pressureExceeded).toBe(true);
    expect(resOver.pressureWarning).toContain('PRESSURE EXCEEDS');
    expect(resOver.needsClockingConfirmation).toBe(true);
  });

  it('detects when End A needs an in-between jump/adapter on hose assembly mode', () => {
    const layer = createSampleDataLayer();
    const res = autoConfigureHoseAssembly({
      hoseDash: 12,
      requiredPressureBar: 300,
      overallLengthMm: 1200,
      highImpulseDuty: false,
      abrasionEnvironment: 'STANDARD',
      endA: { standard: 'SAE_ORB', dashSize: 12, gender: 'MALE', angle: 'Straight' },
      endB: { standard: 'JIC_37', dashSize: 12, gender: 'FEMALE', angle: 'Straight' },
      dataLayer: layer,
      stockPool: [],
      erpRecords: [],
      inventoryContext: dummyCtx,
    });

    expect(res.endA.isDirectConnection).toBe(false);
    expect(res.endA.inBetweenSolution).not.toBeNull();
    expect(res.bomRows.some((r) => r.role === 'End A Adapter / Reducer')).toBe(true);
  });

  it('validates a 3-fitting custom chain cleanly across all 4 joints', () => {
    const f1 = createConnectingFitting(
      { standard: 'NPT', dashSize: '16', gender: 'MALE' },
      { standard: 'NPT', dashSize: '12', gender: 'FEMALE' },
      dummyCtx,
      { labelHint: 'Stage 1 Reducer' }
    );
    const f2 = createConnectingFitting(
      { standard: 'NPT', dashSize: '12', gender: 'MALE' },
      { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
      dummyCtx,
      { labelHint: 'Stage 2 Adapter' }
    );
    const f3 = createConnectingFitting(
      { standard: 'JIC_37', dashSize: '12', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
      dummyCtx,
      { geometry: '90°', labelHint: 'Stage 3 90° Elbow' }
    );

    const evalRes = evaluateCustomFittingChain(
      { standard: 'NPT', dashSize: '16', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '12', gender: 'FEMALE' },
      [f1, f2, f3],
      dummyCtx,
      200
    );

    expect(evalRes.stepCount).toBe(3);
    expect(evalRes.joints).toHaveLength(4);
    expect(evalRes.joints.every((j) => j.status === 'GREEN')).toBe(true);
    expect(evalRes.solution.verdict).toBe('GREEN');
    expect(evalRes.solution.leakPointsCount).toBe(4);
    expect(evalRes.solution.components).toHaveLength(3);
  });

  it('catches mid-chain mismatch and computes pressure bottleneck across 4 fittings', () => {
    const f1 = createConnectingFitting(
      { standard: 'NPT', dashSize: '16', gender: 'MALE' },
      { standard: 'NPT', dashSize: '12', gender: 'FEMALE' },
      dummyCtx
    );
    const badMid = createConnectingFitting(
      { standard: 'BSPP', dashSize: '12', gender: 'MALE' },
      { standard: 'JIC_37', dashSize: '12', gender: 'MALE' },
      dummyCtx
    );
    const f3 = createConnectingFitting(
      { standard: 'JIC_37', dashSize: '12', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '08', gender: 'MALE' },
      dummyCtx
    );
    const f4 = createConnectingFitting(
      { standard: 'JIC_37', dashSize: '08', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '08', gender: 'MALE' },
      dummyCtx,
      { geometry: '45°' }
    );

    const evalRes = evaluateCustomFittingChain(
      { standard: 'NPT', dashSize: '16', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '08', gender: 'FEMALE' },
      [f1, badMid, f3, f4],
      dummyCtx,
      200
    );

    expect(evalRes.solution.verdict).toBe('RED');
    expect(evalRes.joints[1].status).toBe('RED');
    expect(evalRes.joints[1].message).toContain('NPT');
    expect(evalRes.joints[1].message).toContain('BSPP');
    expect(evalRes.solution.leakPointsCount).toBe(5);
  });

  it('offers a 3-piece staged chain alternative when bridging large dash + standard changes', () => {
    const sol = solveFittingCombination(
      { standard: 'NPT', dashSize: '24', gender: 'FEMALE' },
      { standard: 'JIC_37', dashSize: '08', gender: 'FEMALE' },
      dummyCtx,
      200
    );

    expect(sol.alternatives && sol.alternatives.length > 0).toBe(true);
    expect(sol.alternatives?.[0].components.length).toBe(3);
  });

  it('resolves verified UMETA / The Nipple Shop part numbers for GREASE_NIPPLE in solveFittingCombination', () => {
    const sol = solveFittingCombination(
      { standard: 'BSPP', dashSize: '02', gender: 'FEMALE' },
      { standard: 'GREASE_NIPPLE', dashSize: '02', gender: 'MALE' },
      dummyCtx,
      250
    );

    expect(sol.components.length).toBeGreaterThanOrEqual(1);
    const greaseComp = sol.components[0];
    expect(greaseComp.partNumber).toBe('H1-2-BP');
    expect(greaseComp.supplierCode).toBe('1101156');
    expect(greaseComp.sourceDoc).toMatch(/Nipple Shop|UMETA/i);
  });

  it('validates a custom fitting chain ending in a GREASE_NIPPLE', () => {
    const f1 = createConnectingFitting(
      { standard: 'BSPP', dashSize: '04', gender: 'MALE' },
      { standard: 'GREASE_NIPPLE', dashSize: '04', gender: 'MALE' },
      dummyCtx,
      { geometry: '45°', labelHint: 'Grease Nipple' }
    );
    expect(f1.partNumber).toBe('H2-4-BP');
    expect(f1.sourceDoc).toMatch(/Nipple Shop|UMETA/i);

    const evalRes = evaluateCustomFittingChain(
      { standard: 'BSPP', dashSize: '04', gender: 'FEMALE' },
      { standard: 'GREASE_NIPPLE', dashSize: '04', gender: 'FEMALE' },
      [f1],
      dummyCtx,
      200
    );

    expect(evalRes.stepCount).toBe(1);
    expect(evalRes.joints).toHaveLength(2);
    expect(evalRes.joints.every((j) => j.status === 'GREEN')).toBe(true);
    expect(evalRes.solution.verdict).toBe('GREEN');
  });

  it('configures GREASE_NIPPLE on a hose assembly end with verified BOM details', () => {
    const layer = createSampleDataLayer();
    const res = autoConfigureHoseAssembly({
      hoseDash: 4,
      requiredPressureBar: 200,
      overallLengthMm: 600,
      highImpulseDuty: false,
      abrasionEnvironment: 'STANDARD',
      endA: { standard: 'BSPP', dashSize: 4, gender: 'FEMALE', angle: 'Straight' },
      endB: { standard: 'GREASE_NIPPLE', dashSize: 2, gender: 'MALE', angle: '90°' },
      dataLayer: layer,
      stockPool: [],
      erpRecords: [],
      inventoryContext: dummyCtx,
    });

    expect(res.endB.hoseEndDisplayCode).toBe('H3-2-BP');
    const bomB = res.bomRows.find((r) => r.role.startsWith('End B Fitting'));
    expect(bomB?.partNumber).toBe('H3-2-BP');
    expect(bomB?.description).toMatch(/90°|1\/8|BSP/i);
  });

  it('solves reverse-direction socket reducer (small Side A to large Side B) with zero joint mismatches', () => {
    const sideA = { standard: 'NPT' as const, dashSize: '08', gender: 'FEMALE' as const };
    const sideB = { standard: 'NPT' as const, dashSize: '16', gender: 'MALE' as const };
    const sol = solveFittingCombination(sideA, sideB, dummyCtx, 200);

    const evalRes = evaluateCustomFittingChain(sideA, sideB, sol.components, dummyCtx, 200);
    expect(evalRes.joints.every((j) => j.status === 'GREEN')).toBe(true);
    expect(evalRes.solution.verdict).toBe('GREEN');
  });

  it('solves compound standard + size mismatches and 3-piece alternatives with zero RED joints', () => {
    const cases = [
      {
        sideA: { standard: 'NPT' as const, dashSize: '16', gender: 'MALE' as const },
        sideB: { standard: 'JIC_37' as const, dashSize: '12', gender: 'FEMALE' as const },
      },
      {
        sideA: { standard: 'NPT' as const, dashSize: '24', gender: 'FEMALE' as const },
        sideB: { standard: 'JIC_37' as const, dashSize: '08', gender: 'FEMALE' as const },
      },
      {
        sideA: { standard: 'BSPP' as const, dashSize: '08', gender: 'FEMALE' as const },
        sideB: { standard: 'NPT' as const, dashSize: '16', gender: 'MALE' as const },
      },
    ];

    for (const { sideA, sideB } of cases) {
      const sol = solveFittingCombination(sideA, sideB, dummyCtx, 200);
      const evalRes = evaluateCustomFittingChain(sideA, sideB, sol.components, dummyCtx, 200);
      expect(evalRes.joints.some((j) => j.status === 'RED')).toBe(false);

      if (sol.alternatives) {
        for (const alt of sol.alternatives) {
          const altEval = evaluateCustomFittingChain(sideA, sideB, alt.components, dummyCtx, 200);
          expect(altEval.joints.some((j) => j.status === 'RED')).toBe(false);
        }
      }
    }
  });

  it('resolves Nipple Shop female sockets (2103* / 2106*) for BSP male-to-male and grease nipple chains', () => {
    const sameSizeSol = solveFittingCombination(
      { standard: 'BSPP', dashSize: '04', gender: 'MALE' },
      { standard: 'BSPP', dashSize: '04', gender: 'MALE' },
      dummyCtx,
      200
    );
    expect(sameSizeSol.components[0].partNumber).toBe('2103002');

    const redSocketSol = solveFittingCombination(
      { standard: 'BSPP', dashSize: '02', gender: 'MALE' },
      { standard: 'BSPP', dashSize: '04', gender: 'MALE' },
      dummyCtx,
      200
    );
    expect(redSocketSol.components[0].partNumber).toBe('2106001');

    const sideA = { standard: 'GREASE_NIPPLE' as const, dashSize: '02', gender: 'MALE' as const };
    const sideB = { standard: 'JIC_37' as const, dashSize: '04', gender: 'FEMALE' as const };
    const greaseToJic = solveFittingCombination(sideA, sideB, dummyCtx, 200);
    expect(greaseToJic.components[0].partNumber).toBe('2106001');
    const greaseEval = evaluateCustomFittingChain(sideA, sideB, greaseToJic.components, dummyCtx, 200);
    expect(greaseEval.joints.some((j) => j.status === 'RED')).toBe(false);
  });

  it('never crashes when GREASE_NIPPLE is paired with -12 (or -10/-16) in hose assembly or fitting combination', () => {
    const layer = createSampleDataLayer();
    for (const dash of [8, 10, 12, 16]) {
      const res = autoConfigureHoseAssembly({
        hoseDash: 12,
        requiredPressureBar: 250,
        overallLengthMm: 1200,
        highImpulseDuty: false,
        abrasionEnvironment: 'STANDARD',
        endA: { standard: 'GREASE_NIPPLE', dashSize: dash, gender: 'MALE', angle: 'Straight' },
        endB: { standard: 'JIC_37', dashSize: 12, gender: 'FEMALE', angle: 'Straight' },
        dataLayer: layer,
        stockPool: [],
        erpRecords: [],
        inventoryContext: dummyCtx,
      });
      expect(res.endA.inBetweenSolution).not.toBeNull();
      expect(res.endA.inBetweenSolution!.components.length).toBeGreaterThanOrEqual(1);
    }

    for (const dashStr of ['02', '04', '06', '08', '10', '12', '16', '20', '24', '32']) {
      const sol = solveFittingCombination(
        { standard: 'GREASE_NIPPLE', dashSize: dashStr, gender: 'MALE' },
        { standard: 'JIC_37', dashSize: dashStr, gender: 'FEMALE' },
        dummyCtx,
        250
      );
      expect(sol.components.length).toBeGreaterThanOrEqual(1);
      const evalRes = evaluateCustomFittingChain(
        { standard: 'GREASE_NIPPLE', dashSize: dashStr, gender: 'MALE' },
        { standard: 'JIC_37', dashSize: dashStr, gender: 'FEMALE' },
        sol.components,
        dummyCtx,
        250
      );
      expect(evalRes.joints.some((j) => j.status === 'RED')).toBe(false);
    }
  });

  it('solves every standard, gender, and dash size pair without throwing', () => {
    const emptyCtx: DesignerInventoryContext = { stockItems: [], catalogue: [], hazmatStock: [] };
    const standards = [
      'JIC_37',
      'BSPP',
      'BSPT',
      'NPT',
      'SAE_ORFS',
      'SAE_ORB',
      'DIN_24_LIGHT',
      'DIN_24_HEAVY',
      'SAE_FLANGE_61',
      'SAE_FLANGE_62',
      'KOMATSU_30',
      'JIS_30_BSPP',
      'GREASE_NIPPLE',
    ] as const;

    for (const stdA of standards) {
      const gA = stdA === 'SAE_FLANGE_61' || stdA === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : 'MALE';
      for (const stdB of standards) {
        const gB = stdB === 'SAE_FLANGE_61' || stdB === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : 'FEMALE';
        for (const dashPair of [['02', '02'], ['12', '12'], ['04', '12']] as const) {
          const sol = solveFittingCombination(
            { standard: stdA, dashSize: dashPair[0], gender: gA },
            { standard: stdB, dashSize: dashPair[1], gender: gB },
            emptyCtx,
            250
          );
          expect(sol.components.length).toBeGreaterThanOrEqual(1);
          expect(sol.headline.length).toBeGreaterThan(0);
        }
      }
    }
  });
});


