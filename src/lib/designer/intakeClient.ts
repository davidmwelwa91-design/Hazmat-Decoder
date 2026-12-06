import { auth } from '../firebase';
import { ConnectionSpec, IntakeExtraction, IntakeField } from '../../types/designer';

export interface IntakeInterpretRequest {
  description: string;
  noSampleAvailable?: boolean;
  attachment?: {
    mimeType: string;
    base64Data: string;
    kind: 'hose' | 'fitting' | 'layline';
  } | null;
}

function emptyField<T>(provenance: IntakeField<T>['provenance'] = 'ai_inferred'): IntakeField<T> {
  return {
    value: null,
    confidence: 0,
    evidence: 'Not stated in intake input',
    provenance,
  };
}

export function isValidIntakeExtraction(raw: unknown): raw is IntakeExtraction {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  const reqKeys = [
    'equipment',
    'application',
    'hoseFunction',
    'reportedPressure',
    'hoseSize',
    'endA',
    'endB',
    'fluid',
    'tempC',
    'lengthMm',
  ];
  for (const k of reqKeys) {
    const f = obj[k] as Record<string, unknown> | undefined;
    if (!f || typeof f !== 'object' || !('value' in f) || typeof f.confidence !== 'number' || typeof f.evidence !== 'string') {
      return false;
    }
  }
  if (!obj.failure || typeof obj.failure !== 'object') return false;
  if (!Array.isArray(obj.missing)) return false;
  return true;
}

export function deterministicFallbackIntakeParse(description: string): IntakeExtraction {
  const text = description.trim();
  const lower = text.toLowerCase();

  // Pressure detection (never fabricates if missing)
  let reportedPressure: IntakeField<{ value: number; unit: 'bar' | 'psi' | 'MPa' }> = emptyField('customer_stated');
  const pMatch = text.match(/(\d[\d,]*\.?\d*)\s*(psi|bar|mpa)\b/i);
  if (pMatch) {
    const num = Number(pMatch[1].replace(/,/g, ''));
    const rawUnit = pMatch[2].toLowerCase();
    const unit: 'bar' | 'psi' | 'MPa' = rawUnit === 'mpa' ? 'MPa' : rawUnit === 'bar' ? 'bar' : 'psi';
    if (Number.isFinite(num) && num > 0) {
      reportedPressure = {
        value: { value: num, unit },
        confidence: 0.92,
        evidence: pMatch[0],
        provenance: 'customer_stated',
      };
    }
  }

  // Dash size
  let hoseSize: IntakeField<string> = emptyField('customer_stated');
  const dashMatch = text.match(/-0?4|-0?6|-0?8|-10|-12|-16|-20|-24|-32/);
  if (dashMatch) {
    hoseSize = {
      value: dashMatch[0].length === 2 ? `-${dashMatch[0].slice(1).padStart(2, '0')}` : dashMatch[0],
      confidence: 0.9,
      evidence: dashMatch[0],
      provenance: 'customer_stated',
    };
  }

  // Length
  let lengthMm: IntakeField<number> = emptyField('customer_stated');
  const lenMatch = text.match(/(\d+(?:\.\d+)?)\s*(mm|m|meter|metre|meters|metres)\b/i);
  if (lenMatch) {
    const val = Number(lenMatch[1]);
    const unit = lenMatch[2].toLowerCase();
    if (Number.isFinite(val) && val > 0) {
      lengthMm = {
        value: unit === 'mm' ? Math.round(val) : Math.round(val * 1000),
        confidence: 0.88,
        evidence: lenMatch[0],
        provenance: 'customer_stated',
      };
    }
  }

  // Temperature
  let tempC: IntakeField<number> = emptyField('customer_stated');
  const tempMatch = text.match(/(-?\d+)\s*°?\s*c\b/i);
  if (tempMatch) {
    tempC = {
      value: Number(tempMatch[1]),
      confidence: 0.88,
      evidence: tempMatch[0],
      provenance: 'customer_stated',
    };
  }

  // Fluid
  let fluid: IntakeField<string> = emptyField('customer_stated');
  if (/hydraulic\s*oil|mineral\s*oil|iso\s*vg/i.test(lower)) {
    fluid = { value: 'hydraulic_oil', confidence: 0.85, evidence: 'hydraulic/mineral oil mentioned', provenance: 'customer_stated' };
  } else if (/water\s*glycol/i.test(lower)) {
    fluid = { value: 'water_glycol', confidence: 0.85, evidence: 'water glycol mentioned', provenance: 'customer_stated' };
  }

  // Failure observed/suspected (never confirmed)
  const observedParts: string[] = [];
  let suspected: string | null = null;
  if (/ruptur|burst|blow|blown|leak|weep|split|chaf|abrad|rub/i.test(lower)) {
    observedParts.push(text.slice(0, 120));
    if (/abrad|rub|chaf/i.test(lower)) suspected = 'External abrasion / chafing against structure';
    else if (/heat|exhaust|burn|char/i.test(lower)) suspected = 'Thermal exposure / heat aging';
    else if (/kink|bend/i.test(lower)) suspected = 'Excessive bending / kink radius violation';
    else if (/spike|hammer|breaker|impulse/i.test(lower)) suspected = 'Pressure spikes / high impulse fatigue';
    else suspected = 'Pressure/fatigue failure — requires physical inspection';
  }

  const endHint = (keyword: string): IntakeField<Partial<ConnectionSpec>> => {
    if (/\bbsp\b/i.test(lower) && !/bspp|bspt/i.test(lower)) {
      return {
        value: { standard: 'UNKNOWN', gender: 'unknown' },
        confidence: 0.5,
        evidence: 'BSP stated without BSPP vs BSPT distinction',
        provenance: 'customer_stated',
      };
    }
    if (/\bjic\b/i.test(keyword)) {
      return {
        value: {
          standard: 'JIC',
          gender: /male/i.test(lower) && !/female/i.test(lower) ? 'male' : 'female',
          sealMethod: 'flare',
          seatAngleDeg: 37,
          dashSize: hoseSize.value ? parseInt(hoseSize.value.replace('-', ''), 10) : null,
        },
        confidence: 0.78,
        evidence: 'JIC mentioned in description',
        provenance: 'ai_inferred',
      };
    }
    return emptyField('ai_inferred');
  };

  const missing: IntakeExtraction['missing'] = [];
  if (!reportedPressure.value) {
    missing.push({ field: 'reliefValveBar', question: 'What is the system relief valve setting and expected peak surge?', blocks: ['R-PRS-02'] });
  }
  if (!fluid.value) {
    missing.push({ field: 'fluidType', question: 'What hydraulic fluid is in the system?', blocks: ['R-FLD-01'] });
  }
  if (tempC.value === null) {
    missing.push({ field: 'workingTempC', question: 'What is the operating/ambient temperature (°C)?', blocks: ['R-TMP-01', 'R-PRS-03'] });
  }
  if (!lengthMm.value) {
    missing.push({ field: 'overallLengthMm', question: 'What is the measured overall assembly length (mm)?', blocks: ['R-GEO-02'] });
  }
  missing.unshift({
    field: 'endA',
    question: 'Confirm End A & End B port standards, pitch/TPI, gender, and seat angle with gauge.',
    blocks: ['R-INT-01', 'R-INT-03'],
  });

  return {
    equipment: /excavator|loader|truck|crusher|drill|cat\b|komatsu/i.test(lower)
      ? { value: text.slice(0, 60), confidence: 0.7, evidence: text.slice(0, 60), provenance: 'customer_stated' }
      : emptyField('customer_stated'),
    application: /cylinder|swing|pump|valve|breaker|boom|lift/i.test(lower)
      ? { value: text.slice(0, 60), confidence: 0.7, evidence: text.slice(0, 60), provenance: 'customer_stated' }
      : emptyField('customer_stated'),
    hoseFunction: emptyField('ai_inferred'),
    reportedPressure,
    hoseSize,
    endA: endHint(lower),
    endB: endHint(lower),
    fluid,
    tempC,
    lengthMm,
    failure: {
      observed: observedParts.length > 0 ? observedParts.join('; ') : null,
      suspected,
    },
    layline: null,
    urgency: /burst|ruptur|down|breakdown|urgent|leak/i.test(lower) ? 'breakdown' : 'unknown',
    missing,
  };
}

export async function interpretIntakeViaGemini(
  req: IntakeInterpretRequest
): Promise<{ extraction: IntakeExtraction; source: 'gemini' | 'offline_parser'; warning?: string }> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    return {
      extraction: deterministicFallbackIntakeParse(req.description),
      source: 'offline_parser',
      warning: 'Offline / unauthenticated session: ran local structured parser only (no LLM call).',
    };
  }

  try {
    const res = await fetch('/api/designer-interpret', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(req),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    if (!isValidIntakeExtraction(data)) {
      throw new Error('Response failed IntakeExtraction client validation.');
    }
    return { extraction: data, source: 'gemini' };
  } catch (err) {
    return {
      extraction: deterministicFallbackIntakeParse(req.description),
      source: 'offline_parser',
      warning: `Gemini intake unavailable (${err instanceof Error ? err.message : 'network error'}); used offline structured parser.`,
    };
  }
}
