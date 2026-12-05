import {
  AiParsedRequirementsResponse,
  ComponentGeometryAngle,
  ConnectionGender,
  CustomerDesignRequirements,
  EndRequirementSpec,
  FittingStandardId,
  HydraulicMedium,
  LengthUnit,
  PressureUnit,
  ThreadStandardKey,
} from '../../types/designer';
import { standardIdToDefaults } from '../../data/designerTechnicalDb';

const STANDARD_DASH_MAP: Array<{ regex: RegExp; dash: string }> = [
  { regex: /(?:^|[\s,(])-?04\b|\b1\/4\s*(?:inch|in|")/i, dash: '-04' },
  { regex: /(?:^|[\s,(])-?06\b|\b3\/8\s*(?:inch|in|")/i, dash: '-06' },
  { regex: /(?:^|[\s,(])-?08\b|\b1\/2\s*(?:inch|in|")/i, dash: '-08' },
  { regex: /(?:^|[\s,(])-?10\b|\b5\/8\s*(?:inch|in|")/i, dash: '-10' },
  { regex: /(?:^|[\s,(])-?12\b|\b3\/4\s*(?:inch|in|")/i, dash: '-12' },
  { regex: /(?:^|[\s,(])-?16\b|\b1\s*(?:inch|in|")/i, dash: '-16' },
  { regex: /(?:^|[\s,(])-?20\b|\b1[- ]?1\/4\s*(?:inch|in|")/i, dash: '-20' },
  { regex: /(?:^|[\s,(])-?24\b|\b1[- ]?1\/2\s*(?:inch|in|")/i, dash: '-24' },
  { regex: /(?:^|[\s,(])-?32\b|\b2\s*(?:inch|in|")/i, dash: '-32' },
];

export function normalizeDashSize(raw?: string): string {
  if (!raw) return '-12';
  const trimmed = raw.trim();
  const dashMatch = trimmed.match(/-?(\d{1,2})\b/);
  if (dashMatch) {
    return `-${dashMatch[1].padStart(2, '0')}`;
  }
  for (const entry of STANDARD_DASH_MAP) {
    if (entry.regex.test(trimmed)) return entry.dash;
  }
  return '-12';
}

export function extractDashTokens(text: string): string[] {
  const matches: string[] = [];
  const dashPattern = /(?:^|[\s,(:])-(\d{1,2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = dashPattern.exec(text)) !== null) {
    matches.push(`-${m[1].padStart(2, '0')}`);
  }
  return matches;
}

function detectStandardFromSegment(segment: string): {
  standard: FittingStandardId;
  threadStandard: ThreadStandardKey;
  ambiguousReason?: string;
} {
  const upper = segment.toUpperCase();

  // Explicitly ambiguous "BSP or NPT"
  if (/\bBSP\s*(?:OR|\/)\s*NPT\b/i.test(segment)) {
    return {
      standard: 'UNSPECIFIED',
      threadStandard: 'UNSPECIFIED',
      ambiguousReason:
        'Ambiguous pipe thread ("BSP or NPT"). Confirm BSPP parallel (G), BSPT tapered (R), or NPT tapered (ASME B1.20.1) — BSP and NPT are never interchangeable.',
    };
  }

  if (/\bORFS\b|O-RING\s*FACE|FLAT\s*FACE/i.test(upper)) {
    return { standard: 'SAE_ORFS', threadStandard: 'SAE_ORFS' };
  }
  if (/\bORB\b|O-RING\s*BOSS|SAE\s*BOSS/i.test(upper)) {
    return { standard: 'SAE_ORB', threadStandard: 'SAE_ORB' };
  }
  if (/\bJIC\b|37\s*(?:DEG|°)/i.test(upper)) {
    return { standard: 'JIC_37', threadStandard: 'JIC_37' };
  }
  if (/\bBSPP\b|G\s*\d|PARALLEL\s*BSP/i.test(upper)) {
    return { standard: 'BSPP', threadStandard: 'BSPP' };
  }
  if (/\bBSPT\b|R\s*\d|TAPER\w*\s*BSP/i.test(upper)) {
    return { standard: 'BSPT', threadStandard: 'BSPT' };
  }
  if (/\bBSP\b/i.test(upper)) {
    return {
      standard: 'BSPP',
      threadStandard: 'UNSPECIFIED',
      ambiguousReason:
        'Generic "BSP" specified without Parallel (BSPP) vs Tapered (BSPT). Verify whether sealing uses a 60° cone/Dowty washer (BSPP) or 1:16 tapered thread (BSPT).',
    };
  }
  if (/\bNPTF?\b/i.test(upper)) {
    return { standard: 'NPT', threadStandard: 'NPT' };
  }
  if (/\bMET[MF](?:45|90)?-?\d{2}-?S|\bDKOS\b|DIN\s*24\s*HEAVY|HEAVY\s*DIN|\b\d{2}S\b/i.test(upper)) {
    return { standard: 'DIN_24_HEAVY', threadStandard: 'DIN_24_HEAVY' };
  }
  if (/\bMET[MF](?:45|90)?-?\d{2}-?L|\bDKOL\b|DIN\s*24\s*LIGHT|LIGHT\s*DIN|\b\d{2}L\b/i.test(upper)) {
    return { standard: 'DIN_24_LIGHT', threadStandard: 'DIN_24_LIGHT' };
  }
  if (/\bMET[MF]\b|\bDIN\b|METRIC\s*24/i.test(upper)) {
    return {
      standard: 'DIN_24_HEAVY',
      threadStandard: 'UNSPECIFIED',
      ambiguousReason:
        'DIN 24° (METM/METF) specified without Light (L) vs Heavy (S) series. Verify tube OD, wall thickness, and M-thread overlap (e.g. 15L M22×1.5 vs 16S M24×1.5).',
    };
  }
  if (/\bISO\s*6149\b|METRIC\s*STRAIGHT/i.test(upper)) {
    return { standard: 'METRIC_STRAIGHT', threadStandard: 'METRIC_STRAIGHT' };
  }
  if (/CODE\s*62|\bC62\b|6000\s*PSI\s*FLANGE|\bCAT\s*FLANGE/i.test(upper)) {
    return { standard: 'SAE_FLANGE_62', threadStandard: 'SAE_FLANGE_62' };
  }
  if (/CODE\s*61|\bC61\b|3000\s*PSI\s*FLANGE|SAE\s*FLANGE/i.test(upper)) {
    return { standard: 'SAE_FLANGE_61', threadStandard: 'SAE_FLANGE_61' };
  }
  if (/\bKOMATSU\b|\bJIS\b|\bKOM[FM]?\d{2,4}/i.test(upper)) {
    return { standard: 'KOMATSU_30', threadStandard: 'KOMATSU_30' };
  }
  if (/\bBANJO\b/i.test(upper)) {
    return { standard: 'BANJO', threadStandard: 'BANJO_BSP' };
  }
  if (/QUICK\s*COUP|ISO\s*16028|FLAT\s*FACE\s*COUP/i.test(upper)) {
    return { standard: 'QUICK_COUPLING', threadStandard: 'QUICK_COUPLING_FLAT_FACE' };
  }
  if (/BLOCK|MANIFOLD|PORT|VALVE|CYLINDER/i.test(upper)) {
    return {
      standard: 'UNSPECIFIED',
      threadStandard: 'UNSPECIFIED',
      ambiguousReason:
        'Hydraulic block/manifold port standard is unspecified. A JIC hose end cannot connect directly to an unidentified block port — verify whether the block port is SAE ORB, JIC Male, BSPP, NPT, Metric ISO 6149, or SAE Flange.',
    };
  }
  return { standard: 'UNSPECIFIED', threadStandard: 'UNSPECIFIED' };
}

function detectGenderFromSegment(segment: string): ConnectionGender {
  if (/\b(METF|BSPF|JICF|ORFSF|KOMF|DKOL|DKOS|FJX)\b|\bFEMALE\b|\bSWIVEL\b|\bF\b/i.test(segment)) return 'FEMALE';
  if (/\b(METM|BSPM|JICM|ORFSM|NPTM|KOMM)\b|\bMALE\b|\bSTUD\b|\bMJ\b|\bMP\b/i.test(segment)) return 'MALE';
  if (/\bFLANGE\b/i.test(segment)) return 'FLANGE_HEAD';
  return 'UNSPECIFIED';
}

function detectGeometryFromSegment(segment: string): ComponentGeometryAngle {
  if (/\b90\s*(?:DEG|°)?\b/i.test(segment)) return '90°';
  if (/\b45\s*(?:DEG|°)?\b/i.test(segment)) return '45°';
  if (/\bTEE\b/i.test(segment)) return 'Tee';
  if (/\bCROSS\b/i.test(segment)) return 'Cross';
  if (/\bBULKHEAD\b/i.test(segment)) return 'Bulkhead';
  if (/\bBANJO\b/i.test(segment)) return 'Banjo';
  if (/\bREDUC|ENLARG/i.test(segment)) return 'Reducer';
  return 'Straight';
}

function detectMediumFromText(text: string): HydraulicMedium {
  const lower = text.toLowerCase();
  if (lower.includes('water-glycol') || lower.includes('water glycol') || lower.includes('hfc')) {
    return 'WATER_GLYCOL';
  }
  if (lower.includes('phosphate ester')) return 'PHOSPHATE_ESTER';
  if (lower.includes('synthetic')) return 'SYNTHETIC_ESTER';
  if (lower.includes('diesel') || lower.includes('fuel')) return 'DIESEL_FUEL';
  if (lower.includes('emulsion')) return 'WATER_EMULSION';
  if (lower.includes('compressed air') || /\bair\b/.test(lower)) return 'COMPRESSED_AIR';
  return 'HYDRAULIC_OIL';
}

export function parsePlainLanguageRequirements(
  inputText: string,
  base?: Partial<CustomerDesignRequirements>
): AiParsedRequirementsResponse {
  const text = inputText.trim();
  const clarificationQuestions: string[] = [];

  // Extract operating pressure
  let operatingPressure: number | undefined = base?.operatingPressure;
  let pressureUnit: PressureUnit = base?.pressureUnit || 'PSI';
  const psiMatch = text.match(/(\d[\d,]*)\s*PSI\b/i);
  const barMatch = text.match(/(\d[\d,]*)\s*BAR\b/i);
  if (psiMatch) {
    operatingPressure = Number(psiMatch[1].replace(/,/g, ''));
    pressureUnit = 'PSI';
  } else if (barMatch) {
    operatingPressure = Number(barMatch[1].replace(/,/g, ''));
    pressureUnit = 'BAR';
  }

  // Extract surge / spike pressure
  let maxSpikePressure: number | null = base?.maxSpikePressure ?? null;
  const spikeMatch = text.match(/(?:SPIKE|SURGE|PEAK)\s*(?:TO|OF|AT|:)?\s*(\d[\d,]*)\s*(?:PSI|BAR)?/i);
  if (spikeMatch) {
    maxSpikePressure = Number(spikeMatch[1].replace(/,/g, ''));
  }

  // Extract hose length
  let hoseLengthValue: number | undefined = base?.hoseLengthValue;
  let hoseLengthUnit: LengthUnit = base?.hoseLengthUnit || 'M';
  const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:metres|meters|meter|metre|m)\b/i);
  const mmMatch = text.match(/(\d+(?:\.\d+)?)\s*mm\b/i);
  const ftMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:feet|foot|ft)\b/i);
  const inMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:inches|inch|in)\b/i);
  if (mmMatch) {
    hoseLengthValue = Number(mmMatch[1]);
    hoseLengthUnit = 'MM';
  } else if (mMatch) {
    hoseLengthValue = Number(mMatch[1]);
    hoseLengthUnit = 'M';
  } else if (ftMatch) {
    hoseLengthValue = Number(ftMatch[1]);
    hoseLengthUnit = 'FT';
  } else if (inMatch) {
    hoseLengthValue = Number(inMatch[1]);
    hoseLengthUnit = 'IN';
  }

  // Extract quantity
  let quantity = base?.quantity ?? 1;
  const qtyMatch = text.match(/(?:qty|quantity|x)\s*[:=]?\s*(\d+)/i);
  if (qtyMatch) quantity = Math.max(1, Number(qtyMatch[1]));

  const hydraulicMedium = detectMediumFromText(text);

  // Split End A vs End B clauses intelligently
  let segA = text;
  let segB = '';

  const explicitEndSplit = text.match(/End\s*A\s*[:\-]?\s*(.+?)(?:[,;.]|\band\b)?\s*End\s*B\s*[:\-]?\s*(.+)/i);
  const connectingToSplit = text.match(/(.+?)\s+(?:connecting\s+to|to\s+(?:a\s+)?(?:hydraulic\s+)?block|->)\s+(.+)/i);
  const reducerSplit = text.match(/(.+?)(?:,|;|\band\b)\s*(?:intermediate\s+connection|reducer|socket).*?(?:to\s+(-\d{1,2}))?(?:,|;|\band\b)\s*(?:final\s+connection|adapter)?\s*(.+)/i);

  if (explicitEndSplit) {
    segA = explicitEndSplit[1].trim();
    segB = explicitEndSplit[2].trim();
  } else if (connectingToSplit) {
    segA = connectingToSplit[1].trim();
    segB = connectingToSplit[2].trim();
  } else if (reducerSplit) {
    segA = reducerSplit[1].trim();
    segB = reducerSplit[3].trim();
  }

  const dashesA = extractDashTokens(segA);
  const dashesB = extractDashTokens(segB);
  const allDashes = extractDashTokens(text);

  const detectedA = detectStandardFromSegment(segA);
  const detectedB = segB ? detectStandardFromSegment(segB) : detectedA;

  if (detectedA.ambiguousReason) clarificationQuestions.push(`End A: ${detectedA.ambiguousReason}`);
  if (detectedB.ambiguousReason) clarificationQuestions.push(`End B / Port: ${detectedB.ambiguousReason}`);

  const dashA = dashesA[0] || allDashes[0] || '-12';
  const dashB = dashesB[dashesB.length - 1] || (allDashes.length > 1 ? allDashes[allDashes.length - 1] : dashA);

  const genderA = detectGenderFromSegment(segA);
  const genderB = segB ? detectGenderFromSegment(segB) : genderA;

  const geoA = detectGeometryFromSegment(segA);
  const geoB = segB ? detectGeometryFromSegment(segB) : 'Straight';

  const endA: Partial<EndRequirementSpec> = {
    standard: detectedA.standard,
    threadStandard: detectedA.threadStandard,
    gender: genderA === 'UNSPECIFIED' && detectedA.threadStandard !== 'UNSPECIFIED' ? 'FEMALE' : genderA,
    dashSize: dashA,
    geometry: geoA,
    portOrMatingDetail: segA,
    portConfirmed: detectedA.threadStandard !== 'UNSPECIFIED',
  };

  const endB: Partial<EndRequirementSpec> = {
    standard: detectedB.standard,
    threadStandard: detectedB.threadStandard,
    gender:
      genderB === 'UNSPECIFIED'
        ? /block|port|manifold/i.test(segB)
          ? 'FEMALE'
          : detectedB.threadStandard !== 'UNSPECIFIED'
            ? 'FEMALE'
            : 'UNSPECIFIED'
        : genderB,
    dashSize: dashB,
    geometry: geoB,
    portOrMatingDetail: segB || segA,
    portConfirmed: detectedB.threadStandard !== 'UNSPECIFIED' && !/block/i.test(segB),
    adapterRequiredNote:
      dashA !== dashB || detectedA.threadStandard !== detectedB.threadStandard
        ? `Chain transition from ${dashA} (${detectedA.threadStandard}) to ${dashB} (${detectedB.threadStandard})`
        : '',
  };

  // Detect reducer / NPT-JIC intent explicitly (Example 2 pattern)
  if (/\breducer\b/i.test(text) && /\bNPT\s*\/\s*JIC\b|\bNPT\s+to\s+JIC\b/i.test(text)) {
    endB.standard = 'JIC_37';
    endB.threadStandard = 'JIC_37';
    endB.gender = 'FEMALE';
    endB.portConfirmed = true;
    endB.adapterRequiredNote = `Step reducer ${dashA} -> ${dashB} + NPT-to-JIC adapter chain`;
  }

  // Flag high pressure with unspecified hose dash
  const effPsi = pressureUnit === 'BAR' && operatingPressure ? operatingPressure * 14.5038 : operatingPressure || 0;
  if (effPsi >= 4500 && dashA !== dashB) {
    clarificationQuestions.push(
      `Confirm required hose bore size (${dashA} vs ${dashB}): at ${operatingPressure} ${pressureUnit}, multi-spiral EN 856 4SP/4SH or SAE 100R13/R15 is required (2-wire braid R2AT -12/-16 is under-rated).`
    );
  }

  const preferredHoseDash =
    allDashes.includes('-10') && /reducer.*-10/i.test(text)
      ? '-10'
      : dashA === '-16' && dashB === '-12'
        ? '-12'
        : dashA;

  const summaryParts = [
    `End A: ${endA.geometry} ${endA.threadStandard} ${endA.gender} ${endA.dashSize}`,
    `End B: ${endB.geometry} ${endB.threadStandard} ${endB.gender} ${endB.dashSize}`,
    operatingPressure ? `${operatingPressure} ${pressureUnit}` : null,
    hoseLengthValue ? `Length ${hoseLengthValue} ${hoseLengthUnit}` : null,
    `Medium: ${hydraulicMedium.replace(/_/g, ' ')}`,
  ].filter(Boolean);

  return {
    hydraulicMedium,
    operatingPressure,
    pressureUnit,
    maxSpikePressure,
    hoseLengthValue,
    hoseLengthUnit,
    preferredHoseDash,
    quantity,
    endA,
    endB,
    clarificationQuestions: Array.from(new Set(clarificationQuestions)),
    engineeringSummary: summaryParts.join(' · '),
    confidence: clarificationQuestions.length > 0 ? 'MEDIUM' : 'HIGH',
  };
}

export function assessPortClarifications(req: CustomerDesignRequirements): string[] {
  const questions: string[] = [];

  if (!req.endA.portConfirmed || req.endA.threadStandard === 'UNSPECIFIED') {
    questions.push(
      `End A (${req.endA.dashSize}): Connection standard is unconfirmed (${req.endA.portOrMatingDetail || 'unspecified'}). Verify thread pitch gauge, male OD caliper reading, and sealing seat angle (37° cone vs 0° ORFS vs 60° BSPP cone vs taper) before assembly fabrication.`
    );
  }

  if (!req.endB.portConfirmed || req.endB.threadStandard === 'UNSPECIFIED') {
    questions.push(
      `End B / Mating Port (${req.endB.dashSize}): Port thread & sealing geometry not confirmed (${req.endB.portOrMatingDetail || 'unspecified'}). Confirm whether port is SAE ORB (1-1/16-12 w/ O-ring), JIC 37° male, BSPP, NPTF, DIN 24° L/S, or SAE Flange Code 61/62.`
    );
  }

  if (req.endA.standard === 'BSPP' && !/BSPP|G\s*\d|60/i.test(req.endA.portOrMatingDetail || 'BSPP')) {
    questions.push('End A BSP: Verify whether fitting requires BSPP parallel (60° seat / Dowty) or BSPT tapered.');
  }

  if (req.endA.dashSize !== req.endB.dashSize && !req.endB.adapterRequiredNote) {
    questions.push(
      `Size mismatch detected (${req.endA.dashSize} to ${req.endB.dashSize}). Confirm whether bore steps down at hose end jump-size fitting or via inline reducer/adapter.`
    );
  }

  if (!req.operatingPressure || req.operatingPressure <= 0) {
    questions.push('Specify maximum system operating pressure (PSI or Bar) to validate hose reinforcement class.');
  }

  return Array.from(new Set(questions));
}

export function applyStandardSelectionToEnd(
  current: EndRequirementSpec,
  standardId: FittingStandardId
): EndRequirementSpec {
  const { threadStandard, geometry } = standardIdToDefaults(standardId);
  const nextGeometry =
    standardId === 'ELBOW_45' || standardId === 'ELBOW_90' || standardId === 'TEE_CROSS' || standardId === 'BULKHEAD' || standardId === 'BANJO' || standardId === 'REDUCER_ENLARGER'
      ? geometry
      : current.geometry;

  return {
    ...current,
    standard: standardId,
    threadStandard:
      standardId === 'ADAPTER_STRAIGHT' || standardId === 'ELBOW_45' || standardId === 'ELBOW_90' || standardId === 'TEE_CROSS' || standardId === 'BULKHEAD'
        ? current.threadStandard === 'UNSPECIFIED'
          ? 'JIC_37'
          : current.threadStandard
        : threadStandard,
    geometry: nextGeometry,
    portConfirmed: threadStandard !== 'UNSPECIFIED',
  };
}
