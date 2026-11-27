import { FittingInput, StockMainCategory } from '../types/fitting';

export const MANULI_HOSES_CSV_PATH =
  '/assets/aistudio/Manuli_Catalogue_Extraction-Hydraulic_Hoses_e9794c7e.csv';
export const MANULI_FITTINGS_CSV_PATH =
  '/assets/aistudio/Manuli_Catalogue_Extraction-Hydraulic_Fittings_41a2d88d.csv';

export function parseManuliCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch !== '\r') {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const MM_TO_IMPERIAL_SIZE: Record<string, { dash: string; inch: string; dn: string }> = {
  '05': { dash: '-3', inch: '3/16"', dn: 'DN5' },
  '06': { dash: '-4', inch: '1/4"', dn: 'DN6' },
  '08': { dash: '-5', inch: '5/16"', dn: 'DN8' },
  '10': { dash: '-6', inch: '3/8"', dn: 'DN10' },
  '12': { dash: '-8', inch: '1/2"', dn: 'DN12' },
  '16': { dash: '-10', inch: '5/8"', dn: 'DN16' },
  '19': { dash: '-12', inch: '3/4"', dn: 'DN19' },
  '22': { dash: '-14', inch: '7/8"', dn: 'DN22' },
  '25': { dash: '-16', inch: '1"', dn: 'DN25' },
  '28': { dash: '-18', inch: '1-1/8"', dn: 'DN28' },
  '31': { dash: '-20', inch: '1-1/4"', dn: 'DN31' },
  '32': { dash: '-20', inch: '1-1/4"', dn: 'DN32' },
  '35': { dash: '-22', inch: '1-3/8"', dn: 'DN35' },
  '38': { dash: '-24', inch: '1-1/2"', dn: 'DN38' },
  '40': { dash: '-25', inch: '1-1/2"', dn: 'DN40' },
  '46': { dash: '-28', inch: '1-3/4"', dn: 'DN46' },
  '51': { dash: '-32', inch: '2"', dn: 'DN51' },
  '60': { dash: '-38', inch: '2-3/8"', dn: 'DN60' },
  '63': { dash: '-40', inch: '2-1/2"', dn: 'DN63' },
  '76': { dash: '-48', inch: '3"', dn: 'DN76' },
  '89': { dash: '-56', inch: '3-1/2"', dn: 'DN89' },
  '102': { dash: '-64', inch: '4"', dn: 'DN102' },
};

function parseManuliHoseSize(code: string): { dash: string; inch: string; dn: string } | null {
  const m3 = code.match(/(?:A|\d)(\d{2})$/) || code.match(/(\d{3})$/);
  if (code.endsWith('102')) return MM_TO_IMPERIAL_SIZE['102'];
  if (m3) {
    const mm = m3[1];
    if (MM_TO_IMPERIAL_SIZE[mm]) return MM_TO_IMPERIAL_SIZE[mm];
  }
  return null;
}

const HOSE_DESC_COMPLETIONS: Array<[RegExp, string]> = [
  [/medium pressure lines with installation$/i, 'Medium pressure lines for tight installation routing'],
  [/low-medium pressure lines with installation$/i, 'Low-medium pressure lines for tight installation routing'],
  [/low and medium pressure hydraulic lines with installation$/i, 'Low and medium pressure hydraulic lines for tight installation routing'],
  [/medium-high pressure lines with installation$/i, 'Medium-high pressure lines for tight installation routing'],
  [/high pressure lines with installation$/i, 'High pressure lines for tight installation routing'],
  [/medium and high pressure hydraulic lines with installation$/i, 'Medium and high pressure hydraulic lines for tight installation routing'],
  [/low-medium pressure lines, return lines, in$/i, 'Low-medium pressure hydraulic & return lines in severe conditions'],
  [/medium-high pressure lines in severe$/i, 'Medium-high pressure hydraulic lines in severe operating conditions'],
  [/very high pressure power lines in severe$/i, 'Very high pressure power lines in severe operating conditions'],
  [/high pressure power lines in severe$/i, 'High pressure power lines in severe operating conditions'],
  [/very high pressure hydraulic lines in severe$/i, 'Very high pressure hydraulic lines in severe operating conditions'],
  [/heavy duty power lines in severe environmental$/i, 'Heavy duty power lines in severe environmental conditions'],
  [/heavy duty pressure lines, hydrostatic transmissions,$/i, 'Heavy duty pressure lines & hydrostatic transmissions'],
  [/heavy duty power lines, hydrostatic$/i, 'Heavy duty power lines & hydrostatic transmissions'],
  [/high flow rates,$/i, 'High flow rate hydraulic lines'],
  [/general hydraulics with high flow rates, mine hydraulic$/i, 'General & mining hydraulic lines with high flow rates'],
  [/suction and return lines in hydraulic systems with high$/i, 'Suction and return hydraulic lines with high flow rates'],
  [/low-medium pressure lines in extreme$/i, 'Low-medium pressure lines in extreme high-temperature service'],
  [/medium-high pressure lines in extreme$/i, 'Medium-high pressure lines in extreme high-temperature service'],
  [/oil cooling systems, automatic transmissions with$/i, 'Oil cooling systems & automatic transmissions at extreme temperature'],
  [/medium pressure hydraulic lines for general hydraulics in$/i, 'Medium pressure hydraulic lines for extreme cold environments'],
  [/high pressure hydraulic lines for general hydraulics in$/i, 'High pressure hydraulic lines for extreme cold environments'],
  [/low pressure lines, pilot lines, auxiliary$/i, 'Low pressure, pilot & auxiliary hydraulic lines'],
  [/push-on hose for low pressure lines, return lines, drain$/i, 'Push-on hose for low pressure, return & drain lines'],
  [/designed for use in areas where the$/i, 'Protective high-pressure hydraulic line for high-hazard zones'],
  [/liquid concrete, bentonite, for jet grouting \(very high$/i, 'Very high pressure liquid concrete, bentonite & jet grouting lines'],
  [/hose range dedicated to aerial lifts, platforms,$/i, 'Compact hydraulic hose dedicated to aerial lifts & platforms'],
  [/use in fire suppression systems of off-road vehicles,$/i, 'Fire suppression systems for off-road & mining vehicles'],
  [/lubrication lines, auxiliary systems with transmission oils$/i, 'Lubrication & auxiliary lines for transmission oils'],
  [/heavy duty power lines in China coal mines,$/i, 'Heavy duty hydraulic power lines for underground coal mines'],
];

function cleanHoseSummary(rawDesc: string, family: string): string {
  let text = rawDesc.trim();
  const prefix = `${family}: `;
  if (text.toUpperCase().startsWith(prefix.toUpperCase())) {
    text = text.slice(prefix.length).trim();
  }
  text = text.replace(/^Manuli hydraulic hose;\s*/i, '').trim();
  text = text.replace(/^Hydraulics:\s*/i, '').trim();
  text = text.replace(/[,;:\s]+$/, '').trim();

  // Check if original (without stripping trailing comma) matches known cutoffs
  const rawBody = rawDesc
    .replace(new RegExp(`^${family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\s*`, 'i'), '')
    .replace(/^Manuli hydraulic hose;\s*/i, '')
    .replace(/^Hydraulics:\s*/i, '')
    .trim();

  for (const [pattern, replacement] of HOSE_DESC_COMPLETIONS) {
    if (pattern.test(rawBody)) {
      text = replacement;
      break;
    }
  }

  if (!text) return 'High-performance Manuli hydraulic hose';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function classifyManuliHoseSubcategory(family: string, code: string): string {
  const f = family.toUpperCase();
  if (f.includes('R4') || f.includes('XTRAFLOW/HT') || f.includes('SUCTION')) {
    return 'Suction and return hoses';
  }
  if (f.includes('EXTREME HIGH TEMPERATURE') || f.includes('EXTREME COLD') || f === 'EXTREME TEMPERATURE') {
    return 'Low-temperature and high-temperature hoses';
  }
  if (
    f.includes('PUSH-ON') ||
    f.includes('GOLDENGUARD') ||
    f.includes('GOLDENARMOUR') ||
    f.includes('GOLDENMINE') ||
    f.includes('RAILWAY') ||
    f.includes('FIRE SUPPRESSION') ||
    f.includes('LUBRICATION') ||
    f.includes('EXTREME STATIC') ||
    f.includes('DIAMONDSPIR/62')
  ) {
    return 'Special application hoses';
  }
  if (
    f.includes('4SH') ||
    f.includes('4SP') ||
    f.includes('4WS') ||
    f.includes('DIAMONDSPIR') ||
    f.includes('ROCKMASTER/12') ||
    f.includes('ROCKMASTER/13') ||
    f.includes('ROCKMASTER/15') ||
    f.includes('VERY HIGH PRESSURE') ||
    f.includes('ANACONDA') ||
    code.startsWith('H10')
  ) {
    return '4-wire spiral hoses';
  }
  if (
    f.includes('1SN') ||
    f.includes('1SC') ||
    f.includes('MULTITEX') ||
    f.includes('MASTERTEX') ||
    f.includes('ASTRO/2') ||
    f.includes('COVER')
  ) {
    return '1-wire braid hoses';
  }
  if (
    f.includes('2SN') ||
    f.includes('2SC') ||
    f.includes('2ST') ||
    f.includes('2WB') ||
    f.includes('HARVESTER') ||
    f.includes('LYTE-FLEX') ||
    f.includes('INFINITY') ||
    f.includes('ASTRO/3') ||
    f.includes('SYNERGY') ||
    f.includes('ROCKMASTER/2')
  ) {
    return '2-wire braid hoses';
  }
  if (code.startsWith('H11')) return 'High-pressure hydraulic hoses';
  return '2-wire braid hoses';
}

export function buildManuliHoseInputs(csvText: string): FittingInput[] {
  const rows = parseManuliCsvRows(csvText);
  const seen = new Set<string>();
  const results: FittingInput[] = [];

  for (let i = 1; i < rows.length; i++) {
    const [rawFamily = '', rawCode = '', rawDesc = '', , rawPage = ''] = rows[i];
    const family = rawFamily.trim();
    const code = rawCode.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);

    const sizeInfo = parseManuliHoseSize(code);
    const cleanSummary = cleanHoseSummary(rawDesc, family);
    const subcategory = classifyManuliHoseSubcategory(family, code);
    const sizeText = sizeInfo ? ` ${sizeInfo.inch} (${sizeInfo.dash} / ${sizeInfo.dn})` : '';
    const oneLineDescription = `Manuli ${family}${sizeText} hydraulic hose — ${cleanSummary} (${code})`.slice(
      0,
      500
    );

    results.push({
      jachrisCode: '',
      regularCode: code.slice(0, 120),
      category: 'Hose',
      description: oneLineDescription,
      size: sizeInfo ? sizeInfo.dash : '',
      angle: 'Not applicable',
      hoseType: family.slice(0, 80),
      gatesCode: '',
      supplierItemCode: code.slice(0, 80),
      threadType: 'Hydraulic hose',
      connectionType: subcategory,
      technicalNotes: `Manuli Hydraulics Catalogue${rawPage ? ` (p. ${rawPage.trim()})` : ''} · Family: ${family} · ${cleanSummary}`.slice(
        0,
        1500
      ),
      isSample: false,
      brand: 'Manuli',
      uom: 'MTR',
      mainCategory: 'Hydraulic hoses',
      subcategory,
    });
  }

  return results;
}

interface ManuliFittingClassification {
  category: string;
  mainCategory: StockMainCategory;
  subcategory: string;
  connectionLabel: string;
  threadType: string;
  angle: string;
  hoseType: string;
  size: string;
}

function formatManuliDashSize(code: string): string {
  const parts = code.split('-').slice(1);
  if (parts.length === 0) return '';
  if (parts.length >= 2 && /^\d{2}$/.test(parts[0]) && /^\d{2}$/.test(parts[1])) {
    const a = parts[0];
    const b = parts[1].replace(/GX$/i, '');
    return a === b ? `-${a}` : `-${a} × -${b}`;
  }
  const cleaned = parts.join('-').replace(/GX$/i, '');
  const mPair = cleaned.match(/^(\d{2})A?(\d{2,4})$/i);
  if (mPair) {
    return `-${mPair[1]}`;
  }
  const mSingle = cleaned.match(/^(\d{2})$/);
  if (mSingle) {
    return `-${mSingle[1]}`;
  }
  return `-${cleaned}`.slice(0, 20);
}

function inferAngleFromDigit(angleDigit: string | undefined, code: string): string {
  if (/LONGDROP/i.test(code)) return '90°';
  switch (angleDigit) {
    case '0':
    case '1':
      return 'Straight';
    case '2':
      return '22.5°';
    case '3':
      return '30°';
    case '4':
    case '5':
      return '45°';
    case '6':
      return '60°';
    case '7':
      return '75°';
    case '8':
    case '9':
      return '90°';
    default:
      return 'Straight';
  }
}

function angleLabelForSubcategory(angle: string, fallbackSubcat: string): string {
  if (angle === '90°') return '90-degree fittings';
  if (angle === '45°') return '45-degree fittings';
  return fallbackSubcat;
}

function mapConnectionCode(
  seriesGroupDigit: string,
  connDigits: string,
  angleDigit: string | undefined,
  familyName: string,
  code: string
): Omit<ManuliFittingClassification, 'hoseType' | 'size'> {
  const angle = inferAngleFromDigit(angleDigit, code);
  const angleNote = angle === 'Straight' ? 'Straight' : `${angle} Elbow`;

  // 1. British Standard Pipe & Tapered (05, 06, 07 on 1xx/3xx, 08)
  if (connDigits === '05') {
    const gender = seriesGroupDigit === '1' || seriesGroupDigit === '3' || seriesGroupDigit === '7'
      ? 'Male 60° Cone'
      : 'Female 60° Cone Swivel';
    return {
      category: 'BSP',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'BSP fittings'),
      connectionLabel: `BSPP ${gender} (${angleNote})`,
      threadType: 'BSP (60° Cone)',
      angle,
    };
  }
  if (connDigits === '06') {
    const gender = seriesGroupDigit === '1' || seriesGroupDigit === '3' ? 'Male Flat Seat' : 'Female Flat Seat';
    return {
      category: 'BSP',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'BSP fittings'),
      connectionLabel: `BSPP ${gender} (${angleNote})`,
      threadType: 'BSPP Flat Seat',
      angle,
    };
  }
  if (connDigits === '07') {
    // 107 / 307 = BSPT Male Tapered; 207 = JIS Metric 60° Cone Female
    if (seriesGroupDigit === '2') {
      return {
        category: 'Komatsu / Japanese cone',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: angleLabelForSubcategory(angle, 'Metric fittings'),
        connectionLabel: `JIS / Komatsu Metric 60° Cone Female (${angleNote})`,
        threadType: 'JIS / Komatsu 30°/60°',
        angle,
      };
    }
    return {
      category: 'BSP',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'BSP fittings'),
      connectionLabel: `BSPT Male Tapered (${angleNote})`,
      threadType: 'BSPT Tapered',
      angle,
    };
  }
  if (connDigits === '08') {
    return {
      category: 'BSP',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'BSP fittings'),
      connectionLabel: `BSPP Female 60° Cone w/ O-Ring (${angleNote})`,
      threadType: 'BSP (60° Cone + O-Ring)',
      angle,
    };
  }

  // 2. DIN / Metric 24° Cone & Standpipe (10..21)
  if (
    connDigits === '10' ||
    connDigits === '11' ||
    connDigits === '12' ||
    connDigits === '13' ||
    connDigits === '15' ||
    connDigits === '16' ||
    connDigits === '17' ||
    connDigits === '18' ||
    connDigits === '19' ||
    connDigits === '20' ||
    connDigits === '21'
  ) {
    const isHeavy =
      connDigits === '12' ||
      connDigits === '16' ||
      connDigits === '18' ||
      connDigits === '20' ||
      connDigits === '21';
    const isStandpipe = connDigits === '13' || connDigits === '17' || connDigits === '18';
    const isMale = seriesGroupDigit === '1' || seriesGroupDigit === '3' || seriesGroupDigit === '7';
    const label = isStandpipe
      ? `DIN Metric Standpipe (${angleNote})`
      : isHeavy
        ? `DIN 24° Heavy Series (DKOS / CES) ${isMale ? 'Male' : 'Female Swivel'} (${angleNote})`
        : `DIN 24° Light Series (DKOL / CEL) ${isMale ? 'Male' : 'Female Swivel'} (${angleNote})`;
    return {
      category: 'DIN',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'DIN fittings'),
      connectionLabel: label,
      threadType: isHeavy ? 'DIN 24° Heavy (DKOS)' : 'DIN 24° Light (DKOL)',
      angle,
    };
  }

  // 3. ORFS O-Ring Face Seal (24, 44, 74)
  if (connDigits === '24' || connDigits === '44' || connDigits === '74') {
    const isMale = seriesGroupDigit === '1' || seriesGroupDigit === '3' || seriesGroupDigit === '7';
    const drop = connDigits === '44' ? ' Long Drop' : connDigits === '74' ? ' Short Drop' : '';
    return {
      category: 'ORFS',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'ORFS fittings'),
      connectionLabel: `ORFS ${isMale ? 'Male' : 'Female Swivel'}${drop} (${angleNote})`,
      threadType: 'ORFS Flat Face',
      angle,
    };
  }

  // 4. JIC 37° Flare (25, 27, 47)
  if (connDigits === '25' || connDigits === '27' || connDigits === '47') {
    const isMale = seriesGroupDigit === '1' || seriesGroupDigit === '3' || seriesGroupDigit === '7';
    const drop = connDigits === '47' ? ' Long Drop' : connDigits === '27' ? ' Double-Hex' : '';
    return {
      category: 'JIC',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'JIC fittings'),
      connectionLabel: `JIC 37° Flare ${isMale ? 'Male' : 'Female Swivel'}${drop} (${angleNote})`,
      threadType: 'JIC 37° Flare',
      angle,
    };
  }

  // 5. SAE 45° Flare (26) -> Adapter / plug
  if (connDigits === '26') {
    return {
      category: 'Adapter / plug',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'Straight adapters'),
      connectionLabel: `SAE 45° Flare Female Swivel (${angleNote})`,
      threadType: 'SAE 45° Flare',
      angle,
    };
  }

  // 6. NPTF / NPSM (28, plus 141 NPTF Swivel Male)
  if (connDigits === '28' || (connDigits === '41' && seriesGroupDigit === '1')) {
    const isMale = seriesGroupDigit === '1' || seriesGroupDigit === '3' || seriesGroupDigit === '7';
    const label =
      connDigits === '41'
        ? `NPTF Male Live Swivel (${angleNote})`
        : isMale
          ? `NPTF Male Rigid (${angleNote})`
          : `NPSM Female 60° Cone Swivel (${angleNote})`;
    return {
      category: 'NPT',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'NPT fittings'),
      connectionLabel: label,
      threadType: isMale ? 'NPTF Tapered' : 'NPSM Swivel',
      angle,
    };
  }

  // 7. SAE O-Ring Boss MORB (30 rigid, 43 swivel) -> Adapter / plug
  if (connDigits === '30' || connDigits === '43') {
    const isSwivel = connDigits === '43';
    return {
      category: 'Adapter / plug',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: isSwivel ? 'Swivel fittings' : angleLabelForSubcategory(angle, 'Straight adapters'),
      connectionLabel: `SAE Male O-Ring Boss (MORB${isSwivel ? ' Swivel' : ''}) (${angleNote})`,
      threadType: 'SAE ORB / UNF',
      angle,
    };
  }

  // 8. SAE Code 61 Flange & Xtraflange (33, 84)
  if (connDigits === '33' || connDigits === '84') {
    const xtra = connDigits === '84' ? 'Xtraflange ' : '';
    return {
      category: 'SAE flange (C61)',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'SAE flange fittings',
      connectionLabel: `SAE Code 61 (3000 PSI) ${xtra}Flange (${angleNote})`,
      threadType: 'SAE Code 61',
      angle,
    };
  }

  // 9. SAE Code 62 Flange, Flange Plus, Supercat & Xtraflange (36, 37, 39, 85)
  if (connDigits === '36' || connDigits === '37' || connDigits === '39' || connDigits === '85') {
    const variant =
      connDigits === '39'
        ? 'Supercat Heavy-Duty Flange'
        : connDigits === '37'
          ? 'Flange Plus Code 62'
          : connDigits === '85'
            ? 'Xtraflange Code 62'
            : 'SAE Code 62 (6000 PSI) Flange';
    return {
      category: 'SAE flange (C62)',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'SAE flange fittings',
      connectionLabel: `${variant} (${angleNote})`,
      threadType: 'SAE Code 62',
      angle,
    };
  }

  // 10. JIS / Komatsu 30° & 60° (38, 40, 41 on 2xx)
  if (connDigits === '38' || connDigits === '40' || connDigits === '41') {
    return {
      category: 'Komatsu / Japanese cone',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: angleLabelForSubcategory(angle, 'Metric fittings'),
      connectionLabel:
        connDigits === '40'
          ? `Komatsu Metric 30° Flare Female (${angleNote})`
          : connDigits === '41'
            ? `JIS Gas (BSPP) 30° Cone Female (${angleNote})`
            : `JIS B8363 Japanese 30° Cone Female (${angleNote})`,
      threadType: 'JIS / Komatsu 30°',
      angle,
    };
  }

  // 11. Inline Hose Splices (M10050 / M30050 / M70050) & Welding Tails (M49510WL / M89510WL)
  if (connDigits === '00') {
    return {
      category: 'Adapter / plug',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'Straight adapters',
      connectionLabel: 'Inline Double Hose Splice Connector',
      threadType: 'Hose-to-Hose Splice',
      angle: 'Straight',
    };
  }
  if (connDigits === '95') {
    return {
      category: 'Adapter / plug',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'Straight adapters',
      connectionLabel: 'Butt-Weld Hose Tail Fitting',
      threadType: 'Weld-On Tail',
      angle: 'Straight',
    };
  }

  return {
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: familyName || 'Other fittings',
    connectionLabel: `${familyName} Hydraulic Fitting`,
    threadType: '',
    angle,
  };
}

function classifyManuliFitting(
  code: string,
  csvFamily: string,
  csvDesc: string
): ManuliFittingClassification {
  const upper = code.toUpperCase();
  const base = upper.split('-')[0];
  const size = formatManuliDashSize(upper);
  const famUpper = csvFamily.toUpperCase();

  // 1. Ferrules & Interlock Collars
  if (
    /^M0(?:01|03|08|09|15|16|18|19|24|26|27|28|29|33|34|35|54|55)/.test(base) ||
    /^IM0(?:15|16|18|19)/.test(base)
  ) {
    const isSS = base.startsWith('IM');
    const isGx = upper.includes('GX');
    const ferruleFam =
      base.startsWith('M001') || base.startsWith('M009') || base.startsWith('M024')
        ? 'Minifit'
        : base.startsWith('M003') || base.startsWith('M008') || base.startsWith('M033') || base.startsWith('M034') || base.startsWith('M035')
          ? 'Multifit'
          : base.startsWith('M054') || base.startsWith('M055')
            ? isGx
              ? 'Spiralfit GX'
              : 'Spiralfit'
            : base.startsWith('M026') || base.startsWith('M027') || base.startsWith('M028') || base.startsWith('M029')
              ? 'Interlock Super'
              : isSS
                ? 'Interlock Plus (Stainless)'
                : 'Interlock Plus';
    return {
      category: 'Hose ferrule',
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose connectors',
      connectionLabel: `${ferruleFam} Swaged Ferrule / Interlock Collar`,
      threadType: 'Crimp Ferrule',
      angle: 'Not applicable',
      hoseType: ferruleFam,
      size,
    };
  }

  // 2. EasyFit / FastFit / FastFit Disconnectable Quick Connectors
  if (
    famUpper.includes('EASYFIT') ||
    famUpper.includes('FASTFIT') ||
    /^M[1237]2H|^M[137]3H|^M14H|^A52\d|^A54\d|^A57\d|^O82H/.test(base)
  ) {
    const qType = famUpper.includes('DISCONNECTABLE')
      ? 'FastFit Disconnectable'
      : famUpper.includes('FASTFIT')
        ? 'FastFit'
        : 'EasyFit';
    const angle = base.includes('H90') || base.includes('92H') || base.includes('93H') || base.includes('94H')
      ? '90°'
      : base.includes('H40') || base.includes('40H')
        ? '45°'
        : 'Straight';
    const partRole = base.startsWith('O82H')
      ? 'Retaining Staple / Clip'
      : base.startsWith('A5')
        ? 'Cartridge / Port Adapter'
        : 'Axial Push-Fit Plug Connector';
    return {
      category: 'Quick coupler',
      mainCategory: 'Hydraulic couplings',
      subcategory: 'Quick couplers',
      connectionLabel: `${qType} ${partRole}${angle !== 'Straight' ? ` (${angle})` : ''}`,
      threadType: `${qType} Quick-Connect`,
      angle,
      hoseType: qType,
      size,
    };
  }

  // 3. Accessories & Flange Clamps (O820, O821, IO821, O833, O836, O884, O885, IO84210)
  if (famUpper === 'ACCESSORIES' || /^O8[238]\d|^IO8\d/.test(base)) {
    if (base.startsWith('O833') || base.startsWith('O884')) {
      const label = base.startsWith('O884')
        ? 'Xtraflange Code 61 Clamp Kit'
        : 'SAE Code 61 Split Flange Clamp Halves';
      return {
        category: 'SAE flange (C61)',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'SAE flange fittings',
        connectionLabel: label,
        threadType: 'SAE Code 61',
        angle: 'Not applicable',
        hoseType: 'Accessory',
        size,
      };
    }
    if (base.startsWith('O836') || base.startsWith('O885')) {
      const label = base.startsWith('O885')
        ? 'Xtraflange Code 62 Clamp Kit'
        : 'SAE Code 62 One-Piece / Split Flange Clamps';
      return {
        category: 'SAE flange (C62)',
        mainCategory: 'Hydraulic fittings and adapters',
        subcategory: 'SAE flange fittings',
        connectionLabel: label,
        threadType: 'SAE Code 62',
        angle: 'Not applicable',
        hoseType: 'Accessory',
        size,
      };
    }
    const accLabel = base.startsWith('IO84')
      ? 'Stainless Steel Hose Armour / Spring Guard'
      : 'Hose Protective Sleeve / Armour Accessory';
    return {
      category: 'Other',
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose sleeves',
      connectionLabel: accLabel,
      threadType: 'Hose Accessory',
      angle: 'Not applicable',
      hoseType: 'Accessory',
      size,
    };
  }

  // 4. Banjo Fittings & Banjo Bolts (O203, O209, O802, O808)
  if (base.startsWith('O203') || base.startsWith('O802')) {
    return {
      category: 'BSP',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'BSP fittings',
      connectionLabel: base.startsWith('O802') ? 'BSP Banjo Bolt' : 'BSP Banjo Hose Tail Fitting',
      threadType: 'BSP Banjo',
      angle: '90°',
      hoseType: 'Multifit',
      size,
    };
  }
  if (base.startsWith('O209') || base.startsWith('O808')) {
    return {
      category: 'DIN',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'Metric fittings',
      connectionLabel: base.startsWith('O808') ? 'Metric DIN 7643 Banjo Bolt' : 'Metric DIN Banjo Hose Tail Fitting',
      threadType: 'Metric Banjo',
      angle: '90°',
      hoseType: 'Multifit',
      size,
    };
  }

  // 5. JO29 Interlock Component
  if (base === 'JO29') {
    return {
      category: 'Other',
      mainCategory: 'Hydraulic accessories',
      subcategory: 'Hose connectors',
      connectionLabel: 'Interlock Fitting Assembly Seal / Component',
      threadType: 'Interlock Component',
      angle: 'Not applicable',
      hoseType: csvFamily || 'Interlock Plus',
      size: '',
    };
  }

  // 6. Adjustable Flange (M4364A / M4369A)
  if (famUpper === 'ADJUSTABLE FLANGE' || /^M436[49]A/.test(base)) {
    const angle = base.includes('9A') ? '90°' : '45°';
    return {
      category: 'SAE flange (C62)',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'SAE flange fittings',
      connectionLabel: `Adjustable Rotatable SAE Code 62 Flange (${angle} Elbow)`,
      threadType: 'SAE Code 62',
      angle,
      hoseType: 'Adjustable Flange',
      size,
    };
  }

  // 7. RotoFit Swivel Joints (AR5205 / AR5805 / MR...)
  if (base.startsWith('AR52') || base.startsWith('AR58')) {
    return {
      category: 'Adapter / plug',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'Swivel fittings',
      connectionLabel: base.startsWith('AR52')
        ? 'RotoFit BSP Live Swivel Adapter (90°)'
        : 'RotoFit BSP Live Swivel Port Adapter (Straight)',
      threadType: 'BSP Live Swivel',
      angle: base.startsWith('AR52') ? '90°' : 'Straight',
      hoseType: 'RotoFit Swivel',
      size,
    };
  }

  const mRoto = base.match(/^MR([12348])(\d{2})(\d)/);
  if (mRoto) {
    const mapped = mapConnectionCode(mRoto[1], mRoto[2], mRoto[3], csvFamily, upper);
    return {
      ...mapped,
      subcategory: 'Swivel fittings',
      connectionLabel: `RotoFit Live Swivel ${mapped.connectionLabel}`,
      hoseType: 'RotoFit Swivel',
      size,
    };
  }

  // 8. One-Piece Kompact (OPK) & One-Piece Flat (OPF)
  const mOp = base.match(/^(OPK|OPF)(\d)(\d{2})(\d)/);
  if (mOp) {
    const opName = mOp[1] === 'OPK' ? 'One-Piece Kompact' : 'One-Piece Flat';
    const mapped = mapConnectionCode(mOp[2], mOp[3], mOp[4], opName, upper);
    return {
      ...mapped,
      hoseType: opName,
      size,
    };
  }

  // 9. Interlock Plus Stainless Steel (IM...)
  const mIm = base.match(/^IM(\d)(\d{2})(\d)/);
  if (mIm) {
    const mapped = mapConnectionCode(mIm[1], mIm[2], mIm[3], 'Interlock Plus Stainless', upper);
    return {
      ...mapped,
      connectionLabel: `Stainless Steel ${mapped.connectionLabel}`,
      hoseType: 'Interlock Plus (Stainless)',
      size,
    };
  }

  // 10. Interlock Super (MB...)
  const mMb = base.match(/^MB(\d{2})(\d)/);
  if (mMb) {
    const grp = mMb[1] === '05' || mMb[1] === '36' || mMb[1] === '39' || mMb[1] === '85' ? '2' : '1';
    const mapped = mapConnectionCode(grp, mMb[1], mMb[2], 'Interlock Super', upper);
    return {
      ...mapped,
      hoseType: 'Interlock Super',
      size,
    };
  }

  // 11. Minifit (MS / MT)
  const mMin = base.match(/^M[ST](\d{2})(\d)/);
  if (mMin) {
    const grp = mMin[1] === '07' ? '1' : '2';
    const mapped = mapConnectionCode(grp, mMin[1], mMin[2], 'Minifit', upper);
    return {
      ...mapped,
      hoseType: 'Minifit',
      size,
    };
  }

  // 12. Pushlock (L1 / L2)
  const mPush = base.match(/^L(\d)(\d{2})(\d)/);
  if (mPush) {
    const mapped = mapConnectionCode(mPush[1], mPush[2], mPush[3], 'Pushlock', upper);
    return {
      ...mapped,
      hoseType: 'Pushlock',
      size,
    };
  }

  // 13. Standard Manuli MF / IP / SP / SPGX (M1, M2, M3, M4, M7, M8)
  const mStd = base.match(/^M(\d)(\d{2})(\d)/);
  if (mStd) {
    const famLabel = csvFamily && csvFamily !== 'Other / index item'
      ? upper.includes('GX') && !csvFamily.includes('GX')
        ? `${csvFamily} GX`
        : csvFamily
      : mStd[1] === '1' || mStd[1] === '2'
        ? 'Multifit'
        : mStd[1] === '3' || mStd[1] === '4'
          ? 'Interlock Plus'
          : 'Spiralfit';
    const mapped = mapConnectionCode(mStd[1], mStd[2], mStd[3], famLabel, upper);
    return {
      ...mapped,
      hoseType: famLabel.slice(0, 80),
      size,
    };
  }

  // Fallback
  const upperDesc = csvDesc.toUpperCase();
  if (upperDesc.includes('DIN')) {
    return {
      category: 'DIN',
      mainCategory: 'Hydraulic fittings and adapters',
      subcategory: 'DIN fittings',
      connectionLabel: `${csvFamily} DIN Connection`,
      threadType: 'DIN 24°',
      angle: 'Straight',
      hoseType: csvFamily.slice(0, 80),
      size,
    };
  }
  return {
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Unclassified',
    connectionLabel: `${csvFamily || 'Manuli'} Hydraulic Component`,
    threadType: '',
    angle: 'Straight',
    hoseType: csvFamily.slice(0, 80),
    size,
  };
}

export function buildManuliFittingInputs(csvText: string): FittingInput[] {
  const rows = parseManuliCsvRows(csvText);
  const seen = new Set<string>();
  const results: FittingInput[] = [];

  for (let i = 1; i < rows.length; i++) {
    const [rawCat = '', rawFamCode = '', rawCode = '', rawDesc = '', rawItemType = '', rawPage = ''] =
      rows[i];
    const code = rawCode.trim().toUpperCase();
    const csvFamily = rawCat.trim();

    // Filter out non-part website footers or blank tokens
    if (!code || code.includes('WWW.') || code.includes('.COM') || rawFamCode.trim() === 'WW') {
      continue;
    }
    if (seen.has(code)) continue;
    seen.add(code);

    const cls = classifyManuliFitting(code, csvFamily, rawDesc);
    const sizeBadge = cls.size ? ` Size ${cls.size}` : '';
    const famNorm = cls.hoseType.trim();
    const labelClean = famNorm
      ? cls.connectionLabel
          .replace(new RegExp(`^${famNorm.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\s+`, 'i'), '')
          .replace(/^Stainless Steel\s+/i, famNorm.toLowerCase().includes('stainless') ? '' : 'Stainless Steel ')
          .replace(/^RotoFit\s+(?:Live\s+Swivel\s+)?/i, famNorm.toLowerCase().includes('rotofit') ? '' : '$&')
      : cls.connectionLabel;
    const familyPrefix = famNorm ? `${famNorm} ` : '';
    const oneLineDescription = `Manuli ${familyPrefix}${labelClean}${sizeBadge} — ${code}`
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 500);

    const isSeriesTemplate = !rawItemType.toLowerCase().includes('size-specific') && !cls.size;

    results.push({
      jachrisCode: '',
      regularCode: code.slice(0, 120),
      category: cls.category,
      description: oneLineDescription,
      size: cls.size,
      angle: cls.angle,
      hoseType: cls.hoseType,
      gatesCode: '',
      supplierItemCode: code.slice(0, 80),
      threadType: cls.threadType.slice(0, 80),
      connectionType: cls.connectionLabel.slice(0, 80),
      technicalNotes: `Manuli Hydraulics Fittings V2${rawPage ? ` (p. ${rawPage.trim()})` : ''} · Family: ${csvFamily} (${rawFamCode.trim()})${isSeriesTemplate ? ' · Series base code' : ''}`.slice(
        0,
        1500
      ),
      isSample: false,
      brand: 'Manuli',
      uom: 'EA',
      mainCategory: cls.mainCategory,
      subcategory: cls.subcategory,
    });
  }

  return results;
}

export async function loadAndBuildManuliCatalogueInputs(): Promise<{
  hoses: FittingInput[];
  fittings: FittingInput[];
  items: FittingInput[];
}> {
  const [hosesRes, fittingsRes] = await Promise.all([
    fetch(MANULI_HOSES_CSV_PATH),
    fetch(MANULI_FITTINGS_CSV_PATH),
  ]);

  if (!hosesRes.ok) {
    throw new Error(`Could not load Manuli Hydraulic Hoses CSV (${MANULI_HOSES_CSV_PATH}).`);
  }
  if (!fittingsRes.ok) {
    throw new Error(`Could not load Manuli Hydraulic Fittings CSV (${MANULI_FITTINGS_CSV_PATH}).`);
  }

  const [hosesCsv, fittingsCsv] = await Promise.all([hosesRes.text(), fittingsRes.text()]);

  const hoses = buildManuliHoseInputs(hosesCsv);
  const fittings = buildManuliFittingInputs(fittingsCsv);

  // Deduplicate across hoses and fittings by code just in case
  const seen = new Set<string>();
  const items: FittingInput[] = [];
  for (const item of [...hoses, ...fittings]) {
    const k = item.supplierItemCode.trim().toUpperCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    items.push(item);
  }

  return { hoses, fittings, items };
}
