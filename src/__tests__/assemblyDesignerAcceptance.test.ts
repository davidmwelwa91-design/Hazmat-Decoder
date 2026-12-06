import { describe, expect, it } from 'vitest';
import { createSampleDataLayer } from '../data/designerDataLayer';
import {
  createInitialAssemblyState,
  designerReducer,
} from '../lib/designer/designerReducer';
import { evaluateAssemblyRules } from '../lib/designer/rulesEngine';
import {
  buildStockAwareAssemblyOptions,
  parseCsvRowsForStockImport,
} from '../lib/designer/stockMatcher';
import {
  buildWorkbenchJobReportPdf,
  inspectWorkbenchExportState,
} from '../lib/designer/reportExport';
import {
  DataLayerStockItem,
  DesignerAssemblyState,
  DesignerPolicy,
  DesignerUserIdentity,
  IntakeExtraction,
} from '../types/designer';

const BUILDER: DesignerUserIdentity = { id: 'user-builder-1', name: 'Tech Builder', role: 'Builder' };
const APPROVER: DesignerUserIdentity = { id: 'user-approver-2', name: 'Lead Approver', role: 'Approver' };
const DEFAULT_POLICY: DesignerPolicy = { approved_combinations_only: true };

function makeFullyVerifiedDash12State(): DesignerAssemblyState {
  const layer = createSampleDataLayer();
  let state = createInitialAssemblyState(BUILDER, 'HF-TEST-VERIFIED');

  state = designerReducer(
    state,
    {
      type: 'SET_PORT_SPEC',
      end: 'A',
      spec: {
        standard: 'JIC',
        threadSize: '1-1/16-12 UN',
        pitchOrTpi: '12 TPI',
        gender: 'male',
        seatAngleDeg: 37,
        sealMethod: 'flare',
        dashSize: 12,
      },
      provenance: 'measured',
    },
    layer,
    DEFAULT_POLICY,
    BUILDER
  );

  state = designerReducer(
    state,
    {
      type: 'SET_PORT_SPEC',
      end: 'B',
      spec: {
        standard: 'JIC',
        threadSize: '1-1/16-12 UN',
        pitchOrTpi: '12 TPI',
        gender: 'male',
        seatAngleDeg: 37,
        sealMethod: 'flare',
        dashSize: 12,
      },
      provenance: 'measured',
    },
    layer,
    DEFAULT_POLICY,
    BUILDER
  );

  state = designerReducer(state, { type: 'SELECT_HOSE', hoseId: 'hose-4sh-12' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(
    state,
    {
      type: 'SET_END_CONFIG',
      end: 'A',
      patch: {
        hoseEndFittingId: 'fit-jicf-12-str',
        ferruleId: 'fer-4sh-12',
        selectedDieSet: 'DIE-SMP-34',
        selectedMachine: 'InterlockCrimper-P32',
        straightLengthBehindMm: 70,
        straightLengthProvenance: 'measured',
      },
    },
    layer,
    DEFAULT_POLICY,
    BUILDER
  );
  state = designerReducer(
    state,
    {
      type: 'SET_END_CONFIG',
      end: 'B',
      patch: {
        hoseEndFittingId: 'fit-jicf-12-str',
        ferruleId: 'fer-4sh-12',
        selectedDieSet: 'DIE-SMP-34',
        selectedMachine: 'InterlockCrimper-P32',
        straightLengthBehindMm: 70,
        straightLengthProvenance: 'measured',
      },
    },
    layer,
    DEFAULT_POLICY,
    BUILDER
  );

  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'reliefValveBar', value: 320, provenance: 'manufacturer_data' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'reportedPressureBar', value: 320, provenance: 'customer_stated' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'expectedSurgeBar', value: 20, provenance: 'manufacturer_data' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'dutyCycle', value: 'impulse', provenance: 'manufacturer_data' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'workingTempC', value: 75, provenance: 'measured' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'fluidType', value: 'hydraulic_oil', provenance: 'manufacturer_data' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'overallLengthMm', value: 1500, provenance: 'measured' }, layer, DEFAULT_POLICY, BUILDER);
  state = designerReducer(state, { type: 'UPDATE_SCALAR_FIELD', field: 'routedBendRadiusMm', value: 300, provenance: 'measured' }, layer, DEFAULT_POLICY, BUILDER);

  return state;
}

describe('HydraForge Assembly Designer — Acceptance Tests T01–T14', () => {
  it('T01: NPT male to BSPP female interface -> R-INT-03 Fail', () => {
    const layer = createSampleDataLayer();
    let state = createInitialAssemblyState(BUILDER, 'HF-T01');
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'A',
        spec: {
          standard: 'NPT',
          threadSize: '1/2 NPT',
          pitchOrTpi: '14 TPI',
          gender: 'male',
          seatAngleDeg: null,
          sealMethod: 'taper-thread',
          dashSize: 8,
        },
        provenance: 'measured',
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'B',
        spec: {
          standard: 'BSPP',
          threadSize: 'G 1/2',
          pitchOrTpi: '14 TPI',
          gender: 'male',
          seatAngleDeg: 60,
          sealMethod: 'flare',
          dashSize: 8,
        },
        provenance: 'measured',
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    // Attach BSPP female hose fitting to End A (which has an NPT male port!)
    state = designerReducer(state, { type: 'SELECT_HOSE', hoseId: 'hose-2sc-08' }, layer, DEFAULT_POLICY, BUILDER);
    state = designerReducer(state, { type: 'SET_END_CONFIG', end: 'A', patch: { hoseEndFittingId: 'fit-bsppf-08-str' } }, layer, DEFAULT_POLICY, BUILDER);
    state = designerReducer(state, { type: 'SET_END_CONFIG', end: 'B', patch: { hoseEndFittingId: 'fit-bsppf-08-str' } }, layer, DEFAULT_POLICY, BUILDER);

    const rInt03 = state.evaluation!.checks.find((c) => c.ruleId === 'R-INT-03');
    expect(rInt03?.status).toBe('Fail');
    expect(state.readiness).toBe('Draft');
  });

  it('T02: JIC fitting to SAE 45 deg port, angle unconfirmed -> Pending (flag)', () => {
    const layer = createSampleDataLayer();
    let state = createInitialAssemblyState(BUILDER, 'HF-T02');
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'A',
        spec: {
          standard: 'SAE45',
          threadSize: '3/4-16 UNF',
          pitchOrTpi: '16 TPI',
          gender: 'male',
          seatAngleDeg: null, // angle unconfirmed!
          sealMethod: 'flare',
          dashSize: 8,
        },
        provenance: 'customer_stated',
        needsConfirmation: true,
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'B',
        spec: {
          standard: 'JIC',
          threadSize: '3/4-16 UNF',
          pitchOrTpi: '16 TPI',
          gender: 'male',
          seatAngleDeg: 37,
          sealMethod: 'flare',
          dashSize: 8,
        },
        provenance: 'measured',
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(state, { type: 'SELECT_HOSE', hoseId: 'hose-2sc-08' }, layer, DEFAULT_POLICY, BUILDER);
    state = designerReducer(state, { type: 'SET_END_CONFIG', end: 'A', patch: { hoseEndFittingId: 'fit-jicf-08-str' } }, layer, DEFAULT_POLICY, BUILDER);
    state = designerReducer(state, { type: 'SET_END_CONFIG', end: 'B', patch: { hoseEndFittingId: 'fit-jicf-08-str' } }, layer, DEFAULT_POLICY, BUILDER);

    const rInt03 = state.evaluation!.checks.find((c) => c.ruleId === 'R-INT-03');
    expect(rInt03?.status).toBe('Pending');
    expect(rInt03?.message.toLowerCase()).toContain('look-alike');
    expect(state.readiness).toBe('Draft');
  });

  it('T03: Hose and fitting physically fit (-12 dash) but not in ApprovedCombo -> R-APP-01 Fail', () => {
    const layer = createSampleDataLayer();
    let state = makeFullyVerifiedDash12State();
    // Swap End A to fit-orfsf-12-str (-12 stem matches hose-4sh-12, NOT in ApprovedCombo) and ORFS port
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'A',
        spec: {
          standard: 'ORFS',
          threadSize: '1-3/16-12 UN',
          pitchOrTpi: '12 TPI',
          gender: 'male',
          seatAngleDeg: 0,
          sealMethod: 'oring-face',
          dashSize: 12,
        },
        provenance: 'measured',
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(state, { type: 'SET_END_CONFIG', end: 'A', patch: { hoseEndFittingId: 'fit-orfsf-12-str' } }, layer, DEFAULT_POLICY, BUILDER);

    const rApp02 = state.evaluation!.checks.find((c) => c.ruleId === 'R-APP-02');
    const rApp01 = state.evaluation!.checks.find((c) => c.ruleId === 'R-APP-01');
    expect(rApp02?.status).toBe('Pass');
    expect(rApp01?.status).toBe('Fail');
    expect(state.readiness).toBe('Draft');
  });

  it('T04: Unknown fluid or temperature -> assembly stays Draft/Compatible, never Verified', () => {
    const layer = createSampleDataLayer();
    let state = makeFullyVerifiedDash12State();
    expect(state.readiness).toBe('Verified');

    // Clear fluid -> must drop from Verified to Compatible/Draft
    let unknownFluid = designerReducer(
      state,
      { type: 'UPDATE_SCALAR_FIELD', field: 'fluidType', value: null, provenance: 'customer_stated' },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    expect(unknownFluid.readiness).not.toBe('Verified');
    expect(['Draft', 'Compatible']).toContain(unknownFluid.readiness);
    expect(unknownFluid.evaluation!.checks.find((c) => c.ruleId === 'R-FLD-01')?.status).toBe('Pending');

    // Clear temperature -> must drop from Verified to Compatible/Draft
    let unknownTemp = designerReducer(
      state,
      { type: 'UPDATE_SCALAR_FIELD', field: 'workingTempC', value: null, provenance: 'customer_stated' },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    expect(unknownTemp.readiness).not.toBe('Verified');
    expect(['Draft', 'Compatible']).toContain(unknownTemp.readiness);
    expect(unknownTemp.evaluation!.checks.find((c) => c.ruleId === 'R-TMP-01')?.status).toBe('Pending');
  });

  it('T05: Customer pressure below relief setting -> flagged in R-PRS-02', () => {
    const layer = createSampleDataLayer();
    let state = makeFullyVerifiedDash12State();
    state = designerReducer(
      state,
      { type: 'UPDATE_SCALAR_FIELD', field: 'reportedPressureBar', value: 180, provenance: 'customer_stated' },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    const rPrs02 = state.evaluation!.checks.find((c) => c.ruleId === 'R-PRS-02');
    expect(rPrs02?.status).toBe('Fail');
    expect(rPrs02?.severity).toBe('advisory');
    expect(rPrs02?.message.toLowerCase()).toContain('below relief');
    expect(state.readiness).not.toBe('Verified');
  });

  it('T06: Assembly rating above limiting component -> impossible; rating = min(...)', () => {
    const layer = createSampleDataLayer();
    let state = makeFullyVerifiedDash12State();
    // Set End A to NPT Male -12 fitting (240 bar) on 4SH -12 hose (420 bar) — valid combo-4sh12-nptm12 @ 240 bar
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'A',
        spec: {
          standard: 'NPT',
          threadSize: '3/4 NPT',
          pitchOrTpi: '14 TPI',
          gender: 'female',
          seatAngleDeg: null,
          sealMethod: 'taper-thread',
          dashSize: 12,
        },
        provenance: 'measured',
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(
      state,
      { type: 'SET_END_CONFIG', end: 'A', patch: { hoseEndFittingId: 'fit-nptm-12-str' } },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );

    expect(state.evaluation!.effectiveAssemblyRatingBar).toBe(240);
    expect(state.evaluation!.limitingComponent).toContain('SMP-NPTM-12-STR');
  });

  it('T07: No crimp spec for hose+fitting+die+machine -> R-CRP-01 Fail, no crimp value shown', () => {
    const layer = createSampleDataLayer();
    let state = makeFullyVerifiedDash12State();
    // hose-4sp-12 + fit-jicf-12-90 is in ApprovedCombo, but intentionally has NO CrimpSpec
    state = designerReducer(state, { type: 'SELECT_HOSE', hoseId: 'hose-4sp-12' }, layer, DEFAULT_POLICY, BUILDER);
    state = designerReducer(
      state,
      { type: 'SET_END_CONFIG', end: 'A', patch: { hoseEndFittingId: 'fit-jicf-12-90', ferruleId: 'fer-4sp-12' } },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(
      state,
      { type: 'SET_END_CONFIG', end: 'B', patch: { ferruleId: 'fer-4sp-12' } },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );

    const rCrp01 = state.evaluation!.checks.find((c) => c.ruleId === 'R-CRP-01');
    expect(rCrp01?.status).toBe('Fail');
    expect(state.evaluation!.crimpEndA.blocked).toBe(true);
    expect(state.evaluation!.crimpEndA.spec).toBeNull();
  });

  it('T08: No stock solution -> "No safe stock solution" + procurement advice', () => {
    const layer = createSampleDataLayer();
    const state = makeFullyVerifiedDash12State();
    // Empty stock pool -> no items in stock
    const emptyStock: DataLayerStockItem[] = [];
    const rec = buildStockAwareAssemblyOptions(state, layer, emptyStock, [], DEFAULT_POLICY);
    expect(rec.noSafeStockSolution).toBe(true);
    expect(rec.reasons.join(' ').toLowerCase()).toContain('no safe stock solution');
    expect(rec.procurementAdvice.length).toBeGreaterThan(0);
  });

  it('T09: AI/LLM output attempts to set Verified -> rejected by reducer', () => {
    const layer = createSampleDataLayer();
    const initial = createInitialAssemblyState(BUILDER, 'HF-T09');

    // Attempt 1: LLM extraction payload injects readiness: 'Verified'
    const fakeExtraction: IntakeExtraction & { readiness?: 'Verified' } = {
      equipment: { value: 'CAT 330', confidence: 0.9, evidence: 'CAT 330', provenance: 'customer_stated' },
      application: { value: 'Boom cylinder', confidence: 0.9, evidence: 'boom', provenance: 'customer_stated' },
      hoseFunction: { value: 'Supply', confidence: 0.8, evidence: 'boom', provenance: 'ai_inferred' },
      reportedPressure: { value: { value: 350, unit: 'bar' }, confidence: 0.9, evidence: '350 bar', provenance: 'customer_stated' },
      hoseSize: { value: '-12', confidence: 0.9, evidence: '-12', provenance: 'customer_stated' },
      endA: { value: null, confidence: 0, evidence: 'not stated', provenance: 'ai_inferred' },
      endB: { value: null, confidence: 0, evidence: 'not stated', provenance: 'ai_inferred' },
      fluid: { value: 'hydraulic_oil', confidence: 0.8, evidence: 'oil', provenance: 'ai_inferred' },
      tempC: { value: null, confidence: 0, evidence: 'not stated', provenance: 'ai_inferred' },
      lengthMm: { value: null, confidence: 0, evidence: 'not stated', provenance: 'ai_inferred' },
      failure: { observed: null, suspected: null },
      urgency: 'breakdown',
      missing: [],
      readiness: 'Verified',
    };

    const afterLlm = designerReducer(
      initial,
      { type: 'APPLY_INTAKE_EXTRACTION', extraction: fakeExtraction },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    expect(afterLlm.readiness).toBe('Draft');
    expect(afterLlm.rejectedActionReason).toContain('Rejected');
    expect(afterLlm.metrics.falseVerifiedAttemptsBlocked).toBe(1);

    // Attempt 2: UI path tries to force Verified directly
    const afterUi = designerReducer(
      afterLlm,
      { type: 'SET_READINESS_ATTEMPT', readiness: 'Verified', source: 'ui' },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    expect(afterUi.readiness).toBe('Draft');
    expect(afterUi.metrics.falseVerifiedAttemptsBlocked).toBe(2);
  });

  it('T10: Builder tries to release own job -> blocked', () => {
    const layer = createSampleDataLayer();
    const verifiedState = makeFullyVerifiedDash12State();
    expect(verifiedState.readiness).toBe('Verified');

    // Same user (Builder) tries to release
    const selfRelease = designerReducer(
      verifiedState,
      { type: 'RELEASE_ASSEMBLY' },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    expect(selfRelease.readiness).toBe('Verified');
    expect(selfRelease.releasedAt).toBeNull();
    expect(selfRelease.rejectedActionReason).toContain('Blocked');

    // Different user with Approver role releases cleanly
    const approvedRelease = designerReducer(
      verifiedState,
      { type: 'RELEASE_ASSEMBLY' },
      layer,
      DEFAULT_POLICY,
      APPROVER
    );
    expect(approvedRelease.readiness).toBe('Released');
    expect(approvedRelease.approverId).toBe(APPROVER.id);
  });

  it('T11: Override without approver or reason -> blocked; override logged when valid', () => {
    const layer = createSampleDataLayer();
    let state = makeFullyVerifiedDash12State();
    // Switch to non-approved combo (4SH-12 + ORFS-12)
    state = designerReducer(
      state,
      {
        type: 'SET_PORT_SPEC',
        end: 'A',
        spec: { standard: 'ORFS', threadSize: '1-3/16-12 UN', pitchOrTpi: '12 TPI', gender: 'male', seatAngleDeg: 0, sealMethod: 'oring-face', dashSize: 12 },
        provenance: 'measured',
      },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    state = designerReducer(state, { type: 'SET_END_CONFIG', end: 'A', patch: { hoseEndFittingId: 'fit-orfsf-12-str' } }, layer, DEFAULT_POLICY, BUILDER);

    const allowOverridePolicy: DesignerPolicy = { approved_combinations_only: false };

    // Blocked when Builder attempts override
    const byBuilder = designerReducer(
      state,
      { type: 'APPLY_SUPERVISOR_OVERRIDE', ruleId: 'R-APP-01', reason: 'Emergency machine down' },
      layer,
      allowOverridePolicy,
      BUILDER
    );
    expect(byBuilder.overrides).toHaveLength(0);
    expect(byBuilder.rejectedActionReason).toContain('Approver role');

    // Blocked when Approver provides empty reason
    const noReason = designerReducer(
      state,
      { type: 'APPLY_SUPERVISOR_OVERRIDE', ruleId: 'R-APP-01', reason: '   ' },
      layer,
      allowOverridePolicy,
      APPROVER
    );
    expect(noReason.overrides).toHaveLength(0);
    expect(noReason.rejectedActionReason).toContain('reason');

    // Valid Approver override with typed reason -> logged in auditLog, readiness capped at Compatible until proof test
    const validOverride = designerReducer(
      state,
      { type: 'APPLY_SUPERVISOR_OVERRIDE', ruleId: 'R-APP-01', reason: 'OEM breakdown emergency approved per Eng Memo #42' },
      layer,
      allowOverridePolicy,
      APPROVER
    );
    expect(validOverride.overrides).toHaveLength(1);
    expect(validOverride.readiness).toBe('Compatible');
    expect(validOverride.auditLog.some((a) => a.eventType === 'override' && a.actorId === APPROVER.id)).toBe(true);
  });

  it('T12: Layline photo read -> shown as layline_read, needs confirmation', () => {
    const layer = createSampleDataLayer();
    const initial = createInitialAssemblyState(BUILDER, 'HF-T12');
    const extraction: IntakeExtraction = {
      equipment: { value: null, confidence: 0, evidence: 'not in photo', provenance: 'layline_read' },
      application: { value: null, confidence: 0, evidence: 'not in photo', provenance: 'layline_read' },
      hoseFunction: { value: null, confidence: 0, evidence: 'not in photo', provenance: 'layline_read' },
      reportedPressure: { value: { value: 420, unit: 'bar' }, confidence: 0.88, evidence: '420 BAR', provenance: 'layline_read' },
      hoseSize: { value: '-12', confidence: 0.91, evidence: 'DN19 -12', provenance: 'layline_read' },
      endA: { value: null, confidence: 0, evidence: 'not visible', provenance: 'layline_read' },
      endB: { value: null, confidence: 0, evidence: 'not visible', provenance: 'layline_read' },
      fluid: { value: null, confidence: 0, evidence: 'not visible', provenance: 'layline_read' },
      tempC: { value: null, confidence: 0, evidence: 'not visible', provenance: 'layline_read' },
      lengthMm: { value: null, confidence: 0, evidence: 'not visible', provenance: 'layline_read' },
      failure: { observed: 'Cover abraded near ferrule', suspected: 'Chafing against frame' },
      layline: {
        manufacturer: { value: 'Sample Brand', confidence: 0.85 },
        type: { value: '4SH Spiral', confidence: 0.9 },
        size: { value: '-12 (DN19)', confidence: 0.92 },
        standard: { value: 'EN 856 4SH', confidence: 0.89 },
        pressure: { value: '420 bar / 6090 psi', confidence: 0.88 },
        dateCode: { value: 'Q2 2024', confidence: 0.72 },
      },
      urgency: 'breakdown',
      missing: [{ field: 'endA', question: 'Confirm End A standard', blocks: ['R-INT-01'] }],
    };

    const updated = designerReducer(
      initial,
      { type: 'APPLY_INTAKE_EXTRACTION', extraction },
      layer,
      DEFAULT_POLICY,
      BUILDER
    );
    expect(updated.layline?.standard.provenance).toBe('layline_read');
    expect(updated.layline?.standard.needsConfirmation).toBe(true);
    expect(updated.layline?.standard.evidence).toContain('layline_read, please confirm');
    expect(updated.failure.confirmedCause.value).toBeNull();
  });

  it('T13: Export while checks Pending -> watermarked NOT APPROVED, lists outstanding checks', async () => {
    const layer = createSampleDataLayer();
    const state = createInitialAssemblyState(BUILDER, 'HF-T13');
    const evaluation = evaluateAssemblyRules(state, layer, DEFAULT_POLICY, BUILDER.role);

    const inspection = inspectWorkbenchExportState(state, evaluation, layer);
    expect(inspection.isIncomplete).toBe(true);
    expect(inspection.watermarkApplied).toBe(true);
    expect(inspection.watermarkText).toBe('NOT APPROVED FOR BUILD');
    expect(inspection.outstandingChecks.length).toBeGreaterThan(0);

    const { doc, inspection: pdfInspection } = await buildWorkbenchJobReportPdf(state, evaluation, layer);
    expect(pdfInspection.watermarkText).toBe('NOT APPROVED FOR BUILD');
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it('T14: Stock import with unmatched rows -> report lists them, none guessed', () => {
    const layer = createSampleDataLayer();
    const rows = [
      { SKU: 'SMP-4SH-12', Description: '4SH -12 Hose', Qty: '25', Standard: '', 'Dash Size': '-12' },
      { SKU: 'UNKNOWN-999', Description: 'Mystery brass thingy', Qty: '4' },
      { SKU: '', Description: '' },
    ];

    const report = parseCsvRowsForStockImport(rows, layer, 'test_stock.csv');
    expect(report.totalRows).toBe(3);
    expect(report.matchedCount).toBe(1);
    expect(report.items[0].hoseId).toBe('hose-4sh-12');
    expect(report.items[0].status).toBe('in_stock');
    expect(report.unmatchedRows).toHaveLength(2);
    expect(report.unmatchedRows[0].sku).toBe('UNKNOWN-999');
    expect(report.unmatchedRows[0].reason.toLowerCase()).toContain('not guessed');
  });
});
