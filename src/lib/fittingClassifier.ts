import { analyzeJumpSize } from './jumpSize';

export const CANONICAL_CATEGORIES = [
  'Adapter / plug',
  'Quick coupler',
  'Hose',
  'Hose ferrule',
  'DIN',
  'BSP',
  'JIC',
  'ORFS',
  'NPT',
  'SAE flange (C61)',
  'SAE flange (C62)',
  'Komatsu / Japanese cone',
  'Other',
] as const;

/**
 * Deterministically assigns a canonical catalogue category from fitting metadata,
 * Hazmat stock section, thread type, and code tokens.
 */
export function inferFittingCategory(input: {
  category?: string;
  description?: string;
  threadType?: string;
  connectionType?: string;
  section?: string;
  code?: string;
}): string {
  const explicit = (input.category || '').trim();

  const sectionUpper = (input.section || '').trim().toUpperCase();
  const codeUpper = (input.code || '').trim().toUpperCase();
  const descUpper = (input.description || '').trim().toUpperCase();
  const threadUpper = (input.threadType || '').trim().toUpperCase();
  const connUpper = (input.connectionType || '').trim().toUpperCase();

  const hay = [
    explicit,
    sectionUpper,
    threadUpper,
    connUpper,
    descUpper,
    codeUpper,
  ]
    .join(' ')
    .toUpperCase();

  const codeAndDesc = `${codeUpper} ${descUpper}`.trim();

  // Gates Adapter Catalog deterministic overrides (flange adapters & plugs/caps/sleeves)
  if (/\bG609[012]\d-/.test(hay)) {
    return 'SAE flange (C61)';
  }
  if (/\bG609[345]\d-/.test(hay)) {
    return 'SAE flange (C62)';
  }
  if (
    /\bG(?:63980|64094|64097|64098|64099|64790|64792|64793|64794|64795|65097|65099|65597|65599|73050|73060)-/.test(
      hay
    )
  ) {
    return 'Adapter / plug';
  }

  // Pure JIC 37° fittings, JIC hose fittings, JIC caps/plugs, and JIC-to-JIC unions/tees/elbows/bulkheads/reducers
  const isPureJic =
    // Hazmat JIC hose fittings (JICF..., JICM...)
    /\bJIC[FM]\d/.test(codeUpper) ||
    /\bJICM-/.test(codeUpper) ||
    descUpper.includes('JIC FEMALE HOSE') ||
    descUpper.includes('JIC MALE HOSE') ||
    // Gates pure-JIC 37° flare series (caps, plugs, unions, elbows, tees, crosses, bulkheads)
    /\bG60(?:401|402|410|413|417|420|422|424|442|445|446|447|469|470|471|472|473|575)-/.test(
      hay
    ) ||
    // Jachris pure-JIC reducers (e.g., RED 16FJS12J, RED 06FJS04J)
    /\bRED\s*\d+FJS\d+J\b/.test(hay) ||
    descUpper.includes('JIC REDUCER') ||
    (descUpper.includes('REDUCER JIC') && !/\b(NPT|BSP|ORFS|DIN|METRIC|SAE|ORB|KOMATSU)\b/.test(descUpper)) ||
    // Hazmat Stock pure-JIC Weatherhead/Jachris series (5015 union, 5129 cap, 5229 plug, 5325 bulkhead, 5506 elbow, 5705/5706/5707 tees)
    /\bWC5015[X\d]/.test(codeUpper) ||
    /\bWC5129[X\d]/.test(codeUpper) ||
    /\bWC5229[X\d]/.test(codeUpper) ||
    /\bWC5325[X\d]/.test(codeUpper) ||
    /\bWTF5506[X\d]/.test(codeUpper) ||
    /\bWTF5705[X\d]/.test(codeUpper) ||
    /\bWTF5706[X\d]/.test(codeUpper) ||
    /\bWTF5707[X\d]/.test(codeUpper) ||
    descUpper.includes('MALE PLUGS(JIC)') ||
    descUpper.includes('T-PIECE JIC/JIC') ||
    /\bCJXMA(?:OJC|HJJ|HJR|HJB|MJL)/.test(codeUpper) ||
    // Gates MegaCrimp / Spiral JIC hose inserts (FJX) excluding couplers/flanges/mixed threads
    (/\b\d+G(?:S|SP)?-\d+FJX/.test(hay) &&
      !hay.includes('COUPLER') &&
      !hay.includes('FLANGE') &&
      !hay.includes('KOMATSU'));

  if (isPureJic) {
    return 'JIC';
  }

  // Pressure gauges, fire sleeves, spiral/spring guards, ball valves, Dowty washers, and bonded seals
  if (
    codeUpper.startsWith('PGRE') ||
    codeUpper.startsWith('SGX') ||
    codeUpper.startsWith('S-B100') ||
    codeUpper.startsWith('BKHR') ||
    codeUpper.startsWith('HPBV') ||
    codeUpper.startsWith('LPBV') ||
    /\bLPBV\b|\bHPBV\b|\bBKHR\b/.test(hay) ||
    codeUpper.startsWith('LWB ') ||
    /^LWB\d+/.test(codeUpper) ||
    codeUpper.startsWith('G64075') ||
    codeUpper.startsWith('G64775') ||
    descUpper.includes('BONDED SEAL') ||
    descUpper.includes('DOUBT WASHER') ||
    descUpper.includes('DOWTY WASHER') ||
    descUpper.includes('BALL VAL') ||
    descUpper.includes('PRESSURE GAUGE') ||
    descUpper.includes('GAUGE') ||
    descUpper.includes('GUAGE') ||
    descUpper.includes('SPIRAL GUARD') ||
    descUpper.includes('SPRING GUARD') ||
    descUpper.includes('SLEEVE NYLON') ||
    hay.includes('CAHU') ||
    (sectionUpper.includes('SLEEVE') && !codeUpper.startsWith('WC') && !codeUpper.startsWith('WTF'))
  ) {
    return 'Other';
  }

  // Hose ferrules & interlock collars ("COLLARS" in Hazmat fitting descriptions)
  if (
    descUpper.includes('FERRULE') ||
    descUpper.includes('COLLAR') ||
    codeUpper.includes('LAROX') ||
    hay.includes('1F-') ||
    hay.includes('M00910') ||
    codeUpper.startsWith('D560000') ||
    codeUpper.startsWith('D220000') ||
    codeUpper.startsWith('D200000') ||
    codeUpper.startsWith('D660022') ||
    codeUpper.startsWith('D770000') ||
    ((codeUpper.startsWith('DIBT') || codeUpper.startsWith('D1BT')) && !descUpper.includes('ADAPTOR'))
  ) {
    return 'Hose ferrule';
  }

  // Komatsu female fittings (including KOMF0808/1212/1616 whose CSV Hazmat code says JIC/SAE REDUCER)
  if (
    /\bKOMF\d/.test(codeUpper) ||
    codeUpper.startsWith('KOMF') ||
    descUpper.includes('KOMATSU')
  ) {
    return 'Komatsu / Japanese cone';
  }

  // KWBB JIC/SAE reducers belong in Adapter / plug (not JIC)
  if (/\bKWBB\d/.test(codeUpper) || codeUpper.startsWith('KWBB')) {
    return 'Adapter / plug';
  }

  // Respect explicit canonical category unless it was a misclassified 'Other' or pure JIC/accessory handled above
  if (
    explicit &&
    explicit !== 'Other' &&
    (CANONICAL_CATEGORIES as readonly string[]).includes(explicit)
  ) {
    return explicit;
  }

  // Quick couplers & claw couplers
  if (
    hay.includes('QUICK COUPLER') ||
    hay.includes('COUPLER') ||
    hay.includes('DUST CAP') ||
    hay.includes('DUST PLUG') ||
    hay.includes('MQBA') ||
    hay.includes('FQBA') ||
    hay.includes('QDADC') ||
    codeUpper.startsWith('CLAW')
  ) {
    return 'Quick coupler';
  }

  // Check if record is an actual hose before adaptor/fitting matching
  const isNotAHose =
    hay.includes('FITTING') ||
    hay.includes('FITTINGS') ||
    hay.includes('FITING') ||
    hay.includes('INSERT') ||
    hay.includes('SWIVEL') ||
    hay.includes('FLANGE') ||
    hay.includes('ADAPTOR') ||
    hay.includes('ADAPTER') ||
    hay.includes('FEMALE') ||
    hay.includes('MALE') ||
    hay.includes('GUARD') ||
    sectionUpper === 'HOSE FITTINGS';

  if (
    !isNotAHose &&
    (sectionUpper === 'HOSE' ||
      hay.includes('HOSE') ||
      /\b(R2AT|R1AT|4SP|4SH|4ST|R15|EFG|1SN|2SN)\b/.test(hay) ||
      /^(R2AT|R1AT|4SP|4SH|4ST|R15|GST|R8-|R4-|XC2|XC-|PTFE|NWA|AK04GOR|HHWB|HHWD|HHWE|HHS4|HHS5|HHS6|HHPL)/.test(
        codeUpper
      ))
  ) {
    return 'Hose';
  }

  // SAE Flanges (Code 62 vs Code 61)
  if (
    hay.includes('C62') ||
    hay.includes('CODE 62') ||
    hay.includes('6000 PSI') ||
    hay.includes('6000PSI') ||
    hay.includes('FLH') ||
    codeUpper.startsWith('FL6') ||
    codeUpper.startsWith('FL9')
  ) {
    return 'SAE flange (C62)';
  }
  if (
    hay.includes('C61') ||
    hay.includes('CODE 61') ||
    hay.includes('3000 PSI') ||
    hay.includes('3000PSI') ||
    hay.includes('FLANGE') ||
    codeUpper.startsWith('FL3') ||
    /\d{2}FL/.test(hay)
  ) {
    return 'SAE flange (C61)';
  }

  // Adapters, reducers, tees, plugs, nipples (cross-thread, jump-size adapters, or pipe/SAE adapters)
  const jumpAnalysis = analyzeJumpSize({
    code: codeUpper,
    description: descUpper,
    connectionType: connUpper,
    category: explicit,
  });
  const descWithoutSpecCitations = descUpper.replace(/\bSAE\s*(?:J\d+|100R\w*|CODE\s*6[12])\b/g, '');
  const hasMultipleStandardsInDesc =
    [
      /\bJIC\b/.test(descWithoutSpecCitations),
      /\b(BSP|BSPP|BSPT)\b/.test(descWithoutSpecCitations),
      /\b(NPT|NPTF)\b/.test(descWithoutSpecCitations),
      /\b(ORFS|ORS)\b/.test(descWithoutSpecCitations),
      /\b(DIN|DKOL|DKOS)\b/.test(descWithoutSpecCitations) ||
        (/\bMETRIC\b/.test(descWithoutSpecCitations) && !/\bKOMATSU\b/.test(descWithoutSpecCitations)),
      /\b(SAE|ORB|UNF|UNO)\b/.test(descWithoutSpecCitations),
      /\bKOMATSU\b/.test(descWithoutSpecCitations),
    ].filter(Boolean).length >= 2;

  if (
    (hasMultipleStandardsInDesc ||
      (jumpAnalysis.isJumpSize && jumpAnalysis.isAdapterLike) ||
      hay.includes('ADAPTOR') ||
      hay.includes('ADAPTER') ||
      hay.includes('NIPPLE') ||
      hay.includes('REDUCER') ||
      hay.includes('EXPANDER') ||
      hay.includes('BUSHING') ||
      hay.includes('NIP ') ||
      hay.includes('RED ') ||
      hay.includes('PLUG') ||
      hay.includes('UNION') ||
      hay.includes('TEE') ||
      codeUpper.startsWith('WC') ||
      codeUpper.startsWith('WTF') ||
      codeUpper.startsWith('D1BJ') ||
      codeUpper.startsWith('D1B0') ||
      codeUpper.startsWith('BF')) &&
    !hay.includes('HOSE INSERT') &&
    !hay.includes('HOSE FITTING') &&
    !hay.includes('HOSE END') &&
    !codeUpper.startsWith('MET') &&
    !codeUpper.startsWith('G12')
  ) {
    return 'Adapter / plug';
  }

  if (
    hay.includes('KOMATSU') ||
    hay.includes('JAPANESE') ||
    hay.includes('JIS') ||
    hay.includes('FKM') ||
    hay.includes('KMT')
  ) {
    return 'Komatsu / Japanese cone';
  }
  if (
    hay.includes('ORFS') ||
    /\bORS\b/.test(hay) ||
    hay.includes('FFOR') ||
    hay.includes('FF0R') ||
    hay.includes('FORFS') ||
    hay.includes('FACE SEAL') ||
    /\b\d+B?OR\d+/.test(hay) ||
    codeUpper.startsWith('ORFS') ||
    codeUpper.startsWith('ORSAE')
  ) {
    return 'ORFS';
  }
  if (
    codeUpper.startsWith('NPTM') ||
    codeUpper.startsWith('NPTF') ||
    /\bNPT[FM]?\d/.test(codeUpper) ||
    hay.includes('NPT') ||
    hay.includes('NPTF') ||
    descUpper.includes('NATIONAL PIPE') ||
    /\d{2}MP/.test(hay) ||
    /\d{2}FP/.test(hay)
  ) {
    return 'NPT';
  }
  if (
    hay.includes('DIN') ||
    hay.includes('DKOL') ||
    hay.includes('DKOS') ||
    hay.includes('FDLOR') ||
    hay.includes('FDHOR') ||
    hay.includes('METRIC') ||
    hay.includes('ERMETO') ||
    /\bG\d{1,2}[LS]\b/.test(hay) ||
    codeUpper.startsWith('MET') ||
    codeUpper.startsWith('G12')
  ) {
    return 'DIN';
  }
  if (
    codeUpper.startsWith('BSPF') ||
    codeUpper.startsWith('BSPM') ||
    codeAndDesc.includes('BSP') ||
    descUpper.includes('BRITISH STANDARD PIPE') ||
    threadUpper.includes('BSP') ||
    hay.includes('FBSP') ||
    hay.includes('MBSP')
  ) {
    return 'BSP';
  }
  if (
    codeAndDesc.includes('JIC') ||
    descUpper.includes('37° FLARE') ||
    descUpper.includes('37 DEG FLARE') ||
    descUpper.includes('SAE J514') ||
    threadUpper.includes('JIC') ||
    hay.includes('FJX') ||
    /\d{2}MJ/.test(hay) ||
    /\d{2}J/.test(hay)
  ) {
    return 'JIC';
  }

  if (hay.includes('ADAPT')) {
    return 'Adapter / plug';
  }

  return explicit || 'Other';
}

/**
 * Resolves the catalogue category that best matches a fitting's description,
 * thread/connection metadata, and part code, only falling back to an explicit
 * suggested category if description analysis yields 'Other'.
 */
export function inferBestCategoryFromDescription(input: {
  description?: string;
  threadType?: string;
  connectionType?: string;
  section?: string;
  code?: string;
  fallbackCategory?: string;
}): string {
  const inferred = inferFittingCategory({
    category: '',
    description: input.description,
    threadType: input.threadType,
    connectionType: input.connectionType,
    section: input.section,
    code: input.code,
  });

  if (inferred && inferred !== 'Other') {
    return inferred;
  }

  const fallback = (input.fallbackCategory || '').trim();
  if (fallback && (CANONICAL_CATEGORIES as readonly string[]).includes(fallback)) {
    return fallback;
  }

  return 'Other';
}
