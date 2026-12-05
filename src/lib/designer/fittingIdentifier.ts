import {
  AbrasionEnvironment,
  AiParsedRequirementsResponse,
  ComponentGeometryAngle,
  ConnectionGender,
  CustomerDesignRequirements,
  EndRequirementSpec,
  FailureAnalysisFinding,
  FailureAnalysisReport,
  FittingStandardId,
  HydraulicMedium,
  LengthUnit,
  MissingCriticalField,
  PressureUnit,
  RecommendedAccessorySpec,
  ThreadStandardKey,
} from '../../types/designer';
import { standardIdToDefaults } from '../../data/designerTechnicalDb';

const STANDARD_DASH_MAP: Array<{ regex: RegExp; dash: string }> = [
  { regex: /(?:^|[\s,(])-(?:0?4)\b|\b1\/4\s*(?:inch|inches|in|")/i, dash: '-04' },
  { regex: /(?:^|[\s,(])-(?:0?6)\b|\b3\/8\s*(?:inch|inches|in|")/i, dash: '-06' },
  { regex: /(?:^|[\s,(])-(?:0?8)\b|\b1\/2\s*(?:inch|inches|in|")/i, dash: '-08' },
  { regex: /(?:^|[\s,(])-10\b|\b5\/8\s*(?:inch|inches|in|")/i, dash: '-10' },
  { regex: /(?:^|[\s,(])-12\b|\b3\/4\s*(?:inch|inches|in|")/i, dash: '-12' },
  { regex: /(?:^|[\s,(])-16\b|(?<![\/.])\b1\s*(?:inch|inches|in|")/i, dash: '-16' },
  { regex: /(?:^|[\s,(])-20\b|\b1[- ]?1\/4\s*(?:inch|inches|in|")/i, dash: '-20' },
  { regex: /(?:^|[\s,(])-24\b|\b1[- ]?1\/2\s*(?:inch|inches|in|")/i, dash: '-24' },
  { regex: /(?:^|[\s,(])-32\b|(?<![\/.])\b2\s*(?:inch|inches|in|")/i, dash: '-32' },
];

const FRACTIONAL_INCH_MAP: Array<{ regex: RegExp; dash: string }> = [
  { regex: /\b1[- ]?1\/4\s*(?:inch|inches|in|")?/i, dash: '-20' },
  { regex: /\b1[- ]?1\/2\s*(?:inch|inches|in|")?/i, dash: '-24' },
  { regex: /(?<![-0-9\/.])1\/4\s*(?:inch|inches|in|")?/i, dash: '-04' },
  { regex: /(?<![-0-9\/.])3\/8\s*(?:inch|inches|in|")?/i, dash: '-06' },
  { regex: /(?<![-0-9\/.])1\/2\s*(?:inch|inches|in|")?/i, dash: '-08' },
  { regex: /(?<![-0-9\/.])5\/8\s*(?:inch|inches|in|")?/i, dash: '-10' },
  { regex: /(?<![-0-9\/.])3\/4\s*(?:inch|inches|in|")?/i, dash: '-12' },
  { regex: /(?<![-0-9\/.])1\s*(?:inch|inches|in|")/i, dash: '-16' },
  { regex: /(?<![-0-9\/.])2\s*(?:inch|inches|in|")/i, dash: '-32' },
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

function extractFractionalDashTokens(text: string): string[] {
  const found: string[] = [];
  for (const entry of FRACTIONAL_INCH_MAP) {
    if (entry.regex.test(text) && !found.includes(entry.dash)) {
      found.push(entry.dash);
    }
  }
  return found;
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
  if (/\bBSPP\b|\bG\s*\d|PARALLEL\s*BSP/i.test(upper)) {
    return { standard: 'BSPP', threadStandard: 'BSPP' };
  }
  if (/\bBSPT\b|\bR\s*\d|TAPER\w*\s*BSP/i.test(upper)) {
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
  if (/\b90\s*(?:DEG|°|-degree)?\b/i.test(segment)) return '90°';
  if (/\b45\s*(?:DEG|°|-degree)?\b/i.test(segment)) return '45°';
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

function detectMachineModelFromText(text: string): string | undefined {
  const oemMatch = text.match(
    /\b(?:CAT|Caterpillar|Komatsu|Hitachi|Volvo|Bell|Sandvik|Epiroc|Atlas\s+Copco|Liebherr|JCB|Metso|Doosan|John\s+Deere)\s+[A-Z0-9][A-Z0-9-]{1,12}(?:\s+(?:Excavator|Shovel|Haul\s+Truck|Loader|Drill|Crusher|Dozer))?/i
  );
  if (oemMatch) return oemMatch[0].trim();

  const genericMatch = text.match(
    /\b(?:excavator|haul\s+truck|wheel\s+loader|loader|blast\s+hole\s+drill|drill\s+rig|primary\s+crusher|rock\s+breaker|bucket\s+truck|cherry\s+picker|aerial\s+lift|hydraulic\s+power\s+unit|power\s+pack)\b/i
  );
  if (genericMatch) return genericMatch[0].trim();
  return undefined;
}

function detectApplicationLocationFromText(text: string): string | undefined {
  const circuitMatch = text.match(
    /\b(?:boom\s+cylinder|lift\s+cylinder|tilt\s+cylinder|steering\s+cylinder|stick\s+boom|hoist\s+(?:circuit|cylinder)|steering\s+circuit|rock\s+breaker|breaker\s+auxiliary|auxiliary\s+circuit|pump\s+intake|suction\s+line|reservoir\s+sump|mast\s+feed|rotary\s+head|swing\s+motor|track\s+drive|main\s+pump\s+to\s+\w+)\b/i
  );
  return circuitMatch ? circuitMatch[0].trim() : undefined;
}

export function analyzeFailureDescription(
  text: string,
  options?: { requiredPsi?: number; assemblyMaxPsi?: number; dashSize?: string }
): FailureAnalysisReport {
  const raw = (text || '').trim();
  const findings: FailureAnalysisFinding[] = [];
  const hasDamageLanguage =
    /\b(?:ruptur|burst|fail|damage|worn|rubbing|abrasion|chaf|leak|weep|blown|split|crack|brittle|corrod|rust|kink|twist|pinch|swell|blister|fatigue|vibrat|breaker|impact|crush|overheat|heat\s+damage)\b/i.test(
      raw
    );

  if (/\b(?:abrasion|rubbing|chaf|worn|scuff|exposed\s+wire)\b/i.test(raw)) {
    findings.push({
      mechanism: 'ABRASION',
      label: 'External Cover Abrasion',
      certainty: 'CONFIRMED_SYMPTOM',
      evidence: 'Description explicitly reports abrasion, rubbing, or cover wear.',
      preventiveActions: [
        'Re-route hose away from sharp edges, chassis pinch points, or moving linkage.',
        'Install HDPE heavy-duty spiral guard (SGX) or abrasion-resistant cover (RockMaster / MegaTuff).',
        'Inspect and replace cushioned P-clamps to eliminate rubbing contact.',
      ],
    });
  }

  const exceedsRating =
    options?.requiredPsi &&
    options?.assemblyMaxPsi &&
    options.requiredPsi > options.assemblyMaxPsi;

  if (/\b(?:ruptur|burst|blown|split|over-?pressur|excessive\s+pressure|8,?000\s*psi)\b/i.test(raw) || exceedsRating) {
    const isStatedBurst = /\b(?:ruptur|burst|blown|split|over-?pressur|excessive\s+pressure)\b/i.test(raw);
    findings.push({
      mechanism: 'EXCESSIVE_PRESSURE',
      label: exceedsRating ? 'Over-Pressure / Under-Rated Hose Risk' : 'Pressure Failure / Burst Check',
      certainty: exceedsRating ? 'CONFIRMED_SYMPTOM' : isStatedBurst && !/\bdue\s+to\s+abrasion\b/i.test(raw) ? 'CONFIRMED_SYMPTOM' : 'SUSPECTED_CAUSE',
      evidence: exceedsRating
        ? `Requested ${options?.requiredPsi?.toLocaleString()} PSI exceeds ${options?.dashSize || ''} assembly rating (${options?.assemblyMaxPsi?.toLocaleString()} PSI max).`
        : 'Rupture/burst reported; even when triggered by cover abrasion, verify static working pressure and relief valve setting.',
      preventiveActions: [
        'Verify actual circuit relief-valve setting and peak surge pressure with calibrated gauge before re-commissioning.',
        'Confirm hose reinforcement and fitting/flange rating exceed peak operating pressure (do not exceed manufacturer WP).',
      ],
    });
  }

  if (/\b(?:surge|spike|impulse|hammer|breaker|shock)\b/i.test(raw)) {
    findings.push({
      mechanism: 'PRESSURE_SPIKES',
      label: 'High-Frequency Pressure Surges & Impulse',
      certainty: /\b(?:surge|spike|breaker|hammer)\b/i.test(raw) ? 'CONFIRMED_SYMPTOM' : 'SUSPECTED_CAUSE',
      evidence: 'High-impulse duty or hydraulic hammer/breaker shock load identified.',
      preventiveActions: [
        'Select ISO 18752 / EN 856 4SP/4SH or SAE 100R13/R15 multi-spiral hose tested to 1,000,000+ impulse cycles.',
        'Check nitrogen accumulator pre-charge and relief valve response to dampen spike peaks.',
      ],
    });
  }

  if (/\b(?:kink|excessive\s+bend|tight\s+bend|pinch|collapse)\b/i.test(raw)) {
    findings.push({
      mechanism: 'EXCESSIVE_BENDING_KINKING',
      label: 'Excessive Bending / Minimum Bend Radius Violation',
      certainty: 'CONFIRMED_SYMPTOM',
      evidence: 'Kinking, tight bend, or routing pinch reported.',
      preventiveActions: [
        'Increase hose length slightly or add 45° / 90° swept elbow fittings at port terminations.',
        'Install spring bend-restrictor guards directly behind ferrules and maintain manufacturer minimum bend radius.',
      ],
    });
  }

  if (/\b(?:twist|torsion)\b/i.test(raw)) {
    findings.push({
      mechanism: 'TWISTING',
      label: 'Torsional Twisting During Flexing',
      certainty: 'CONFIRMED_SYMPTOM',
      evidence: 'Twisting or axial torsion reported.',
      preventiveActions: [
        'Ensure hose lay-line remains straight (zero twist) during tightening and verify 0°–90° elbow clocking.',
        'Use live swivel adapters where relative rotation occurs across two planes.',
      ],
    });
  }

  if (/\b(?:heat\s+damage|charred|cracked|brittle|exhaust|overheat|baked|thermal)\b/i.test(raw)) {
    findings.push({
      mechanism: 'HEAT_DAMAGE',
      label: 'Thermal Degradation / Heat Exposure',
      certainty: /\b(?:heat\s+damage|charred|cracked|brittle|overheat)\b/i.test(raw) ? 'CONFIRMED_SYMPTOM' : 'SUSPECTED_CAUSE',
      evidence: 'High-temperature exposure or heat-cracked elastomeric cover/tube indicated.',
      preventiveActions: [
        'Fit silicone-coated fiberglass fire sleeve or thermal reflective shielding around exposed hose runs.',
        'Verify fluid cooler health and upgrade to high-temp inner tube compound (125°C+ rated).',
      ],
    });
  }

  if (/\b(?:chemical|swelling|soften|blister|incompatib)\b/i.test(raw)) {
    findings.push({
      mechanism: 'CHEMICAL_DETERIORATION',
      label: 'Fluid / Chemical Tube Attack',
      certainty: 'CONFIRMED_SYMPTOM',
      evidence: 'Tube swelling, blistering, or chemical incompatibility reported.',
      preventiveActions: [
        'Confirm exact hydraulic fluid chemistry (mineral oil vs water-glycol vs phosphate ester) against hose tube chart.',
      ],
    });
  }

  if (/\b(?:vibrat|breaker|fatigue|chatter)\b/i.test(raw)) {
    findings.push({
      mechanism: 'VIBRATION_FATIGUE',
      label: 'Mechanical Vibration & Stem Fatigue',
      certainty: /\bvibrat\b/i.test(raw) ? 'CONFIRMED_SYMPTOM' : 'SUSPECTED_CAUSE',
      evidence: 'Continuous mechanical vibration near pump, crusher, or rock breaker boom.',
      preventiveActions: [
        'Support long runs with rubber-lined vibration-damping clamps at manufacturer intervals (never rigid-clamp at bends).',
        'Leave natural slack loop for thermal/pressure length change and use interlocked spiral fittings.',
      ],
    });
  }

  if (/\b(?:corrod|rust|seized)\b/i.test(raw)) {
    findings.push({
      mechanism: 'CORROSION',
      label: 'Fitting & Wire Reinforcement Corrosion',
      certainty: 'CONFIRMED_SYMPTOM',
      evidence: 'External moisture or chemical corrosion reported.',
      preventiveActions: [
        'Specify stainless steel fittings or zinc-nickel plated couplings and seal cover cuts cleanly at ferrules.',
      ],
    });
  }

  if (/\b(?:blow-?off|pulled\s+out|poor\s+install|improper\s+install|wrong\s+ferrule|leak\w*\s+at\s+(?:crimp|fitting))\b/i.test(raw)) {
    findings.push({
      mechanism: 'IMPROPER_INSTALLATION',
      label: 'Crimp / Fitting Assembly Fault',
      certainty: 'CONFIRMED_SYMPTOM',
      evidence: 'Leakage or fitting pull-out at crimped ferrule interface reported.',
      preventiveActions: [
        'Verify exact matched hose + insert + ferrule + crimp die OD/tolerance against official manufacturer chart.',
        'Mark full insertion depth on hose cover prior to swaging and inspect finished crimp OD in 2 axes.',
      ],
    });
  }

  const allActions = Array.from(new Set(findings.flatMap((f) => f.preventiveActions)));
  const symptomSummary =
    findings.length > 0
      ? findings
          .map((f) => `${f.label} (${f.certainty === 'CONFIRMED_SYMPTOM' ? 'Confirmed Symptom' : 'Suspected Cause'})`)
          .join(' · ')
      : '';

  return {
    hasFailureDescription: hasDamageLanguage || findings.length > 0,
    symptomSummary,
    findings,
    recommendedPreventiveActions: allActions,
  };
}

function inferAbrasionEnvironmentFromText(text: string, fallback?: AbrasionEnvironment): AbrasionEnvironment {
  if (/\bnon[- ]?conductive\b|\b100r7\b|\b100r8\b|\bcherry\s*picker\b|\bbucket\s*truck\b|\baerial\b|\bhigh[- ]?voltage\b|\belectrical\b|\binsulat/i.test(text)) {
    return 'NON_CONDUCTIVE_ELECTRICAL';
  }
  if (/\bunderground\b|\bmsha\b|\bcoal\b|\bshaft\b|\btunnel\b|\bflame[- ]?resistant\b|\bxc2\b/i.test(text)) {
    return 'UNDERGROUND_MSHA';
  }
  if (/\bexhaust\b|\bturbo\b|\bfurnace\b|\bkiln\b|\bsmelt\b|\bhigh[- ]?temp\b|\bfire[- ]?sleeve\b|\bnear\s+heat\b/i.test(text)) {
    return 'HIGH_HEAT_EXHAUST';
  }
  if (/\bmining\b|\bpit\b|\bquarry\b|\bcrusher\b|\bexcavator\b|\bdrill\b|\bbreaker\b|\brock\b|\bshovel\b|\bhaul\s*truck\b|\babrasion\b|\brubbing\b|\bchaf/i.test(text)) {
    return 'HIGH_ABRASION_MINING';
  }
  return fallback || 'STANDARD';
}

export function enrichScenarioInterpretation(
  parsed: AiParsedRequirementsResponse,
  inputText: string,
  base?: Partial<CustomerDesignRequirements>
): AiParsedRequirementsResponse {
  const combinedText = [
    inputText,
    parsed.machineModel || '',
    parsed.applicationLocation || '',
    parsed.routingBendNote || '',
  ]
    .filter(Boolean)
    .join(' ');

  const abrasionEnvironment =
    parsed.abrasionEnvironment && parsed.abrasionEnvironment !== 'STANDARD'
      ? parsed.abrasionEnvironment
      : inferAbrasionEnvironmentFromText(combinedText, base?.abrasionEnvironment);

  const operatingPressure = parsed.operatingPressure ?? base?.operatingPressure ?? 0;
  const pressureUnit = parsed.pressureUnit || base?.pressureUnit || 'PSI';
  const effPsi = pressureUnit === 'BAR' ? Math.round(operatingPressure * 14.5038) : operatingPressure;

  const vacuumRequired =
    parsed.vacuumRequired ??
    (/\bsuction\b|\bvacuum\b|\b100r4\b|\bintake\b|\bcavit/i.test(combinedText) ||
      Boolean(base?.vacuumRequired));

  const highImpulseDuty =
    parsed.highImpulseDuty ??
    (/\bimpulse\b|\bshock\b|\bhammer\b|\bbreaker\b|\bhydrostatic\b|\bdrill\b|\bexcavator\b|\b4sp\b|\b4sh\b|\br12\b|\br13\b|\br15\b|\bspiral\b/i.test(
      combinedText
    ) ||
      effPsi >= 3500 ||
      abrasionEnvironment === 'HIGH_ABRASION_MINING' ||
      abrasionEnvironment === 'UNDERGROUND_MSHA');

  let operatingTempMinC = parsed.operatingTempMinC ?? base?.operatingTempMinC ?? -20;
  let operatingTempMaxC = parsed.operatingTempMaxC ?? base?.operatingTempMaxC ?? 95;
  if (/\barctic\b|\bsub[- ]?zero\b|\bcold\b|\bcryo\b|\bfreezer\b/i.test(combinedText)) {
    operatingTempMinC = Math.min(operatingTempMinC, -55);
  }
  if (abrasionEnvironment === 'HIGH_HEAT_EXHAUST') {
    operatingTempMaxC = Math.max(operatingTempMaxC, 125);
  }
  const explicitTempMax = combinedText.match(/(\d{2,3})\s*°?\s*C\b/i);
  if (explicitTempMax && Number(explicitTempMax[1]) >= 80 && Number(explicitTempMax[1]) <= 180) {
    operatingTempMaxC = Math.max(operatingTempMaxC, Number(explicitTempMax[1]));
  }

  // Determine scenario category
  let scenarioCategory = parsed.scenarioCategory;
  if (!scenarioCategory) {
    if (vacuumRequired) {
      scenarioCategory = 'Pump Suction / Vacuum Line (SAE 100R4)';
    } else if (abrasionEnvironment === 'NON_CONDUCTIVE_ELECTRICAL') {
      scenarioCategory = 'Insulated Aerial / High-Voltage Circuit (SAE 100R7/R8)';
    } else if (abrasionEnvironment === 'UNDERGROUND_MSHA') {
      scenarioCategory = 'Underground Mining Flame-Resistant Circuit (MSHA)';
    } else if (abrasionEnvironment === 'HIGH_HEAT_EXHAUST') {
      scenarioCategory = 'High-Temperature / Exhaust-Proximity Circuit';
    } else if (abrasionEnvironment === 'HIGH_ABRASION_MINING' && effPsi >= 4000) {
      scenarioCategory = 'Heavy Mining High-Impulse Spiral Circuit';
    } else if (abrasionEnvironment === 'HIGH_ABRASION_MINING') {
      scenarioCategory = 'Heavy Mining / Abrasion-Exposed Circuit';
    } else if (effPsi >= 4000) {
      scenarioCategory = 'High-Pressure Multi-Spiral Hydraulic Circuit';
    } else if (
      parsed.endA?.threadStandard &&
      parsed.endB?.threadStandard &&
      parsed.endA.threadStandard !== parsed.endB.threadStandard
    ) {
      scenarioCategory = 'Multi-Standard Port Conversion & Adapter Chain';
    } else {
      scenarioCategory = 'Standard Industrial Hydraulic Assembly';
    }
  }

  // Scenario insights
  const insights: string[] = Array.isArray(parsed.scenarioInsights)
    ? [...parsed.scenarioInsights]
    : [];

  const pushInsight = (msg: string) => {
    if (!insights.some((existing) => existing.toLowerCase() === msg.toLowerCase())) {
      insights.push(msg);
    }
  };

  if (vacuumRequired) {
    pushInsight('Helical-wire suction hose (SAE 100R4) selected to resist negative-pressure collapse and pump cavitation.');
  } else if (effPsi >= 4000 || highImpulseDuty) {
    pushInsight(
      `At ${effPsi || 'high'} PSI${highImpulseDuty ? ' with shock/impulse loads' : ''}, 4-wire/6-wire spiral hoses (EN 856 4SP/4SH, SAE 100R13/R15, Gates EFG5K/6K) rated to 1,000,000 impulse cycles outperform standard 2-wire braid.`
    );
  }

  if (abrasionEnvironment === 'HIGH_ABRASION_MINING') {
    pushInsight('High-abrasion mining environment detected: prioritize RockMaster / MegaTuff covers paired with heavy-duty spiral guard.');
  } else if (abrasionEnvironment === 'UNDERGROUND_MSHA') {
    pushInsight('Underground duty detected: MSHA flame-resistant cover is mandatory to comply with underground safety regulations.');
  } else if (abrasionEnvironment === 'HIGH_HEAT_EXHAUST') {
    pushInsight(`Elevated thermal exposure (${operatingTempMaxC}°C): high-temp rated inner tube and heat/nylon protective sleeve recommended.`);
  } else if (abrasionEnvironment === 'NON_CONDUCTIVE_ELECTRICAL') {
    pushInsight('Energized / aerial work detected: non-conductive orange thermoplastic hose (SAE 100R7/R8) is required to prevent electrical conduction.');
  }

  const endAGeo = parsed.endA?.geometry || base?.endA?.geometry;
  const endBGeo = parsed.endB?.geometry || base?.endB?.geometry;
  if (endAGeo === '90°' || endBGeo === '90°') {
    pushInsight('90° elbow termination relieves port bend strain; pair with spring guard or verify phase clocking if both ends are angled.');
  }
  if (parsed.endB && !parsed.endB.portConfirmed) {
    pushInsight('Mating port standard is unconfirmed — verify thread pitch & seat geometry before cutting or crimping.');
  }

  // Build deterministic scenario accessories
  const accessories: RecommendedAccessorySpec[] = Array.isArray(parsed.recommendedAccessories)
    ? [...parsed.recommendedAccessories]
    : [];

  const addAccessory = (acc: RecommendedAccessorySpec) => {
    if (!accessories.some((a) => a.category === acc.category)) {
      accessories.push(acc);
    }
  };

  if (
    abrasionEnvironment === 'HIGH_ABRASION_MINING' ||
    abrasionEnvironment === 'UNDERGROUND_MSHA' ||
    /\bguard\b|\babrasion\b|\brubbing\b|\bprotect\b/i.test(combinedText)
  ) {
    addAccessory({
      category: 'SPIRAL_GUARD',
      title: 'HDPE Spiral Wrap Hose Guard',
      reason: 'Protects outer cover against rock impact, steel frame rubbing, and premature wire exposure.',
      searchKeywords: ['SGX', 'SPIRAL', 'CAHU'],
    });
  }

  if (
    endAGeo === '90°' ||
    endBGeo === '90°' ||
    endAGeo === '45°' ||
    endBGeo === '45°' ||
    /\bbreaker\b|\barticulation\b|\btight\s*bend\b|\bspring\b/i.test(combinedText)
  ) {
    addAccessory({
      category: 'SPRING_GUARD',
      title: 'Steel Spring Bend Restrictor Guard',
      reason: 'Prevents kinking and fatigue directly behind crimped ferrules at tight articulation bends.',
      searchKeywords: ['SPRING GUARD', 'ID-12', 'ID-16', 'ID-20'],
    });
  }

  if (abrasionEnvironment === 'HIGH_HEAT_EXHAUST' || operatingTempMaxC >= 110) {
    addAccessory({
      category: 'PROTECTION_SLEEVE',
      title: 'Thermal / Nylon Abrasion & Burst Sleeve',
      reason: 'Shields assembly from radiant exhaust heat and contains pinhole oil spray near hot surfaces.',
      searchKeywords: ['SLEEVE', 'S-B100', 'FIRE'],
    });
  }

  if (
    parsed.endA?.threadStandard === 'SAE_FLANGE_61' ||
    parsed.endA?.threadStandard === 'SAE_FLANGE_62' ||
    parsed.endB?.threadStandard === 'SAE_FLANGE_61' ||
    parsed.endB?.threadStandard === 'SAE_FLANGE_62'
  ) {
    addAccessory({
      category: 'FLANGE_CLAMP_KIT',
      title: 'SAE 4-Bolt Split Flange Clamp & O-Ring Kit',
      reason: 'Ensure matching Code 61/62 clamp halves, high-tensile bolts, and AS568 face O-ring.',
      searchKeywords: ['FLANGE', 'CLAMP', 'HALF'],
    });
  }

  if (
    ['SAE_ORB', 'SAE_ORFS', 'BSPP', 'METRIC_STRAIGHT'].includes(parsed.endA?.threadStandard || '') ||
    ['SAE_ORB', 'SAE_ORFS', 'BSPP', 'METRIC_STRAIGHT'].includes(parsed.endB?.threadStandard || '')
  ) {
    addAccessory({
      category: 'SEAL_OR_ORING_KIT',
      title: 'Bonded Dowty Washer / Face O-Ring Seal Kit',
      reason: 'Parallel BSPP/ORB/ORFS ports require fresh elastomeric O-rings or bonded washers — never reuse crushed seals.',
      searchKeywords: ['DOWTY', 'DOUBT', 'WASHER', 'LWB'],
    });
  }

  if (
    parsed.endA?.threadStandard === 'NPT' ||
    parsed.endA?.threadStandard === 'BSPT' ||
    parsed.endB?.threadStandard === 'NPT' ||
    parsed.endB?.threadStandard === 'BSPT'
  ) {
    addAccessory({
      category: 'THREAD_SEALANT',
      title: 'Anaerobic Hydraulic Thread Sealant',
      reason: 'Required on tapered NPT/BSPT male threads instead of PTFE tape to prevent valve contamination.',
      searchKeywords: ['SEALANT', 'LOCTITE'],
    });
  }

  return {
    ...parsed,
    machineModel: parsed.machineModel || detectMachineModelFromText(inputText) || base?.machineModel,
    applicationLocation:
      parsed.applicationLocation || detectApplicationLocationFromText(inputText) || base?.applicationLocation,
    operatingTempMinC,
    operatingTempMaxC,
    abrasionEnvironment,
    highImpulseDuty,
    vacuumRequired,
    scenarioCategory,
    scenarioInsights: insights.slice(0, 4),
    recommendedAccessories: accessories,
  };
}

export function parsePlainLanguageRequirements(
  inputText: string,
  base?: Partial<CustomerDesignRequirements>
): AiParsedRequirementsResponse {
  const text = inputText.trim();
  const clarificationQuestions: string[] = [];

  // Extract operating pressure (PSI, BAR, or MPa -> converted to BAR)
  let operatingPressure: number | undefined = base?.operatingPressure;
  let pressureUnit: PressureUnit = base?.pressureUnit || 'PSI';
  const psiMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*PSI\b/i);
  const barMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*BAR\b/i);
  const mpaMatch = text.match(/(\d[\d,]*(?:\.\d+)?)\s*MPA\b/i);
  if (psiMatch) {
    operatingPressure = Math.round(Number(psiMatch[1].replace(/,/g, '')));
    pressureUnit = 'PSI';
  } else if (barMatch) {
    operatingPressure = Math.round(Number(barMatch[1].replace(/,/g, '')));
    pressureUnit = 'BAR';
  } else if (mpaMatch) {
    operatingPressure = Math.round(Number(mpaMatch[1].replace(/,/g, '')) * 10);
    pressureUnit = 'BAR';
  }

  // Extract surge / spike pressure
  let maxSpikePressure: number | null = base?.maxSpikePressure ?? null;
  const spikeMatch = text.match(/(?:SPIKE|SURGE|PEAK)\s*(?:TO|OF|AT|:)?\s*(\d[\d,]*(?:\.\d+)?)\s*(PSI|BAR|MPA)?/i);
  if (spikeMatch) {
    const rawVal = Number(spikeMatch[1].replace(/,/g, ''));
    const unitToken = (spikeMatch[2] || '').toUpperCase();
    maxSpikePressure = unitToken === 'MPA' ? Math.round(rawVal * 10) : Math.round(rawVal);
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
  const standardToSplit = text.match(
    /(.+?)\s+(?:connecting\s+to|to)\s+(?:(?:a|an|the)\s+)?((?:straight|45|90|female|male|jic|orfs|orb|bspp?|bspt|npt|din|met[mf]|komatsu|jis|code\s*6[12]|sae\s*flange|banjo).+)/i
  );

  if (explicitEndSplit) {
    segA = explicitEndSplit[1].trim();
    segB = explicitEndSplit[2].trim();
  } else if (connectingToSplit) {
    segA = connectingToSplit[1].trim();
    segB = connectingToSplit[2].trim();
  } else if (reducerSplit) {
    segA = reducerSplit[1].trim();
    segB = reducerSplit[3].trim();
  } else if (standardToSplit) {
    segA = standardToSplit[1].trim();
    segB = standardToSplit[2].trim();
  }

  const rawDashesA = extractDashTokens(segA);
  const rawDashesB = extractDashTokens(segB);
  const rawAllDashes = extractDashTokens(text);

  const dashesA = rawDashesA.length > 0 ? rawDashesA : extractFractionalDashTokens(segA);
  const dashesB = rawDashesB.length > 0 ? rawDashesB : extractFractionalDashTokens(segB);
  const allDashes = rawAllDashes.length > 0 ? rawAllDashes : extractFractionalDashTokens(text);

  const detectedA = detectStandardFromSegment(segA);
  const detectedB = segB ? detectStandardFromSegment(segB) : detectedA;

  if (detectedA.ambiguousReason) clarificationQuestions.push(`End A: ${detectedA.ambiguousReason}`);
  if (detectedB.ambiguousReason) clarificationQuestions.push(`End B / Port: ${detectedB.ambiguousReason}`);

  const dashA = dashesA[0] || allDashes[0] || '-12';
  const dashB = dashesB[dashesB.length - 1] || (allDashes.length > 1 ? allDashes[allDashes.length - 1] : dashA);

  const genderA = detectGenderFromSegment(segA);
  const genderB = segB ? detectGenderFromSegment(segB) : genderA;

  const geoA = detectGeometryFromSegment(segA);
  let geoB = segB ? detectGeometryFromSegment(segB) : /both\s+ends/i.test(text) ? geoA : 'Straight';
  if (!segB && /90[-\s]*(?:deg|°|degree).*(?:one\s+end|end\s*a).*(?:straight|0°?)\s*(?:fitting\s*)?(?:at\s+the\s+other|other\s+end)/i.test(text)) {
    geoB = 'Straight';
  } else if (!segB && /straight.*(?:one\s+end|end\s*a).*90[-\s]*(?:deg|°|degree)/i.test(text)) {
    geoB = '90°';
  }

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

  // Flag high pressure or extreme pressure relative to hose size
  const effPsi = pressureUnit === 'BAR' && operatingPressure ? operatingPressure * 14.5038 : operatingPressure || 0;
  if (effPsi >= 4500 && dashA !== dashB) {
    clarificationQuestions.push(
      `Confirm required hose bore size (${dashA} vs ${dashB}): at ${operatingPressure} ${pressureUnit}, multi-spiral EN 856 4SP/4SH or SAE 100R13/R15 is required (2-wire braid R2AT -12/-16 is under-rated).`
    );
  }
  if (dashA === '-32' && effPsi > 3625) {
    clarificationQuestions.push(
      `Verify system operating pressure (${operatingPressure} ${pressureUnit}): 2" (-32) rubber hydraulic hoses cap at 1,160–3,625 PSI and -32 JIC fittings cap near 1,500–2,000 PSI. Engineering Review required before supply.`
    );
  }

  // Identify missing critical fields strictly (never turn assumptions into confirmed facts)
  const missingCriticalFields: MissingCriticalField[] = [];
  const assumptions: string[] = [];

  if (!operatingPressure || operatingPressure <= 0) {
    missingCriticalFields.push('OPERATING_PRESSURE');
    clarificationQuestions.push(
      'Working & peak pressure missing — confirm system relief pressure (PSI or Bar) to verify hose reinforcement class.'
    );
  }
  if (!hoseLengthValue || hoseLengthValue <= 0) {
    missingCriticalFields.push('HOSE_LENGTH');
    clarificationQuestions.push(
      'Overall assembly length (OAL) missing — measure face-to-face length before cutting hose.'
    );
  }
  if (rawAllDashes.length === 0 && extractFractionalDashTokens(text).length === 0) {
    missingCriticalFields.push('HOSE_SIZE');
    clarificationQuestions.push(
      'Hose ID / dash size not stated — confirm bore size (e.g. -08, -12, -16) from hose layline or port thread gauge.'
    );
  }
  if (endA.threadStandard === 'UNSPECIFIED' || !endA.portConfirmed) {
    missingCriticalFields.push('END_A_STANDARD');
  }
  if (endB.threadStandard === 'UNSPECIFIED' || !endB.portConfirmed) {
    missingCriticalFields.push('END_B_STANDARD');
  }

  const fluidExplicitlyStated =
    /\b(?:hydraulic\s*oil|mineral|aw\s*46|aw\s*68|water[- ]?glycol|hfc|phosphate\s*ester|synthetic|diesel|fuel|emulsion|compressed\s*air)\b/i.test(
      text
    );
  if (!fluidExplicitlyStated) {
    assumptions.push('Hydraulic medium assumed Mineral Hydraulic Oil (ISO VG 46/68) — confirm if special fluid.');
  }
  if (!/\d{2,3}\s*°?\s*C\b|\barctic\b|\bcold\b|\bexhaust\b|\bheat\b/i.test(text)) {
    assumptions.push('Operating temperature assumed -20°C to +95°C.');
  }

  const failureAnalysis = analyzeFailureDescription(text);

  const preferredHoseDash =
    allDashes.includes('-10') && /reducer.*-10/i.test(text)
      ? '-10'
      : dashA === '-16' && dashB === '-12'
        ? '-12'
        : dashA;

  const summaryParts = [
    `End A: ${endA.geometry} ${endA.threadStandard} ${endA.gender} ${endA.dashSize}`,
    `End B: ${endB.geometry} ${endB.threadStandard} ${endB.gender} ${endB.dashSize}`,
    operatingPressure ? `${operatingPressure} ${pressureUnit}` : 'Pressure unconfirmed',
    hoseLengthValue ? `Length ${hoseLengthValue} ${hoseLengthUnit}` : 'Length unconfirmed',
    `Medium: ${hydraulicMedium.replace(/_/g, ' ')}`,
  ].filter(Boolean);

  const rawParsed: AiParsedRequirementsResponse = {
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
    failureSymptom: failureAnalysis.symptomSummary || undefined,
    failureAnalysis,
    missingCriticalFields,
    assumptions,
    clarificationQuestions: Array.from(new Set(clarificationQuestions)),
    engineeringSummary: summaryParts.join(' · '),
    confidence:
      clarificationQuestions.length > 0 || missingCriticalFields.length > 0
        ? 'MEDIUM'
        : 'HIGH',
  };

  return enrichScenarioInterpretation(rawParsed, text, base);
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

  if (!req.hoseLengthValue || req.hoseLengthValue <= 0) {
    questions.push('Measure and enter Overall Assembly Length (OAL face-to-face) before cutting hose.');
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
