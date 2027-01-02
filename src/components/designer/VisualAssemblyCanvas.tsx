import React, { useId, useMemo, useState } from 'react';
import { Eye, Layers, Maximize2, Moon, Sun, ZoomIn } from 'lucide-react';
import {
  ChainNode,
  ComponentGeometryAngle,
  HoseAssemblyDesign,
  ThreadStandardKey,
} from '../../types/designer';
import { lookupThreadProfile } from '../../data/designerTechnicalDb';
import {
  CadSheetTheme,
  CylindricalBreakPair,
  DraftingDefs,
  DraftingPalette,
  getDraftingPalette,
  HydraulicEndFeature,
  IsoDimensionLine,
  IsoSheetFrame,
  OrthoHex,
  SchematicThread,
  ThirdAngleProjectionSymbol,
} from './CadDraftingPrimitives';

export type TechnicalViewMode = 'ASSEMBLED' | 'EXPLODED' | 'CONNECTION_DETAIL';
export type DrawingTheme = CadSheetTheme;

interface VisualAssemblyCanvasProps {
  design: HoseAssemblyDesign;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  dimensionsVerifiedFromDataLayer?: boolean;
  endARotated180?: boolean;
  endBRotated180?: boolean;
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

/**
 * Authentic monochrome ISO 128 crimp ferrule / coupling shell with stepped
 * bellmouth collar, die compression flats, and hidden internal bite grooves.
 */
function IsoCrimpShell({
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
  p: DraftingPalette;
  side: 'left' | 'right';
}) {
  const top = cy - h / 2;
  const bot = cy + h / 2;
  const ch = 3;
  const collarW = 10;
  const path =
    side === 'left'
      ? `M ${x + ch} ${top} L ${x + collarW} ${top} L ${x + collarW} ${top + 2.5} L ${x + w - ch} ${top + 2.5} L ${x + w} ${top + ch + 2.5} L ${x + w} ${bot - ch - 2.5} L ${x + w - ch} ${bot - 2.5} L ${x + collarW} ${bot - 2.5} L ${x + collarW} ${bot} L ${x + ch} ${bot} L ${x} ${bot - ch} L ${x} ${top + ch} Z`
      : `M ${x + ch} ${top + 2.5} L ${x + w - collarW} ${top + 2.5} L ${x + w - collarW} ${top} L ${x + w - ch} ${top} L ${x + w} ${top + ch} L ${x + w} ${bot - ch} L ${x + w - ch} ${bot} L ${x + w - collarW} ${bot} L ${x + w - collarW} ${bot - 2.5} L ${x + ch} ${bot - 2.5} L ${x} ${bot - ch - 2.5} L ${x} ${top + ch + 2.5} Z`;

  const biteStart = side === 'left' ? x + 16 : x + 8;
  return (
    <g>
      <path d={path} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" strokeLinejoin="round" />
      {/* Subtle vertical crimp die witness marks */}
      {[0, 1, 2, 3].map((k) => {
        const fx = biteStart + k * 9.5;
        return (
          <line
            key={k}
            x1={fx}
            y1={top + 4}
            x2={fx}
            y2={bot - 4}
            stroke={p.inkThin}
            strokeWidth="0.7"
            opacity="0.7"
          />
        );
      })}
      {/* Thin hidden internal hose insertion stop line */}
      <line
        x1={side === 'left' ? x + 12 : x + w - 12}
        y1={top + 5}
        x2={side === 'left' ? x + 12 : x + w - 12}
        y2={bot - 5}
        stroke={p.inkMid}
        strokeWidth="0.7"
        strokeDasharray="3 2"
      />
      {/* Hidden internal stem bore */}
      <line x1={x} y1={cy - 11} x2={x + w} y2={cy - 11} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="3.5 2.5" />
      <line x1={x} y1={cy + 11} x2={x + w} y2={cy + 11} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="3.5 2.5" />
    </g>
  );
}

/**
 * Authentic ASME Y14.5 Half-Section / Cutaway Detail Sheet (Section A-A).
 * Opposing 45° / 135° cross-hatching separates mating metal parts,
 * unhatched bore shows internal flow passage, precise sealing cone/O-ring shown.
 */
function renderThreadDetailProfile(
  standard: ThreadStandardKey,
  dashSize: string,
  gender: string,
  endLabel: string,
  uid: string,
  p: DraftingPalette
) {
  const profile = lookupThreadProfile(standard, dashSize);
  const specLine = profile ? `${profile.threadDesignation} (${profile.pitchOrTpi})` : `${dashSize} Unspecified`;
  const sealLine = profile ? profile.sealingMethod : 'Requires measurement / thread pitch gauge verification';
  const odLine = profile?.maleOdMm
    ? `Ø${profile.maleOdMm} mm MAJ · Ø${profile.femaleIdMm ?? '—'} mm MIN`
    : 'Verify per ISO/SAE thread table';

  const cy = 152;
  const sheetW = 760;
  const sheetH = 316;

  return (
    <svg
      viewBox={`0 0 ${sheetW} ${sheetH}`}
      preserveAspectRatio="xMidYMid meet"
      className="w-full max-w-full h-auto block rounded border"
      style={{ backgroundColor: p.paper, borderColor: p.border }}
    >
      <DraftingDefs uid={uid} p={p} />
      <IsoSheetFrame width={sheetW} height={sheetH} p={p} uid={uid} />

      {/* Centerline Axis */}
      <line x1="30" y1={cy} x2="730" y2={cy} stroke={p.centerline} strokeWidth="0.65" strokeDasharray="16 3.5 2.5 3.5" />

      {/* Minimal Header Line (ISO detail label, no noisy box) */}
      <text x="32" y="40" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
        SECTION A-A · {endLabel} · {standard.replace(/_/g, ' ')} {dashSize} ({gender})
      </text>
      <text x="728" y="40" textAnchor="end" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
        SCALE NTS · {specLine}
      </text>
      <line x1="28" y1="48" x2="732" y2="48" stroke={p.border} strokeWidth="0.8" />

      {/* JIC 37° / BSPP 60° / Komatsu 30° / JIS 30° Conical Seat Section */}
      {(standard === 'JIC_37' || standard === 'BSPP' || standard === 'KOMATSU_30' || standard === 'JIS_30_BSPP') && (() => {
        const coneLabel =
          standard === 'JIC_37'
            ? '37° FLARE (74° INCL.)'
            : standard === 'KOMATSU_30' || standard === 'JIS_30_BSPP'
              ? '30° FLARE (60° INCL.)'
              : '60° INTERNAL CONE';
        const isInternal = standard === 'BSPP' || standard === 'KOMATSU_30';
        const topWall = isInternal
          ? 'M 95 90 L 145 90 L 145 104 L 295 104 L 295 116 L 260 134 L 95 134 Z'
          : 'M 95 90 L 145 90 L 145 104 L 258 104 L 300 129 L 300 134 L 95 134 Z';
        const botWall = isInternal
          ? 'M 95 170 L 260 170 L 295 188 L 295 200 L 145 200 L 145 214 L 95 214 Z'
          : 'M 95 170 L 300 170 L 300 175 L 258 200 L 145 200 L 145 214 L 95 214 Z';
        return (
          <g>
            {/* Male cut half-section (unhatched bore in center) */}
            <path d={topWall} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" strokeLinejoin="round" />
            <path d={botWall} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="95" y="134" width={isInternal ? 165 : 205} height="36" fill={p.boreFill} />
            {/* Thread root/crest representation on outer wall */}
            <line x1="152" y1="100" x2="254" y2="100" stroke={p.inkHeavy} strokeWidth="0.9" />
            <line x1="152" y1="204" x2="254" y2="204" stroke={p.inkHeavy} strokeWidth="0.9" />
            <SchematicThread x={152} cy={102} majorHalfH={3} length={102} pitch={5.5} p={p} uid={uid} />
            <SchematicThread x={152} cy={202} majorHalfH={3} length={102} pitch={5.5} p={p} uid={uid} />

            {/* Dowty bonded seal on BSPP port stud */}
            {standard === 'BSPP' && (
              <g>
                <rect x="146" y="92" width="8" height="12" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.1" />
                <rect x="146" y="200" width="8" height="12" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.1" />
                <rect x="146" y="101" width="8" height="3.5" fill={p.sealInk} />
                <rect x="146" y="199.5" width="8" height="3.5" fill={p.sealInk} />
              </g>
            )}

            {/* Critical sealing cone line highlight */}
            {isInternal ? (
              <>
                <line x1="295" y1="116" x2="260" y2="134" stroke={p.sealInk} strokeWidth="2.4" />
                <line x1="295" y1="188" x2="260" y2="170" stroke={p.sealInk} strokeWidth="2.4" />
              </>
            ) : (
              <>
                <line x1="258" y1="104" x2="300" y2="129" stroke={p.sealInk} strokeWidth="2.4" />
                <line x1="258" y1="200" x2="300" y2="175" stroke={p.sealInk} strokeWidth="2.4" />
              </>
            )}

            {/* Right mating swivel nut (opposing 135° hatch per ASME Y14.5!) */}
            <path d="M 392 84 L 494 84 L 494 106 L 430 106 L 430 112 L 392 112 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d="M 392 192 L 430 192 L 430 198 L 494 198 L 494 220 L 392 220 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            {/* Mating female insert nose */}
            <path
              d={
                isInternal
                  ? 'M 404 134 L 448 116 L 620 116 L 620 134 Z'
                  : 'M 412 132 L 448 108 L 620 108 L 620 134 Z'
              }
              fill={`url(#isoHatchA-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.35"
            />
            <path
              d={
                isInternal
                  ? 'M 404 170 L 448 188 L 620 188 L 620 170 Z'
                  : 'M 412 172 L 448 196 L 620 196 L 620 170 Z'
              }
              fill={`url(#isoHatchA-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.35"
            />
            <rect x="404" y="134" width="216" height="36" fill={p.boreFill} />

            {/* Leader callouts */}
            <line x1="278" y1="116" x2="306" y2="74" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <line x1="306" y1="74" x2="455" y2="74" stroke={p.inkMid} strokeWidth="0.75" />
            <text x="312" y="70" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {coneLabel}
            </text>

            <line x1="468" y1="90" x2="496" y2="74" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <line x1="496" y1="74" x2="650" y2="74" stroke={p.inkMid} strokeWidth="0.75" />
            <text x="502" y="70" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              SWIVEL NUT (135° SECT.)
            </text>

            {/* Vertical Major OD dimension */}
            {profile?.maleOdMm && (
              <g>
                <line x1="60" y1="104" x2="142" y2="104" stroke={p.inkThin} strokeWidth="0.6" />
                <line x1="60" y1="200" x2="142" y2="200" stroke={p.inkThin} strokeWidth="0.6" />
                <line
                  x1="68"
                  y1="105"
                  x2="68"
                  y2="199"
                  stroke={p.dimInk}
                  strokeWidth="0.9"
                  markerStart={`url(#isoArrStart-${uid})`}
                  markerEnd={`url(#isoArrEnd-${uid})`}
                />
                <text x="68" y="232" textAnchor="middle" fill={p.dimInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                  Ø{profile.maleOdMm}
                </text>
              </g>
            )}
          </g>
        );
      })()}

      {/* SAE ORFS Flat Face + Groove O-Ring */}
      {standard === 'SAE_ORFS' && (
        <g>
          <path d="M 95 90 L 145 90 L 145 102 L 296 102 L 296 134 L 95 134 Z" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d="M 95 170 L 296 170 L 296 202 L 145 202 L 145 214 L 95 214 Z" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="95" y="134" width="201" height="36" fill={p.boreFill} />
          {/* O-Ring Groove pockets */}
          <rect x="285" y="112" width="11" height="12" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.1" />
          <rect x="285" y="180" width="11" height="12" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.1" />
          <circle cx="292" cy="118" r="4.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
          <circle cx="292" cy="186" r="4.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
          <line x1="298" y1="84" x2="298" y2="220" stroke={p.inkThin} strokeWidth="0.7" strokeDasharray="4 3" />

          {/* Female Flat Sleeve + Swivel Nut */}
          <path d="M 388 84 L 494 84 L 494 106 L 424 106 L 424 112 L 388 112 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
          <path d="M 388 192 L 424 192 L 424 198 L 494 198 L 494 220 L 388 220 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
          <rect x="406" y="106" width="214" height="28" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
          <rect x="406" y="170" width="214" height="28" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
          <rect x="406" y="134" width="214" height="36" fill={p.boreFill} />
          <line x1="406" y1="106" x2="406" y2="198" stroke={p.sealInk} strokeWidth="2.4" />

          <line x1="292" y1="112" x2="270" y2="74" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
          <line x1="90" y1="74" x2="270" y2="74" stroke={p.inkMid} strokeWidth="0.75" />
          <text x="94" y="70" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            0° FLAT FACE + O-RING
          </text>
          <text x="412" y="74" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
            DROP-IN FLAT SLEEVE
          </text>
        </g>
      )}

      {/* NPT / BSPT 1:16 Tapered Pipe Thread Interference */}
      {(standard === 'NPT' || standard === 'BSPT') && (
        <g>
          <path d="M 95 90 L 145 90 L 145 100 L 296 112 L 296 134 L 95 134 Z" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d="M 95 170 L 296 170 L 296 192 L 145 204 L 145 214 L 95 214 Z" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="95" y="134" width="201" height="36" fill={p.boreFill} />
          <line x1="145" y1="97" x2="296" y2="109" stroke={p.sealInk} strokeWidth="1.9" />
          <line x1="145" y1="207" x2="296" y2="195" stroke={p.sealInk} strokeWidth="1.9" />

          {/* Female Tapered Port Block */}
          <path d="M 388 84 L 626 84 L 626 220 L 388 220 L 388 202 L 545 189 L 545 115 L 388 102 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
          <rect x="545" y="134" width="81" height="36" fill={p.boreFill} />
          <line x1="388" y1="102" x2="545" y2="115" stroke={p.warn} strokeWidth="1.8" strokeDasharray="5 3" />
          <line x1="388" y1="202" x2="545" y2="189" stroke={p.warn} strokeWidth="1.8" strokeDasharray="5 3" />

          <text x="95" y="74" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            1:16 TAPER (1°47&apos;) · {standard === 'NPT' ? '60° SELLERS' : '55° WHITWORTH'}
          </text>
          <text x="405" y="74" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
            FLANK INTERFERENCE PORT
          </text>
        </g>
      )}

      {/* SAE ORB / Metric ISO 6149 Boss Stud */}
      {(standard === 'SAE_ORB' || standard === 'METRIC_STRAIGHT') && (
        <g>
          <path d="M 95 86 L 152 86 L 152 104 L 172 104 L 172 108 L 296 108 L 296 134 L 95 134 Z" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d="M 95 170 L 296 170 L 296 196 L 172 196 L 172 200 L 152 200 L 152 218 L 95 218 Z" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="95" y="134" width="201" height="36" fill={p.boreFill} />
          <circle cx="162" cy="102" r="6" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
          <circle cx="162" cy="202" r="6" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

          <path d="M 388 82 L 626 82 L 626 222 L 388 222 L 388 202 L 412 192 L 548 192 L 548 112 L 412 112 L 388 102 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
          <rect x="548" y="134" width="78" height="36" fill={p.boreFill} />
          <line x1="388" y1="102" x2="412" y2="112" stroke={p.sealInk} strokeWidth="2.4" />
          <line x1="388" y1="202" x2="412" y2="192" stroke={p.sealInk} strokeWidth="2.4" />

          <text x="90" y="74" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            UNDERCUT BOSS O-RING STUD
          </text>
          <text x="394" y="74" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
            12°–15° CHAMFERED PORT
          </text>
        </g>
      )}

      {/* DIN 24° Light (L) / Heavy (S) */}
      {(standard === 'DIN_24_LIGHT' || standard === 'DIN_24_HEAVY') && (() => {
        const isHeavy = standard === 'DIN_24_HEAVY';
        const bh = isHeavy ? 14 : 18;
        return (
          <g>
            <path d={`M 95 ${isHeavy ? 86 : 92} L 148 ${isHeavy ? 86 : 92} L 148 100 L 296 100 L 296 ${cy - bh - 18} L 248 ${cy - bh} L 95 ${cy - bh} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <path d={`M 95 ${cy + bh} L 248 ${cy + bh} L 296 ${cy + bh + 18} L 296 204 L 148 204 L 148 ${isHeavy ? 218 : 212} L 95 ${isHeavy ? 218 : 212} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <line x1="296" y1={cy - bh - 18} x2="248" y2={cy - bh} stroke={p.sealInk} strokeWidth="2.4" />
            <line x1="296" y1={cy + bh + 18} x2="248" y2={cy + bh} stroke={p.sealInk} strokeWidth="2.4" />
            <rect x="95" y={cy - bh} width="153" height={bh * 2} fill={p.boreFill} />

            {/* DKO Swivel */}
            <path d="M 388 84 L 494 84 L 494 106 L 424 106 L 424 112 L 388 112 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d="M 388 192 L 424 192 L 424 198 L 494 198 L 494 220 L 388 220 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d={`M 402 ${cy - bh} L 444 ${cy - bh - 16} L 620 ${cy - bh - 16} L 620 ${cy - bh} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
            <path d={`M 402 ${cy + bh} L 444 ${cy + bh + 16} L 620 ${cy + bh + 16} L 620 ${cy + bh} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
            <circle cx="422" cy={cy - bh - 8} r="4.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
            <circle cx="422" cy={cy + bh + 8} r="4.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

            <text x="95" y="74" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              24° INTERNAL CONE ({isHeavy ? 'HEAVY S' : 'LIGHT L'})
            </text>
            <text x="394" y="74" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              DKO SWIVEL + CAPTIVE O-RING
            </text>
          </g>
        );
      })()}

      {/* SAE Code 61 / 62 Flange */}
      {(standard === 'SAE_FLANGE_61' || standard === 'SAE_FLANGE_62') && (() => {
        const is62 = standard === 'SAE_FLANGE_62';
        const hw = is62 ? 32 : 22;
        const hx = 286 - hw;
        return (
          <g>
            <path d={`M 95 114 L ${hx} 114 L ${hx} ${is62 ? 80 : 88} L 286 ${is62 ? 80 : 88} L 286 134 L 95 134 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <path d={`M 95 170 L 286 170 L 286 ${is62 ? 224 : 216} L ${hx} ${is62 ? 224 : 216} L ${hx} 190 L 95 190 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <circle cx="286" cy="112" r="5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
            <circle cx="286" cy="192" r="5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
            {/* Split clamp phantom outline */}
            <rect x={hx - 4} y="66" width={hw + 2} height="14" fill="none" stroke={p.inkThin} strokeWidth="0.85" strokeDasharray="3.5 2" />
            <rect x={hx - 4} y="224" width={hw + 2} height="14" fill="none" stroke={p.inkThin} strokeWidth="0.85" strokeDasharray="3.5 2" />

            {/* Manifold pad */}
            <rect x="388" y="78" width="236" height="56" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <rect x="388" y="170" width="236" height="56" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <rect x="388" y="88" width="52" height="14" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
            <rect x="388" y="202" width="52" height="14" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
            <line x1="388" y1="78" x2="388" y2="226" stroke={p.sealInk} strokeWidth="2.4" />

            <text x="90" y="64" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {is62 ? 'CODE 62 HEAVY (CAT = 14.2)' : 'CODE 61 STD + O-RING'}
            </text>
            <text x="394" y="64" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              4-BOLT PORT PAD
            </text>
          </g>
        );
      })()}

      {/* DIN 71412 / BS 1486 Hydraulic Grease Nipple (Section A-A) */}
      {standard === 'GREASE_NIPPLE' && (
        <g>
          {/* Tapered BSP thread body */}
          <path
            d="M 145 112 L 265 116 L 265 188 L 145 192 Z"
            fill={`url(#isoHatchA-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1.5"
          />
          {/* Hex collar */}
          <OrthoHex x={265} cy={152} w={56} h={108} uid={uid} p={p} />
          {/* Neck + bulged hydraulic coupler head */}
          <path
            d="M 321 128 L 368 134 Q 405 116 442 132 L 442 172 Q 405 188 368 170 L 321 176 Z"
            fill={`url(#isoCyl-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          {/* Internal bore & spring-loaded check ball */}
          <rect x="145" y="142" width="235" height="20" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="0.9" />
          <circle cx="430" cy="152" r="10.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="1" />
          {/* Coil spring schematic lines */}
          <polyline
            points="342,145 352,159 362,145 372,159 382,145 392,159 402,145 412,159 419,152"
            fill="none"
            stroke={p.inkHeavy}
            strokeWidth="1.1"
          />
          {/* Datum centerline */}
          <line x1="120" y1="152" x2="472" y2="152" stroke={p.centerline} strokeWidth="0.75" strokeDasharray="10 2.5 2 2.5" />
          <text x="142" y="76" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            DIN 71412 / BS 1486 HYDRAULIC GREASE NIPPLE
          </text>
          <text x="142" y="95" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
            1:16 TAPER THREAD · CHECK BALL &amp; SPRING SEAT
          </text>
          <text x="488" y="146" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            HYDRAULIC
          </text>
          <text x="488" y="164" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
            COUPLER HEAD
          </text>
        </g>
      )}

      {/* Fallback / Unspecified / Banjo / Quick Coupling */}
      {(standard === 'UNSPECIFIED' ||
        standard === 'BANJO_BSP' ||
        standard === 'BANJO_METRIC' ||
        standard === 'QUICK_COUPLING_ISO_A' ||
        standard === 'QUICK_COUPLING_FLAT_FACE') && (
        <g>
          <rect x="130" y="102" width="500" height="100" fill="none" stroke={p.inkMid} strokeWidth="1.2" strokeDasharray="6 3" />
          <text x="380" y="148" textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            {standard === 'UNSPECIFIED'
              ? 'PORT STANDARD UNSPECIFIED — VERIFY WITH GAUGE & CALIPER'
              : `${standard.replace(/_/g, ' ')} — REFER TO MANUFACTURER SECTION`}
          </text>
          <text x="380" y="170" textAnchor="middle" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
            {odLine}
          </text>
        </g>
      )}

      {/* Footer Spec Strip */}
      <rect x="20" y="256" width={sheetW - 34} height="50" fill={p.paperTint} stroke={p.border} strokeWidth="1.2" />
      <text x="32" y="277" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
        SEAL: {sealLine}
      </text>
      <text x="32" y="297" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
        {odLine} · MAX WP: {profile ? `${profile.maxRecommendedPsi} PSI (${profile.maxRecommendedBar} bar)` : 'Per Table'}
      </text>
    </svg>
  );
}

/** Authentic ISO 128 mechanical silhouette for Exploded Assembly View */
function ExplodedComponentShape({
  part,
  cy,
  uid,
  p,
}: {
  part: ExplodedPartItem;
  cy: number;
  uid: string;
  p: DraftingPalette;
}) {
  const { x, w, role } = part;

  if (role === 'port') {
    return (
      <g>
        <rect x={x} y={cy - 40} width={w} height={80} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
        <rect x={x + 12} y={cy - 15} width={w - 12} height={30} fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
        <text x={x + w / 2} y={cy + 4} textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
          {part.code}
        </text>
      </g>
    );
  }

  if (role === 'adapter') {
    const hw = 22;
    const endW = Math.max(12, (w - hw) / 2);
    return (
      <g>
        <SchematicThread x={x} cy={cy} majorHalfH={13} length={endW} p={p} uid={uid} chamferLeft />
        <SchematicThread x={x + endW + hw} cy={cy} majorHalfH={13} length={endW} p={p} uid={uid} chamferRight />
        <OrthoHex x={x + endW} cy={cy} w={hw} h={42} uid={uid} p={p} />
      </g>
    );
  }

  if (role === 'nut') {
    return (
      <g>
        <rect x={x + 4} y={cy - 12} width={w - 8} height={24} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
        <OrthoHex x={x + 12} cy={cy} w={w - 24} h={46} uid={uid} p={p} />
      </g>
    );
  }

  if (role === 'insert') {
    return (
      <g>
        <rect x={x + 4} y={cy - 13} width={14} height={26} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
        {[0, 1, 2, 3].map((b) => {
          const bx = x + 18 + b * 11;
          return (
            <polygon
              key={b}
              points={`${bx},${cy - 12} ${bx + 9},${cy - 9} ${bx + 9},${cy + 9} ${bx},${cy + 12}`}
              fill={`url(#isoCyl-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.15"
            />
          );
        })}
      </g>
    );
  }

  if (role === 'ferrule') {
    return <IsoCrimpShell x={x + 4} cy={cy} w={w - 8} h={50} uid={uid} p={p} side="left" />;
  }

  // Stepped hydraulic hose cutaway (cover / wire braid / inner tube / bore)
  return (
    <g>
      <rect x={x} y={cy - 22} width={w - 42} height={44} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
      <rect x={x + w - 42} y={cy - 19} width={24} height={38} fill={`url(#isoBraid-${uid})`} stroke={p.inkHeavy} strokeWidth="1.1" />
      <rect x={x + w - 18} y={cy - 14} width={18} height={28} fill={`url(#isoRubber-${uid})`} stroke={p.inkHeavy} strokeWidth="1.1" />
      <CylindricalBreakPair x={x + (w - 42) / 2} cy={cy} halfH={22} uid={uid} p={p} />
    </g>
  );
}

export const VisualAssemblyCanvas: React.FC<VisualAssemblyCanvasProps> = ({
  design,
  svgRef,
  dimensionsVerifiedFromDataLayer = false,
  endARotated180 = false,
  endBRotated180 = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const [viewMode, setViewMode] = useState<TechnicalViewMode>('ASSEMBLED');
  const [drawingTheme, setDrawingTheme] = useState<DrawingTheme>(() =>
    typeof document !== 'undefined' && !document.documentElement.classList.contains('dark')
      ? 'WORKSHOP_LIGHT'
      : 'BLUEPRINT'
  );
  const [detailEnd, setDetailEnd] = useState<'A' | 'B'>('A');
  const [zoomScale, setZoomScale] = useState<number>(1);

  React.useEffect(() => {
    const onThemeChange = (e: Event) => {
      const next = (e as CustomEvent<'dark' | 'light'>).detail;
      setDrawingTheme(next === 'light' ? 'WORKSHOP_LIGHT' : 'BLUEPRINT');
    };
    window.addEventListener('hydraforge-theme-change', onThemeChange);
    return () => window.removeEventListener('hydraforge-theme-change', onThemeChange);
  }, []);

  const p = useMemo(() => getDraftingPalette(drawingTheme), [drawingTheme]);

  const explodedParts = useMemo<ExplodedPartItem[]>(() => {
    const items: ExplodedPartItem[] = [];
    let cursorX = 38;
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
      cursorX += w + 22;
    };

    design.endAChain.forEach((n: ChainNode) => {
      if (n.kind === 'MACHINE_PORT') {
        addPart('End A Port', n.inputPort.dashSize, n.inputPort.threadStandard.replace(/_/g, ' '), 66, 'port');
      } else if (n.kind === 'ADAPTER' || n.kind === 'REDUCER') {
        addPart(n.kind, n.partNumber, `${n.inputPort.dashSize}→${n.outputPort.dashSize}`, 76, 'adapter');
      } else if (n.kind === 'HOSE_FITTING') {
        addPart(`End A Nut (${n.geometry})`, n.partNumber, n.inputPort.threadStandard.replace(/_/g, ' '), 72, 'nut', n.geometry);
        addPart('End A Stem', `STEM ${design.selectedHose.dashSize}`, `Ins ${design.crimpEndA.insertionDepthDisplay}`, 66, 'insert');
        addPart('End A Ferrule', design.crimpEndA.ferrulePartNumber.split('/')[0].trim(), design.crimpEndA.crimpDiameterDisplay, 64, 'ferrule');
      }
    });

    addPart(
      `Hose ${design.selectedHose.family}`,
      `${design.cutCalculation.cutHoseLengthMm} mm`,
      `${design.selectedHose.partNumber} · ${design.selectedHose.dashSize}`,
      188,
      'hose'
    );

    const revB = [...design.endBChain].reverse();
    revB.forEach((n: ChainNode) => {
      if (n.kind === 'HOSE_FITTING') {
        addPart('End B Ferrule', design.crimpEndB.ferrulePartNumber.split('/')[0].trim(), design.crimpEndB.crimpDiameterDisplay, 64, 'ferrule');
        addPart('End B Stem', `STEM ${design.selectedHose.dashSize}`, `Ins ${design.crimpEndB.insertionDepthDisplay}`, 66, 'insert');
        addPart(`End B Nut (${n.geometry})`, n.partNumber, n.inputPort.threadStandard.replace(/_/g, ' '), 72, 'nut', n.geometry);
      } else if (n.kind === 'ADAPTER' || n.kind === 'REDUCER') {
        addPart(n.kind, n.partNumber, `${n.inputPort.dashSize}→${n.outputPort.dashSize}`, 76, 'adapter');
      } else if (n.kind === 'MACHINE_PORT') {
        addPart('End B Port', n.inputPort.dashSize, n.inputPort.threadStandard.replace(/_/g, ' '), 66, 'port');
      }
    });

    return items;
  }, [design]);

  const totalExplodedWidth =
    explodedParts.length > 0
      ? explodedParts[explodedParts.length - 1].x + explodedParts[explodedParts.length - 1].w + 42
      : 1080;

  const endAAdapters = design.endAChain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING');
  const endBAdapters = design.endBChain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING');

  const activeEndSpec = detailEnd === 'A' ? design.requirements.endA : design.requirements.endB;
  const activeFitting = detailEnd === 'A' ? design.endAHoseFitting : design.endBHoseFitting;

  const statusColor =
    design.validation.overallOutcome === 'GREEN'
      ? p.ok
      : design.validation.overallOutcome === 'AMBER'
        ? p.warn
        : p.err;

  const cy = 224;
  const ferruleALeft = 256;
  const ferruleW = 54;
  const hoseLeft = ferruleALeft + ferruleW; // 310
  const hoseRight = 710;
  const ferruleBLeft = hoseRight; // 710
  const ferruleBRight = ferruleBLeft + ferruleW; // 764

  const oalLeftX =
    design.endAHoseFitting.geometry === '90°'
      ? 192
      : design.endAHoseFitting.geometry === '45°'
        ? 178
        : 164;
  const oalRightX =
    design.endBHoseFitting.geometry === '90°'
      ? 828
      : design.endBHoseFitting.geometry === '45°'
        ? 842
        : 856;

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
            Section A-A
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
                  detailEnd === 'B'
                    ? 'bg-brand-600/15 dark:bg-brand-600/20 text-brand-700 dark:text-brand-300 font-semibold'
                    : 'bg-surface-2 text-text-muted hover:text-text'
                }`}
              >
                End B ({design.endBHoseFitting.dashSize})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDrawingTheme((t) => (t === 'BLUEPRINT' ? 'WORKSHOP_LIGHT' : 'BLUEPRINT'))}
            aria-label={drawingTheme === 'BLUEPRINT' ? 'Switch to white ISO print sheet' : 'Switch to dark CAD sheet'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-mono bg-surface-2 text-text hover:border-text-muted/50 border border-line rounded-md cursor-pointer"
          >
            {drawingTheme === 'BLUEPRINT' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Print Sheet
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                Dark CAD
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setZoomScale((z) => (z >= 2 ? 1 : Number((z + 0.5).toFixed(1))))}
            aria-label={zoomScale === 1 ? 'Zoom schematic, currently fitted to device' : `Cycle schematic zoom, currently ${Math.round(zoomScale * 100)} percent`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-mono tabular-nums bg-surface-2 text-text-muted hover:text-text border border-line rounded-md cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            {zoomScale === 1 ? 'Fit' : `${Math.round(zoomScale * 100)}%`}
          </button>
        </div>
      </div>

      {/* Explicit Schematic Verification Disclaimer */}
      <div className="px-4 py-2 bg-surface-0 border-b border-line flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-amber-300">
        <span>
          {dimensionsVerifiedFromDataLayer
            ? 'Verified manufacturer drawing — ISO 128 layout sourced from verified data layer'
            : 'Illustrative — diagram is not dimensionally verified; confirm specs before fabrication'}
        </span>
        <span className="text-text-muted tabular-nums">
          DWG: {design.designId} · WP: {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} BAR)
        </span>
      </div>

      {/* Interactive Responsive Canvas */}
      <div className="p-2 sm:p-3 overflow-x-auto bg-surface-0">
        <div
          className="w-full transition-[width] duration-150 ease-out"
          style={zoomScale > 1 ? { width: `${Math.round(zoomScale * 100)}%` } : undefined}
        >
          {viewMode === 'ASSEMBLED' && (
            <svg
              ref={svgRef}
              viewBox="0 0 1020 500"
              preserveAspectRatio="xMidYMid meet"
              xmlns="http://www.w3.org/2000/svg"
              data-cad-theme={drawingTheme}
              data-cad-bg={p.paper}
              className="w-full max-w-full h-auto block rounded border"
              style={{ backgroundColor: p.paper, borderColor: p.border }}
            >
              <DraftingDefs uid={uid} p={p} />
              <IsoSheetFrame width={1020} height={500} p={p} uid={uid} />

              {/* Main Assembly Datum Centerline (ISO 128 chain thin line) */}
              <line x1="36" y1={cy} x2="984" y2={cy} stroke={p.centerline} strokeWidth="0.65" strokeDasharray="16 3.5 2.5 3.5" />

              {dimensionsVerifiedFromDataLayer && design.cutCalculation.overallLengthMm > 0 ? (
                <>
                  {/* Overall Assembly Length (OAL) Dimension */}
                  <IsoDimensionLine
                    x1={oalLeftX}
                    x2={oalRightX}
                    yDim={66}
                    yRef1={cy - 34}
                    yRef2={cy - 34}
                    label={`OAL: ${design.cutCalculation.overallLengthMm} ±${design.cutCalculation.toleranceMm} mm`}
                    uid={uid}
                    p={p}
                    color={p.inkHeavy}
                    bg={p.paper}
                  />
                  {/* Sub-dimension chain: Cut-Off A | Hose Cut Length | Cut-Off B */}
                  <IsoDimensionLine
                    x1={oalLeftX}
                    x2={hoseLeft}
                    yDim={108}
                    yRef1={cy - 30}
                    yRef2={cy - 24}
                    label={`C1: ${design.cutCalculation.endACutOffMm}`}
                    uid={uid}
                    p={p}
                    color={p.inkMid}
                    bg={p.paper}
                  />
                  <IsoDimensionLine
                    x1={hoseLeft}
                    x2={hoseRight}
                    yDim={108}
                    yRef1={cy - 24}
                    yRef2={cy - 24}
                    label={`CUT HOSE: ${design.cutCalculation.cutHoseLengthMm} mm`}
                    uid={uid}
                    p={p}
                    color={p.dimInk}
                    bg={p.paper}
                  />
                  <IsoDimensionLine
                    x1={hoseRight}
                    x2={oalRightX}
                    yDim={108}
                    yRef1={cy - 24}
                    yRef2={cy - 30}
                    label={`C2: ${design.cutCalculation.endBCutOffMm}`}
                    uid={uid}
                    p={p}
                    color={p.inkMid}
                    bg={p.paper}
                  />
                </>
              ) : (
                <g>
                  <line x1="250" y1="70" x2="770" y2="70" stroke={p.inkThin} strokeWidth="0.7" strokeDasharray="4 3" />
                  <rect x="290" y="57" width="440" height="24" fill={p.paper} />
                  <text x="510" y="73" textAnchor="middle" fill={p.warn} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                    ILLUSTRATIVE — DIMENSIONS PENDING DATA LAYER / OAL
                  </text>
                </g>
              )}

              {/* Flow & Orientation Annotation */}
              <text x="510" y="148" textAnchor="middle" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                FLOW → · {design.requirements.hydraulicMedium.replace(/_/g, ' ')}
                {design.cutCalculation.orientationClockingDeg !== undefined
                  ? ` · PHASE: ${design.cutCalculation.orientationClockingDeg}°`
                  : ''}
              </text>

              {/* END A ENTIRE SIDE (Adapter(s) + Hose Fitting) */}
              {(() => {
                const countA = endAAdapters.length;
                const availLeftA = 36;
                const availRightA = oalLeftX - 10;
                const slotWA = countA > 0 ? Math.min(60, Math.max(36, (availRightA - availLeftA) / countA)) : 0;
                const adpStartA = countA > 0 ? availRightA - countA * slotWA : oalLeftX;
                const adpMidA = (adpStartA + availRightA) / 2;
                const straightMinX = countA > 0 ? adpStartA : 164;
                const straightPivotAX = (straightMinX + ferruleALeft) / 2;

                const renderEndAAdapters = countA > 0 && (
                  <g
                    transform={
                      endARotated180 && design.endAHoseFitting.geometry !== 'Straight'
                        ? `rotate(180 ${adpMidA} ${cy})`
                        : undefined
                    }
                  >
                    {endAAdapters.map((adp, idx) => {
                      const ax = availRightA - (countA - idx) * slotWA;
                      const hw = Math.min(18, slotWA * 0.42);
                      const endW = Math.max(8, (slotWA - hw - 4) / 2);
                      return (
                        <g key={adp.id || idx}>
                          <SchematicThread x={ax + 2} cy={cy} majorHalfH={11} length={endW} p={p} uid={uid} chamferLeft />
                          <SchematicThread x={ax + 2 + endW + hw} cy={cy} majorHalfH={11} length={endW} p={p} uid={uid} chamferRight />
                          <OrthoHex x={ax + 2 + endW} cy={cy} w={hw} h={36} uid={uid} p={p} />
                        </g>
                      );
                    })}
                  </g>
                );

                return (
                  <g>
                    {design.endAHoseFitting.geometry === '90°' ? (
                      <>
                        {renderEndAAdapters}
                        <g transform={endARotated180 ? `translate(0 ${cy * 2}) scale(1 -1)` : undefined}>
                          <path
                            d={`M ${ferruleALeft} ${cy - 12} L 216 ${cy - 12} A 26 26 0 0 0 190 ${cy + 14} L 190 ${cy + 46} L 214 ${cy + 46} L 214 ${cy + 14} A 2 2 0 0 1 216 ${cy + 12} L ${ferruleALeft} ${cy + 12} Z`}
                            fill={`url(#isoCyl-${uid})`}
                            stroke={p.inkHeavy}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                          <path
                            d={`M ${ferruleALeft} ${cy - 7} L 216 ${cy - 7} A 21 21 0 0 0 195 ${cy + 14} L 195 ${cy + 46}`}
                            fill="none"
                            stroke={p.inkThin}
                            strokeWidth="0.65"
                            strokeDasharray="3.5 2"
                          />
                          <path
                            d={`M ${ferruleALeft} ${cy} L 216 ${cy} A 14 14 0 0 0 202 ${cy + 14} L 202 ${cy + 68}`}
                            fill="none"
                            stroke={p.centerline}
                            strokeWidth="0.65"
                            strokeDasharray="10 2.5 2 2.5"
                          />
                          <OrthoHex x={181} cy={cy + 56} w={42} h={20} uid={uid} p={p} vertical />
                          <OrthoHex x={232} cy={cy} w={20} h={36} uid={uid} p={p} />
                        </g>
                        <text x="202" y={endARotated180 ? cy - 76 : cy + 84} textAnchor="middle" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                          90°
                        </text>
                      </>
                    ) : design.endAHoseFitting.geometry === '45°' ? (
                      <>
                        {renderEndAAdapters}
                        <g transform={endARotated180 ? `translate(0 ${cy * 2}) scale(1 -1)` : undefined}>
                          <path
                            d={`M ${ferruleALeft} ${cy - 12} L 222 ${cy - 12} Q 210 ${cy - 12} 201 ${cy - 3} L 178 ${cy + 20} L 195 ${cy + 37} L 218 ${cy + 14} Q 221 ${cy + 12} 224 ${cy + 12} L ${ferruleALeft} ${cy + 12} Z`}
                            fill={`url(#isoCyl-${uid})`}
                            stroke={p.inkHeavy}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                          <g transform={`rotate(-45 180 ${cy + 34})`}>
                            <OrthoHex x={162} cy={cy + 22} w={36} h={20} uid={uid} p={p} vertical />
                          </g>
                          <OrthoHex x={232} cy={cy} w={20} h={36} uid={uid} p={p} />
                        </g>
                        <text x="176" y={endARotated180 ? cy - 68 : cy + 78} textAnchor="middle" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                          45°
                        </text>
                      </>
                    ) : (
                      <g transform={endARotated180 ? `rotate(180 ${straightPivotAX} ${cy})` : undefined}>
                        {renderEndAAdapters}
                        <rect x={222} y={cy - 13} width={34} height={26} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
                        <OrthoHex x={198} cy={cy} w={24} h={38} uid={uid} p={p} />
                        <HydraulicEndFeature
                          x={198}
                          cy={cy}
                          dir={-1}
                          standard={design.endAHoseFitting.threadStandard}
                          gender={design.endAHoseFitting.gender}
                          halfH={14}
                          len={34}
                          uid={uid}
                          p={p}
                          rotated180={false}
                        />
                      </g>
                    )}
                    {countA > 0 && (
                      <>
                        <line
                          x1={design.endAHoseFitting.geometry === 'Straight' && endARotated180 ? 2 * straightPivotAX - adpMidA : adpMidA}
                          y1={cy + 20}
                          x2="96"
                          y2="302"
                          stroke={p.inkMid}
                          strokeWidth="0.7"
                          markerStart={`url(#isoLeaderDot-${uid})`}
                        />
                        <text x="96" y="317" textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                          {countA === 1 ? `ADP A: ${endAAdapters[0].partNumber.slice(0, 10)}` : `${countA}× ADP A`}
                        </text>
                      </>
                    )}
                  </g>
                );
              })()}

              {/* End A Crimp Shell */}
              <IsoCrimpShell x={ferruleALeft} cy={cy} w={ferruleW} h={48} uid={uid} p={p} side="left" />

              {/* Hydraulic Hose Body (Monochrome technical tube + braided cutaway band + S-curve break!) */}
              <rect
                x={hoseLeft}
                y={cy - 19}
                width={hoseRight - hoseLeft}
                height={38}
                fill={`url(#isoCyl-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.5"
              />
              {/* Exposed wire-braid inspection band */}
              <rect
                x="412"
                y={cy - 17}
                width="52"
                height={34}
                fill={`url(#isoBraid-${uid})`}
                stroke={p.inkThin}
                strokeWidth="0.7"
              />
              {/* Thin hidden hose inner bore lines */}
              <line x1={hoseLeft} y1={cy - 10} x2={hoseRight} y2={cy - 10} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 3" />
              <line x1={hoseLeft} y1={cy + 10} x2={hoseRight} y2={cy + 10} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 3" />
              {/* Authentic Gates/Parker cylindrical S-curve long-break symbol */}
              <CylindricalBreakPair x={510} cy={cy} halfH={19} uid={uid} p={p} />

              {/* Hose Layline Specification Note (crisp technical lettering above/below tube) */}
              <text x="510" y={cy - 27} textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.manufacturer.toUpperCase()} {design.selectedHose.family.toUpperCase()} · {design.selectedHose.dashSize} · {design.selectedHose.maxWorkingPressurePsi} PSI
              </text>

              {/* End B Crimp Shell */}
              <IsoCrimpShell x={ferruleBLeft} cy={cy} w={ferruleW} h={48} uid={uid} p={p} side="right" />

              {/* END B ENTIRE SIDE (Hose Fitting + Adapter(s)) */}
              {(() => {
                const countB = endBAdapters.length;
                const availLeftB = oalRightX + 10;
                const availRightB = 984;
                const slotWB = countB > 0 ? Math.min(60, Math.max(36, (availRightB - availLeftB) / countB)) : 0;
                const adpEndB = countB > 0 ? availLeftB + countB * slotWB : oalRightX;
                const adpMidB = (availLeftB + adpEndB) / 2;
                const straightMaxX = countB > 0 ? adpEndB : 856;
                const straightPivotBX = (ferruleBRight + straightMaxX) / 2;

                const renderEndBAdapters = countB > 0 && (
                  <g
                    transform={
                      endBRotated180 && design.endBHoseFitting.geometry !== 'Straight'
                        ? `rotate(180 ${adpMidB} ${cy})`
                        : undefined
                    }
                  >
                    {endBAdapters.map((adp, idx) => {
                      const ax = availLeftB + idx * slotWB;
                      const hw = Math.min(18, slotWB * 0.42);
                      const endW = Math.max(8, (slotWB - hw - 4) / 2);
                      return (
                        <g key={adp.id || idx}>
                          <SchematicThread x={ax + 2} cy={cy} majorHalfH={11} length={endW} p={p} uid={uid} chamferLeft />
                          <SchematicThread x={ax + 2 + endW + hw} cy={cy} majorHalfH={11} length={endW} p={p} uid={uid} chamferRight />
                          <OrthoHex x={ax + 2 + endW} cy={cy} w={hw} h={36} uid={uid} p={p} />
                        </g>
                      );
                    })}
                  </g>
                );

                return (
                  <g>
                    {design.endBHoseFitting.geometry === '90°' ? (
                      <>
                        <g transform={endBRotated180 ? `translate(0 ${cy * 2}) scale(1 -1)` : undefined}>
                          <path
                            d={`M ${ferruleBRight} ${cy - 12} L 804 ${cy - 12} A 26 26 0 0 1 830 ${cy + 14} L 830 ${cy + 46} L 806 ${cy + 46} L 806 ${cy + 14} A 2 2 0 0 0 804 ${cy + 12} L ${ferruleBRight} ${cy + 12} Z`}
                            fill={`url(#isoCyl-${uid})`}
                            stroke={p.inkHeavy}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                          <path
                            d={`M ${ferruleBRight} ${cy - 7} L 804 ${cy - 7} A 21 21 0 0 1 825 ${cy + 14} L 825 ${cy + 46}`}
                            fill="none"
                            stroke={p.inkThin}
                            strokeWidth="0.65"
                            strokeDasharray="3.5 2"
                          />
                          <path
                            d={`M ${ferruleBRight} ${cy} L 804 ${cy} A 14 14 0 0 1 818 ${cy + 14} L 818 ${cy + 68}`}
                            fill="none"
                            stroke={p.centerline}
                            strokeWidth="0.65"
                            strokeDasharray="10 2.5 2 2.5"
                          />
                          <OrthoHex x={797} cy={cy + 56} w={42} h={20} uid={uid} p={p} vertical />
                          <OrthoHex x={768} cy={cy} w={20} h={36} uid={uid} p={p} />
                        </g>
                        <text x="818" y={endBRotated180 ? cy - 76 : cy + 84} textAnchor="middle" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                          90°
                        </text>
                        {renderEndBAdapters}
                      </>
                    ) : design.endBHoseFitting.geometry === '45°' ? (
                      <>
                        <g transform={endBRotated180 ? `translate(0 ${cy * 2}) scale(1 -1)` : undefined}>
                          <path
                            d={`M ${ferruleBRight} ${cy - 12} L 798 ${cy - 12} Q 810 ${cy - 12} 819 ${cy - 3} L 842 ${cy + 20} L 825 ${cy + 37} L 802 ${cy + 14} Q 799 ${cy + 12} 796 ${cy + 12} L ${ferruleBRight} ${cy + 12} Z`}
                            fill={`url(#isoCyl-${uid})`}
                            stroke={p.inkHeavy}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                          <g transform={`rotate(45 840 ${cy + 34})`}>
                            <OrthoHex x={822} cy={cy + 22} w={36} h={20} uid={uid} p={p} vertical />
                          </g>
                          <OrthoHex x={768} cy={cy} w={20} h={36} uid={uid} p={p} />
                        </g>
                        <text x="844" y={endBRotated180 ? cy - 68 : cy + 78} textAnchor="middle" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                          45°
                        </text>
                        {renderEndBAdapters}
                      </>
                    ) : (
                      <g transform={endBRotated180 ? `rotate(180 ${straightPivotBX} ${cy})` : undefined}>
                        <rect x={ferruleBRight} y={cy - 13} width={34} height={26} fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
                        <OrthoHex x={798} cy={cy} w={24} h={38} uid={uid} p={p} />
                        <HydraulicEndFeature
                          x={822}
                          cy={cy}
                          dir={1}
                          standard={design.endBHoseFitting.threadStandard}
                          gender={design.endBHoseFitting.gender}
                          halfH={14}
                          len={34}
                          uid={uid}
                          p={p}
                          rotated180={false}
                        />
                        {renderEndBAdapters}
                      </g>
                    )}
                    {countB > 0 && (
                      <>
                        <line
                          x1={design.endBHoseFitting.geometry === 'Straight' && endBRotated180 ? 2 * straightPivotBX - adpMidB : adpMidB}
                          y1={cy + 20}
                          x2="924"
                          y2="302"
                          stroke={p.inkMid}
                          strokeWidth="0.7"
                          markerStart={`url(#isoLeaderDot-${uid})`}
                        />
                        <text x="924" y="317" textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                          {countB === 1 ? `ADP B: ${endBAdapters[0].partNumber.slice(0, 10)}` : `${countB}× ADP B`}
                        </text>
                      </>
                    )}
                  </g>
                );
              })()}

              {/* Clean ISO Item Callout Balloons */}
              {[
                { num: 1, tx: 210, ty: cy - 18, bx: 185, by: 288 },
                { num: 2, tx: 283, ty: cy + 24, bx: 283, by: 288 },
                { num: 3, tx: 510, ty: cy + 20, bx: 510, by: 288 },
                { num: 4, tx: 737, ty: cy + 24, bx: 737, by: 288 },
                { num: 5, tx: 810, ty: cy - 18, bx: 835, by: 288 },
              ].map((b) => (
                <g key={b.num}>
                  <line x1={b.tx} y1={b.ty} x2={b.bx} y2={b.by - 10} stroke={p.inkMid} strokeWidth="0.7" markerStart={`url(#isoLeaderDot-${uid})`} />
                  <circle cx={b.bx} cy={b.by} r="10" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1.05" />
                  <text x={b.bx} y={b.by + 4} textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                    {b.num}
                  </text>
                </g>
              ))}

              {/* End A & B Specification Boxes + Formal ISO 7200 Title Block */}
              <rect x="20" y="330" width="248" height="152" fill={p.paperTint} stroke={p.border} strokeWidth="1.1" />
              <text x="30" y="350" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                [1] END A · {design.endAHoseFitting.partNumber.slice(0, 12)} ({design.endAHoseFitting.geometry})
              </text>
              <line x1="20" y1="357" x2="268" y2="357" stroke={p.border} strokeWidth="0.7" />
              <text x="30" y="376" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.endAHoseFitting.threadSpec.slice(0, 24)}
              </text>
              <text x="30" y="396" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.endAHoseFitting.threadStandard.slice(0, 16)} · {design.endAHoseFitting.dashSize}
              </text>
              <text x="30" y="416" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                [2] Fer: {design.crimpEndA.ferrulePartNumber.split('/')[0].trim().slice(0, 16)}
              </text>
              <text x="30" y="436" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                OD: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.crimpDiameterDisplay : 'Unknown'}
              </text>
              <text x="30" y="456" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Die: {(dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.dieSet : 'CrimpSpec req').slice(0, 19)}
              </text>
              <text x="30" y="474" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Depth: {dimensionsVerifiedFromDataLayer && design.crimpEndA.verified ? design.crimpEndA.insertionDepthDisplay : 'Pending'}
              </text>

              <rect x="276" y="330" width="248" height="152" fill={p.paperTint} stroke={p.border} strokeWidth="1.1" />
              <text x="286" y="350" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                [5] END B · {design.endBHoseFitting.partNumber.slice(0, 12)} ({design.endBHoseFitting.geometry})
              </text>
              <line x1="276" y1="357" x2="524" y2="357" stroke={p.border} strokeWidth="0.7" />
              <text x="286" y="376" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.endBHoseFitting.threadSpec.slice(0, 24)}
              </text>
              <text x="286" y="396" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.endBHoseFitting.threadStandard.slice(0, 16)} · {design.endBHoseFitting.dashSize}
              </text>
              <text x="286" y="416" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                [4] Fer: {design.crimpEndB.ferrulePartNumber.split('/')[0].trim().slice(0, 16)}
              </text>
              <text x="286" y="436" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                OD: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.crimpDiameterDisplay : 'Unknown'}
              </text>
              <text x="286" y="456" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Die: {(dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.dieSet : 'CrimpSpec req').slice(0, 19)}
              </text>
              <text x="286" y="474" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Depth: {dimensionsVerifiedFromDataLayer && design.crimpEndB.verified ? design.crimpEndB.insertionDepthDisplay : 'Pending'}
              </text>

              {/* ISO 7200 Title Block (Bottom Right) */}
              <rect x="532" y="330" width="474" height="152" fill={p.paperTint} stroke={p.border} strokeWidth="1.4" />
              <line x1="532" y1="362" x2="1006" y2="362" stroke={p.border} strokeWidth="0.9" />
              <line x1="532" y1="402" x2="1006" y2="402" stroke={p.border} strokeWidth="0.9" />
              <line x1="532" y1="442" x2="1006" y2="442" stroke={p.border} strokeWidth="0.9" />
              <line x1="766" y1="362" x2="766" y2="482" stroke={p.border} strokeWidth="0.9" />
              <line x1="896" y1="402" x2="896" y2="482" stroke={p.border} strokeWidth="0.9" />

              <text x="542" y="351" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                HYDRAFORGE · HOSE ASSEMBLY DWG
              </text>
              <text x="996" y="351" textAnchor="end" fill={statusColor} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.validation.overallOutcome}
              </text>

              <text x="542" y="378" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>HOSE SERIES</text>
              <text x="542" y="395" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.manufacturer} {design.selectedHose.family.slice(0, 12)}
              </text>

              <text x="776" y="378" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>PROJECTION · ISO</text>
              <ThirdAngleProjectionSymbol x={845} y={372} p={p} />

              <text x="542" y="418" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>MAX WORKING PRESSURE</text>
              <text x="542" y="435" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.validation.effectiveAssemblyMaxPsi} PSI ({design.validation.effectiveAssemblyMaxBar} BAR)
              </text>

              <text x="776" y="418" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>MIN BEND</text>
              <text x="776" y="435" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.minBendRadiusMm} mm
              </text>

              <text x="906" y="418" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>TEMP</text>
              <text x="906" y="435" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.selectedHose.minTempC}..{design.selectedHose.maxTempC}°C
              </text>

              <text x="542" y="458" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>DRAWING NO.</text>
              <text x="542" y="475" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {design.designId}
              </text>

              <text x="776" y="458" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>UNITS / SCALE</text>
              <text x="776" y="475" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                mm · NTS
              </text>

              <text x="906" y="458" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>QTY</text>
              <text x="906" y="475" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {design.requirements.quantity} EA
              </text>
            </svg>
          )}

          {viewMode === 'EXPLODED' && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${Math.max(980, totalExplodedWidth)} 370`}
              preserveAspectRatio="xMidYMid meet"
              xmlns="http://www.w3.org/2000/svg"
              data-cad-theme={drawingTheme}
              data-cad-bg={p.paper}
              className="w-full max-w-full h-auto block rounded border"
              style={{ backgroundColor: p.paper, borderColor: p.border }}
            >
              <DraftingDefs uid={uid} p={p} />
              <IsoSheetFrame width={Math.max(980, totalExplodedWidth)} height={370} p={p} uid={uid} />

              {/* Exploded Assembly Datum Centerline */}
              <line
                x1="30"
                y1="185"
                x2={Math.max(950, totalExplodedWidth - 30)}
                y2="185"
                stroke={p.centerline}
                strokeWidth="0.65"
                strokeDasharray="16 3.5 2.5 3.5"
              />

              <text x="32" y="42" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                {dimensionsVerifiedFromDataLayer ? 'EXPLODED ASSEMBLY SEQUENCE (VERIFIED)' : 'EXPLODED COMPONENT SEQUENCE (ISO 128)'}
              </text>
              <text x="32" y="60" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                DWG: {design.designId} · Cut Hose: {dimensionsVerifiedFromDataLayer ? `${design.cutCalculation.cutHoseLengthMm} mm` : 'Pending data layer'}
              </text>

              {explodedParts.map((part, idx) => {
                const cx = part.x + part.w / 2;
                const isTop = idx % 2 === 0;
                const balloonY = isTop ? 98 : 284;
                const leaderStart = isTop ? 156 : 214;
                const leaderEnd = isTop ? 108 : 274;
                return (
                  <g key={part.id}>
                    <ExplodedComponentShape part={part} cy={185} uid={uid} p={p} />
                    <line
                      x1={cx}
                      y1={leaderStart}
                      x2={cx}
                      y2={leaderEnd}
                      stroke={p.inkMid}
                      strokeWidth="0.7"
                      markerStart={`url(#isoLeaderDot-${uid})`}
                    />
                    <circle cx={cx} cy={balloonY} r="10.5" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1.05" />
                    <text x={cx} y={balloonY + 4} textAnchor="middle" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                      {part.id}
                    </text>
                    <text
                      x={cx}
                      y={isTop ? balloonY - 15 : balloonY + 24}
                      textAnchor="middle"
                      fill={p.inkHeavy}
                      fontSize="12"
                      fontWeight="600"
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
                      {part.code.slice(0, 14)}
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
