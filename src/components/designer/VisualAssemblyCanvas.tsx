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
      gridMinor: '#F1F5F9',
      gridMajor: '#E2E8F0',
      border: '#0F172A',
      inkPrimary: '#0F172A',
      inkSecondary: '#334155',
      inkMuted: '#64748B',
      dimColor: '#1D4ED8',
      dimBg: '#EFF6FF',
      centerline: '#2563EB',
      accentSeal: '#0284C7',
      accentWarn: '#D97706',
      accentFlow: '#059669',
      steelTop: '#E2E8F0',
      steelMid: '#CBD5E1',
      steelBot: '#94A3B8',
      steelStroke: '#1E293B',
      nutTop: '#DBEAFE',
      nutMid: '#93C5FD',
      nutBot: '#3B82F6',
      nutStroke: '#1E3A8A',
      ferruleTop: '#FEF3C7',
      ferruleMid: '#F59E0B',
      ferruleBot: '#B45309',
      ferruleStroke: '#78350F',
      hoseTop: '#475569',
      hoseMid: '#1E293B',
      hoseBot: '#0F172A',
      hoseStroke: '#020617',
      boreFill: '#F8FAFC',
      hatchStroke: '#64748B',
      cardBg: '#F8FAFC',
    };
  }
  return {
    bg: '#080C14',
    gridMinor: '#101827',
    gridMajor: '#18243A',
    border: '#334155',
    inkPrimary: '#F1F5F9',
    inkSecondary: '#CBD5E1',
    inkMuted: '#94A3B8',
    dimColor: '#60A5FA',
    dimBg: '#0B1324',
    centerline: '#3B82F6',
    accentSeal: '#38BDF8',
    accentWarn: '#FBBF24',
    accentFlow: '#34D399',
    steelTop: '#94A3B8',
    steelMid: '#475569',
    steelBot: '#1E293B',
    steelStroke: '#CBD5E1',
    nutTop: '#60A5FA',
    nutMid: '#2563EB',
    nutBot: '#1E3A8A',
    nutStroke: '#BFDBFE',
    ferruleTop: '#FBBF24',
    ferruleMid: '#B45309',
    ferruleBot: '#78350F',
    ferruleStroke: '#FDE68A',
    hoseTop: '#334155',
    hoseMid: '#1E293B',
    hoseBot: '#0B111D',
    hoseStroke: '#64748B',
    boreFill: '#05080E',
    hatchStroke: '#475569',
    cardBg: '#0C1322',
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
        <path d="M 0 10 L 10 0 M -2 2 L 2 -2 M 8 12 L 12 8" stroke="#64748B" strokeWidth="0.9" opacity="0.35" />
        <path d="M 0 0 L 10 10 M 8 -2 L 12 2 M -2 8 L 2 12" stroke="#94A3B8" strokeWidth="0.6" opacity="0.22" />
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
      <rect x="10" y="10" width="720" height="38" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
      <text x="22" y="27" fill={p.dimColor} fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
        {endLabel} SECTION A-A · {standard.replace(/_/g, ' ')} {dashSize} ({gender})
      </text>
      <text x="22" y="42" fill={p.inkMuted} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
        {specLine}  |  {odLine}
      </text>
      <text x="718" y="28" textAnchor="end" fill={p.inkSecondary} fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
        HALF-SECTION CUTAWAY (NTS)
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
                <rect x="44" y="140" width="90" height="18" rx="2" fill={p.dimBg} stroke={p.dimColor} strokeWidth="0.8" />
                <text x="89" y="152" textAnchor="middle" fill={p.dimColor} fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
            <text x="302" y="77" fill={p.accentSeal} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              {coneLabel}
            </text>
            <line x1="432" y1="110" x2="462" y2="74" stroke={p.accentWarn} strokeWidth="1.1" />
            <text x="468" y="77" fill={p.accentWarn} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
          <text x="150" y="74" fill={p.accentFlow} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            0° FLAT FACE + O-RING GROOVE
          </text>
          <text x="412" y="74" fill={p.accentWarn} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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

          <text x="150" y="74" fill={p.accentSeal} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            1:16 TAPER (1°47&apos;) · {standard === 'NPT' ? '60° SELLERS' : '55° WHITWORTH'}
          </text>
          <text x="410" y="74" fill={p.accentWarn} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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

          <text x="120" y="72" fill={p.accentFlow} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            UNDERCUT BOSS O-RING + PARALLEL STUD
          </text>
          <text x="392" y="72" fill={p.accentSeal} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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

            <text x="125" y="72" fill={p.accentSeal} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              24° INTERNAL CONE ({isHeavy ? 'HEAVY SERIES S' : 'LIGHT SERIES L'})
            </text>
            <text x="396" y="72" fill={p.accentFlow} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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

            <text x="112" y="58" fill={p.accentSeal} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              {isC62 ? 'CODE 62 HEAVY HEAD (7.8–12.6 / CAT 14.2 mm)' : 'CODE 61 STD HEAD (6.7–9.5 mm) + O-RING'}
            </text>
            <text x="388" y="58" fill={p.inkSecondary} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
              <rect x="135" y="96" width="470" height="104" fill={p.cardBg} stroke={p.accentWarn} strokeWidth="1.6" strokeDasharray="6 4" rx="4" />
              <text x="370" y="140" textAnchor="middle" fill={p.accentWarn} fontSize="12.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                PORT STANDARD UNSPECIFIED — VERIFY THREAD &amp; SEAT ANGLE
              </text>
              <text x="370" y="164" textAnchor="middle" fill={p.inkSecondary} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                Measure crest OD with vernier calipers + verify TPI/pitch + inspect flare cone or O-ring
              </text>
            </g>
          ) : standard.startsWith('BANJO') ? (
            <g>
              <circle cx="240" cy={cy} r="52" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.6" />
              <circle cx="240" cy={cy} r="28" fill={p.boreFill} stroke={p.accentSeal} strokeWidth="2" />
              <rect x="292" y={cy - 18} width="120" height="36" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.4" />
              <text x="240" y="72" textAnchor="middle" fill={p.accentSeal} fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                RADIAL BANJO RING + BONDED COPPER/DOWTY WASHERS
              </text>
            </g>
          ) : (
            <g>
              <rect x="140" y="106" width="160" height="84" rx="4" fill={`url(#steelCyl-${uid})`} stroke={p.steelStroke} strokeWidth="1.5" />
              <rect x="390" y="98" width="175" height="100" rx="4" fill={`url(#nutGrad-${uid})`} stroke={p.nutStroke} strokeWidth="1.5" />
              <line x1="300" y1="106" x2="300" y2="190" stroke={p.accentFlow} strokeWidth="3" />
              <text x="370" y="74" textAnchor="middle" fill={p.accentFlow} fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {standard === 'QUICK_COUPLING_FLAT_FACE' ? 'ISO 16028 FLAT-FACE NON-SPILL COUPLING' : 'ISO 7241 POPPET QUICK COUPLING'}
              </text>
            </g>
          )}
        </g>
      )}

      {/* CAD Specification Footer Strip */}
      <rect x="10" y="254" width="720" height="46" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
      <text x="22" y="273" fill={p.inkPrimary} fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
        SEALING MECHANISM: {sealLine}
      </text>
      <text x="22" y="290" fill={p.inkMuted} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
        SEAT / TAPER: {profile?.seatAngleDeg !== null && profile?.seatAngleDeg !== undefined ? `${profile.seatAngleDeg}° Half-Angle` : profile?.taperRatio || 'Verify'}   ·   MAX RATED WP: {profile ? `${profile.maxRecommendedPsi} PSI (${profile.maxRecommendedBar} bar)` : 'Per Fitting Table'}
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
        <text x={x + w / 2} y={cy + 4} textAnchor="middle" fill={p.inkPrimary} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
        <text x={x + w / 2} y={cy + 38} textAnchor="middle" fill={p.inkSecondary} fontSize="8.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          {part.code.slice(0, 14)}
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
        <text x={x + w / 2} y={cy + 40} textAnchor="middle" fill={p.dimColor} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          {part.code.slice(0, 14)}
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
        <text x={x + w / 2} y={cy + 40} textAnchor="middle" fill={p.accentWarn} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          {part.code.slice(0, 14)}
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
      <text x={x + (w - 34) / 2} y={cy + 4} textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
    <div className="bg-[#0E1118] border border-[#232A38] rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-[#232A38] flex flex-wrap items-center justify-between gap-3 bg-[#111622]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('ASSEMBLED')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              viewMode === 'ASSEMBLED'
                ? 'bg-blue-600 text-white'
                : 'bg-[#171E2E] text-slate-300 hover:text-white border border-[#283246]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Assembled CAD Sheet
          </button>
          <button
            type="button"
            onClick={() => setViewMode('EXPLODED')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              viewMode === 'EXPLODED'
                ? 'bg-blue-600 text-white'
                : 'bg-[#171E2E] text-slate-300 hover:text-white border border-[#283246]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Exploded Breakdown
          </button>
          <button
            type="button"
            onClick={() => setViewMode('CONNECTION_DETAIL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              viewMode === 'CONNECTION_DETAIL'
                ? 'bg-blue-600 text-white'
                : 'bg-[#171E2E] text-slate-300 hover:text-white border border-[#283246]'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            Thread &amp; Seat Section
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'CONNECTION_DETAIL' && (
            <div className="inline-flex rounded border border-[#283246] overflow-hidden">
              <button
                type="button"
                onClick={() => setDetailEnd('A')}
                className={`px-2.5 py-1 text-xs font-mono cursor-pointer ${
                  detailEnd === 'A' ? 'bg-blue-600 text-white' : 'bg-[#151B27] text-slate-300'
                }`}
              >
                End A ({design.endAHoseFitting.dashSize})
              </button>
              <button
                type="button"
                onClick={() => setDetailEnd('B')}
                className={`px-2.5 py-1 text-xs font-mono cursor-pointer ${
                  detailEnd === 'B' ? 'bg-blue-600 text-white' : 'bg-[#151B27] text-slate-300'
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono bg-[#171E2E] text-slate-200 hover:text-white border border-[#283246] rounded cursor-pointer"
            title="Switch between CAD Blueprint Dark and Workshop Print Light sheet"
          >
            {drawingTheme === 'BLUEPRINT' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                Print Sheet
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-400" />
                Blueprint Dark
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setZoomScale((z) => (z >= 1.4 ? 1 : Number((z + 0.2).toFixed(1))))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-[#171E2E] text-slate-300 hover:text-white border border-[#283246] rounded cursor-pointer"
            title="Cycle schematic zoom"
          >
            <Maximize2 className="w-3 h-3" />
            {Math.round(zoomScale * 100)}%
          </button>
        </div>
      </div>

      {/* Explicit Schematic Verification Disclaimer */}
      <div className="px-4 py-1.5 bg-[#090D14] border-b border-[#1E2534] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-amber-300/90">
        <span>
          {dimensionsVerifiedFromDataLayer
            ? 'Verified manufacturer drawing — dimensions sourced from verified data layer'
            : 'Illustrative — diagram is not dimensionally verified; confirm specs before fabrication'}
        </span>
        <span className="text-slate-400">
          DWG: {design.designId} · WP CAP: {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} BAR)
        </span>
      </div>

      {/* Interactive Canvas */}
      <div className="p-4 overflow-x-auto bg-[#070A0F]">
        <div style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top left', transition: 'transform 150ms ease' }}>
          {viewMode === 'ASSEMBLED' && (
            <svg
              ref={svgRef}
              viewBox="0 0 1020 490"
              xmlns="http://www.w3.org/2000/svg"
              data-cad-theme={drawingTheme}
              data-cad-bg={p.bg}
              className="w-full min-w-[760px] h-auto rounded-lg border border-[#232A38]"
              style={{ backgroundColor: p.bg }}
            >
              <SharedCadDefs uid={uid} p={p} />
              <rect width="1020" height="490" fill={p.bg} />
              <rect width="1020" height="490" fill={`url(#cadMajor-${uid})`} />

              {/* ISO Engineering Drawing Sheet Borders & Zone Ticks */}
              <rect x="12" y="12" width="996" height="466" fill="none" stroke={p.border} strokeWidth="1.6" />
              <rect x="18" y="18" width="984" height="454" fill="none" stroke={p.border} strokeWidth="0.7" />
              {['1', '2', '3', '4', '5'].map((zone, idx) => (
                <g key={zone}>
                  <line x1={18 + (idx + 1) * 196} y1="12" x2={18 + (idx + 1) * 196} y2="18" stroke={p.border} strokeWidth="0.8" />
                  <text x={18 + idx * 196 + 98} y="16.5" textAnchor="middle" fill={p.inkMuted} fontSize="7" fontFamily="JetBrains Mono, monospace">
                    {zone}
                  </text>
                </g>
              ))}
              {['A', 'B', 'C'].map((rowLabel, idx) => (
                <text key={rowLabel} x="15" y={95 + idx * 145} textAnchor="middle" fill={p.inkMuted} fontSize="7" fontFamily="JetBrains Mono, monospace">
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
                  <rect x="335" y="59" width="350" height="24" rx="2" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1" />
                  <text x="510" y="74.5" textAnchor="middle" fill={p.dimColor} fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
                  <text x={(oalLeftX + hoseLeft) / 2} y="106" textAnchor="middle" fill={p.inkSecondary} fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                    CUT-OFF A: {design.cutCalculation.endACutOffMm} mm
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
                  <rect x="422" y="101" width="176" height="20" rx="2" fill={p.dimBg} stroke={p.dimColor} strokeWidth="0.8" />
                  <text x="510" y="114.5" textAnchor="middle" fill={p.dimColor} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
                  <text x={(hoseRight + oalRightX) / 2} y="106" textAnchor="middle" fill={p.inkSecondary} fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                    CUT-OFF B: {design.cutCalculation.endBCutOffMm} mm
                  </text>
                </>
              ) : (
                <g>
                  <rect x="290" y="64" width="440" height="26" rx="2" fill={p.dimBg} stroke={p.accentWarn} strokeWidth="1" />
                  <text x="510" y="81" textAnchor="middle" fill={p.accentWarn} fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    ILLUSTRATIVE DIAGRAM — DIMENSIONS PENDING DATA LAYER / OAL
                  </text>
                </g>
              )}

              {/* Flow Direction & Orientation Angle */}
              <line x1="425" y1="146" x2="595" y2="146" stroke={p.accentFlow} strokeWidth="1.5" markerEnd={`url(#flowArrow-${uid})`} />
              <text x="510" y="139" textAnchor="middle" fill={p.accentFlow} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                HYDRAULIC FLOW → · MEDIUM: {design.requirements.hydraulicMedium.replace(/_/g, ' ')}
              </text>
              {design.cutCalculation.orientationClockingDeg !== undefined && (
                <g>
                  <rect x="385" y="158" width="250" height="20" rx="2" fill={p.dimBg} stroke={p.accentSeal} strokeWidth="0.9" />
                  <text x="510" y="171.5" textAnchor="middle" fill={p.accentSeal} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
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
                  <text x="86" y="317" textAnchor="middle" fill={p.accentSeal} fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    ADAPTER A: {endAAdapters.map((a) => a.partNumber).join('+').slice(0, 14)}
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
                  <text x="196" y={cy + 91} textAnchor="middle" fill={p.dimColor} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    90° SWEPT ELBOW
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
                  <text x="172" y={cy + 78} textAnchor="middle" fill={p.dimColor} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    45° SWEPT ELBOW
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
              <text x="510" y={cy + 3.5} textAnchor="middle" fill="#F8FAFC" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {design.selectedHose.manufacturer.toUpperCase()} {design.selectedHose.family.toUpperCase()} · {design.selectedHose.standard} · {design.selectedHose.dashSize} · {design.selectedHose.maxWorkingPressurePsi} PSI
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
                  <text x="824" y={cy + 91} textAnchor="middle" fill={p.dimColor} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    90° SWEPT ELBOW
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
                  <text x="848" y={cy + 78} textAnchor="middle" fill={p.dimColor} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    45° SWEPT ELBOW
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
                  <text x="934" y="317" textAnchor="middle" fill={p.accentSeal} fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    ADAPTER B: {endBAdapters.map((a) => a.partNumber).join('+').slice(0, 14)}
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
                  <line x1={b.tx} y1={b.ty} x2={b.bx} y2={b.by - 10} stroke={p.dimColor} strokeWidth="0.95" markerStart={`url(#leaderDot-${uid})`} />
                  <circle cx={b.bx} cy={b.by} r="9.5" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1.2" />
                  <text x={b.bx} y={b.by + 3.5} textAnchor="middle" fill={p.dimColor} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    {b.num}
                  </text>
                </g>
              ))}

              {/* Engineering Spec Strip + Formal CAD Title Block */}
              <rect x="24" y="330" width="246" height="134" rx="2" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
              <text x="34" y="348" fill={p.dimColor} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                [1] END A: {design.endAHoseFitting.partNumber} ({design.endAHoseFitting.geometry})
              </text>
              <text x="34" y="365" fill={p.inkPrimary} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                Thread: {design.endAHoseFitting.threadSpec}
              </text>
              <text x="34" y="381" fill={p.inkSecondary} fontSize="9" fontFamily="JetBrains Mono, monospace">
                Std: {design.endAHoseFitting.threadStandard} · {design.endAHoseFitting.dashSize}
              </text>
              <text x="34" y="397" fill={p.inkMuted} fontSize="9" fontFamily="JetBrains Mono, monospace">
                [2] Ferrule: {design.crimpEndA.ferrulePartNumber.split('/')[0].trim()}
              </text>
              <text x="34" y="413" fill={p.accentWarn} fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                Crimp OD: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.crimpDiameterDisplay : 'Unknown / Blocked'}
              </text>
              <text x="34" y="429" fill={p.inkMuted} fontSize="8.5" fontFamily="JetBrains Mono, monospace">
                Die: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.dieSet : 'Requires CrimpSpec'}
              </text>
              <text x="34" y="445" fill={p.inkMuted} fontSize="8.5" fontFamily="JetBrains Mono, monospace">
                Insert Depth: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.insertionDepthDisplay : 'Pending'}
              </text>

              <rect x="278" y="330" width="246" height="134" rx="2" fill={p.cardBg} stroke={p.border} strokeWidth="1" />
              <text x="288" y="348" fill={p.dimColor} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                [5] END B: {design.endBHoseFitting.partNumber} ({design.endBHoseFitting.geometry})
              </text>
              <text x="288" y="365" fill={p.inkPrimary} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                Thread: {design.endBHoseFitting.threadSpec}
              </text>
              <text x="288" y="381" fill={p.inkSecondary} fontSize="9" fontFamily="JetBrains Mono, monospace">
                Std: {design.endBHoseFitting.threadStandard} · {design.endBHoseFitting.dashSize}
              </text>
              <text x="288" y="397" fill={p.inkMuted} fontSize="9" fontFamily="JetBrains Mono, monospace">
                [4] Ferrule: {design.crimpEndB.ferrulePartNumber.split('/')[0].trim()}
              </text>
              <text x="288" y="413" fill={p.accentWarn} fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                Crimp OD: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.crimpDiameterDisplay : 'Unknown / Blocked'}
              </text>
              <text x="288" y="429" fill={p.inkMuted} fontSize="8.5" fontFamily="JetBrains Mono, monospace">
                Die: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.dieSet : 'Requires CrimpSpec'}
              </text>
              <text x="288" y="445" fill={p.inkMuted} fontSize="8.5" fontFamily="JetBrains Mono, monospace">
                Insert Depth: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.insertionDepthDisplay : 'Pending'}
              </text>

              {/* ISO CAD Title Block (Bottom Right) */}
              <rect x="532" y="330" width="464" height="134" fill={p.cardBg} stroke={p.border} strokeWidth="1.4" />
              <line x1="532" y1="358" x2="996" y2="358" stroke={p.border} strokeWidth="1" />
              <line x1="532" y1="392" x2="996" y2="392" stroke={p.border} strokeWidth="1" />
              <line x1="532" y1="428" x2="996" y2="428" stroke={p.border} strokeWidth="1" />
              <line x1="764" y1="358" x2="764" y2="464" stroke={p.border} strokeWidth="1" />
              <line x1="882" y1="392" x2="882" y2="464" stroke={p.border} strokeWidth="1" />

              <text x="542" y="348" fill={p.inkPrimary} fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                HYDRAFORGE · HYDRAULIC ASSEMBLY SPECIFICATION
              </text>
              <text x="986" y="348" textAnchor="end" fill={statusStroke} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {design.validation.overallOutcome}
              </text>

              <text x="542" y="373" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">HOSE SERIES &amp; STANDARD</text>
              <text x="542" y="386" fill={p.inkPrimary} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {design.selectedHose.manufacturer} {design.selectedHose.family} ({design.selectedHose.partNumber})
              </text>

              <text x="774" y="373" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">CUSTOMER / MACHINE</text>
              <text x="774" y="386" fill={p.inkPrimary} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {(design.requirements.customerName || design.requirements.machineModel || 'Workshop Job').slice(0, 22)}
              </text>

              <text x="542" y="407" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">MAX WORKING PRESSURE CAP</text>
              <text x="542" y="421" fill={p.accentFlow} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} BAR)
              </text>

              <text x="774" y="407" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">MIN BEND RADIUS</text>
              <text x="774" y="421" fill={p.inkPrimary} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {design.selectedHose.minBendRadiusMm} mm
              </text>

              <text x="892" y="407" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">TEMP RANGE</text>
              <text x="892" y="421" fill={p.inkPrimary} fontSize="9" fontFamily="JetBrains Mono, monospace">
                {design.selectedHose.minTempC}..{design.selectedHose.maxTempC}°C
              </text>

              <text x="542" y="443" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">DRAWING NUMBER</text>
              <text x="542" y="457" fill={p.dimColor} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {design.designId}
              </text>

              <text x="774" y="443" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">UNITS / SCALE</text>
              <text x="774" y="457" fill={p.inkPrimary} fontSize="9" fontFamily="JetBrains Mono, monospace">
                mm · NTS
              </text>

              <text x="892" y="443" fill={p.inkMuted} fontSize="8" fontFamily="JetBrains Mono, monospace">QTY / SHEET</text>
              <text x="892" y="457" fill={p.inkPrimary} fontSize="9" fontFamily="JetBrains Mono, monospace">
                {design.requirements.quantity} EA · 1/1
              </text>
            </svg>
          )}

          {viewMode === 'EXPLODED' && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${Math.max(980, totalExplodedWidth)} 360`}
              xmlns="http://www.w3.org/2000/svg"
              data-cad-theme={drawingTheme}
              data-cad-bg={p.bg}
              className="w-full min-w-[760px] h-auto rounded-lg border border-[#232A38]"
              style={{ backgroundColor: p.bg }}
            >
              <SharedCadDefs uid={uid} p={p} />
              <rect width={Math.max(980, totalExplodedWidth)} height="360" fill={p.bg} />
              <rect width={Math.max(980, totalExplodedWidth)} height="360" fill={`url(#cadMajor-${uid})`} />
              <rect x="10" y="10" width={Math.max(960, totalExplodedWidth - 20)} height="340" fill="none" stroke={p.border} strokeWidth="1.4" />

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

              <text x="24" y="34" fill={p.dimColor} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {dimensionsVerifiedFromDataLayer ? 'EXPLODED ASSEMBLY SEQUENCE (VERIFIED)' : 'ILLUSTRATIVE EXPLODED COMPONENT SEQUENCE'}
              </text>
              <text x="24" y="50" fill={p.inkMuted} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                Assembly ID: {design.designId}  ·  Cut Hose: {dimensionsVerifiedFromDataLayer ? `${design.cutCalculation.cutHoseLengthMm} mm` : 'Pending verified data'}
              </text>

              {explodedParts.map((part, idx) => {
                const cx = part.x + part.w / 2;
                const isTop = idx % 2 === 0;
                const balloonY = isTop ? 82 : 292;
                const leaderStart = isTop ? 148 : 222;
                const leaderEnd = isTop ? 94 : 280;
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
                    <circle cx={cx} cy={balloonY} r="10.5" fill={p.dimBg} stroke={p.dimColor} strokeWidth="1.25" />
                    <text x={cx} y={balloonY + 3.5} textAnchor="middle" fill={p.dimColor} fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                      {part.id}
                    </text>
                    <text
                      x={cx}
                      y={isTop ? balloonY - 15 : balloonY + 20}
                      textAnchor="middle"
                      fill={p.inkPrimary}
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {part.label.slice(0, 20)}
                    </text>
                    <text
                      x={cx}
                      y={isTop ? balloonY + 21 : balloonY + 32}
                      textAnchor="middle"
                      fill={p.inkMuted}
                      fontSize="8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {part.subSpec.slice(0, 22)}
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-[#0C121D] border border-[#222B3C] rounded-lg p-3">
                <div>
                  <div className="text-slate-400">Fitting Part &amp; Series</div>
                  <div className="font-mono font-semibold text-white mt-0.5">
                    {activeFitting.partNumber} ({activeFitting.series})
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Thread &amp; Seat Angle</div>
                  <div className="font-mono font-semibold text-blue-300 mt-0.5">
                    {activeFitting.threadSpec} · {activeFitting.seatAngleDeg !== null ? `${activeFitting.seatAngleDeg}° seat` : '1:16 Taper'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Cut-Off Factor &amp; Rating</div>
                  <div className="font-mono font-semibold text-emerald-300 mt-0.5">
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
