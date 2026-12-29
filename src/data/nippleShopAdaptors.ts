import type { FittingInput } from '../types/fitting';
import { compactCode } from '../lib/codeNormalization';

interface NippleShopAdaptorDef {
  code: string;
  altCode?: string;
  group: string;
  subcategory: string;
  description: string;
  size: string;
  angle: string;
  threadType: string;
  connectionType: string;
  material: 'Brass Nickel Plated' | 'Steel Zinc Plated' | 'Stainless Steel 316' | 'Steel' | 'Kit / Assortment';
  lengthMm?: number;
  notes?: string;
  source: string;
  category?: string;
  mainCategory?: FittingInput['mainCategory'];
  supplierItemCode?: string;
}

const BRASS_NP = 'Brass Nickel Plated' as const;
const STEEL_ZP = 'Steel Zinc Plated' as const;
const SS_316 = 'Stainless Steel 316' as const;

/**
 * Complete verified catalogue entries from The Nipple Shop Issue 7.1:
 * - Printed p.6 (PDF p.8): Selection Boxes of Nipples (NSGNB-M, NSGNB-I, NSGNB-1..5) + steel Tat-Head refs (T1B-2-BP, T1B-4-BP)
 * - Printed p.49 (PDF p.51): Grease-nipple adaptors (NP2-*, 20024-M6)
 * - Printed p.50 (PDF p.52): Nipple Adaptors — Extensions, Plugs, Elbows, Tees
 * - Printed p.51 (PDF p.53): Nipple Adaptors — Cross, Elbow M/M, Male Parallel/Tapered Nipples, Female Adaptors, Reducers, Tee M/M/M, 90° Street Elbows
 * - Printed p.52 (PDF p.54): Nipple Adaptors — Tees, Rubber Hose Connectors, Cross, Manifolds, Y-Pieces, Long Extension Pieces
 */
export const NIPPLE_SHOP_ADAPTORS_AND_BOXES: NippleShopAdaptorDef[] = [
  // =========================================================================
  // PRINTED p.6 (PDF p.8) — Steel Tat-Head codes appearing in selection boxes
  // =========================================================================
  {
    code: 'T1B-2-BP',
    altCode: 'TIB-2-BP',
    group: 'Tat-Head Grease Nipple (Steel)',
    subcategory: 'Grease nipples',
    description: 'Tat-Head Double-Hex Button Grease Nipple T1B 1/8" BSP — Steel (SW 15mm)',
    size: '1/8" BSP',
    angle: 'Straight',
    threadType: 'BSP',
    connectionType: 'Male threaded',
    material: 'Steel',
    notes: 'Matches UMETA 4601561. Printed as TIB-2-BP on NS p.6 selection boxes NSGNB-3/4/5.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    mainCategory: 'Hydraulic accessories',
    supplierItemCode: '4601561',
  },
  {
    code: 'T1B-4-BP',
    altCode: 'TIB-4-BP',
    group: 'Tat-Head Grease Nipple (Steel)',
    subcategory: 'Grease nipples',
    description: 'Tat-Head Double-Hex Button Grease Nipple T1B 1/4" BSP — Steel (SW 15mm)',
    size: '1/4" BSP',
    angle: 'Straight',
    threadType: 'BSP',
    connectionType: 'Male threaded',
    material: 'Steel',
    notes: 'Matches UMETA 4601562. Printed as TIB-4-BP on NS p.6 selection boxes NSGNB-3/4/5.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    mainCategory: 'Hydraulic accessories',
    supplierItemCode: '4601562',
  },

  // =========================================================================
  // PRINTED p.6 (PDF p.8) — Selection Boxes of Nipples
  // =========================================================================
  {
    code: 'NSGNB-M',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '45 Metric Grease Nipples Selection Box (9 types: M6×1, M8×1, M10×1 Straight/45°/90°) + NS4525 Connector',
    size: 'M6×1 – M10×1',
    angle: 'Assorted',
    threadType: 'Metric',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: '5 each of H1/H2/H3 in M6×1, M8×1, M10×1 (45 nipples total) + 1× NS4525 hydraulic connector in NSGNB box.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },
  {
    code: 'NSGNB-I',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '60 Imperial Grease Nipples Selection Box (12 types: 1/8" BSP, 1/4" BSP/BSF/UNF Straight/45°/90°) + NS4525 Connector',
    size: '1/8"–1/4" Imp.',
    angle: 'Assorted',
    threadType: 'BSP / BSF / UNF',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: '5 each of H1/H2/H3 in 1/8" BSP, 1/4" BSP, 1/4" BSF, 1/4" UNF (60 nipples total) + 1× NS4525 connector in NSGNB box.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },
  {
    code: 'NSGNB-1',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '90 Metric Grease Nipples Selection Box (9 types: M6×1, M8×1, M10×1 Straight/45°/90°) + NS4525 Connector',
    size: 'M6×1 – M10×1',
    angle: 'Assorted',
    threadType: 'Metric',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: '10 each of H1/H2/H3 in M6×1, M8×1, M10×1 (90 nipples total) + 1× NS4525 hydraulic connector in NSGNB box.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },
  {
    code: 'NSGNB-2',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '120 Imperial Grease Nipples Selection Box (12 types: 1/8" BSP, 1/4" BSP/BSF/UNF Straight/45°/90°) + NS4525 Connector',
    size: '1/8"–1/4" Imp.',
    angle: 'Assorted',
    threadType: 'BSP / BSF / UNF',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: '10 each of H1/H2/H3 in 1/8" BSP, 1/4" BSP, 1/4" BSF, 1/4" UNF (120 nipples total) + 1× NS4525 connector in NSGNB box.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },
  {
    code: 'NSGNB-3',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '110 Imperial & Metric Grease Nipples Selection Box (11 types: Straight, 45°, Tat-Head) + NS4523 & NS4525 Connectors',
    size: 'Mixed Imp./Metric',
    angle: 'Assorted',
    threadType: 'BSP / Metric',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: '10 each: H1/H2 (1/8" BSP, 1/4" BSP, M6×1, M8×1) + T1B-2-BP, T1B-4-BP, T1B-6-2-M + 1× NS4523 + 1× NS4525 in NSGNB box.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },
  {
    code: 'NSGNB-4',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '100 Tat-Head Grease Nipples Selection Box (10 Metric & Imperial types) + NS4523 Hook-On Connector',
    size: '1/8"–3/8" / M6–M10',
    angle: 'Straight',
    threadType: 'BSP / BSF / Metric',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: '10 each: T1B-2-BP, T1B-2-BP-BR, T1B-4-BP, T1B-4-BP-BR, T1B-4-BF, T1B-6-BP, T1B-6-BF, T1B-6-2-M, T1B-8-3-M, T1B-10-4-M + 1× NS4523.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },
  {
    code: 'NSGNB-5',
    group: 'Selection Box',
    subcategory: 'Grease nipple selection boxes',
    description: '365 Various Grease Nipples Indexed Selection Box (17 types incl. H/P/C-Y yellow retainer caps)',
    size: 'Mixed Imp./Metric',
    angle: 'Assorted',
    threadType: 'BSP / UNF / Metric',
    connectionType: 'Selection box',
    material: 'Kit / Assortment',
    notes: 'Includes H1 (1/8" BSP×20, 1/4" BSP×10, 1/4" UNF×45, M8×1×40, M6×1×40), T1B (1/8" BSP×10, 1/4" BSP×10), H2 (1/8" BSP×15, 1/4" BSP×10, 1/4" UNF×20, M8×1×20, M6×1×20), H3 (1/8" BSP×15, 1/4" BSP×10, 1/4" UNF×20, M8×1×20, M6×1×20), H/P/C-Y×20.',
    source: 'The Nipple Shop Issue 7.1 p.6',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
  },

  // =========================================================================
  // PRINTED p.49 (PDF p.51) — Grease Nipple Thread Adaptors (Female BSP to Male)
  // =========================================================================
  {
    code: 'NP2-UF4SS',
    group: 'Grease Nipple Thread Adaptor',
    subcategory: 'Grease nipple adaptors',
    description: 'Adaptor 1/8" BSP(F) × 1/4" UNF(M) — Stainless Steel 316',
    size: '1/8" BSP(F) × 1/4" UNF(M)',
    angle: 'Straight',
    threadType: 'BSP / UNF',
    connectionType: 'Female × Male',
    material: SS_316,
    source: 'The Nipple Shop Issue 7.1 p.49',
  },
  {
    code: 'NP2-M6SS',
    group: 'Grease Nipple Thread Adaptor',
    subcategory: 'Grease nipple adaptors',
    description: 'Adaptor 1/8" BSP(F) × M6×1(M) — Stainless Steel 316',
    size: '1/8" BSP(F) × M6×1(M)',
    angle: 'Straight',
    threadType: 'BSP / Metric',
    connectionType: 'Female × Male',
    material: SS_316,
    source: 'The Nipple Shop Issue 7.1 p.49',
  },
  {
    code: 'NP2-M8SS',
    group: 'Grease Nipple Thread Adaptor',
    subcategory: 'Grease nipple adaptors',
    description: 'Adaptor 1/8" BSP(F) × M8×1(M) — Stainless Steel 316',
    size: '1/8" BSP(F) × M8×1(M)',
    angle: 'Straight',
    threadType: 'BSP / Metric',
    connectionType: 'Female × Male',
    material: SS_316,
    source: 'The Nipple Shop Issue 7.1 p.49',
  },
  {
    code: '20024-M6',
    group: 'Grease Nipple Thread Adaptor',
    subcategory: 'Grease nipple adaptors',
    description: 'Adaptor 1/8" BSP(F) × M6×1(M) — Steel',
    size: '1/8" BSP(F) × M6×1(M)',
    angle: 'Straight',
    threadType: 'BSP / Metric',
    connectionType: 'Female × Male',
    material: 'Steel',
    source: 'The Nipple Shop Issue 7.1 p.49',
  },
  {
    code: 'NP2-M8-55',
    group: 'Grease Nipple Thread Adaptor',
    subcategory: 'Grease nipple adaptors',
    description: 'Adaptor 1/8" BSP(F) × M8×1(M) — Steel',
    size: '1/8" BSP(F) × M8×1(M)',
    angle: 'Straight',
    threadType: 'BSP / Metric',
    connectionType: 'Female × Male',
    material: 'Steel',
    source: 'The Nipple Shop Issue 7.1 p.49',
  },

  // =========================================================================
  // PRINTED p.50 (PDF p.52) — NIPPLE ADAPTORS
  // =========================================================================
  // Tapered Extension M/F
  { code: '2105001', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 1/8" BSP(M) × 1/8" BSP(F), C=20mm', size: '1/8" × 1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 20, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2105002', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 1/8" BSP(M) × 1/4" BSP(F), C=22.5mm', size: '1/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 22.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2105003', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 1/4" BSP(M) × 1/4" BSP(F), C=25mm', size: '1/4" × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 25, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2105004', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 1/4" BSP(M) × 3/8" BSP(F), C=28.5mm', size: '1/4" × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 28.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2105005', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 3/8" BSP(M) × 3/8" BSP(F), C=28.5mm', size: '3/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 28.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2105006', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 3/8" BSP(M) × 1/2" BSP(F), C=32mm', size: '3/8" × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 32, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2105007', group: 'Tapered Extension M/F', subcategory: 'Extensions', description: 'Tapered Extension M/F 1/2" BSP(M) × 1/2" BSP(F), C=34mm', size: '1/2" × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 34, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Parallel Extension M/F
  { code: '2152001', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F M5×0.8(M) × 1/8" BSP(F), C=17mm', size: 'M5×0.8 × 1/8" BSP', angle: 'Straight', threadType: 'Metric / BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 17, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152002', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 1/8" BSP(M) × 1/8" BSP(F), C=18.5mm', size: '1/8" × 1/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 18.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152003', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 1/8" BSP(M) × 1/4" BSP(F), C=21.5mm', size: '1/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 21.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152004', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 1/4" BSP(M) × 1/4" BSP(F), C=22.5mm', size: '1/4" × 1/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 22.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152005', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 1/4" BSP(M) × 3/8" BSP(F), C=26mm', size: '1/4" × 3/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 26, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152006', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 3/8" BSP(M) × 3/8" BSP(F), C=26.5mm', size: '3/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 26.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152007', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 3/8" BSP(M) × 1/2" BSP(F), C=29.5mm', size: '3/8" × 1/2" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 29.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2152008', group: 'Parallel Extension M/F', subcategory: 'Extensions', description: 'Parallel Extension M/F 1/2" BSP(M) × 1/2" BSP(F), C=29.5mm', size: '1/2" × 1/2" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 29.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  {
    code: '20024',
    group: 'Parallel Extension M/F',
    subcategory: 'Extensions',
    description: 'Nipple Adaptor M/F 1/4" UNF × 1/8" NPT — Steel Zinc Plated',
    size: '1/4" UNF × 1/8" NPT',
    angle: 'Straight',
    threadType: 'UNF / NPT',
    connectionType: 'Male × Female',
    material: STEEL_ZP,
    notes: 'Verify thread pitch on part: printed as 1/4" UNF × 1/8" NPT on p.50, and as 1/8" BSP(F) × 1/4" UNF(M) on p.49.',
    source: 'The Nipple Shop Issue 7.1 pp.49–50',
  },

  // Female Extension F/F
  { code: '2106001', group: 'Female Extension F/F', subcategory: 'Female socket adaptors', description: 'Female Extension F/F (Reducing Socket) 1/8" BSP(F) × 1/4" BSP(F), C=21.5mm', size: '1/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 21.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2106002', group: 'Female Extension F/F', subcategory: 'Female socket adaptors', description: 'Female Extension F/F (Reducing Socket) 1/8" BSP(F) × 3/8" BSP(F), C=23.5mm', size: '1/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 23.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2106003', group: 'Female Extension F/F', subcategory: 'Female socket adaptors', description: 'Female Extension F/F (Reducing Socket) 1/4" BSP(F) × 3/8" BSP(F), C=25.5mm', size: '1/4" × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 25.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2106004', group: 'Female Extension F/F', subcategory: 'Female socket adaptors', description: 'Female Extension F/F (Reducing Socket) 1/4" BSP(F) × 1/2" BSP(F), C=28.5mm', size: '1/4" × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 28.5, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2106005', group: 'Female Extension F/F', subcategory: 'Female socket adaptors', description: 'Female Extension F/F (Reducing Socket) 3/8" BSP(F) × 1/2" BSP(F), C=29.5mm', size: '3/8" × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 29.5, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Male Plug with "O" Ring Seal
  { code: '2107000', group: 'Male Plug with O-Ring Seal', subcategory: 'Plugs', description: 'Male Plug with O-Ring Seal M5×0.8', size: 'M5×0.8', angle: 'Straight', threadType: 'Metric', connectionType: 'Male plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2107001', group: 'Male Plug with O-Ring Seal', subcategory: 'Plugs', description: 'Male Plug with O-Ring Seal 1/8" BSP', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2107002', group: 'Male Plug with O-Ring Seal', subcategory: 'Plugs', description: 'Male Plug with O-Ring Seal 1/4" BSP', size: '1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2107003', group: 'Male Plug with O-Ring Seal', subcategory: 'Plugs', description: 'Male Plug with O-Ring Seal 3/8" BSP', size: '3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2107004', group: 'Male Plug with O-Ring Seal', subcategory: 'Plugs', description: 'Male Plug with O-Ring Seal 1/2" BSP', size: '1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Female Plug
  { code: '2108001', group: 'Female Plug', subcategory: 'Plugs', description: 'Female Plug (Cap) 1/8" BSP', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female cap/plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2108002', group: 'Female Plug', subcategory: 'Plugs', description: 'Female Plug (Cap) 1/4" BSP', size: '1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female cap/plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2108003', group: 'Female Plug', subcategory: 'Plugs', description: 'Female Plug (Cap) 3/8" BSP', size: '3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female cap/plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2108004', group: 'Female Plug', subcategory: 'Plugs', description: 'Female Plug (Cap) 1/2" BSP', size: '1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female cap/plug', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Elbow F/F
  { code: '2109001', group: 'Elbow F/F', subcategory: 'Elbows', description: '90° Elbow F/F 1/8" BSP', size: '1/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2109002', group: 'Elbow F/F', subcategory: 'Elbows', description: '90° Elbow F/F 1/4" BSP', size: '1/4" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2109003', group: 'Elbow F/F', subcategory: 'Elbows', description: '90° Elbow F/F 3/8" BSP', size: '3/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2109004', group: 'Elbow F/F', subcategory: 'Elbows', description: '90° Elbow F/F 1/2" BSP', size: '1/2" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Elbow M/F
  { code: '2110001', group: 'Elbow M/F', subcategory: 'Elbows', description: '90° Elbow M/F 1/8" BSP × 1/8" BSP', size: '1/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2110002', group: 'Elbow M/F', subcategory: 'Elbows', description: '90° Elbow M/F 1/4" BSP × 1/4" BSP', size: '1/4" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2110003', group: 'Elbow M/F', subcategory: 'Elbows', description: '90° Elbow M/F 3/8" BSP × 3/8" BSP', size: '3/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2110004', group: 'Elbow M/F', subcategory: 'Elbows', description: '90° Elbow M/F 1/2" BSP × 1/2" BSP', size: '1/2" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2110005', group: 'Elbow M/F', subcategory: 'Elbows', description: '90° Elbow M/F 3/4" BSP × 3/4" BSP', size: '3/4" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2110011', group: 'Elbow M/F', subcategory: 'Elbows', description: '90° Elbow M/F 1" BSP × 1" BSP', size: '1" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Tee F.F.F.
  { code: '2111001', group: 'Tee F.F.F.', subcategory: 'Tees', description: 'Tee F/F/F 1/8" BSP', size: '1/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2111002', group: 'Tee F.F.F.', subcategory: 'Tees', description: 'Tee F/F/F 1/4" BSP', size: '1/4" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2111003', group: 'Tee F.F.F.', subcategory: 'Tees', description: 'Tee F/F/F 3/8" BSP', size: '3/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2111004', group: 'Tee F.F.F.', subcategory: 'Tees', description: 'Tee F/F/F 1/2" BSP', size: '1/2" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Tee F.M.F.
  { code: '2112001', group: 'Tee F.M.F.', subcategory: 'Tees', description: 'Tee F/M/F (Male branch) 1/8" BSP × 1/8" BSP', size: '1/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2112002', group: 'Tee F.M.F.', subcategory: 'Tees', description: 'Tee F/M/F (Male branch) 1/4" BSP × 1/4" BSP', size: '1/4" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2112003', group: 'Tee F.M.F.', subcategory: 'Tees', description: 'Tee F/M/F (Male branch) 3/8" BSP × 3/8" BSP', size: '3/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2112004', group: 'Tee F.M.F.', subcategory: 'Tees', description: 'Tee F/M/F (Male branch) 1/2" BSP × 1/2" BSP', size: '1/2" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // Tee F.F.M.
  { code: '2113001', group: 'Tee F.F.M.', subcategory: 'Tees', description: 'Tee F/F/M (Male run) 1/8" BSP × 1/8" BSP', size: '1/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2113002', group: 'Tee F.F.M.', subcategory: 'Tees', description: 'Tee F/F/M (Male run) 1/4" BSP × 1/4" BSP', size: '1/4" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2113003', group: 'Tee F.F.M.', subcategory: 'Tees', description: 'Tee F/F/M (Male run) 3/8" BSP × 3/8" BSP', size: '3/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },
  { code: '2113004', group: 'Tee F.F.M.', subcategory: 'Tees', description: 'Tee F/F/M (Male run) 1/2" BSP × 1/2" BSP', size: '1/2" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Female × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.50' },

  // =========================================================================
  // PRINTED p.51 (PDF p.53) — NIPPLE ADAPTORS
  // =========================================================================
  // Female Cross
  { code: '2114001', group: 'Female Cross', subcategory: 'Crosses', description: 'Female Cross F/F/F/F 1/8" BSP', size: '1/8" BSP', angle: 'Cross', threadType: 'BSP', connectionType: '4× Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2114002', group: 'Female Cross', subcategory: 'Crosses', description: 'Female Cross F/F/F/F 1/4" BSP', size: '1/4" BSP', angle: 'Cross', threadType: 'BSP', connectionType: '4× Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2114003', group: 'Female Cross', subcategory: 'Crosses', description: 'Female Cross F/F/F/F 3/8" BSP', size: '3/8" BSP', angle: 'Cross', threadType: 'BSP', connectionType: '4× Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2114004', group: 'Female Cross', subcategory: 'Crosses', description: 'Female Cross F/F/F/F 1/2" BSP', size: '1/2" BSP', angle: 'Cross', threadType: 'BSP', connectionType: '4× Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Elbow M.M.
  { code: '2115001', group: 'Elbow M.M.', subcategory: 'Elbows', description: '90° Elbow M/M 1/8" BSP', size: '1/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2115002', group: 'Elbow M.M.', subcategory: 'Elbows', description: '90° Elbow M/M 1/4" BSP', size: '1/4" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2115003', group: 'Elbow M.M.', subcategory: 'Elbows', description: '90° Elbow M/M 3/8" BSP', size: '3/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2115004', group: 'Elbow M.M.', subcategory: 'Elbows', description: '90° Elbow M/M 1/2" BSP', size: '1/2" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Male Parallel Nipple
  { code: '2101A00', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple M5×0.8 × M5×0.8, C=11.5mm', size: 'M5×0.8 × M5×0.8', angle: 'Straight', threadType: 'Metric', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 11.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101000', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple M5×0.8 × 1/8" BSP, C=14.5mm', size: 'M5×0.8 × 1/8" BSP', angle: 'Straight', threadType: 'Metric / BSP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 14.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101001', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/8" BSP × 1/8" BSP, C=17mm', size: '1/8" × 1/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 17, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101002', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/8" BSP × 1/4" BSP, C=19mm', size: '1/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 19, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101003', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/8" BSP × 3/8" BSP, C=20mm', size: '1/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 20, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101004', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/4" BSP × 1/4" BSP, C=21mm', size: '1/4" × 1/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 21, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101005', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/4" BSP × 3/8" BSP, C=22mm', size: '1/4" × 3/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 22, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101006', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/4" BSP × 1/2" BSP, C=24mm', size: '1/4" × 1/2" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 24, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101007', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 3/8" BSP × 3/8" BSP, C=24mm', size: '3/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 24, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101008', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 3/8" BSP × 1/2" BSP, C=25.5mm', size: '3/8" × 1/2" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 25.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101009', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/2" BSP × 1/2" BSP, C=26.5mm', size: '1/2" × 1/2" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 26.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101010', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 1/2" BSP × 3/4" BSP, C=27mm', size: '1/2" × 3/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 27, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2101011', group: 'Male Parallel Nipple', subcategory: 'Hex nipples', description: 'Male Parallel Hex Nipple 3/4" BSP × 3/4" BSP, C=28mm', size: '3/4" × 3/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 28, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Male Tapered Nipple
  { code: '2102001', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/8" BSP × 1/8" BSP, C=21mm', size: '1/8" × 1/8" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 21, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102002', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/8" BSP × 1/4" BSP, C=24mm', size: '1/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 24, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102003', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/8" BSP × 3/8" BSP, C=25mm', size: '1/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 25, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102004', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/4" BSP × 1/4" BSP, C=27mm', size: '1/4" × 1/4" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 27, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102005', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/4" BSP × 3/8" BSP, C=28mm', size: '1/4" × 3/8" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 28, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102006', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/4" BSP × 1/2" BSP, C=32mm', size: '1/4" × 1/2" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 32, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102007', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 3/8" BSP × 3/8" BSP, C=29mm', size: '3/8" × 3/8" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 29, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102008', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 3/8" BSP × 1/2" BSP, C=32.5mm', size: '3/8" × 1/2" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 32.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102009', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/2" BSP × 1/2" BSP, C=35mm', size: '1/2" × 1/2" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 35, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102010', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 1/2" BSP × 3/4" BSP, C=37.5mm', size: '1/2" × 3/4" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 37.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2102011', group: 'Male Tapered Nipple', subcategory: 'Hex nipples', description: 'Male Tapered Hex Nipple 3/4" BSP × 3/4" BSP, C=40mm', size: '3/4" × 3/4" BSP', angle: 'Straight', threadType: 'BSPT', connectionType: 'Male × Male', material: BRASS_NP, lengthMm: 40, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Female Adaptor (Straight Female/Female Socket)
  { code: '2103001', group: 'Female Adaptor', subcategory: 'Female socket adaptors', description: 'Female Adaptor / Socket F/F 1/8" BSP, C=14mm', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 14, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2103002', group: 'Female Adaptor', subcategory: 'Female socket adaptors', description: 'Female Adaptor / Socket F/F 1/4" BSP, C=17mm', size: '1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 17, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2103003', group: 'Female Adaptor', subcategory: 'Female socket adaptors', description: 'Female Adaptor / Socket F/F 3/8" BSP, C=22mm', size: '3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 22, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2103004', group: 'Female Adaptor', subcategory: 'Female socket adaptors', description: 'Female Adaptor / Socket F/F 1/2" BSP, C=27mm', size: '1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Female × Female', material: BRASS_NP, lengthMm: 27, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Tapered Reducer M/F
  { code: '2104001', group: 'Tapered Reducer M/F', subcategory: 'Reducers', description: 'Tapered Reducer / Bush M/F 1/4" BSP(M) × 1/8" BSP(F), C=16mm', size: '1/4" × 1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 16, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2104002', group: 'Tapered Reducer M/F', subcategory: 'Reducers', description: 'Tapered Reducer / Bush M/F 3/8" BSP(M) × 1/8" BSP(F), C=17mm', size: '3/8" × 1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 17, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2104003', group: 'Tapered Reducer M/F', subcategory: 'Reducers', description: 'Tapered Reducer / Bush M/F 3/8" BSP(M) × 1/4" BSP(F), C=17mm', size: '3/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 17, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2104004', group: 'Tapered Reducer M/F', subcategory: 'Reducers', description: 'Tapered Reducer / Bush M/F 1/2" BSP(M) × 1/4" BSP(F), C=20mm', size: '1/2" × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 20, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2104005', group: 'Tapered Reducer M/F', subcategory: 'Reducers', description: 'Tapered Reducer / Bush M/F 1/2" BSP(M) × 3/8" BSP(F), C=20mm', size: '1/2" × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 20, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2104006', group: 'Tapered Reducer M/F', subcategory: 'Reducers', description: 'Tapered Reducer / Bush M/F 3/4" BSP(M) × 1/2" BSP(F)', size: '3/4" × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Parallel Reducer M/F
  { code: '2151001', group: 'Parallel Reducer M/F', subcategory: 'Reducers', description: 'Parallel Reducer / Bush M/F 1/4" BSP(M) × 1/8" BSP(F), C=13mm', size: '1/4" × 1/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 13, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2151002', group: 'Parallel Reducer M/F', subcategory: 'Reducers', description: 'Parallel Reducer / Bush M/F 3/8" BSP(M) × 1/8" BSP(F), C=14mm', size: '3/8" × 1/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 14, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2151003', group: 'Parallel Reducer M/F', subcategory: 'Reducers', description: 'Parallel Reducer / Bush M/F 3/8" BSP(M) × 1/4" BSP(F), C=14mm', size: '3/8" × 1/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 14, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2151004', group: 'Parallel Reducer M/F', subcategory: 'Reducers', description: 'Parallel Reducer / Bush M/F 1/2" BSP(M) × 1/4" BSP(F), C=15.5mm', size: '1/2" × 1/4" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 15.5, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2151005', group: 'Parallel Reducer M/F', subcategory: 'Reducers', description: 'Parallel Reducer / Bush M/F 1/2" BSP(M) × 3/8" BSP(F), C=15.5mm', size: '1/2" × 3/8" BSP', angle: 'Straight', threadType: 'BSPP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 15.5, source: 'The Nipple Shop Issue 7.1 p.51' },

  // Tee M.M.M.
  { code: '2116001', group: 'Tee M.M.M.', subcategory: 'Tees', description: 'Tee M/M/M 1/8" BSP', size: '1/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2116002', group: 'Tee M.M.M.', subcategory: 'Tees', description: 'Tee M/M/M 1/4" BSP', size: '1/4" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2116003', group: 'Tee M.M.M.', subcategory: 'Tees', description: 'Tee M/M/M 3/8" BSP', size: '3/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '2116004', group: 'Tee M.M.M.', subcategory: 'Tees', description: 'Tee M/M/M 1/2" BSP', size: '1/2" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.51' },

  // 90° Street Elbow (Steel Zinc Plated)
  { code: '20031', group: '90° Street Elbow', subcategory: 'Elbows', description: '90° Street Elbow M/F 1/8" NPT × 1/8" NPT — Short (Steel Zinc Plated)', size: '1/8" NPT', angle: '90°', threadType: 'NPT', connectionType: 'Male × Female', material: STEEL_ZP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '20029', group: '90° Street Elbow', subcategory: 'Elbows', description: '90° Street Elbow M/F 1/8" NPT × 1/8" NPT — Long (Steel Zinc Plated)', size: '1/8" NPT', angle: '90°', threadType: 'NPT', connectionType: 'Male × Female', material: STEEL_ZP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '20026', group: '90° Street Elbow', subcategory: 'Elbows', description: '90° Street Elbow M/F 1/8" NPT × 1/4" UNF (Steel Zinc Plated)', size: '1/8" NPT × 1/4" UNF', angle: '90°', threadType: 'NPT / UNF', connectionType: 'Male × Female', material: STEEL_ZP, source: 'The Nipple Shop Issue 7.1 p.51' },
  { code: '51-2001', group: '90° Street Elbow', subcategory: 'Elbows', description: '90° Street Elbow M/F 1/8" BSP × 1/8" BSP (Steel Zinc Plated)', size: '1/8" BSP', angle: '90°', threadType: 'BSP', connectionType: 'Male × Female', material: STEEL_ZP, source: 'The Nipple Shop Issue 7.1 p.51' },

  // =========================================================================
  // PRINTED p.52 (PDF p.54) — NIPPLE ADAPTORS
  // =========================================================================
  // Tee M.F.M. (printed order: 2117002=1/8", 2117001=1/4")
  { code: '2117002', group: 'Tee M.F.M.', subcategory: 'Tees', description: 'Tee M/F/M (Female branch) 1/8" BSP × 1/8" BSP', size: '1/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2117001', group: 'Tee M.F.M.', subcategory: 'Tees', description: 'Tee M/F/M (Female branch) 1/4" BSP × 1/4" BSP', size: '1/4" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2117003', group: 'Tee M.F.M.', subcategory: 'Tees', description: 'Tee M/F/M (Female branch) 3/8" BSP × 3/8" BSP', size: '3/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2117004', group: 'Tee M.F.M.', subcategory: 'Tees', description: 'Tee M/F/M (Female branch) 1/2" BSP × 1/2" BSP', size: '1/2" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Female × Male', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Tee M.M.F. (printed order: 2118000=1/4", 2118001=1/8")
  { code: '2118000', group: 'Tee M.M.F.', subcategory: 'Tees', description: 'Tee M/M/F 1/4" BSP × 1/4" BSP', size: '1/4" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2118001', group: 'Tee M.M.F.', subcategory: 'Tees', description: 'Tee M/M/F 1/8" BSP × 1/8" BSP', size: '1/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2118003', group: 'Tee M.M.F.', subcategory: 'Tees', description: 'Tee M/M/F 3/8" BSP × 3/8" BSP', size: '3/8" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2118004', group: 'Tee M.M.F.', subcategory: 'Tees', description: 'Tee M/M/F 1/2" BSP × 1/2" BSP', size: '1/2" BSP', angle: 'Tee', threadType: 'BSP', connectionType: 'Male × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Rubber Hose Connector (with "O" Ring Seal)
  { code: '2119001', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 7mm barb × 1/8" BSP(M), C=31mm', size: '7mm × 1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 31, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119002', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 7mm barb × 1/4" BSP(M), C=33mm', size: '7mm × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 33, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119003', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 8mm barb × 1/8" BSP(M), C=31mm', size: '8mm × 1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 31, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119004', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 9mm barb × 1/8" BSP(M), C=31mm', size: '9mm × 1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 31, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119005', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 9mm barb × 1/4" BSP(M), C=33mm', size: '9mm × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 33, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119006', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 9mm barb × 3/8" BSP(M), C=34mm', size: '9mm × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 34, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119007', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 12mm barb × 1/4" BSP(M), C=33mm', size: '12mm × 1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 33, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119008', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 12mm barb × 3/8" BSP(M), C=34mm', size: '12mm × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 34, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119009', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 12mm barb × 1/2" BSP(M), C=36mm', size: '12mm × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 36, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119010', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 17mm barb × 3/8" BSP(M), C=34mm', size: '17mm × 3/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 34, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2119011', group: 'Rubber Hose Connector', subcategory: 'Hose connectors', description: 'Rubber Hose Connector w/ O-Ring Seal 17mm barb × 1/2" BSP(M), C=36mm', size: '17mm × 1/2" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Hose barb × Male', material: BRASS_NP, lengthMm: 36, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Cross M.F.F.F.
  { code: '2120001', group: 'Cross M.F.F.F.', subcategory: 'Crosses', description: 'Cross M/F/F/F 1/8" BSP × 1/8" BSP', size: '1/8" BSP', angle: 'Cross', threadType: 'BSP', connectionType: '1× Male × 3× Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2120002', group: 'Cross M.F.F.F.', subcategory: 'Crosses', description: 'Cross M/F/F/F 1/4" BSP × 1/4" BSP', size: '1/4" BSP', angle: 'Cross', threadType: 'BSP', connectionType: '1× Male × 3× Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Manifold (Block / 4-port)
  { code: '2121001', group: 'Manifold', subcategory: 'Manifolds', description: 'Manifold Block (F ports) 1/8" BSP, C=31mm', size: '1/8" BSP', angle: 'Manifold', threadType: 'BSP', connectionType: 'Multi-port female', material: BRASS_NP, lengthMm: 31, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2121002', group: 'Manifold', subcategory: 'Manifolds', description: 'Manifold Block (F ports) 1/4" BSP, C=40mm', size: '1/4" BSP', angle: 'Manifold', threadType: 'BSP', connectionType: 'Multi-port female', material: BRASS_NP, lengthMm: 40, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2121003', group: 'Manifold', subcategory: 'Manifolds', description: 'Manifold Block (F ports) 3/8" BSP, C=50mm', size: '3/8" BSP', angle: 'Manifold', threadType: 'BSP', connectionType: 'Multi-port female', material: BRASS_NP, lengthMm: 50, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2121004', group: 'Manifold', subcategory: 'Manifolds', description: 'Manifold Block (F ports) 1/2" BSP, C=50mm', size: '1/2" BSP', angle: 'Manifold', threadType: 'BSP', connectionType: 'Multi-port female', material: BRASS_NP, lengthMm: 50, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Manifold (Compact)
  { code: '2122001', group: 'Compact Manifold', subcategory: 'Manifolds', description: 'Compact Manifold M5×0.8', size: 'M5×0.8', angle: 'Manifold', threadType: 'Metric', connectionType: 'Multi-port', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2122002', group: 'Compact Manifold', subcategory: 'Manifolds', description: 'Compact Manifold 1/8" BSP', size: '1/8" BSP', angle: 'Manifold', threadType: 'BSP', connectionType: 'Multi-port', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2122003', group: 'Compact Manifold', subcategory: 'Manifolds', description: 'Compact Manifold 1/4" BSP', size: '1/4" BSP', angle: 'Manifold', threadType: 'BSP', connectionType: 'Multi-port', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Y F.F.F.
  { code: '2123001', group: 'Y F.F.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/F/F 1/8" BSP', size: '1/8" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2123002', group: 'Y F.F.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/F/F 1/4" BSP', size: '1/4" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2123003', group: 'Y F.F.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/F/F 3/8" BSP', size: '3/8" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2123004', group: 'Y F.F.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/F/F 1/2" BSP', size: '1/2" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Female × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Y F.M.F.
  { code: '2124001', group: 'Y F.M.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/M/F 1/8" BSP', size: '1/8" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2124002', group: 'Y F.M.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/M/F 1/4" BSP', size: '1/4" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2124003', group: 'Y F.M.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/M/F 3/8" BSP', size: '3/8" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2124004', group: 'Y F.M.F.', subcategory: 'Y-pieces', description: 'Y-Piece F/M/F 1/2" BSP', size: '1/2" BSP', angle: 'Y-Piece', threadType: 'BSP', connectionType: 'Female × Male × Female', material: BRASS_NP, source: 'The Nipple Shop Issue 7.1 p.52' },

  // Long Extension Pieces
  { code: '2150003', altCode: 'EXT2-16', group: 'Long Extension Piece', subcategory: 'Extensions', description: 'Long Extension Piece M/F 1/8" BSP, L=22mm (EXT2-16)', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 22, source: 'The Nipple Shop Issue 7.1 p.52', supplierItemCode: 'EXT2-16' },
  { code: '2150004', group: 'Long Extension Piece', subcategory: 'Extensions', description: 'Long Extension Piece M/F 1/8" BSP, L=42mm', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 42, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2150005', group: 'Long Extension Piece', subcategory: 'Extensions', description: 'Long Extension Piece M/F 1/8" BSP, L=51mm', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 51, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2150006', group: 'Long Extension Piece', subcategory: 'Extensions', description: 'Long Extension Piece M/F 1/4" BSP, L=35mm', size: '1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 35, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: '2150007', group: 'Long Extension Piece', subcategory: 'Extensions', description: 'Long Extension Piece M/F 1/4" BSP, L=51mm', size: '1/4" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: BRASS_NP, lengthMm: 51, source: 'The Nipple Shop Issue 7.1 p.52' },
  { code: 'EXT2-8', group: 'Long Extension Piece', subcategory: 'Extensions', description: 'Long Extension Piece M/F 1/8" BSP, L=19mm (Steel Zinc Plated)', size: '1/8" BSP', angle: 'Straight', threadType: 'BSP', connectionType: 'Male × Female', material: STEEL_ZP, lengthMm: 19, source: 'The Nipple Shop Issue 7.1 p.52' },
];

function clip(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

/**
 * Builds deduplicated FittingInput records for all Nipple Shop nipple adaptors,
 * grease-nipple selection boxes, p.49 thread adaptors, and steel Tat-Head refs.
 */
export function buildNippleShopAdaptorsCatalogueInputs(): FittingInput[] {
  const out: FittingInput[] = [];
  const seen = new Set<string>();

  for (const item of NIPPLE_SHOP_ADAPTORS_AND_BOXES) {
    const cmp = compactCode(item.code);
    if (!cmp || seen.has(cmp)) continue;
    seen.add(cmp);

    const noteParts = [
      `${item.group} · Material: ${item.material}`,
      item.lengthMm != null ? `Length: ${item.lengthMm}mm` : '',
      item.altCode ? `Alt/Printed Code: ${item.altCode}` : '',
      item.notes || '',
      `Source: ${item.source}`,
    ].filter(Boolean);

    out.push({
      jachrisCode: '',
      regularCode: clip(item.code, 120),
      gatesCode: '',
      supplierItemCode: clip(item.supplierItemCode || item.altCode || item.code, 80),
      category: clip(item.category || 'Adapter / plug', 80),
      mainCategory: item.mainCategory || 'Hydraulic fittings and adapters',
      subcategory: clip(item.subcategory, 80),
      brand: 'The Nipple Shop',
      description: clip(item.description, 500),
      size: clip(item.size, 60),
      angle: clip(item.angle, 40),
      hoseType: '',
      threadType: clip(item.threadType, 80),
      connectionType: clip(item.connectionType, 80),
      technicalNotes: clip(noteParts.join(' · '), 1500),
      isSample: false,
    });
  }

  return out;
}
