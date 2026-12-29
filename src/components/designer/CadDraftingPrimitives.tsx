import React from 'react';
import { ThreadStandardKey } from '../../types/designer';

export type CadSheetTheme = 'BLUEPRINT' | 'WORKSHOP_LIGHT';

/**
 * Strict ISO 128-20 monochrome technical drafting palette.
 * Avoids decorative gradients/fills in favor of real line-weight hierarchy:
 * - Thick visible lines: 1.5–1.7px
 * - Thin dimension / hatch / root / extension lines: 0.65–0.85px
 * - Chain centerlines: 0.65px (14 3 2.5 3)
 * - Status markup colors used ONLY for review warnings/verdicts & seals.
 */
export interface DraftingPalette {
  paper: string;
  paperTint: string;
  grid: string;
  border: string;
  inkHeavy: string;
  inkMid: string;
  inkThin: string;
  inkMuted: string;
  centerline: string;
  hatchA: string;
  hatchB: string;
  partFill: string;
  partFillDark: string;
  boreFill: string;
  sealInk: string;
  dimInk: string;
  dimBg: string;
  ok: string;
  okBg: string;
  warn: string;
  warnBg: string;
  err: string;
  errBg: string;
  /** Subtle orthographic shading band on cylindrical exteriors (monochrome) */
  shadeLight: string;
  shadeDark: string;
}

export function getDraftingPalette(theme: CadSheetTheme): DraftingPalette {
  if (theme === 'WORKSHOP_LIGHT') {
    return {
      paper: '#FFFFFF',
      paperTint: '#F7F7F5',
      grid: '#ECECE8',
      border: '#1A1A1A',
      inkHeavy: '#111111',
      inkMid: '#2D2D2D',
      inkThin: '#555555',
      inkMuted: '#666666',
      centerline: '#4A4A4A',
      hatchA: '#666666',
      hatchB: '#444444',
      partFill: '#FFFFFF',
      partFillDark: '#F2F2EF',
      boreFill: '#FFFFFF',
      sealInk: '#111111',
      dimInk: '#0F665B',
      dimBg: '#FFFFFF',
      ok: '#065F46',
      okBg: '#ECFDF5',
      warn: '#92400E',
      warnBg: '#FFFBEB',
      err: '#991B1B',
      errBg: '#FEF2F2',
      shadeLight: '#FFFFFF',
      shadeDark: '#EAEAE6',
    };
  }
  return {
    paper: '#10100F',
    paperTint: '#161614',
    grid: '#1D1D1A',
    border: '#4A4843',
    inkHeavy: '#ECEAE4',
    inkMid: '#C7C3BA',
    inkThin: '#8A867D',
    inkMuted: '#9B968C',
    centerline: '#7D7970',
    hatchA: '#6D6960',
    hatchB: '#858077',
    partFill: '#181816',
    partFillDark: '#121210',
    boreFill: '#0C0C0B',
    sealInk: '#4FC9B6',
    dimInk: '#4FC9B6',
    dimBg: '#10100F',
    ok: '#34D399',
    okBg: '#09241C',
    warn: '#FBBF24',
    warnBg: '#271B05',
    err: '#F87171',
    errBg: '#2A0E0E',
    shadeLight: '#22211E',
    shadeDark: '#131311',
  };
}

/** Shared ISO 128 patterns, slim arrowheads, and very subtle matte cylinder shading */
export const DraftingDefs: React.FC<{ uid: string; p: DraftingPalette }> = ({ uid, p }) => (
  <defs>
    {/* Subtle ISO drafting grid */}
    <pattern id={`isoGrid-${uid}`} width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke={p.grid} strokeWidth="0.55" />
    </pattern>

    {/* Opposing 45° / 135° ISO 128-50 metal section hatching */}
    <pattern id={`isoHatchA-${uid}`} width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="0" y2="6" stroke={p.hatchA} strokeWidth="0.7" />
    </pattern>
    <pattern id={`isoHatchB-${uid}`} width="6" height="6" patternTransform="rotate(-45)" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="0" y2="6" stroke={p.hatchB} strokeWidth="0.7" />
    </pattern>
    {/* Tighter pitch hatch for thin sections / ferrule / elastomer */}
    <pattern id={`isoHatchTight-${uid}`} width="4" height="4" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <line x1="0" y1="0" x2="0" y2="4" stroke={p.hatchA} strokeWidth="0.65" />
    </pattern>
    {/* Cross-hatch for rubber / synthetic hose tube wall */}
    <pattern id={`isoRubber-${uid}`} width="6" height="6" patternUnits="userSpaceOnUse">
      <path d="M 0 6 L 6 0 M 0 0 L 6 6" stroke={p.hatchA} strokeWidth="0.55" opacity="0.75" />
    </pattern>
    {/* Alternating diagonal wire braid pattern (technical, monochrome) */}
    <pattern id={`isoBraid-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse">
      <path d="M 0 8 L 8 0 M -2 2 L 2 -2 M 6 10 L 10 6" stroke={p.inkThin} strokeWidth="0.75" />
      <path d="M 0 0 L 8 8 M 6 -2 L 10 2 M -2 6 L 2 10" stroke={p.inkMuted} strokeWidth="0.55" opacity="0.65" />
    </pattern>

    {/* Very restrained matte paper-shading gradient for orthographic curved parts (never glossy/cartoon) */}
    <linearGradient id={`isoCyl-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={p.shadeDark} />
      <stop offset="28%" stopColor={p.shadeLight} />
      <stop offset="72%" stopColor={p.partFill} />
      <stop offset="100%" stopColor={p.shadeDark} />
    </linearGradient>

    {/* Slim 3:1 ISO 129 filled arrowheads */}
    <marker id={`isoArrEnd-${uid}`} markerWidth="9" markerHeight="5" refX="8.5" refY="2.5" orient="auto">
      <path d="M 0 0.5 L 8.5 2.5 L 0 4.5 Z" fill={p.dimInk} />
    </marker>
    <marker id={`isoArrStart-${uid}`} markerWidth="9" markerHeight="5" refX="0.5" refY="2.5" orient="auto">
      <path d="M 8.5 0.5 L 0 2.5 L 8.5 4.5 Z" fill={p.dimInk} />
    </marker>
    <marker id={`isoArrInkEnd-${uid}`} markerWidth="8" markerHeight="4.5" refX="7.5" refY="2.25" orient="auto">
      <path d="M 0 0.4 L 7.5 2.25 L 0 4.1 Z" fill={p.inkHeavy} />
    </marker>
    <marker id={`isoArrInkStart-${uid}`} markerWidth="8" markerHeight="4.5" refX="0.5" refY="2.25" orient="auto">
      <path d="M 7.5 0.4 L 0 2.25 L 7.5 4.1 Z" fill={p.inkHeavy} />
    </marker>
    <marker id={`isoLeaderDot-${uid}`} markerWidth="4.5" markerHeight="4.5" refX="2.25" refY="2.25">
      <circle cx="2.25" cy="2.25" r="1.6" fill={p.inkHeavy} />
    </marker>
    <marker id={`isoLeaderArr-${uid}`} markerWidth="7" markerHeight="4.5" refX="0.5" refY="2.25" orient="auto">
      <path d="M 7 0.4 L 0 2.25 L 7 4.1 Z" fill={p.inkMid} />
    </marker>
  </defs>
);

/** ISO 128 Sheet Border with zone numbers (1..N) and letters (A..C) */
export const IsoSheetFrame: React.FC<{
  width: number;
  height: number;
  p: DraftingPalette;
  showGrid?: boolean;
  uid: string;
}> = ({ width, height, p, showGrid = true, uid }) => {
  const zones = Math.max(4, Math.min(8, Math.round(width / 170)));
  const innerX = 20;
  const innerY = 20;
  const innerW = width - 34;
  const innerH = height - 30;
  const zw = innerW / zones;
  const rows = height >= 420 ? ['A', 'B', 'C'] : ['A', 'B'];
  const rh = innerH / rows.length;

  return (
    <g>
      <rect width={width} height={height} fill={p.paper} />
      {showGrid && (
        <rect x={innerX} y={innerY} width={innerW} height={innerH} fill={`url(#isoGrid-${uid})`} />
      )}
      {/* Outer trim frame (thin) + inner drawing border (heavy) */}
      <rect x="4" y="4" width={width - 8} height={height - 8} fill="none" stroke={p.inkThin} strokeWidth="0.7" />
      <rect x={innerX} y={innerY} width={innerW} height={innerH} fill="none" stroke={p.border} strokeWidth="1.4" />
      {/* Top Zone Ticks */}
      {Array.from({ length: zones }).map((_, i) => (
        <g key={i}>
          {i > 0 && (
            <line x1={innerX + i * zw} y1="4" x2={innerX + i * zw} y2={innerY} stroke={p.inkThin} strokeWidth="0.65" />
          )}
          <text
            x={innerX + i * zw + zw / 2}
            y="16"
            textAnchor="middle"
            fill={p.inkMuted}
            fontSize="12"
            fontFamily='"IBM Plex Mono", monospace'
          >
            {i + 1}
          </text>
        </g>
      ))}
      {/* Left Zone Letters */}
      {rows.map((lbl, i) => (
        <g key={lbl}>
          {i > 0 && (
            <line x1="4" y1={innerY + i * rh} x2={innerX} y2={innerY + i * rh} stroke={p.inkThin} strokeWidth="0.65" />
          )}
          <text
            x="12"
            y={innerY + i * rh + rh / 2 + 4}
            textAnchor="middle"
            fill={p.inkMuted}
            fontSize="12"
            fontFamily='"IBM Plex Mono", monospace'
          >
            {lbl}
          </text>
        </g>
      ))}
    </g>
  );
};

/**
 * True orthographic 3-flat hex head / nut / body (Parker/Gates/ASME Y14.6).
 * In side view facing a flat pair across corners:
 * - Center flat = 50% of total height (H * 0.5)
 * - Upper & lower foreshortened flats = 25% each (H * 0.25)
 * - Characteristic circular chamfer arcs tangent to the flat edges at both ends.
 */
export const OrthoHex: React.FC<{
  x: number;
  cy: number;
  w: number;
  h: number;
  uid: string;
  p: DraftingPalette;
  vertical?: boolean;
  hatched?: boolean;
  dashedEdge?: boolean;
}> = ({ x, cy, w, h, uid, p, vertical = false, hatched = false }) => {
  if (vertical) {
    // Axis vertical (e.g. 90° elbow swivel nut)
    const y = cy - h / 2;
    const x1 = x;
    const x2 = x + w;
    const f1 = x + w * 0.25;
    const f2 = x + w * 0.75;
    const r = Math.min(4.5, h * 0.24);
    const arcPath = `
      M ${x1} ${y + r}
      Q ${(x1 + f1) / 2} ${y - 0.8} ${f1} ${y + r}
      Q ${(f1 + f2) / 2} ${y - 1.5} ${f2} ${y + r}
      Q ${(f2 + x2) / 2} ${y - 0.8} ${x2} ${y + r}
      L ${x2} ${y + h - r}
      Q ${(f2 + x2) / 2} ${y + h + 0.8} ${f2} ${y + h - r}
      Q ${(f1 + f2) / 2} ${y + h + 1.5} ${f1} ${y + h - r}
      Q ${(x1 + f1) / 2} ${y + h + 0.8} ${x1} ${y + h - r}
      Z
    `;
    return (
      <g>
        <path d={arcPath} fill={hatched ? `url(#isoHatchA-${uid})` : `url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" strokeLinejoin="round" />
        {/* Tangent shoulder lines & flat corner lines */}
        <line x1={f1} y1={y + r} x2={f1} y2={y + h - r} stroke={p.inkHeavy} strokeWidth="1.05" />
        <line x1={f2} y1={y + r} x2={f2} y2={y + h - r} stroke={p.inkHeavy} strokeWidth="1.05" />
        {/* Top/bottom flat chamfer lines */}
        <line x1={x1 + w * 0.1} y1={y + 0.5} x2={x2 - w * 0.1} y2={y + 0.5} stroke={p.inkThin} strokeWidth="0.7" />
        <line x1={x1 + w * 0.1} y1={y + h - 0.5} x2={x2 - w * 0.1} y2={y + h - 0.5} stroke={p.inkThin} strokeWidth="0.7" />
      </g>
    );
  }

  // Standard horizontal axis orthographic 3-flat hex
  const top = cy - h / 2;
  const bot = cy + h / 2;
  const f1 = top + h * 0.25;
  const f2 = top + h * 0.75;
  const r = Math.min(4.8, w * 0.24);
  const path = `
    M ${x + r} ${top}
    L ${x + w - r} ${top}
    Q ${x + w + 0.8} ${(top + f1) / 2} ${x + w - r} ${f1}
    Q ${x + w + 1.8} ${cy} ${x + w - r} ${f2}
    Q ${x + w + 0.8} ${(f2 + bot) / 2} ${x + w - r} ${bot}
    L ${x + r} ${bot}
    Q ${x - 0.8} ${(f2 + bot) / 2} ${x + r} ${f2}
    Q ${x - 1.8} ${cy} ${x + r} ${f1}
    Q ${x - 0.8} ${(top + f1) / 2} ${x + r} ${top}
    Z
  `;
  return (
    <g>
      <path
        d={path}
        fill={hatched ? `url(#isoHatchA-${uid})` : `url(#isoCyl-${uid})`}
        stroke={p.inkHeavy}
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      {/* Chamfer end vertical edges (outer corners) */}
      <line x1={x + r} y1={top} x2={x + r} y2={bot} stroke={p.inkThin} strokeWidth="0.65" opacity="0.35" />
      <line x1={x + w - r} y1={top} x2={x + w - r} y2={bot} stroke={p.inkThin} strokeWidth="0.65" opacity="0.35" />
      {/* 2 visible flat corner lines spanning across the body */}
      <line x1={x + r} y1={f1} x2={x + w - r} y2={f1} stroke={p.inkHeavy} strokeWidth="1.05" />
      <line x1={x + r} y1={f2} x2={x + w - r} y2={f2} stroke={p.inkHeavy} strokeWidth="1.05" />
      {/* Thin left/right end chamfer straight tangent edges */}
      <line x1={x + 0.5} y1={top + h * 0.14} x2={x + 0.5} y2={bot - h * 0.14} stroke={p.inkThin} strokeWidth="0.65" />
      <line x1={x + w - 0.5} y1={top + h * 0.14} x2={x + w - 0.5} y2={bot - h * 0.14} stroke={p.inkThin} strokeWidth="0.65" />
    </g>
  );
};

/**
 * True ASME Y14.6 / ISO 6410 schematic external screw thread representation.
 * Alternating thin FULL-LENGTH crest lines and thick SHORTER root lines,
 * bounded by thin minor-diameter lines and clean 45° end chamfers.
 * Supports true 1:16 NPT/BSPT taper!
 */
export const SchematicThread: React.FC<{
  x: number;
  cy: number;
  majorHalfH: number;
  length: number;
  pitch?: number;
  tapered?: boolean;
  /** +1 tapers narrower toward right; -1 tapers narrower toward left */
  taperDir?: 1 | -1;
  p: DraftingPalette;
  uid: string;
  chamferLeft?: boolean;
  chamferRight?: boolean;
  /** Draw hidden dashed internal thread inside a female nut/port instead */
  internal?: boolean;
}> = ({
  x,
  cy,
  majorHalfH,
  length,
  pitch = 4.2,
  tapered = false,
  taperDir = 1,
  p,
  uid,
  chamferLeft = false,
  chamferRight = false,
  internal = false,
}) => {
  const taperAmt = tapered ? Math.min(3.8, length * 0.085) : 0;
  const hLeft = majorHalfH - (tapered && taperDir === -1 ? taperAmt : 0);
  const hRight = majorHalfH - (tapered && taperDir === 1 ? taperAmt : 0);
  const minorInset = Math.max(2.4, majorHalfH * 0.17);
  const ch = 2.6;

  // Outline polygon with optional 45° thread end chamfer
  const tlX = chamferLeft ? x + ch : x;
  const trX = chamferRight ? x + length - ch : x + length;
  const topLeftY = cy - hLeft;
  const topRightY = cy - hRight;
  const botLeftY = cy + hLeft;
  const botRightY = cy + hRight;

  const outline = `
    M ${tlX} ${topLeftY}
    L ${trX} ${topRightY}
    ${chamferRight ? `L ${x + length} ${topRightY + ch} L ${x + length} ${botRightY - ch}` : ''}
    L ${trX} ${botRightY}
    L ${tlX} ${botLeftY}
    ${chamferLeft ? `L ${x} ${botLeftY - ch} L ${x} ${topLeftY + ch}` : ''}
    Z
  `;

  // Compute crest & root vertical lines
  const lines: Array<{ px: number; y1: number; y2: number; isRoot: boolean }> = [];
  const start = x + (chamferLeft ? ch + 1.5 : 2);
  const end = x + length - (chamferRight ? ch + 1.5 : 2);
  let idx = 0;
  for (let px = start; px <= end; px += pitch / 2) {
    const t = (px - x) / Math.max(1, length);
    const localHalfH = hLeft + (hRight - hLeft) * t;
    const isRoot = idx % 2 === 1;
    const inset = isRoot ? minorInset : 0.4;
    lines.push({
      px,
      y1: cy - localHalfH + inset,
      y2: cy + localHalfH - inset,
      isRoot,
    });
    idx++;
  }

  if (internal) {
    return (
      <g>
        <line x1={x} y1={topLeftY} x2={x + length} y2={topRightY} stroke={p.inkThin} strokeWidth="0.7" strokeDasharray="3.5 2" />
        <line x1={x} y1={botLeftY} x2={x + length} y2={botRightY} stroke={p.inkThin} strokeWidth="0.7" strokeDasharray="3.5 2" />
        <line x1={x} y1={topLeftY + minorInset} x2={x + length} y2={topRightY + minorInset} stroke={p.inkMid} strokeWidth="0.9" strokeDasharray="4 2" />
        <line x1={x} y1={botLeftY - minorInset} x2={x + length} y2={botRightY - minorInset} stroke={p.inkMid} strokeWidth="0.9" strokeDasharray="4 2" />
      </g>
    );
  }

  return (
    <g>
      {/* Solid cylindrical body with matte technical shading */}
      <path d={outline} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" strokeLinejoin="round" />
      {/* Thin minor-diameter (root) guideline lines */}
      <line
        x1={tlX}
        y1={topLeftY + minorInset}
        x2={trX}
        y2={topRightY + minorInset}
        stroke={p.inkThin}
        strokeWidth="0.55"
        opacity="0.75"
      />
      <line
        x1={tlX}
        y1={botLeftY - minorInset}
        x2={trX}
        y2={botRightY - minorInset}
        stroke={p.inkThin}
        strokeWidth="0.55"
        opacity="0.75"
      />
      {/* ASME Y14.6 alternating thin crests (full major D) & thick roots (minor D) */}
      {lines.map((l, i) => (
        <line
          key={i}
          x1={l.px}
          y1={l.y1}
          x2={l.px}
          y2={l.y2}
          stroke={l.isRoot ? p.inkHeavy : p.inkThin}
          strokeWidth={l.isRoot ? 1.2 : 0.65}
          opacity={l.isRoot ? 0.92 : 0.78}
        />
      ))}
    </g>
  );
};

/**
 * Authentic hydraulic sealing nose / port end geometry drawn directly
 * against a fitting shoulder at x facing left (-1) or right (+1).
 */
export const HydraulicEndFeature: React.FC<{
  x: number;
  cy: number;
  dir: 1 | -1;
  standard: ThreadStandardKey;
  gender: 'MALE' | 'FEMALE' | 'FLANGE_HEAD' | string;
  halfH: number;
  len: number;
  uid: string;
  p: DraftingPalette;
  rotated180?: boolean;
}> = ({ x, cy, dir, standard, gender, halfH, len, uid, p, rotated180 = false }) => {
  const isFlange = standard === 'SAE_FLANGE_61' || standard === 'SAE_FLANGE_62';
  const isTaper = standard === 'NPT' || standard === 'BSPT';
  const rotTransform = rotated180 ? `rotate(180 ${x + (dir * len) / 2} ${cy})` : undefined;

  if (isFlange) {
    const is62 = standard === 'SAE_FLANGE_62';
    const headThick = is62 ? 12 : 9;
    const headH = halfH + 10;
    const neckLen = Math.max(6, len - headThick);
    const neckX = dir === 1 ? x : x - neckLen;
    const headX = dir === 1 ? x + neckLen : x - len;
    const faceX = dir === 1 ? headX + headThick : headX;
    return (
      <g transform={rotTransform}>
        {/* Neck tube with fillet transition */}
        <rect
          x={neckX}
          y={cy - halfH + 2}
          width={neckLen}
          height={(halfH - 2) * 2}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.4"
        />
        {/* Heavy flanged shoulder head */}
        <rect
          x={headX}
          y={cy - headH}
          width={headThick}
          height={headH * 2}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.5"
        />
        {/* Hidden O-ring face groove lines */}
        <line
          x1={faceX - dir * 3}
          y1={cy - halfH - 2}
          x2={faceX}
          y2={cy - halfH - 2}
          stroke={p.sealInk}
          strokeWidth="1.8"
        />
        <line
          x1={faceX - dir * 3}
          y1={cy + halfH + 2}
          x2={faceX}
          y2={cy + halfH + 2}
          stroke={p.sealInk}
          strokeWidth="1.8"
        />
        {/* Thin hidden bore line */}
        <line x1={neckX} y1={cy - halfH * 0.55} x2={faceX} y2={cy - halfH * 0.55} stroke={p.inkThin} strokeWidth="0.65" strokeDasharray="3.5 2" />
        <line x1={neckX} y1={cy + halfH * 0.55} x2={faceX} y2={cy + halfH * 0.55} stroke={p.inkThin} strokeWidth="0.65" strokeDasharray="3.5 2" />
        {/* Code 62 heavy shoulder thickness callout mark */}
        {is62 && (
          <line x1={headX + headThick / 2} y1={cy - headH + 1} x2={headX + headThick / 2} y2={cy + headH - 1} stroke={p.inkThin} strokeWidth="0.65" strokeDasharray="2 2" />
        )}
      </g>
    );
  }

  // Hydraulic Grease Nipple (DIN 71412 / BS 1486 — taper thread, relief, 3-flat hex collar, bulged coupler head, check ball)
  if (standard === 'GREASE_NIPPLE' && gender !== 'FEMALE') {
    const tLen = Math.max(8, Math.round(len * 0.34));
    const hexW = Math.max(7, Math.round(len * 0.24));
    const neckLen = Math.max(4, Math.round(len * 0.14));
    const headLen = Math.max(8, len - tLen - hexW - neckLen);
    const tHalfH = Math.max(5.5, halfH * 0.78);
    const hexH = Math.max(tHalfH * 2 + 6, halfH * 1.9);
    const neckH1 = tHalfH * 0.72;
    const neckH2 = tHalfH * 0.56;
    const headMaxH = tHalfH * 0.86;
    const headTipH = tHalfH * 0.58;

    const px = (offset: number) => (dir === 1 ? x + offset : x - offset);
    const threadStartX = dir === 1 ? x : x - tLen;
    const hexX = dir === 1 ? x + tLen : x - tLen - hexW;
    const nStart = tLen + hexW;
    const hStart = nStart + neckLen;
    const hMid = hStart + headLen * 0.58;
    const tip = hStart + headLen;

    const headProfile = `
      M ${px(nStart)} ${cy - neckH1}
      L ${px(hStart)} ${cy - neckH2}
      Q ${px(hMid)} ${cy - headMaxH} ${px(tip)} ${cy - headTipH}
      L ${px(tip)} ${cy + headTipH}
      Q ${px(hMid)} ${cy + headMaxH} ${px(hStart)} ${cy + neckH2}
      L ${px(nStart)} ${cy + neckH1}
      Z
    `;
    const ballCx = px(tip - Math.min(2.2, headLen * 0.2));

    return (
      <g transform={rotTransform}>
        <SchematicThread
          x={threadStartX}
          cy={cy}
          majorHalfH={tHalfH}
          length={tLen}
          tapered
          taperDir={dir}
          p={p}
          uid={uid}
          chamferLeft={dir === -1}
          chamferRight={dir === 1}
        />
        <OrthoHex x={hexX} cy={cy} w={hexW} h={hexH} uid={uid} p={p} />
        <path
          d={headProfile}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        {/* Check-ball orifice indicator */}
        <circle cx={ballCx} cy={cy} r={Math.max(2, headTipH * 0.36)} fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.8" />
        {/* Axial centerline through head */}
        <line x1={x} y1={cy} x2={px(tip + 2)} y2={cy} stroke={p.centerline} strokeWidth="0.65" strokeDasharray="8 2 1.5 2" />
      </g>
    );
  }

  // Female Swivel Hex Nut with true 3-flat orthographic arcs + relief collar
  if (gender === 'FEMALE') {
    const nutW = Math.max(16, len - 5);
    const collarW = len - nutW;
    const collarX = dir === 1 ? x : x - collarW;
    const nutX = dir === 1 ? x + collarW : x - len;
    const nutH = halfH * 2 + 12;
    const faceX = dir === 1 ? x + len : x - len;
    return (
      <g transform={rotTransform}>
        {/* Neck / wire-retaining crimp collar */}
        <rect
          x={collarX}
          y={cy - halfH + 2}
          width={collarW}
          height={(halfH - 2) * 2}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.35"
        />
        {/* True 3-flat orthographic swivel hex nut */}
        <OrthoHex x={nutX} cy={cy} w={nutW} h={nutH} uid={uid} p={p} />
        {/* Hidden internal thread lines per ISO 6410 */}
        <SchematicThread
          x={nutX + 2}
          cy={cy}
          majorHalfH={halfH - 1}
          length={nutW - 4}
          internal
          p={p}
          uid={uid}
        />
        {/* ORFS flat face edge marker */}
        {standard === 'SAE_ORFS' && (
          <line x1={faceX} y1={cy - halfH} x2={faceX} y2={cy + halfH} stroke={p.sealInk} strokeWidth="2" />
        )}
      </g>
    );
  }

  // Male threaded stub with authentic relief neck, ASME Y14.6 schematic threads, and exact sealing nose
  const noseLen =
    standard === 'JIC_37'
      ? 6.5
      : standard === 'KOMATSU_30' || standard === 'JIS_30_BSPP'
        ? 7.5
        : standard === 'SAE_ORFS'
          ? 3.5
          : standard === 'DIN_24_LIGHT' || standard === 'DIN_24_HEAVY'
            ? 4
            : 2;
  const neckW = standard === 'SAE_ORB' || standard === 'BSPP' || standard === 'METRIC_STRAIGHT' ? 5 : 2.5;
  const threadLen = Math.max(10, len - noseLen - neckW);

  const neckX = dir === 1 ? x : x - neckW;
  const threadX = dir === 1 ? x + neckW : x - neckW - threadLen;
  const noseBaseX = dir === 1 ? threadX + threadLen : threadX;
  const noseTipX = dir === 1 ? x + len : x - len;
  const boreH = halfH * 0.52;

  return (
    <g transform={rotTransform}>
      {/* Undercut relief neck groove (machined clearance before hex face) */}
      <rect
        x={neckX}
        y={cy - halfH + 2.2}
        width={neckW}
        height={(halfH - 2.2) * 2}
        fill={p.partFillDark}
        stroke={p.inkHeavy}
        strokeWidth="1.2"
      />
      {/* Bonded seal (Dowty washer) on BSPP parallel port stud */}
      {standard === 'BSPP' && (
        <g>
          <rect
            x={neckX + (dir === 1 ? 0.5 : 0.5)}
            y={cy - halfH - 4.5}
            width={4}
            height={(halfH + 4.5) * 2}
            fill={`url(#isoHatchTight-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1"
          />
          <rect x={neckX + 0.5} y={cy - halfH - 1} width={4} height={2.5} fill={p.sealInk} />
          <rect x={neckX + 0.5} y={cy + halfH - 1.5} width={4} height={2.5} fill={p.sealInk} />
        </g>
      )}
      {/* Captive AS568 boss O-ring in undercut groove for SAE ORB / ISO 6149 */}
      {(standard === 'SAE_ORB' || standard === 'METRIC_STRAIGHT') && (
        <g>
          <ellipse cx={neckX + neckW / 2} cy={cy - halfH - 1} rx="2.4" ry="2.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.7" />
          <ellipse cx={neckX + neckW / 2} cy={cy + halfH + 1} rx="2.4" ry="2.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.7" />
        </g>
      )}
      {/* Schematic screw threads (true taper on NPT / BSPT!) */}
      <SchematicThread
        x={threadX}
        cy={cy}
        majorHalfH={halfH}
        length={threadLen}
        tapered={isTaper}
        taperDir={dir}
        p={p}
        uid={uid}
        chamferLeft={dir === -1 && isTaper}
        chamferRight={dir === 1 && isTaper}
      />
      {/* Sealing Nose */}
      {standard === 'SAE_ORFS' ? (
        <g>
          <rect
            x={dir === 1 ? noseBaseX : noseTipX}
            y={cy - halfH + 0.5}
            width={noseLen}
            height={(halfH - 0.5) * 2}
            fill={`url(#isoCyl-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1.35"
          />
          {/* Face O-ring groove dot */}
          <line x1={noseTipX} y1={cy - halfH + 1} x2={noseTipX} y2={cy + halfH - 1} stroke={p.inkHeavy} strokeWidth="1.6" />
          <rect x={noseTipX - (dir === 1 ? 2 : 0)} y={cy - halfH + 3} width="2" height="3.2" fill={p.sealInk} />
          <rect x={noseTipX - (dir === 1 ? 2 : 0)} y={cy + halfH - 6.2} width="2" height="3.2" fill={p.sealInk} />
        </g>
      ) : standard === 'JIC_37' || standard === 'KOMATSU_30' || standard === 'JIS_30_BSPP' ? (
        <g>
          {/* External tapered flare cone */}
          <polygon
            points={`${noseBaseX},${cy - halfH} ${noseTipX},${cy - boreH - 1} ${noseTipX},${cy + boreH + 1} ${noseBaseX},${cy + halfH}`}
            fill={`url(#isoCyl-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Subtle seating cone highlight line */}
          <line x1={noseBaseX} y1={cy - halfH} x2={noseTipX} y2={cy - boreH - 1} stroke={p.sealInk} strokeWidth="1.2" />
          <line x1={noseBaseX} y1={cy + halfH} x2={noseTipX} y2={cy + boreH + 1} stroke={p.sealInk} strokeWidth="1.2" />
        </g>
      ) : (
        <g>
          {/* Flat/chamfered end nose (NPT/BSPT/DIN 24°/BSPP 60°) */}
          <polygon
            points={`${noseBaseX},${cy - halfH + (isTaper ? 2.5 : 0)} ${noseTipX},${cy - halfH + (isTaper ? 4.2 : 2)} ${noseTipX},${cy + halfH - (isTaper ? 4.2 : 2)} ${noseBaseX},${cy + halfH - (isTaper ? 2.5 : 0)}`}
            fill={`url(#isoCyl-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1.35"
          />
        </g>
      )}
    </g>
  );
};

/**
 * ISO 128 cylindrical S-curve long-break symbol for hydraulic hose length runs.
 * Breaks long hose horizontally while preserving realistic tubular appearance.
 */
export const CylindricalBreakPair: React.FC<{
  x: number;
  cy: number;
  halfH: number;
  uid: string;
  p: DraftingPalette;
}> = ({ x, cy, halfH, uid, p }) => {
  const amp = 5.5;
  const gap = 8;
  return (
    <g>
      {/* White/paper knockout gap */}
      <rect x={x - gap / 2} y={cy - halfH - 2} width={gap} height={halfH * 2 + 4} fill={p.paper} />
      {/* Left S-break curve with hatched lower loop */}
      <path
        d={`M ${x - gap / 2} ${cy - halfH} C ${x - gap / 2 - amp} ${cy - halfH * 0.5}, ${x - gap / 2 + amp} ${cy}, ${x - gap / 2} ${cy} C ${x - gap / 2 - amp} ${cy + halfH * 0.5}, ${x - gap / 2 + amp} ${cy + halfH}, ${x - gap / 2} ${cy + halfH}`}
        fill="none"
        stroke={p.inkHeavy}
        strokeWidth="1.3"
      />
      <path
        d={`M ${x - gap / 2} ${cy} C ${x - gap / 2 - amp} ${cy + halfH * 0.5}, ${x - gap / 2 + amp} ${cy + halfH}, ${x - gap / 2} ${cy + halfH} C ${x - gap / 2 - amp - 3} ${cy + halfH * 0.7}, ${x - gap / 2 - amp - 2} ${cy + halfH * 0.25}, ${x - gap / 2} ${cy} Z`}
        fill={`url(#isoHatchTight-${uid})`}
        stroke={p.inkThin}
        strokeWidth="0.6"
      />
      {/* Right S-break curve with hatched upper loop */}
      <path
        d={`M ${x + gap / 2} ${cy - halfH} C ${x + gap / 2 - amp} ${cy - halfH * 0.5}, ${x + gap / 2 + amp} ${cy}, ${x + gap / 2} ${cy} C ${x + gap / 2 - amp} ${cy + halfH * 0.5}, ${x + gap / 2 + amp} ${cy + halfH}, ${x + gap / 2} ${cy + halfH}`}
        fill="none"
        stroke={p.inkHeavy}
        strokeWidth="1.3"
      />
      <path
        d={`M ${x + gap / 2} ${cy - halfH} C ${x + gap / 2 + amp + 2} ${cy - halfH * 0.7}, ${x + gap / 2 + amp + 2} ${cy - halfH * 0.25}, ${x + gap / 2} ${cy} C ${x + gap / 2 + amp} ${cy}, ${x + gap / 2 - amp} ${cy - halfH * 0.5}, ${x + gap / 2} ${cy - halfH} Z`}
        fill={`url(#isoHatchTight-${uid})`}
        stroke={p.inkThin}
        strokeWidth="0.6"
      />
    </g>
  );
};

/** Authentic ISO Third-Angle Projection icon for engineering drawing title blocks */
export const ThirdAngleProjectionSymbol: React.FC<{
  x: number;
  y: number;
  p: DraftingPalette;
}> = ({ x, y, p }) => (
  <g transform={`translate(${x}, ${y})`}>
    {/* Centerline crosshair */}
    <line x1="0" y1="12" x2="54" y2="12" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="6 2 1.5 2" />
    <line x1="42" y1="0" x2="42" y2="24" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="6 2 1.5 2" />
    {/* Truncated cone (side view) */}
    <polygon points="4,7 22,3 22,21 4,17" fill="none" stroke={p.inkHeavy} strokeWidth="1" />
    {/* Concentric circles (end view) */}
    <circle cx="42" cy="12" r="9" fill="none" stroke={p.inkHeavy} strokeWidth="1" />
    <circle cx="42" cy="12" r="5" fill="none" stroke={p.inkHeavy} strokeWidth="1" />
  </g>
);

/** Crisp ISO 129 Linear Dimension Line with extension gaps & overshoot */
export const IsoDimensionLine: React.FC<{
  x1: number;
  x2: number;
  yDim: number;
  yRef1: number;
  yRef2?: number;
  label: string;
  uid: string;
  p: DraftingPalette;
  color?: string;
  bg?: string;
  textYOffset?: number;
  labelWidth?: number;
}> = ({ x1, x2, yDim, yRef1, yRef2, label, uid, p, color, bg, labelWidth }) => {
  const stroke = color || p.dimInk;
  const fillBg = bg || p.dimBg;
  const ref2 = yRef2 ?? yRef1;
  const dir1 = yDim < yRef1 ? -1 : 1;
  const dir2 = yDim < ref2 ? -1 : 1;
  const midX = (x1 + x2) / 2;
  const estW = labelWidth ?? Math.max(72, label.length * 7.6 + 14);
  const useInkArrow = stroke === p.inkHeavy;

  return (
    <g>
      {/* Thin extension lines with 3px ISO gap & 5px overshoot */}
      <line x1={x1} y1={yRef1 + dir1 * 3} x2={x1} y2={yDim + dir1 * 5} stroke={p.inkThin} strokeWidth="0.65" />
      <line x1={x2} y1={ref2 + dir2 * 3} x2={x2} y2={yDim + dir2 * 5} stroke={p.inkThin} strokeWidth="0.65" />
      {/* Thin dimension line with slim filled ISO arrows */}
      <line
        x1={x1 + 1}
        y1={yDim}
        x2={x2 - 1}
        y2={yDim}
        stroke={stroke}
        strokeWidth="0.9"
        markerStart={`url(#${useInkArrow ? 'isoArrInkStart' : 'isoArrStart'}-${uid})`}
        markerEnd={`url(#${useInkArrow ? 'isoArrInkEnd' : 'isoArrEnd'}-${uid})`}
      />
      {/* Clean knockout box for text so dimension line breaks neatly around lettering */}
      <rect x={midX - estW / 2} y={yDim - 8.5} width={estW} height="17" fill={fillBg} />
      <text
        x={midX}
        y={yDim + 4}
        textAnchor="middle"
        fill={stroke}
        fontSize="12"
        fontWeight="600"
        fontFamily='"IBM Plex Mono", monospace'
      >
        {label}
      </text>
    </g>
  );
};
