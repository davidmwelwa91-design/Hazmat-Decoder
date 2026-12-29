export type GreaseNippleFamily =
  | 'Hydraulic'
  | 'Hydraulic Self-Forming'
  | 'Hydraulic Drive-In'
  | 'Hydraulic Special'
  | 'Ball-Type'
  | 'Flush-Type'
  | 'Button-Head'
  | 'Bayonet'
  | 'Accessories';

export type GreaseNippleDrawingVariant =
  | 'H1'
  | 'H2'
  | 'H3'
  | 'H1A'
  | 'H2A'
  | 'H3A'
  | 'H1S'
  | 'H2S'
  | 'H3S'
  | 'H180'
  | 'DOUBLE_HEAD'
  | 'PIN_VALVE'
  | 'EXT'
  | 'K1'
  | 'K2'
  | 'K3'
  | 'K1A'
  | 'K2A'
  | 'K3A'
  | 'D1'
  | 'D2'
  | 'D3'
  | 'D1S'
  | 'D1A'
  | 'D2A'
  | 'D3A'
  | 'DV1'
  | 'D3_QUATTRO'
  | 'M4'
  | 'M1'
  | 'M22'
  | 'M22L'
  | 'T1'
  | 'T1B'
  | 'BTN_CHECK'
  | 'BTN_CAP'
  | 'BTN_EXT'
  | 'B1'
  | 'K_PUSH'
  | 'LEAK_PROOF';

export interface GreaseNippleSpec {
  id: string;
  series: string;
  family: GreaseNippleFamily;
  standard: string;
  angle: string;
  bodyForm?: 'HEX' | 'SQ' | 'ROUND' | 'NONE';
  /** Thread designation (GW / SFG) or drive-in shank diameter (Z) */
  threadOrShank: string;
  isDriveIn?: boolean;
  isSelfForming?: boolean;
  isTapered?: boolean;
  /** Dimensions in mm (null when not listed in source catalogue) */
  l1?: number;
  l2?: number;
  l3?: number;
  wl?: number;
  sw?: number;
  collarDiaB?: number;
  headDiaMm?: number;
  hardnessHv?: string;
  /** Exact source catalogue part numbers */
  nippleShopCode?: string;
  nippleShopSsCode?: string;
  umetaSteel?: string;
  umetaBrass?: string;
  umeta303?: string;
  umeta316L?: string;
  drawingVariant?: GreaseNippleDrawingVariant;
  description: string;
  notes?: string;
  /** Source citation */
  source: string;
}

export interface HeadSpaceSpec {
  series: string;
  label: string;
  eMm: number;
  mMm: number;
  rMm: number;
  gMm: number;
  notes?: string;
}

/**
 * Exact UMETA GK84 p.37 hydraulic head-space dimensions.
 * A=50, B=16.5, C=19, D=25, E=75, F=55 mm (35° min approach angle).
 */
export const HYDRAULIC_HEAD_SPACE = {
  aMm: 50,
  bMm: 16.5,
  cMm: 19,
  dMm: 25,
  eMm: 75,
  fMm: 55,
  minApproachDeg: 35,
  source: 'UMETA GK84 01/2016 p.37',
} as const;

/**
 * Exact UMETA GK84 pp.61–65 button-head installation clearance dimensions.
 */
export const BUTTON_HEAD_CLEARANCE: Record<string, HeadSpaceSpec> = {
  M4: { series: 'M4', label: 'Head Ø 10 mm', eMm: 50, mMm: 26, rMm: 14, gMm: 30 },
  M1: { series: 'M1', label: 'Head Ø 16 mm', eMm: 55, mMm: 32, rMm: 16, gMm: 35 },
  M22: { series: 'M22', label: 'Head Ø 22 mm', eMm: 60, mMm: 36, rMm: 18, gMm: 45 },
  M22L: { series: 'M22/L', label: 'Head Ø 22 mm (long neck)', eMm: 66, mMm: 36, rMm: 18, gMm: 45 },
  T1: { series: 'T1', label: 'Hex 15 mm, round collar Ø14.5', eMm: 55, mMm: 32, rMm: 16, gMm: 35 },
  T1B: { series: 'T1B', label: 'Hex 15 mm, double hex collar', eMm: 55, mMm: 32, rMm: 16, gMm: 35 },
};

export const GREASE_NIPPLE_MATERIALS = {
  steel: '1.0718 (11SMnPb30+C) / SAE 12L13, zinc-plated & passivated',
  brass: 'CuZn39Pb3 (CW614N)',
  sst303: '1.4305 (~ASTM 303 / V2A)',
  sst316L: '1.4401 / 1.4404 (~ASTM 316 / 316L / V4A)',
  selfForming: 'Steel, case-hardened 650 HV, flank angle 105°, yellow passivated',
} as const;
