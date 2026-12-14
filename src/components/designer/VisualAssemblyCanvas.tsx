import React, { useId, useMemo, useState } from 'react';
import { Eye, Layers, Maximize2, Moon, Sun, ZoomIn } from 'lucide-react';
import {
  ChainNode,
  ComponentGeometryAngle,
  HoseAssemblyDesign,
  ThreadStandardKey,
} from '../../types/designer';
import { lookupThreadProfile } from '../../data/designerTechnicalDb';

export type TechnicalViewMode = 'ASSEMBLED' | 'EXPLODED' | 'CONNECTION_DETAIL';
export type DrawingTheme = 'BLUEPRINT' | 'WORKSHOP_LIGHT';

interface VisualAssemblyCanvasProps {
  design: HoseAssemblyDesign;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  dimensionsVerifiedFromDataLayer?: boolean;
}

interface ExplodedPartItem {
  id: number;
  label: string;
  code: string;
  subSpec: string;
  x: number;
  w: number;
  role: 'port' | 'adapter' | 'nut' | 'ferrule' | 'insert' | 'hose';
  geometry?: ComponentGeometryAngle;
}

interface CadPalette {
  bg: string;
  gridMinor: string;
  gridMajor: string;
  border: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  dimColor: string;
  dimBg: string;
  centerline: string;
  accentSeal: string;
  accentWarn: string;
  accentFlow: string;
  steelTop: string;
  steelMid: string;
  steelBot: string;
  steelStroke: string;
  nutTop: string;
  nutMid: string;
  nutBot: string;
  nutStroke: string;
  ferruleTop: string;
  ferruleMid: string;
  ferruleBot: string;
  ferruleStroke: string;
  hoseTop: string;
  hoseMid: string;
  hoseBot: string;
  hoseStroke: string;
  boreFill: string;
  hatchStroke: string;
  cardBg: string;
}

function getCadPalette(theme: DrawingTheme): CadPalette {
  if (theme === 'WORKSHOP_LIGHT') {
    return {
      bg: '#FFFFFF',
      gridMinor: '#F5F3EF',
      gridMajor: '#E5E1D8',
      border: '#1A1917',
      inkPrimary: '#1A1917',
      inkSecondary: '#43403A',
      inkMuted: '#6F6A61',
      dimColor: '#0F7D6F',
      dimBg: '#ECFDF9',
      centerline: '#0C655A',
      accentSeal: '#0D6E62',
      accentWarn: '#D97706',
      accentFlow: '#059669',
      steelTop: '#E5E1D8',
      steelMid: '#D6D1C7',
      steelBot: '#A09B92',
      steelStroke: '#2E2C28',
      nutTop: '#D5F5EF',
      nutMid: '#8EE3D4',
      nutBot: '#4FC9B6',
      nutStroke: '#095248',
      ferruleTop: '#FEF3C7',
      ferruleMid: '#F59E0B',
      ferruleBot: '#B45309',
      ferruleStroke: '#78350F',
      hoseTop: '#4D4942',
      hoseMid: '#24221F',
      hoseBot: '#141311',
      hoseStroke: '#0D0C0B',
      boreFill: '#FAF9F6',
      hatchStroke: '#6F6A61',
      cardBg: '#FAF9F6',
    };
  }
  return {
    bg: '#0D0C0B',
    gridMinor: '#161513',
    gridMajor: '#22211E',
    border: '#2E2C28',
    inkPrimary: '#EEEBE6',
    inkSecondary: '#C8C3BA',
    inkMuted: '#A09B92',
    dimColor: '#4FC9B6',
    dimBg: '#122220',
    centerline: '#0F7D6F',
    accentSeal: '#7AE0CF',
    accentWarn: '#FBBF24',
    accentFlow: '#34D399',
    steelTop: '#A09B92',
    steelMid: '#5A564E',
    steelBot: '#2E2C28',
    steelStroke: '#D6D1C7',
    nutTop: '#4FC9B6',
    nutMid: '#0F7D6F',
    nutBot: '#095248',
    nutStroke: '#9BE8DB',
    ferruleTop: '#FBBF24',
    ferruleMid: '#B45309',
    ferruleBot: '#78350F',
    ferruleStroke: '#FDE68A',
    hoseTop: '#3A3732',
    hoseMid: '#22211E',
    hoseBot: '#141311',
    hoseStroke: '#78736A',
    boreFill: '#080706',
    hatchStroke: '#5A564E',
    cardBg: '#1A1917',
  };
}

function SharedCadDefs({ uid, p }: { uid: string; p: CadPalette }) {
  return (
    <defs>
      <pattern id={`cadMinor-${uid}`} width="16" height="16" patternUnits="userSpaceOnUse">
        <path d="M 16 0 L 0 0 0 16" fill="none" stroke={p.gridMinor} strokeWidth="0.6" />
      </pattern>
      <pattern id={`cadMajor-${uid}`} width="80" height="80" patternUnits="userSpaceOnUse">
        <rect width="80" height="80" fill={`url(#cadMinor-${uid})`} />
        <path d="M 80 0 L 0 0 0 80" fill="none" stroke={p.gridMajor} strokeWidth="0.9" />
      </pattern>
      <pattern id={`hatch45-${uid}`} width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="7" stroke={p.hatchStroke} strokeWidth="1" />
      </pattern>
      <pattern id={`hoseBraid-${uid}`} width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M 0 10 L 10 0 M -2 2 L 2 -2 M 8 12 L 12 8" stroke="#78736A" strokeWidth="0.9" opacity="0.35" />
        <path d="M 0 0 L 10 10 M 8 -2 L 12 2 M -2 8 L 2 12" stroke="#A09B92" strokeWidth="0.6" opacity="0.22" />
      </pattern>

      <linearGradient id={`steelCyl-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={p.steelMid} />
        <stop offset="28%" stopColor={p.steelTop} />
        <stop offset="65%" stopColor={p.steelMid} />
        <stop offset="100%" stopColor={p.steelBot} />
      </linearGradient>
      <linearGradient id={`steelCylH-${uid}`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor={p.steelMid} />
        <stop offset="30%" stopColor={p.steelTop} />
        <stop offset="70%" stopColor={p.steelMid} />
        <stop offset="100%" stopColor={p.steelBot} />
      </linearGradient>
      <linearGradient id={`nutGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={p.nutMid} />
        <stop offset="25%" stopColor={p.nutTop} />
        <stop offset="65%" stopColor={p.nutMid} />
        <stop offset="100%" stopColor={p.nutBot} />
      </linearGradient>
      <linearGradient id={`ferruleGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={p.ferruleMid} />
        <stop offset="28%" stopColor={p.ferruleTop} />
        <stop offset="68%" stopColor={p.ferruleMid} />
        <stop offset="100%" stopColor={p.ferruleBot} />
      </linearGradient>
      <linearGradient id={`hoseGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={p.hoseMid} />
        <stop offset="24%" stopColor={p.hoseTop} />
        <stop offset="70%" stopColor={p.hoseMid} />
        <stop offset="100%" stopColor={p.hoseBot} />
      </linearGradient>

      <marker id={`isoArrowEnd-${uid}`} markerWidth="9" markerHeight="6" refX="8" refY="3" orient="auto">
        <path d="M0,0.5 L8.5,3 L0,5.5 L1.5,3 Z" fill={p.dimColor} />
      </marker>
      <marker id={`isoArrowStart-${uid}`} markerWidth="9" markerHeight="6" refX="1" refY="3" orient="auto">
        <path d="M9,0.5 L0.5,3 L9,5.5 L7.5,3 Z" fill={p.dimColor} />
      </marker>
      <marker id={`flowArrow-${uid}`} markerWidth="9" markerHeight="7" refX="7" refY="3.5" orient="auto">
        <path d="M0,0.5 L8,3.5 L0,6.5 Z" fill={p.accentFlow} />
      </marker>
      <marker id={`leaderDot-${uid}`} markerWidth="5" markerHeight="5" refX="2.5" refY="2.5">
        <circle cx="2.5" cy="2.5" r="2" fill={p.dimColor} />
      </marker>
    </defs>
  );
}

/** Precision 3-facet Hex Swivel Nut or Rigid Hex Body */
function HexNutSilhouette({
  x,
  y,
  w,
  h,
  uid,
  p,
  variant = 'nut',
  vertical = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  uid: string;
  p: CadPalette;
  variant?: 'nut' | 'steel';
  vertical?: boolean;
}) {
  const fill = variant === 'nut' ? `url(#nutGrad-${uid})` : `url(#steelCyl-${uid})`;
  const stroke = variant === 'nut' ? p.nutStroke : p.steelStroke;

  if (vertical) {
    const x1 = x;
    const x2 = x + w;
    const f1 = x + w * 0.23;
    const f2 = x + w * 0.77;
    return (
      <g>
        <polygon
          points={`${x1 + 3},${y} ${x2 - 3},${y} ${x2},${y + 3} ${x2},${y + h - 3} ${x2 - 3},${y + h} ${x1 + 3},${y + h} ${x1},${y + h - 3} ${x1},${y + 3}`}
          fill={fill}
          stroke={stroke}
          strokeWidth="1.25"
        />
        <line x1={f1} y1={y} x2={f1} y2={y + h} stroke={stroke} strokeWidth="0.9" opacity="0.85" />
        <line x1={f2} y1={y} x2={f2} y2={y + h} stroke={stroke} strokeWidth="0.9" opacity="0.85" />
      </g>
    );
  }

  const f1 = y + h * 0.24;
  const f2 = y + h * 0.76;
  return (
    <g>
      {/* Chamfered outer hex silhouette */}
      <polygon
        points={`${x + 3},${y} ${x + w - 3},${y} ${x + w},${y + 3} ${x + w},${y + h - 3} ${x + w - 3},${y + h} ${x + 3},${y + h} ${x},${y + h - 3} ${x},${y + 3}`}
        fill={fill}
        stroke={stroke}
        strokeWidth="1.25"
      />
      {/* 3-facet hex flat lines */}
      <line x1={x} y1={f1} x2={x + w} y2={f1} stroke={stroke} strokeWidth="0.9" opacity="0.85" />
      <line x1={x} y1={f2} x2={x + w} y2={f2} stroke={stroke} strokeWidth="0.9" opacity="0.85" />
      {/* Subtle wrench flat highlight */}
      <line x1={x + 4} y1={f1 + 3} x2={x + w - 4} y2={f1 + 3} stroke="#FFFFFF" strokeWidth="0.8" opacity="0.25" />
    </g>
  );
}

/** Machined Thread Serrations helper */
function ThreadProfileTicks({
  x,
  yTop,
  yBot,
  length,
  pitch = 6,
  taperSlope = 0,
  stroke,
}: {
  x: number;
  yTop: number;
  yBot: number;
  length: number;
  pitch?: number;
  taperSlope?: number;
  stroke: string;
}) {
  const count = Math.max(3, Math.floor(length / pitch));
  const topPts: string[] = [];
  const botPts: string[] = [];
  for (let i = 0; i <= count; i++) {
    const px = x + i * pitch;
    const taperDy = i * pitch * taperSlope;
    const peak = i % 2 === 0 ? 0 : -3.2;
    topPts.push(`${px.toFixed(1)},${(yTop + taperDy + peak).toFixed(1)}`);
    botPts.push(`${px.toFixed(1)},${(yBot - taperDy - peak).toFixed(1)}`);
  }
  return (
    <g fill="none" stroke={stroke} strokeWidth="1.15" strokeLinejoin="round">
      <polyline points={topPts.join(' ')} />
      <polyline points={botPts.join(' ')} />
    </g>
  );
}

/** Crimp Ferrule / Socket with chamfered lip & skive/compression flutes */
function CrimpFerruleSilhouette({
  x,
  cy,
  w,
  h,
  uid,
  p,
  side,
}: {
  x: number;
  cy: number;
  w: number;
  h: number;
  uid: string;
  p: CadPalette;
  side: 'left' | 'right';
}) {
  const top = cy - h / 2;
  const bot = cy + h / 2;
  const chamfer = 4;
  const collarW = 10;
  const d =
    side === 'left'
      ? `M ${x + chamfer} ${top} L ${x + collarW} ${top} L ${x + collarW} ${top + 2.5} L ${x + w - chamfer} ${top + 2.5} L ${x + w} ${top + chamfer + 2.5} L ${x + w} ${bot - chamfer - 2.5} L ${x + w - chamfer} ${bot - 2.5} L ${x + collarW} ${bot - 2.5} L ${x + collarW} ${bot} L ${x + chamfer} ${bot} L ${x} ${bot - chamfer} L ${x} ${top + chamfer} Z`
      : `M ${x + chamfer} ${top + 2.5} L ${x + w - collarW} ${top + 2.5} L ${x + w - collarW} ${top} L ${x + w - chamfer} ${top} L ${x + w} ${top + chamfer} L ${x + w} ${bot - chamfer} L ${x + w - chamfer} ${bot} L ${x + w - collarW} ${bot} L ${x + w - collarW} ${bot - 2.5} L ${x + chamfer} ${bot - 2.5} L ${x} ${bot - chamfer - 2.5} L ${x} ${top + chamfer + 2.5} Z`;

  const fluteStart = side === 'left' ? x + 19 : x + 11;
  return (
    <g>
      <path d={d} fill={`url(#ferruleGrad-${uid})`} stroke={p.ferruleStroke} strokeWidth="1.3" />
      {[0, 1, 2, 3].map((k) => {
        const fx = fluteStart + k * 10;
        return (
          <g key={k}>
            <line x1={fx} y1={top + 3.5} x2={fx} y2={bot - 3.5} stroke={p.ferruleBot} strokeWidth="1.8" opacity="0.85" />
            <line x1={fx + 1.4} y1={top + 4} x2={fx + 1.4} y2={bot - 4} stroke="#FFFFFF" strokeWidth="0.7" opacity="0.45" />
          </g>
        );
      })}
    </g>
  );
}

/** Sealing Nose / End Feature per Thread Standard */
function FittingConnectionHead({
  x,
  cy,
  side,
  standard,
  gender,
  uid,
  p,
}: {
  x: number;
  cy: number;
  side: 'left' | 'right';
  standard: ThreadStandardKey;
  gender: string;
  uid: string;
  p: CadPalette;
}) {
  const dir = side === 'left' ? -1 : 1;

  if (standard === 'SAE_FLANGE_61' || standard === 'SAE_FLANGE_62') {
    const headThick = standard === 'SAE_FLANGE_62' ? 14 : 10;
    const headX = dir < 0 ? x - headThick : x;
    return (
      <g>
        <rect
          x={headX}
          y={cy - 30}
          width={headThick}
          height={60}
          rx="1.5"
          fill={`url(#steelCyl-${uid})`}
          stroke={p.steelStroke}
          strokeWidth="1.35"
        />
        {/* Face O-ring groove dot */}
        <circle cx={dir < 0 ? headX + 1.5 : headX + headThick - 1.5} cy={cy - 17} r="2.8" fill={p.accentFlow} stroke={p.steelStroke} strokeWidth="0.7" />
        <circle cx={dir < 0 ? headX + 1.5 : headX + headThick - 1.5} cy={cy + 17} r="2.8" fill={p.accentFlow} stroke={p.steelStroke} strokeWidth="0.7" />
        {/* Flange shoulder step */}
        <rect
          x={dir < 0 ? x : x - 8}
          y={cy - 17}
          width={8}
          height={34}
          fill={`url(#steelCyl-${uid})`}
          stroke={p.steelStroke}
          strokeWidth="1.1"
        />
      </g>
    );
  }

  // Male threaded nose vs Female Swivel Nut
  if (gender === 'MALE') {
    const threadLen = 22;
    const noseLen = standard === 'JIC_37' ? 10 : standard === 'SAE_ORFS' ? 4 : 6;
    const startX = dir < 0 ? x - threadLen : x;
    const noseTipX = dir < 0 ? startX - noseLen : startX + threadLen + noseLen;
    const threadStartX = dir < 0 ? startX : startX;
    return (
      <g>
        <rect
          x={startX}
          y={cy - 15}
          width={threadLen}
          height={30}
          fill={`url(#steelCyl-${uid})`}
          stroke={p.steelStroke}
          strokeWidth="1.15"
        />
        <ThreadProfileTicks
          x={threadStartX + 2}
          yTop={cy - 15}
          yBot={cy + 15}
          length={threadLen - 4}
          pitch={5.5}
          taperSlope={standard === 'NPT' || standard === 'BSPT' ? 0.08 * -dir : 0}
          stroke={p.steelStroke}
        />
        {standard === 'SAE_ORFS' ? (
          <g>
            <line x1={noseTipX} y1={cy - 15} x2={noseTipX} y2={cy + 15} stroke={p.accentFlow} strokeWidth="2.2" />
            <circle cx={noseTipX} cy={cy - 9} r="2.3" fill={p.accentFlow} />
            <circle cx={noseTipX} cy={cy + 9} r="2.3" fill={p.accentFlow} />
          </g>
        ) : (
          <polygon
            points={
              dir < 0
                ? `${startX},${cy - 15} ${noseTipX},${cy - 8} ${noseTipX},${cy + 8} ${startX},${cy + 15}`
                : `${startX + threadLen},${cy - 15} ${noseTipX},${cy - 8} ${noseTipX},${cy + 8} ${startX + threadLen},${cy + 15}`
            }
            fill={`url(#steelCyl-${uid})`}
            stroke={p.accentSeal}
            strokeWidth="1.25"
          />
        )}
      </g>
    );
  }

  // Female Swivel Nut (standard)
  const nutW = 28;
  const nutX = dir < 0 ? x - nutW : x;
  return (
    <g>
      <HexNutSilhouette x={nutX} y={cy - 22} w={nutW} h={44} uid={uid} p={p} variant="nut" />
      {/* Swivel nose relief ring */}
      <rect
        x={dir < 0 ? nutX - 4 : nutX + nutW}
        y={cy - 14}
        width={4}
        height={28}
        fill={`url(#steelCyl-${uid})`}
        stroke={p.steelStroke}
        strokeWidth="1"
      />
      {standard === 'SAE_ORFS' && (
        <line
          x1={dir < 0 ? nutX - 4 : nutX + nutW + 4}
          y1={cy - 14}
          x2={dir < 0 ? nutX - 4 : nutX + nutW + 4}
          y2={cy + 14}
          stroke={p.accentFlow}
          strokeWidth="2.2"
        />
      )}
    </g>
  );
}

/** Precision Orthographic Connection Detail Cross-Section Cutaway */
function renderThreadDetailProfile(
  standard: ThreadStandardKey,
  dashSize: string,
  gender: string,
  endLabel: string,
  uid: string,
  p: CadPalette
) {
  const profile = lookupThreadProfile(standard, dashSize);
  const specLine = profile ? `${profile.threadDesignation} (${profile.pitchOrTpi})` : `${dashSize} Unspecified`;
  const sealLine = profile ? profile.sealingMethod : 'Requires measurement / thread pitch gauge verification';
  const odLine = profile?.maleOdMm
    ? `Male OD ${profile.maleOdMm} mm · Female ID ${profile.femaleIdMm ?? '—'} mm`
    : 'Verify dimensions per ISO/SAE table';

  const cy = 148;

  return (
    <svg
      viewBox="0 0 740 310"
      className="w-full h-auto rounded-lg border"
      style={{ backgroundColor: p.bg, borderColor: p.border }}
    >
      <SharedCadDefs uid={uid} p={p} />
      <rect width="740" height="310" fill={`url(#cadMajor-${uid})`} />
      <rect x="10" y="10" width="720" height="290" fill="none" stroke={p.border} strokeWidth="1.2" />

      {/* Centerline Datum */}
      <line x1="28" y1={cy} x2="712" y2={cy} stroke={p.centerline} strokeWidth="0.9" strokeDasharray="14 4 3 4" opacity="0.75" />

      {/* Top Engineering Strip */}
      <rect x="10" y="10" width="720" height="42" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
      <text x="22" y="27" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
        {endLabel} SECTION A-A · {standard.replace(/_/g, ' ')} {dashSize} ({gender})
      </text>
      <text x="22" y="44" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
        {specLine}  |  {odLine}
      </text>
      <text x="718" y="27" textAnchor="end" fill={p.inkSecondary} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
        HALF-SECTION (NTS)
      </text>

      {/* JIC 37° / SAE 45° / Komatsu 30° / BSPP 60° Conical Seat Cutaways */}
      {(standard === 'JIC_37' || standard === 'BSPP' || standard === 'KOMATSU_30' || standard === 'JIS_30_BSPP') && (() => {
        const coneLabel =
          standard === 'JIC_37'
            ? '37° FLARE (74° INCL.)'
            : standard === 'KOMATSU_30' || standard === 'JIS_30_BSPP'
              ? '30° FLARE (60° INCL.)'
              : '60° INTERNAL CONE';
        const isInternalCone = standard === 'BSPP' || standard === 'KOMATSU_30';
        return (
          <g>
            {/* Left Half: Male Port/Adapter Half-Section */}
            <path
              d={
                isInternalCone
                  ? `M 85 88 L 135 88 L 135 102 L 285 102 L 285 114 L 254 130 L 254 166 L 285 182 L 285 194 L 135 194 L 135 208 L 85 208 Z`
                  : `M 85 88 L 135 88 L 135 102 L 252 102 L 292 126 L 292 170 L 252 194 L 135 194 L 135 208 L 85 208 Z`
              }
              fill={`url(#steelCyl-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1.4"
            />
            {/* Top half cross-section hatch */}
            <path
              d={
                isInternalCone
                  ? `M 85 88 L 135 88 L 135 102 L 285 102 L 285 114 L 254 130 L 85 130 Z`
                  : `M 85 88 L 135 88 L 135 102 L 252 102 L 292 126 L 292 130 L 85 130 Z`
              }
              fill={`url(#hatch45-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1"
            />
            {/* Fluid bore */}
            <rect x="85" y="130" width={isInternalCone ? 170 : 207} height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            {/* External threads */}
            <ThreadProfileTicks x={148} yTop={102} yBot={194} length={100} pitch={7} stroke={p.steelStroke} />

            {/* Highlighted Sealing Cone */}
            {isInternalCone ? (
              <>
                <line x1="285" y1="114" x2="254" y2="130" stroke={p.accentSeal} strokeWidth="3" />
                <line x1="285" y1="182" x2="254" y2="166" stroke={p.accentSeal} strokeWidth="3" />
              </>
            ) : (
              <>
                <line x1="252" y1="102" x2="292" y2="126" stroke={p.accentSeal} strokeWidth="3" />
                <line x1="252" y1="194" x2="292" y2="170" stroke={p.accentSeal} strokeWidth="3" />
              </>
            )}

            {/* Caliper Male OD extension lines */}
            {profile?.maleOdMm && (
              <g>
                <line x1="196" y1="74" x2="196" y2="100" stroke={p.dimColor} strokeWidth="0.8" strokeDasharray="3 2" />
                <line x1="196" y1="196" x2="196" y2="224" stroke={p.dimColor} strokeWidth="0.8" strokeDasharray="3 2" />
                <line
                  x1="196"
                  y1="78"
                  x2="196"
                  y2="218"
                  stroke={p.dimColor}
                  strokeWidth="1"
                  markerStart={`url(#isoArrowStart-${uid})`}
                  markerEnd={`url(#isoArrowEnd-${uid})`}
                />
                <rect x="24" y="138" width="110" height="22" rx="2" fill={p.dimBg} stroke={p.dimColor} strokeWidth="0.8" />
                <text x="79" y="153" textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  OD {profile.maleOdMm} mm
                </text>
              </g>
            )}

            {/* Right Half: Female Swivel Nut + Mating Insert Nose */}
            <path
              d="M 390 82 L 492 82 L 492 106 L 456 106 L 456 190 L 492 190 L 492 214 L 390 214 L 390 190 L 434 190 L 434 106 L 390 106 Z"
              fill={`url(#nutGrad-${uid})`}
              stroke={p.nutStroke}
              strokeWidth="1.4"
            />
            <path
              d={
                isInternalCone
                  ? `M 398 130 L 444 114 L 620 114 L 620 182 L 444 182 L 398 166 Z`
                  : `M 410 128 L 445 106 L 620 106 L 620 190 L 445 190 L 410 168 Z`
              }
              fill={`url(#steelCyl-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1.35"
            />
            <rect x="410" y="132" width="210" height="32" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <line
              x1={isInternalCone ? 398 : 410}
              y1={isInternalCone ? 130 : 128}
              x2={isInternalCone ? 444 : 445}
              y2={isInternalCone ? 114 : 106}
              stroke={p.accentWarn}
              strokeWidth="2.5"
            />
            <line
              x1={isInternalCone ? 398 : 410}
              y1={isInternalCone ? 166 : 168}
              x2={isInternalCone ? 444 : 445}
              y2={isInternalCone ? 182 : 190}
              stroke={p.accentWarn}
              strokeWidth="2.5"
            />

            {/* Callout Annotations */}
            <line x1="272" y1="112" x2="296" y2="74" stroke={p.accentSeal} strokeWidth="1.1" markerStart={`url(#leaderDot-${uid})`} />
            <text x="302" y="77" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {coneLabel}
            </text>
            <line x1="432" y1="110" x2="462" y2="74" stroke={p.accentWarn} strokeWidth="1.1" />
            <text x="468" y="77" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              MATING SWIVEL SEAT
            </text>
          </g>
        );
      })()}

      {/* SAE ORFS Flat Face + Groove O-Ring */}
      {standard === 'SAE_ORFS' && (
        <g>
          <path
            d="M 85 88 L 135 88 L 135 100 L 285 100 L 285 196 L 135 196 L 135 208 L 85 208 Z"
            fill={`url(#steelCyl-${uid})`}
            stroke={p.steelStroke}
            strokeWidth="1.4"
          />
          <rect x="85" y="100" width="200" height="30" fill={`url(#hatch45-${uid})`} />
          <rect x="85" y="130" width="200" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <ThreadProfileTicks x={148} yTop={100} yBot={196} length={112} pitch={7} stroke={p.steelStroke} />
          {/* O-Ring Groove */}
          <rect x="275" y="109" width="10" height="12" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <rect x="275" y="175" width="10" height="12" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <circle cx="282" cy="115" r="5.5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1.1" />
          <circle cx="282" cy="181" r="5.5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1.1" />
          <line x1="288" y1="90" x2="288" y2="206" stroke={p.accentSeal} strokeWidth="1.5" strokeDasharray="4 3" />

          {/* Female ORFS Flat Sleeve */}
          <path
            d="M 380 82 L 486 82 L 486 104 L 450 104 L 450 192 L 486 192 L 486 214 L 380 214 L 380 192 L 424 192 L 424 104 L 380 104 Z"
            fill={`url(#nutGrad-${uid})`}
            stroke={p.nutStroke}
            strokeWidth="1.4"
          />
          <rect x="404" y="102" width="212" height="92" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.35" />
          <rect x="404" y="130" width="212" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <line x1="404" y1="102" x2="404" y2="194" stroke={p.accentWarn} strokeWidth="2.8" />

          <line x1="282" y1="108" x2="296" y2="74" stroke={p.accentFlow} strokeWidth="1.1" />
          <text x="110" y="74" fill={p.accentFlow} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            0° FLAT FACE + O-RING GROOVE
          </text>
          <text x="412" y="74" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            DROP-IN FLAT SHOULDER SLEEVE
          </text>
        </g>
      )}

      {/* NPT / BSPT 1:16 Tapered Thread Interference */}
      {(standard === 'NPT' || standard === 'BSPT') && (
        <g>
          <path
            d="M 85 88 L 135 88 L 135 98 L 285 110 L 285 186 L 135 198 L 135 208 L 85 208 Z"
            fill={`url(#steelCyl-${uid})`}
            stroke={p.steelStroke}
            strokeWidth="1.4"
          />
          <path
            d="M 85 88 L 135 88 L 135 98 L 285 110 L 285 130 L 85 130 Z"
            fill={`url(#hatch45-${uid})`}
          />
          <rect x="85" y="130" width="200" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <ThreadProfileTicks
            x={145}
            yTop={99}
            yBot={197}
            length={130}
            pitch={7}
            taperSlope={0.085}
            stroke={p.accentWarn}
          />
          <line x1="135" y1="95" x2="285" y2="107" stroke={p.accentSeal} strokeWidth="2.2" />

          {/* Female Tapered Manifold Port */}
          <path
            d="M 380 82 L 620 82 L 620 214 L 380 214 L 380 198 L 535 185 L 535 111 L 380 98 Z"
            fill={`url(#hatch45-${uid})`}
            stroke={p.steelStroke}
            strokeWidth="1.4"
          />
          <rect x="535" y="130" width="85" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <line x1="380" y1="98" x2="535" y2="111" stroke={p.accentWarn} strokeWidth="2" strokeDasharray="5 3" />
          <line x1="380" y1="198" x2="535" y2="185" stroke={p.accentWarn} strokeWidth="2" strokeDasharray="5 3" />

          <text x="90" y="74" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            1:16 TAPER (1°47&apos;) · {standard === 'NPT' ? '60° SELLERS' : '55° WHITWORTH'}
          </text>
          <text x="405" y="74" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            THREAD FLANK INTERFERENCE PORT
          </text>
        </g>
      )}

      {/* SAE ORB / Metric ISO 6149 Boss Stud */}
      {(standard === 'SAE_ORB' || standard === 'METRIC_STRAIGHT') && (
        <g>
          <path
            d="M 85 84 L 145 84 L 145 102 L 165 102 L 165 106 L 285 106 L 285 190 L 165 190 L 165 194 L 145 194 L 145 212 L 85 212 Z"
            fill={`url(#steelCyl-${uid})`}
            stroke={p.steelStroke}
            strokeWidth="1.4"
          />
          <rect x="85" y="130" width="200" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
          <ThreadProfileTicks x={175} yTop={106} yBot={190} length={98} pitch={7} stroke={p.steelStroke} />
          <circle cx="155" cy="100" r="6.5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1.1" />
          <circle cx="155" cy="196" r="6.5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1.1" />

          <path
            d="M 380 80 L 620 80 L 620 216 L 380 216 L 380 198 L 404 188 L 545 188 L 545 108 L 404 108 L 380 98 Z"
            fill={`url(#hatch45-${uid})`}
            stroke={p.steelStroke}
            strokeWidth="1.4"
          />
          <line x1="380" y1="98" x2="404" y2="108" stroke={p.accentSeal} strokeWidth="2.8" />
          <line x1="380" y1="198" x2="404" y2="188" stroke={p.accentSeal} strokeWidth="2.8" />
          <rect x="545" y="130" width="75" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />

          <text x="72" y="72" fill={p.accentFlow} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            UNDERCUT BOSS O-RING + PARALLEL STUD
          </text>
          <text x="392" y="72" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            12°–15° PORT CHAMFER BLOCK
          </text>
        </g>
      )}

      {/* DIN 24° Light (L) & Heavy (S) */}
      {(standard === 'DIN_24_LIGHT' || standard === 'DIN_24_HEAVY') && (() => {
        const isHeavy = standard === 'DIN_24_HEAVY';
        const boreHalf = isHeavy ? 14 : 18;
        return (
          <g>
            <path
              d={`M 85 ${isHeavy ? 84 : 90} L 140 ${isHeavy ? 84 : 90} L 140 98 L 285 98 L 285 ${cy - boreHalf - 18} L 240 ${cy - boreHalf} L 240 ${cy + boreHalf} L 285 ${cy + boreHalf + 18} L 285 198 L 140 198 L 140 ${isHeavy ? 212 : 206} L 85 ${isHeavy ? 212 : 206} Z`}
              fill={`url(#steelCyl-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1.4"
            />
            <rect x="85" y={cy - boreHalf} width="155" height={boreHalf * 2} fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <ThreadProfileTicks x={152} yTop={98} yBot={198} length={120} pitch={7} stroke={p.steelStroke} />
            <line x1="285" y1={cy - boreHalf - 18} x2="240" y2={cy - boreHalf} stroke={p.accentSeal} strokeWidth="3" />
            <line x1="285" y1={cy + boreHalf + 18} x2="240" y2={cy + boreHalf} stroke={p.accentSeal} strokeWidth="3" />

            {/* DKO Swivel & Nose */}
            <path
              d="M 380 82 L 482 82 L 482 104 L 448 104 L 448 192 L 482 192 L 482 214 L 380 214 L 380 190 L 424 190 L 424 106 L 380 106 Z"
              fill={`url(#nutGrad-${uid})`}
              stroke={p.nutStroke}
              strokeWidth="1.4"
            />
            <path
              d={`M 392 ${cy - boreHalf} L 434 ${cy - boreHalf - 18} L 620 ${cy - boreHalf - 18} L 620 ${cy + boreHalf + 18} L 434 ${cy + boreHalf + 18} L 392 ${cy + boreHalf} Z`}
              fill={`url(#steelCyl-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1.35"
            />
            <rect x="392" y={cy - boreHalf + 3} width="228" height={boreHalf * 2 - 6} fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <circle cx="413" cy={cy - boreHalf - 9} r="5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1" />
            <circle cx="413" cy={cy + boreHalf + 9} r="5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1" />

            <text x="90" y="72" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              24° INTERNAL CONE ({isHeavy ? 'HEAVY S' : 'LIGHT L'})
            </text>
            <text x="392" y="72" fill={p.accentFlow} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              DKO SWIVEL NOSE + CAPTIVE O-RING
            </text>
          </g>
        );
      })()}

      {/* SAE Code 61 / Code 62 4-Bolt Split Flange */}
      {(standard === 'SAE_FLANGE_61' || standard === 'SAE_FLANGE_62') && (() => {
        const isC62 = standard === 'SAE_FLANGE_62';
        const headW = isC62 ? 32 : 22;
        const headX = 280 - headW;
        return (
          <g>
            <path
              d={`M 85 112 L ${headX} 112 L ${headX} ${isC62 ? 78 : 86} L 280 ${isC62 ? 78 : 86} L 280 ${isC62 ? 218 : 210} L ${headX} ${isC62 ? 218 : 210} L ${headX} 184 L 85 184 Z`}
              fill={`url(#steelCyl-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1.4"
            />
            <rect x="85" y="130" width="195" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <circle cx="280" cy="108" r="5.5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1.1" />
            <circle cx="280" cy="188" r="5.5" fill={p.accentFlow} stroke="#FFFFFF" strokeWidth="1.1" />

            {isC62 && (
              <rect
                x={headX - 10}
                y="78"
                width="10"
                height="140"
                fill="none"
                stroke={p.accentWarn}
                strokeWidth="1.3"
                strokeDasharray="3 2"
              />
            )}

            {/* Split Clamp Halves Phantom Outline */}
            <rect x={headX - 4} y="64" width={headW + 2} height="16" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1" strokeDasharray="3 2" />
            <rect x={headX - 4} y="216" width={headW + 2} height="16" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1" strokeDasharray="3 2" />

            {/* Manifold 4-Bolt Pad */}
            <rect x="380" y="74" width="230" height="148" fill={`url(#hatch45-${uid})`} stroke={p.steelStroke} strokeWidth="1.4" />
            <rect x="380" y="130" width="230" height="36" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <rect x="380" y="84" width="52" height="14" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <rect x="380" y="198" width="52" height="14" fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
            <line x1="380" y1="74" x2="380" y2="222" stroke={p.accentSeal} strokeWidth="2.8" />

            <text x="80" y="64" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {isC62 ? 'CODE 62 HEAVY HEAD (CAT 14.2 mm)' : 'CODE 61 STD HEAD + O-RING'}
            </text>
            <text x="388" y="64" fill={p.inkSecondary} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              THREADLESS 4-BOLT PORT PAD
            </text>
          </g>
        );
      })()}

      {/* Fallback / Quick Couplers / Banjos / Unspecified */}
      {(standard === 'UNSPECIFIED' ||
        standard === 'BANJO_BSP' ||
        standard === 'BANJO_METRIC' ||
        standard === 'QUICK_COUPLING_ISO_A' ||
        standard === 'QUICK_COUPLING_FLAT_FACE') && (
        <g>
          {standard === 'UNSPECIFIED' ? (
            <g>
              <rect x="115" y="96" width="510" height="104" fill={p.cardBg} stroke={p.accentWarn} strokeWidth="1.6" strokeDasharray="6 4" rx="4" />
              <text x="370" y="140" textAnchor="middle" fill={p.accentWarn} fontSize="13" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                PORT STANDARD UNSPECIFIED — VERIFY THREAD &amp; SEAT ANGLE
              </text>
              <text x="370" y="166" textAnchor="middle" fill={p.inkSecondary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Measure crest OD + verify TPI/pitch + inspect flare cone
              </text>
            </g>
          ) : standard.startsWith('BANJO') ? (
            <g>
              <circle cx="240" cy={cy} r="52" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.6" />
              <circle cx="240" cy={cy} r="28" fill={p.boreFill} stroke={p.accentSeal} strokeWidth="2" />
              <rect x="292" y={cy - 18} width="120" height="36" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.4" />
              <text x="270" y="72" textAnchor="middle" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                RADIAL BANJO RING + BONDED WASHERS
              </text>
            </g>
          ) : (
            <g>
              <rect x="140" y="106" width="160" height="84" rx="4" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.5" />
              <rect x="390" y="98" width="175" height="100" rx="4" fill={`url(#nutGrad-${uid})`} stroke={p.nutStroke} strokeWidth="1.5" />
              <line x1="300" y1="106" x2="300" y2="190" stroke={p.accentFlow} strokeWidth="3" />
              <text x="370" y="74" textAnchor="middle" fill={p.accentFlow} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {standard === 'QUICK_COUPLING_FLAT_FACE' ? 'ISO 16028 FLAT-FACE NON-SPILL COUPLING' : 'ISO 7241 POPPET QUICK COUPLING'}
              </text>
            </g>
          )}
        </g>
      )}

      {/* CAD Specification Footer Strip */}
      <rect x="10" y="250" width="720" height="50" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
      <text x="22" y="271" fill={p.inkPrimary} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
        SEALING: {sealLine}
      </text>
      <text x="22" y="291" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
        SEAT: {profile?.seatAngleDeg !== null && profile?.seatAngleDeg !== undefined ? `${profile.seatAngleDeg}° Half-Angle` : profile?.taperRatio || 'Verify'}  ·  MAX WP: {profile ? `${profile.maxRecommendedPsi} PSI (${profile.maxRecommendedBar} bar)` : 'Per Fitting Table'}
      </text>
    </svg>
  );
}

/** Mechanical CAD Shape Renderer for Exploded Assembly Components */
function ExplodedComponentShape({
  part,
  cy,
  uid,
  p,
}: {
  part: ExplodedPartItem;
  cy: number;
  uid: string;
  p: CadPalette;
}) {
  const { x, w, role } = part;

  if (role === 'port') {
    return (
      <g>
        <rect x={x} y={cy - 42} width={w} height={84} fill={`url(#hatch45-${uid})`} stroke={p.steelStroke} strokeWidth="1.4" />
        <rect x={x + 12} y={cy - 18} width={w - 12} height={36} fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1.1" />
        <text x={x + w / 2} y={cy + 4} textAnchor="middle" fill={p.inkPrimary} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
          {part.code}
        </text>
      </g>
    );
  }

  if (role === 'adapter') {
    return (
      <g>
        <rect x={x + 4} y={cy - 16} width={w - 8} height={32} fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.2" />
        <ThreadProfileTicks x={x + 6} yTop={cy - 16} yBot={cy + 16} length={16} pitch={4.5} stroke={p.steelStroke} />
        <ThreadProfileTicks x={x + w - 22} yTop={cy - 16} yBot={cy + 16} length={16} pitch={4.5} stroke={p.steelStroke} />
        <HexNutSilhouette x={x + w / 2 - 14} y={cy - 24} w={28} h={48} uid={uid} p={p} variant="steel" />
        <text x={x + w / 2} y={cy + 40} textAnchor="middle" fill={p.inkSecondary} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
          {part.code.slice(0, 11)}
        </text>
      </g>
    );
  }

  if (role === 'nut') {
    return (
      <g>
        <HexNutSilhouette x={x + 12} y={cy - 26} w={w - 24} h={52} uid={uid} p={p} variant="nut" />
        <rect x={x + 4} y={cy - 14} width={8} height={28} fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1" />
        <rect x={x + w - 12} y={cy - 13} width={8} height={26} fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1" />
        <text x={x + w / 2} y={cy + 42} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
          {part.code.slice(0, 11)}
        </text>
      </g>
    );
  }

  if (role === 'insert') {
    return (
      <g>
        {/* Stepped multi-barb hose nipple */}
        <rect x={x + 4} y={cy - 15} width={16} height={30} fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.2" />
        {[0, 1, 2, 3].map((b) => {
          const bx = x + 20 + b * 11;
          return (
            <polygon
              key={b}
              points={`${bx},${cy - 13} ${bx + 9},${cy - 10} ${bx + 9},${cy + 10} ${bx},${cy + 13}`}
              fill={`url(#steelCyl-${uid})`}
              stroke={p.steelStroke}
              strokeWidth="1.1"
            />
          );
        })}
      </g>
    );
  }

  if (role === 'ferrule') {
    return (
      <g>
        <CrimpFerruleSilhouette x={x + 4} cy={cy} w={w - 8} h={54} uid={uid} p={p} side="left" />
        <text x={x + w / 2} y={cy + 42} textAnchor="middle" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
          {part.code.slice(0, 11)}
        </text>
      </g>
    );
  }

  // Hose cutaway body showing cover + wire braid step + inner tube
  return (
    <g>
      <rect x={x} y={cy - 24} width={w - 34} height={48} rx="2" fill={`url(#hoseGrad-${uid})`} stroke={p.hoseStroke} strokeWidth="1.4" />
      <rect x={x + w - 34} y={cy - 20} width={22} height={40} fill={p.steelBot} stroke={p.steelStroke} strokeWidth="1" />
      <rect x={x + w - 34} y={cy - 20} width={22} height={40} fill={`url(#hoseBraid-${uid})`} />
      <rect x={x + w - 12} y={cy - 15} width={14} height={30} fill={p.boreFill} stroke={p.steelStroke} strokeWidth="1" />
      <text x={x + (w - 34) / 2} y={cy + 4} textAnchor="middle" fill="#EEEBE6" fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
        {part.code}
      </text>
    </g>
  );
}

export const VisualAssemblyCanvas: React.FC<VisualAssemblyCanvasProps> = ({
  design,
  svgRef,
  dimensionsVerifiedFromDataLayer = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const [viewMode, setViewMode] = useState<TechnicalViewMode>('ASSEMBLED');
  const [drawingTheme, setDrawingTheme] = useState<DrawingTheme>('BLUEPRINT');
  const [detailEnd, setDetailEnd] = useState<'A' | 'B'>('A');
  const [zoomScale, setZoomScale] = useState<number>(1);

  const p = useMemo(() => getCadPalette(drawingTheme), [drawingTheme]);

  const explodedParts = useMemo<ExplodedPartItem[]>(() => {
    const items: ExplodedPartItem[] = [];
    let cursorX = 34;
    let partIdx = 1;

    const addPart = (
      label: string,
      code: string,
      subSpec: string,
      w: number,
      role: ExplodedPartItem['role'],
      geometry?: ComponentGeometryAngle
    ) => {
      items.push({ id: partIdx++, label, code, subSpec, x: cursorX, w, role, geometry });
      cursorX += w + 20;
    };

    design.endAChain.forEach((n: ChainNode) => {
      if (n.kind === 'MACHINE_PORT') {
        addPart('End A Port', n.inputPort.dashSize, n.inputPort.threadStandard.replace(/_/g, ' '), 66, 'port');
      } else if (n.kind === 'ADAPTER' || n.kind === 'REDUCER') {
        addPart(n.kind, n.partNumber, `${n.inputPort.dashSize}→${n.outputPort.dashSize}`, 76, 'adapter');
      } else if (n.kind === 'HOSE_FITTING') {
        addPart(`End A Swivel (${n.geometry})`, n.partNumber, n.inputPort.threadStandard.replace(/_/g, ' '), 72, 'nut', n.geometry);
        addPart('End A Stem Insert', `STEM ${design.selectedHose.dashSize}`, `Insert ${design.crimpEndA.insertionDepthDisplay}`, 66, 'insert');
        addPart('End A Crimp Ferrule', design.crimpEndA.ferrulePartNumber.split('/')[0].trim(), design.crimpEndA.crimpDiameterDisplay, 64, 'ferrule');
      }
    });

    addPart(
      `Hose ${design.selectedHose.family}`,
      `${design.cutCalculation.cutHoseLengthMm} mm`,
      `${design.selectedHose.partNumber} · ${design.selectedHose.dashSize}`,
      184,
      'hose'
    );

    const revB = [...design.endBChain].reverse();
    revB.forEach((n: ChainNode) => {
      if (n.kind === 'HOSE_FITTING') {
        addPart('End B Crimp Ferrule', design.crimpEndB.ferrulePartNumber.split('/')[0].trim(), design.crimpEndB.crimpDiameterDisplay, 64, 'ferrule');
        addPart('End B Stem Insert', `STEM ${design.selectedHose.dashSize}`, `Insert ${design.crimpEndB.insertionDepthDisplay}`, 66, 'insert');
        addPart(`End B Swivel (${n.geometry})`, n.partNumber, n.inputPort.threadStandard.replace(/_/g, ' '), 72, 'nut', n.geometry);
      } else if (n.kind === 'ADAPTER' || n.kind === 'REDUCER') {
        addPart(n.kind, n.partNumber, `${n.inputPort.dashSize}→${n.outputPort.dashSize}`, 76, 'adapter');
      } else if (n.kind === 'MACHINE_PORT') {
        addPart('End B Port', n.inputPort.dashSize, n.inputPort.threadStandard.replace(/_/g, ' '), 66, 'port');
      }
    });

    return items;
  }, [design]);

  const totalExplodedWidth = explodedParts.length > 0
    ? explodedParts[explodedParts.length - 1].x + explodedParts[explodedParts.length - 1].w + 40
    : 1080;

  const endAAdapters = design.endAChain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING');
  const endBAdapters = design.endBChain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING');

  const activeEndSpec = detailEnd === 'A' ? design.requirements.endA : design.requirements.endB;
  const activeFitting = detailEnd === 'A' ? design.endAHoseFitting : design.endBHoseFitting;

  const statusStroke =
    design.validation.overallOutcome === 'GREEN'
      ? '#10B981'
      : design.validation.overallOutcome === 'AMBER'
        ? '#F59E0B'
        : '#EF4444';

  const cy = 225;
  const ferruleALeft = 250;
  const ferruleW = 58;
  const hoseLeft = ferruleALeft + ferruleW; // 308
  const hoseRight = 712;
  const ferruleBLeft = hoseRight; // 712
  const ferruleBRight = ferruleBLeft + ferruleW; // 770

  // End A geometry tip X for OAL dimension line
  const oalLeftX =
    design.endAHoseFitting.geometry === '90°'
      ? 185
      : design.endAHoseFitting.geometry === '45°'
        ? 172
        : 158;
  const oalRightX =
    design.endBHoseFitting.geometry === '90°'
      ? 835
      : design.endBHoseFitting.geometry === '45°'
        ? 848
        : 862;

  return (
    <div className="bg-surface-1 border border-line rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2.5 bg-surface-1">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Technical drawing view mode">
          <button
            type="button"
            aria-pressed={viewMode === 'ASSEMBLED'}
            onClick={() => setViewMode('ASSEMBLED')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-md transition-colors cursor-pointer border ${
              viewMode === 'ASSEMBLED'
                ? 'bg-brand-600/20 border-brand-400/70 text-brand-300'
                : 'bg-surface-2 border-line text-text-muted hover:text-text'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Assembled CAD
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'EXPLODED'}
            onClick={() => setViewMode('EXPLODED')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-md transition-colors cursor-pointer border ${
              viewMode === 'EXPLODED'
                ? 'bg-brand-600/20 border-brand-400/70 text-brand-300'
                : 'bg-surface-2 border-line text-text-muted hover:text-text'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Exploded
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'CONNECTION_DETAIL'}
            onClick={() => setViewMode('CONNECTION_DETAIL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-md transition-colors cursor-pointer border ${
              viewMode === 'CONNECTION_DETAIL'
                ? 'bg-brand-600/20 border-brand-400/70 text-brand-300'
                : 'bg-surface-2 border-line text-text-muted hover:text-text'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            Thread Section
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'CONNECTION_DETAIL' && (
            <div className="inline-flex rounded-md border border-line overflow-hidden">
              <button
                type="button"
                aria-pressed={detailEnd === 'A'}
                onClick={() => setDetailEnd('A')}
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-mono cursor-pointer ${
                  detailEnd === 'A' ? 'bg-brand-600/20 text-brand-300 font-semibold' : 'bg-surface-2 text-text-muted hover:text-text'
                }`}
              >
                End A ({design.endAHoseFitting.dashSize})
              </button>
              <button
                type="button"
                aria-pressed={detailEnd === 'B'}
                onClick={() => setDetailEnd('B')}
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-mono border-l border-line cursor-pointer ${
                  detailEnd === 'B' ? 'bg-brand-600/20 text-brand-300 font-semibold' : 'bg-surface-2 text-text-muted hover:text-text'
                }`}
              >
                End B ({design.endBHoseFitting.dashSize})
              </button>
            </div>
          )}

          {/* Blueprint Dark / Workshop Print Light Switch */}
          <button
            type="button"
            onClick={() => setDrawingTheme((t) => (t === 'BLUEPRINT' ? 'WORKSHOP_LIGHT' : 'BLUEPRINT'))}
            aria-label={drawingTheme === 'BLUEPRINT' ? 'Switch to Workshop Print Light CAD sheet' : 'Switch to Blueprint Dark CAD sheet'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-mono bg-surface-2 text-text hover:border-text-muted/50 border border-line rounded-md cursor-pointer"
            title="Switch between CAD Blueprint Dark and Workshop Print Light sheet"
          >
            {drawingTheme === 'BLUEPRINT' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                Print Sheet
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-brand-400" />
                Blueprint Dark
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setZoomScale((z) => (z >= 1.4 ? 1 : Number((z + 0.2).toFixed(1))))}
            aria-label={`Cycle schematic zoom, currently ${Math.round(zoomScale * 100)} percent`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-mono tabular-nums bg-surface-2 text-text-muted hover:text-text border border-line rounded-md cursor-pointer"
            title="Cycle schematic zoom"
          >
            <Maximize2 className="w-3 h-3" />
            {Math.round(zoomScale * 100)}%
          </button>
        </div>
      </div>

      {/* Explicit Schematic Verification Disclaimer */}
      <div className="px-4 py-2 bg-surface-0 border-b border-line flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-amber-300">
        <span>
          {dimensionsVerifiedFromDataLayer
            ? 'Verified manufacturer drawing — dimensions sourced from verified data layer'
            : 'Illustrative — diagram is not dimensionally verified; confirm specs before fabrication'}
        </span>
        <span className="text-text-muted tabular-nums">
          DWG: {design.designId} · WP CAP: {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} BAR)
        </span>
      </div>

      {/* Interactive Canvas */}
      <div className="p-4 overflow-x-auto bg-surface-0">
        <div style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top left', transition: 'transform 150ms ease' }}>
          {viewMode === 'ASSEMBLED' && (
            <svg
              ref={svgRef}
              viewBox="0 0 1020 500"
              xmlns="http://www.w3.org/2000/svg"
              data-cad-theme={drawingTheme}
              data-cad-bg={p.bg}
              className="w-full min-w-[760px] h-auto rounded-lg border border-line"
              style={{ backgroundColor: p.bg }}
            >
              <SharedCadDefs uid={uid} p={p} />
              <rect width="1020" height="500" fill={p.bg} />
              <rect width="1020" height="500" fill={`url(#cadMajor-${uid})`} />

              {/* ISO Engineering Drawing Sheet Borders & Zone Ticks */}
              <rect x="8" y="6" width="1004" height="488" fill="none" stroke={p.border} strokeWidth="1.6" />
              <rect x="24" y="22" width="972" height="466" fill="none" stroke={p.border} strokeWidth="0.7" />
              {['1', '2', '3', '4', '5'].map((zone, idx) => (
                <g key={zone}>
                  <line x1={24 + (idx + 1) * 194} y1="6" x2={24 + (idx + 1) * 194} y2="22" stroke={p.border} strokeWidth="0.8" />
                  <text x={24 + idx * 194 + 97} y="18.5" textAnchor="middle" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                    {zone}
                  </text>
                </g>
              ))}
              {['A', 'B', 'C'].map((rowLabel, idx) => (
                <text key={rowLabel} x="16" y={102 + idx * 145} textAnchor="middle" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  {rowLabel}
                </text>
              ))}

              {/* Main Assembly Datum Centerline */}
              <line x1="42" y1={cy} x2="978" y2={cy} stroke={p.centerline} strokeWidth="0.85" strokeDasharray="16 4 3 4" opacity="0.55" />

              {dimensionsVerifiedFromDataLayer && design.cutCalculation.overallLengthMm > 0 ? (
                <>
                  {/* ISO Overall Assembly Length (OAL) Dimension */}
                  <line x1={oalLeftX} y1="62" x2={oalLeftX} y2="175" stroke={p.dimColor} strokeWidth="0.8" strokeDasharray="3 2" opacity="0.75" />
                  <line x1={oalRightX} y1="62" x2={oalRightX} y2="175" stroke={p.dimColor} strokeWidth="0.8" strokeDasharray="3 2" opacity="0.75" />
                  <line
                    x1={oalLeftX}
                    y1="72"
                    x2={oalRightX}
                    y2="72"
                    stroke={p.dimColor}
                    strokeWidth="1.35"
                    markerStart={`url(#isoArrowStart-${uid})`}
                    markerEnd={`url(#isoArrowEnd-${uid})`}
                  />
                  <rect x="315" y="58" width="390" height="25" rx="2" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1" />
                  <text x="510" y="75" textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    OAL: {design.cutCalculation.overallLengthMm} mm ± {design.cutCalculation.toleranceMm} mm
                  </text>

                  {/* Sub-Dimension Strip: Cut-Off A | Cut Hose Length | Cut-Off B */}
                  <line x1={ferruleALeft} y1="106" x2={ferruleALeft} y2="188" stroke={p.inkMuted} strokeWidth="0.7" strokeDasharray="2 2" />
                  <line x1={hoseLeft} y1="106" x2={hoseLeft} y2="188" stroke={p.dimColor} strokeWidth="0.75" strokeDasharray="2 2" />
                  <line x1={hoseRight} y1="106" x2={hoseRight} y2="188" stroke={p.dimColor} strokeWidth="0.75" strokeDasharray="2 2" />
                  <line x1={ferruleBRight} y1="106" x2={ferruleBRight} y2="188" stroke={p.inkMuted} strokeWidth="0.7" strokeDasharray="2 2" />

                  <line
                    x1={oalLeftX}
                    y1="112"
                    x2={hoseLeft}
                    y2="112"
                    stroke={p.inkMuted}
                    strokeWidth="1"
                    markerStart={`url(#isoArrowStart-${uid})`}
                    markerEnd={`url(#isoArrowEnd-${uid})`}
                  />
                  <text x={(oalLeftX + hoseLeft) / 2} y="105" textAnchor="middle" fill={p.inkSecondary} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                    CUT-A: {design.cutCalculation.endACutOffMm}mm
                  </text>

                  <line
                    x1={hoseLeft}
                    y1="112"
                    x2={hoseRight}
                    y2="112"
                    stroke={p.dimColor}
                    strokeWidth="1.2"
                    markerStart={`url(#isoArrowStart-${uid})`}
                    markerEnd={`url(#isoArrowEnd-${uid})`}
                  />
                  <rect x="405" y="100" width="210" height="22" rx="2" fill={p.dimBg} stroke={p.dimColor} strokeWidth="0.8" />
                  <text x="510" y="115" textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    CUT HOSE: {design.cutCalculation.cutHoseLengthMm} mm
                  </text>

                  <line
                    x1={hoseRight}
                    y1="112"
                    x2={oalRightX}
                    y2="112"
                    stroke={p.inkMuted}
                    strokeWidth="1"
                    markerStart={`url(#isoArrowStart-${uid})`}
                    markerEnd={`url(#isoArrowEnd-${uid})`}
                  />
                  <text x={(hoseRight + oalRightX) / 2} y="105" textAnchor="middle" fill={p.inkSecondary} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                    CUT-B: {design.cutCalculation.endBCutOffMm}mm
                  </text>
                </>
              ) : (
                <g>
                  <rect x="260" y="62" width="500" height="26" rx="2" fill={p.dimBg} stroke={p.accentWarn} strokeWidth="1" />
                  <text x="510" y="79" textAnchor="middle" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    ILLUSTRATIVE DIAGRAM — DIMENSIONS PENDING DATA LAYER / OAL
                  </text>
                </g>
              )}

              {/* Flow Direction & Orientation Angle */}
              <line x1="425" y1="146" x2="595" y2="146" stroke={p.accentFlow} strokeWidth="1.5" markerEnd={`url(#flowArrow-${uid})`} />
              <text x="510" y="139" textAnchor="middle" fill={p.accentFlow} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                HYDRAULIC FLOW → · MEDIUM: {design.requirements.hydraulicMedium.replace(/_/g, ' ')}
              </text>
              {design.cutCalculation.orientationClockingDeg !== undefined && (
                <g>
                  <rect x="370" y="158" width="280" height="22" rx="2" fill={p.dimBg} stroke={p.accentSeal} strokeWidth="0.9" />
                  <text x="510" y="173" textAnchor="middle" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    ORIENTATION ANGLE: {design.cutCalculation.orientationClockingDeg}°
                  </text>
                </g>
              )}

              {/* END A ADAPTER(S) SILHOUETTE */}
              {endAAdapters.length > 0 && (
                <g>
                  <rect x="44" y={cy - 15} width="84" height="30" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.2" />
                  <ThreadProfileTicks x={48} yTop={cy - 15} yBot={cy + 15} length={16} pitch={5} stroke={p.steelStroke} />
                  <ThreadProfileTicks x={108} yTop={cy - 15} yBot={cy + 15} length={16} pitch={5} stroke={p.steelStroke} />
                  <HexNutSilhouette x={72} y={cy - 22} w={28} h={44} uid={uid} p={p} variant="steel" />
                  <line x1="86" y1={cy + 24} x2="86" y2="305" stroke={p.accentSeal} strokeWidth="0.9" markerStart={`url(#leaderDot-${uid})`} />
                  <text x="94" y="319" textAnchor="middle" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    ADP A: {endAAdapters.map((a) => a.partNumber).join('+').slice(0, 12)}
                  </text>
                </g>
              )}

              {/* END A FITTING & ELBOW */}
              {design.endAHoseFitting.geometry === '90°' ? (
                <g>
                  {/* Smooth double-walled 90° swept elbow tube */}
                  <path
                    d={`M ${ferruleALeft} ${cy - 12} L 210 ${cy - 12} A 26 26 0 0 0 184 ${cy + 14} L 184 ${cy + 46} L 208 ${cy + 46} L 208 ${cy + 14} A 2 2 0 0 1 210 ${cy + 12} L ${ferruleALeft} ${cy + 12} Z`}
                    fill={`url(#steelCyl-${uid})`}
                    stroke={p.steelStroke}
                    strokeWidth="1.35"
                  />
                  {/* Elbow centerline */}
                  <path
                    d={`M ${ferruleALeft} ${cy} L 210 ${cy} A 14 14 0 0 0 196 ${cy + 14} L 196 ${cy + 46}`}
                    fill="none"
                    stroke={p.centerline}
                    strokeWidth="0.8"
                    strokeDasharray="6 3"
                  />
                  {/* Vertical Swivel Nut Drop */}
                  <HexNutSilhouette x={174} y={cy + 46} w={44} h={28} uid={uid} p={p} variant="nut" vertical />
                  {/* Crimp Collar Hex Shank */}
                  <HexNutSilhouette x={224} y={cy - 19} w={22} h={38} uid={uid} p={p} variant="steel" />
                  <text x="196" y={cy + 91} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    90° ELBOW
                  </text>
                </g>
              ) : design.endAHoseFitting.geometry === '45°' ? (
                <g>
                  {/* 45° swept tube */}
                  <path
                    d={`M ${ferruleALeft} ${cy - 12} L 216 ${cy - 12} Q 204 ${cy - 12} 195 ${cy - 3} L 172 ${cy + 20} L 189 ${cy + 37} L 212 ${cy + 14} Q 215 ${cy + 12} 218 ${cy + 12} L ${ferruleALeft} ${cy + 12} Z`}
                    fill={`url(#steelCyl-${uid})`}
                    stroke={p.steelStroke}
                    strokeWidth="1.35"
                  />
                  <g transform={`rotate(-45 174 ${cy + 34})`}>
                    <HexNutSilhouette x={156} y={cy + 12} w={36} h={28} uid={uid} p={p} variant="nut" vertical />
                  </g>
                  <HexNutSilhouette x={224} y={cy - 19} w={22} h={38} uid={uid} p={p} variant="steel" />
                  <text x="172" y={cy + 78} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    45° ELBOW
                  </text>
                </g>
              ) : (
                <g>
                  {/* Straight Fitting Collar + Back Hex + Connection Head */}
                  <rect x={216} y={cy - 14} width={34} height={28} fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.25" />
                  <HexNutSilhouette x={190} y={cy - 19} w={26} h={38} uid={uid} p={p} variant="steel" />
                  <FittingConnectionHead
                    x={190}
                    cy={cy}
                    side="left"
                    standard={design.endAHoseFitting.threadStandard}
                    gender={design.endAHoseFitting.gender}
                    uid={uid}
                    p={p}
                  />
                </g>
              )}

              {/* End A Crimp Ferrule */}
              <CrimpFerruleSilhouette x={ferruleALeft} cy={cy} w={ferruleW} h={52} uid={uid} p={p} side="left" />

              {/* Hydraulic Hose Body (Elastomer Cylinder + Wire Braid Texture + Layline) */}
              <rect
                x={hoseLeft}
                y={cy - 21}
                width={hoseRight - hoseLeft}
                height={42}
                fill={`url(#hoseGrad-${uid})`}
                stroke={p.hoseStroke}
                strokeWidth="1.5"
              />
              <rect
                x={hoseLeft}
                y={cy - 21}
                width={hoseRight - hoseLeft}
                height={42}
                fill={`url(#hoseBraid-${uid})`}
              />
              {/* Specular rubber sheen lines */}
              <line x1={hoseLeft + 4} y1={cy - 14} x2={hoseRight - 4} y2={cy - 14} stroke="#FFFFFF" strokeWidth="0.9" opacity="0.22" />
              <line x1={hoseLeft + 4} y1={cy + 14} x2={hoseRight - 4} y2={cy + 14} stroke="#000000" strokeWidth="1.2" opacity="0.35" />

              {/* Hose Layline Brand & Rating Stamp */}
              <text x="510" y={cy + 4} textAnchor="middle" fill="#EEEBE6" fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.manufacturer.toUpperCase()} {design.selectedHose.family.toUpperCase()} · {design.selectedHose.dashSize} · {design.selectedHose.maxWorkingPressurePsi} PSI
              </text>

              {/* End B Crimp Ferrule */}
              <CrimpFerruleSilhouette x={ferruleBLeft} cy={cy} w={ferruleW} h={52} uid={uid} p={p} side="right" />

              {/* END B FITTING & ELBOW */}
              {design.endBHoseFitting.geometry === '90°' ? (
                <g>
                  <path
                    d={`M ${ferruleBRight} ${cy - 12} L 810 ${cy - 12} A 26 26 0 0 1 836 ${cy + 14} L 836 ${cy + 46} L 812 ${cy + 46} L 812 ${cy + 14} A 2 2 0 0 0 810 ${cy + 12} L ${ferruleBRight} ${cy + 12} Z`}
                    fill={`url(#steelCyl-${uid})`}
                    stroke={p.steelStroke}
                    strokeWidth="1.35"
                  />
                  <path
                    d={`M ${ferruleBRight} ${cy} L 810 ${cy} A 14 14 0 0 1 824 ${cy + 14} L 824 ${cy + 46}`}
                    fill="none"
                    stroke={p.centerline}
                    strokeWidth="0.8"
                    strokeDasharray="6 3"
                  />
                  <HexNutSilhouette x={802} y={cy + 46} w={44} h={28} uid={uid} p={p} variant="nut" vertical />
                  <HexNutSilhouette x={774} y={cy - 19} w={22} h={38} uid={uid} p={p} variant="steel" />
                  <text x="824" y={cy + 91} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    90° ELBOW
                  </text>
                </g>
              ) : design.endBHoseFitting.geometry === '45°' ? (
                <g>
                  <path
                    d={`M ${ferruleBRight} ${cy - 12} L 804 ${cy - 12} Q 816 ${cy - 12} 825 ${cy - 3} L 848 ${cy + 20} L 831 ${cy + 37} L 808 ${cy + 14} Q 805 ${cy + 12} 802 ${cy + 12} L ${ferruleBRight} ${cy + 12} Z`}
                    fill={`url(#steelCyl-${uid})`}
                    stroke={p.steelStroke}
                    strokeWidth="1.35"
                  />
                  <g transform={`rotate(45 846 ${cy + 34})`}>
                    <HexNutSilhouette x={828} y={cy + 12} w={36} h={28} uid={uid} p={p} variant="nut" vertical />
                  </g>
                  <HexNutSilhouette x={774} y={cy - 19} w={22} h={38} uid={uid} p={p} variant="steel" />
                  <text x="848" y={cy + 78} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    45° ELBOW
                  </text>
                </g>
              ) : (
                <g>
                  <rect x={ferruleBRight} y={cy - 14} width={34} height={28} fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.25" />
                  <HexNutSilhouette x={804} y={cy - 19} w={26} h={38} uid={uid} p={p} variant="steel" />
                  <FittingConnectionHead
                    x={830}
                    cy={cy}
                    side="right"
                    standard={design.endBHoseFitting.threadStandard}
                    gender={design.endBHoseFitting.gender}
                    uid={uid}
                    p={p}
                  />
                </g>
              )}

              {/* END B ADAPTER(S) SILHOUETTE */}
              {endBAdapters.length > 0 && (
                <g>
                  <rect x="892" y={cy - 15} width="84" height="30" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.2" />
                  <ThreadProfileTicks x={896} yTop={cy - 15} yBot={cy + 15} length={16} pitch={5} stroke={p.steelStroke} />
                  <ThreadProfileTicks x={956} yTop={cy - 15} yBot={cy + 15} length={16} pitch={5} stroke={p.steelStroke} />
                  <HexNutSilhouette x={920} y={cy - 22} w={28} h={44} uid={uid} p={p} variant="steel" />
                  <line x1="934" y1={cy + 24} x2="934" y2="305" stroke={p.accentSeal} strokeWidth="0.9" markerStart={`url(#leaderDot-${uid})`} />
                  <text x="926" y="319" textAnchor="middle" fill={p.accentSeal} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    ADP B: {endBAdapters.map((a) => a.partNumber).join('+').slice(0, 12)}
                  </text>
                </g>
              )}

              {/* Numbered ISO Balloon Callouts */}
              {[
                { num: 1, tx: 196, ty: cy - 16, bx: 155, by: 286, label: `END A: ${design.endAHoseFitting.partNumber}` },
                { num: 2, tx: 279, ty: cy + 25, bx: 279, by: 286, label: `FERRULE A: ${design.crimpEndA.ferrulePartNumber.split('/')[0]}` },
                { num: 3, tx: 510, ty: cy + 21, bx: 510, by: 286, label: `HOSE: ${design.selectedHose.partNumber} (${design.selectedHose.dashSize})` },
                { num: 4, tx: 741, ty: cy + 25, bx: 741, by: 286, label: `FERRULE B: ${design.crimpEndB.ferrulePartNumber.split('/')[0]}` },
                { num: 5, tx: 824, ty: cy - 16, bx: 865, by: 286, label: `END B: ${design.endBHoseFitting.partNumber}` },
              ].map((b) => (
                <g key={b.num}>
                  <line x1={b.tx} y1={b.ty} x2={b.bx} y2={b.by - 11} stroke={p.dimColor} strokeWidth="0.95" markerStart={`url(#leaderDot-${uid})`} />
                  <circle cx={b.bx} cy={b.by} r="11" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1.2" />
                  <text x={b.bx} y={b.by + 4} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    {b.num}
                  </text>
                </g>
              ))}

              {/* Engineering Spec Strip + Formal CAD Title Block */}
              <rect x="28" y="330" width="244" height="148" rx="2" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
              <text x="38" y="349" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                [1] END A: {design.endAHoseFitting.partNumber.slice(0, 14)} ({design.endAHoseFitting.geometry})
              </text>
              <text x="38" y="368" fill={p.inkPrimary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Thread: {design.endAHoseFitting.threadSpec.slice(0, 20)}
              </text>
              <text x="38" y="387" fill={p.inkSecondary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.endAHoseFitting.threadStandard.slice(0, 16)} · {design.endAHoseFitting.dashSize}
              </text>
              <text x="38" y="406" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                [2] Fer: {design.crimpEndA.ferrulePartNumber.split('/')[0].trim().slice(0, 18)}
              </text>
              <text x="38" y="425" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                OD: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.crimpDiameterDisplay : 'Unknown'}
              </text>
              <text x="38" y="444" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Die: {(dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.dieSet : 'CrimpSpec req').slice(0, 20)}
              </text>
              <text x="38" y="463" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Depth: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.insertionDepthDisplay : 'Pending'}
              </text>

              <rect x="280" y="330" width="244" height="148" rx="2" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
              <text x="290" y="349" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                [5] END B: {design.endBHoseFitting.partNumber.slice(0, 14)} ({design.endBHoseFitting.geometry})
              </text>
              <text x="290" y="368" fill={p.inkPrimary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Thread: {design.endBHoseFitting.threadSpec.slice(0, 20)}
              </text>
              <text x="290" y="387" fill={p.inkSecondary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.endBHoseFitting.threadStandard.slice(0, 16)} · {design.endBHoseFitting.dashSize}
              </text>
              <text x="290" y="406" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                [4] Fer: {design.crimpEndB.ferrulePartNumber.split('/')[0].trim().slice(0, 18)}
              </text>
              <text x="290" y="425" fill={p.accentWarn} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                OD: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.crimpDiameterDisplay : 'Unknown'}
              </text>
              <text x="290" y="444" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Die: {(dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.dieSet : 'CrimpSpec req').slice(0, 20)}
              </text>
              <text x="290" y="463" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Depth: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.insertionDepthDisplay : 'Pending'}
              </text>

              {/* ISO CAD Title Block (Bottom Right) */}
              <rect x="532" y="330" width="460" height="148" fill={p.cardBg} stroke={p.border} strokeWidth="1.4" />
              <line x1="532" y1="362" x2="992" y2="362" stroke={p.border} strokeWidth="1" />
              <line x1="532" y1="400" x2="992" y2="400" stroke={p.border} strokeWidth="1" />
              <line x1="532" y1="438" x2="992" y2="438" stroke={p.border} strokeWidth="1" />
              <line x1="762" y1="362" x2="762" y2="478" stroke={p.border} strokeWidth="1" />
              <line x1="880" y1="400" x2="880" y2="478" stroke={p.border} strokeWidth="1" />

              <text x="542" y="350" fill={p.inkPrimary} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                HYDRAFORGE · ASSEMBLY SPECIFICATION
              </text>
              <text x="982" y="350" textAnchor="end" fill={statusStroke} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.validation.overallOutcome}
              </text>

              <text x="542" y="376" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>HOSE SERIES</text>
              <text x="542" y="393" fill={p.inkPrimary} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.manufacturer} {design.selectedHose.family.slice(0, 12)}
              </text>

              <text x="772" y="376" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>CUSTOMER / MACHINE</text>
              <text x="772" y="393" fill={p.inkPrimary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {(design.requirements.customerName || design.requirements.machineModel || 'Workshop Job').slice(0, 18)}
              </text>

              <text x="542" y="415" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>MAX WORKING PRESSURE</text>
              <text x="542" y="432" fill={p.accentFlow} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} BAR)
              </text>

              <text x="772" y="415" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>MIN BEND</text>
              <text x="772" y="432" fill={p.inkPrimary} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.minBendRadiusMm} mm
              </text>

              <text x="890" y="415" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>TEMP</text>
              <text x="890" y="432" fill={p.inkPrimary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.minTempC}..{design.selectedHose.maxTempC}°C
              </text>

              <text x="542" y="454" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>DRAWING NO.</text>
              <text x="542" y="471" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.designId}
              </text>

              <text x="772" y="454" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>UNITS</text>
              <text x="772" y="471" fill={p.inkPrimary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                mm · NTS
              </text>

              <text x="890" y="454" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>QTY</text>
              <text x="890" y="471" fill={p.inkPrimary} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.requirements.quantity} EA · 1/1
              </text>
            </svg>
          )}

          {viewMode === 'EXPLODED' && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${Math.max(980, totalExplodedWidth)} 370`}
              xmlns="http://www.w3.org/2000/svg"
              data-cad-theme={drawingTheme}
              data-cad-bg={p.bg}
              className="w-full min-w-[760px] h-auto rounded-lg border border-line"
              style={{ backgroundColor: p.bg }}
            >
              <SharedCadDefs uid={uid} p={p} />
              <rect width={Math.max(980, totalExplodedWidth)} height="370" fill={p.bg} />
              <rect width={Math.max(980, totalExplodedWidth)} height="370" fill={`url(#cadMajor-${uid})`} />
              <rect x="10" y="10" width={Math.max(960, totalExplodedWidth - 20)} height="350" fill="none" stroke={p.border} strokeWidth="1.4" />

              {/* Exploded Assembly Datum Centerline */}
              <line
                x1="24"
                y1="185"
                x2={Math.max(956, totalExplodedWidth - 24)}
                y2="185"
                stroke={p.centerline}
                strokeWidth="1"
                strokeDasharray="12 4 3 4"
                opacity="0.6"
              />

              <text x="24" y="34" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {dimensionsVerifiedFromDataLayer ? 'EXPLODED ASSEMBLY SEQUENCE (VERIFIED)' : 'ILLUSTRATIVE EXPLODED COMPONENT SEQUENCE'}
              </text>
              <text x="24" y="52" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Assembly ID: {design.designId}  ·  Cut Hose: {dimensionsVerifiedFromDataLayer ? `${design.cutCalculation.cutHoseLengthMm} mm` : 'Pending verified data'}
              </text>

              {explodedParts.map((part, idx) => {
                const cx = part.x + part.w / 2;
                const isTop = idx % 2 === 0;
                const balloonY = isTop ? 86 : 292;
                const leaderStart = isTop ? 148 : 222;
                const leaderEnd = isTop ? 98 : 280;
                return (
                  <g key={part.id}>
                    <ExplodedComponentShape part={part} cy={185} uid={uid} p={p} />

                    {/* Leader Line + ISO Balloon */}
                    <line
                      x1={cx}
                      y1={leaderStart}
                      x2={cx}
                      y2={leaderEnd}
                      stroke={p.dimColor}
                      strokeWidth="1"
                      markerStart={`url(#leaderDot-${uid})`}
                    />
                    <circle cx={cx} cy={balloonY} r="11" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1.25" />
                    <text x={cx} y={balloonY + 4} textAnchor="middle" fill={p.dimColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                      {part.id}
                    </text>
                    <text
                      x={cx}
                      y={isTop ? balloonY - 16 : balloonY + 24}
                      textAnchor="middle"
                      fill={p.inkPrimary}
                      fontSize="12"
                      fontWeight="700"
                      fontFamily='"IBM Plex Mono", monospace'
                    >
                      {part.label.slice(0, 14)}
                    </text>
                    <text
                      x={cx}
                      y={isTop ? balloonY + 24 : balloonY + 40}
                      textAnchor="middle"
                      fill={p.inkMuted}
                      fontSize="12"
                      fontFamily='"IBM Plex Mono", monospace'
                    >
                      {part.subSpec.slice(0, 16)}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {viewMode === 'CONNECTION_DETAIL' && (
            <div className="space-y-3">
              {renderThreadDetailProfile(
                activeEndSpec.threadStandard === 'UNSPECIFIED'
                  ? 'UNSPECIFIED'
                  : activeFitting.threadStandard,
                activeEndSpec.dashSize,
                activeEndSpec.gender,
                `END ${detailEnd}`,
                uid,
                p
              )}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-surface-1 border border-line rounded-lg p-3">
                <div>
                  <div className="text-text-muted">Fitting Part &amp; Series</div>
                  <div className="font-mono font-semibold text-text mt-0.5">
                    {activeFitting.partNumber} ({activeFitting.series})
                  </div>
                </div>
                <div>
                  <div className="text-text-muted">Thread &amp; Seat Angle</div>
                  <div className="font-mono font-semibold text-brand-300 mt-0.5">
                    {activeFitting.threadSpec} · {activeFitting.seatAngleDeg !== null ? `${activeFitting.seatAngleDeg}° seat` : '1:16 Taper'}
                  </div>
                </div>
                <div>
                  <div className="text-text-muted">Cut-Off Factor &amp; Rating</div>
                  <div className="font-mono tabular-nums font-semibold text-emerald-300 mt-0.5">
                    Cut-Off {activeFitting.cutOffFactorMm} mm · Max {activeFitting.maxWorkingPressurePsi} PSI
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
