export interface JumpSizeAnalysis {
  isJumpSize: boolean;
  sideADash?: string;
  sideBDash?: string;
  sideALabel?: string;
  sideBLabel?: string;
  formattedSize: string;
  compactPairKey: string;
  unorderedPairKey: string;
  classificationHint: 'Jump-Size Adapter / Reducer' | 'Jump-Size Hose Fitting' | null;
  isAdapterLike: boolean;
  isHoseFittingLike: boolean;
}

export const VALID_DASH_SIZES = new Set([
  '02',
  '03',
  '04',
  '05',
  '06',
  '08',
  '10',
  '12',
  '14',
  '16',
  '18',
  '20',
  '22',
  '24',
  '28',
  '32',
  '35',
  '40',
  '48',
  '56',
  '64',
]);

export const DASH_TO_INCH: Record<string, string> = {
  '02': '1/8"',
  '03': '3/16"',
  '04': '1/4"',
  '05': '5/16"',
  '06': '3/8"',
  '08': '1/2"',
  '10': '5/8"',
  '12': '3/4"',
  '14': '7/8"',
  '16': '1"',
  '18': '1-1/8"',
  '20': '1-1/4"',
  '22': '1-3/8"',
  '24': '1-1/2"',
  '28': '1-3/4"',
  '32': '2"',
  '35': '2-3/16"',
  '40': '2-1/2"',
  '48': '3"',
  '56': '3-1/2"',
  '64': '4"',
};

const FRACTION_TO_DASH: Record<string, string> = {
  '1/8': '02',
  '3/16': '03',
  '1/4': '04',
  '5/16': '05',
  '3/8': '06',
  '1/2': '08',
  '5/8': '10',
  '3/4': '12',
  '7/8': '14',
  '1': '16',
  '1-1/8': '18',
  '1 1/8': '18',
  '1-1/4': '20',
  '1 1/4': '20',
  '1-3/8': '22',
  '1 3/8': '22',
  '1-1/2': '24',
  '1 1/2': '24',
  '1-3/4': '28',
  '1 3/4': '28',
  '2': '32',
  '2-1/2': '40',
  '2 1/2': '40',
  '3': '48',
  '4': '64',
};

// Standard DIN metric tube OD (mm) paired with its nominal hydraulic hose dash size.
// Pairs matching this nominal mapping (e.g. 15mm x -08) are equal-equivalent rather than jump-size.
const DIN_TUBE_TO_NOMINAL_DASH: Record<string, string[]> = {
  '06': ['03', '04'],
  '08': ['04'],
  '10': ['05', '06'],
  '12': ['06'],
  '14': ['08'],
  '15': ['08'],
  '16': ['08', '10'],
  '18': ['10'],
  '20': ['12'],
  '22': ['12'],
  '25': ['16'],
  '28': ['16'],
  '30': ['20'],
  '35': ['20'],
  '38': ['24'],
  '42': ['24'],
};

function padDash(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 1 ? `0${digits}` : digits;
}

function isValidDash(raw: string): boolean {
  const p = padDash(raw);
  return VALID_DASH_SIZES.has(p);
}

function formatSingleDash(dash: string): string {
  const p = padDash(dash);
  const inch = DASH_TO_INCH[p];
  return inch ? `-${p} (${inch})` : `-${p}`;
}

export function formatJumpSizeDisplay(dashA: string, dashB: string): string {
  const a = padDash(dashA);
  const b = padDash(dashB);
  if (!a || !b) return '';
  if (a === b) return formatSingleDash(a);
  const inchA = DASH_TO_INCH[a];
  const inchB = DASH_TO_INCH[b];
  if (inchA && inchB) {
    return `-${a} × -${b} (${inchA} × ${inchB})`;
  }
  return `-${a} × -${b}`;
}

function detectRoleContext(textUpper: string): { isAdapterLike: boolean; isHoseFittingLike: boolean } {
  const isAdapterLike =
    /\b(ADAPT(?:OR|ER)?|REDUCER|EXPANDER|BUSHING|NIPPLE|NIP|RED|UNION|BULKHEAD|TEE|CROSS|PLUG|CAP|JUMP[- ]?SIZE)\b/.test(
      textUpper
    ) ||
    /^(?:W?C|W?TF)\d{4}/.test(textUpper) ||
    /^(?:D1BJ|DIBJ|D1B\d|DIB\d|BF\d|G6[0345]\d{3}|G73\d{3}|FCM\d)/.test(textUpper) ||
    /\b(?:5TB|2TJ)\/\d{2}/.test(textUpper) ||
    /\b\d{1,2}-\d{1,2}\s*(?:CTX|VTX|F5OX|F6X|C5OX|V5OX)\b/.test(textUpper);

  const isHoseFittingLike =
    !isAdapterLike &&
    (/\b(HOSE\s*(?:FITTING|INSERT|END|TAIL|COUPLING)|SWIVEL|CRIMP|INTERLOCK|MEGACRIMP|GLOBALSPIRAL|MULTIFIT)\b/.test(
      textUpper
    ) ||
      /^(?:BSPF|BSPM|JICF|JICM|ORFSF|ORFSM|ORSAE|METF|METM|FL3|FL6|FL9|NPTM|KOMF)/.test(textUpper) ||
      /^\d{1,2}G(?:S|SP|SH|X|H|M|N|C|P|1|2)?-?\d/.test(textUpper) ||
      /^(?:1AA|1BA|1CA|1SA|1UA|4S|6S)\d{2}/.test(textUpper) ||
      /^(?:FJH|FB|OR|FL|FS|AX)\d{2}B/.test(textUpper) ||
      /^(?:OPK|OPF|IM|MR|MB|MS|MT|M|L)\d{3,4}-/.test(textUpper) ||
      /\b1[0-9A-Z]{2}(?:43|77|79)-\d{1,2}-\d{1,2}\b/.test(textUpper));

  return { isAdapterLike, isHoseFittingLike };
}

function makeJumpResult(
  dashA: string,
  dashB: string,
  roleCtx: { isAdapterLike: boolean; isHoseFittingLike: boolean },
  customLabelA?: string,
  customLabelB?: string
): JumpSizeAnalysis {
  const a = padDash(dashA);
  const b = padDash(dashB);
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  const isJump = a !== b;
  const formattedSize =
    customLabelA && customLabelB
      ? `${customLabelA} × ${customLabelB}`
      : formatJumpSizeDisplay(a, b);
  return {
    isJumpSize: isJump,
    sideADash: a,
    sideBDash: b,
    sideALabel: customLabelA || `-${a}`,
    sideBLabel: customLabelB || `-${b}`,
    formattedSize,
    compactPairKey: isJump ? `${a}x${b}` : a,
    unorderedPairKey: isJump ? `${lo}~${hi}` : a,
    classificationHint: isJump
      ? roleCtx.isHoseFittingLike
        ? 'Jump-Size Hose Fitting'
        : 'Jump-Size Adapter / Reducer'
      : null,
    isAdapterLike: roleCtx.isAdapterLike,
    isHoseFittingLike: roleCtx.isHoseFittingLike,
  };
}

function parseSizeString(
  sizeStr: string,
  roleCtx: { isAdapterLike: boolean; isHoseFittingLike: boolean }
): JumpSizeAnalysis | null {
  const clean = sizeStr.trim().toUpperCase();
  if (!clean) return null;

  // Strip parenthetical inch clarifications like "-12 × -10 (3/4" × 5/8")" for dash extraction first,
  // but keep a copy for fractional inch fallback.
  const withoutParens = clean.replace(/\([^)]*\)/g, ' ').trim();

  // 1. Metric tube OD × Dash size (e.g. "18mm × -12", "15mm x -10")
  const metricDash = withoutParens.match(/(\d{1,2})\s*MM\s*[X×/]\s*-?(\d{1,2})\b/);
  if (metricDash) {
    const mm = padDash(metricDash[1]);
    const hoseDash = padDash(metricDash[2]);
    if (isValidDash(hoseDash)) {
      const nominalSet = DIN_TUBE_TO_NOMINAL_DASH[mm];
      const isNominalMatch = nominalSet ? nominalSet.includes(hoseDash) : false;
      if (!isNominalMatch) {
        const res = makeJumpResult(
          mm,
          hoseDash,
          roleCtx,
          `${Number(mm)}mm`,
          DASH_TO_INCH[hoseDash] ? `-${hoseDash} (${DASH_TO_INCH[hoseDash]})` : `-${hoseDash}`
        );
        return {
          ...res,
          isJumpSize: true,
          compactPairKey: `${mm}mmx${hoseDash}`,
          unorderedPairKey: `${mm}mm~${hoseDash}`,
          classificationHint: roleCtx.isHoseFittingLike
            ? 'Jump-Size Hose Fitting'
            : 'Jump-Size Adapter / Reducer',
        };
      }
      return {
        isJumpSize: false,
        sideADash: hoseDash,
        formattedSize: clean,
        compactPairKey: hoseDash,
        unorderedPairKey: hoseDash,
        classificationHint: null,
        ...roleCtx,
      };
    }
  }

  // 2. Metric × Metric (e.g. "M22 × M18", "22mm × 18mm")
  const metricPair = withoutParens.match(/M?(\d{2})\s*(?:MM)?\s*(?:X|×|TO|\/)\s*M?(\d{2})\s*(?:MM)?\b/);
  if (metricPair && (withoutParens.includes('MM') || /\bM\d{2}/.test(withoutParens))) {
    const m1 = metricPair[1];
    const m2 = metricPair[2];
    if (m1 !== m2) {
      return {
        isJumpSize: true,
        sideADash: m1,
        sideBDash: m2,
        sideALabel: `${m1}mm`,
        sideBLabel: `${m2}mm`,
        formattedSize: clean,
        compactPairKey: `${m1}mmx${m2}mm`,
        unorderedPairKey: [m1, m2].sort().join('~') + 'mm',
        classificationHint: roleCtx.isHoseFittingLike
          ? 'Jump-Size Hose Fitting'
          : 'Jump-Size Adapter / Reducer',
        ...roleCtx,
      };
    }
  }

  // 3. Dash pair in size string (e.g. "-12 × -10", "-12 x -10", "-12/-10", "-12 to -10", "12-10")
  // Guard against fractional inches like "3/4-16" or "1-1/4"
  const safeForDashPair = withoutParens.replace(/\d+\s*\/\s*\d+/g, ' ');
  const dashPair = safeForDashPair.match(
    /(?:^|[\s(])-?(\d{1,2})\s*(?:X|×|TO|\/|-)\s*-?(\d{1,2})(?:$|[\s),])/
  );
  if (dashPair && isValidDash(dashPair[1]) && isValidDash(dashPair[2])) {
    const a = padDash(dashPair[1]);
    const b = padDash(dashPair[2]);
    if (a !== b) {
      return makeJumpResult(a, b, roleCtx);
    }
    return {
      isJumpSize: false,
      sideADash: a,
      formattedSize: formatSingleDash(a),
      compactPairKey: a,
      unorderedPairKey: a,
      classificationHint: null,
      ...roleCtx,
    };
  }

  // 4. Imperial fraction pairs in size string (e.g. "3/4\" × 5/8\"", "1\" to 3/4\"")
  const fracPair = clean.match(
    /(\d+(?:[-\s]\d+\/\d+|\/\d+)?)\s*(?:"|IN)?\s*(?:X|×|TO)\s*(\d+(?:[-\s]\d+\/\d+|\/\d+)?)\s*(?:"|IN)?/
  );
  if (fracPair) {
    const aDash = FRACTION_TO_DASH[fracPair[1].trim()];
    const bDash = FRACTION_TO_DASH[fracPair[2].trim()];
    if (aDash && bDash && aDash !== bDash) {
      return makeJumpResult(aDash, bDash, roleCtx);
    }
  }

  // 5. Single dash in size string
  const single = safeForDashPair.match(/(?:^|\s)-?(\d{1,2})(?:\b|\s|$)/);
  if (single && isValidDash(single[1])) {
    const d = padDash(single[1]);
    return {
      isJumpSize: false,
      sideADash: d,
      formattedSize: formatSingleDash(d),
      compactPairKey: d,
      unorderedPairKey: d,
      classificationHint: null,
      ...roleCtx,
    };
  }

  return null;
}

function parseCodeJumpSize(
  rawCode: string,
  roleCtx: { isAdapterLike: boolean; isHoseFittingLike: boolean }
): JumpSizeAnalysis | null {
  const upper = rawCode.trim().toUpperCase();
  if (!upper) return null;

  // A. Weatherhead / Hazmat WC / WTF series: WC5205X12X10, C5205X4X2, C5015-12-10, WC52051210
  const wcMatch = upper.match(
    /\b(?:W?C|W?TF)(?:3069|3109|3309|5015|5205|5305|5315|5325|3507|3708|3709|5355|5365|5405|5506|5705|5706|5707)[-\sX]?(\d{1,2})[-\sX](\d{1,2})\b/
  );
  if (wcMatch && isValidDash(wcMatch[1]) && isValidDash(wcMatch[2])) {
    return makeJumpResult(wcMatch[1], wcMatch[2], { ...roleCtx, isAdapterLike: true });
  }
  const wcCompact = upper.match(
    /\b(?:W?C|W?TF)(?:3069|3109|3309|5015|5205|5305|5315|5325|3507|3708|3709|5355|5365|5405|5506|5705|5706|5707)(\d{2})(\d{2})\b/
  );
  if (wcCompact && isValidDash(wcCompact[1]) && isValidDash(wcCompact[2])) {
    return makeJumpResult(wcCompact[1], wcCompact[2], { ...roleCtx, isAdapterLike: true });
  }

  // B. Hazmat / HAW DIN Metric: METF18L12, METM15L10
  const metMatch = upper.match(/\b(?:METF|METM)(?:45|90)?(\d{2})([LS])-?(\d{2})\b/);
  if (metMatch && isValidDash(metMatch[3])) {
    const mm = metMatch[1];
    const series = metMatch[2];
    const hoseDash = padDash(metMatch[3]);
    const nominalSet = DIN_TUBE_TO_NOMINAL_DASH[mm];
    const isNominalMatch = nominalSet ? nominalSet.includes(hoseDash) : false;
    if (!isNominalMatch) {
      return {
        isJumpSize: true,
        sideADash: mm,
        sideBDash: hoseDash,
        sideALabel: `${Number(mm)}mm (${series})`,
        sideBLabel: `-${hoseDash}`,
        formattedSize: `${Number(mm)}mm × -${hoseDash}`,
        compactPairKey: `${mm}mmx${hoseDash}`,
        unorderedPairKey: `${mm}mm~${hoseDash}`,
        classificationHint: 'Jump-Size Hose Fitting',
        isAdapterLike: false,
        isHoseFittingLike: true,
      };
    }
  }

  // C. Hazmat / HAW / Intertraco 4-digit coded fittings & adapters
  const hawPair = upper.match(
    /\b(?:BSPF|BSPM|JICF|JICM|ORFSF|ORFSM|ORSAE|FL3|FL6|FL9|NPTM|KOMF|KWBB|D1BJ|DIBJ|D1B|DIB|BF)(?:45|90)?[-\s]?(\d{2})[-\s]?(\d{2})\b/
  );
  if (hawPair && isValidDash(hawPair[1]) && isValidDash(hawPair[2])) {
    const isAdapterPrefix = /\b(?:D1BJ|DIBJ|D1B|DIB|BF|KWBB)/.test(upper);
    return makeJumpResult(hawPair[1], hawPair[2], {
      isAdapterLike: isAdapterPrefix || roleCtx.isAdapterLike,
      isHoseFittingLike: !isAdapterPrefix && (roleCtx.isHoseFittingLike || true),
    });
  }

  // D. Gates hose couplings (12GS10FJX, 12GS-10FLH90M, 12G-10MB, 8G-10MP) & adapters (G60401-1210, G64000-12-10)
  const gatesHose = upper.match(
    /\b(\d{1,2})G(?:S|SP|SH|X|H|M|N|C|P|1|2)?-?(\d{1,2})(?:FJX|FJ|MJ|MBSP|FBSP|FORFS|FFOR|MORFS|FLH|FL|MB|MP|FP|FDL|FDS|KMT)(?:45|90|[MS]|X)*\b/
  );
  if (gatesHose && isValidDash(gatesHose[1]) && isValidDash(gatesHose[2])) {
    return makeJumpResult(gatesHose[1], gatesHose[2], {
      isAdapterLike: false,
      isHoseFittingLike: true,
    });
  }
  const gatesAdapter = upper.match(/\bG(?:60|63|64|65|73)\d{3}-(\d{2})-?(\d{2})\b/);
  if (gatesAdapter && isValidDash(gatesAdapter[1]) && isValidDash(gatesAdapter[2])) {
    return makeJumpResult(gatesAdapter[1], gatesAdapter[2], {
      isAdapterLike: true,
      isHoseFittingLike: false,
    });
  }

  // E. Aeroquip / Danfoss (1AA10FJ12, 1BA12FJ10, 1CA12MP10)
  const aero = upper.match(
    /\b(?:1AA|1BA|1CA|1SA|1UA|4S|6S)(\d{2})(?:FJ|FR|FS|MB|MP|FLH|FL|DKL|DKS)(\d{2})\b/
  );
  if (aero && isValidDash(aero[1]) && isValidDash(aero[2])) {
    return makeJumpResult(aero[1], aero[2], {
      isAdapterLike: false,
      isHoseFittingLike: true,
    });
  }

  // F. Intertraco B-series inserts (FJH11B-12-10, FB93B-12-10, OR13B-12-10, AX10B-12-10)
  const interB = upper.match(/\b(?:FJH|FB|OR|FL|FS|AX)\d{2}B-(\d{2})-(\d{2})\b/);
  if (interB && isValidDash(interB[1]) && isValidDash(interB[2])) {
    return makeJumpResult(interB[1], interB[2], {
      isAdapterLike: false,
      isHoseFittingLike: true,
    });
  }

  // G. Manuli dash-dash (MS0813-03-04, M23321-40-48, M20512-12-10) — exclude DIN series (10..21) where 2nd number is metric thread mm
  const manuli = upper.match(
    /\b(?:OPK|OPF|IM|MR|MB|MS|MT|MF|M[123478]|L[123478])(\d{2})\d{1,2}-(\d{2})-(\d{2})\b/
  );
  if (manuli && isValidDash(manuli[2]) && isValidDash(manuli[3])) {
    const conn = Number(manuli[1]);
    const isDinConn = conn >= 10 && conn <= 21;
    if (!isDinConn) {
      return makeJumpResult(manuli[2], manuli[3], {
        isAdapterLike: false,
        isHoseFittingLike: true,
      });
    }
  }

  // H. Jachris RED / NIP adapters (RED 12FJS10J, RED 10F-JS06J, 10F-JS06J, NIP 12J10N, NIP 06J08N)
  const jachrisAdapter =
    upper.match(/\b(?:NIP|RED)\s*(\d{2})[A-Z]{1,2}-?[A-Z]{0,3}(\d{2})[A-Z]{0,4}\b/) ||
    upper.match(/\b(\d{2})F-?JS(\d{2})J\b/);
  if (jachrisAdapter && isValidDash(jachrisAdapter[1]) && isValidDash(jachrisAdapter[2])) {
    return makeJumpResult(jachrisAdapter[1], jachrisAdapter[2], {
      isAdapterLike: true,
      isHoseFittingLike: false,
    });
  }

  // I. Fluiconnecto reducing bush / adapters (5TB/48-32, A562409-1612)
  const fluiBush = upper.match(/\b5TB\/(\d{2})-(\d{2})\b/);
  if (fluiBush && isValidDash(fluiBush[1]) && isValidDash(fluiBush[2])) {
    return makeJumpResult(fluiBush[1], fluiBush[2], {
      isAdapterLike: true,
      isHoseFittingLike: false,
    });
  }

  // J. Parker 43/77/79 series fittings (10643-12-10) & Triple-Lok adapters (12-10 CTX, 12-10 F5OX)
  // Note: Parker puts END size first and HOSE size second on 43/77/79 (except DIN tube mm series 1CA43/1CF43/1C343/1C443/1C943)
  const parkerCrimp = upper.match(/\b(1[0-9A-Z]{2})(?:43|77|79)-(\d{1,2})-(\d{1,2})\b/);
  if (parkerCrimp) {
    const pfx = parkerCrimp[1];
    const isDinMetricSeries = /^1C[A349F]$/.test(pfx);
    if (!isDinMetricSeries && isValidDash(parkerCrimp[2]) && isValidDash(parkerCrimp[3])) {
      return makeJumpResult(parkerCrimp[3], parkerCrimp[2], {
        isAdapterLike: false,
        isHoseFittingLike: true,
      });
    }
  }
  const parkerAdapt = upper.match(/\b(\d{1,2})-(\d{1,2})\s*(?:CTX|VTX|F5OX|F6X|C5OX|V5OX)\b/);
  if (parkerAdapt && isValidDash(parkerAdapt[1]) && isValidDash(parkerAdapt[2])) {
    return makeJumpResult(parkerAdapt[1], parkerAdapt[2], {
      isAdapterLike: true,
      isHoseFittingLike: false,
    });
  }

  return null;
}

function parseDescriptionJumpSize(
  textUpper: string,
  roleCtx: { isAdapterLike: boolean; isHoseFittingLike: boolean }
): JumpSizeAnalysis | null {
  if (!textUpper) return null;

  // Strip thread TPI patterns like 7/16"-20, 1-1/16"-12, M22x1.5, 3000 PSI, angles, roll lengths (X 90M)
  const sanitized = textUpper
    .replace(/\d+(?:-\d+\/\d+|\/\d+)?\s*"?\s*-\s*\d+\s*(?:UNF?|UNS|UNRF|NPTF?|BSP[PT]?|ORFS)?/g, ' ')
    .replace(/\bM\d{1,2}\s*[X×]\s*\d+(?:\.\d+)?/g, ' ')
    .replace(/\b\d+\s*(?:PSI|BAR|DEG|°|MM)\b/g, ' ')
    .replace(/\bX\s*\d+\s*M\b/g, ' ');

  // 1. Explicit "from -12 to -10", "-12 on one side to -10", "-12 x -10", "-12/-10", "12-10 reducer"
  const explicitPatterns: RegExp[] = [
    /(?:^|[\s,;(/])-(\d{1,2})\b[^.\n]{0,28}?\b(?:TO|INTO|ON\s+ONE\s+SIDE\s+TO)\s+-?(\d{1,2})\b/,
    /(?:^|[\s,;(])-?(\d{1,2})\s*(?:X|×|\/)\s*-?(\d{1,2})(?=$|[\s,;)])/,
    /(?:^|[\s,;(])-(\d{1,2})\s*-\s*(\d{1,2})(?=$|[\s,;)])/,
    /\b(\d{2})-(\d{2})\s+(?:ADAPT(?:OR|ER)?|REDUCER|EXPANDER|BUSHING|NIPPLE|JIC|BSP|ORFS|NPT|DIN|FLANGE)\b/,
  ];

  for (const re of explicitPatterns) {
    const m = sanitized.match(re);
    if (m && isValidDash(m[1]) && isValidDash(m[2])) {
      const a = padDash(m[1]);
      const b = padDash(m[2]);
      if (a !== b) {
        return makeJumpResult(a, b, roleCtx);
      }
    }
  }

  // 2. Fractional inch pairs in descriptions: e.g. '3/4" TO 5/8"', '3/4" X 5/8"', '1" TO 3/4"'
  const fracPair = textUpper.match(
    /\b(\d+(?:-\d+\/\d+|\/\d+)?)\s*(?:"|IN)?\s*(?:X|×|TO)\s*(\d+(?:-\d+\/\d+|\/\d+)?)\s*(?:"|IN)\b/
  );
  if (fracPair) {
    const aDash = FRACTION_TO_DASH[fracPair[1].trim()];
    const bDash = FRACTION_TO_DASH[fracPair[2].trim()];
    if (aDash && bDash && aDash !== bDash) {
      return makeJumpResult(aDash, bDash, roleCtx);
    }
  }

  return null;
}

/**
 * Identifies whether a fitting/adapter has unequal end sizes (a "jump size", e.g., -12 on one side
 * to -10 on the other) across size strings, multi-brand part codes, or order descriptions.
 */
export function analyzeJumpSize(input: {
  size?: string;
  code?: string;
  description?: string;
  connectionType?: string;
  category?: string;
}): JumpSizeAnalysis {
  const combinedContext = [
    input.category || '',
    input.connectionType || '',
    input.description || '',
    input.code || '',
  ]
    .join(' ')
    .toUpperCase();
  const roleCtx = detectRoleContext(combinedContext);

  if (input.size) {
    const parsedSize = parseSizeString(input.size, roleCtx);
    if (parsedSize && parsedSize.isJumpSize) {
      return parsedSize;
    }
  }

  if (input.code) {
    const fromCode = parseCodeJumpSize(input.code, roleCtx);
    if (fromCode && fromCode.isJumpSize) {
      return fromCode;
    }
  }

  if (input.description) {
    const fromDesc = parseDescriptionJumpSize(input.description.toUpperCase(), roleCtx);
    if (fromDesc && fromDesc.isJumpSize) {
      return fromDesc;
    }
  }

  if (input.size) {
    const single = parseSizeString(input.size, roleCtx);
    if (single) return single;
  }

  return {
    isJumpSize: false,
    formattedSize: (input.size || '').trim(),
    compactPairKey: '',
    unorderedPairKey: '',
    classificationHint: null,
    ...roleCtx,
  };
}

/**
 * Returns deterministic bucket keys for cross-brand spec matching so jump-size parts (-12 × -10)
 * match each other without colliding with straight single-size (-12) buckets.
 */
export function extractSizeBucketKeys(
  sizeStr: string | undefined,
  codeHint?: string
): {
  primaryKey: string;
  unorderedKey: string;
  isJumpSize: boolean;
} {
  const analysis = analyzeJumpSize({ size: sizeStr, code: codeHint });
  if (analysis.compactPairKey) {
    return {
      primaryKey: analysis.compactPairKey,
      unorderedKey: analysis.unorderedPairKey || analysis.compactPairKey,
      isJumpSize: analysis.isJumpSize,
    };
  }
  const m = (sizeStr || '').match(/-?(\d{1,2})/);
  const fallback = m ? padDash(m[1]) : '';
  return {
    primaryKey: fallback,
    unorderedKey: fallback,
    isJumpSize: false,
  };
}
