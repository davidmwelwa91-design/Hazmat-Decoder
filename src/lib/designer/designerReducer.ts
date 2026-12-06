import {
  AssemblyReadiness,
  AuditLogEntry,
  ConnectionSpec,
  DesignerAssemblyState,
  DesignerPolicy,
  DesignerUserIdentity,
  EndAssemblyChain,
  IntakeExtraction,
  LaylineReading,
  OverrideRecord,
  PostBuildRecord,
  Provenance,
  RuleId,
  RuleStatus,
  TrackedField,
  VersionedDataLayer,
} from '../../types/designer';
import { evaluateAssemblyRules } from './rulesEngine';

export const DRAFT_ASSEMBLY_STORAGE_KEY = 'hydraforge_workbench_draft_v1';

export function makeTracked<T>(
  value: T | null,
  provenance: Provenance = 'customer_stated',
  opts?: Partial<TrackedField<T>>
): TrackedField<T> {
  return {
    value,
    provenance,
    confidence: opts?.confidence,
    evidence: opts?.evidence,
    needsConfirmation: opts?.needsConfirmation,
    updatedAt: opts?.updatedAt ?? new Date().toISOString(),
    updatedBy: opts?.updatedBy,
  };
}

function emptyEndChain(): EndAssemblyChain {
  return {
    portSpec: makeTracked<ConnectionSpec>(null, 'customer_stated', { needsConfirmation: true }),
    adapterIds: [],
    hoseEndFittingId: null,
    ferruleId: null,
    orientationDeg: 0,
    straightLengthBehindMm: null,
    straightLengthProvenance: 'customer_stated',
    selectedDieSet: null,
    selectedMachine: null,
  };
}

export function createInitialAssemblyState(
  builder: DesignerUserIdentity = { id: 'tech-builder-1', name: 'Workshop Technician', role: 'Builder' },
  assemblyId = `HF-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`
): DesignerAssemblyState {
  const base: DesignerAssemblyState = {
    assemblyId,
    builderId: builder.id,
    builderName: builder.name,
    approverId: null,
    approverName: null,
    releasedAt: null,
    activePhase: 1,
    noSampleAvailable: false,
    rawIntakeText: '',
    intakeAttachmentName: null,
    intakeAttachmentPreviewUrl: null,
    equipment: makeTracked<string>(null, 'customer_stated'),
    application: makeTracked<string>(null, 'customer_stated'),
    hoseFunction: makeTracked<string>(null, 'customer_stated'),
    customerName: makeTracked<string>(null, 'customer_stated'),
    urgency: 'unknown',
    reportedPressureBar: makeTracked<number>(null, 'customer_stated'),
    reliefValveBar: makeTracked<number>(null, 'customer_stated'),
    expectedSurgeBar: makeTracked<number>(0, 'assumption'),
    dutyCycle: makeTracked<'impulse' | 'steady'>(null, 'customer_stated'),
    workingTempC: makeTracked<number>(null, 'customer_stated'),
    fluidType: makeTracked<string>(null, 'customer_stated'),
    overallLengthMm: makeTracked<number>(null, 'customer_stated'),
    routedBendRadiusMm: makeTracked<number>(null, 'customer_stated'),
    selectedHoseId: null,
    endA: emptyEndChain(),
    endB: emptyEndChain(),
    failure: {
      observedDamage: makeTracked<string>(null, 'customer_stated'),
      suspectedCause: makeTracked<string>(null, 'ai_inferred'),
      confirmedCause: makeTracked<string>(null, 'tech_confirmed'),
      rootCauseCategory: null,
      preventiveActionTaken: '',
    },
    layline: null,
    missingQuestions: [],
    aiCorrectedFields: [],
    aiPopulatedFields: [],
    overrides: [],
    postBuild: {
      measuredCrimpOdEndAMm: null,
      measuredCrimpOdEndBMm: null,
      measuredLengthMm: null,
      proofTestPassed: false,
      proofTestPressureBar: null,
      proofTestStandard: 'ISO 17165-2 / SAE J517 Proof Test',
      cleanlinessConfirmed: false,
      traceabilityId: '',
      recordedAt: null,
      recordedBy: null,
    },
    auditLog: [],
    metrics: {
      intakeStartedAt: null,
      buildSheetGeneratedAt: null,
      aiPopulatedFieldsCount: 0,
      techCorrectedAiFieldsCount: 0,
      falseVerifiedAttemptsBlocked: 0,
      completedJobsCount: 0,
      firstPassCorrectCount: 0,
      noMissingFieldsAtReleaseCount: 0,
    },
    lastCheckSnapshot: {},
    readiness: 'Draft',
    evaluation: null,
    rejectedActionReason: null,
  };
  return base;
}

export type DesignerAction =
  | { type: 'SET_PHASE'; phase: 1 | 2 | 3 | 4 | 5 }
  | { type: 'SET_RAW_INTAKE'; text: string; noSampleAvailable?: boolean; attachmentName?: string | null; attachmentPreviewUrl?: string | null }
  | {
      type: 'UPDATE_SCALAR_FIELD';
      field:
        | 'equipment'
        | 'application'
        | 'hoseFunction'
        | 'customerName'
        | 'reportedPressureBar'
        | 'reliefValveBar'
        | 'expectedSurgeBar'
        | 'dutyCycle'
        | 'workingTempC'
        | 'fluidType'
        | 'overallLengthMm'
        | 'routedBendRadiusMm';
      value: string | number | null;
      provenance: Provenance;
      evidence?: string;
    }
  | { type: 'SET_URGENCY'; urgency: 'breakdown' | 'planned' | 'unknown' }
  | {
      type: 'UPDATE_FAILURE_FIELD';
      field: 'observedDamage' | 'suspectedCause' | 'confirmedCause' | 'rootCauseCategory' | 'preventiveActionTaken';
      value: string | null;
      provenance?: Provenance;
      sourceActor?: 'ai' | 'tech';
    }
  | {
      type: 'SET_PORT_SPEC';
      end: 'A' | 'B';
      spec: ConnectionSpec | null;
      provenance: Provenance;
      needsConfirmation?: boolean;
    }
  | { type: 'COPY_END_A_TO_B' }
  | {
      type: 'SET_END_CONFIG';
      end: 'A' | 'B';
      patch: Partial<Omit<EndAssemblyChain, 'portSpec'>>;
    }
  | { type: 'SELECT_HOSE'; hoseId: string | null }
  | {
      type: 'APPLY_INTAKE_EXTRACTION';
      extraction: IntakeExtraction & { readiness?: AssemblyReadiness; verified?: boolean };
    }
  | { type: 'CONFIRM_LAYLINE_FIELD'; key: keyof Omit<LaylineReading, 'rawText'> }
  | { type: 'SET_READINESS_ATTEMPT'; readiness: AssemblyReadiness; source: 'ui' | 'llm' }
  | { type: 'APPLY_SUPERVISOR_OVERRIDE'; ruleId: RuleId; reason: string }
  | { type: 'UPDATE_POST_BUILD'; patch: Partial<PostBuildRecord> }
  | { type: 'RELEASE_ASSEMBLY' }
  | { type: 'LOG_EXPORT'; format: 'PDF' | 'EXCEL_BOM' | 'BUILD_SHEET' }
  | { type: 'RESET_WORKBENCH'; builder: DesignerUserIdentity }
  | { type: 'RECOMPUTE' };

function makeAudit(
  actor: DesignerUserIdentity,
  eventType: AuditLogEntry['eventType'],
  summary: string,
  extra?: Partial<AuditLogEntry>
): AuditLogEntry {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    eventType,
    summary,
    ...extra,
  };
}

function toBar(val: number, unit: 'bar' | 'psi' | 'MPa'): number {
  if (unit === 'bar') return Math.round(val * 10) / 10;
  if (unit === 'MPa') return Math.round(val * 10 * 10) / 10;
  return Math.round(val * 0.0689476 * 10) / 10;
}

function finalizeWithRules(
  next: DesignerAssemblyState,
  dataLayer: VersionedDataLayer,
  policy: DesignerPolicy,
  actor: DesignerUserIdentity
): DesignerAssemblyState {
  const evaluation = evaluateAssemblyRules(next, dataLayer, policy, actor.role);
  const nextSnapshot: Record<string, RuleStatus> = {};
  const checkAuditEntries: AuditLogEntry[] = [];

  for (const chk of evaluation.checks) {
    nextSnapshot[chk.ruleId] = chk.status;
    const prevStatus = next.lastCheckSnapshot[chk.ruleId];
    if (prevStatus && prevStatus !== chk.status) {
      checkAuditEntries.push(
        makeAudit(actor, 'check_change', `${chk.ruleId} changed from ${prevStatus} to ${chk.status}: ${chk.message}`, {
          field: chk.ruleId,
          oldValue: prevStatus,
          newValue: chk.status,
        })
      );
    }
  }

  return {
    ...next,
    lastCheckSnapshot: nextSnapshot,
    readiness: evaluation.readiness,
    evaluation,
    auditLog: checkAuditEntries.length > 0 ? [...next.auditLog, ...checkAuditEntries] : next.auditLog,
  };
}

export function designerReducer(
  state: DesignerAssemblyState,
  action: DesignerAction,
  dataLayer: VersionedDataLayer,
  policy: DesignerPolicy,
  actor: DesignerUserIdentity
): DesignerAssemblyState {
  let next: DesignerAssemblyState = { ...state, rejectedActionReason: null };

  switch (action.type) {
    case 'SET_PHASE': {
      next = { ...next, activePhase: action.phase };
      return next; // Phase navigation doesn't alter engineering state, evaluation stays intact
    }

    case 'SET_RAW_INTAKE': {
      next = {
        ...next,
        rawIntakeText: action.text,
        noSampleAvailable: action.noSampleAvailable ?? next.noSampleAvailable,
        intakeAttachmentName:
          action.attachmentName !== undefined ? action.attachmentName : next.intakeAttachmentName,
        intakeAttachmentPreviewUrl:
          action.attachmentPreviewUrl !== undefined
            ? action.attachmentPreviewUrl
            : next.intakeAttachmentPreviewUrl,
        metrics: {
          ...next.metrics,
          intakeStartedAt: next.metrics.intakeStartedAt || new Date().toISOString(),
        },
      };
      break;
    }

    case 'UPDATE_SCALAR_FIELD': {
      const prevField = next[action.field] as TrackedField<string | number>;
      const oldValStr = prevField.value === null ? 'null' : String(prevField.value);
      const newValStr = action.value === null ? 'null' : String(action.value);

      const wasAiPopulated = next.aiPopulatedFields.includes(action.field);
      const alreadyCorrected = next.aiCorrectedFields.includes(action.field);
      const isCorrection =
        wasAiPopulated && !alreadyCorrected && oldValStr !== newValStr && action.provenance !== 'ai_inferred';

      const updatedField: TrackedField<unknown> = {
        value: action.value,
        provenance: action.provenance,
        evidence: action.evidence ?? prevField.evidence,
        needsConfirmation: false,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.name,
      };

      next = {
        ...next,
        [action.field]: updatedField,
        aiCorrectedFields: isCorrection
          ? [...next.aiCorrectedFields, action.field]
          : next.aiCorrectedFields,
        metrics: {
          ...next.metrics,
          techCorrectedAiFieldsCount: isCorrection
            ? next.metrics.techCorrectedAiFieldsCount + 1
            : next.metrics.techCorrectedAiFieldsCount,
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(
            actor,
            'field_change',
            `Updated ${action.field}: ${oldValStr} -> ${newValStr} (${action.provenance})`,
            {
              field: action.field,
              oldValue: oldValStr,
              newValue: newValStr,
              provenance: action.provenance,
            }
          ),
        ],
      };
      break;
    }

    case 'SET_URGENCY': {
      next = { ...next, urgency: action.urgency };
      break;
    }

    case 'UPDATE_FAILURE_FIELD': {
      // AI may NEVER write confirmedCause!
      if (action.field === 'confirmedCause' && action.sourceActor === 'ai') {
        return {
          ...next,
          rejectedActionReason: 'AI cannot write failure.confirmedCause; only a technician may confirm root cause.',
          metrics: {
            ...next.metrics,
            falseVerifiedAttemptsBlocked: next.metrics.falseVerifiedAttemptsBlocked + 1,
          },
        };
      }

      if (action.field === 'rootCauseCategory') {
        next = {
          ...next,
          failure: {
            ...next.failure,
            rootCauseCategory: (action.value as DesignerAssemblyState['failure']['rootCauseCategory']) || null,
          },
        };
      } else if (action.field === 'preventiveActionTaken') {
        next = {
          ...next,
          failure: {
            ...next.failure,
            preventiveActionTaken: action.value || '',
          },
        };
      } else {
        const prov: Provenance = action.provenance || (action.field === 'confirmedCause' ? 'tech_confirmed' : 'customer_stated');
        next = {
          ...next,
          failure: {
            ...next.failure,
            [action.field]: makeTracked(action.value, prov, { updatedBy: actor.name }),
          },
          auditLog: [
            ...next.auditLog,
            makeAudit(actor, 'field_change', `Updated failure.${action.field}`, {
              field: `failure.${action.field}`,
              newValue: action.value || 'null',
              provenance: prov,
            }),
          ],
        };
      }
      break;
    }

    case 'SET_PORT_SPEC': {
      const chainKey = action.end === 'A' ? 'endA' : 'endB';
      const oldPort = next[chainKey].portSpec.value;
      next = {
        ...next,
        [chainKey]: {
          ...next[chainKey],
          portSpec: makeTracked<ConnectionSpec>(action.spec, action.provenance, {
            needsConfirmation: action.needsConfirmation ?? false,
            updatedBy: actor.name,
          }),
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(
            actor,
            'field_change',
            `End ${action.end} port set to ${action.spec ? `${action.spec.standard} ${action.spec.threadSize} ${action.spec.gender}` : 'null'} (${action.provenance})`,
            {
              field: `end${action.end}.portSpec`,
              oldValue: oldPort ? `${oldPort.standard} ${oldPort.threadSize}` : 'null',
              newValue: action.spec ? `${action.spec.standard} ${action.spec.threadSize}` : 'null',
              provenance: action.provenance,
            }
          ),
        ],
      };
      break;
    }

    case 'COPY_END_A_TO_B': {
      next = {
        ...next,
        endB: {
          ...structuredClone(next.endA),
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(actor, 'field_change', 'Copied End A connection & fitting configuration to End B ("Same as End A" shortcut).', {
            field: 'endB',
            newValue: 'Same as End A',
          }),
        ],
      };
      break;
    }

    case 'SET_END_CONFIG': {
      const chainKey = action.end === 'A' ? 'endA' : 'endB';
      next = {
        ...next,
        [chainKey]: {
          ...next[chainKey],
          ...action.patch,
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(
            actor,
            'field_change',
            `Updated End ${action.end} chain configuration (${Object.keys(action.patch).join(', ')})`,
            {
              field: `end${action.end}`,
              newValue: JSON.stringify(action.patch),
            }
          ),
        ],
      };
      break;
    }

    case 'SELECT_HOSE': {
      next = {
        ...next,
        selectedHoseId: action.hoseId,
        auditLog: [
          ...next.auditLog,
          makeAudit(actor, 'field_change', `Selected hose ID: ${action.hoseId || 'none'}`, {
            field: 'selectedHoseId',
            oldValue: state.selectedHoseId || 'null',
            newValue: action.hoseId || 'null',
          }),
        ],
      };
      break;
    }

    case 'APPLY_INTAKE_EXTRACTION': {
      const ext = action.extraction;

      // Guard: AI/LLM output may NEVER set Verified/Released directly (T09)
      if (ext.readiness === 'Verified' || ext.readiness === 'Released' || ext.verified === true) {
        return {
          ...next,
          rejectedActionReason: 'Rejected: AI/LLM output cannot set Verified or Released status. Only the deterministic rules engine evaluates readiness.',
          metrics: {
            ...next.metrics,
            falseVerifiedAttemptsBlocked: next.metrics.falseVerifiedAttemptsBlocked + 1,
          },
          auditLog: [
            ...next.auditLog,
            makeAudit(
              actor,
              'ai_intake',
              'Blocked LLM attempt to assert Verified/Released readiness status.'
            ),
          ],
        };
      }

      const populated: string[] = [];
      const normalizeProv = (p: string): Provenance =>
        p === 'layline_read' ? 'layline_read' : p === 'customer_stated' ? 'customer_stated' : 'ai_inferred';

      if (ext.equipment?.value) {
        populated.push('equipment');
        next.equipment = makeTracked(ext.equipment.value, normalizeProv(ext.equipment.provenance), {
          confidence: ext.equipment.confidence,
          evidence: ext.equipment.evidence,
          needsConfirmation: true,
        });
      }
      if (ext.application?.value) {
        populated.push('application');
        next.application = makeTracked(ext.application.value, normalizeProv(ext.application.provenance), {
          confidence: ext.application.confidence,
          evidence: ext.application.evidence,
          needsConfirmation: true,
        });
      }
      if (ext.hoseFunction?.value) {
        populated.push('hoseFunction');
        next.hoseFunction = makeTracked(ext.hoseFunction.value, normalizeProv(ext.hoseFunction.provenance), {
          confidence: ext.hoseFunction.confidence,
          evidence: ext.hoseFunction.evidence,
        });
      }
      if (ext.reportedPressure?.value) {
        populated.push('reportedPressureBar');
        const barVal = toBar(ext.reportedPressure.value.value, ext.reportedPressure.value.unit);
        next.reportedPressureBar = makeTracked(barVal, 'customer_stated', {
          confidence: ext.reportedPressure.confidence,
          evidence: ext.reportedPressure.evidence,
          needsConfirmation: true,
        });
      }
      if (ext.fluid?.value) {
        populated.push('fluidType');
        next.fluidType = makeTracked(ext.fluid.value, normalizeProv(ext.fluid.provenance), {
          confidence: ext.fluid.confidence,
          evidence: ext.fluid.evidence,
          needsConfirmation: true,
        });
      }
      if (ext.tempC?.value !== null && ext.tempC?.value !== undefined) {
        populated.push('workingTempC');
        next.workingTempC = makeTracked(ext.tempC.value, normalizeProv(ext.tempC.provenance), {
          confidence: ext.tempC.confidence,
          evidence: ext.tempC.evidence,
          needsConfirmation: true,
        });
      }
      if (ext.lengthMm?.value !== null && ext.lengthMm?.value !== undefined) {
        populated.push('overallLengthMm');
        next.overallLengthMm = makeTracked(ext.lengthMm.value, normalizeProv(ext.lengthMm.provenance), {
          confidence: ext.lengthMm.confidence,
          evidence: ext.lengthMm.evidence,
          needsConfirmation: true,
        });
      }

      if (ext.endA?.value) {
        const curA = next.endA.portSpec.value;
        next.endA = {
          ...next.endA,
          portSpec: makeTracked<ConnectionSpec>(
            {
              standard: ext.endA.value.standard || curA?.standard || 'UNKNOWN',
              threadSize: ext.endA.value.threadSize || curA?.threadSize || '',
              pitchOrTpi: ext.endA.value.pitchOrTpi || curA?.pitchOrTpi || '',
              gender: ext.endA.value.gender || curA?.gender || 'unknown',
              seatAngleDeg: ext.endA.value.seatAngleDeg ?? curA?.seatAngleDeg ?? null,
              sealMethod: ext.endA.value.sealMethod || curA?.sealMethod || 'unknown',
              dashSize: ext.endA.value.dashSize ?? curA?.dashSize ?? null,
            },
            normalizeProv(ext.endA.provenance),
            { confidence: ext.endA.confidence, evidence: ext.endA.evidence, needsConfirmation: true }
          ),
        };
      }

      if (ext.endB?.value) {
        const curB = next.endB.portSpec.value;
        next.endB = {
          ...next.endB,
          portSpec: makeTracked<ConnectionSpec>(
            {
              standard: ext.endB.value.standard || curB?.standard || 'UNKNOWN',
              threadSize: ext.endB.value.threadSize || curB?.threadSize || '',
              pitchOrTpi: ext.endB.value.pitchOrTpi || curB?.pitchOrTpi || '',
              gender: ext.endB.value.gender || curB?.gender || 'unknown',
              seatAngleDeg: ext.endB.value.seatAngleDeg ?? curB?.seatAngleDeg ?? null,
              sealMethod: ext.endB.value.sealMethod || curB?.sealMethod || 'unknown',
              dashSize: ext.endB.value.dashSize ?? curB?.dashSize ?? null,
            },
            normalizeProv(ext.endB.provenance),
            { confidence: ext.endB.confidence, evidence: ext.endB.evidence, needsConfirmation: true }
          ),
        };
      }

      // Failure record: AI may ONLY set observedDamage & suspectedCause, NEVER confirmedCause
      if (ext.failure) {
        next.failure = {
          ...next.failure,
          observedDamage: ext.failure.observed
            ? makeTracked(ext.failure.observed, 'customer_stated', { needsConfirmation: true })
            : next.failure.observedDamage,
          suspectedCause: ext.failure.suspected
            ? makeTracked(ext.failure.suspected, 'ai_inferred', { needsConfirmation: true })
            : next.failure.suspectedCause,
        };
      }

      // Layline reading: everything from photo is tagged provenance = 'layline_read', needsConfirmation = true (T12)
      if (ext.layline) {
        const makeLaylineField = (entry?: { value: string | null; confidence: number }): TrackedField<string> =>
          makeTracked<string>(entry?.value ?? null, 'layline_read', {
            confidence: entry?.confidence ?? 0,
            needsConfirmation: true,
            evidence: 'layline_read, please confirm',
          });
        next.layline = {
          manufacturer: makeLaylineField(ext.layline.manufacturer),
          type: makeLaylineField(ext.layline.type),
          size: makeLaylineField(ext.layline.size),
          standard: makeLaylineField(ext.layline.standard),
          pressure: makeLaylineField(ext.layline.pressure),
          dateCode: makeLaylineField(ext.layline.dateCode),
        };
      }

      next.urgency = ext.urgency || next.urgency;
      next.missingQuestions = Array.isArray(ext.missing) ? ext.missing : [];
      next.aiPopulatedFields = Array.from(new Set([...next.aiPopulatedFields, ...populated]));
      next.metrics = {
        ...next.metrics,
        intakeStartedAt: next.metrics.intakeStartedAt || new Date().toISOString(),
        aiPopulatedFieldsCount: next.aiPopulatedFields.length,
      };
      next.auditLog = [
        ...next.auditLog,
        makeAudit(actor, 'ai_intake', `AI extracted ${populated.length} intake field(s) with provenance tags (never sets Verified).`, {
          provenance: ext.layline ? 'layline_read' : 'ai_inferred',
        }),
      ];
      break;
    }

    case 'CONFIRM_LAYLINE_FIELD': {
      if (!next.layline) return next;
      const cur = next.layline[action.key];
      next = {
        ...next,
        layline: {
          ...next.layline,
          [action.key]: {
            ...cur,
            provenance: 'layline_read',
            needsConfirmation: false,
            updatedAt: new Date().toISOString(),
            updatedBy: actor.name,
          },
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(actor, 'field_change', `Technician confirmed layline.${action.key} = ${cur.value}`, {
            field: `layline.${action.key}`,
            newValue: cur.value || 'null',
            provenance: 'layline_read',
          }),
        ],
      };
      break;
    }

    case 'SET_READINESS_ATTEMPT': {
      // Strictly impossible for UI or LLM to force Verified or Released! (T09)
      if (action.readiness === 'Verified' || action.readiness === 'Released') {
        return {
          ...next,
          rejectedActionReason: `Rejected: ${action.source.toUpperCase()} path cannot set readiness='${action.readiness}'. Only deterministic rules engine controls readiness.`,
          metrics: {
            ...next.metrics,
            falseVerifiedAttemptsBlocked: next.metrics.falseVerifiedAttemptsBlocked + 1,
          },
          auditLog: [
            ...next.auditLog,
            makeAudit(actor, 'check_change', `Blocked ${action.source} attempt to force readiness='${action.readiness}'.`),
          ],
        };
      }
      break;
    }

    case 'APPLY_SUPERVISOR_OVERRIDE': {
      // T11: Override without Approver role or typed reason -> blocked!
      if (policy.approved_combinations_only) {
        return {
          ...next,
          rejectedActionReason: 'Blocked: Policy approved_combinations_only is ON. Admin must allow supervisor override first.',
        };
      }
      if (actor.role !== 'Approver') {
        return {
          ...next,
          rejectedActionReason: `Blocked: Supervisor override requires Approver role (current role: ${actor.role}).`,
        };
      }
      if (!action.reason || action.reason.trim().length === 0) {
        return {
          ...next,
          rejectedActionReason: 'Blocked: A typed justification reason is required for supervisor override.',
        };
      }

      const ov: OverrideRecord = {
        id: `ov-${Date.now()}`,
        ruleId: action.ruleId,
        approverId: actor.id,
        approverName: actor.name,
        reason: action.reason.trim(),
        timestamp: new Date().toISOString(),
        active: true,
      };

      next = {
        ...next,
        overrides: [...next.overrides, ov],
        auditLog: [
          ...next.auditLog,
          makeAudit(actor, 'override', `Supervisor override applied on ${action.ruleId}: ${ov.reason}`, {
            field: action.ruleId,
            newValue: 'OVERRIDE_ACTIVE',
          }),
        ],
      };
      break;
    }

    case 'UPDATE_POST_BUILD': {
      next = {
        ...next,
        postBuild: {
          ...next.postBuild,
          ...action.patch,
          recordedAt: new Date().toISOString(),
          recordedBy: actor.name,
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(actor, 'field_change', `Updated post-build QA record (${Object.keys(action.patch).join(', ')})`, {
            field: 'postBuild',
            newValue: JSON.stringify(action.patch),
            provenance: 'measured',
          }),
        ],
      };
      break;
    }

    case 'RELEASE_ASSEMBLY': {
      // T10: Builder cannot release own job; requires Approver role and Verified state
      if (actor.role !== 'Approver') {
        return {
          ...next,
          rejectedActionReason: `Blocked: Release sign-off requires Approver role (current role: ${actor.role}).`,
        };
      }
      if (actor.id === next.builderId) {
        return {
          ...next,
          rejectedActionReason: 'Blocked: Builder cannot release their own job (Approver must be a different user).',
        };
      }

      const preEval = evaluateAssemblyRules(next, dataLayer, policy, actor.role);
      if (preEval.readiness !== 'Verified') {
        return {
          ...next,
          rejectedActionReason: `Blocked: Assembly readiness is '${preEval.readiness}'. All hard checks must Pass with verified provenance before Release.`,
        };
      }

      const noMissingAtRelease =
        next.equipment.value !== null &&
        next.fluidType.value !== null &&
        next.workingTempC.value !== null &&
        next.reliefValveBar.value !== null &&
        next.overallLengthMm.value !== null;

      next = {
        ...next,
        approverId: actor.id,
        approverName: actor.name,
        releasedAt: new Date().toISOString(),
        metrics: {
          ...next.metrics,
          buildSheetGeneratedAt: next.metrics.buildSheetGeneratedAt || new Date().toISOString(),
          completedJobsCount: next.metrics.completedJobsCount + 1,
          firstPassCorrectCount:
            next.overrides.length === 0
              ? next.metrics.firstPassCorrectCount + 1
              : next.metrics.firstPassCorrectCount,
          noMissingFieldsAtReleaseCount: noMissingAtRelease
            ? next.metrics.noMissingFieldsAtReleaseCount + 1
            : next.metrics.noMissingFieldsAtReleaseCount,
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(actor, 'release', `Assembly released by Approver ${actor.name} (Builder: ${next.builderName}).`),
        ],
      };
      break;
    }

    case 'LOG_EXPORT': {
      const currentEval = evaluateAssemblyRules(next, dataLayer, policy, actor.role);
      next = {
        ...next,
        metrics: {
          ...next.metrics,
          buildSheetGeneratedAt:
            action.format === 'BUILD_SHEET'
              ? next.metrics.buildSheetGeneratedAt || new Date().toISOString()
              : next.metrics.buildSheetGeneratedAt,
        },
        auditLog: [
          ...next.auditLog,
          makeAudit(
            actor,
            'export',
            `Exported ${action.format} with readiness=${currentEval.readiness} (Pass ${currentEval.counts.pass}, Pending ${currentEval.counts.pending}, Fail ${currentEval.counts.fail}).`
          ),
        ],
      };
      return next;
    }

    case 'RESET_WORKBENCH': {
      next = createInitialAssemblyState(action.builder);
      break;
    }

    case 'RECOMPUTE':
      break;
  }

  return finalizeWithRules(next, dataLayer, policy, actor);
}

export function saveDraftAssemblyState(state: DesignerAssemblyState): void {
  if (typeof window === 'undefined') return;
  try {
    // Strip large preview data URLs if any so localStorage never overflows
    const slim = { ...state, intakeAttachmentPreviewUrl: null };
    window.localStorage.setItem(DRAFT_ASSEMBLY_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // ignore storage quota error
  }
}

export function loadDraftAssemblyState(
  fallbackBuilder: DesignerUserIdentity
): DesignerAssemblyState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_ASSEMBLY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DesignerAssemblyState;
    if (!parsed || !parsed.assemblyId || !parsed.endA || !parsed.endB) return null;
    return parsed;
  } catch {
    return createInitialAssemblyState(fallbackBuilder);
  }
}
