import {
  ComponentGeometryAngle,
  ThreadStandardKey,
} from '../../types/designer';
import {
  lookupThreadProfile,
  MANUFACTURER_FITTING_DATABASE,
} from '../../data/designerTechnicalDb';
import { DesignerInventoryContext } from './stockMatcher';
import { analyzeJumpSize } from '../jumpSize';
import { ALL_GREASE_NIPPLES, findGreaseNippleForSpec } from '../../data/greaseNipplesCatalogue';
import { NIPPLE_SHOP_ADAPTORS_AND_BOXES } from '../../data/nippleShopAdaptors';

export interface FittingSideSpec {
  standard: ThreadStandardKey;
  dashSize: string; // e.g. "08", "12", "-08", "-12"
  gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD';
  geometry?: ComponentGeometryAngle;
  label?: string;
  /** Flip end fitting orientation 180° in engineering drawings (e.g. grease nipples) */
  rotated180?: boolean;
}

export interface FittingComponentItem {
  id: string;
  role:
    | 'DIRECT_MATE'
    | 'JUMP_FITTING'
    | 'SOCKET_REDUCER'
    | 'ADAPTER'
    | 'GENDER_CHANGER'
    | 'FLANGE_KIT'
    | 'ELBOW'
    | 'UNION'
    | 'BULKHEAD'
    | 'CUSTOM';
  name: string;
  partNumber: string;
  hazmatCode?: string;
  supplierCode?: string;
  description: string;
  sideAConnection: string;
  sideBConnection: string;
  sealNote: string;
  ratedPressureBar: number;
  inStock: boolean;
  stockStatusLabel: string;
  qtyOnHand: number | null;
  warehouseBin: string;
  sourceDoc?: string;
  /** Optional typed end specifications for realistic CAD drawing & multi-fitting joint validation */
  geometry?: ComponentGeometryAngle;
  sideASpec?: FittingSideSpec;
  sideBSpec?: FittingSideSpec;
}

export interface ChainJointValidation {
  jointIndex: number; // 1-based J1, J2, ...
  label: string; // e.g. "J1"
  fromLabel: string;
  toLabel: string;
  status: 'GREEN' | 'AMBER' | 'RED';
  message: string;
  sealMethod: string;
}

export interface CustomFittingChainEvaluation {
  solution: FittingCombinationSolution;
  joints: ChainJointValidation[];
  stepCount: number;
}

export interface FittingCombinationSolution {
  solutionType:
    | 'DIRECT_MATE'
    | 'JUMP_FITTING'
    | 'SOCKET_REDUCER_CHAIN'
    | 'ADAPTER_CHAIN'
    | 'GENDER_CHANGER'
    | 'EXTERNAL_PROCUREMENT'
    | 'INCOMPATIBLE';
  verdict: 'GREEN' | 'AMBER' | 'RED';
  headline: string;
  summaryExplanation: string;
  leakPointsCount: number;
  maxPressureBar: number;
  pressureSufficient: boolean;
  pressureWarning?: string;
  lookalikeWarning?: string;
  sealGuidance: string;
  components: FittingComponentItem[];
  assemblySteps: string[];
  alternatives?: Array<{
    title: string;
    description: string;
    components: FittingComponentItem[];
    leakPointsCount: number;
  }>;
}

function cleanDash(dash: string): string {
  const num = parseInt(dash.replace(/[^0-9]/g, ''), 10);
  if (isNaN(num)) return '08';
  return num < 10 ? `0${num}` : `${num}`;
}

function largeDash(d1: string, d2: string): string {
  const n1 = parseInt(d1.replace(/[^0-9]/g, ''), 10) || 0;
  const n2 = parseInt(d2.replace(/[^0-9]/g, ''), 10) || 0;
  return n1 >= n2 ? d1 : d2;
}

function smallDash(d1: string, d2: string): string {
  const n1 = parseInt(d1.replace(/[^0-9]/g, ''), 10) || 0;
  const n2 = parseInt(d2.replace(/[^0-9]/g, ''), 10) || 0;
  return n1 <= n2 ? d1 : d2;
}

function oppositeGender(g: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'): 'MALE' | 'FEMALE' | 'FLANGE_HEAD' {
  if (g === 'MALE') return 'FEMALE';
  if (g === 'FEMALE') return 'MALE';
  return 'FLANGE_HEAD';
}

function formatGenderLabel(g: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'): string {
  if (g === 'FLANGE_HEAD') return 'Flange Head';
  return g === 'MALE' ? 'Male' : 'Female';
}

export function formatStandardName(std: ThreadStandardKey): string {
  switch (std) {
    case 'JIC_37':
      return 'JIC 37° Flare';
    case 'BSPP':
      return 'BSPP (Parallel G-Thread)';
    case 'BSPT':
      return 'BSPT (Taper R-Thread)';
    case 'NPT':
      return 'NPT (Taper Pipe)';
    case 'SAE_ORFS':
      return 'SAE ORFS (Flat O-Ring Face)';
    case 'SAE_ORB':
      return 'SAE ORB (O-Ring Boss)';
    case 'DIN_24_LIGHT':
      return 'DIN 24° Light (L)';
    case 'DIN_24_HEAVY':
      return 'DIN 24° Heavy (S)';
    case 'SAE_FLANGE_61':
      return 'SAE Flange Code 61 (3000 PSI)';
    case 'SAE_FLANGE_62':
      return 'SAE Flange Code 62 (6000 PSI)';
    case 'KOMATSU_30':
      return 'Komatsu 30° Metric Flare';
    case 'JIS_30_BSPP':
      return 'JIS 30° Flare (BSPP)';
    case 'GREASE_NIPPLE':
      return 'Grease Nipple (DIN 71412)';
    default:
      return std.replace(/_/g, ' ');
  }
}

function getSealGuidanceForStandard(std: ThreadStandardKey, gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'): string {
  switch (std) {
    case 'BSPP':
      return gender === 'MALE'
        ? 'BSPP Male into flat port requires a Dowty Bonded Seal washer (never tape); swivel Female seals on 60° cone.'
        : 'BSPP Female swivel seals metal-to-metal on 60° cone (or soft elastomeric insert). Do not wrap PTFE tape.';
    case 'BSPT':
    case 'NPT':
      return 'Tapered pipe thread: apply hydraulic thread sealant/paste starting 2 threads back from the nose (keep clear of oil path).';
    case 'SAE_ORFS':
      return 'Inspect face O-ring groove on male end; lubricate O-ring lightly with clean hydraulic oil before torquing.';
    case 'SAE_ORB':
      return 'Boss O-ring must sit cleanly in undercut chamfer; do not substitute standard flare nut without O-ring boss stud.';
    case 'JIC_37':
      return '37° metal-to-metal flare seat: clean cone faces thoroughly, never use PTFE tape on JIC flare threads.';
    case 'DIN_24_LIGHT':
    case 'DIN_24_HEAVY':
      return 'Confirm 24° cone with captive O-ring (DKOL/DKOS) and verify tube OD series (Light vs Heavy) before tightening.';
    case 'SAE_FLANGE_61':
    case 'SAE_FLANGE_62':
      return 'Install new flange O-ring, clamp evenly with Code-matched split flange halves, and cross-torque bolts.';
    case 'KOMATSU_30':
      return 'Komatsu 30° metric flare — visually confirm 30° cone and metric pitch (do not mix with DIN 24° cone).';
    case 'GREASE_NIPPLE':
      return 'Tapered lubrication fitting (DIN 71412 / BS 1486): thread cleanly into tapped port/bearing housing; verify coupler engagement angle.';
    default:
      return 'Inspect thread pitch, sealing surface, and seat angle with gauge before assembly.';
  }
}

const INCOMPATIBLE_LOOKALIKE_WARNINGS: Record<string, string> = {
  'NPT|BSPP':
    'SAFETY STOP: NPT (60° tapered) and BSPP (55° parallel) NEVER mate directly. Thread pitch/angle clash causes blowout under pressure. Use an approved BSPP-to-NPT conversion adapter.',
  'BSPP|NPT':
    'SAFETY STOP: BSPP (55° parallel) and NPT (60° tapered) NEVER mate directly. Thread pitch/angle clash causes blowout under pressure. Use an approved BSPP-to-NPT conversion adapter.',
  'NPT|BSPT':
    'SAFETY STOP: NPT (60° taper) and BSPT (55° Whitworth taper) look alike at 1/2" & 3/4" (14 TPI) but will gall and leak. Use an approved conversion adapter.',
  'BSPT|NPT':
    'SAFETY STOP: BSPT (55° Whitworth taper) and NPT (60° taper) look alike at 1/2" & 3/4" (14 TPI) but will gall and leak. Use an approved conversion adapter.',
  'BSPP|BSPT':
    'CAUTION: BSPP parallel and BSPT tapered threads share 55° form; verify port depth and sealing method (Dowty seal vs taper interference) before joining.',
  'BSPT|BSPP':
    'CAUTION: BSPT tapered and BSPP parallel threads require sealing method verification before joining.',
  'JIC_37|SAE_ORFS':
    'SAFETY ALERT: JIC 37° cone cannot seal against SAE ORFS flat O-ring face (both share 9/16-18 thread in -04 ORFS / -06 JIC). Use a JIC-to-ORFS conversion adapter.',
  'SAE_ORFS|JIC_37':
    'SAFETY ALERT: SAE ORFS flat face cannot seal against JIC 37° cone. Use an ORFS-to-JIC conversion adapter.',
  'DIN_24_LIGHT|DIN_24_HEAVY':
    'SAFETY ALERT: DIN 24° Light (L) and Heavy (S) share threads (e.g. M22×1.5, M30×2) but have different bore diameters, cone seats, and pressure ratings.',
  'DIN_24_HEAVY|DIN_24_LIGHT':
    'SAFETY ALERT: DIN 24° Heavy (S) and Light (L) are not directly interchangeable — use a DIN L-to-S adapter.',
  'KOMATSU_30|DIN_24_LIGHT':
    'SAFETY ALERT: Komatsu 30° flare and DIN 24° Light share M22×1.5 in -08, but cone angles differ (30° vs 24°) and will leak.',
  'DIN_24_LIGHT|KOMATSU_30':
    'SAFETY ALERT: DIN 24° cone and Komatsu 30° flare cannot seal directly — use a metric conversion adapter.',
  'SAE_FLANGE_61|SAE_FLANGE_62':
    'SAFETY STOP: SAE Code 61 (3000 PSI) and Code 62 (6000 PSI) flanges have different head thickness, flange OD, and bolt spacing. NEVER mix.',
  'SAE_FLANGE_62|SAE_FLANGE_61':
    'SAFETY STOP: SAE Code 62 (6000 PSI) and Code 61 (3000 PSI) flanges cannot mate directly.',
};

function matchesStandardKeywords(rawUpper: string, std: ThreadStandardKey): boolean {
  switch (std) {
    case 'JIC_37':
      return /\bJIC\b|\bFJS\b|\bFJX\b|WC5205|WC5315/.test(rawUpper);
    case 'BSPP':
      return /\bBSPP?\b|G\s*1\/|G\s*3\/|D1BJ/.test(rawUpper);
    case 'BSPT':
      return /\bBSPT\b|D1BJM|\bR\s*[13]\//.test(rawUpper);
    case 'NPT':
      return /\bNPTF?\b|WC3109|\bMP\b|\bFP\b/.test(rawUpper);
    case 'SAE_ORFS':
      return /\bORFS\b/.test(rawUpper);
    case 'SAE_ORB':
      return /\bORB\b|J1926|\bMB\b|WC5315/.test(rawUpper);
    case 'DIN_24_LIGHT':
      return /\bDKOL\b|\bMET[FM]?\b|\bDIN\b/.test(rawUpper);
    case 'DIN_24_HEAVY':
      return /\bDKOS\b|\bMET[FM]?\b|\bDIN\b/.test(rawUpper);
    case 'SAE_FLANGE_61':
      return /\bFL61\b|\bC61\b|CODE\s*61/.test(rawUpper);
    case 'SAE_FLANGE_62':
      return /\bFL62\b|\bC62\b|CODE\s*62|\bFLH\b/.test(rawUpper);
    case 'KOMATSU_30':
      return /\bKOM(?:ATSU)?\b/.test(rawUpper);
    case 'GREASE_NIPPLE':
      return /GREASE\s*NIPPLE|ZERK|71412|1486|\bH[123]-\d|\bUMETA\b/.test(rawUpper);
    default:
      return false;
  }
}

/**
 * Checks real ERP stockItems + Hazmat stock list for a part number or keywords.
 */
function lookupRealStockStatus(
  partCandidates: string[],
  ctx: DesignerInventoryContext
): { inStock: boolean; statusLabel: string; qtyOnHand: number | null; bin: string; hazmatCode?: string } {
  const norm = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const targets = partCandidates.map(norm).filter(Boolean);
  const erpPool = [...(ctx.importedOverrideItems || []), ...ctx.stockItems];

  for (const s of erpPool) {
    const keys = [s.itemCode, s.supplierItemCode, s.apn, s.jachrisCode, s.gatesCode, s.regularCode]
      .map((k) => norm(k || ''))
      .filter(Boolean);
    if (targets.some((t) => keys.includes(t))) {
      const qty = s.qtyOnHand ?? 0;
      return {
        inStock: qty > 0,
        statusLabel: qty > 0 ? `In Stock (${qty} ${s.uomCode || 'EA'})` : 'Out of Stock (0 on hand)',
        qtyOnHand: qty,
        bin: s.binLocation || s.warehouseCode || 'ERP Warehouse',
        hazmatCode: s.jachrisCode || s.supplierItemCode || s.itemCode,
      };
    }
  }

  for (const h of ctx.hazmatStock) {
    const keys = [h.hazmatCode, h.stockCode, h.customerStockCode]
      .map((k) => norm(k || ''))
      .filter(Boolean);
    if (targets.some((t) => keys.includes(t))) {
      return {
        inStock: true,
        statusLabel: 'Hazmat Listed (Verify Shelf Qty)',
        qtyOnHand: null,
        bin: h.section || 'Hazmat Inventory',
        hazmatCode: h.hazmatCode || h.stockCode,
      };
    }
  }

  return {
    inStock: false,
    statusLabel: 'Not in Hazmat Stock — Source Externally',
    qtyOnHand: null,
    bin: 'External / Procurement',
  };
}

const INCH_TO_DASH: Record<string, string> = {
  '1/8': '02',
  '1/4': '04',
  '3/8': '06',
  '1/2': '08',
  '3/4': '12',
  '1': '16',
};

function normalizeEndGender(
  std: ThreadStandardKey,
  gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD'
): 'MALE' | 'FEMALE' | 'FLANGE_HEAD' {
  if (std === 'SAE_FLANGE_61' || std === 'SAE_FLANGE_62') return 'FLANGE_HEAD';
  return gender;
}

function toRequiredMatingSpec(end: FittingSideSpec): FittingSideSpec {
  const normG = normalizeEndGender(end.standard, end.gender);
  return {
    standard: end.standard,
    dashSize: cleanDash(end.dashSize),
    gender: normG === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(normG),
    geometry: end.geometry || 'Straight',
  };
}

function isVerifiedCatalogSource(sourceDoc?: string): boolean {
  if (!sourceDoc) return false;
  return (
    !sourceDoc.includes('Verify Stock/Catalogue') &&
    !sourceDoc.includes('Custom Multi-Fitting Chain Builder')
  );
}

interface ParsedNippleShopEnd {
  standards: ThreadStandardKey[];
  dashSize: string;
  gender: 'MALE' | 'FEMALE';
}

interface ParsedNippleShopEntry {
  code: string;
  altCode?: string;
  group: string;
  description: string;
  material: string;
  ratedBar: number;
  source: string;
  end1: ParsedNippleShopEnd;
  end2: ParsedNippleShopEnd;
}

let cachedNippleShopStraight: ParsedNippleShopEntry[] | null = null;

function parseInchDash(raw: string): string | null {
  const m = raw.match(/(1\/8|1\/4|3\/8|1\/2|3\/4|\b1)(?:"|\s|$)/);
  if (!m) return null;
  return INCH_TO_DASH[m[1]] || null;
}

function getParsedNippleShopStraightEntries(): ParsedNippleShopEntry[] {
  if (cachedNippleShopStraight) return cachedNippleShopStraight;
  const out: ParsedNippleShopEntry[] = [];

  for (const item of NIPPLE_SHOP_ADAPTORS_AND_BOXES) {
    if (item.angle !== 'Straight') continue;
    const ratedBar = item.material === 'Brass Nickel Plated' ? 210 : 345;
    const base = {
      code: item.code,
      altCode: item.altCode,
      group: item.group,
      description: item.description,
      material: item.material,
      ratedBar,
      source: item.source,
    };

    if (item.group === 'Female Adaptor') {
      const d = parseInchDash(item.size);
      if (d) {
        out.push({
          ...base,
          end1: { standards: ['BSPP', 'BSPT', 'GREASE_NIPPLE'], dashSize: d, gender: 'FEMALE' },
          end2: { standards: ['BSPP', 'BSPT', 'GREASE_NIPPLE'], dashSize: d, gender: 'FEMALE' },
        });
      }
      continue;
    }

    if (item.group === 'Female Extension F/F') {
      const matches = Array.from(item.size.matchAll(/(1\/8|1\/4|3\/8|1\/2|3\/4)"/g));
      if (matches.length >= 2) {
        const d1 = INCH_TO_DASH[matches[0][1]];
        const d2 = INCH_TO_DASH[matches[1][1]];
        if (d1 && d2) {
          out.push({
            ...base,
            end1: { standards: ['BSPP', 'BSPT', 'GREASE_NIPPLE'], dashSize: d1, gender: 'FEMALE' },
            end2: { standards: ['BSPP', 'BSPT', 'GREASE_NIPPLE'], dashSize: d2, gender: 'FEMALE' },
          });
        }
      }
      continue;
    }

    if (item.group === 'Male Parallel Nipple' || item.group === 'Male Tapered Nipple') {
      const matches = Array.from(item.size.matchAll(/(1\/8|1\/4|3\/8|1\/2|3\/4)"/g));
      if (matches.length >= 2) {
        const d1 = INCH_TO_DASH[matches[0][1]];
        const d2 = INCH_TO_DASH[matches[1][1]];
        const std: ThreadStandardKey = item.group === 'Male Parallel Nipple' ? 'BSPP' : 'BSPT';
        if (d1 && d2) {
          out.push({
            ...base,
            end1: { standards: [std], dashSize: d1, gender: 'MALE' },
            end2: { standards: [std], dashSize: d2, gender: 'MALE' },
          });
        }
      }
      continue;
    }

    if (
      item.group === 'Tapered Extension M/F' ||
      item.group === 'Tapered Reducer M/F' ||
      item.group === 'Parallel Extension M/F' ||
      item.group === 'Parallel Reducer M/F'
    ) {
      const mfMatch = item.description.match(
        /(1\/8|1\/4|3\/8|1\/2|3\/4)"\s*BSP\((M|F)\)\s*[×x]\s*(1\/8|1\/4|3\/8|1\/2|3\/4)"\s*BSP\((M|F)\)/i
      );
      if (mfMatch) {
        const d1 = INCH_TO_DASH[mfMatch[1]];
        const g1: 'MALE' | 'FEMALE' = mfMatch[2].toUpperCase() === 'M' ? 'MALE' : 'FEMALE';
        const d2 = INCH_TO_DASH[mfMatch[3]];
        const g2: 'MALE' | 'FEMALE' = mfMatch[4].toUpperCase() === 'M' ? 'MALE' : 'FEMALE';
        const maleStd: ThreadStandardKey = item.group.startsWith('Parallel') ? 'BSPP' : 'BSPT';
        if (d1 && d2) {
          out.push({
            ...base,
            end1: {
              standards: g1 === 'FEMALE' ? ['BSPP', 'BSPT', 'GREASE_NIPPLE'] : [maleStd],
              dashSize: d1,
              gender: g1,
            },
            end2: {
              standards: g2 === 'FEMALE' ? ['BSPP', 'BSPT', 'GREASE_NIPPLE'] : [maleStd],
              dashSize: d2,
              gender: g2,
            },
          });
        }
      }
      continue;
    }

    if (item.group === 'Long Extension Piece') {
      const d = parseInchDash(item.size);
      if (d) {
        out.push({
          ...base,
          end1: { standards: ['BSPP', 'BSPT'], dashSize: d, gender: 'MALE' },
          end2: { standards: ['BSPP', 'BSPT', 'GREASE_NIPPLE'], dashSize: d, gender: 'FEMALE' },
        });
      }
    }
  }

  cachedNippleShopStraight = out;
  return out;
}

function nipEndMatches(end: ParsedNippleShopEnd, req: FittingSideSpec): boolean {
  return (
    end.dashSize === cleanDash(req.dashSize) &&
    end.gender === req.gender &&
    end.standards.includes(req.standard)
  );
}

function findNippleShopMatch(
  reqA: FittingSideSpec,
  reqB: FittingSideSpec,
  ctx: DesignerInventoryContext,
  overrideRole?: FittingComponentItem['role']
): FittingComponentItem | null {
  if (reqA.gender === 'FLANGE_HEAD' || reqB.gender === 'FLANGE_HEAD') return null;
  const normA = cleanDash(reqA.dashSize);
  const normB = cleanDash(reqB.dashSize);

  const entries = getParsedNippleShopStraightEntries();
  const matches = entries.filter(
    (e) =>
      (nipEndMatches(e.end1, reqA) && nipEndMatches(e.end2, reqB)) ||
      (nipEndMatches(e.end1, reqB) && nipEndMatches(e.end2, reqA))
  );

  if (matches.length === 0) return null;

  // Prefer steel/zinc plated over brass if pressure differs, or exact same standard group
  const ranked = matches
    .map((e) => {
      const stockCheck = lookupRealStockStatus([e.code, e.altCode || ''], ctx);
      const isParallelMatch =
        (reqA.standard === 'BSPP' || reqB.standard === 'BSPP') &&
        e.group.toLowerCase().includes('parallel');
      const isTaperMatch =
        (reqA.standard === 'BSPT' || reqB.standard === 'BSPT') &&
        e.group.toLowerCase().includes('taper');
      const score =
        (stockCheck.inStock ? 100 : 0) +
        (e.ratedBar >= 300 ? 20 : 0) +
        (isParallelMatch || isTaperMatch ? 10 : 0);
      return { e, stockCheck, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const inferredRole: FittingComponentItem['role'] =
    overrideRole ||
    (reqA.standard === reqB.standard && normA !== normB
      ? 'SOCKET_REDUCER'
      : reqA.standard === reqB.standard && normA === normB && reqA.gender === reqB.gender
        ? 'GENDER_CHANGER'
        : 'ADAPTER');

  return {
    id: `ns-${best.e.code}-${normA}-${normB}`,
    role: inferredRole,
    name: best.e.description,
    partNumber: best.e.code,
    hazmatCode: best.stockCheck.hazmatCode,
    supplierCode: best.e.altCode || best.e.code,
    description: `${best.e.description} (${best.e.material})`,
    sideAConnection: `${formatStandardName(reqA.standard)} -${normA} (${formatGenderLabel(reqA.gender)})`,
    sideBConnection: `${formatStandardName(reqB.standard)} -${normB} (${formatGenderLabel(reqB.gender)})`,
    sealNote:
      reqA.standard === reqB.standard
        ? getSealGuidanceForStandard(reqA.standard, reqA.gender)
        : `${getSealGuidanceForStandard(reqA.standard, reqA.gender)} | ${getSealGuidanceForStandard(reqB.standard, reqB.gender)}`,
    ratedPressureBar: best.e.ratedBar,
    inStock: best.stockCheck.inStock,
    stockStatusLabel: best.stockCheck.statusLabel,
    qtyOnHand: best.stockCheck.qtyOnHand,
    warehouseBin: best.stockCheck.bin,
    sourceDoc: best.e.source,
    geometry: 'Straight',
    sideASpec: { ...reqA, dashSize: normA, geometry: 'Straight' },
    sideBSpec: { ...reqB, dashSize: normB, geometry: 'Straight' },
  };
}

function findManufacturerDbMatch(
  reqA: FittingSideSpec,
  reqB: FittingSideSpec,
  ctx: DesignerInventoryContext,
  allowedRoles: Array<'ADAPTER' | 'REDUCER' | 'BULKHEAD'> = ['ADAPTER', 'REDUCER'],
  overrideRole?: FittingComponentItem['role']
): FittingComponentItem | null {
  const normA = cleanDash(reqA.dashSize);
  const normB = cleanDash(reqB.dashSize);

  const dbMatch = MANUFACTURER_FITTING_DATABASE.find((f) => {
    if (!allowedRoles.includes(f.role as 'ADAPTER' | 'REDUCER' | 'BULKHEAD')) return false;
    const fStd1 = f.threadStandard;
    const fDash1 = cleanDash(f.dashSize);
    const fGen1 = f.gender;
    const fStd2 = f.secondaryThreadStandard || f.threadStandard;
    const fDash2 = cleanDash(f.secondaryDashSize || f.dashSize);
    const fGen2 = f.secondaryGender || f.gender;

    const matchForward =
      fStd1 === reqA.standard &&
      fDash1 === normA &&
      fGen1 === reqA.gender &&
      fStd2 === reqB.standard &&
      fDash2 === normB &&
      fGen2 === reqB.gender;

    const matchReverse =
      fStd1 === reqB.standard &&
      fDash1 === normB &&
      fGen1 === reqB.gender &&
      fStd2 === reqA.standard &&
      fDash2 === normA &&
      fGen2 === reqA.gender;

    return matchForward || matchReverse;
  });

  if (!dbMatch) return null;

  const isSocketRed =
    dbMatch.role === 'REDUCER' && /bushing|socket|reducer/i.test(dbMatch.description);
  const role: FittingComponentItem['role'] =
    overrideRole ||
    (dbMatch.role === 'BULKHEAD'
      ? 'BULKHEAD'
      : isSocketRed
        ? 'SOCKET_REDUCER'
        : reqA.standard === reqB.standard && normA !== normB
          ? 'JUMP_FITTING'
          : 'ADAPTER');
  const stockCheck = lookupRealStockStatus([dbMatch.partNumber], ctx);

  return {
    id: dbMatch.id,
    role,
    name: dbMatch.description,
    partNumber: dbMatch.partNumber,
    hazmatCode: stockCheck.hazmatCode,
    description: dbMatch.description,
    sideAConnection: `${formatStandardName(reqA.standard)} -${normA} (${formatGenderLabel(reqA.gender)})`,
    sideBConnection: `${formatStandardName(reqB.standard)} -${normB} (${formatGenderLabel(reqB.gender)})`,
    sealNote: dbMatch.sealingMethod,
    ratedPressureBar: dbMatch.maxWorkingPressureBar,
    inStock: stockCheck.inStock,
    stockStatusLabel: stockCheck.statusLabel,
    qtyOnHand: stockCheck.qtyOnHand,
    warehouseBin: stockCheck.bin,
    sourceDoc: dbMatch.sourceReference,
    geometry: dbMatch.geometry === '90°' || dbMatch.geometry === '45°' || dbMatch.geometry === 'Bulkhead' ? dbMatch.geometry : 'Straight',
    sideASpec: { ...reqA, dashSize: normA, geometry: 'Straight' },
    sideBSpec: { ...reqB, dashSize: normB, geometry: 'Straight' },
  };
}

/**
 * Searches real Hazmat stock, ERP inventory, Nipple Shop catalogue, and verified manufacturer DB
 * for a jump-size fitting connecting dashA and dashB.
 */
function findJumpFittingInInventory(
  dashA: string,
  dashB: string,
  stdA: ThreadStandardKey,
  stdB: ThreadStandardKey,
  ctx: DesignerInventoryContext,
  genderA: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' = 'MALE',
  genderB: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' = 'MALE'
): FittingComponentItem | null {
  const normA = cleanDash(dashA);
  const normB = cleanDash(dashB);
  const reqA: FittingSideSpec = {
    standard: stdA,
    dashSize: normA,
    gender: stdA === 'SAE_FLANGE_61' || stdA === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : oppositeGender(genderA),
    geometry: 'Straight',
  };
  const reqB: FittingSideSpec = {
    standard: stdB,
    dashSize: normB,
    gender: stdB === 'SAE_FLANGE_61' || stdB === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : oppositeGender(genderB),
    geometry: 'Straight',
  };
  const pairA = `${normA}x${normB}`;
  const pairB = `${normB}x${normA}`;
  const unpair = normA < normB ? `${normA}~${normB}` : `${normB}~${normA}`;

  // 1. Real Hazmat stock list
  for (const s of ctx.hazmatStock) {
    const raw = `${s.hazmatCode || ''} ${s.stockCode || ''} ${s.customerStockCode || ''} ${s.itemDescription || ''}`.toUpperCase();
    if (!matchesStandardKeywords(raw, stdA)) continue;
    if (stdA !== stdB && !matchesStandardKeywords(raw, stdB)) continue;

    const jump = analyzeJumpSize({
      code: s.hazmatCode || s.stockCode,
      description: s.itemDescription,
    });

    if (jump.isJumpSize && (jump.compactPairKey === pairA || jump.compactPairKey === pairB || jump.unorderedPairKey === unpair)) {
      const isReducer = /bushing|socket\s*red/i.test(s.itemDescription || '');
      const partNo = s.hazmatCode || s.stockCode || `JUMP-${normA}-${normB}`;
      return {
        id: `hazmat-${partNo}`,
        role: isReducer ? 'SOCKET_REDUCER' : 'JUMP_FITTING',
        name: s.itemDescription || `Jump Size Adapter -${normA} × -${normB}`,
        partNumber: partNo,
        hazmatCode: s.hazmatCode || s.stockCode,
        supplierCode: s.customerStockCode,
        description: s.itemDescription || `Hazmat Jump Size Adapter -${normA} to -${normB}`,
        sideAConnection: `${formatStandardName(stdA)} -${normA} (${formatGenderLabel(reqA.gender)})`,
        sideBConnection: `${formatStandardName(stdB)} -${normB} (${formatGenderLabel(reqB.gender)})`,
        sealNote: getSealGuidanceForStandard(stdA, reqA.gender),
        ratedPressureBar: 345,
        inStock: true,
        stockStatusLabel: 'Hazmat Listed (Verify Shelf Qty)',
        qtyOnHand: null,
        warehouseBin: s.section || 'Hazmat Adapters',
        sourceDoc: 'Hazmat Inventory Store',
        geometry: 'Straight',
        sideASpec: reqA,
        sideBSpec: reqB,
      };
    }
  }

  // 2. Real ERP stockItems
  const erpPool = [...(ctx.importedOverrideItems || []), ...ctx.stockItems];
  for (const s of erpPool) {
    const raw = `${s.itemCode} ${s.description} ${s.supplierItemCode || ''}`.toUpperCase();
    if (!matchesStandardKeywords(raw, stdA)) continue;
    if (stdA !== stdB && !matchesStandardKeywords(raw, stdB)) continue;

    const jump = analyzeJumpSize({
      code: s.itemCode,
      description: s.description,
    });
    if (jump.isJumpSize && (jump.compactPairKey === pairA || jump.compactPairKey === pairB || jump.unorderedPairKey === unpair)) {
      const qty = s.qtyOnHand ?? 0;
      const isReducer = /bushing|socket\s*red/i.test(s.description || '');
      return {
        id: `stock-${s.itemCode}`,
        role: isReducer ? 'SOCKET_REDUCER' : 'JUMP_FITTING',
        name: s.description,
        partNumber: s.itemCode,
        hazmatCode: s.jachrisCode || s.itemCode,
        supplierCode: s.supplierItemCode,
        description: s.description,
        sideAConnection: `${formatStandardName(stdA)} -${normA} (${formatGenderLabel(reqA.gender)})`,
        sideBConnection: `${formatStandardName(stdB)} -${normB} (${formatGenderLabel(reqB.gender)})`,
        sealNote: getSealGuidanceForStandard(stdA, reqA.gender),
        ratedPressureBar: 345,
        inStock: qty > 0,
        stockStatusLabel: qty > 0 ? `In Stock (${qty} ${s.uomCode || 'EA'})` : 'Out of Stock (0 on hand)',
        qtyOnHand: qty,
        warehouseBin: s.binLocation || s.warehouseCode || 'ERP Warehouse',
        sourceDoc: 'ERP Stock Register',
        geometry: 'Straight',
        sideASpec: reqA,
        sideBSpec: reqB,
      };
    }
  }

  // 3. Nipple Shop straight adaptors/sockets/nipples with exact end genders
  const nsMatch = findNippleShopMatch(reqA, reqB, ctx);
  if (nsMatch) return nsMatch;

  // 4. Manufacturer Fitting Database with exact gender matching
  const dbMatch = findManufacturerDbMatch(reqA, reqB, ctx, ['ADAPTER', 'REDUCER']);
  if (dbMatch) return dbMatch;

  return null;
}

/**
 * Searches for a socket reducer or reducer bushing matching Side A -> Side B in exact order and mating genders.
 */
function findSocketReducer(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  ctx: DesignerInventoryContext
): FittingComponentItem {
  const normA = cleanDash(sideA.dashSize);
  const normB = cleanDash(sideB.dashSize);
  const std = sideA.standard;
  const needA = oppositeGender(normalizeEndGender(std, sideA.gender));
  const needB = oppositeGender(normalizeEndGender(std, sideB.gender));

  const reqA: FittingSideSpec = { standard: std, dashSize: normA, gender: needA, geometry: 'Straight' };
  const reqB: FittingSideSpec = { standard: std, dashSize: normB, gender: needB, geometry: 'Straight' };

  const nsMatch = findNippleShopMatch(reqA, reqB, ctx, 'SOCKET_REDUCER');
  if (nsMatch) return nsMatch;

  const dbMatch = findManufacturerDbMatch(reqA, reqB, ctx, ['REDUCER'], 'SOCKET_REDUCER');
  if (dbMatch) return dbMatch;

  const profileA = lookupThreadProfile(std, `-${normA}`);
  const profileB = lookupThreadProfile(std, `-${normB}`);
  const reqAGenderLabel = formatGenderLabel(needA);
  const reqBGenderLabel = formatGenderLabel(needB);
  const normLarge = cleanDash(largeDash(normA, normB));
  const normSmall = cleanDash(smallDash(normA, normB));
  const partGuess = `RED-${normLarge}${normSmall}-${std.substring(0, 3)}`;
  const stockCheck = lookupRealStockStatus([partGuess, `WC3109X${normLarge}X${normSmall}`], ctx);

  const ratedBar = Math.min(profileA?.maxRecommendedBar || 310, profileB?.maxRecommendedBar || 310);

  return {
    id: `red-${std.toLowerCase()}-${normA}-${normB}-${needA.toLowerCase()}-${needB.toLowerCase()}`,
    role: 'SOCKET_REDUCER',
    name: `${formatStandardName(std)} Reducer (-${normA} ${reqAGenderLabel} × -${normB} ${reqBGenderLabel})`,
    partNumber: stockCheck.inStock && stockCheck.hazmatCode ? stockCheck.hazmatCode : partGuess,
    hazmatCode: stockCheck.hazmatCode,
    description: `${profileA?.threadDesignation || `-${normA}`} ${reqAGenderLabel} × ${profileB?.threadDesignation || `-${normB}`} ${reqBGenderLabel}`,
    sideAConnection: `${formatStandardName(std)} -${normA} (${reqAGenderLabel})`,
    sideBConnection: `${formatStandardName(std)} -${normB} (${reqBGenderLabel})`,
    sealNote: getSealGuidanceForStandard(std, needA),
    ratedPressureBar: ratedBar,
    inStock: stockCheck.inStock,
    stockStatusLabel: stockCheck.statusLabel,
    qtyOnHand: stockCheck.qtyOnHand,
    warehouseBin: stockCheck.bin,
    sourceDoc: 'Standard Hydraulic Reducer Spec (Verify Stock/Catalogue)',
    geometry: 'Straight',
    sideASpec: reqA,
    sideBSpec: reqB,
  };
}

/**
 * Searches for a thread conversion adapter connecting stdA and stdB at a given dash size with exact mating genders.
 */
function findConversionAdapter(
  stdA: ThreadStandardKey,
  genderA: 'MALE' | 'FEMALE' | 'FLANGE_HEAD',
  stdB: ThreadStandardKey,
  genderB: 'MALE' | 'FEMALE' | 'FLANGE_HEAD',
  dash: string,
  ctx: DesignerInventoryContext
): FittingComponentItem {
  const normDash = cleanDash(dash);
  const needA = normalizeEndGender(stdA, genderA) === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(genderA);
  const needB = normalizeEndGender(stdB, genderB) === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(genderB);

  const reqA: FittingSideSpec = { standard: stdA, dashSize: normDash, gender: needA, geometry: 'Straight' };
  const reqB: FittingSideSpec = { standard: stdB, dashSize: normDash, gender: needB, geometry: 'Straight' };

  // 1. Manufacturer DB with exact standard + size + gender matching
  const dbMatch = findManufacturerDbMatch(reqA, reqB, ctx, ['ADAPTER', 'REDUCER'], 'ADAPTER');
  if (dbMatch) return dbMatch;

  // 2. Grease nipple direct fitting when mating a BSPP/BSPT/NPT female port (e.g. H1-2-BP, H1-4-NT)
  const isGreasePairWithCompatibleThread =
    (stdA === 'GREASE_NIPPLE' && (stdB === 'BSPP' || stdB === 'BSPT' || stdB === 'NPT') && genderA === 'MALE' && genderB === 'FEMALE') ||
    (stdB === 'GREASE_NIPPLE' && (stdA === 'BSPP' || stdA === 'BSPT' || stdA === 'NPT') && genderB === 'MALE' && genderA === 'FEMALE');

  if (isGreasePairWithCompatibleThread) {
    const otherStd = stdA === 'GREASE_NIPPLE' ? stdB : stdA;
    const nptTargetInch = normDash === '02' ? '1/8' : normDash === '04' ? '1/4' : null;
    const spec =
      otherStd === 'NPT' && nptTargetInch
        ? ALL_GREASE_NIPPLES.find(
            (s) =>
              s.family === 'Hydraulic' &&
              s.angle === 'Straight' &&
              s.threadOrShank.toUpperCase().includes(`${nptTargetInch}" NPT`)
          ) || findGreaseNippleForSpec(normDash, 'Straight')
        : findGreaseNippleForSpec(normDash, 'Straight');
    if (spec) {
      const primaryCode = spec.nippleShopCode || spec.umetaSteel || `GREASE-${normDash}`;
      const matchCode = spec.umetaSteel || spec.nippleShopCode;
      const candidates = [spec.nippleShopCode, spec.umetaSteel, spec.nippleShopSsCode].filter(Boolean) as string[];
      const stockCheck = lookupRealStockStatus(candidates, ctx);
      const profA = lookupThreadProfile(stdA, `-${normDash}`);
      const profB = lookupThreadProfile(stdB, `-${normDash}`);
      const ratedBar = Math.min(profA?.maxRecommendedBar || 345, profB?.maxRecommendedBar || 345);
      return {
        id: `grease-${spec.id}-${normDash}`,
        role: 'ADAPTER',
        name: `${spec.series} Hydraulic Grease Nipple (${spec.threadOrShank}, ${spec.angle})`,
        partNumber: stockCheck.inStock && stockCheck.hazmatCode ? stockCheck.hazmatCode : primaryCode,
        hazmatCode: stockCheck.hazmatCode,
        supplierCode: matchCode,
        description: spec.description,
        sideAConnection: `${formatStandardName(stdA)} -${normDash} (${formatGenderLabel(needA)})`,
        sideBConnection: `${formatStandardName(stdB)} -${normDash} (${formatGenderLabel(needB)})`,
        sealNote: getSealGuidanceForStandard('GREASE_NIPPLE', 'MALE'),
        ratedPressureBar: ratedBar,
        inStock: stockCheck.inStock,
        stockStatusLabel: stockCheck.statusLabel,
        qtyOnHand: stockCheck.qtyOnHand,
        warehouseBin: stockCheck.bin,
        sourceDoc: spec.source,
        geometry: spec.angle === '90°' ? '90°' : spec.angle === '45°' ? '45°' : 'Straight',
        sideASpec: reqA,
        sideBSpec: reqB,
      };
    }
  }

  // 3. Nipple Shop straight adaptors/sockets/nipples
  const nsMatch = findNippleShopMatch(reqA, reqB, ctx, 'ADAPTER');
  if (nsMatch) return nsMatch;

  const profA = lookupThreadProfile(stdA, `-${normDash}`);
  const profB = lookupThreadProfile(stdB, `-${normDash}`);
  const partCode = `ADP-${stdA.substring(0, 3)}-${stdB.substring(0, 3)}-${normDash}`;
  const stockCheck = lookupRealStockStatus([partCode], ctx);
  const ratedBar = Math.min(profA?.maxRecommendedBar || 310, profB?.maxRecommendedBar || 310);

  return {
    id: `adp-${stdA.toLowerCase()}-to-${stdB.toLowerCase()}-${normDash}-${needA.toLowerCase()}-${needB.toLowerCase()}`,
    role: 'ADAPTER',
    name: `${formatStandardName(stdA)} ${formatGenderLabel(needA)} × ${formatStandardName(stdB)} ${formatGenderLabel(needB)} (-${normDash})`,
    partNumber: stockCheck.inStock && stockCheck.hazmatCode ? stockCheck.hazmatCode : partCode,
    hazmatCode: stockCheck.hazmatCode,
    description: `${profA?.threadDesignation || formatStandardName(stdA)} ${formatGenderLabel(needA)} × ${profB?.threadDesignation || formatStandardName(stdB)} ${formatGenderLabel(needB)}`,
    sideAConnection: `${formatStandardName(stdA)} -${normDash} (${formatGenderLabel(needA)})`,
    sideBConnection: `${formatStandardName(stdB)} -${normDash} (${formatGenderLabel(needB)})`,
    sealNote: getSealGuidanceForStandard(stdA, needA),
    ratedPressureBar: ratedBar,
    inStock: stockCheck.inStock,
    stockStatusLabel: stockCheck.statusLabel,
    qtyOnHand: stockCheck.qtyOnHand,
    warehouseBin: stockCheck.bin,
    sourceDoc: 'Standard Conversion Adapter Spec (Verify Stock/Catalogue)',
    geometry: 'Straight',
    sideASpec: reqA,
    sideBSpec: reqB,
  };
}

/**
 * Searches for a gender changer (Male Hex Nipple or Female Swivel Union / Socket).
 */
function findGenderChanger(
  std: ThreadStandardKey,
  dash: string,
  targetGender: 'MALE' | 'FEMALE',
  ctx: DesignerInventoryContext
): FittingComponentItem {
  const normDash = cleanDash(dash);
  const reqSpec: FittingSideSpec = { standard: std, dashSize: normDash, gender: targetGender, geometry: 'Straight' };

  const nsMatch = findNippleShopMatch(reqSpec, reqSpec, ctx, 'GENDER_CHANGER');
  if (nsMatch) return nsMatch;

  const dbMatch = findManufacturerDbMatch(reqSpec, reqSpec, ctx, ['ADAPTER', 'REDUCER'], 'GENDER_CHANGER');
  if (dbMatch) return dbMatch;

  const prof = lookupThreadProfile(std, `-${normDash}`);
  const isMale = targetGender === 'MALE';
  const partGuess = isMale ? `NIP-${normDash}${std.substring(0, 3)}` : `UNN-${normDash}${std.substring(0, 3)}`;
  const altCode = isMale ? `WC5315X${normDash}X${normDash}` : `WC5015X${normDash}X${normDash}`;
  const stockCheck = lookupRealStockStatus([partGuess, altCode], ctx);

  return {
    id: `gc-${std.toLowerCase()}-${normDash}-${targetGender.toLowerCase()}`,
    role: 'GENDER_CHANGER',
    name: isMale
      ? `${formatStandardName(std)} Male-to-Male Hex Nipple (-${normDash})`
      : `${formatStandardName(std)} Female-to-Female Swivel Union (-${normDash})`,
    partNumber: stockCheck.inStock && stockCheck.hazmatCode ? stockCheck.hazmatCode : partGuess,
    hazmatCode: stockCheck.hazmatCode,
    description: isMale
      ? `Double Male Hex Nipple (${prof?.threadDesignation || `-${normDash}`})`
      : `Double Female Swivel Union (${prof?.threadDesignation || `-${normDash}`})`,
    sideAConnection: `${formatStandardName(std)} -${normDash} (${isMale ? 'Male' : 'Female'})`,
    sideBConnection: `${formatStandardName(std)} -${normDash} (${isMale ? 'Male' : 'Female'})`,
    sealNote: getSealGuidanceForStandard(std, targetGender),
    ratedPressureBar: prof?.maxRecommendedBar || 345,
    inStock: stockCheck.inStock,
    stockStatusLabel: stockCheck.statusLabel,
    qtyOnHand: stockCheck.qtyOnHand,
    warehouseBin: stockCheck.bin,
    sourceDoc: 'Hazmat Unions / Catalogue',
    geometry: 'Straight',
    sideASpec: reqSpec,
    sideBSpec: reqSpec,
  };
}

function applyPressureGate(
  solution: FittingCombinationSolution,
  requiredPressureBar: number
): FittingCombinationSolution {
  if (requiredPressureBar > 0 && solution.maxPressureBar < requiredPressureBar) {
    const pressureWarning = `PRESSURE RATING EXCEEDED: Lowest component/thread limit is ${solution.maxPressureBar} bar, below required ${requiredPressureBar} bar. Do NOT use at ${requiredPressureBar} bar — upgrade fitting series or pressure class.`;
    return {
      ...solution,
      verdict: 'RED',
      pressureSufficient: false,
      pressureWarning,
      summaryExplanation: `${pressureWarning} ${solution.summaryExplanation}`,
    };
  }
  return solution;
}

interface CandidateChainSpec {
  components: FittingComponentItem[];
  solutionType: FittingCombinationSolution['solutionType'];
  verdictOverride?: FittingCombinationSolution['verdict'];
  headline: string;
  summaryExplanation: string;
  assemblySteps?: string[];
}

interface EvaluatedCandidate {
  candidate: CandidateChainSpec;
  redJoints: number;
  amberJoints: number;
  pressureSufficient: boolean;
  maxPressureBar: number;
  leakPointsCount: number;
  inStockCount: number;
  verifiedCount: number;
}

function evaluateCandidateChain(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  candidate: CandidateChainSpec,
  ctx: DesignerInventoryContext,
  requiredPressureBar: number
): EvaluatedCandidate {
  const evalRes = evaluateCustomFittingChain(sideA, sideB, candidate.components, ctx, requiredPressureBar);
  const redJoints = evalRes.joints.filter((j) => j.status === 'RED').length;
  const amberJoints = evalRes.joints.filter((j) => j.status === 'AMBER').length;
  const inStockCount = candidate.components.filter((c) => c.inStock).length;
  const verifiedCount = candidate.components.filter((c) => isVerifiedCatalogSource(c.sourceDoc)).length;

  return {
    candidate,
    redJoints,
    amberJoints,
    pressureSufficient: evalRes.solution.pressureSufficient,
    maxPressureBar: evalRes.solution.maxPressureBar,
    leakPointsCount: candidate.components.length === 1 && candidate.solutionType === 'JUMP_FITTING'
      ? 1
      : evalRes.solution.leakPointsCount,
    inStockCount,
    verifiedCount,
  };
}

function compareEvaluatedCandidates(a: EvaluatedCandidate, b: EvaluatedCandidate): number {
  if ((a.redJoints === 0) !== (b.redJoints === 0)) return a.redJoints === 0 ? -1 : 1;
  if (a.redJoints !== b.redJoints) return a.redJoints - b.redJoints;
  if (a.pressureSufficient !== b.pressureSufficient) return a.pressureSufficient ? -1 : 1;
  if (a.candidate.components.length !== b.candidate.components.length) {
    return a.candidate.components.length - b.candidate.components.length;
  }
  if (a.inStockCount !== b.inStockCount) return b.inStockCount - a.inStockCount;
  if (a.verifiedCount !== b.verifiedCount) return b.verifiedCount - a.verifiedCount;
  if (a.amberJoints !== b.amberJoints) return a.amberJoints - b.amberJoints;
  return b.maxPressureBar - a.maxPressureBar;
}

function dedupeCandidateKey(comps: FittingComponentItem[]): string {
  return comps.map((c) => `${c.partNumber}:${c.sideAConnection}->${c.sideBConnection}`).join('|');
}

function buildTwoPieceOrderAChain(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  midGenderOnReducer: 'MALE' | 'FEMALE',
  ctx: DesignerInventoryContext
): FittingComponentItem[] {
  const normB = cleanDash(sideB.dashSize);
  const stdA = sideA.standard;
  const stdB = sideB.standard;
  const genderB = normalizeEndGender(stdB, sideB.gender);
  // Piece 1 reduces stdA from sideA to (stdA, normB, midGenderOnReducer),
  // which mates with Piece 2 sideA = (stdA, normB, opposite(midGenderOnReducer)) -> sideB.
  const red = findSocketReducer(
    sideA,
    { standard: stdA, dashSize: normB, gender: oppositeGender(midGenderOnReducer) },
    ctx
  );
  const conv = findConversionAdapter(
    stdA,
    midGenderOnReducer,
    stdB,
    genderB,
    normB,
    ctx
  );
  return [red, conv];
}

function buildTwoPieceOrderBChain(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  midGenderOnConverter: 'MALE' | 'FEMALE',
  ctx: DesignerInventoryContext
): FittingComponentItem[] {
  const normA = cleanDash(sideA.dashSize);
  const stdA = sideA.standard;
  const stdB = sideB.standard;
  const genderA = normalizeEndGender(stdA, sideA.gender);
  // Piece 1 converts (stdA, normA, sideA) -> (stdB, normA, midGenderOnConverter),
  // which mates with Piece 2 reducer (stdB, normA, opposite(midGenderOnConverter)) -> sideB.
  const conv = findConversionAdapter(
    stdA,
    genderA,
    stdB,
    oppositeGender(midGenderOnConverter),
    normA,
    ctx
  );
  const red = findSocketReducer(
    { standard: stdB, dashSize: normA, gender: midGenderOnConverter },
    sideB,
    ctx
  );
  return [conv, red];
}

function buildGreaseNippleCandidates(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  ctx: DesignerInventoryContext
): CandidateChainSpec[] {
  const normA = cleanDash(sideA.dashSize);
  const normB = cleanDash(sideB.dashSize);
  const stdA = sideA.standard;
  const stdB = sideB.standard;
  const genderA = normalizeEndGender(stdA, sideA.gender);
  const genderB = normalizeEndGender(stdB, sideB.gender);
  const results: CandidateChainSpec[] = [];

  // Only handle cases where at least one side is a GREASE_NIPPLE (especially MALE grease nipple needing a female BSP socket)
  const greaseOnA = stdA === 'GREASE_NIPPLE' && genderA === 'MALE';
  const greaseOnB = stdB === 'GREASE_NIPPLE' && genderB === 'MALE';
  if (!greaseOnA && !greaseOnB) return results;

  const greaseDash = greaseOnA ? normA : normB;
  const otherSpec = greaseOnA ? sideB : sideA;
  const otherDash = cleanDash(otherSpec.dashSize);
  const otherGender = normalizeEndGender(otherSpec.standard, otherSpec.gender);

  // If both are GREASE_NIPPLE MALE, a Nipple Shop Female Socket (2103* / 2106*) bridges in 1 piece
  if (stdA === 'GREASE_NIPPLE' && stdB === 'GREASE_NIPPLE' && genderA === 'MALE' && genderB === 'MALE') {
    const sock = findNippleShopMatch(
      { standard: 'GREASE_NIPPLE', dashSize: normA, gender: 'FEMALE' },
      { standard: 'GREASE_NIPPLE', dashSize: normB, gender: 'FEMALE' },
      ctx,
      'GENDER_CHANGER'
    );
    if (sock) {
      results.push({
        components: [sock],
        solutionType: normA === normB ? 'GENDER_CHANGER' : 'SOCKET_REDUCER_CHAIN',
        headline: `Use Female BSP Socket (${sock.partNumber})`,
        summaryExplanation: `Female socket ${sock.partNumber} couples the two male grease nipples cleanly in 1 piece.`,
      });
    }
    return results;
  }

  // If other side is BSPP/BSPT MALE at different size, 2106* female reducing socket bridges directly in 1 piece
  if ((otherSpec.standard === 'BSPP' || otherSpec.standard === 'BSPT') && otherGender === 'MALE') {
    const directSock = findNippleShopMatch(
      toRequiredMatingSpec(sideA),
      toRequiredMatingSpec(sideB),
      ctx,
      'SOCKET_REDUCER'
    );
    if (directSock) {
      results.push({
        components: [directSock],
        solutionType: 'SOCKET_REDUCER_CHAIN',
        headline: `Use Female BSP Socket (${directSock.partNumber})`,
        summaryExplanation: `Female BSP socket ${directSock.partNumber} connects -${greaseDash} grease nipple directly to -${otherDash} ${formatStandardName(otherSpec.standard)} male.`,
      });
    }
  }

  // Bridge through a Female BSP Socket on the grease nipple side (BSPP 02/04/06/08 female outlet)
  const bspSocketTargets = Array.from(new Set([greaseDash, otherDash, '02', '04', '06', '08']));
  for (const sockOutDash of bspSocketTargets) {
    const sockReqLeft: FittingSideSpec = { standard: 'GREASE_NIPPLE', dashSize: greaseDash, gender: 'FEMALE' };
    const sockReqRight: FittingSideSpec = { standard: 'BSPP', dashSize: sockOutDash, gender: 'FEMALE' };
    const sock = findNippleShopMatch(sockReqLeft, sockReqRight, ctx, 'ADAPTER');
    if (!sock) continue;

    if (otherSpec.standard === 'BSPP' && sockOutDash === otherDash && otherGender === 'FEMALE') {
      const nip = findGenderChanger('BSPP', otherDash, 'MALE', ctx);
      const comps = greaseOnA ? [sock, nip] : [nip, flipComponentSpecs(sock)];
      results.push({
        components: comps,
        solutionType: 'ADAPTER_CHAIN',
        headline: `Use Female Socket (${sock.partNumber}) + BSPP Nipple`,
        summaryExplanation: `Female socket ${sock.partNumber} receives the grease nipple and ${nip.partNumber} adapts out to female ${formatStandardName(otherSpec.standard)} -${otherDash}.`,
      });
    } else if (otherSpec.standard !== 'BSPP' && sockOutDash === otherDash) {
      // 2-piece: Female Socket (grease -> BSPP -otherDash FEMALE) + Conversion Adapter (BSPP -otherDash MALE -> otherSpec)
      const adp = findConversionAdapter('BSPP', 'FEMALE', otherSpec.standard, otherGender, otherDash, ctx);
      const comps = greaseOnA ? [sock, adp] : [flipComponentSpecs(adp), flipComponentSpecs(sock)];
      results.push({
        components: comps,
        solutionType: 'ADAPTER_CHAIN',
        headline: `Use Female Socket (${sock.partNumber}) + ${formatStandardName(otherSpec.standard)} Adapter`,
        summaryExplanation: `Female socket ${sock.partNumber} adapts the grease nipple to BSPP -${otherDash}, and ${adp.partNumber} mates cleanly to ${formatStandardName(otherSpec.standard)} -${otherDash}.`,
      });
    } else if (sockOutDash !== otherDash) {
      // Check 2-piece socket (at greaseDash) + jump conversion adapter (BSPP greaseDash MALE -> needOther),
      // and 3-piece socket -> BSP reducer/extension -> verified converter at otherDash
      const jumpAdp = findJumpFittingInInventory(
        greaseOnA ? sockOutDash : otherDash,
        greaseOnA ? otherDash : sockOutDash,
        greaseOnA ? 'BSPP' : otherSpec.standard,
        greaseOnA ? otherSpec.standard : 'BSPP',
        ctx,
        greaseOnA ? 'FEMALE' : otherGender,
        greaseOnA ? otherGender : 'FEMALE'
      );
      if (jumpAdp) {
        const comps = greaseOnA ? [sock, jumpAdp] : [jumpAdp, flipComponentSpecs(sock)];
        results.push({
          components: comps,
          solutionType: 'ADAPTER_CHAIN',
          headline: `Use Female Socket (${sock.partNumber}) + Jump Adapter (${jumpAdp.partNumber})`,
          summaryExplanation: `Female socket ${sock.partNumber} steps into BSPP -${sockOutDash}, then ${jumpAdp.partNumber} bridges to ${formatStandardName(otherSpec.standard)} -${otherDash}.`,
        });
      }

      // 3-piece verified path: Socket (grease -> BSPP sockOutDash F) + BSPP M/F reducer/ext (sockOutDash M -> otherDash F) + Converter (BSPP otherDash M -> otherSpec)
      const midBspRed = findSocketReducer(
        { standard: 'BSPP', dashSize: sockOutDash, gender: 'FEMALE' },
        { standard: 'BSPP', dashSize: otherDash, gender: 'MALE' },
        ctx
      );
      const endConv = findConversionAdapter('BSPP', 'FEMALE', otherSpec.standard, otherGender, otherDash, ctx);
      const comps = greaseOnA
        ? [sock, midBspRed, endConv]
        : [flipComponentSpecs(endConv), flipComponentSpecs(midBspRed), flipComponentSpecs(sock)];
      results.push({
        components: comps,
        solutionType: 'ADAPTER_CHAIN',
        headline: `Use Female Socket (${sock.partNumber}) + BSP Step + Adapter`,
        summaryExplanation: `Bridge via female socket ${sock.partNumber}, BSP step ${midBspRed.partNumber}, and ${endConv.partNumber} to ${formatStandardName(otherSpec.standard)} -${otherDash}.`,
      });
    }
  }

  return results;
}

function flipComponentSpecs(c: FittingComponentItem): FittingComponentItem {
  return {
    ...c,
    sideAConnection: c.sideBConnection,
    sideBConnection: c.sideAConnection,
    sideASpec: c.sideBSpec,
    sideBSpec: c.sideASpec,
  };
}

/**
 * Main Solver for Fitting Combinations (No Hose).
 * Given Side A and Side B, determines the best, safest way to join them:
 * 1. Direct Mate (0 extra parts)
 * 2. Jump-Size Fitting (1 part, fewest leak points)
 * 3. Socket Reducer / Conversion Adapter / Grease Socket Chain (ranked for 0 mismatches, stock & pressure)
 * 4. Gender Changer (Hex Nipple, Female Socket, or Swivel Union)
 * 5. Hard safety alerts on incompatible look-alikes or pressure shortfalls.
 */
export function solveFittingCombination(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  ctx: DesignerInventoryContext,
  requiredPressureBar: number = 250
): FittingCombinationSolution {
  const normA = cleanDash(sideA.dashSize);
  const normB = cleanDash(sideB.dashSize);
  const stdA = sideA.standard;
  const stdB = sideB.standard;
  const genderA = normalizeEndGender(stdA, sideA.gender);
  const genderB = normalizeEndGender(stdB, sideB.gender);
  const normSideA: FittingSideSpec = { ...sideA, dashSize: normA, gender: genderA };
  const normSideB: FittingSideSpec = { ...sideB, dashSize: normB, gender: genderB };
  const needA = toRequiredMatingSpec(normSideA);
  const needB = toRequiredMatingSpec(normSideB);

  const pairKey = `${stdA}|${stdB}`;
  const lookalikeWarning = INCOMPATIBLE_LOOKALIKE_WARNINGS[pairKey];
  const baseSealGuidance = getSealGuidanceForStandard(stdA, genderA);

  let angleWarning: string | undefined;
  if (stdA === 'JIC_37' || stdB === 'JIC_37') {
    if (normA === '08' || normB === '08' || normA === '04' || normB === '04') {
      angleWarning = 'Confirm 37° JIC cone with angle gauge — 3/4-16 UNF (-08) and 7/16-20 (-04) share identical threads with SAE 45° refrigeration/brass flare.';
    }
  }

  // CASE 0: Critical Non-Interchangeable Look-Alike Pair (e.g. NPT vs BSPP, Code 61 vs Code 62)
  if (lookalikeWarning && stdA !== stdB) {
    if (normA === normB) {
      const convAdapter = findConversionAdapter(stdA, genderA, stdB, genderB, normA, ctx);
      return applyPressureGate(
        {
          solutionType: 'ADAPTER_CHAIN',
          verdict: 'AMBER',
          headline: 'Conversion Adapter Required (Never Direct Thread)',
          summaryExplanation: lookalikeWarning,
          leakPointsCount: 2,
          maxPressureBar: convAdapter.ratedPressureBar,
          pressureSufficient: convAdapter.ratedPressureBar >= requiredPressureBar,
          lookalikeWarning,
          sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
          components: [convAdapter],
          assemblySteps: [
            `1. DO NOT thread ${formatStandardName(stdA)} directly onto ${formatStandardName(stdB)}.`,
            `2. Install conversion adapter ${convAdapter.partNumber} (${convAdapter.sideAConnection} × ${convAdapter.sideBConnection}).`,
            `3. Check seal: ${convAdapter.sealNote}.`,
            `4. Tighten both connections with a backup wrench.`,
          ],
        },
        requiredPressureBar
      );
    }

    // Different sizes + look-alike pair: evaluate 1-piece jump-conversion + all valid 2-piece orders/bridge genders
    const lookalikeCandidates: CandidateChainSpec[] = [];
    const jumpSingle = findJumpFittingInInventory(normA, normB, stdA, stdB, ctx, genderA, genderB);
    if (jumpSingle) {
      lookalikeCandidates.push({
        components: [jumpSingle],
        solutionType: 'ADAPTER_CHAIN',
        headline: 'Conversion Adapter Required (Never Direct Thread)',
        summaryExplanation: lookalikeWarning,
        assemblySteps: [
          `1. DO NOT thread ${formatStandardName(stdA)} directly onto ${formatStandardName(stdB)}.`,
          `2. Install jump conversion adapter ${jumpSingle.partNumber} (${jumpSingle.sideAConnection} × ${jumpSingle.sideBConnection}).`,
          `3. Check seal: ${jumpSingle.sealNote}.`,
          `4. Tighten both connections with a backup wrench.`,
        ],
      });
    }

    for (const midG of ['MALE', 'FEMALE'] as const) {
      const compsA = buildTwoPieceOrderAChain(normSideA, normSideB, midG, ctx);
      lookalikeCandidates.push({
        components: compsA,
        solutionType: 'ADAPTER_CHAIN',
        headline: 'Conversion Adapter Required (Never Direct Thread)',
        summaryExplanation: lookalikeWarning,
        assemblySteps: [
          `1. STOP: Never thread ${formatStandardName(stdA)} directly into ${formatStandardName(stdB)}.`,
          `2. Step size from -${normA} to -${normB} using ${compsA[0].partNumber} (${compsA[0].sideAConnection} × ${compsA[0].sideBConnection}).`,
          `3. Install conversion adapter ${compsA[1].partNumber} to bridge ${formatStandardName(stdA)} to ${formatStandardName(stdB)}.`,
          `4. Apply proper seal method (${compsA[1].sealNote}) and tighten with backup wrench.`,
        ],
      });

      const compsB = buildTwoPieceOrderBChain(normSideA, normSideB, midG, ctx);
      lookalikeCandidates.push({
        components: compsB,
        solutionType: 'ADAPTER_CHAIN',
        headline: 'Conversion Adapter Required (Never Direct Thread)',
        summaryExplanation: lookalikeWarning,
        assemblySteps: [
          `1. STOP: Never thread ${formatStandardName(stdA)} directly into ${formatStandardName(stdB)}.`,
          `2. Convert ${formatStandardName(stdA)} to ${formatStandardName(stdB)} at -${normA} using ${compsB[0].partNumber}.`,
          `3. Step size from -${normA} to -${normB} on ${formatStandardName(stdB)} using ${compsB[1].partNumber}.`,
          `4. Apply proper seal method (${compsB[0].sealNote}) and tighten with backup wrench.`,
        ],
      });
    }

    const evaluated = lookalikeCandidates
      .map((c) => evaluateCandidateChain(normSideA, normSideB, c, ctx, requiredPressureBar))
      .sort(compareEvaluatedCandidates);
    const best = evaluated[0];
    if (!best) {
      const convFallback = findConversionAdapter(stdA, genderA, stdB, genderB, normA, ctx);
      return applyPressureGate(
        {
          solutionType: 'ADAPTER_CHAIN',
          verdict: 'AMBER',
          headline: 'Conversion Adapter Required (Never Direct Thread)',
          summaryExplanation: lookalikeWarning,
          leakPointsCount: 2,
          maxPressureBar: convFallback.ratedPressureBar || 310,
          pressureSufficient: (convFallback.ratedPressureBar || 310) >= requiredPressureBar,
          lookalikeWarning,
          sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
          components: [convFallback],
          assemblySteps: [
            `1. DO NOT thread ${formatStandardName(stdA)} directly onto ${formatStandardName(stdB)}.`,
            `2. Install conversion adapter ${convFallback.partNumber} (${convFallback.sideAConnection} × ${convFallback.sideBConnection}).`,
          ],
        },
        requiredPressureBar
      );
    }
    const maxBar = Math.min(...best.candidate.components.map((c) => c.ratedPressureBar || 310));
    const midAltDash = pickIntermediateDash(normA, normB);
    const multiStepAlt = midAltDash ? buildThreePieceStagedAlternative(normSideA, normSideB, midAltDash, ctx) : undefined;

    return applyPressureGate(
      {
        solutionType: 'ADAPTER_CHAIN',
        verdict: 'AMBER',
        headline: best.candidate.headline,
        summaryExplanation: best.candidate.summaryExplanation,
        leakPointsCount: best.candidate.components.length + 1,
        maxPressureBar: maxBar,
        pressureSufficient: maxBar >= requiredPressureBar,
        lookalikeWarning,
        sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
        components: best.candidate.components,
        assemblySteps: best.candidate.assemblySteps || [],
        alternatives: multiStepAlt ? [multiStepAlt] : undefined,
      },
      requiredPressureBar
    );
  }

  // CASE 1: Direct Mate (Same standard, same size, opposite genders or matching flange heads)
  const isFlangeMate = genderA === 'FLANGE_HEAD' && genderB === 'FLANGE_HEAD';
  if (stdA === stdB && normA === normB && (genderA !== genderB || isFlangeMate)) {
    const prof = lookupThreadProfile(stdA, `-${normA}`);
    const rated =
      stdA === 'SAE_FLANGE_62'
        ? 420
        : stdA === 'SAE_FLANGE_61'
          ? 210
          : prof?.maxRecommendedBar || 350;

    return applyPressureGate(
      {
        solutionType: 'DIRECT_MATE',
        verdict: 'GREEN',
        headline: isFlangeMate
          ? `Direct Flange Mate (Add Split Flange Clamp + O-Ring -${normA})`
          : 'Direct Mate (No Extra Fittings Required)',
        summaryExplanation: isFlangeMate
          ? `Both sides are ${formatStandardName(stdA)} -${normA} flange heads. Bolt directly with matched split flange halves, bolts, and new O-ring.`
          : `${formatGenderLabel(genderA)} ${formatStandardName(stdA)} -${normA} mates directly with ${formatGenderLabel(genderB)} ${formatStandardName(stdB)} -${normB}. Zero intermediate adapters needed.`,
        leakPointsCount: isFlangeMate ? 1 : 0,
        maxPressureBar: rated,
        pressureSufficient: rated >= requiredPressureBar,
        lookalikeWarning: angleWarning,
        sealGuidance: baseSealGuidance,
        components: [
          {
            id: `direct-${stdA.toLowerCase()}-${normA}`,
            role: isFlangeMate ? 'FLANGE_KIT' : 'DIRECT_MATE',
            name: isFlangeMate
              ? `${formatStandardName(stdA)} Split Flange Half Kit + O-Ring (-${normA})`
              : `Direct Mating Connection (${formatStandardName(stdA)} -${normA})`,
            partNumber: isFlangeMate ? `FLK-${stdA === 'SAE_FLANGE_62' ? '62' : '61'}-${normA}` : 'DIRECT-MATE',
            description: isFlangeMate
              ? `Code ${stdA === 'SAE_FLANGE_62' ? '62' : '61'} clamp halves, 4 bolts, washers & AS568 O-ring`
              : `Direct mechanical engagement between ${formatGenderLabel(genderA)} and ${formatGenderLabel(genderB)}`,
            sideAConnection: `${formatGenderLabel(genderA)} ${formatStandardName(stdA)} -${normA}`,
            sideBConnection: `${formatGenderLabel(genderB)} ${formatStandardName(stdB)} -${normB}`,
            sealNote: baseSealGuidance,
            ratedPressureBar: rated,
            inStock: true,
            stockStatusLabel: isFlangeMate ? 'Workshop Clamp Kit' : 'No Additional Part Needed',
            qtyOnHand: null,
            warehouseBin: isFlangeMate ? 'Flange Bin' : 'Direct Connection',
            sourceDoc: 'Standard Mating Engagement',
            geometry: 'Straight',
            sideASpec: needA,
            sideBSpec: needB,
          },
        ],
        assemblySteps: isFlangeMate
          ? [
              `1. Clean flange face groove and seat a new lubricated O-ring.`,
              `2. Position Code ${stdA === 'SAE_FLANGE_62' ? '62 (heavy)' : '61 (standard)'} split flange halves over shoulder.`,
              `3. Hand-tighten all 4 bolts evenly, then torque in a cross-pattern so gap remains equal.`,
            ]
          : [
              `1. Inspect ${formatStandardName(stdA)} threads and sealing seat for burrs or galling.`,
              `2. ${baseSealGuidance}`,
              `3. Thread together by hand until finger-tight, then tighten using Flats From Finger Tight (FFFT) or backup wrench.`,
            ],
      },
      requiredPressureBar
    );
  }

  // CASE 2: Same Standard & Different Dash Sizes (Jump Size vs Socket Reducer)
  if (stdA === stdB && normA !== normB) {
    const jumpFitting = findJumpFittingInInventory(normA, normB, stdA, stdB, ctx, genderA, genderB);
    if (jumpFitting) {
      const rated = jumpFitting.ratedPressureBar || 345;
      const isRed = jumpFitting.role === 'SOCKET_REDUCER';
      const altMidGender: 'MALE' | 'FEMALE' = needB.gender === 'MALE' ? 'FEMALE' : 'MALE';
      const fallbackRed = findSocketReducer(
        normSideA,
        { standard: stdA, dashSize: normB, gender: oppositeGender(altMidGender) },
        ctx
      );
      const fallbackNip = findGenderChanger(
        stdA,
        normB,
        needB.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
        ctx
      );

      return applyPressureGate(
        {
          solutionType: isRed ? 'SOCKET_REDUCER_CHAIN' : 'JUMP_FITTING',
          verdict: 'GREEN',
          headline: isRed
            ? `Use Socket Reducer (-${normA} to -${normB})`
            : `Use 1× Jump-Size Fitting (-${normA} × -${normB})`,
          summaryExplanation: isRed
            ? `Step down cleanly using socket reducer ${jumpFitting.partNumber} from -${largeDash(normA, normB)} to -${smallDash(normA, normB)}.`
            : `Single jump-size adapter connects -${normA} to -${normB} in 1 piece, eliminating extra couplings and keeping leak points to just 1.`,
          leakPointsCount: isRed ? 2 : 1,
          maxPressureBar: rated,
          pressureSufficient: rated >= requiredPressureBar,
          lookalikeWarning: angleWarning,
          sealGuidance: baseSealGuidance,
          components: [jumpFitting],
          assemblySteps: isRed
            ? [
                `1. Select ${jumpFitting.partNumber} (${jumpFitting.stockStatusLabel}).`,
                `2. Thread -${normA} end cleanly into Side A and -${normB} end into Side B.`,
                `3. Tighten both connections with a backup wrench.`,
              ]
            : [
                `1. Pull jump fitting ${jumpFitting.partNumber} (${jumpFitting.stockStatusLabel}).`,
                `2. Verify ends: -${normA} mates Side A (${formatGenderLabel(genderA)}) and -${normB} mates Side B (${formatGenderLabel(genderB)}).`,
                `3. ${baseSealGuidance}`,
                `4. Tighten both sides cleanly with a backup wrench on the hex body.`,
              ],
          alternatives: isRed
            ? undefined
            : [
                {
                  title: '2-Piece Reducer + Union Alternative',
                  description: 'Use a socket reducer bushing + union nipple if single-piece jump fitting is unavailable on shelf.',
                  components: [fallbackRed, fallbackNip],
                  leakPointsCount: 3,
                },
              ],
        },
        requiredPressureBar
      );
    }

    const reducer = findSocketReducer(normSideA, normSideB, ctx);
    const rated = reducer.ratedPressureBar || 310;
    return applyPressureGate(
      {
        solutionType: 'SOCKET_REDUCER_CHAIN',
        verdict: 'GREEN',
        headline: `Use Socket Reducer (-${normA} to -${normB})`,
        summaryExplanation: `Join -${normA} and -${normB} with a ${reducer.sideAConnection} × ${reducer.sideBConnection} reducer bushing.`,
        leakPointsCount: 2,
        maxPressureBar: rated,
        pressureSufficient: rated >= requiredPressureBar,
        lookalikeWarning: angleWarning,
        sealGuidance: baseSealGuidance,
        components: [reducer],
        assemblySteps: [
          `1. Inspect both ports/fittings and verify mating genders: ${reducer.sideAConnection} × ${reducer.sideBConnection}.`,
          `2. ${reducer.sealNote}`,
          `3. Seat the Side A (-${normA}) end first, then connect Side B (-${normB}) using a counter-wrench.`,
        ],
      },
      requiredPressureBar
    );
  }

  // CASE 3: Same Standard & Same Dash Size, Gender Conflict (Male-to-Male or Female-to-Female)
  if (stdA === stdB && normA === normB && genderA === genderB && genderA !== 'FLANGE_HEAD') {
    const changer = findGenderChanger(stdA, normA, genderA === 'MALE' ? 'FEMALE' : 'MALE', ctx);
    const rated = changer.ratedPressureBar || 345;
    return applyPressureGate(
      {
        solutionType: 'GENDER_CHANGER',
        verdict: 'GREEN',
        headline:
          stdA === 'GREASE_NIPPLE' && genderA === 'MALE'
            ? `Use Female Socket (${changer.partNumber})`
            : genderA === 'MALE'
              ? 'Use Female-to-Female Swivel Union'
              : 'Use Male Hex Nipple',
        summaryExplanation: `Both sides are ${formatGenderLabel(genderA)} ${formatStandardName(stdA)} -${normA}. Bridge them cleanly with 1× ${changer.name}.`,
        leakPointsCount: 2,
        maxPressureBar: rated,
        pressureSufficient: rated >= requiredPressureBar,
        lookalikeWarning: angleWarning,
        sealGuidance: baseSealGuidance,
        components: [changer],
        assemblySteps: [
          `1. Pull ${changer.partNumber} (${changer.stockStatusLabel}).`,
          `2. ${changer.sealNote}`,
          `3. Thread onto Side A first, align Side B, and torque with a backup wrench on the center hex.`,
        ],
      },
      requiredPressureBar
    );
  }

  // CASE 4: Different Standards & Same Dash Size (Conversion Adapter or Grease Socket Chain)
  if (stdA !== stdB && normA === normB) {
    const conv = findConversionAdapter(stdA, genderA, stdB, genderB, normA, ctx);
    const candidates: CandidateChainSpec[] = [
      {
        components: [conv],
        solutionType: 'ADAPTER_CHAIN',
        headline: `Use ${formatStandardName(stdA)} to ${formatStandardName(stdB)} Adapter (-${normA})`,
        summaryExplanation: `Single conversion adapter bridges ${formatStandardName(stdA)} ${formatGenderLabel(genderA)} to ${formatStandardName(stdB)} ${formatGenderLabel(genderB)} at -${normA}.`,
        assemblySteps: [
          `1. Pull ${conv.partNumber} (${conv.stockStatusLabel}) — verify ${conv.sideAConnection} × ${conv.sideBConnection}.`,
          `2. ${conv.sealNote}`,
          `3. Install into Side A first (especially O-ring boss or bonded seal side), then connect Side B.`,
        ],
      },
    ];

    // If connecting an existing male GREASE_NIPPLE to another hydraulic standard (e.g. JIC_37, SAE_ORFS),
    // prefer real Nipple Shop female socket + BSP-to-target adapter candidates when available for that dash size.
    if (
      (stdA === 'GREASE_NIPPLE' && genderA === 'MALE' && stdB !== 'BSPP' && stdB !== 'BSPT' && stdB !== 'NPT') ||
      (stdB === 'GREASE_NIPPLE' && genderB === 'MALE' && stdA !== 'BSPP' && stdA !== 'BSPT' && stdA !== 'NPT')
    ) {
      const greaseCandidates = buildGreaseNippleCandidates(normSideA, normSideB, ctx);
      if (greaseCandidates.length > 0) {
        candidates.length = 0;
        candidates.push(...greaseCandidates);
      }
    }

    // If single adapter is synthetic, see if a verified DB adapter + gender changer 2-piece option exists as an alternative
    const alternatives: FittingCombinationSolution['alternatives'] = [];
    if (!isVerifiedCatalogSource(conv.sourceDoc)) {
      const dbAlt =
        findManufacturerDbMatch(
          needA,
          { ...needB, gender: needB.gender === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(needB.gender) },
          ctx,
          ['ADAPTER', 'REDUCER'],
          'ADAPTER'
        );
      if (dbAlt && needB.gender !== 'FLANGE_HEAD') {
        const gc = findGenderChanger(stdB, normB, needB.gender, ctx);
        alternatives.push({
          title: `2-Piece Using Verified ${dbAlt.partNumber} + Union`,
          description: `Uses verified ${dbAlt.partNumber} adapter paired with a ${formatStandardName(stdB)} ${gc.role === 'GENDER_CHANGER' ? 'gender changer' : 'union'}.`,
          components: [dbAlt, gc],
          leakPointsCount: 3,
        });
      }
    }

    const evaluated = candidates
      .map((c) => evaluateCandidateChain(normSideA, normSideB, c, ctx, requiredPressureBar))
      .sort(compareEvaluatedCandidates);
    const best = evaluated[0];
    if (!best) {
      const rated = conv.ratedPressureBar || 310;
      return applyPressureGate(
        {
          solutionType: 'ADAPTER_CHAIN',
          verdict: 'GREEN',
          headline: `Use ${formatStandardName(stdA)} to ${formatStandardName(stdB)} Adapter (-${normA})`,
          summaryExplanation: `Single conversion adapter bridges ${formatStandardName(stdA)} ${formatGenderLabel(genderA)} to ${formatStandardName(stdB)} ${formatGenderLabel(genderB)} at -${normA}.`,
          leakPointsCount: 2,
          maxPressureBar: rated,
          pressureSufficient: rated >= requiredPressureBar,
          lookalikeWarning: angleWarning,
          sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
          components: [conv],
          assemblySteps: [
            `1. Pull ${conv.partNumber} (${conv.stockStatusLabel}) — verify ${conv.sideAConnection} × ${conv.sideBConnection}.`,
            `2. ${conv.sealNote}`,
            `3. Tighten cleanly with a backup wrench.`,
          ],
          alternatives: alternatives.length > 0 ? alternatives : undefined,
        },
        requiredPressureBar
      );
    }
    const maxBar = Math.min(...best.candidate.components.map((c) => c.ratedPressureBar || 310));

    for (const ev of evaluated.slice(1, 3)) {
      const key = dedupeCandidateKey(ev.candidate.components);
      if (key !== dedupeCandidateKey(best.candidate.components)) {
        alternatives.push({
          title: ev.candidate.headline,
          description: ev.candidate.summaryExplanation,
          components: ev.candidate.components,
          leakPointsCount: ev.candidate.components.length + 1,
        });
      }
    }

    return applyPressureGate(
      {
        solutionType: best.candidate.solutionType,
        verdict: 'GREEN',
        headline: best.candidate.headline,
        summaryExplanation: best.candidate.summaryExplanation,
        leakPointsCount: best.candidate.components.length + 1,
        maxPressureBar: maxBar,
        pressureSufficient: maxBar >= requiredPressureBar,
        lookalikeWarning: angleWarning,
        sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
        components: best.candidate.components,
        assemblySteps: best.candidate.assemblySteps || [
          `1. Pull ${best.candidate.components.map((c) => c.partNumber).join(' + ')}.`,
          `2. Inspect mating threads and seals on both ends.`,
          `3. Tighten cleanly with a backup wrench.`,
        ],
        alternatives: alternatives.length > 0 ? alternatives : undefined,
      },
      requiredPressureBar
    );
  }

  // CASE 5: Different Standards AND Different Dash Sizes (e.g. BSPP -16 to JIC -12, NPT -24 to JIC -08, Grease Nipple to JIC)
  const candidates: CandidateChainSpec[] = [];

  const jumpMulti = findJumpFittingInInventory(normA, normB, stdA, stdB, ctx, genderA, genderB);
  if (jumpMulti) {
    candidates.push({
      components: [jumpMulti],
      solutionType: 'JUMP_FITTING',
      headline: `Use Jump Conversion Adapter (-${normA} ${formatStandardName(stdA)} × -${normB} ${formatStandardName(stdB)})`,
      summaryExplanation: `Single jump-conversion adapter solves both the thread standard change and dash-size step in 1 fitting.`,
      assemblySteps: [
        `1. Pull ${jumpMulti.partNumber} (${jumpMulti.stockStatusLabel}).`,
        `2. ${jumpMulti.sealNote}`,
        `3. Thread -${normA} end to Side A and -${normB} end to Side B; tighten with backup wrench.`,
      ],
    });
  }

  // Grease nipple socket-bridge options (1-piece reducing socket, 2-piece socket+adapter, 3-piece real NippleShop+Hazmat)
  const greaseCandidates = buildGreaseNippleCandidates(normSideA, normSideB, ctx);
  candidates.push(...greaseCandidates);

  // If neither side is a male grease nipple requiring a BSP female socket first, generate all 4 valid 2-piece combinations:
  if (greaseCandidates.length === 0 || jumpMulti) {
    for (const midG of ['MALE', 'FEMALE'] as const) {
      const compsA = buildTwoPieceOrderAChain(normSideA, normSideB, midG, ctx);
      candidates.push({
        components: compsA,
        solutionType: 'SOCKET_REDUCER_CHAIN',
        headline: `Use Socket Reducer (-${normA} to -${normB}) + Conversion Adapter`,
        summaryExplanation: `Step 1 reduces -${normA} to -${normB} on ${formatStandardName(stdA)}. Step 2 converts ${formatStandardName(stdA)} to ${formatStandardName(stdB)} at -${normB}.`,
        assemblySteps: [
          `1. Thread reducer ${compsA[0].partNumber} (${compsA[0].sideAConnection} × ${compsA[0].sideBConnection}) onto Side A.`,
          `2. Attach conversion adapter ${compsA[1].partNumber} (${compsA[1].sideAConnection} × ${compsA[1].sideBConnection}).`,
          `3. Connect Side B and tighten every joint using a backup wrench to avoid over-torquing upstream threads.`,
        ],
      });

      const compsB = buildTwoPieceOrderBChain(normSideA, normSideB, midG, ctx);
      candidates.push({
        components: compsB,
        solutionType: 'ADAPTER_CHAIN',
        headline: `Use Conversion Adapter (-${normA}) + ${formatStandardName(stdB)} Reducer (-${normA} to -${normB})`,
        summaryExplanation: `Step 1 converts ${formatStandardName(stdA)} to ${formatStandardName(stdB)} at -${normA}. Step 2 steps -${normA} to -${normB} on ${formatStandardName(stdB)}.`,
        assemblySteps: [
          `1. Attach conversion adapter ${compsB[0].partNumber} (${compsB[0].sideAConnection} × ${compsB[0].sideBConnection}) to Side A.`,
          `2. Connect reducer ${compsB[1].partNumber} (${compsB[1].sideAConnection} × ${compsB[1].sideBConnection}).`,
          `3. Connect Side B and tighten every joint using a backup wrench.`,
        ],
      });
    }
  }

  const evaluated = candidates
    .map((c) => evaluateCandidateChain(normSideA, normSideB, c, ctx, requiredPressureBar))
    .sort(compareEvaluatedCandidates);

  const best = evaluated[0];
  if (!best) {
    const fallbackChain = buildTwoPieceOrderAChain(normSideA, normSideB, 'FEMALE', ctx);
    const fallbackMaxBar = Math.min(...fallbackChain.map((c) => c.ratedPressureBar || 310));
    return applyPressureGate(
      {
        solutionType: 'ADAPTER_CHAIN',
        verdict: 'GREEN',
        headline: `Use Reducer (-${normA} to -${normB}) + Conversion Adapter`,
        summaryExplanation: `Bridges ${formatStandardName(stdA)} -${normA} to ${formatStandardName(stdB)} -${normB} in 2 verified steps.`,
        leakPointsCount: fallbackChain.length + 1,
        maxPressureBar: fallbackMaxBar,
        pressureSufficient: fallbackMaxBar >= requiredPressureBar,
        lookalikeWarning: angleWarning,
        sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
        components: fallbackChain,
        assemblySteps: [
          `1. Connect ${fallbackChain[0].partNumber} (${fallbackChain[0].sideAConnection} × ${fallbackChain[0].sideBConnection}) onto Side A.`,
          `2. Attach ${fallbackChain[1].partNumber} (${fallbackChain[1].sideAConnection} × ${fallbackChain[1].sideBConnection}) to Side B.`,
          `3. Tighten both joints with a backup wrench.`,
        ],
      },
      requiredPressureBar
    );
  }
  const bestComps = best.candidate.components;
  const rated = Math.min(...bestComps.map((c) => c.ratedPressureBar || 310));
  const midAltDash = pickIntermediateDash(normA, normB);
  const multiStepAlt =
    bestComps.length >= 2 && midAltDash && stdA !== 'GREASE_NIPPLE' && stdB !== 'GREASE_NIPPLE'
      ? buildThreePieceStagedAlternative(normSideA, normSideB, midAltDash, ctx)
      : undefined;

  const alternatives: FittingCombinationSolution['alternatives'] = [];
  if (multiStepAlt) alternatives.push(multiStepAlt);

  const bestKey = dedupeCandidateKey(bestComps);
  const seenKeys = new Set<string>([bestKey]);
  for (const ev of evaluated.slice(1)) {
    if (ev.redJoints > 0) continue;
    const key = dedupeCandidateKey(ev.candidate.components);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    alternatives.push({
      title: ev.candidate.headline,
      description: ev.candidate.summaryExplanation,
      components: ev.candidate.components,
      leakPointsCount: ev.leakPointsCount,
    });
    if (alternatives.length >= 3) break;
  }

  return applyPressureGate(
    {
      solutionType: best.candidate.solutionType,
      verdict: 'GREEN',
      headline: best.candidate.headline,
      summaryExplanation: best.candidate.summaryExplanation,
      leakPointsCount: best.leakPointsCount,
      maxPressureBar: rated,
      pressureSufficient: rated >= requiredPressureBar,
      lookalikeWarning: angleWarning,
      sealGuidance: `${baseSealGuidance} ${getSealGuidanceForStandard(stdB, genderB)}`,
      components: bestComps,
      assemblySteps: best.candidate.assemblySteps || [],
      alternatives: alternatives.length > 0 ? alternatives : undefined,
    },
    requiredPressureBar
  );
}

const STANDARD_DASH_LADDER = [4, 6, 8, 10, 12, 16, 20, 24, 32];

function pickIntermediateDash(dashA: string, dashB: string): string | null {
  const a = parseInt(cleanDash(dashA), 10);
  const b = parseInt(cleanDash(dashB), 10);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const candidates = STANDARD_DASH_LADDER.filter((d) => d > lo && d < hi);
  if (candidates.length < 1) return null;
  const target = (lo + hi) / 2;
  candidates.sort((x, y) => Math.abs(x - target) - Math.abs(y - target));
  return cleanDash(String(candidates[0]));
}

function buildThreePieceStagedAlternative(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  midDash: string,
  ctx: DesignerInventoryContext
) {
  const normA = cleanDash(sideA.dashSize);
  const normB = cleanDash(sideB.dashSize);
  const genderA = normalizeEndGender(sideA.standard, sideA.gender);
  const genderB = normalizeEndGender(sideB.standard, sideB.gender);
  const midA = createConnectingFitting(
    { standard: sideA.standard, dashSize: normA, gender: genderA === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(genderA) },
    { standard: sideA.standard, dashSize: midDash, gender: 'MALE' },
    ctx,
    { labelHint: 'Stage 1 Reducer' }
  );
  const midB = createConnectingFitting(
    { standard: sideA.standard, dashSize: midDash, gender: 'FEMALE' },
    { standard: sideA.standard, dashSize: normB, gender: 'MALE' },
    ctx,
    { labelHint: 'Stage 2 Reducer' }
  );
  const finalConv = createConnectingFitting(
    { standard: sideA.standard, dashSize: normB, gender: 'FEMALE' },
    { standard: sideB.standard, dashSize: normB, gender: genderB === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(genderB) },
    ctx,
    { labelHint: 'Conversion Adapter' }
  );

  return {
    title: `3-Piece Staged Chain (-${normA} → -${midDash} → -${normB} ${sideB.standard.replace(/_/g, ' ')})`,
    description: `When a single jump reducer isn't on the shelf, step down via -${midDash} first, then convert thread standard at -${normB}.`,
    components: [midA, midB, finalConv],
    leakPointsCount: 4,
  };
}

let customFittingSeq = 1;

/**
 * Builds a stocked/rated connecting fitting item connecting endA to endB with optional angle/part override.
 */
export function createConnectingFitting(
  endA: FittingSideSpec,
  endB: FittingSideSpec,
  ctx: DesignerInventoryContext,
  options?: {
    id?: string;
    partNumber?: string;
    geometry?: ComponentGeometryAngle;
    role?: FittingComponentItem['role'];
    labelHint?: string;
  }
): FittingComponentItem {
  const normA = cleanDash(endA.dashSize);
  const normB = cleanDash(endB.dashSize);
  const stdA = endA.standard;
  const stdB = endB.standard;
  const genderA = stdA === 'SAE_FLANGE_61' || stdA === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : endA.gender;
  const genderB = stdB === 'SAE_FLANGE_61' || stdB === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : endB.gender;
  const geometry: ComponentGeometryAngle = options?.geometry || 'Straight';

  const normalizedA: FittingSideSpec = { standard: stdA, dashSize: normA, gender: genderA, geometry, rotated180: endA.rotated180 };
  const normalizedB: FittingSideSpec = { standard: stdB, dashSize: normB, gender: genderB, geometry, rotated180: endB.rotated180 };

  // Infer role if not supplied
  let role: FittingComponentItem['role'] = options?.role || 'ADAPTER';
  if (!options?.role) {
    if (stdA === 'SAE_FLANGE_61' && stdB === 'SAE_FLANGE_61' && normA === normB) {
      role = 'FLANGE_KIT';
    } else if (stdA === 'SAE_FLANGE_62' && stdB === 'SAE_FLANGE_62' && normA === normB) {
      role = 'FLANGE_KIT';
    } else if (geometry === '45°' || geometry === '90°') {
      role = 'ELBOW';
    } else if (geometry === 'Bulkhead') {
      role = 'BULKHEAD';
    } else if (stdA === stdB && normA !== normB) {
      role = 'SOCKET_REDUCER';
    } else if (stdA === stdB && normA === normB && genderA === genderB) {
      role = 'GENDER_CHANGER';
    } else if (stdA === stdB && normA === normB && genderA !== genderB) {
      role = 'UNION';
    } else {
      role = 'ADAPTER';
    }
  }

  // Try manufacturer database match for straight fittings
  const dbMatch =
    geometry === 'Straight'
      ? MANUFACTURER_FITTING_DATABASE.find((f) => {
          const secStd = f.secondaryThreadStandard || f.threadStandard;
          const d1 = cleanDash(f.dashSize);
          const d2 = cleanDash(f.secondaryDashSize || f.dashSize);
          return (
            (f.threadStandard === stdA && secStd === stdB && d1 === normA && d2 === normB) ||
            (f.threadStandard === stdB && secStd === stdA && d1 === normB && d2 === normA)
          );
        })
      : undefined;

  const involvesGrease = stdA === 'GREASE_NIPPLE' || stdB === 'GREASE_NIPPLE';
  const greaseSpec = involvesGrease
    ? findGreaseNippleForSpec(stdA === 'GREASE_NIPPLE' ? normA : normB, geometry)
    : undefined;
  const greasePrimaryCode = greaseSpec?.nippleShopCode || greaseSpec?.umetaSteel;

  const angleSuffix = geometry === '90°' ? '-90' : geometry === '45°' ? '-45' : geometry === 'Bulkhead' ? '-BH' : '';
  const defaultCode =
    greasePrimaryCode
      ? greasePrimaryCode
      : role === 'FLANGE_KIT'
        ? `FLK-${stdA === 'SAE_FLANGE_62' ? '62' : '61'}-${normA}${angleSuffix}`
        : role === 'SOCKET_REDUCER'
          ? `RED-${normA}${normB}-${stdA.substring(0, 3)}${angleSuffix}`
          : role === 'GENDER_CHANGER'
            ? `${genderA === 'MALE' ? 'NIP' : 'UNN'}-${normA}${stdA.substring(0, 3)}${angleSuffix}`
            : role === 'ELBOW'
              ? `ELB${geometry === '45°' ? '45' : '90'}-${stdA.substring(0, 3)}${normA}-${stdB.substring(0, 3)}${normB}`
              : role === 'BULKHEAD'
                ? `BH-${stdA.substring(0, 3)}${normA}-${stdB.substring(0, 3)}${normB}`
                : `ADP-${stdA.substring(0, 3)}${normA}-${stdB.substring(0, 3)}${normB}${angleSuffix}`;

  const chosenPart = (options?.partNumber || '').trim() || dbMatch?.partNumber || defaultCode;
  const stockCandidates = greaseSpec
    ? [chosenPart, greaseSpec.nippleShopCode || '', greaseSpec.umetaSteel || '', greaseSpec.nippleShopSsCode || '']
    : [chosenPart, dbMatch?.partNumber || ''];
  const stockCheck = lookupRealStockStatus(stockCandidates, ctx);

  const profA = lookupThreadProfile(stdA, `-${normA}`);
  const profB = lookupThreadProfile(stdB, `-${normB}`);
  const ratedA = stdA === 'SAE_FLANGE_62' ? 420 : stdA === 'SAE_FLANGE_61' ? 210 : profA?.maxRecommendedBar || 310;
  const ratedB = stdB === 'SAE_FLANGE_62' ? 420 : stdB === 'SAE_FLANGE_61' ? 210 : profB?.maxRecommendedBar || 310;
  const ratedBar = dbMatch?.maxWorkingPressureBar || Math.min(ratedA, ratedB);

  const geoLabel = geometry === 'Straight' ? '' : `${geometry} `;
  const namePrefix = options?.labelHint ? `${options.labelHint}: ` : '';
  const name =
    greaseSpec && !options?.partNumber
      ? `${namePrefix}${greaseSpec.series} Grease Nipple (${greaseSpec.threadOrShank}, ${greaseSpec.angle})`
      : dbMatch?.description && !options?.partNumber
        ? `${namePrefix}${dbMatch.description}`
        : `${namePrefix}${geoLabel}${formatStandardName(stdA)} -${normA} ${formatGenderLabel(genderA)} × ${formatStandardName(stdB)} -${normB} ${formatGenderLabel(genderB)}`;

  const sealNote =
    stdA === stdB
      ? getSealGuidanceForStandard(stdA, genderA)
      : `${getSealGuidanceForStandard(stdA, genderA)} | ${getSealGuidanceForStandard(stdB, genderB)}`;

  return {
    id: options?.id || `chain-part-${Date.now()}-${customFittingSeq++}`,
    role,
    name,
    partNumber: stockCheck.inStock && stockCheck.hazmatCode && !options?.partNumber ? stockCheck.hazmatCode : chosenPart,
    hazmatCode: stockCheck.hazmatCode,
    supplierCode: greaseSpec ? (greaseSpec.umetaSteel || greaseSpec.nippleShopCode) : undefined,
    description:
      greaseSpec && !options?.partNumber
        ? greaseSpec.description
        : `${profA?.threadDesignation || `-${normA}`} ${formatGenderLabel(genderA)} × ${profB?.threadDesignation || `-${normB}`} ${formatGenderLabel(genderB)}${geometry !== 'Straight' ? ` (${geometry})` : ''}`,
    sideAConnection: `${formatStandardName(stdA)} -${normA} ${formatGenderLabel(genderA)}`,
    sideBConnection: `${formatStandardName(stdB)} -${normB} ${formatGenderLabel(genderB)}`,
    sealNote,
    ratedPressureBar: ratedBar,
    inStock: stockCheck.inStock,
    stockStatusLabel: stockCheck.statusLabel,
    qtyOnHand: stockCheck.qtyOnHand,
    warehouseBin: stockCheck.bin,
    sourceDoc: greaseSpec?.source || dbMatch?.sourceReference || 'Custom Multi-Fitting Chain Builder (Verify Stock/Catalogue)',
    geometry,
    sideASpec: normalizedA,
    sideBSpec: normalizedB,
  };
}

/**
 * Infers structured FittingSideSpec ends for any FittingComponentItem so auto-solved chains can be loaded into the custom chain editor.
 */
export function inferFittingComponentSpecs(
  comp: FittingComponentItem,
  fallbackA: FittingSideSpec,
  fallbackB: FittingSideSpec
): { sideASpec: FittingSideSpec; sideBSpec: FittingSideSpec } {
  if (comp.sideASpec && comp.sideBSpec) {
    return { sideASpec: comp.sideASpec, sideBSpec: comp.sideBSpec };
  }
  const parseEnd = (txt: string, fb: FittingSideSpec): FittingSideSpec => {
    const upper = (txt || '').toUpperCase();
    let standard = fb.standard;
    if (upper.includes('CODE 62') || upper.includes('FLANGE 62')) standard = 'SAE_FLANGE_62';
    else if (upper.includes('CODE 61') || upper.includes('FLANGE 61')) standard = 'SAE_FLANGE_61';
    else if (upper.includes('ORFS')) standard = 'SAE_ORFS';
    else if (upper.includes('ORB')) standard = 'SAE_ORB';
    else if (upper.includes('BSPP')) standard = 'BSPP';
    else if (upper.includes('BSPT')) standard = 'BSPT';
    else if (upper.includes('NPT')) standard = 'NPT';
    else if (upper.includes('JIC')) standard = 'JIC_37';
    else if (upper.includes('HEAVY') || upper.includes('DKOS')) standard = 'DIN_24_HEAVY';
    else if (upper.includes('LIGHT') || upper.includes('DKOL')) standard = 'DIN_24_LIGHT';
    else if (upper.includes('KOMATSU')) standard = 'KOMATSU_30';
    else if (upper.includes('GREASE') || upper.includes('NIPPLE') || upper.includes('71412')) standard = 'GREASE_NIPPLE';

    const dashMatch = upper.match(/-(\d{2})/);
    const dashSize = dashMatch ? dashMatch[1] : cleanDash(fb.dashSize);

    let gender: FittingSideSpec['gender'] = fb.gender;
    if (standard === 'SAE_FLANGE_61' || standard === 'SAE_FLANGE_62' || upper.includes('FLANGE')) {
      gender = 'FLANGE_HEAD';
    } else if (upper.includes('FEMALE')) {
      gender = 'FEMALE';
    } else if (upper.includes('MALE')) {
      gender = 'MALE';
    }
    return { standard, dashSize, gender, geometry: comp.geometry || 'Straight' };
  };

  return {
    sideASpec: parseEnd(comp.sideAConnection, {
      ...fallbackA,
      gender: fallbackA.gender === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(fallbackA.gender),
    }),
    sideBSpec: parseEnd(comp.sideBConnection, {
      ...fallbackB,
      gender: fallbackB.gender === 'FLANGE_HEAD' ? 'FLANGE_HEAD' : oppositeGender(fallbackB.gender),
    }),
  };
}

/**
 * Converts an auto-solved solution's connecting fittings into editable custom chain items.
 */
export function seedCustomChainFromSolution(
  solution: FittingCombinationSolution,
  sideA: FittingSideSpec,
  sideB: FittingSideSpec
): FittingComponentItem[] {
  const realParts = solution.components.filter((c) => c.role !== 'DIRECT_MATE');
  return realParts.map((comp, idx) => {
    const inferred = inferFittingComponentSpecs(comp, sideA, sideB);
    return {
      ...comp,
      id: `${comp.id}-custom-${idx + 1}`,
      geometry: comp.geometry || 'Straight',
      sideASpec: inferred.sideASpec,
      sideBSpec: inferred.sideBSpec,
    };
  });
}

function validateJointPair(
  left: FittingSideSpec,
  right: FittingSideSpec,
  jointIndex: number,
  fromLabel: string,
  toLabel: string
): ChainJointValidation {
  const normL = cleanDash(left.dashSize);
  const normR = cleanDash(right.dashSize);
  const gL = left.standard === 'SAE_FLANGE_61' || left.standard === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : left.gender;
  const gR = right.standard === 'SAE_FLANGE_61' || right.standard === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : right.gender;

  const pairKey = `${left.standard}|${right.standard}`;
  const lookalike = INCOMPATIBLE_LOOKALIKE_WARNINGS[pairKey];

  if (left.standard !== right.standard) {
    return {
      jointIndex,
      label: `J${jointIndex}`,
      fromLabel,
      toLabel,
      status: 'RED',
      message: lookalike
        ? lookalike
        : `Thread standard mismatch: ${formatStandardName(left.standard)} cannot thread directly onto ${formatStandardName(right.standard)}. Insert a conversion adapter.`,
      sealMethod: 'Incompatible standards',
    };
  }

  if (normL !== normR) {
    return {
      jointIndex,
      label: `J${jointIndex}`,
      fromLabel,
      toLabel,
      status: 'RED',
      message: `Size mismatch: -${normL} cannot mate directly with -${normR}. Insert a reducer or jump-size fitting.`,
      sealMethod: 'Incompatible dash sizes',
    };
  }

  const isFlange = gL === 'FLANGE_HEAD' && gR === 'FLANGE_HEAD';
  if (isFlange) {
    return {
      jointIndex,
      label: `J${jointIndex}`,
      fromLabel,
      toLabel,
      status: 'GREEN',
      message: `Matched ${formatStandardName(left.standard)} -${normL} flange heads (requires split clamp + O-ring).`,
      sealMethod: 'Split flange + O-ring',
    };
  }

  if (gL === gR) {
    return {
      jointIndex,
      label: `J${jointIndex}`,
      fromLabel,
      toLabel,
      status: 'RED',
      message: `Gender clash: both mating ends are ${formatGenderLabel(gL)} ${formatStandardName(left.standard)} -${normL}. Insert a ${gL === 'MALE' ? 'double-female swivel union' : 'double-male hex nipple'}.`,
      sealMethod: 'Requires gender changer',
    };
  }

  const sealMethod =
    left.standard === 'BSPP'
      ? 'Dowty bonded seal / 60° cone'
      : left.standard === 'NPT' || left.standard === 'BSPT'
        ? 'Taper sealant / paste'
        : left.standard === 'SAE_ORFS'
          ? 'Flat face O-ring'
          : left.standard === 'SAE_ORB'
            ? 'Boss O-ring'
            : left.standard === 'DIN_24_LIGHT' || left.standard === 'DIN_24_HEAVY'
              ? '24° cone + DKO O-ring'
              : left.standard === 'JIC_37'
                ? '37° flare cone (no tape)'
                : left.standard === 'GREASE_NIPPLE'
                  ? 'Taper lubrication thread / hydraulic coupler'
                  : '30° flare cone';

  const isWarnStandard =
    left.standard === 'JIC_37' && (normL === '04' || normL === '08');

  return {
    jointIndex,
    label: `J${jointIndex}`,
    fromLabel,
    toLabel,
    status: isWarnStandard ? 'AMBER' : 'GREEN',
    message: isWarnStandard
      ? `Valid mate — verify 37° JIC flare angle with gauge (shares thread with SAE 45°).`
      : `Valid mate: ${formatStandardName(left.standard)} -${normL} (${formatGenderLabel(gL)} ↔ ${formatGenderLabel(gR)}).`,
    sealMethod,
  };
}

/**
 * Evaluates a user-constructed chain of ANY length (0, 1, 2, 3, 4, 5+ fittings) between Side A and Side B.
 * Checks every single joint, detects look-alike/size/gender mismatches, computes leak points, pressure bottleneck,
 * and returns a full FittingCombinationSolution compatible with the entire workbench UI.
 */
export function evaluateCustomFittingChain(
  sideA: FittingSideSpec,
  sideB: FittingSideSpec,
  rawChain: FittingComponentItem[],
  ctx: DesignerInventoryContext,
  requiredPressureBar: number = 250
): CustomFittingChainEvaluation {
  const normSideA: FittingSideSpec = {
    ...sideA,
    dashSize: cleanDash(sideA.dashSize),
    gender: sideA.standard === 'SAE_FLANGE_61' || sideA.standard === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : sideA.gender,
  };
  const normSideB: FittingSideSpec = {
    ...sideB,
    dashSize: cleanDash(sideB.dashSize),
    gender: sideB.standard === 'SAE_FLANGE_61' || sideB.standard === 'SAE_FLANGE_62' ? 'FLANGE_HEAD' : sideB.gender,
  };

  if (rawChain.length === 0) {
    const directJoint = validateJointPair(normSideA, normSideB, 1, 'Side A', 'Side B');
    const profA = lookupThreadProfile(normSideA.standard, `-${normSideA.dashSize}`);
    const profB = lookupThreadProfile(normSideB.standard, `-${normSideB.dashSize}`);
    const maxBar = Math.min(
      normSideA.standard === 'SAE_FLANGE_62' ? 420 : normSideA.standard === 'SAE_FLANGE_61' ? 210 : profA?.maxRecommendedBar || 345,
      normSideB.standard === 'SAE_FLANGE_62' ? 420 : normSideB.standard === 'SAE_FLANGE_61' ? 210 : profB?.maxRecommendedBar || 345
    );
    const directSol = applyPressureGate(
      {
        solutionType: directJoint.status === 'RED' ? 'INCOMPATIBLE' : 'DIRECT_MATE',
        verdict: directJoint.status,
        headline:
          directJoint.status === 'RED'
            ? 'Direct Connection Mismatch — Add Connecting Fittings'
            : 'Direct Mate (0 Intermediate Fittings)',
        summaryExplanation: directJoint.message,
        leakPointsCount: 1,
        maxPressureBar: maxBar,
        pressureSufficient: maxBar >= requiredPressureBar,
        lookalikeWarning: INCOMPATIBLE_LOOKALIKE_WARNINGS[`${normSideA.standard}|${normSideB.standard}`],
        sealGuidance: getSealGuidanceForStandard(normSideA.standard, normSideA.gender),
        components: [],
        assemblySteps:
          directJoint.status === 'RED'
            ? ['1. Click "+ Add Fitting" or "Load Auto-Suggested Chain" to bridge Side A and Side B safely.']
            : ['1. Inspect threads & seats.', `2. ${directJoint.sealMethod}.`, '3. Torque cleanly with backup wrench.'],
      },
      requiredPressureBar
    );
    return { solution: directSol, joints: [directJoint], stepCount: 0 };
  }

  // Normalize every component's typed end specs & refresh stock status honestly
  const chain: FittingComponentItem[] = rawChain.map((comp) => {
    const inferred = inferFittingComponentSpecs(comp, normSideA, normSideB);
    const stockCheck = lookupRealStockStatus([comp.partNumber, comp.hazmatCode || ''], ctx);
    const hasStock = stockCheck.inStock || comp.inStock;
    return {
      ...comp,
      sideASpec: inferred.sideASpec,
      sideBSpec: inferred.sideBSpec,
      inStock: stockCheck.inStock ? true : hasStock && comp.sourceDoc === 'Hazmat Inventory Store',
      stockStatusLabel: stockCheck.inStock ? stockCheck.statusLabel : comp.stockStatusLabel,
      qtyOnHand: stockCheck.qtyOnHand ?? comp.qtyOnHand,
      warehouseBin: stockCheck.inStock ? stockCheck.bin : comp.warehouseBin,
    };
  });

  // Validate EVERY joint across the chain: SideA->F1, F1->F2, ..., Fn->SideB
  const joints: ChainJointValidation[] = [];
  joints.push(validateJointPair(normSideA, chain[0].sideASpec!, 1, 'Side A', `#1 ${chain[0].partNumber}`));
  for (let i = 0; i < chain.length - 1; i++) {
    joints.push(
      validateJointPair(
        chain[i].sideBSpec!,
        chain[i + 1].sideASpec!,
        i + 2,
        `#${i + 1} ${chain[i].partNumber}`,
        `#${i + 2} ${chain[i + 1].partNumber}`
      )
    );
  }
  joints.push(
    validateJointPair(
      chain[chain.length - 1].sideBSpec!,
      normSideB,
      chain.length + 1,
      `#${chain.length} ${chain[chain.length - 1].partNumber}`,
      'Side B'
    )
  );

  const redJoints = joints.filter((j) => j.status === 'RED');
  const amberJoints = joints.filter((j) => j.status === 'AMBER');

  // Pressure bottleneck = min rated pressure across all fittings + Side A + Side B
  const profA = lookupThreadProfile(normSideA.standard, `-${normSideA.dashSize}`);
  const profB = lookupThreadProfile(normSideB.standard, `-${normSideB.dashSize}`);
  const sideABar =
    normSideA.standard === 'SAE_FLANGE_62' ? 420 : normSideA.standard === 'SAE_FLANGE_61' ? 210 : profA?.maxRecommendedBar || 345;
  const sideBBar =
    normSideB.standard === 'SAE_FLANGE_62' ? 420 : normSideB.standard === 'SAE_FLANGE_61' ? 210 : profB?.maxRecommendedBar || 345;
  const maxPressureBar = Math.min(
    sideABar,
    sideBBar,
    ...chain.map((c) => c.ratedPressureBar || 310)
  );

  const leakPointsCount = chain.length + 1;
  const hasHighLeakCountWarning = chain.length >= 4;
  const lookalikeWarning =
    redJoints.find((j) => j.message.includes('SAFETY'))?.message ||
    (normSideA.standard !== normSideB.standard && redJoints.length === 0
      ? undefined
      : INCOMPATIBLE_LOOKALIKE_WARNINGS[`${normSideA.standard}|${normSideB.standard}`]);

  let verdict: 'GREEN' | 'AMBER' | 'RED' = 'GREEN';
  if (redJoints.length > 0) {
    verdict = 'RED';
  } else if (amberJoints.length > 0 || hasHighLeakCountWarning) {
    verdict = 'AMBER';
  }

  const headline =
    redJoints.length > 0
      ? `${redJoints.length} Joint Mismatch${redJoints.length === 1 ? '' : 'es'} in ${chain.length}-Fitting Chain`
      : hasHighLeakCountWarning
        ? `Valid ${chain.length}-Fitting Custom Chain (${leakPointsCount} Leak Points — Consider Reducing)`
        : `Valid ${chain.length}-Fitting Custom Chain (${leakPointsCount} Joints)`;

  const summaryExplanation =
    redJoints.length > 0
      ? `${redJoints.map((j) => `${j.label} (${j.fromLabel} → ${j.toLabel})`).join(', ')} incompatible. ${redJoints[0].message}`
      : hasHighLeakCountWarning
        ? `All ${leakPointsCount} joints mate correctly. Using ${chain.length} stacked fittings increases leak risk and torque leverage — support the assembly and use backup wrenches.`
        : `All ${leakPointsCount} joints between Side A and Side B match in standard, dash size, and gender. Weakest component limit is ${maxPressureBar} bar.`;

  const assemblySteps = [
    `1. Lay out all ${chain.length} fitting(s) in order from Side A → Side B and inspect every thread, cone, and O-ring.`,
    ...chain.map(
      (c, i) =>
        `${i + 2}. Connect #${i + 1} ${c.partNumber} (${c.sideAConnection} × ${c.sideBConnection}) — ${joints[i].sealMethod}.`
    ),
    `${chain.length + 2}. Mate final fitting (#${chain.length} ${chain[chain.length - 1].partNumber}) to Side B and tighten every joint using a backup wrench so upstream threads do not back out.`,
    `${chain.length + 3}. Pressure-test slowly and check all ${leakPointsCount} joint(s) (${joints.map((j) => j.label).join(', ')}) for weeping before returning to service.`,
  ];

  const sealSummary = Array.from(new Set(joints.map((j) => j.sealMethod))).join(' · ');

  const solution = applyPressureGate(
    {
      solutionType: redJoints.length > 0 ? 'INCOMPATIBLE' : 'ADAPTER_CHAIN',
      verdict,
      headline,
      summaryExplanation,
      leakPointsCount,
      maxPressureBar,
      pressureSufficient: maxPressureBar >= requiredPressureBar,
      lookalikeWarning:
        verdict === 'RED' && redJoints.length > 0 ? redJoints[0].message : lookalikeWarning,
      sealGuidance: `Joint seals required: ${sealSummary}.`,
      components: chain,
      assemblySteps,
    },
    requiredPressureBar
  );

  return {
    solution,
    joints,
    stepCount: chain.length,
  };
}
