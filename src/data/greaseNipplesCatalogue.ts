import type { FittingInput } from '../types/fitting';
import { compactCode } from '../lib/codeNormalization';
import {
  BUTTON_HEAD_CLEARANCE,
  GREASE_NIPPLE_MATERIALS,
  HYDRAULIC_HEAD_SPACE,
  type GreaseNippleDrawingVariant,
  type GreaseNippleFamily,
  type GreaseNippleSpec,
  type HeadSpaceSpec,
} from './greaseNipplesTypes';
import { HYDRAULIC_GREASE_NIPPLES } from './greaseNipplesHydraulic';
import {
  BALL_AND_FLUSH_GREASE_NIPPLES,
  BUTTON_BAYONET_AND_ACCESSORIES,
} from './greaseNipplesSpecial';
import {
  NIPPLE_SHOP_ADAPTORS_AND_BOXES,
  buildNippleShopAdaptorsCatalogueInputs,
} from './nippleShopAdaptors';

export {
  NIPPLE_SHOP_ADAPTORS_AND_BOXES,
  buildNippleShopAdaptorsCatalogueInputs,
};

export {
  BUTTON_HEAD_CLEARANCE,
  GREASE_NIPPLE_MATERIALS,
  HYDRAULIC_HEAD_SPACE,
  type GreaseNippleDrawingVariant,
  type GreaseNippleFamily,
  type GreaseNippleSpec,
  type HeadSpaceSpec,
};

export const ALL_GREASE_NIPPLES: GreaseNippleSpec[] = [
  ...HYDRAULIC_GREASE_NIPPLES,
  ...BALL_AND_FLUSH_GREASE_NIPPLES,
  ...BUTTON_BAYONET_AND_ACCESSORIES,
];

function clip(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function buildDimensionSummary(spec: GreaseNippleSpec): string {
  const parts: string[] = [];
  if (spec.l1 != null) parts.push(`L1=${spec.l1}mm`);
  if (spec.l2 != null) parts.push(`L2=${spec.l2}mm`);
  if (spec.l3 != null) parts.push(`L3=${spec.l3}mm`);
  if (spec.wl != null) parts.push(`WL=${spec.wl}mm`);
  if (spec.sw != null) parts.push(`SW=${spec.sw}mm${spec.bodyForm === 'SQ' ? ' SQ' : ''}`);
  if (spec.collarDiaB != null) parts.push(`Collar Ø=${spec.collarDiaB}mm`);
  if (spec.headDiaMm != null) parts.push(`Head Ø=${spec.headDiaMm}mm`);
  if (spec.hardnessHv) parts.push(`Hardness=${spec.hardnessHv}`);
  return parts.join(', ');
}

function buildMatchCodesNote(spec: GreaseNippleSpec): string {
  const refs: string[] = [];
  if (spec.nippleShopCode) refs.push(`NS Steel: ${spec.nippleShopCode}`);
  if (spec.nippleShopSsCode) refs.push(`NS SS304: ${spec.nippleShopSsCode}`);
  if (spec.umetaSteel) refs.push(`UMETA Steel: ${spec.umetaSteel}`);
  if (spec.umetaBrass) refs.push(`UMETA Brass: ${spec.umetaBrass}`);
  if (spec.umeta303) refs.push(`UMETA SST303: ${spec.umeta303}`);
  if (spec.umeta316L) refs.push(`UMETA SST316L: ${spec.umeta316L}`);
  return refs.join(' | ');
}

function buildTechnicalNotes(spec: GreaseNippleSpec): string {
  const lines: string[] = [
    `Series ${spec.series} (${spec.family}) · ${spec.standard}`,
  ];
  const dims = buildDimensionSummary(spec);
  if (dims) lines.push(`Dims: ${dims}`);
  const refs = buildMatchCodesNote(spec);
  if (refs) lines.push(`Match Codes: ${refs}`);
  if (spec.notes) lines.push(`Notes: ${spec.notes}`);
  lines.push(`Source: ${spec.source}`);
  return clip(lines.join(' · '), 1500);
}

function getConnectionType(spec: GreaseNippleSpec): string {
  if (spec.family === 'Accessories') return clip(spec.series, 80);
  if (spec.isDriveIn) return 'Drive-in shank';
  if (spec.isSelfForming) return 'Self-forming male thread';
  return 'Male threaded';
}

function inferThreadFamily(threadOrShank: string): string {
  const u = threadOrShank.toUpperCase();
  if (u.includes('BSPP') || u.startsWith('G ')) return 'BSPP';
  if (u.includes('BSPT') || u.includes('BSP') || u.startsWith('R ')) return 'BSP';
  if (u.includes('NPT')) return 'NPT';
  if (u.includes('UNF') || u.includes('SAE')) return 'UNF';
  if (u.includes('BSF')) return 'BSF';
  if (u.includes('BSW')) return 'BSW';
  if (u.includes('DRIVE-IN') || u.includes('DRIVE IN')) return 'Drive-in';
  if (u.includes('SFG')) return 'Metric SFG';
  if (u.startsWith('M')) return 'Metric';
  return clip(threadOrShank, 80);
}

/**
 * Looks up a grease nipple or lubrication accessory by any verified
 * The Nipple Shop or UMETA part number (case/punctuation insensitive).
 */
export function findGreaseNippleByCode(code: string): GreaseNippleSpec | undefined {
  const target = compactCode(code);
  if (!target) return undefined;
  return ALL_GREASE_NIPPLES.find((spec) =>
    [
      spec.nippleShopCode,
      spec.nippleShopSsCode,
      spec.umetaSteel,
      spec.umetaBrass,
      spec.umeta303,
      spec.umeta316L,
    ].some((candidate) => candidate && compactCode(candidate) === target)
  );
}

/**
 * Resolves a verified grease nipple spec from ALL_GREASE_NIPPLES for a given
 * hydraulic dash size and optional elbow angle (Straight / 45° / 90°).
 * Prefers standard DIN 71412 / BS 1486 Hydraulic BSP steel nipples.
 */
export function findGreaseNippleForSpec(
  dashSize: string,
  angle?: string
): GreaseNippleSpec | undefined {
  const num = parseInt((dashSize || '').replace(/[^0-9]/g, ''), 10) || 2;
  const targetInch =
    num <= 2 ? '1/8' : num <= 4 ? '1/4' : num <= 6 ? '3/8' : '1/2';
  const targetAngle =
    angle === '90°' ? '90°' : angle === '45°' ? '45°' : 'Straight';

  const bspRegex = new RegExp(`(?:^|[^0-9/])${targetInch.replace('/', '\\/')}"?\\s*(?:-\\d+\\s*)?BSP`, 'i');
  const matchesSize = (s: GreaseNippleSpec) =>
    s.family !== 'Accessories' && bspRegex.test(s.threadOrShank);

  const exactHydraulic = ALL_GREASE_NIPPLES.find(
    (s) =>
      s.family === 'Hydraulic' &&
      matchesSize(s) &&
      s.angle === targetAngle &&
      (s.nippleShopCode || s.umetaSteel)
  );
  if (exactHydraulic) return exactHydraulic;

  const anyHydraulicSameSize = ALL_GREASE_NIPPLES.find(
    (s) =>
      s.family === 'Hydraulic' &&
      matchesSize(s) &&
      (s.nippleShopCode || s.umetaSteel)
  );
  if (anyHydraulicSameSize) return anyHydraulicSameSize;

  const anySameSizeAngle = ALL_GREASE_NIPPLES.find(
    (s) =>
      matchesSize(s) &&
      s.angle === targetAngle &&
      (s.nippleShopCode || s.umetaSteel)
  );
  if (anySameSizeAngle) return anySameSizeAngle;

  const anySameSize = ALL_GREASE_NIPPLES.find(
    (s) => matchesSize(s) && (s.nippleShopCode || s.umetaSteel)
  );
  if (anySameSize) return anySameSize;

  // Safe verified fallback: H1-2-BP / UMETA 1101156 (1/8" BSP straight hydraulic)
  return ALL_GREASE_NIPPLES.find(
    (s) => s.family === 'Hydraulic' && s.angle === 'Straight' && s.nippleShopCode === 'H1-2-BP'
  ) || ALL_GREASE_NIPPLES.find((s) => s.family === 'Hydraulic');
}

/**
 * Builds deduplicated FittingInput records for both UMETA and The Nipple Shop
 * so every verified code and cross-reference resolves cleanly in catalogue search.
 */
export function buildGreaseNipplesCatalogueInputs(): FittingInput[] {
  const out: FittingInput[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: FittingInput) => {
    const b = (item.brand ?? '').trim().toUpperCase();
    const c = compactCode(item.regularCode);
    if (!c) return;
    const key = `${b}|${c}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };

  for (const spec of ALL_GREASE_NIPPLES) {
    const isAccessory = spec.family === 'Accessories';
    const category = isAccessory ? 'Other' : 'Adapter / plug';
    const mainCategory = isAccessory ? 'Other workshop consumables' : 'Hydraulic accessories';
    const subcategory = isAccessory ? 'Grease gun accessories' : 'Grease nipples';
    const notes = buildTechnicalNotes(spec);
    const size = clip(spec.threadOrShank, 60);
    const angle = clip(spec.angle, 40);
    const threadType = clip(inferThreadFamily(spec.threadOrShank), 80);
    const connectionType = getConnectionType(spec);
    const umetaPrimary = spec.umetaSteel || spec.umetaBrass || spec.umeta303 || spec.umeta316L;

    if (umetaPrimary) {
      pushUnique({
        jachrisCode: '',
        regularCode: clip(umetaPrimary, 120),
        gatesCode: '',
        supplierItemCode: clip(spec.nippleShopCode || umetaPrimary, 80),
        category,
        mainCategory,
        subcategory,
        brand: 'UMETA',
        description: clip(spec.description, 500),
        size,
        angle,
        hoseType: '',
        threadType,
        connectionType,
        technicalNotes: notes,
        isSample: false,
      });
    }

    if (spec.nippleShopCode) {
      pushUnique({
        jachrisCode: '',
        regularCode: clip(spec.nippleShopCode, 120),
        gatesCode: '',
        supplierItemCode: clip(umetaPrimary || spec.nippleShopCode, 80),
        category,
        mainCategory,
        subcategory,
        brand: 'The Nipple Shop',
        description: clip(spec.description, 500),
        size,
        angle,
        hoseType: '',
        threadType,
        connectionType,
        technicalNotes: notes,
        isSample: false,
      });
    }

    if (spec.nippleShopSsCode) {
      const ssMatch = spec.umeta303 || spec.umeta316L || '';
      pushUnique({
        jachrisCode: '',
        regularCode: clip(spec.nippleShopSsCode, 120),
        gatesCode: '',
        supplierItemCode: clip(ssMatch || spec.nippleShopSsCode, 80),
        category,
        mainCategory,
        subcategory,
        brand: 'The Nipple Shop',
        description: clip(`${spec.description} — Stainless Steel 304`, 500),
        size,
        angle,
        hoseType: '',
        threadType,
        connectionType,
        technicalNotes: notes,
        isSample: false,
      });
    }
  }

  for (const adaptorItem of buildNippleShopAdaptorsCatalogueInputs()) {
    pushUnique(adaptorItem);
  }

  return out;
}
