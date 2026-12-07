import {
  FittingRecord,
  GatesReferenceRecord,
  HazmatStockRecord,
  PatternInterpretation,
  SingleDecodeResult,
  StockItemRecord,
} from '../types/fitting';
import { compactCode as compact, normCode as norm } from './codeNormalization';
import { inferFittingCategory } from './fittingClassifier';
import { analyzeJumpSize, extractSizeBucketKeys } from './jumpSize';

const WEATHERHEAD_BASE_PREFIX_RE =
  /^W?(C(?:3069|3109|3309|5015|5129|5205|5229|5305|5315|5325|3507|3708|3709|5355|5365|5405|5506|5705|5706|5707)|TF(?:3507|3708|3709|5355|5365|5405|5506|5705|5706|5707))(.+)$/;

function padWeatherheadParts(rest: string): string[] {
  const tokens = (rest || '')
    .toUpperCase()
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((t) => (t.length === 1 ? `0${t}` : t));
  if (tokens.length === 1 && /^\d{4}$/.test(tokens[0])) {
    return [tokens[0].slice(0, 2), tokens[0].slice(2, 4)];
  }
  return tokens;
}

/**
 * Generates deterministic normalized code aliases across Hazmat, HAW, Intertraco, and Eaton/Weatherhead
 * (e.g., C5205X4X2 / C5205-04-02 <-> WC5205X04X02, SN03T-08 <-> D220000-08NS,
 * S0420-12 <-> D560000-12NS, DIBJ-12-08 <-> D1BJ1208, ORFS-04-04 -> ORFSF0404).
 */
export function expandCodeAliases(raw: string): string[] {
  const n = norm(raw);
  const c = compact(raw);
  const out = new Set<string>();
  if (n) out.add(n);
  if (c && c.length >= 2) out.add(c);

  if (c.length >= 4) {
    // Eaton/Weatherhead C*/TF* <-> Hazmat/HAW WC*/WTF* X-separated series
    const wcMatch = n.replace(/\s+/g, '').match(WEATHERHEAD_BASE_PREFIX_RE);
    if (wcMatch) {
      const basePrefix = wcMatch[1] || '';
      const restRaw = wcMatch[2] || '';
      if (basePrefix && restRaw) {
        const paddedTokens = padWeatherheadParts(restRaw);
        const isTfFamily = /^(?:3507|3708|3709|5355|5365|5405|5506|5705|5706|5707)$/.test(
          basePrefix.replace(/^(?:C|TF)/, '')
        );
        const hazPrefix = isTfFamily
          ? `WTF${basePrefix.replace(/^(?:C|TF)/, '')}`
          : `W${basePrefix}`;
        const eatonPrefix = isTfFamily ? `C${basePrefix.replace(/^(?:C|TF)/, '')}` : basePrefix;

        for (const pfx of [basePrefix, hazPrefix, eatonPrefix]) {
          if (paddedTokens.length >= 2) {
            const a = paddedTokens[0];
            const b = paddedTokens[1];
            out.add(`${pfx}${a}${b}`);
            out.add(`${pfx}X${a}X${b}`);
            out.add(`${pfx}${a}X${b}`);
            out.add(`${pfx}-${a}-${b}`);
          } else if (paddedTokens.length === 1) {
            const a = paddedTokens[0];
            out.add(`${pfx}${a}`);
            out.add(`${pfx}X${a}`);
            out.add(`${pfx}-${a}`);
          }
        }

        // Eaton/Hazmat C5015 / WC5015 <-> Jachris JIC Female x Male Reducer (RED xxFJSyyJ / xxF-JSyyJ)
        if (basePrefix.replace(/^W/, '') === 'C5015' && paddedTokens.length >= 2) {
          const a = paddedTokens[0];
          const b = paddedTokens[1];
          out.add(`RED ${a}FJS${b}J`);
          out.add(`RED${a}FJS${b}J`);
          out.add(`RED ${a}F-JS${b}J`);
          out.add(`${a}FJS${b}J`);
          out.add(`${a}F-JS${b}J`);
        }
      }
    }

    // Jachris JIC Female x Male Reducer (RED 10FJS06J / RED 10F-JS06J / 10F-JS06J) <-> Weatherhead/Hazmat WC5015
    const jachRed = n.replace(/\s+/g, '').match(/^(?:RED)?(\d{1,2})F-?JS(\d{1,2})J$/);
    if (jachRed) {
      const a = jachRed[1].padStart(2, '0');
      const b = jachRed[2].padStart(2, '0');
      out.add(`RED ${a}FJS${b}J`);
      out.add(`RED${a}FJS${b}J`);
      out.add(`RED ${a}F-JS${b}J`);
      out.add(`RED${a}F-JS${b}J`);
      out.add(`${a}FJS${b}J`);
      out.add(`${a}F-JS${b}J`);
      out.add(`WC5015X${a}X${b}`);
      out.add(`WC5015${a}${b}`);
      out.add(`C5015X${a}X${b}`);
      out.add(`C5015${a}${b}`);
    }

    // Gates Ferrules (32GSP1F-2, 32GS1F-2, 32GS1F-2-32MM-32, 24GSP1F-4, 20GS1F-6) <-> Hazmat / Intertraco Collars
    const gatesFer = n.replace(/\s+/g, '').match(/^(\d{1,2})(GS?|GSP)1F-?(2|4|6)(?:[-/].*)?$/);
    if (gatesFer) {
      const dash = gatesFer[1].padStart(2, '0');
      const wire = gatesFer[3];
      out.add(`${dash}GSP1F-${wire}`);
      out.add(`${dash}GS1F-${wire}`);
      out.add(`${dash}GSP1F${wire}`);
      out.add(`${dash}GS1F${wire}`);
      if (wire === '2') {
        out.add(`D220000-${dash}NS`);
        out.add(`D220000${dash}NS`);
        out.add(`SN03T-${dash}`);
        out.add(`SN03T${dash}`);
        if (dash === '08') {
          out.add('D200000-08NS');
          out.add('D20000008NS');
        }
      } else if (wire === '4') {
        out.add(`D560000-${dash}NS`);
        out.add(`D560000${dash}NS`);
        out.add(`S0420-${dash}`);
        out.add(`S0420${dash}`);
      } else if (wire === '6') {
        out.add(`D660022-${dash}`);
        out.add(`D660022${dash}`);
        out.add(`D660022-${dash}NS`);
        out.add(`D660022${dash}NS`);
        out.add(`S619-${dash}`);
        out.add(`S619${dash}`);
      }
    }

    // Intertraco Ferrules <-> Hazmat / HAW Collar codes
    const interFer = c.match(/^(SN03T|S0420|S619|S00TK)(\d{2})(?:NS)?$/);
    if (interFer) {
      const [, ser, dash] = interFer;
      out.add(`${ser}-${dash}`);
      if (ser === 'SN03T') {
        out.add(`D220000-${dash}NS`);
        out.add(`D220000${dash}NS`);
        out.add(`${dash}GSP1F-2`);
        out.add(`${dash}GS1F-2`);
        if (dash === '08') {
          out.add('D200000-08NS');
          out.add('D20000008NS');
        }
      } else if (ser === 'S0420') {
        out.add(`D560000-${dash}NS`);
        out.add(`D560000${dash}NS`);
        out.add(`${dash}GSP1F-4`);
        out.add(`${dash}GS1F-4`);
      } else if (ser === 'S619') {
        out.add(`D660022-${dash}`);
        out.add(`D660022${dash}`);
        out.add(`${dash}GSP1F-6`);
        out.add(`${dash}GS1F-6`);
        if (dash === '20') {
          out.add('D660022-20NS');
          out.add('D66002220NS');
        }
      } else if (ser === 'S00TK') {
        out.add(`D770000-${dash}`);
        out.add(`D770000${dash}`);
      }
    }

    const hazFer = c.match(/^(D220000|D200000|D560000|D660022|D770000)(\d{2})(?:NS)?$/);
    if (hazFer) {
      const [, ser, dash] = hazFer;
      if (ser === 'D220000' || ser === 'D200000') {
        out.add(`SN03T-${dash}`);
        out.add(`SN03T${dash}`);
        out.add(`D220000-${dash}NS`);
        out.add(`${dash}GSP1F-2`);
        out.add(`${dash}GS1F-2`);
        if (dash === '08') out.add('D200000-08NS');
      } else if (ser === 'D560000') {
        out.add(`S0420-${dash}`);
        out.add(`S0420${dash}`);
        out.add(`${dash}GSP1F-4`);
        out.add(`${dash}GS1F-4`);
      } else if (ser === 'D660022') {
        out.add(`S619-${dash}`);
        out.add(`S619${dash}`);
        out.add(`${dash}GSP1F-6`);
        out.add(`${dash}GS1F-6`);
      } else if (ser === 'D770000') {
        out.add(`S00TK-${dash}`);
        out.add(`S00TK${dash}`);
      }
    }

    // Intertraco B-Series Inserts (HOSE-END order) <-> HAW / Hazmat (END+HOSE order)
    const interB = c.match(
      /^(FJH[149]1B|FB[149]3B|OR[149]3B|AX[149][02]B|FL[149]3B|FS[149]3B)(\d{2})(\d{2})$/
    );
    if (interB) {
      const [, ser, hose, end] = interB;
      out.add(`${ser}-${hose}-${end}`);
      const ang = ser[ser.length - 3] === '4' ? '45' : ser[ser.length - 3] === '9' ? '90' : '';
      if (ser.startsWith('FJH')) {
        out.add(`JICF${ang}${end}${hose}`);
        out.add(`JICF${ang}-${end}-${hose}`);
      } else if (ser.startsWith('FB')) {
        out.add(`BSPF${ang}${end}${hose}`);
        out.add(`BSPF${ang}-${end}-${hose}`);
      } else if (ser.startsWith('OR')) {
        out.add(`ORFSF${ang}${end}${hose}`);
        out.add(`ORFSF${ang}-${end}-${hose}`);
      } else if (ser.startsWith('AX') && ser.endsWith('0B')) {
        out.add(`FL3${ang}${end}${hose}`);
        out.add(`FL3${ang}-${end}-${hose}`);
      } else if (ser.startsWith('AX') && ser.endsWith('2B')) {
        out.add(`FL6${ang}${end}${hose}`);
        out.add(`FL6${ang}-${end}-${hose}`);
      } else if (ser.startsWith('FL')) {
        out.add(`METF${ang}${end}L${hose}`);
      } else if (ser.startsWith('FS')) {
        out.add(`METF${ang}${end}S${hose}`);
      }
    }

    // D1B / D1BJ / D1BT <-> DIB / DIBJ / DIBT (common OCR/human 1 vs I confusion)
    if (/^D1B/.test(c)) {
      out.add(`DIB${c.slice(3)}`);
    } else if (/^DIB/.test(c)) {
      out.add(`D1B${c.slice(3)}`);
    }

    // Generic ORFS(-45/-90)-XX-XX -> ORFSF(45/90)XXXX when omitted F denotes female swivel hose fitting
    const orfsMatch = c.match(/^ORFS(45|90)?(\d{4})$/);
    if (orfsMatch) {
      out.add(`ORFSF${orfsMatch[1] || ''}${orfsMatch[2]}`);
    }

    // Mining Stock F68694 / F6894 <-> Jachris HHWC0038 / HHW00038 <-> Gates 24G1 <-> Hazmat R1AT-24
    if (c === 'F6894' || c === 'F68694' || c === 'HHW00038' || c === 'HHWC0038') {
      out.add('F68694');
      out.add('F6894');
      out.add('HHWC0038');
      out.add('HHW00038');
      out.add('24G1');
      out.add('R1AT24');
      out.add('R1AT-24');
    }

    // Fluiconnecto adapters & bush codes (2TJ/16 <-> 2TJ16, 5TB/48-32 <-> 5TB4832)
    const flui2tj = c.match(/^2TJ(\d{2})$/);
    if (flui2tj) {
      out.add(`2TJ/${flui2tj[1]}`);
    }
    const flui5tb = c.match(/^5TB(\d{2})(\d{2})$/);
    if (flui5tb) {
      out.add(`5TB/${flui5tb[1]}-${flui5tb[2]}`);
    }

    // Hazmat Metric DIN 24° METM / METF hyphen normalization (e.g. METM16-S08 -> METM16S08)
    const metMatch = c.match(/^(MET[MF])(45|90)?(\d{2})([LS])(\d{2})$/);
    if (metMatch) {
      const [, prefix, ang = '', tube, series, hose] = metMatch;
      out.add(`${prefix}${ang}${tube}${series}${hose}`);
      out.add(`${prefix}${ang}${tube}-${series}${hose}`);
    }

    // Parker Ermeto EO DIN unions (G06L..G42L, G06S..G38S)
    const parkerEo = c.match(/^(?:EO)?G(\d{1,2})([LS])$/);
    if (parkerEo) {
      const mmPad = parkerEo[1].padStart(2, '0');
      out.add(`G${mmPad}${parkerEo[2]}`);
      out.add(`EO-G${mmPad}${parkerEo[2]}`);
    }

    // Parker 43 / 77 / 79 series crimp fittings (padded & unpadded dashes: 10643-8-8 <-> 10643-08-08 <-> 106430808)
    const parkerCrimp = n.replace(/\s+/g, '').match(/^(1[0-9A-Z]{2}(?:43|77|79))-?(\d{1,2})-?(\d{1,2})$/);
    if (parkerCrimp) {
      const [, ser, p1, p2] = parkerCrimp;
      const aNum = String(Number(p1));
      const bNum = String(Number(p2));
      const aPad = p1.padStart(2, '0');
      const bPad = p2.padStart(2, '0');
      out.add(`${ser}-${aNum}-${bNum}`);
      out.add(`${ser}-${aPad}-${bPad}`);
      out.add(`${ser}${aPad}${bPad}`);
    }

    // Parker hoses (421SN-8 <-> 421SN-08 <-> 421SN08) & Alfagomma hoses (T2SN-08 <-> T2SN-8, 857-04 <-> XC2-04)
    const peerHose = n.replace(/\s+/g, '').match(/^(421SN|462|471TC|301SN|721TC|787TC|797TC|T1AT|T2SN|T2SC|T4SP|T4SH|T50|T60|T62|857|505|XT-?[356])-?(\d{1,2})$/);
    if (peerHose) {
      const serRaw = peerHose[1];
      const dNum = String(Number(peerHose[2]));
      const dPad = peerHose[2].padStart(2, '0');
      if (serRaw.startsWith('XT')) {
        const xtNum = serRaw.replace(/[^0-9]/g, '');
        out.add(`XT${xtNum}-${dPad}`);
        out.add(`XT-${xtNum}-${dPad}`);
        out.add(`XT${xtNum}-${dNum}`);
      } else {
        out.add(`${serRaw}-${dPad}`);
        out.add(`${serRaw}-${dNum}`);
        out.add(`${serRaw}${dPad}`);
        if (serRaw === '857') {
          out.add(`XC2-${dPad}`);
          out.add(`XC2${dPad}`);
          out.add(`ALFAGOMMA857-${dPad}`);
        }
      }
    }

    // Alfagomma 857 <-> Hazmat XC2
    const xc2Match = c.match(/^(?:XC2|ALFAGOMMA857)(\d{2})$/);
    if (xc2Match) {
      out.add(`857-${xc2Match[1]}`);
      out.add(`XC2-${xc2Match[1]}`);
      out.add(`XC2${xc2Match[1]}`);
    }

    // Komatsu KOMF dash padding (KOMF-8-8 <-> KOMF0808) & Gates FKX (G / GS / GSP)
    const komfMatch = n.replace(/\s+/g, '').match(/^KOMF-?(45|90)?-?(\d{1,2})-?(\d{1,2})$/);
    if (komfMatch) {
      const ang = komfMatch[1] || '';
      const aPad = komfMatch[2].padStart(2, '0');
      const bPad = komfMatch[3].padStart(2, '0');
      const aNum = String(Number(komfMatch[2]));
      const bNum = String(Number(komfMatch[3]));
      out.add(`KOMF${ang}${aPad}${bPad}`);
      if (ang) out.add(`KOMF${ang}-${aPad}${bPad}`);
      if (aNum === bNum) {
        out.add(`${aNum}G-${bNum}FKX${ang}`);
        out.add(`${aNum}G${bNum}FKX${ang}`);
        if (Number(aNum) >= 6) {
          const gsSfx = Number(aNum) >= 24 ? 'GSP' : 'GS';
          out.add(`${aNum}${gsSfx}-${bNum}FKX${ang}`);
          out.add(`${aNum}${gsSfx}${bNum}FKX${ang}`);
        }
      }
    }

    const fkxMatch = n.replace(/\s+/g, '').match(/^(\d{1,2})(G|GS|GSP)-?(\d{1,2})FKX(45|90)?$/);
    if (fkxMatch) {
      const aNum = String(Number(fkxMatch[1]));
      const ser = fkxMatch[2];
      const bNum = String(Number(fkxMatch[3]));
      const aPad = fkxMatch[1].padStart(2, '0');
      const bPad = fkxMatch[3].padStart(2, '0');
      const ang = fkxMatch[4] || '';
      out.add(`${aNum}${ser}-${bNum}FKX${ang}`);
      out.add(`${aNum}${ser}${bNum}FKX${ang}`);
      out.add(`KOMF${ang}${aPad}${bPad}`);
      out.add(`KOMF${ang}-${aPad}-${bPad}`);
    }

    // Gates MegaCrimp / GlobalSpiral couplings (12GS12FLH90M <-> 12GS-12FLH90M, 8G8FJX <-> 8G-8FJX)
    const gatesCoup = n
      .replace(/\s+/g, '')
      .match(/^(\d{1,2})(G|GS|GSP)-?(\d{1,2})([A-Z]{2,}[A-Z0-9]*)$/);
    if (gatesCoup) {
      const aNum = String(Number(gatesCoup[1]));
      const ser = gatesCoup[2];
      const bNum = String(Number(gatesCoup[3]));
      const tail = gatesCoup[4];
      out.add(`${aNum}${ser}-${bNum}${tail}`);
      out.add(`${aNum}${ser}${bNum}${tail}`);
    }

    // Gates / Komatsu G65xxx adapters (G657000404 <-> G65700-0404)
    const g65Match = c.match(/^(G65(?:597|599|600|700|750|950))(\d{4})$/);
    if (g65Match) {
      out.add(`${g65Match[1]}-${g65Match[2]}`);
    }

    // Intertraco adapters & DIN inserts (MJ10B, MB10B, FOM19B, OM19B, ML10B, MS10B)
    const interExt = n
      .replace(/\s+/g, '')
      .match(/^(MJ10B|MB10B|F?OM19B|ML10B|MS10B)-?(\d{2})([LS])?-?(\d{2})$/);
    if (interExt) {
      const [, serRaw, p1, ls = '', p2] = interExt;
      const ser = serRaw === 'OM19B' ? 'FOM19B' : serRaw;
      out.add(`${ser}-${p1}${ls}-${p2}`);
      out.add(`${ser}${p1}${ls}${p2}`);
      if (ser === 'FOM19B') {
        out.add(`OM19B-${p1}-${p2}`);
      }
    }
  }

  return Array.from(out);
}

/**
 * Extracts explicit client order quantity from a line (e.g., "2x Hose...", "QTY: 5", "10 pcs"),
 * safely ignoring fitting dash sizes (-24-24), roll lengths ("X 90M"), and mm dimensions ("25mm").
 */
export function parseClientQuantityFromLine(rawLine: string): number {
  const line = (rawLine || '').trim();
  if (!line) return 1;

  const parsePositive = (numStr: string | undefined): number | null => {
    if (!numStr) return null;
    const val = Number(numStr);
    return Number.isFinite(val) && val > 0 ? val : null;
  };

  // 1. Leading quantity like "2x ...", "10 x ..."
  const leading = line.match(/^\s*(\d+(?:\.\d+)?)\s*[x×]\s+(?=[A-Z0-9])/i);
  const leadingVal = parsePositive(leading?.[1]);
  if (leadingVal !== null) return leadingVal;

  // 2. Explicit QTY label: "QTY: 5", "Qty = 12"
  const qtyTag = line.match(/\b(?:QTY|QUANTITY)\s*[:=\-]?\s*(\d+(?:\.\d+)?)\b/i);
  const qtyTagVal = parsePositive(qtyTag?.[1]);
  if (qtyTagVal !== null) return qtyTagVal;

  // 3. Explicit piece/roll/assembly unit (excluding roll spec like "25mm NB X 90M")
  const unitMatch = line.match(
    /(?:^|[\s,;])(\d+(?:\.\d+)?)\s*(?:PCS|PC|EA|EACH|NOS|NO|UNITS?|LENGTHS?|ROLLS?|ASSEMBLIES?)\b/i
  );
  const unitVal = parsePositive(unitMatch?.[1]);
  if (unitVal !== null) return unitVal;

  // 4. Trailing "x 5"
  const trailing = line.match(/(?:\s+|,\s*)[x×]\s*(\d+(?:\.\d+)?)\s*$/i);
  const trailingVal = parsePositive(trailing?.[1]);
  if (trailingVal !== null) return trailingVal;

  return 1;
}

const DASH_INCH_MAP: Record<string, string> = {
  '02': '-02 (1/8")',
  '03': '-03 (3/16")',
  '04': '-04 (1/4")',
  '05': '-05 (5/16")',
  '06': '-06 (3/8")',
  '08': '-08 (1/2")',
  '10': '-10 (5/8")',
  '12': '-12 (3/4")',
  '14': '-14 (7/8")',
  '16': '-16 (1")',
  '20': '-20 (1-1/4")',
  '24': '-24 (1-1/2")',
  '32': '-32 (2")',
  '40': '-40 (2-1/2")',
  '48': '-48 (3")',
};

const MANULI_MM_TO_DASH: Record<string, string> = {
  '05': '-03 (3/16" / DN5)',
  '06': '-04 (1/4" / DN6)',
  '08': '-05 (5/16" / DN8)',
  '10': '-06 (3/8" / DN10)',
  '12': '-08 (1/2" / DN12)',
  '16': '-10 (5/8" / DN16)',
  '19': '-12 (3/4" / DN19)',
  '22': '-14 (7/8" / DN22)',
  '25': '-16 (1" / DN25)',
  '28': '-18 (1-1/8" / DN28)',
  '31': '-20 (1-1/4" / DN31)',
  '32': '-20 (1-1/4" / DN32)',
  '38': '-24 (1-1/2" / DN38)',
  '40': '-24 (1-1/2" / DN40)',
  '51': '-32 (2" / DN51)',
  '63': '-40 (2-1/2" / DN63)',
  '76': '-48 (3" / DN76)',
  '102': '-64 (4" / DN102)',
};

const MANULI_CONN_MAP: Record<string, { standard: string; desc: string }> = {
  '05': { standard: 'BSPP', desc: 'BSPP 60° Cone' },
  '06': { standard: 'BSPP', desc: 'BSPP Flat Seat' },
  '07': { standard: 'BSPT', desc: 'BSPT Male Tapered / JIS 60°' },
  '08': { standard: 'BSPP', desc: 'BSPP 60° Cone w/ O-Ring' },
  '10': { standard: 'DIN Light Series', desc: 'DIN 24° Light Series (DKOL / CEL)' },
  '11': { standard: 'DIN Light Series', desc: 'DIN 24° Light Series (DKOL / CEL)' },
  '12': { standard: 'DIN Heavy Series', desc: 'DIN 24° Heavy Series (DKOS / CES)' },
  '13': { standard: 'DIN Light Series', desc: 'DIN Metric Standpipe' },
  '15': { standard: 'DIN Light Series', desc: 'DIN 24° Light Series (DKOL / CEL)' },
  '16': { standard: 'DIN Heavy Series', desc: 'DIN 24° Heavy Series (DKOS / CES)' },
  '17': { standard: 'DIN Light Series', desc: 'DIN Metric Light Standpipe' },
  '18': { standard: 'DIN Heavy Series', desc: 'DIN Metric Heavy Standpipe' },
  '19': { standard: 'DIN Light Series', desc: 'DIN 24° Light Series (DKOL / CEL)' },
  '20': { standard: 'DIN Heavy Series', desc: 'DIN 24° Heavy Series (DKOS / CES)' },
  '21': { standard: 'DIN Heavy Series', desc: 'DIN 24° Heavy Series (DKOS / CES)' },
  '24': { standard: 'ORFS', desc: 'ORFS O-Ring Face Seal (SAE J1453)' },
  '44': { standard: 'ORFS', desc: 'ORFS O-Ring Face Seal Long Drop' },
  '74': { standard: 'ORFS', desc: 'ORFS O-Ring Face Seal Short Drop' },
  '25': { standard: 'JIC 37°', desc: 'JIC 37° Flare (SAE J514)' },
  '27': { standard: 'JIC 37°', desc: 'JIC 37° Double-Hex Flare' },
  '47': { standard: 'JIC 37°', desc: 'JIC 37° Flare Long Drop' },
  '26': { standard: 'SAE 45° Flare', desc: 'SAE 45° Flare Swivel' },
  '28': { standard: 'NPT', desc: 'NPTF Tapered / NPSM Swivel' },
  '30': { standard: 'SAE ORB', desc: 'SAE Male O-Ring Boss (MORB)' },
  '43': { standard: 'SAE ORB', desc: 'SAE Male O-Ring Boss Swivel' },
  '33': { standard: 'SAE Code 61', desc: 'SAE Code 61 Flange (3000 PSI)' },
  '84': { standard: 'SAE Code 61', desc: 'Manuli Xtraflange Code 61' },
  '36': { standard: 'SAE Code 62', desc: 'SAE Code 62 Heavy Flange (6000 PSI)' },
  '37': { standard: 'SAE Code 62', desc: 'Manuli Flange Plus Code 62' },
  '39': { standard: 'SAE Code 62', desc: 'Manuli Supercat Heavy-Duty Flange' },
  '85': { standard: 'SAE Code 62', desc: 'Manuli Xtraflange Code 62' },
  '38': { standard: 'Komatsu metric 30°', desc: 'JIS B8363 Japanese 30° Cone' },
  '40': { standard: 'Komatsu metric 30°', desc: 'Komatsu Metric 30° Flare' },
  '41': { standard: 'NPT', desc: 'NPTF Live Swivel / JIS Gas 30°' },
};

function manuliAngleFromDigit(d: string): string | undefined {
  switch (d) {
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
      return undefined;
  }
}

const gatesSortedCache = new WeakMap<GatesReferenceRecord[], GatesReferenceRecord[]>();

function getSortedGatesRefs(gatesRefs: GatesReferenceRecord[]): GatesReferenceRecord[] {
  if (gatesRefs.length <= 1) return gatesRefs;
  let cached = gatesSortedCache.get(gatesRefs);
  if (!cached) {
    cached = [...gatesRefs].sort((a, b) => b.abbreviation.length - a.abbreviation.length);
    gatesSortedCache.set(gatesRefs, cached);
  }
  return cached;
}

/**
 * Deterministic Multi-Brand Hydraulic Pattern Interpreter.
 * Covers Hazmat, Jachris, Gates, Aeroquip / Danfoss, and Manuli code nomenclatures
 * without fabricating supplier cross-reference numbers.
 */
export function interpretFittingPattern(
  rawQuery: string,
  gatesRefs: GatesReferenceRecord[] = []
): PatternInterpretation | null {
  const upper = norm(rawQuery);
  if (!upper || upper.length < 3) return null;

  const tokens: Array<{ token: string; meaning: string }> = [];
  let detectedBrand: string | undefined;
  let detectedStandard: string | undefined;
  let detectedSize: string | undefined;
  let detectedAngle: string | undefined;
  let detectedHoseType: string | undefined;
  let detectedConnectionType: string | undefined;

  // --- 1. Manuli Hydraulics Nomenclature ---
  const manuliHoseMatch = upper.match(/^(H(?:01|02|03|04|09|10|11|12|80)\d{2,})(?:-(\d{2}))?$/);
  if (manuliHoseMatch || /^H(?:01|02|03|04|09|10|11|12|80)\d{3,}/.test(upper)) {
    detectedBrand = 'Manuli';
    const seriesCode = upper.slice(0, 3);
    const hoseFamilyMap: Record<string, string> = {
      H01: 'Manuli Multifit / 1SN-2SN Wire Braid Hose',
      H02: 'Manuli Equinox / Compact 2SC-2SN Hose',
      H03: 'Manuli Extreme Temperature / Special Application Hose',
      H04: 'Manuli Suction / Return (R4) Hose',
      H09: 'Manuli High-Impulse Compact Spiral Hose',
      H10: 'Manuli RockMaster 4SP / 4SH 4-Wire Spiral Hose',
      H11: 'Manuli DiamondSpir Extreme Pressure Spiral Hose',
      H12: 'Manuli Ultra-High Pressure Mining Spiral Hose',
      H80: 'Manuli Pilot / Lubrication / Specialty Hose',
    };
    const meaning = hoseFamilyMap[seriesCode] || 'Manuli Hydraulic Hose';
    tokens.push({ token: seriesCode, meaning });
    detectedHoseType = meaning.replace('Manuli ', '');
    detectedStandard = 'Hydraulic hose';

    const dashSuffix = upper.match(/-(\d{2})$/)?.[1];
    const boreSuffix = !dashSuffix
      ? upper.endsWith('102')
        ? '102'
        : upper.match(/(?:A|\d)(\d{2})$/)?.[1]
      : undefined;
    if (dashSuffix && DASH_INCH_MAP[dashSuffix]) {
      detectedSize = DASH_INCH_MAP[dashSuffix];
      tokens.push({ token: `-${dashSuffix}`, meaning: `Dash size ${detectedSize}` });
    } else if (boreSuffix && MANULI_MM_TO_DASH[boreSuffix]) {
      detectedSize = MANULI_MM_TO_DASH[boreSuffix];
      tokens.push({ token: boreSuffix, meaning: `Nominal ID ${detectedSize}` });
    }
  } else if (/^M0(?:01|03|08|09|15|16|18|19|24|26|27|28|29|33|34|35|54|55)|^IM0(?:15|16|18|19)/.test(upper)) {
    detectedBrand = 'Manuli';
    detectedStandard = 'Crimp Ferrule';
    detectedConnectionType = 'Swaged Hose Ferrule / Interlock Collar';
    tokens.push({ token: upper.split('-')[0], meaning: 'Manuli Swaged Ferrule / Interlock Collar' });
  } else if (/^(?:O833|O884)/.test(upper)) {
    detectedBrand = 'Manuli';
    detectedStandard = 'SAE Code 61';
    detectedConnectionType = 'SAE Code 61 Clamp Kit';
    tokens.push({ token: upper.slice(0, 4), meaning: 'Manuli SAE Code 61 Flange Clamp Accessory' });
  } else if (/^(?:O836|O885)/.test(upper)) {
    detectedBrand = 'Manuli';
    detectedStandard = 'SAE Code 62';
    detectedConnectionType = 'SAE Code 62 Heavy Flange Clamp Kit';
    tokens.push({ token: upper.slice(0, 4), meaning: 'Manuli SAE Code 62 Flange Clamp Accessory' });
  } else if (/^(?:O203|O802)/.test(upper)) {
    detectedBrand = 'Manuli';
    detectedStandard = 'BSPP';
    detectedAngle = '90°';
    detectedConnectionType = upper.startsWith('O802') ? 'BSP Banjo Bolt' : 'BSP Banjo Tail Fitting';
    tokens.push({ token: upper.slice(0, 4), meaning: `Manuli ${detectedConnectionType}` });
  } else if (/^(?:O209|O808)/.test(upper)) {
    detectedBrand = 'Manuli';
    detectedStandard = 'DIN Light Series';
    detectedAngle = '90°';
    detectedConnectionType = upper.startsWith('O808') ? 'Metric DIN Banjo Bolt' : 'Metric DIN Banjo Tail';
    tokens.push({ token: upper.slice(0, 4), meaning: `Manuli ${detectedConnectionType}` });
  } else {
    const mManuliFit =
      upper.match(/^(?:OPK|OPF|IM|L|M|MR)([123478])(\d{2})(\d)/) ||
      upper.match(/^(?:MB|MS|MT)(\d{2})(\d)/);
    if (mManuliFit) {
      detectedBrand = 'Manuli';
      const hasGroup = mManuliFit.length === 4;
      const grp = hasGroup ? mManuliFit[1] : '';
      const conn = hasGroup ? mManuliFit[2] : mManuliFit[1];
      const angDigit = hasGroup ? mManuliFit[3] : mManuliFit[2];
      const prefix = upper.split('-')[0];
      const prefixMeaning = prefix.startsWith('OPK')
        ? 'Manuli One-Piece Kompact Fitting'
        : prefix.startsWith('OPF')
          ? 'Manuli One-Piece Flat Fitting'
          : prefix.startsWith('IM')
            ? 'Manuli Interlock Plus Stainless Fitting'
            : prefix.startsWith('MB')
              ? 'Manuli Interlock Super Fitting'
              : prefix.startsWith('MS') || prefix.startsWith('MT')
                ? 'Manuli Minifit Fitting'
                : prefix.startsWith('MR')
                  ? 'Manuli RotoFit Live Swivel Fitting'
                  : prefix.startsWith('L')
                    ? 'Manuli Pushlock Fitting'
                    : grp === '3' || grp === '4'
                      ? 'Manuli Interlock Plus Fitting'
                      : grp === '7' || grp === '8'
                        ? 'Manuli Spiralfit Fitting'
                        : 'Manuli Multifit Fitting';
      tokens.push({ token: prefix, meaning: prefixMeaning });
      detectedHoseType = prefixMeaning.replace('Manuli ', '').replace(' Fitting', '');

      const mapped = MANULI_CONN_MAP[conn];
      if (mapped) {
        detectedStandard = mapped.standard;
        const gender =
          grp === '1' || grp === '3' || grp === '7'
            ? 'Male'
            : grp === '2' || grp === '4' || grp === '8'
              ? 'Female Swivel'
              : '';
        detectedConnectionType = gender ? `${mapped.desc} (${gender})` : mapped.desc;
        tokens.push({ token: conn, meaning: mapped.desc });
      }
      const ang = manuliAngleFromDigit(angDigit);
      if (ang) {
        detectedAngle = ang;
        tokens.push({ token: angDigit, meaning: `Angle: ${ang}` });
      }
      const dashPart = upper.match(/-(\d{2})/);
      if (dashPart && DASH_INCH_MAP[dashPart[1]]) {
        detectedSize = DASH_INCH_MAP[dashPart[1]];
        tokens.push({ token: `-${dashPart[1]}`, meaning: `Dash size ${detectedSize}` });
      }
    }
  }

  // --- 1B. Parker Hannifin Nomenclature (checked before Aeroquip so 1CA43- does not collide with 1CA) ---
  if (!detectedBrand) {
    const pCrimp = upper.match(
      /^(1[0-9A-Z]{2})(43|77|79)[-\s]?(\d{1,2})[-\s]?(\d{1,2})?$/
    );
    const pEo = upper.match(/^(?:EO[-\s]?)?G(\d{1,2})([LS])$/);
    const pHose = upper.match(
      /^(421SN|462|471TC|301SN|721TC|787TC|797TC)[-\s]?(\d{1,2})$/
    );
    const pTriple = upper.match(/^(\d{1,2})-(\d{1,2})\s*(CTX|VTX|F5OX|F6X|C5OX|V5OX)$/);

    if (pCrimp) {
      detectedBrand = 'Parker';
      const [, endCode, series, endRaw, hoseRaw] = pCrimp;
      const seriesLabel =
        series === '43'
          ? 'Parker 43 Series No-Skive'
          : series === '77'
            ? 'Parker 77 Series Spiral Interlock'
            : 'Parker 79 Series 6000 PSI 6-Spiral';
      tokens.push({ token: `${endCode}${series}`, meaning: seriesLabel });
      detectedHoseType = seriesLabel;

      const isDinEnd = /^1C[AF349]$/.test(endCode);
      if (isDinEnd) {
        const heavy = endCode === '1C9' || endCode === '1C3' || endCode === '1C4';
        detectedStandard = heavy ? 'DIN Heavy Series' : 'DIN Light Series';
        detectedAngle = endCode === '1CF' || endCode === '1C4' ? '90°' : 'Straight';
        detectedConnectionType = 'Female 24° Cone O-Ring';
        if (endRaw && hoseRaw && DASH_INCH_MAP[hoseRaw.padStart(2, '0')]) {
          detectedSize = `${endRaw}mm × -${hoseRaw.padStart(2, '0')}`;
        }
      } else {
        const endPad = endRaw ? endRaw.padStart(2, '0') : '';
        const hosePad = hoseRaw ? hoseRaw.padStart(2, '0') : endPad;
        if (hosePad && endPad) {
          detectedSize =
            hosePad === endPad
              ? DASH_INCH_MAP[hosePad] || `-${hosePad}`
              : `-${hosePad} × -${endPad}`;
        }
        if (endCode === '106' || endCode === '137' || endCode === '139') {
          detectedStandard = 'JIC 37°';
          detectedConnectionType = 'Female JIC 37° Swivel';
          detectedAngle = endCode === '137' ? '45°' : endCode === '139' ? '90°' : 'Straight';
        } else if (endCode === '101') {
          detectedStandard = 'NPT';
          detectedConnectionType = 'Male NPTF Taper Pipe';
          detectedAngle = 'Straight';
        } else if (endCode === '192' || endCode === '1B1' || endCode === '1B2' || endCode === '1D9') {
          detectedStandard = 'BSPP';
          detectedConnectionType = endCode === '1D9' ? 'Male BSPP Rigid' : 'Female BSPP 60° Cone Swivel';
          detectedAngle = endCode === '1B1' ? '45°' : endCode === '1B2' ? '90°' : 'Straight';
        } else if (endCode === '1JC' || endCode === '1J7' || endCode === '1J9') {
          detectedStandard = 'ORFS';
          detectedConnectionType = 'Female ORFS Swivel (Seal-Lok)';
          detectedAngle = endCode === '1J7' ? '45°' : endCode === '1J9' ? '90°' : 'Straight';
        } else if (endCode === '115' || endCode === '117' || endCode === '119') {
          detectedStandard = 'SAE Code 61';
          detectedConnectionType = '4-Bolt Flange (3000 PSI)';
          detectedAngle = endCode === '117' ? '45°' : endCode === '119' ? '90°' : 'Straight';
        } else if (/^1[6X][AFN]$/.test(endCode)) {
          detectedStandard = endCode.startsWith('1X') ? 'SAE Code 62 (CAT Heavy Lip)' : 'SAE Code 62';
          detectedConnectionType = endCode.startsWith('1X')
            ? 'CAT-Style Heavy 4-Bolt Flange'
            : '4-Bolt Heavy Flange (6000 PSI)';
          detectedAngle = endCode.endsWith('F') ? '45°' : endCode.endsWith('N') ? '90°' : 'Straight';
        }
      }
    } else if (pEo) {
      detectedBrand = 'Parker';
      const mmPad = pEo[1].padStart(2, '0');
      const isHeavy = pEo[2] === 'S';
      detectedStandard = isHeavy ? 'DIN Heavy Series' : 'DIN Light Series';
      detectedAngle = 'Straight';
      detectedConnectionType = `DIN 24° Bite-Type Tube Union (${pEo[2]})`;
      detectedSize = `${Number(mmPad)}mm`;
      tokens.push({
        token: upper,
        meaning: `Parker Ermeto EO DIN 24° ${isHeavy ? 'Heavy (S)' : 'Light (L)'} Union (${Number(mmPad)}mm OD)`,
      });
    } else if (pHose) {
      detectedBrand = 'Parker';
      const [, ser, dRaw] = pHose;
      const dPad = dRaw.padStart(2, '0');
      const hoseDesc: Record<string, string> = {
        '421SN': '1-Wire (SAE 100R1AT / EN 853 1SN)',
        '462': '2-Wire Compact (EN 857 2SC)',
        '471TC': '2-Wire ToughCover (EN 857 2SC / R16)',
        '301SN': '2-Wire (SAE 100R2AT / EN 853 2SN)',
        '721TC': '4-Spiral 4000 PSI (SAE 100R12)',
        '787TC': '4/6-Spiral 5000 PSI Compact (R13)',
        '797TC': '6-Spiral 6000 PSI Isobaric (R15)',
      };
      detectedHoseType = hoseDesc[ser] || `Parker ${ser}`;
      detectedStandard = 'Hydraulic hose';
      detectedSize = DASH_INCH_MAP[dPad] || `-${dPad}`;
      tokens.push({ token: ser, meaning: `Parker ${ser} ${detectedHoseType}` });
    } else if (pTriple) {
      detectedBrand = 'Parker';
      const aPad = pTriple[1].padStart(2, '0');
      const bPad = pTriple[2].padStart(2, '0');
      const style = pTriple[3];
      detectedSize = aPad === bPad ? DASH_INCH_MAP[aPad] || `-${aPad}` : `-${aPad} × -${bPad}`;
      detectedStandard = style === 'F5OX' || style === 'C5OX' || style === 'V5OX' ? 'JIC 37° / SAE ORB' : 'JIC 37° / NPT';
      detectedAngle = style === 'CTX' || style === 'C5OX' ? '90°' : style === 'VTX' || style === 'V5OX' ? '45°' : 'Straight';
      detectedConnectionType = `Parker Triple-Lok ${style} Adaptor`;
      tokens.push({ token: style, meaning: `Parker Triple-Lok ${detectedStandard} ${detectedAngle} Adaptor` });
    }
  }

  // --- 1C. Fluiconnecto, Alfagomma, Caterpillar (CAT) & Komatsu Nomenclature ---
  if (!detectedBrand) {
    const flui2tj = upper.match(/^2TJ\/?(\d{2})$/);
    const flui5tb = upper.match(/^5TB\/?(\d{2})-(\d{2})$/);
    const fluiCpxp = upper.match(/^CPXP(\d{2})(\d{2})([A-Z0-9]+)$/);
    const fluiA56 = upper.match(/^A562409-?(\d{2})(\d{2})$/);
    const alfaHose = upper.match(/^(857|T1AT|T2SN|T2SC|T4SP|T4SH|T50|T60|T62|505)-(\d{2})$/);
    const alfaFer = upper.match(/^(F1A|F2A|F4S)-(\d{2})$/);
    const catHose = upper.match(/^XT-?([356])-?(\d{2})$/);
    const catSplitFlange = upper.match(/^1P-?(457[6789]|4582)$/);
    const catSeal = upper.match(/^(1P-?370[0-9]|4J-052[0247]|6V-839[78]|6V-9746|6V-8400|7J-9108)$/);
    const komatsuOem = upper.match(/^(07000|07102|07097|07114|07371|07372)-(\d{5})$/);

    if (flui2tj) {
      detectedBrand = 'Fluiconnecto';
      detectedStandard = 'JIC 37°';
      detectedAngle = '90°';
      detectedConnectionType = 'All-Male JIC 37° Union Tee';
      detectedSize = DASH_INCH_MAP[flui2tj[1]] || `-${flui2tj[1]}`;
      tokens.push({ token: '2TJ', meaning: 'Fluiconnecto Steel JIC 37° Tee Adaptor' });
    } else if (flui5tb) {
      detectedBrand = 'Fluiconnecto';
      detectedStandard = 'BSP / BSPT';
      detectedAngle = 'Straight';
      detectedConnectionType = 'Male × Female Reducing Bush (Jump Size)';
      detectedSize = `-${flui5tb[1]} × -${flui5tb[2]}`;
      tokens.push({ token: '5TB', meaning: 'Fluiconnecto Steel BSP Reducing Bush' });
    } else if (fluiCpxp) {
      detectedBrand = 'Fluiconnecto';
      detectedStandard = 'BSPP / Female Swivel';
      detectedSize = fluiCpxp[1] === fluiCpxp[2] ? DASH_INCH_MAP[fluiCpxp[1]] || `-${fluiCpxp[1]}` : `-${fluiCpxp[1]} × -${fluiCpxp[2]}`;
      detectedAngle = fluiCpxp[3].includes('90L') ? '90° (Long Drop)' : fluiCpxp[3].includes('90') ? '90°' : fluiCpxp[3].includes('45') ? '45°' : 'Straight';
      detectedConnectionType = 'One-Piece Wire Braid Crimp Fitting';
      tokens.push({ token: 'CPXP', meaning: 'Fluiconnecto CPXP One-Piece Crimp Fitting' });
    } else if (fluiA56) {
      detectedBrand = 'Fluiconnecto';
      detectedStandard = 'Hydraulic Adapter';
      detectedAngle = 'Straight';
      detectedConnectionType = 'Steel Hydraulic Adaptor';
      detectedSize = fluiA56[1] === fluiA56[2] ? DASH_INCH_MAP[fluiA56[1]] || `-${fluiA56[1]}` : `-${fluiA56[1]} × -${fluiA56[2]}`;
      tokens.push({ token: 'A562409', meaning: 'Fluiconnecto Steel Hydraulic Adaptor' });
    } else if (alfaHose) {
      detectedBrand = 'Alfagomma';
      detectedStandard = 'Hydraulic hose';
      const ser = alfaHose[1];
      const d = alfaHose[2];
      detectedSize = DASH_INCH_MAP[d] || `-${d}`;
      const map: Record<string, string> = {
        '857': 'Flame Resistant MSHA Mining Hose (XC2)',
        T1AT: '1-Wire Braid (SAE 100R1AT / 1SN)',
        T2SC: '2-Wire Compact (EN 857 2SC)',
        T2SN: '2-Wire Braid (SAE 100R2AT / 2SN)',
        T4SP: '4-Spiral (EN 856 4SP)',
        T4SH: '4-Spiral (EN 856 4SH)',
        T50: '4-Spiral (SAE 100R12)',
        T60: '4/6-Spiral 5000 PSI (SAE 100R13)',
        T62: '6-Spiral 6000 PSI (SAE 100R15)',
        '505': 'Suction & Return (SAE 100R4)',
      };
      detectedHoseType = map[ser] || `Alfagomma ${ser}`;
      tokens.push({ token: ser, meaning: `Alfagomma ${ser} ${detectedHoseType}` });
    } else if (alfaFer) {
      detectedBrand = 'Alfagomma';
      detectedStandard = 'Crimp Ferrule';
      detectedSize = DASH_INCH_MAP[alfaFer[2]] || `-${alfaFer[2]}`;
      detectedConnectionType = 'Hose Ferrule / Interlock Collar';
      tokens.push({ token: alfaFer[1], meaning: 'Alfagomma AlfaCrimp Hose Ferrule' });
    } else if (catHose) {
      detectedBrand = 'Caterpillar (CAT)';
      detectedStandard = 'Hydraulic hose';
      const xt = catHose[1];
      const d = catHose[2];
      detectedSize = DASH_INCH_MAP[d] || `-${d}`;
      detectedHoseType =
        xt === '3'
          ? 'CAT XT-3 ES 4-Spiral (4000 PSI / R12 equiv)'
          : xt === '5'
            ? 'CAT XT-5 5000 PSI Spiral (R13 equiv)'
            : 'CAT XT-6 6000 PSI 6-Spiral (R15 equiv)';
      tokens.push({ token: `XT-${xt}`, meaning: detectedHoseType });
    } else if (catSplitFlange) {
      detectedBrand = 'Caterpillar (CAT)';
      detectedStandard = 'SAE Code 61';
      detectedAngle = 'Straight';
      detectedConnectionType = 'CAT Split Flange Clamp Half';
      const szMap: Record<string, string> = {
        '4576': '-12 (3/4")',
        '4577': '-16 (1")',
        '4578': '-20 (1-1/4")',
        '4579': '-24 (1-1/2")',
        '4582': '-32 (2")',
      };
      detectedSize = szMap[catSplitFlange[1]] || detectedSize;
      tokens.push({ token: `1P-${catSplitFlange[1]}`, meaning: 'Caterpillar SAE Code 61 Split Flange Clamp Half' });
    } else if (catSeal) {
      detectedBrand = 'Caterpillar (CAT)';
      const sealToken = catSeal[1];
      const isFlangeSeal = sealToken.startsWith('1P') || sealToken.startsWith('4J');
      detectedStandard = isFlangeSeal ? 'SAE Code 61 / Code 62' : 'ORFS';
      detectedConnectionType = sealToken.startsWith('1P')
        ? 'CAT Rectangular Flange D-Ring Seal'
        : 'CAT OEM Seal / O-Ring';
      const dRingSizeMap: Record<string, string> = {
        '1P-3702': '-12 (3/4")',
        '1P-3703': '-16 (1")',
        '1P-3704': '-20 (1-1/4")',
        '1P-3705': '-24 (1-1/2")',
        '1P-3709': '-32 (2")',
        '1P3702': '-12 (3/4")',
        '1P3703': '-16 (1")',
        '1P3704': '-20 (1-1/4")',
        '1P3705': '-24 (1-1/2")',
        '1P3709': '-32 (2")',
      };
      detectedSize = dRingSizeMap[sealToken] || detectedSize;
      tokens.push({ token: sealToken, meaning: 'Caterpillar Hydraulic O-Ring / Rectangular D-Ring Seal' });
    } else if (komatsuOem) {
      detectedBrand = 'Komatsu';
      const [, pfx, tail] = komatsuOem;
      if (pfx === '07000') {
        detectedStandard = 'Komatsu metric';
        detectedConnectionType = 'Komatsu OEM O-Ring Seal';
        tokens.push({ token: '07000', meaning: 'Komatsu 07000-Series Hydraulic O-Ring Seal' });
      } else if (pfx === '07371') {
        detectedStandard = 'SAE Code 61 / Komatsu';
        detectedConnectionType = 'Komatsu Split Flange Clamp';
        tokens.push({ token: pfx, meaning: 'Komatsu 07371 Split Flange Clamp' });
      } else if (pfx === '07372') {
        detectedStandard = 'SAE Code 62 / Metric Flange Bolt';
        detectedConnectionType = 'Komatsu Split Flange Clamp Bolt';
        tokens.push({ token: pfx, meaning: 'Komatsu 07372 High-Pressure Split Flange Mounting Bolt' });
      } else {
        detectedStandard = 'Komatsu metric 30°';
        detectedHoseType = pfx === '07102' ? '2-Wire High Pressure Hose Assembly' : '4-Spiral Heavy Hose Assembly';
        detectedConnectionType = 'Komatsu OEM Hydraulic Hose Assembly';
        const dashCandidate = tail.slice(1, 3);
        if (DASH_INCH_MAP[dashCandidate]) detectedSize = DASH_INCH_MAP[dashCandidate];
        tokens.push({ token: pfx, meaning: `Komatsu ${pfx} Hydraulic Hose Series (pair with FKX / KOMF)` });
      }
    }
  }

  // --- 2. Aeroquip / Danfoss Nomenclature ---
  if (!detectedBrand) {
    if (/^(?:FC\d{3}|GH\d{3}|EC\d{3}|2661|2781)(?:-\d{1,2})?/.test(upper)) {
      detectedBrand = 'Aeroquip / Danfoss';
      detectedStandard = 'Hydraulic hose';
      const baseSeries = upper.split('-')[0];
      tokens.push({ token: baseSeries, meaning: 'Danfoss Aeroquip Hydraulic Hose Series' });
      detectedHoseType = `Aeroquip ${baseSeries}`;
      const dash = upper.match(/-(\d{2})$/);
      if (dash && DASH_INCH_MAP[dash[1]]) {
        detectedSize = DASH_INCH_MAP[dash[1]];
        tokens.push({ token: `-${dash[1]}`, meaning: `Dash size ${detectedSize}` });
      }
    } else if (/^(?:1AA|1BA|1CA|1SA|1UA|4S|6S|FCM|FBM|FCE|FCP|FCR|FBL|FCL|FF\d|FD\d)/.test(upper)) {
      detectedBrand = 'Aeroquip / Danfoss';
      const prefixMatch = upper.match(/^(1AA|1BA|1CA|1SA|1UA|4S|6S|FCM|FBM|FCE|FCP|FCR|FBL|FCL|FF|FD)/);
      const pref = prefixMatch ? prefixMatch[1] : upper.slice(0, 3);
      const aeroMeaning: Record<string, string> = {
        '1AA': 'Aeroquip MatchMate TTC 1-Piece Crimp Fitting',
        '1BA': 'Aeroquip MatchMate Field-Attachable / Global Fitting',
        '1CA': 'Aeroquip Spiral Crimp Fitting',
        '1SA': 'Aeroquip Internal Skive / Spiral Fitting',
        '1UA': 'Aeroquip Universal Crimp Fitting',
        FCM: 'Aeroquip Anodized Aluminium / Steel Adapter or Hose End',
        FBM: 'Aeroquip Bulk-Packaged Hose End / Adapter',
        FCE: 'Aeroquip Nickel-Plated Hose End / Adapter',
        FCP: 'Aeroquip Preassembled Hose Assembly / Kit',
        FBL: 'Aeroquip Socketless Push-On Fitting (Bulk)',
        FCL: 'Aeroquip Socketless Push-On Fitting',
        FF: 'Aeroquip Flat-Face / Industrial Adapter or Coupling',
        FD: 'Aeroquip Quick-Disconnect Hydraulic Coupling',
      };
      tokens.push({ token: pref, meaning: aeroMeaning[pref] || 'Danfoss Aeroquip Hydraulic Fitting' });
      if (pref === 'FD') {
        detectedStandard = 'Quick Coupler';
        detectedConnectionType = 'Aeroquip Quick-Disconnect Coupling';
      }
      if (/(?:FJ90|FJ45|FJ\b)/.test(upper)) {
        detectedStandard = 'JIC 37°';
        detectedConnectionType = 'Female JIC 37° Swivel';
        tokens.push({ token: 'FJ', meaning: 'Aeroquip Female JIC 37° Flare Swivel' });
      } else if (/DKL/.test(upper)) {
        detectedStandard = 'DIN Light Series';
        detectedConnectionType = 'Female DIN 24° Light (DKOL)';
        tokens.push({ token: 'DKL', meaning: 'Aeroquip DIN Light Swivel' });
      } else if (/DKS/.test(upper)) {
        detectedStandard = 'DIN Heavy Series';
        detectedConnectionType = 'Female DIN 24° Heavy (DKOS)';
        tokens.push({ token: 'DKS', meaning: 'Aeroquip DIN Heavy Swivel' });
      } else if (/\d(?:FS|FR)/.test(upper)) {
        detectedStandard = 'ORFS';
        detectedConnectionType = 'Female ORFS Swivel';
        tokens.push({ token: 'FS/FR', meaning: 'Aeroquip O-Ring Face Seal Swivel' });
      } else if (/\dMB/.test(upper)) {
        detectedStandard = 'SAE ORB';
        detectedConnectionType = 'Male SAE O-Ring Boss';
        tokens.push({ token: 'MB', meaning: 'Aeroquip Male O-Ring Boss' });
      } else if (/\dMP/.test(upper)) {
        detectedStandard = 'NPT';
        detectedConnectionType = 'Male NPTF Pipe';
        tokens.push({ token: 'MP', meaning: 'Aeroquip Male NPTF Taper Pipe' });
      }
    }
  }

  // --- 3. Jachris / Hazmat / Gates Prefix & Category checks ---
  if (upper.startsWith('NIP ')) {
    tokens.push({ token: 'NIP', meaning: 'Hex / Pipe Adapter Nipple' });
    detectedConnectionType = detectedConnectionType || 'Male × Male Adapter';
    const nipPorts = upper.match(/\bNIP\s*\d{2}([JNBOS])\d{2}([JNBOS])\b/);
    if (nipPorts) {
      const codeStd = (ch: string) =>
        ch === 'J' ? 'JIC 37°' : ch === 'N' ? 'NPT' : ch === 'B' ? 'BSP' : ch === 'O' ? 'ORFS' : 'SAE ORB';
      const s1 = codeStd(nipPorts[1]);
      const s2 = codeStd(nipPorts[2]);
      detectedStandard = s1 === s2 ? s1 : `${s1} / ${s2}`;
    }
  }
  if (upper.startsWith('RED ') || /\b(?:\d{2}F-?JS\d{2}J)\b/.test(upper)) {
    const isHyphenJicRed = /\b(?:RED\s*)?\d{2}F-?JS\d{2}J\b/.test(upper);
    tokens.push({
      token: isHyphenJicRed ? 'F-JS..J / RED' : 'RED',
      meaning: isHyphenJicRed
        ? 'Jachris Female JIC 37° × Male JIC 37° Reducer (Hazmat WC5015 / Weatherhead C5015 equiv)'
        : 'Hydraulic Reducer / Expander Adapter',
    });
    detectedConnectionType =
      detectedConnectionType ||
      (isHyphenJicRed ? 'Female JIC 37° × Male JIC 37° Reducer' : 'Reducer Adapter');
    const redPorts =
      upper.match(/\b(?:RED\s*)?(\d{2})(F-?JS)(\d{2})(J)\b/) ||
      upper.match(/\bRED\s*\d{2}([A-Z]{1,3})\d{2}([A-Z]{1,3})\b/);
    if (redPorts) {
      const p1Std = redPorts.length >= 5 ? redPorts[2] : redPorts[1];
      const p2Std = redPorts.length >= 5 ? redPorts[4] : redPorts[2];
      const codeStd = (s: string) =>
        s.startsWith('J') || s.startsWith('F')
          ? 'JIC 37°'
          : s.startsWith('N')
            ? 'NPT'
            : s.startsWith('B')
              ? 'BSP'
              : s.startsWith('O')
                ? 'ORFS'
                : 'SAE';
      const s1 = codeStd(p1Std);
      const s2 = codeStd(p2Std);
      detectedStandard = s1 === s2 ? s1 : `${s1} / ${s2}`;
      if (isHyphenJicRed) {
        detectedBrand = detectedBrand || 'Jachris / Hazmat';
        detectedAngle = detectedAngle || 'Straight';
      }
    }
  }
  if (upper.startsWith('CDGMS') || upper.startsWith('CDGM') || upper.startsWith('CDGG')) {
    detectedBrand = detectedBrand || 'Jachris / Customer';
    tokens.push({ token: upper.slice(0, 5), meaning: 'Jachris / Customer Coupling Stock Prefix' });
  } else if (/^HHW[BS]/.test(upper)) {
    detectedBrand = detectedBrand || 'Jachris';
    tokens.push({ token: upper.slice(0, 4), meaning: 'Jachris / Mining Hydraulic Hose Assembly Prefix' });
  } else if (/^G(?:25|45|60|63|64|65|73)\d{3}/.test(upper)) {
    detectedBrand = detectedBrand || 'Gates';
    tokens.push({ token: upper.slice(0, 6), meaning: 'Gates Coupling / Hydraulic Adapter Part Prefix' });
  } else if (upper.includes('FLC')) {
    detectedBrand = detectedBrand || 'Gates / CAT OEM';
  } else if (upper.includes('FKX')) {
    detectedBrand = detectedBrand || 'Gates / Komatsu OEM';
  }

  // Hose series (Gates + Hazmat PDF nomenclature)
  if (!detectedHoseType) {
    if (/^R2AT\d{2}HT/.test(upper)) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: 'R2AT..HT', meaning: 'Hazmat 2-Wire High/Low Temp Hose (SAE 100R2AT)' });
      detectedHoseType = '2-Wire High/Low Temp (R2AT HT)';
    } else if (upper.startsWith('R2AT') || upper.includes('2SN')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: 'R2AT', meaning: '2-Wire Braid Hydraulic Hose (SAE 100R2AT / 2SN)' });
      detectedHoseType = '2-Wire (SAE 100R2AT / 2SN)';
    } else if (upper.startsWith('R1AT') || upper.includes('1SN')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: 'R1AT', meaning: '1-Wire Braid Hydraulic Hose (SAE 100R1AT / 1SN)' });
      detectedHoseType = '1-Wire (SAE 100R1AT / 1SN)';
    } else if (upper.startsWith('4SP')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: '4SP', meaning: '4-Spiral High-Pressure Hose (EN 856 4SP)' });
      detectedHoseType = '4-Spiral (4SP)';
    } else if (upper.startsWith('4SH')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: '4SH', meaning: '4-Spiral Extra High-Pressure Hose (EN 856 4SH)' });
      detectedHoseType = '4-Spiral (4SH)';
    } else if (upper.startsWith('4ST')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: '4ST+', meaning: '4-Spiral High-Impulse Hose' });
      detectedHoseType = '4-Spiral (4ST+)';
    } else if (upper.startsWith('R15')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: 'R15', meaning: '6-Spiral Extreme Pressure Hose (SAE 100R15)' });
      detectedHoseType = '6-Spiral (SAE 100R15)';
    } else if (/^GST\d/.test(upper)) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: 'GST', meaning: 'Hazmat General Purpose / Solvent Hose' });
      detectedHoseType = 'GP / Solvent (GST)';
    } else if (upper.startsWith('XC2') || upper.startsWith('XC-')) {
      detectedBrand = detectedBrand || 'Hazmat';
      tokens.push({ token: 'XC2', meaning: 'Hazmat Flame Resistant Hose (Alfagomma 857 equiv)' });
      detectedHoseType = 'Flame Resistant (XC2)';
    } else if (/\b\d{1,2}GSP?1F-?(2|4|6)\b/.test(upper)) {
      const fMatch = upper.match(/\b(\d{1,2})(GS?|GSP)1F-?(2|4|6)\b/);
      const fDash = fMatch?.[1]?.padStart(2, '0') || '';
      const fWire = fMatch?.[3] || '2';
      detectedBrand = detectedBrand || 'Gates';
      detectedStandard = 'Crimp Ferrule';
      detectedConnectionType = 'Swaged Hose Ferrule / No-Skive Collar';
      if (fDash && DASH_INCH_MAP[fDash]) {
        detectedSize = detectedSize || DASH_INCH_MAP[fDash];
      }
      if (fWire === '2') {
        detectedHoseType = '2-Wire No-Skive Ferrule';
        tokens.push({
          token: `${fMatch?.[2] || 'GSP'}1F-2`,
          meaning: 'Gates 2-Wire No-Skive Ferrule (Hazmat D220000 / Intertraco SN03T equiv)',
        });
      } else if (fWire === '4') {
        detectedHoseType = '4-Spiral Ferrule';
        tokens.push({
          token: `${fMatch?.[2] || 'GSP'}1F-4`,
          meaning: 'Gates 4-Spiral Non-Skive Ferrule (Hazmat D560000 / Intertraco S0420 equiv)',
        });
      } else {
        detectedHoseType = '6-Spiral Ferrule';
        tokens.push({
          token: `${fMatch?.[2] || 'GSP'}1F-6`,
          meaning: 'Gates 6-Spiral Non-Skive Ferrule (Hazmat D660022 / Intertraco S619 equiv)',
        });
      }
    } else if (/\b\d{1,2}GS/.test(upper) || upper.includes('GSP')) {
      detectedBrand = detectedBrand || 'Gates';
      tokens.push({ token: 'GS / GSP', meaning: 'Gates GlobalSpiral (4-Spiral / High Pressure) Coupling' });
      detectedHoseType = '4-spiral';
    } else if (/\b\d{1,2}G1\b/.test(upper)) {
      detectedBrand = detectedBrand || 'Gates';
      tokens.push({ token: 'G1', meaning: 'Gates Global G1 1-Wire Braid Hydraulic Hose (SAE 100R1AT / EN 853 1SN)' });
      detectedHoseType = '1-Wire (SAE 100R1AT / EN 853 1SN)';
      detectedStandard = detectedStandard || 'SAE 100R1AT / EN 853 1SN';
    } else if (/\b\d{1,2}G2\b/.test(upper)) {
      detectedBrand = detectedBrand || 'Gates';
      tokens.push({ token: 'G2', meaning: 'Gates Global G2 2-Wire Braid Hydraulic Hose (SAE 100R2AT / EN 853 2SN)' });
      detectedHoseType = '2-Wire (SAE 100R2AT / EN 853 2SN)';
      detectedStandard = detectedStandard || 'SAE 100R2AT / EN 853 2SN';
    } else if (/\b\d{1,2}G\d/.test(upper) || /\b\d{1,2}G-/.test(upper)) {
      detectedBrand = detectedBrand || 'Gates';
      tokens.push({ token: 'G', meaning: 'Gates MegaCrimp / G-Series Braided Hose Coupling' });
      detectedHoseType = 'Wire braid';
    }
  }

  // Intertraco Ferrules & B-Series Hose Inserts (before generic fallback)
  if (!detectedStandard && !detectedSize) {
    const ferMatch = upper.match(/^(SN03T|S0420|S619|S00TK|S0210)[-\s]?(\d{2})?/);
    const interBMatch = upper.match(/^(FJH(?:11|41|91)B|FB(?:13|43|93)B|OR(?:13|43|93)B|FL(?:13|43|93)B|FS(?:13|43|93)B|AX(?:10|40|90|12)B)[-\s]?(\d{2})?[-\s]?(\d{2})?/);
    if (ferMatch) {
      const [, ser, d] = ferMatch;
      detectedBrand = detectedBrand || 'Intertraco';
      detectedStandard = 'Crimp Ferrule';
      detectedConnectionType = 'Swaged Hose Ferrule / Interlock Collar';
      const hazSeries =
        ser === 'D560000' || ser === 'S0420'
          ? 'Hazmat D560000'
          : ser === 'S619'
            ? 'Hazmat D660022'
            : ser === 'S00TK'
              ? 'Hazmat D770000'
              : 'Hazmat D220000';
      tokens.push({ token: ser, meaning: `Intertraco ${ser} Ferrule (${hazSeries} equiv)` });
      if (d && DASH_INCH_MAP[d]) {
        detectedSize = DASH_INCH_MAP[d];
      }
    } else if (interBMatch) {
      const [, pref, h, end] = interBMatch;
      detectedBrand = detectedBrand || 'Intertraco';
      detectedAngle = /4[013]B/.test(pref) ? '45°' : /9[013]B/.test(pref) ? '90°' : 'Straight';
      if (pref.startsWith('FJH')) {
        detectedStandard = 'JIC 37°';
        detectedConnectionType = 'Female JIC 37° Swivel';
      } else if (pref.startsWith('FB')) {
        detectedStandard = 'BSPP';
        detectedConnectionType = 'Female BSPP 60° Cone Swivel';
      } else if (pref.startsWith('OR')) {
        detectedStandard = 'ORFS';
        detectedConnectionType = 'Female ORFS Swivel';
      } else if (pref.startsWith('FL')) {
        detectedStandard = 'DIN Light Series';
        detectedConnectionType = 'Female DIN 24° Light (DKOL)';
      } else if (pref.startsWith('FS')) {
        detectedStandard = 'DIN Heavy Series';
        detectedConnectionType = 'Female DIN 24° Heavy (DKOS)';
      } else if (pref === 'AX12B') {
        detectedStandard = 'SAE Code 62';
        detectedConnectionType = '4-Bolt Heavy Flange Code 62';
      } else {
        detectedStandard = 'SAE Code 61';
        detectedConnectionType = '4-Bolt Flange Code 61';
      }
      tokens.push({ token: pref, meaning: `Intertraco B-Series ${detectedStandard} Hose Insert` });
      if (h && end) {
        detectedSize =
          pref.startsWith('FL') || pref.startsWith('FS')
            ? `${end}mm × ${DASH_INCH_MAP[h] || `-${h}`}`
            : h === end
              ? DASH_INCH_MAP[h] || `-${h}`
              : `-${h} × -${end}`;
      }
    }
  }

  // Hazmat / HAW / Eaton Weatherhead adaptors & D1B / D1BT / DIBT / DIBJ series
  if (!detectedStandard && !detectedSize) {
    const wcMatch = upper.match(
      /^(W?C5015|W?C5129|W?C5205|W?C5229|W?C5305|W?C5315|W?C5325|W?C3069|W?C3109|W?C3309|W?TF5355|C5355|W?TF5365|C5365|W?TF5405|C5405|W?TF5506|C5506|W?TF5705|C5705|W?TF5706|C5706|W?TF5707|C5707|W?TF3507|C3507|W?TF3708|C3708|W?TF3709|C3709)(?:[-X]?(\d{1,2})(?:[-X]?(\d{1,2}))?)?/
    );
    const d1bMatch = upper.match(/^(D1BJ|DIBJ|D1BT|DIBT|D1B|DIB|BF)[-\s]?(90)?[-\s]?(\d{2})[-\s]?(\d{2})?/);
    if (wcMatch) {
      const [, rawPrefix, p1Raw, p2Raw] = wcMatch;
      const p1 = p1Raw && p1Raw.length === 1 ? `0${p1Raw}` : p1Raw;
      const p2 = p2Raw && p2Raw.length === 1 ? `0${p2Raw}` : p2Raw;
      const isBareWeatherhead = /^C\d{4}$/.test(rawPrefix) || /^TF\d{4}$/.test(rawPrefix);
      detectedBrand = detectedBrand || (isBareWeatherhead ? 'Eaton / Weatherhead' : 'Hazmat');
      const normPfx = rawPrefix.replace(/^(?:W|C|TF)+/, '');
      if (p1 && p2) {
        detectedSize = p1 === p2 ? (DASH_INCH_MAP[p1] || `-${p1}`) : `-${p1} × -${p2}`;
      } else if (p1 && DASH_INCH_MAP[p1]) {
        detectedSize = DASH_INCH_MAP[p1];
      }
      if (normPfx === '5015') {
        detectedStandard = 'JIC 37°';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Female JIC × Male JIC Union / Reducer';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat JIC 37° Union / Reducer' });
      } else if (normPfx === '5129' || normPfx === '5229') {
        detectedStandard = 'JIC 37°';
        detectedAngle = 'Straight';
        detectedConnectionType = normPfx === '5129' ? 'Female JIC 37° Cap' : 'Male JIC 37° Plug';
        tokens.push({ token: rawPrefix, meaning: `Weatherhead/Hazmat ${detectedConnectionType}` });
      } else if (normPfx === '5205') {
        detectedStandard = 'JIC 37° / NPT';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male JIC 37° × Male NPT Pipe Adaptor';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat JIC 37° Male × Male NPT Adaptor' });
      } else if (normPfx === '5305') {
        detectedStandard = 'JIC 37°';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male JIC 37° × Male JIC 37° Straight Union';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat Male JIC 37° Straight Union' });
      } else if (normPfx === '5325') {
        detectedStandard = 'JIC 37°';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male JIC 37° Bulkhead Union';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat JIC 37° Bulkhead Union' });
      } else if (normPfx === '5405') {
        detectedStandard = 'JIC 37° / NPT';
        detectedAngle = '90°';
        detectedConnectionType = '90° Male JIC 37° × Male NPT Elbow Adaptor';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat 90° JIC 37° × Male NPT Elbow Adaptor' });
      } else if (normPfx === '5355') {
        detectedStandard = 'JIC 37° / NPT';
        detectedAngle = '45°';
        detectedConnectionType = '45° Male JIC 37° × Male NPT Elbow Adaptor';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat 45° JIC 37° × Male NPT Elbow' });
      } else if (normPfx === '5365') {
        detectedStandard = 'JIC 37° / SAE ORB';
        detectedAngle = '45°';
        detectedConnectionType = '45° Male JIC 37° × Male SAE ORB Elbow';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat 45° JIC 37° × SAE ORB Elbow' });
      } else if (normPfx === '5506') {
        detectedStandard = 'JIC 37°';
        detectedAngle = '90°';
        detectedConnectionType = '90° Male JIC 37° × Female JIC Swivel Elbow';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat 90° JIC Swivel Elbow' });
      } else if (normPfx === '5705' || normPfx === '5706' || normPfx === '5707') {
        detectedStandard = 'JIC 37°';
        detectedAngle = '90°';
        detectedConnectionType =
          normPfx === '5706' ? 'JIC 37° Swivel Run Tee' : normPfx === '5707' ? 'JIC 37° Swivel Branch Tee' : 'All-Male JIC 37° Tee';
        tokens.push({ token: rawPrefix, meaning: `Weatherhead/Hazmat ${detectedConnectionType}` });
      } else if (normPfx === '5315') {
        detectedStandard = 'JIC 37° / SAE ORB';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male JIC 37° × Male SAE O-Ring Boss Adaptor';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat JIC 37° × SAE ORB Adaptor' });
      } else if (normPfx === '3309') {
        detectedStandard = 'ORFS / SAE ORB';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male ORFS × Male SAE O-Ring Boss Adaptor';
        tokens.push({ token: rawPrefix, meaning: 'Weatherhead/Hazmat ORFS × SAE ORB Adaptor' });
      } else {
        detectedStandard = 'NPT';
        detectedAngle = /^(3507|3708|3709)$/.test(normPfx) ? '90°' : 'Straight';
        detectedConnectionType =
          normPfx === '3109'
            ? 'Male NPT × Female NPT Reducer Bushing'
            : normPfx === '3069'
              ? 'Male NPT × Male NPT Hex Nipple'
              : normPfx === '3709'
                ? 'All-Female NPTF Pipe Tee'
                : 'NPT Pipe Adaptor';
        tokens.push({ token: rawPrefix, meaning: `Weatherhead/Hazmat ${detectedConnectionType}` });
      }
    } else if (d1bMatch) {
      const [, prefix, ang90, p1, p2] = d1bMatch;
      detectedBrand = detectedBrand || 'HAW / Hazmat';
      if (p1 && p2) {
        detectedSize = p1 === p2 ? (DASH_INCH_MAP[p1] || `-${p1}`) : `-${p1} × -${p2}`;
      } else if (p1 && DASH_INCH_MAP[p1]) {
        detectedSize = DASH_INCH_MAP[p1];
      }
      if (prefix === 'D1BJ' || prefix === 'DIBJ') {
        detectedStandard = 'JIC 37° / BSP';
        detectedAngle = ang90 ? '90°' : 'Straight';
        detectedConnectionType = ang90
          ? '90° Male JIC 37° × Male BSP Adaptor'
          : 'Male JIC 37° × Male BSP Adaptor';
        tokens.push({ token: prefix, meaning: 'HAW / Hazmat Male JIC 37° × Male BSP Adaptor' });
      } else if (prefix === 'D1B' || prefix === 'DIB') {
        detectedStandard = 'BSP / BSPT';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male BSPT Taper / BSP Adaptor';
        tokens.push({ token: prefix, meaning: 'HAW / Hazmat Male BSP / BSPT Taper Adaptor' });
      } else if (prefix === 'BF') {
        detectedStandard = 'BSPP';
        detectedAngle = 'Straight';
        detectedConnectionType = 'Male BSPP × Female BSPP Swivel Adaptor';
        tokens.push({ token: prefix, meaning: 'HAW / Hazmat BSPP Male × Female Adaptor' });
      } else if (upper.replace(/[\s-]/g, '') === 'D1BT3232' || upper.replace(/[\s-]/g, '') === 'DIBT3232') {
        detectedStandard = 'NPT / BSP';
        detectedAngle = 'Straight';
        detectedConnectionType = 'NPT / BSP Adaptor';
        tokens.push({ token: 'D1BT3232', meaning: 'Hazmat NPT / BSP Adaptor (-32)' });
      } else {
        detectedStandard = 'Crimp Ferrule';
        detectedConnectionType = 'Hose Ferrule / Interlock Collar';
        tokens.push({ token: prefix, meaning: 'Hazmat Wire / Teflon Hose Collar' });
      }
    }
  }

  // Jump-size / unequal port detection across codes & descriptions (e.g. -12 on one side to -10 on the other)
  const jumpAnalysis = analyzeJumpSize({
    code: upper,
    description: upper,
    connectionType: detectedConnectionType,
  });

  if (jumpAnalysis.isJumpSize) {
    detectedSize = jumpAnalysis.formattedSize;
    tokens.push({
      token: `${jumpAnalysis.sideALabel} × ${jumpAnalysis.sideBLabel}`,
      meaning: `Jump size (${jumpAnalysis.sideALabel} on one side to ${jumpAnalysis.sideBLabel} on the other)`,
    });
    if (!detectedConnectionType) {
      detectedConnectionType = jumpAnalysis.classificationHint || 'Jump-Size Adapter / Reducer';
    } else if (!/REDUCER|EXPANDER|JUMP/i.test(detectedConnectionType)) {
      detectedConnectionType = `${detectedConnectionType} (Jump Size)`;
    }
  }

  // Dash size detection (first two digits or -XX) if not already found
  if (!detectedSize) {
    const dashMatch =
      upper.match(/(?:R2AT|R1AT|4SP|4SH|4ST|R15|GST|R8-|R4-|XC2\s*-\s*|XC-)(\d{2})/) ||
      upper.match(/(?:^|\s|-)(\d{2})(?:G|GS|J|M|F|B|N|O|FL|S|L)/) ||
      upper.match(/-\s*(\d{2})(?:[A-Z]|$)/) ||
      upper.match(/(\d{2})/);
    if (dashMatch && DASH_INCH_MAP[dashMatch[1]]) {
      detectedSize = DASH_INCH_MAP[dashMatch[1]];
      tokens.push({ token: dashMatch[1], meaning: `Dash size ${detectedSize}` });
    }
  }

  // Thread / End Standard tokens (never conflated)
  if (!detectedStandard) {
    if (upper.includes('FLC')) {
      detectedStandard = 'SAE Code 62 (CAT Heavy Lip)';
      detectedConnectionType = detectedConnectionType || 'CAT-Style Heavy 4-Bolt Flange (6000 PSI)';
      tokens.push({
        token: 'FLC',
        meaning: 'Caterpillar-Style Code 62 Heavy Lip 4-Bolt Flange Head (14.2mm)',
      });
    } else if (upper.includes('FLH') || upper.startsWith('FL6') || upper.startsWith('FL9')) {
      detectedStandard = 'SAE Code 62';
      detectedConnectionType = detectedConnectionType || '4-Bolt Heavy Flange (6000 PSI)';
      tokens.push({
        token: upper.startsWith('FL6') ? 'FL6' : upper.startsWith('FL9') ? 'FL9' : 'FLH',
        meaning: 'SAE Code 62 Heavy 4-Bolt Flange Head',
      });
    } else if (upper.startsWith('FL3') || upper.includes('FL') || upper.includes('LH')) {
      detectedStandard = 'SAE Code 61';
      detectedConnectionType = detectedConnectionType || '4-Bolt Standard Flange';
      tokens.push({
        token: upper.startsWith('FL3') ? 'FL3' : upper.includes('FL') ? 'FL' : 'LH',
        meaning: 'SAE Code 61 4-Bolt Flange Head',
      });
    } else if (upper.includes('FORFS') || upper.includes('FFOR') || upper.includes('ORFS') || upper.startsWith('ORSAE')) {
      detectedStandard = 'ORFS';
      detectedConnectionType =
        detectedConnectionType ||
        (upper.includes('FORFS') || upper.includes('FFOR') || upper.startsWith('ORFSF')
          ? 'Female ORFS Swivel'
          : 'ORFS Flat Face');
      tokens.push({ token: upper.includes('FFOR') ? 'FFOR' : 'ORFS', meaning: 'O-Ring Face Seal (SAE J1453)' });
    } else if (upper.startsWith('JICF') || upper.startsWith('JICM') || upper.includes('FJX') || upper.includes('MJ') || /\d{2}J/.test(upper)) {
      detectedStandard = 'JIC 37°';
      detectedConnectionType =
        detectedConnectionType ||
        (upper.startsWith('JICF') || upper.includes('FJX') ? 'Female JIC 37° Swivel' : 'Male JIC 37° Flare');
      tokens.push({ token: upper.includes('FJX') ? 'FJX' : upper.startsWith('JIC') ? 'JIC' : 'J', meaning: 'JIC 37° Flare (SAE J514)' });
    } else if (/^MET[MF]/.test(upper)) {
      const mMet = upper.match(/^(MET[MF])(?:45|90)?-?(\d{2})?-?(L|S)?-?(\d{2})?/i);
      const prefix = mMet?.[1]?.toUpperCase() || 'METM';
      const isMale = prefix === 'METM';
      const tubeOd = mMet?.[2] || '';
      const series = (mMet?.[3] || '').toUpperCase();
      const hoseDash = mMet?.[4] || '';
      const dinThreadMap: Record<string, string> = {
        '06L': 'M12×1.5',
        '08L': 'M14×1.5',
        '10L': 'M16×1.5',
        '12L': 'M18×1.5',
        '15L': 'M22×1.5',
        '18L': 'M26×1.5',
        '22L': 'M30×2.0',
        '28L': 'M36×2.0',
        '35L': 'M45×2.0',
        '42L': 'M52×2.0',
        '06S': 'M14×1.5',
        '08S': 'M16×1.5',
        '10S': 'M18×1.5',
        '12S': 'M20×1.5',
        '14S': 'M22×1.5',
        '16S': 'M24×1.5',
        '20S': 'M30×2.0',
        '25S': 'M36×2.0',
        '30S': 'M42×2.0',
        '38S': 'M52×2.0',
      };
      const seriesKey = tubeOd && series ? `${tubeOd}${series}` : '';
      const threadSpec = seriesKey ? dinThreadMap[seriesKey] : undefined;

      detectedBrand = detectedBrand || 'Hazmat';
      detectedStandard = series === 'L' ? 'DIN Light Series' : 'DIN Heavy Series';
      detectedConnectionType =
        detectedConnectionType ||
        (isMale
          ? `Male Metric DIN 24° Cone (${series === 'L' ? 'Light L' : series === 'S' ? 'Heavy S' : 'DIN 2353'})`
          : `Female DIN 24° Swivel O-Ring (${series === 'L' ? 'Light DKOL' : series === 'S' ? 'Heavy DKOS' : 'DIN 2353'})`);

      tokens.push({
        token: prefix,
        meaning: isMale
          ? 'Male Metric DIN 24° Cone Stud/Insert (Hazmat METM)'
          : 'Female Metric DIN 24° Swivel O-Ring (Hazmat METF / DKO)',
      });
      if (seriesKey) {
        tokens.push({
          token: seriesKey,
          meaning: `${Number(tubeOd)} mm Tube OD DIN 24° ${series === 'L' ? 'Light (L)' : 'Heavy (S)'}${threadSpec ? ` (${threadSpec})` : ''}`,
        });
      }
      if (hoseDash && DASH_INCH_MAP[hoseDash]) {
        detectedSize = DASH_INCH_MAP[hoseDash];
        tokens.push({
          token: hoseDash,
          meaning: `Hose Dash ${detectedSize}`,
        });
      }
    } else if (upper.includes('DKOL') || upper.includes('FDLOR') || /\b\d{2}L\b/.test(upper)) {
      detectedStandard = 'DIN Light Series';
      detectedConnectionType = detectedConnectionType || 'Female DIN 24° Cone O-Ring (Light)';
      tokens.push({ token: upper.includes('FDLOR') ? 'FDLOR' : 'DKOL', meaning: 'DIN 24° Cone Light Series (L)' });
    } else if (upper.includes('DKOS') || upper.includes('FDHOR') || /\b\d{2}S\b/.test(upper)) {
      detectedStandard = 'DIN Heavy Series';
      detectedConnectionType = detectedConnectionType || 'Female DIN 24° Cone O-Ring (Heavy)';
      tokens.push({ token: upper.includes('FDHOR') ? 'FDHOR' : 'DKOS', meaning: 'DIN 24° Cone Heavy Series (S)' });
    } else if (upper.startsWith('BSPF') || upper.startsWith('BSPM') || upper.includes('FBSP') || upper.includes('MBSP') || upper.includes('BSPP')) {
      detectedStandard = 'BSPP';
      detectedConnectionType = detectedConnectionType || 'BSPP 60° Cone / Parallel Pipe';
      tokens.push({ token: upper.startsWith('BSP') ? 'BSPF/M' : 'BSPP', meaning: 'British Standard Pipe Parallel (ISO 228-1)' });
    } else if (upper.includes('BSPT')) {
      detectedStandard = 'BSPT';
      detectedConnectionType = detectedConnectionType || 'British Standard Pipe Taper';
      tokens.push({ token: 'BSPT', meaning: 'British Standard Pipe Taper (ISO 7-1)' });
    } else if (upper.includes('FKM') || upper.includes('FKX') || upper.includes('KMT') || upper.startsWith('KOMF')) {
      detectedStandard = 'Komatsu metric 30°';
      detectedConnectionType = detectedConnectionType || 'Komatsu 30° Metric Flare';
      tokens.push({
        token: upper.startsWith('KOMF') ? 'KOMF' : upper.includes('FKX') ? 'FKX' : upper.includes('FKM') ? 'FKM' : 'KMT',
        meaning: 'Komatsu Metric 30° Flare (JIS B 8363)',
      });
    } else if (
      /\b\d+MP\b/.test(upper) ||
      /(?:^|[-\s])\d{2}N\b/.test(upper) ||
      /\bNPTF?\b/.test(upper)
    ) {
      detectedStandard = 'NPT';
      detectedConnectionType = detectedConnectionType || 'Male NPTF Taper Pipe';
      tokens.push({ token: 'N / MP', meaning: 'NPT / NPTF National Pipe Taper' });
    } else if (/^(D560000|D220000|D200000|D660022|D770000|DIBT|D1BT)/.test(upper)) {
      detectedBrand = detectedBrand || 'Hazmat';
      detectedStandard = 'Crimp Ferrule';
      tokens.push({ token: upper.slice(0, 7), meaning: 'Hazmat Hose Ferrule / Interlock Collar' });
    } else if (upper.includes('COMPRESSED AIR')) {
      detectedStandard = 'Compressed Air Hose';
      detectedHoseType = detectedHoseType || 'Compressed Air Heavy Duty Hose';
      tokens.push({ token: 'AIR HOSE', meaning: 'Compressed Air Industrial Hose' });
    }
  }

  // Match against imported Gates abbreviation reference dictionary (pre-sorted once)
  if (gatesRefs.length > 0 && tokens.length < 8) {
    const sortedRefs = getSortedGatesRefs(gatesRefs);
    const seenAbbr = new Set<string>();
    for (const ref of sortedRefs) {
      const abbr = ref.abbreviation.trim().toUpperCase();
      if (abbr.length < 3) continue;
      if (upper.includes(abbr) && !seenAbbr.has(abbr)) {
        seenAbbr.add(abbr);
        tokens.push({
          token: ref.abbreviation,
          meaning: `Gates #${ref.number || '—'}: ${ref.description}`,
        });
        if (tokens.length >= 8) break;
      }
    }
  }

  // Angle tokens if not already resolved by Manuli code structure (avoid confusing hose roll lengths like "X 90M")
  if (!detectedAngle) {
    const isLinearRollLength = /\bX\s*90\s*M\b|\b90\s*M\s+(?:ROLL|BLK|BLACK|COMPRESSED|AIR|HOSE)\b/.test(upper);
    if (!isLinearRollLength && /(?:[A-Z\d-]90M\b)/.test(upper)) {
      detectedAngle = '90° (Medium Drop)';
      tokens.push({ token: '90M', meaning: '90° Elbow, Medium Drop' });
    } else if (upper.includes('90S') || upper.includes('9S')) {
      detectedAngle = '90° (Short Drop)';
      tokens.push({ token: upper.includes('90S') ? '90S' : '9S', meaning: '90° Elbow, Short Drop' });
    } else if (upper.includes('90L')) {
      detectedAngle = '90° (Long Drop)';
      tokens.push({ token: '90L', meaning: '90° Elbow, Long Drop' });
    } else if (!isLinearRollLength && /(?:^|[^A-Z\d])90(?:°|º|\b|[-A-Z])/.test(upper)) {
      detectedAngle = '90°';
      tokens.push({ token: '90', meaning: '90° Elbow' });
    } else if (/(?:^|[^A-Z\d])45(?:°|º|\b|[-A-Z])/.test(upper)) {
      detectedAngle = '45°';
      tokens.push({ token: '45', meaning: '45° Elbow' });
    }
  }

  if (tokens.length === 0) return null;

  const recommendedCategory = inferFittingCategory({
    code: upper,
    description: rawQuery,
    threadType: detectedStandard,
    connectionType: detectedConnectionType,
  });

  const classificationSummary = jumpAnalysis.isJumpSize
    ? `${jumpAnalysis.classificationHint || 'Jump-Size Fitting'} (${recommendedCategory})`
    : recommendedCategory;

  return {
    detectedBrand,
    detectedStandard,
    detectedSize,
    detectedAngle,
    detectedHoseType,
    detectedConnectionType,
    isJumpSize: jumpAnalysis.isJumpSize,
    jumpSizeLabel: jumpAnalysis.isJumpSize ? jumpAnalysis.formattedSize : undefined,
    recommendedCategory,
    classificationSummary,
    tokenBreakdown: tokens,
    reasoning: jumpAnalysis.isJumpSize
      ? `Detected unequal jump-size configuration (${jumpAnalysis.formattedSize}) classified under ${recommendedCategory}. Cross-reference codes are never fabricated when absent from the catalogue.`
      : 'Multi-brand hydraulic nomenclature breakdown across Jachris, Gates, Aeroquip, Manuli, Fluiconnecto, Parker, Alfagomma, CAT, Komatsu, and Hazmat conventions. Cross-reference codes are never fabricated when absent from the catalogue.',
  };
}

function getMissingFields(record: FittingRecord): string[] {
  const missing: string[] = [];
  if (!record.jachrisCode?.trim()) missing.push('Jachris code');
  if (!record.regularCode?.trim()) missing.push('Regular code');
  if (!record.supplierItemCode?.trim()) missing.push('Hazmat / Supplier code');
  if (!record.gatesCode?.trim()) missing.push('Gates code');
  if (!record.threadType?.trim()) missing.push('Thread type');
  return missing;
}

// --- O(1) Indexed Multi-Brand Catalogue Decoder ---

export interface CatalogueDecoderIndex {
  exactJachris: Map<string, FittingRecord>;
  exactRegular: Map<string, FittingRecord>;
  exactSupplier: Map<string, FittingRecord>;
  exactGates: Map<string, FittingRecord>;
  exactStockApn: Map<string, FittingRecord>;
  hazmatByCode: Map<string, HazmatStockRecord[]>;
  specBuckets: Map<string, FittingRecord[]>;
  sortedGatesRefs: GatesReferenceRecord[];
  searchEntries: Array<{
    record: FittingRecord;
    searchBlobUpper: string;
    codesCompact: string[];
    descTokenSet: Set<string>;
  }>;
  tokenToEntryIdx: Map<string, number[]>;
  hazmatSearchEntries: Array<{
    record: HazmatStockRecord;
    candidatesUpper: string[];
    candidatesCompact: string[];
    descUpper: string;
  }>;
  hazmatTokenToIdx: Map<string, number[]>;
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  gatesRefs: GatesReferenceRecord[];
}

function addCodeKeys(map: Map<string, FittingRecord>, code: string | undefined, record: FittingRecord) {
  if (!code) return;
  for (const key of expandCodeAliases(code)) {
    if (key && !map.has(key)) map.set(key, record);
  }
}

const DESC_SYNONYMS: Record<string, string> = {
  BLACK: 'BLK',
  WHITE: 'WHT',
  METRE: 'M',
  METRES: 'M',
  METER: 'M',
  METERS: 'M',
  HEAVY: 'HEAVY',
  DUTY: 'DUTY',
};

const DESC_STOP_WORDS = new Set(['X', 'OF', 'AND', 'WITH', 'FOR', 'THE', 'TO', 'IN', 'A']);

function normalizeDescriptionTokens(text: string): string[] {
  const upper = (text || '')
    .toUpperCase()
    .replace(/[°º"']/g, ' ')
    .replace(/(\d+)\s+MM\b/g, '$1MM');
  const rawTokens = upper.split(/[^A-Z0-9]+/).filter((t) => t.length >= 2);
  const out: string[] = [];
  for (const t of rawTokens) {
    if (DESC_STOP_WORDS.has(t)) continue;
    out.push(DESC_SYNONYMS[t] || t);
  }
  return Array.from(new Set(out));
}

function extractDashNumber(sizeStr: string | undefined): string {
  if (!sizeStr) return '';
  const m = sizeStr.match(/-?(\d{1,2})/);
  return m ? m[1].padStart(2, '0') : '';
}

function normalizeSpecStandard(threadType: string | undefined, category: string | undefined): string {
  const t = `${threadType || ''} ${category || ''}`.toUpperCase();
  if (t.includes('ORFS')) return 'ORFS';
  if (t.includes('JIC')) return 'JIC';
  if (t.includes('BSP')) return 'BSP';
  if (t.includes('NPT')) return 'NPT';
  if (t.includes('CODE 62') || t.includes('C62')) return 'C62';
  if (t.includes('CODE 61') || t.includes('C61')) return 'C61';
  if (t.includes('HEAVY') || t.includes('DKOS')) return 'DIN_S';
  if (t.includes('DIN') || t.includes('DKOL') || t.includes('METRIC')) return 'DIN_L';
  if (t.includes('KOMATSU') || t.includes('JIS')) return 'KOMATSU';
  if (category === 'Hose') return 'HOSE';
  return '';
}

function stockItemToVirtualFitting(s: StockItemRecord): FittingRecord {
  return {
    id: s.fittingId || `stock_${s.id}`,
    jachrisCode: s.jachrisCode || s.itemCode,
    regularCode: s.regularCode,
    category: s.mainCategory === 'Hydraulic hoses' ? 'Hose' : s.subcategory || s.mainCategory,
    description: s.description,
    size: s.size,
    angle: s.angle,
    hoseType: s.hoseType,
    gatesCode: s.gatesCode,
    supplierItemCode: s.supplierItemCode || s.apn,
    threadType: s.threadType,
    connectionType: s.connectionType,
    technicalNotes: `Mining Stock Item ${s.itemCode}${s.apn ? ` · APN: ${s.apn}` : ''}`,
    isSample: false,
    stockItemCode: s.itemCode,
    mainCategory: s.mainCategory,
    subcategory: s.subcategory,
    brand: s.brand,
    uom: s.uomCode,
    avgMonthlyDemand: s.avgMonthlyDemand,
    averageCost: s.averageCost,
    qtyOnHand: s.qtyOnHand,
    minStock: s.minStock,
    maxStock: s.maxStock,
    fastMoverStatus: s.fastMoverStatus,
    stockAlertStatus: s.stockAlertStatus,
    createdBy: s.createdBy,
  };
}

export function createCatalogueDecoderIndex(
  catalogue: FittingRecord[],
  hazmatStock: HazmatStockRecord[] = [],
  gatesRefs: GatesReferenceRecord[] = [],
  stockItems: StockItemRecord[] = []
): CatalogueDecoderIndex {
  const exactJachris = new Map<string, FittingRecord>();
  const exactRegular = new Map<string, FittingRecord>();
  const exactSupplier = new Map<string, FittingRecord>();
  const exactGates = new Map<string, FittingRecord>();
  const exactStockApn = new Map<string, FittingRecord>();
  const hazmatByCode = new Map<string, HazmatStockRecord[]>();
  const specBuckets = new Map<string, FittingRecord[]>();
  const byId = new Map<string, FittingRecord>();

  const searchEntries: CatalogueDecoderIndex['searchEntries'] = [];

  // Index Hazmat/primary records before HAW/Intertraco/Weatherhead cross-ref expansion rows
  // so primary Hazmat records are never shadowed in exactSupplier / exactRegular lookups.
  const brandPriority = (r: FittingRecord) => {
    const b = (r.brand || '').trim().toUpperCase();
    if (!b || b === 'HAZMAT' || b === 'JACHRIS' || b === 'GATES') return 0;
    return 1;
  };
  const prioritizedCatalogue = [...catalogue].sort((a, b) => brandPriority(a) - brandPriority(b));

  for (const f of prioritizedCatalogue) {
    byId.set(f.id, f);
    addCodeKeys(exactJachris, f.jachrisCode, f);
    addCodeKeys(exactRegular, f.regularCode, f);
    addCodeKeys(exactSupplier, f.supplierItemCode, f);
    addCodeKeys(exactSupplier, f.stockItemCode, f);
    addCodeKeys(exactGates, f.gatesCode, f);

    if ((f.supplierItemCode || '').trim().toUpperCase() === 'WC5205X06X02') {
      addCodeKeys(exactSupplier, 'WC520506X02', f);
    }

    const prevRefMatches = (f.technicalNotes || '').matchAll(/Prev Supplier Ref:\s*([A-Z0-9\-./]+)/gi);
    for (const pm of prevRefMatches) {
      const prevCode = pm[1]?.trim();
      if (!prevCode) continue;
      if (/^G\d{4,5}-/i.test(prevCode)) {
        addCodeKeys(exactGates, prevCode, f);
      } else {
        addCodeKeys(exactSupplier, prevCode, f);
      }
    }

    const std = normalizeSpecStandard(f.threadType, f.category);
    const sizeKeys = extractSizeBucketKeys(
      f.size,
      f.supplierItemCode || f.jachrisCode || f.gatesCode || f.regularCode
    );
    if (std && sizeKeys.primaryKey) {
      const key = `${std}|${sizeKeys.primaryKey}`;
      const list = specBuckets.get(key);
      if (list) list.push(f);
      else specBuckets.set(key, [f]);

      if (sizeKeys.isJumpSize && sizeKeys.unorderedKey && sizeKeys.unorderedKey !== sizeKeys.primaryKey) {
        const uKey = `${std}|${sizeKeys.unorderedKey}`;
        const uList = specBuckets.get(uKey);
        if (uList) {
          if (!uList.includes(f)) uList.push(f);
        } else {
          specBuckets.set(uKey, [f]);
        }
      }
    }

    const codeFields = [
      f.jachrisCode,
      f.regularCode,
      f.supplierItemCode,
      f.gatesCode,
      f.stockItemCode || '',
    ];
    const codesCompact = codeFields.map((c) => compact(c || '')).filter(Boolean);
    const searchBlobUpper = `${codeFields.join(' ')} ${f.brand || ''} ${f.category} ${f.threadType} ${f.hoseType} ${f.size} ${f.description} ${f.technicalNotes || ''}`.toUpperCase();
    const descTokenSet = new Set(
      normalizeDescriptionTokens(`${f.description} ${f.hoseType} ${f.size}`)
    );
    searchEntries.push({ record: f, searchBlobUpper, codesCompact, descTokenSet });
  }

  // Index Mining Stock items (itemCode & APN) into exactStockApn AND searchEntries for unlinked items
  const indexedStockIds = new Set<string>();
  for (const s of stockItems) {
    const linkedFromCat =
      (s.fittingId && byId.get(s.fittingId)) ||
      (s.itemCode && exactSupplier.get(compact(s.itemCode))) ||
      (s.apn && exactSupplier.get(compact(s.apn))) ||
      (s.apn && exactGates.get(compact(s.apn))) ||
      undefined;
    const targetRecord = linkedFromCat || stockItemToVirtualFitting(s);
    addCodeKeys(exactStockApn, s.itemCode, targetRecord);
    addCodeKeys(exactStockApn, s.apn, targetRecord);

    if (!linkedFromCat && !indexedStockIds.has(targetRecord.id)) {
      indexedStockIds.add(targetRecord.id);
      const codeFields = [
        targetRecord.jachrisCode,
        targetRecord.regularCode,
        targetRecord.supplierItemCode,
        targetRecord.gatesCode,
        targetRecord.stockItemCode || '',
      ];
      const searchBlobUpper = `${codeFields.join(' ')} ${s.apn || ''} ${s.brand || ''} ${s.mainCategory} ${s.subcategory} ${s.description}`.toUpperCase();
      const descTokenSet = new Set(
        normalizeDescriptionTokens(`${s.description} ${s.hoseType || ''} ${s.size || ''}`)
      );
      searchEntries.push({
        record: targetRecord,
        searchBlobUpper,
        codesCompact: codeFields.map((c) => compact(c || '')).filter(Boolean),
        descTokenSet,
      });
    }
  }

  const tokenToEntryIdx = new Map<string, number[]>();
  const addSearchToken = (map: Map<string, number[]>, tok: string, idx: number) => {
    if (tok.length < 2) return;
    const list = map.get(tok);
    if (list) {
      if (list[list.length - 1] !== idx) list.push(idx);
    } else {
      map.set(tok, [idx]);
    }
  };

  for (let i = 0; i < searchEntries.length; i++) {
    const entry = searchEntries[i];
    const blobTokens = entry.searchBlobUpper.split(/[^A-Z0-9]+/);
    for (const tok of blobTokens) {
      addSearchToken(tokenToEntryIdx, tok, i);
    }
    for (const tok of entry.descTokenSet) {
      addSearchToken(tokenToEntryIdx, tok, i);
    }
  }

  const hazmatSearchEntries: CatalogueDecoderIndex['hazmatSearchEntries'] = [];
  const hazmatTokenToIdx = new Map<string, number[]>();
  for (let i = 0; i < hazmatStock.length; i++) {
    const h = hazmatStock[i];
    const cands = [h.customerStockCode, h.stockCode, h.hazmatCode].filter(Boolean);
    for (const c of cands) {
      for (const k of expandCodeAliases(c)) {
        if (!k) continue;
        const arr = hazmatByCode.get(k);
        if (arr) {
          if (!arr.includes(h)) arr.push(h);
        } else {
          hazmatByCode.set(k, [h]);
        }
      }
    }
    const candidatesUpper = cands.map((c) => norm(c));
    const descUpper = (h.itemDescription || '').toUpperCase();
    hazmatSearchEntries.push({
      record: h,
      candidatesUpper,
      candidatesCompact: cands.map((c) => compact(c)).filter(Boolean),
      descUpper,
    });

    const hTokens = `${candidatesUpper.join(' ')} ${descUpper}`.split(/[^A-Z0-9]+/);
    for (const tok of hTokens) {
      addSearchToken(hazmatTokenToIdx, tok, i);
    }
  }

  return {
    exactJachris,
    exactRegular,
    exactSupplier,
    exactGates,
    exactStockApn,
    hazmatByCode,
    specBuckets,
    sortedGatesRefs: getSortedGatesRefs(gatesRefs),
    searchEntries,
    tokenToEntryIdx,
    hazmatSearchEntries,
    hazmatTokenToIdx,
    catalogue,
    hazmatStock,
    gatesRefs,
  };
}

function findMatchingHazmatStockIndexed(
  queryTrimmed: string,
  index: CatalogueDecoderIndex,
  queryAliases?: string[]
): HazmatStockRecord[] {
  if (index.hazmatStock.length === 0) return [];
  const qNorm = norm(queryTrimmed);
  const qCompact = compact(queryTrimmed);
  if (!qNorm) return [];

  const exactHits = new Set<HazmatStockRecord>();
  const aliases = queryAliases && queryAliases.length > 0 ? queryAliases : [qNorm, qCompact];
  for (const k of aliases) {
    const hm = index.hazmatByCode.get(k);
    if (hm) {
      for (const rec of hm) exactHits.add(rec);
    }
  }

  if (exactHits.size >= 8) {
    return Array.from(exactHits).slice(0, 8);
  }

  const partial: HazmatStockRecord[] = [];
  const queryWords = qNorm.split(/[^A-Z0-9]+/).filter((t) => t.length >= 2);
  const candidateIdxSet = new Set<number>();
  for (const w of queryWords) {
    const idxs = index.hazmatTokenToIdx.get(w);
    if (idxs) {
      for (const idx of idxs) candidateIdxSet.add(idx);
    }
  }

  if (candidateIdxSet.size > 0) {
    for (const idx of candidateIdxSet) {
      const entry = index.hazmatSearchEntries[idx];
      if (!entry || exactHits.has(entry.record)) continue;
      const matched =
        entry.candidatesUpper.some((c) => c.includes(qNorm)) ||
        (qCompact.length >= 3 && entry.candidatesCompact.some((c) => c.includes(qCompact))) ||
        (qNorm.length >= 4 && entry.descUpper.includes(qNorm));
      if (matched) {
        partial.push(entry.record);
        if (exactHits.size + partial.length >= 8) break;
      }
    }
  } else if (qCompact.length >= 3) {
    for (const entry of index.hazmatSearchEntries) {
      if (exactHits.has(entry.record)) continue;
      const matched =
        entry.candidatesUpper.some((c) => c.includes(qNorm)) ||
        entry.candidatesCompact.some((c) => c.includes(qCompact)) ||
        (qNorm.length >= 4 && entry.descUpper.includes(qNorm));
      if (matched) {
        partial.push(entry.record);
        if (exactHits.size + partial.length >= 8) break;
      }
    }
  }

  return [...exactHits, ...partial].slice(0, 8);
}

function findCrossBrandAndSimilar(
  query: string,
  index: CatalogueDecoderIndex,
  excludeRecord?: FittingRecord,
  pattern?: PatternInterpretation | null
): { similarMatches: FittingRecord[]; crossBrandMatches: FittingRecord[] } {
  const std = pattern?.detectedStandard
    ? normalizeSpecStandard(pattern.detectedStandard, '')
    : excludeRecord
      ? normalizeSpecStandard(excludeRecord.threadType, excludeRecord.category)
      : '';
  const sizeKeys = extractSizeBucketKeys(
    pattern?.detectedSize || excludeRecord?.size,
    query ||
      excludeRecord?.supplierItemCode ||
      excludeRecord?.jachrisCode ||
      excludeRecord?.gatesCode ||
      excludeRecord?.regularCode
  );

  const crossBrandMatches: FittingRecord[] = [];
  const seenCrossIds = new Set<string>(excludeRecord ? [excludeRecord.id] : []);
  const excludeBrand = (excludeRecord?.brand || '').trim().toUpperCase();

  if (std && sizeKeys.primaryKey) {
    const primaryBucket = index.specBuckets.get(`${std}|${sizeKeys.primaryKey}`) || [];
    const unorderedBucket =
      sizeKeys.isJumpSize && sizeKeys.unorderedKey
        ? index.specBuckets.get(`${std}|${sizeKeys.unorderedKey}`) || []
        : [];
    const bucket = primaryBucket.length > 0 ? primaryBucket : unorderedBucket;
    const targetAngle = (pattern?.detectedAngle || excludeRecord?.angle || '').toUpperCase();

    const scoredBucket = bucket
      .filter((r) => !seenCrossIds.has(r.id))
      .map((r) => {
        let s = 0;
        const rBrand = (r.brand || '').trim().toUpperCase();
        if (rBrand && rBrand !== excludeBrand) s += 15; // Prefer cross-brand alternatives
        if (targetAngle && r.angle && r.angle.toUpperCase().includes(targetAngle.slice(0, 2))) s += 10;
        if (r.jachrisCode) s += 3;
        if (r.gatesCode) s += 3;
        if (r.supplierItemCode) s += 2;
        return { r, s };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, 6);

    for (const { r } of scoredBucket) {
      seenCrossIds.add(r.id);
      crossBrandMatches.push(r);
    }
  }

  // If no exact match, also surface code/description-similar records quickly from precomputed entries
  if (excludeRecord) {
    return { similarMatches: crossBrandMatches.slice(0, 5), crossBrandMatches };
  }

  const qCompact = compact(query);
  const qUpper = norm(query);
  const similarScored: Array<{ item: FittingRecord; score: number }> = [];

  for (const entry of index.searchEntries) {
    const item = entry.record;
    if (seenCrossIds.has(item.id)) continue;
    let score = 0;
    for (const fc of entry.codesCompact) {
      if (fc.includes(qCompact) || (qCompact.length >= 4 && qCompact.includes(fc))) {
        score += 40;
      }
      if (fc.length >= 3 && qCompact.length >= 3 && fc[0] === qCompact[0] && fc[1] === qCompact[1]) {
        let prefix = 2;
        while (prefix < fc.length && prefix < qCompact.length && fc[prefix] === qCompact[prefix]) {
          prefix++;
        }
        score += prefix * 3;
      }
    }
    if (qUpper.length >= 4 && entry.searchBlobUpper.includes(qUpper)) {
      score += 20;
    }
    if (score >= 18) {
      similarScored.push({ item, score });
    }
  }

  similarScored.sort((a, b) => b.score - a.score);
  const topSimilar = similarScored.slice(0, 5).map((x) => x.item);
  for (const cb of crossBrandMatches) {
    if (topSimilar.length < 5 && !topSimilar.some((t) => t.id === cb.id)) {
      topSimilar.push(cb);
    }
  }

  return { similarMatches: topSimilar, crossBrandMatches };
}

/**
 * Fast O(1) indexed single-code decoder across Jachris, Regular, Supplier (Hazmat, Aeroquip, Manuli),
 * Gates, and Mining Stock item codes / APNs.
 */
export function decodeSingleCodeFast(
  rawQuery: string,
  index: CatalogueDecoderIndex,
  includeSimilar = true
): SingleDecodeResult {
  const queryTrimmed = rawQuery.trim();
  const qNorm = norm(queryTrimmed);
  const qCompact = compact(queryTrimmed);

  if (!queryTrimmed) {
    return {
      query: '',
      matchType: 'NOT_FOUND',
      confidence: 'NONE',
      partialMatches: [],
      similarMatches: [],
      crossBrandMatches: [],
      hazmatStockMatches: [],
      missingFields: [],
    };
  }

  const queryAliases = expandCodeAliases(queryTrimmed);
  const getHazmatMatches = () => {
    if (includeSimilar) {
      return findMatchingHazmatStockIndexed(queryTrimmed, index, queryAliases);
    }
    for (const k of queryAliases) {
      const hm = index.hazmatByCode.get(k);
      if (hm && hm.length > 0) return hm;
    }
    return [];
  };

  const lookupMap = (map: Map<string, FittingRecord>): FittingRecord | undefined => {
    for (const k of queryAliases) {
      const hit = map.get(k);
      if (hit) return hit;
    }
    return undefined;
  };

  // 1. Exact Jachris code
  const exactJachris = lookupMap(index.exactJachris);
  if (exactJachris) {
    const cross = includeSimilar
      ? findCrossBrandAndSimilar(queryTrimmed, index, exactJachris)
      : { similarMatches: [], crossBrandMatches: [] };
    return {
      query: queryTrimmed,
      matchType: 'EXACT_JACHRIS',
      confidence: 'CONFIRMED',
      exactMatch: exactJachris,
      partialMatches: [],
      similarMatches: cross.similarMatches,
      crossBrandMatches: cross.crossBrandMatches,
      hazmatStockMatches: getHazmatMatches(),
      missingFields: getMissingFields(exactJachris),
    };
  }

  // 2. Exact Supplier / Brand (Hazmat, Aeroquip, Manuli, Gates Adapter, Stock Item Code)
  // Checked before Regular so explicit Hazmat codes (e.g. METF15L08) never collide with legacy Regular fields
  const exactSupplier = lookupMap(index.exactSupplier);
  if (exactSupplier) {
    const cross = includeSimilar
      ? findCrossBrandAndSimilar(queryTrimmed, index, exactSupplier)
      : { similarMatches: [], crossBrandMatches: [] };
    return {
      query: queryTrimmed,
      matchType: 'EXACT_SUPPLIER',
      confidence: 'CONFIRMED',
      exactMatch: exactSupplier,
      partialMatches: [],
      similarMatches: cross.similarMatches,
      crossBrandMatches: cross.crossBrandMatches,
      hazmatStockMatches: getHazmatMatches(),
      missingFields: getMissingFields(exactSupplier),
    };
  }

  // 3. Exact Gates code
  const exactGates = lookupMap(index.exactGates);
  if (exactGates) {
    const cross = includeSimilar
      ? findCrossBrandAndSimilar(queryTrimmed, index, exactGates)
      : { similarMatches: [], crossBrandMatches: [] };
    return {
      query: queryTrimmed,
      matchType: 'EXACT_GATES',
      confidence: 'CONFIRMED',
      exactMatch: exactGates,
      partialMatches: [],
      similarMatches: cross.similarMatches,
      crossBrandMatches: cross.crossBrandMatches,
      hazmatStockMatches: getHazmatMatches(),
      missingFields: getMissingFields(exactGates),
    };
  }

  // 4. Exact Regular code
  const exactRegular = lookupMap(index.exactRegular);
  if (exactRegular) {
    const cross = includeSimilar
      ? findCrossBrandAndSimilar(queryTrimmed, index, exactRegular)
      : { similarMatches: [], crossBrandMatches: [] };
    return {
      query: queryTrimmed,
      matchType: 'EXACT_REGULAR',
      confidence: 'CONFIRMED',
      exactMatch: exactRegular,
      partialMatches: [],
      similarMatches: cross.similarMatches,
      crossBrandMatches: cross.crossBrandMatches,
      hazmatStockMatches: getHazmatMatches(),
      missingFields: getMissingFields(exactRegular),
    };
  }

  // 5. Exact Mining Stock Item Code or APN
  const exactStock = lookupMap(index.exactStockApn);
  if (exactStock) {
    const cross = includeSimilar
      ? findCrossBrandAndSimilar(queryTrimmed, index, exactStock)
      : { similarMatches: [], crossBrandMatches: [] };
    return {
      query: queryTrimmed,
      matchType: 'EXACT_SUPPLIER',
      confidence: 'CONFIRMED',
      exactMatch: exactStock,
      partialMatches: [],
      similarMatches: cross.similarMatches,
      crossBrandMatches: cross.crossBrandMatches,
      hazmatStockMatches: getHazmatMatches(),
      missingFields: getMissingFields(exactStock),
    };
  }

  // 6. Multi-token pasted specification fallback (e.g. "32GS1F-2 FERRULE: NO-SKIVE..." or "10F-JS06J ... RED 10F-JS06J")
  const rawTokens = queryTrimmed.split(/[\s,;:/|()]+/).filter((t) => t.length >= 4);
  if (rawTokens.length > 1) {
    const tokenCandidates: string[] = [];
    for (let i = 0; i < rawTokens.length - 1; i++) {
      if (/^(?:RED|NIP)$/i.test(rawTokens[i])) {
        tokenCandidates.push(`${rawTokens[i]} ${rawTokens[i + 1]}`);
      }
    }
    for (const t of rawTokens) {
      if (/[A-Z]/i.test(t) && /\d/.test(t)) {
        tokenCandidates.push(t);
      }
    }

    for (const cand of tokenCandidates) {
      const candAliases = expandCodeAliases(cand);
      const lookupCand = (map: Map<string, FittingRecord>): FittingRecord | undefined => {
        for (const k of candAliases) {
          const hit = map.get(k);
          if (hit) return hit;
        }
        return undefined;
      };
      const hitEntries: Array<{ rec: FittingRecord; matchType: SingleDecodeResult['matchType'] }> = [];
      const jHit = lookupCand(index.exactJachris);
      if (jHit) hitEntries.push({ rec: jHit, matchType: 'EXACT_JACHRIS' });
      const sHit = lookupCand(index.exactSupplier);
      if (sHit) hitEntries.push({ rec: sHit, matchType: 'EXACT_SUPPLIER' });
      const gHit = lookupCand(index.exactGates);
      if (gHit) hitEntries.push({ rec: gHit, matchType: 'EXACT_GATES' });
      const rHit = lookupCand(index.exactRegular);
      if (rHit) hitEntries.push({ rec: rHit, matchType: 'EXACT_REGULAR' });
      const stHit = lookupCand(index.exactStockApn);
      if (stHit) hitEntries.push({ rec: stHit, matchType: 'EXACT_SUPPLIER' });

      if (hitEntries.length > 0) {
        const chosen = hitEntries[0];
        const cross = includeSimilar
          ? findCrossBrandAndSimilar(queryTrimmed, index, chosen.rec)
          : { similarMatches: [], crossBrandMatches: [] };
        const hazHits = new Set<HazmatStockRecord>(getHazmatMatches());
        for (const k of candAliases) {
          const hm = index.hazmatByCode.get(k);
          if (hm) {
            for (const item of hm) hazHits.add(item);
          }
        }
        return {
          query: queryTrimmed,
          matchType: chosen.matchType,
          confidence: 'CONFIRMED',
          exactMatch: chosen.rec,
          partialMatches: [],
          similarMatches: cross.similarMatches,
          crossBrandMatches: cross.crossBrandMatches,
          hazmatStockMatches: Array.from(hazHits).slice(0, 8),
          missingFields: getMissingFields(chosen.rec),
        };
      }
    }
  }

  let hazmatStockMatches = getHazmatMatches();
  if (hazmatStockMatches.length === 0 && rawTokens.length > 1) {
    const tokenHaz = new Set<HazmatStockRecord>();
    for (const t of rawTokens) {
      if (!(/[A-Z]/i.test(t) && /\d/.test(t))) continue;
      for (const k of expandCodeAliases(t)) {
        const hm = index.hazmatByCode.get(k);
        if (hm) {
          for (const item of hm) tokenHaz.add(item);
        }
      }
    }
    if (tokenHaz.size > 0) {
      hazmatStockMatches = Array.from(tokenHaz).slice(0, 8);
    }
  }

  // Only perform slower partial & similar scans when requested (Single-Code UI lookup)
  if (!includeSimilar) {
    return {
      query: queryTrimmed,
      matchType: 'NOT_FOUND',
      confidence: 'NONE',
      partialMatches: [],
      similarMatches: [],
      crossBrandMatches: [],
      hazmatStockMatches,
      missingFields: [],
    };
  }

  // 4. Partial code & description matches across ALL brands
  const partialMatches: FittingRecord[] = [];
  for (const entry of index.searchEntries) {
    if (
      entry.searchBlobUpper.includes(qNorm) ||
      (qCompact.length >= 3 && entry.codesCompact.some((c) => c.includes(qCompact)))
    ) {
      partialMatches.push(entry.record);
      if (partialMatches.length >= 12) break;
    }
  }

  let pattern = interpretFittingPattern(queryTrimmed, index.sortedGatesRefs);
  if (!pattern?.detectedBrand && queryTrimmed.includes(' ')) {
    for (const tok of queryTrimmed.split(/[\s,;:/|()]+/)) {
      if (tok.length < 4) continue;
      const tokPat = interpretFittingPattern(tok, index.sortedGatesRefs);
      if (tokPat && tokPat.tokenBreakdown.length > (pattern?.tokenBreakdown.length || 0)) {
        pattern = tokPat;
      }
    }
  }

  if (partialMatches.length > 0) {
    return {
      query: queryTrimmed,
      matchType: 'PARTIAL',
      confidence: 'HIGH',
      partialMatches,
      similarMatches: [],
      crossBrandMatches: [],
      hazmatStockMatches,
      patternInterpretation: pattern ?? undefined,
      missingFields: [],
      warning: `No exact single-record match for "${queryTrimmed}". Showing ${partialMatches.length} partial cross-brand catalogue match(es).`,
    };
  }

  // 5. Pattern-based deterministic interpretation + Cross-brand equivalents
  const { similarMatches, crossBrandMatches } = findCrossBrandAndSimilar(
    queryTrimmed,
    index,
    undefined,
    pattern
  );

  if (pattern || hazmatStockMatches.length > 0) {
    return {
      query: queryTrimmed,
      matchType: 'PATTERN',
      confidence: hazmatStockMatches.length > 0 ? 'HIGH' : 'MEDIUM',
      partialMatches: [],
      similarMatches,
      crossBrandMatches,
      hazmatStockMatches,
      patternInterpretation: pattern ?? undefined,
      missingFields:
        hazmatStockMatches.length > 0
          ? ['Full fitting attributes in main Fittings table']
          : ['Confirmed catalogue record', 'Hazmat / Supplier code', 'Gates cross-reference'],
      warning:
        hazmatStockMatches.length > 0
          ? `"${queryTrimmed}" matched ${hazmatStockMatches.length} record(s) in the Hazmat Stock cross-reference sheet.`
          : `"${queryTrimmed}" was not found as an exact part number. Multi-brand pattern interpretation & equivalent catalogue options are shown below.`,
    };
  }

  return {
    query: queryTrimmed,
    matchType: 'NOT_FOUND',
    confidence: 'NONE',
    partialMatches: [],
    similarMatches,
    crossBrandMatches,
    hazmatStockMatches: [],
    missingFields: ['Item catalogue record', 'Regular code', 'Hazmat / Supplier code', 'Gates code'],
    warning: `No exact or partial match found for "${queryTrimmed}". Verify the code or ask an administrator to register it in the catalogue.`,
  };
}

/**
 * Backwards-compatible single-code decoder. Uses `providedIndex` if supplied,
 * or constructs a fast lookup index on demand.
 */
export function decodeSingleCode(
  rawQuery: string,
  catalogue: FittingRecord[],
  hazmatStock: HazmatStockRecord[] = [],
  gatesRefs: GatesReferenceRecord[] = [],
  providedIndex?: CatalogueDecoderIndex
): SingleDecodeResult {
  const index =
    providedIndex || createCatalogueDecoderIndex(catalogue, hazmatStock, gatesRefs);
  return decodeSingleCodeFast(rawQuery, index, true);
}

/**
 * Fast O(1) order-line resolver checking ALL codes & brand fields across an order line.
 * Uses precomputed inverted token sets to avoid full-catalogue O(N) scans.
 */
export function resolveOrderLineFast(
  line: string,
  index: CatalogueDecoderIndex
): {
  exact?: FittingRecord;
  hazmatMatch?: HazmatStockRecord;
  pattern: PatternInterpretation | null;
  matchedPatternToken?: string;
  canResolveLocally: boolean;
  crossBrandMatches: FittingRecord[];
} {
  const trimmed = line.trim();
  const tokens = trimmed.split(/[\s,;:/|()]+/).filter((t) => t.length >= 2);
  const fourgrams: string[] = [];
  for (let i = 0; i < tokens.length - 3; i++) {
    fourgrams.push(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]} ${tokens[i + 3]}`);
  }
  const trigrams: string[] = [];
  for (let i = 0; i < tokens.length - 2; i++) {
    trigrams.push(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`);
  }
  const bigrams: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  const candidates = [
    trimmed,
    ...fourgrams.slice().reverse(),
    ...trigrams.slice().reverse(),
    ...bigrams.slice().reverse(),
    ...tokens.slice().reverse(),
  ];

  let exactMatch: FittingRecord | undefined;
  let hazmatMatch: HazmatStockRecord | undefined;

  for (const cand of candidates) {
    const aliases = expandCodeAliases(cand);
    if (aliases.length === 0) continue;

    const lookupAliases = (map: Map<string, FittingRecord>): FittingRecord | undefined => {
      for (const k of aliases) {
        const found = map.get(k);
        if (found) return found;
      }
      return undefined;
    };

    const hit =
      lookupAliases(index.exactJachris) ||
      lookupAliases(index.exactSupplier) ||
      lookupAliases(index.exactGates) ||
      lookupAliases(index.exactRegular) ||
      lookupAliases(index.exactStockApn);

    if (hit) {
      exactMatch = hit;
      break;
    }

    if (!hazmatMatch) {
      for (const k of aliases) {
        const hm = index.hazmatByCode.get(k);
        if (hm && hm.length > 0) {
          hazmatMatch = hm[0];
          break;
        }
      }
    }
  }

  // Normalized description-token fallback using inverted token index (only scans candidate rows sharing tokens)
  if (!exactMatch && !hazmatMatch) {
    const queryTokens = normalizeDescriptionTokens(trimmed);
    if (queryTokens.length >= 3) {
      const hitCounts = new Map<number, number>();
      for (const qt of queryTokens) {
        const idxList = index.tokenToEntryIdx.get(qt);
        if (!idxList) continue;
        for (const entryIdx of idxList) {
          hitCounts.set(entryIdx, (hitCounts.get(entryIdx) || 0) + 1);
        }
      }

      let bestEntry: FittingRecord | undefined;
      let bestRatio = 0;
      let bestHits = 0;

      for (const [entryIdx, approxHits] of hitCounts.entries()) {
        if (approxHits < 3) continue;
        const entry = index.searchEntries[entryIdx];
        if (!entry || entry.descTokenSet.size === 0) continue;
        let hits = 0;
        for (const qt of queryTokens) {
          if (entry.descTokenSet.has(qt)) hits++;
        }
        const ratio = hits / queryTokens.length;
        if (hits >= 4 && ratio >= 0.72) {
          if (hits > bestHits || (hits === bestHits && ratio > bestRatio)) {
            bestHits = hits;
            bestRatio = ratio;
            bestEntry = entry.record;
          }
        }
      }

      if (bestEntry) {
        exactMatch = bestEntry;
      }
    }
  }

  // Interpret multi-brand pattern across tokens so multi-word order lines extract the exact part token
  let pattern = interpretFittingPattern(trimmed, index.sortedGatesRefs);
  let matchedPatternToken: string | undefined;
  if (tokens.length > 1 || !pattern?.detectedBrand) {
    for (const tok of tokens) {
      if (tok.length < 4) continue;
      const tokPat = interpretFittingPattern(tok, index.sortedGatesRefs);
      if (!tokPat) continue;
      const tokScore =
        tokPat.tokenBreakdown.length +
        (tokPat.detectedBrand ? 2 : 0) +
        (tokPat.detectedStandard ? 1 : 0) +
        (tokPat.detectedSize ? 1 : 0);
      const curScore = pattern
        ? pattern.tokenBreakdown.length +
          (pattern.detectedBrand ? 2 : 0) +
          (pattern.detectedStandard ? 1 : 0) +
          (pattern.detectedSize ? 1 : 0)
        : 0;
      const isCodeLikeToken = /[A-Z]/i.test(tok) && /\d/.test(tok);
      if (
        tokScore > curScore ||
        (tokens.length > 1 && isCodeLikeToken && tokPat.tokenBreakdown.length >= (pattern?.tokenBreakdown.length || 0) && tokScore >= curScore)
      ) {
        pattern = tokPat;
        matchedPatternToken = tok;
      }
    }
  }

  const canResolveLocally = Boolean(
    pattern &&
      pattern.detectedSize &&
      ((pattern.detectedBrand &&
        (pattern.detectedStandard || pattern.detectedHoseType || pattern.isJumpSize)) ||
        (pattern.isJumpSize &&
          pattern.recommendedCategory &&
          pattern.recommendedCategory !== 'Other' &&
          pattern.tokenBreakdown.length >= 2))
  );

  const cross =
    !exactMatch && pattern
      ? findCrossBrandAndSimilar(trimmed, index, undefined, pattern).crossBrandMatches
      : [];

  return {
    exact: exactMatch,
    hazmatMatch,
    pattern,
    matchedPatternToken,
    canResolveLocally,
    crossBrandMatches: cross,
  };
}

/**
 * Selects top relevant multi-brand reference items PER unresolved order line using the inverted
 * token index and keeps prompt payloads compact for fast `/api/decode-ai` round-trips.
 */
export function selectTopReferencesForAi(
  linesForAi: string[],
  index: CatalogueDecoderIndex
) {
  const lineTokenSets = linesForAi.map((line) =>
    Array.from(
      new Set(
        line
          .toUpperCase()
          .split(/[\s,;:/|()]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2)
      )
    )
  );

  const chosenIds = new Set<string>();
  const catalogueRefs: Array<{
    id: string;
    brand: string;
    jachrisCode: string;
    regularCode: string;
    gatesCode: string;
    supplierItemCode: string;
    stockItemCode: string;
    category: string;
    description: string;
    size: string;
    angle: string;
    hoseType: string;
    threadType: string;
    connectionType: string;
  }> = [];

  const maxCatRefs = Math.min(50, Math.max(18, linesForAi.length * 8));
  const perLineTopBudget = Math.max(5, Math.floor(maxCatRefs / Math.max(1, linesForAi.length)));

  lineTokenSets.forEach((tokens, idx) => {
    if (tokens.length === 0) return;
    const scoreMap = new Map<number, number>();
    const seededRecords: Array<{ rec: FittingRecord; score: number }> = [];

    let linePat = interpretFittingPattern(linesForAi[idx], index.sortedGatesRefs);
    if (!linePat?.detectedBrand) {
      for (const tok of tokens) {
        if (tok.length < 4) continue;
        const tokPat = interpretFittingPattern(tok, index.sortedGatesRefs);
        if (tokPat && tokPat.tokenBreakdown.length > (linePat?.tokenBreakdown.length || 0)) {
          linePat = tokPat;
        }
      }
    }
    const std = linePat?.detectedStandard ? normalizeSpecStandard(linePat.detectedStandard, '') : '';
    const sizeKeys = extractSizeBucketKeys(linePat?.detectedSize, linesForAi[idx]);

    // Seed with spec-bucket cross-brand matches first
    if (std && sizeKeys.primaryKey) {
      const specList =
        index.specBuckets.get(`${std}|${sizeKeys.primaryKey}`) ||
        (sizeKeys.unorderedKey ? index.specBuckets.get(`${std}|${sizeKeys.unorderedKey}`) : undefined) ||
        [];
      for (const r of specList.slice(0, 6)) {
        seededRecords.push({ rec: r, score: 25 });
      }
    }

    for (const tok of tokens) {
      const idxList = index.tokenToEntryIdx.get(tok);
      if (!idxList) continue;
      const weight = tok.length >= 4 ? 12 : 4;
      for (const entryIdx of idxList) {
        scoreMap.set(entryIdx, (scoreMap.get(entryIdx) || 0) + weight);
      }
    }

    const scored: Array<{ rec: FittingRecord; score: number }> = [...seededRecords];
    for (const [entryIdx, score] of scoreMap.entries()) {
      if (score >= 6) {
        scored.push({ rec: index.searchEntries[entryIdx].record, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    let addedForLine = 0;
    for (const { rec } of scored) {
      if (chosenIds.has(rec.id)) continue;
      chosenIds.add(rec.id);
      catalogueRefs.push({
        id: rec.id,
        brand: rec.brand || '',
        jachrisCode: rec.jachrisCode,
        regularCode: rec.regularCode,
        gatesCode: rec.gatesCode,
        supplierItemCode: rec.supplierItemCode,
        stockItemCode: rec.stockItemCode || '',
        category: rec.category,
        description: (rec.description || '').slice(0, 140),
        size: rec.size,
        angle: rec.angle,
        hoseType: rec.hoseType,
        threadType: rec.threadType,
        connectionType: rec.connectionType,
      });
      addedForLine++;
      if (addedForLine >= perLineTopBudget || catalogueRefs.length >= maxCatRefs) break;
    }
  });

  const allTokens = Array.from(new Set(lineTokenSets.flat()));
  const hazmatScores = new Map<number, number>();
  for (const tok of allTokens) {
    const idxList = index.hazmatTokenToIdx.get(tok);
    if (!idxList) continue;
    const weight = tok.length >= 4 ? 10 : 3;
    for (const hIdx of idxList) {
      hazmatScores.set(hIdx, (hazmatScores.get(hIdx) || 0) + weight);
    }
  }

  const scoredStock = Array.from(hazmatScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([hIdx]) => {
      const s = index.hazmatSearchEntries[hIdx].record;
      return {
        stockCode: s.stockCode,
        customerStockCode: s.customerStockCode,
        hazmatCode: s.hazmatCode,
        itemDescription: (s.itemDescription || '').slice(0, 120),
        section: s.section,
      };
    });

  const upperLines = linesForAi.map((l) => l.toUpperCase());
  const matchedGates = index.gatesRefs
    .filter((g) => {
      const abbr = g.abbreviation.toUpperCase();
      return upperLines.some((l) => l.includes(abbr));
    })
    .slice(0, 40)
    .map((g) => ({
      abbreviation: g.abbreviation,
      number: g.number,
      description: (g.description || '').slice(0, 100),
    }));

  return {
    catalogueReferences: catalogueRefs,
    hazmatStockReferences: scoredStock,
    gatesReferences: matchedGates,
  };
}
