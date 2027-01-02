import React, { useEffect, useId, useMemo, useState } from 'react';
import { Columns2, Maximize2, Moon, Sun, ZoomIn } from 'lucide-react';
import { ThreadStandard } from '../types/fitting';
import {
  CadSheetTheme,
  DraftingDefs,
  DraftingPalette,
  IsoDimensionLine,
  IsoSheetFrame,
  OrthoHex,
  SchematicThread,
  ThirdAngleProjectionSymbol,
  getDraftingPalette,
} from './designer/CadDraftingPrimitives';

interface ThreadProfileSvgProps {
  standard: ThreadStandard;
}

type ThreadViewMode = 'SHEET' | 'SECTION' | 'PROFILE';

const isWhitworth = (t: ThreadStandard['diagramType']) =>
  t === 'bspp' || t === 'bspt' || t === 'jis30_bspp';

const isTapered = (t: ThreadStandard['diagramType']) => t === 'bspt' || t === 'npt';

const isFlange = (t: ThreadStandard['diagramType']) => t === 'sae61' || t === 'sae62';

const getShortSealLabel = (type: ThreadStandard['diagramType']) => {
  switch (type) {
    case 'jic37':
      return '37° FLARE (74° INCL.)';
    case 'sae45':
      return '45° FLARE (90° INCL.)';
    case 'orfs':
      return '0° FLAT FACE + O-RING';
    case 'orb':
      return 'BOSS O-RING + 12° CHM';
    case 'komatsu30':
      return '30° INT. CONE (M1.5)';
    case 'jis30_bspp':
      return '30° EXT. FLARE (BSPP)';
    case 'bspp':
      return '60° CONE + DOWTY SEAL';
    case 'bspt':
      return '1:16 TAPER (55° BSPT)';
    case 'npt':
      return '1:16 TAPER (60° NPTF)';
    case 'din_l':
      return '24° LIGHT (L) + DKOL';
    case 'din_s':
      return '24° HEAVY (S) + DKOS';
    case 'metric':
      return 'ISO 6149 O-RING / ED';
    case 'sae61':
      return 'CODE 61 + FACE O-RING';
    case 'sae62':
      return 'CODE 62 / CAT 14.2 mm';
  }
};

const getViewTitles = (type: ThreadStandard['diagramType']) => {
  switch (type) {
    case 'jic37':
      return { left: 'SECTION A-A · 37° FLARE CONE SEAT', right: '60° UN/UNF TOOTH & CALIPER CHECK' };
    case 'sae45':
      return { left: 'SECTION A-A · 45° FLARE CONE SEAT', right: '60° UN/UNF TOOTH & CALIPER CHECK' };
    case 'orfs':
      return { left: 'SECTION A-A · 0° FLAT FACE + O-RING', right: '60° UN/UNF TOOTH & CALIPER CHECK' };
    case 'orb':
      return { left: 'SECTION A-A · BOSS + AS568 O-RING', right: '60° UN/UNF PARALLEL BOSS CHECK' };
    case 'komatsu30':
      return { left: 'SECTION A-A · 30° INT. METRIC CONE', right: '60° METRIC 1.5 mm PITCH CHECK' };
    case 'jis30_bspp':
      return { left: 'SECTION A-A · 30° EXT. BSPP FLARE', right: '55° WHITWORTH TOOTH & CALIPER' };
    case 'bspp':
      return { left: 'SECTION A-A · 60° CONE + DOWTY SEAL', right: '55° WHITWORTH TOOTH & CALIPER' };
    case 'bspt':
      return { left: 'SECTION A-A · 1:16 TAPER INTERFERENCE', right: "55° WHITWORTH TAPER (1°47') CHECK" };
    case 'npt':
      return { left: 'SECTION A-A · 1:16 DRYSEAL TAPER', right: "60° SELLERS TAPER (1°47') CHECK" };
    case 'din_l':
      return { left: 'SECTION A-A · 24° LIGHT (L) + DKOL', right: '60° METRIC FINE & BORE CHECK' };
    case 'din_s':
      return { left: 'SECTION A-A · 24° HEAVY (S) + DKOS', right: '60° METRIC FINE & HEAVY BORE' };
    case 'metric':
      return { left: 'SECTION A-A · ISO 6149 BOSS / ED SEAL', right: '60° ISO METRIC PARALLEL CHECK' };
    case 'sae61':
      return { left: 'SECTION A-A · CODE 61 FLANGE + O-RING', right: 'ISO 6162 4-BOLT PATTERN & HEAD (C)' };
    case 'sae62':
      return { left: 'SECTION A-A · CODE 62 / CAT 14.2 mm', right: 'ISO 6162 4-BOLT PATTERN & HEAD (C)' };
  }
};

function truncateLabel(value: string, maxLen: number): string {
  const clean = value.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * ASME Y14.5 Opposing-Hatch Mating Seal Half-Section (coordinate space: 440 x 240, cy = 120)
 */
const MatingSectionScene: React.FC<{
  type: ThreadStandard['diagramType'];
  uid: string;
  p: DraftingPalette;
}> = ({ type, uid, p }) => {
  const cy = 122;

  return (
    <g>
      {/* Continuous ISO chain centerline */}
      <line x1="12" y1={cy} x2="428" y2={cy} stroke={p.centerline} strokeWidth="0.65" strokeDasharray="16 3.5 2.5 3.5" />

      {/* 1. JIC 37°, SAE 45°, JIS 30° BSPP */}
      {(type === 'jic37' || type === 'sae45' || type === 'jis30_bspp') && (() => {
        const noseDx = type === 'sae45' ? 22 : type === 'jic37' ? 30 : 38;
        const seatLabel = type === 'sae45' ? '45° CONE (90° INCL.)' : type === 'jic37' ? '37° CONE (74° INCL.)' : '30° EXT. FLARE (60°)';
        const threadNote = type === 'jis30_bspp' ? '55° BSPP (G)' : '60° UN/UNF';
        const boreHalf = 17;
        const noseTipX = 186 + noseDx;
        return (
          <g>
            {/* Male hex wrench shoulder silhouette on left */}
            <OrthoHex x={26} cy={cy} w={30} h={108} uid={uid} p={p} />

            {/* Male body cross-section (45° hatch A) */}
            <path
              d={`M 56 68 L 80 68 L 80 78 L 186 78 L ${noseTipX} ${cy - boreHalf - 3} L ${noseTipX} ${cy - boreHalf} L 56 ${cy - boreHalf} Z`}
              fill={`url(#isoHatchA-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d={`M 56 ${cy + boreHalf} L ${noseTipX} ${cy + boreHalf} L ${noseTipX} ${cy + boreHalf + 3} L 186 166 L 80 166 L 80 176 L 56 176 Z`}
              fill={`url(#isoHatchA-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Unhatched fluid bore */}
            <rect x="56" y={cy - boreHalf} width={noseTipX - 56} height={boreHalf * 2} fill={p.boreFill} />
            <line x1="56" y1={cy - boreHalf} x2={noseTipX} y2={cy - boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />
            <line x1="56" y1={cy + boreHalf} x2={noseTipX} y2={cy + boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />

            {/* Schematic thread strips along top & bottom OD */}
            <SchematicThread x={86} cy={80} majorHalfH={3.5} length={94} pitch={5.5} p={p} uid={uid} />
            <SchematicThread x={86} cy={164} majorHalfH={3.5} length={94} pitch={5.5} p={p} uid={uid} />

            {/* Primary metal-to-metal cone contact highlight */}
            <line x1="186" y1="78" x2={noseTipX} y2={cy - boreHalf - 3} stroke={p.sealInk} strokeWidth="2.4" />
            <line x1="186" y1="166" x2={noseTipX} y2={cy + boreHalf + 3} stroke={p.sealInk} strokeWidth="2.4" />

            {/* Female swivel nut (opposing 135° hatch B) & flared seat */}
            <path
              d={`M 244 60 L 340 60 L 340 80 L 298 80 L 268 ${cy - boreHalf - 3} L 408 ${cy - boreHalf - 3} L 408 ${cy - boreHalf} L 260 ${cy - boreHalf} L 260 ${cy - boreHalf - 5} L 288 76 L 244 76 Z`}
              fill={`url(#isoHatchB-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d={`M 244 168 L 288 168 L 260 ${cy + boreHalf + 5} L 260 ${cy + boreHalf} L 408 ${cy + boreHalf} L 408 ${cy + boreHalf + 3} L 268 ${cy + boreHalf + 3} L 298 164 L 340 164 L 340 184 L 244 184 Z`}
              fill={`url(#isoHatchB-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <rect x="260" y={cy - boreHalf} width="148" height={boreHalf * 2} fill={p.boreFill} />
            <line x1="260" y1={cy - boreHalf} x2="408" y2={cy - boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />
            <line x1="260" y1={cy + boreHalf} x2="408" y2={cy + boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />
            <line x1="260" y1={cy - boreHalf - 5} x2="288" y2="76" stroke={p.sealInk} strokeWidth="2" strokeDasharray="3.5 2" />
            <line x1="260" y1={cy + boreHalf + 5} x2="288" y2="168" stroke={p.sealInk} strokeWidth="2" strokeDasharray="3.5 2" />

            {/* Leader callout with landing shelf */}
            <polyline points="200,88 214,34 398,34" fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <text x="218" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {seatLabel}
            </text>

            {/* Bottom vertical spec ticks */}
            <text x="30" y="216" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              MALE · {threadNote}
            </text>
            <text x="248" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              FEMALE SWIVEL SEAT
            </text>
          </g>
        );
      })()}

      {/* 2. ORFS (0° Flat Face + Groove O-Ring) */}
      {type === 'orfs' && (
        <g>
          <OrthoHex x={26} cy={cy} w={30} h={108} uid={uid} p={p} />
          <path d={`M 56 66 L 82 66 L 82 76 L 204 76 L 204 ${cy - 17} L 56 ${cy - 17} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d={`M 56 ${cy + 17} L 204 ${cy + 17} L 204 168 L 82 168 L 82 178 L 56 178 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="56" y={cy - 17} width="148" height="34" fill={p.boreFill} />
          <line x1="56" y1={cy - 17} x2="204" y2={cy - 17} stroke={p.inkHeavy} strokeWidth="1.2" />
          <line x1="56" y1={cy + 17} x2="204" y2={cy + 17} stroke={p.inkHeavy} strokeWidth="1.2" />
          <SchematicThread x={86} cy={78} majorHalfH={3.5} length={96} pitch={5.5} p={p} uid={uid} />
          <SchematicThread x={86} cy={166} majorHalfH={3.5} length={96} pitch={5.5} p={p} uid={uid} />

          {/* O-ring face groove pockets & captive elastomer rings */}
          <rect x="193" y="84" width="11" height="13" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
          <rect x="193" y="147" width="11" height="13" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
          <circle cx="201" cy="90.5" r="5.2" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
          <circle cx="201" cy="153.5" r="5.2" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
          <line x1="206" y1="54" x2="206" y2="190" stroke={p.inkThin} strokeDasharray="4 2.5" strokeWidth="0.8" />

          {/* Female swivel nut (hatch B) + flat sleeve (hatch A) */}
          <path d="M 240 60 L 332 60 L 332 78 L 296 78 L 296 84 L 240 84 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
          <path d="M 240 160 L 296 160 L 296 166 L 332 166 L 332 184 L 240 184 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
          <rect x="256" y="78" width="152" height={cy - 17 - 78} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
          <rect x="256" y={cy + 17} width="152" height={166 - (cy + 17)} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
          <rect x="256" y={cy - 17} width="152" height="34" fill={p.boreFill} />
          <line x1="256" y1="78" x2="256" y2="166" stroke={p.sealInk} strokeWidth="2.4" />

          <polyline points="201,85 216,34 402,34" fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
          <text x="220" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            0° FLAT FACE + O-RING
          </text>
          <text x="30" y="216" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            UN/UNF · NO CONE
          </text>
          <text x="256" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
            FLAT BRAZE SLEEVE
          </text>
        </g>
      )}

      {/* 3. SAE ORB & Metric ISO 6149 Boss */}
      {(type === 'orb' || type === 'metric') && (
        <g>
          <OrthoHex x={26} cy={cy} w={30} h={112} uid={uid} p={p} />
          <path d={`M 56 62 L 96 62 L 96 76 L 114 76 L 114 80 L 208 80 L 208 ${cy - 17} L 56 ${cy - 17} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d={`M 56 ${cy + 17} L 208 ${cy + 17} L 208 164 L 114 164 L 114 168 L 96 168 L 96 182 L 56 182 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="56" y={cy - 17} width="152" height="34" fill={p.boreFill} />
          <SchematicThread x={118} cy={82} majorHalfH={3.5} length={82} pitch={5.5} p={p} uid={uid} />
          <SchematicThread x={118} cy={162} majorHalfH={3.5} length={82} pitch={5.5} p={p} uid={uid} />

          <circle cx="105" cy="72" r="5.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
          <circle cx="105" cy="172" r="5.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

          {/* Port block with chamfered seat */}
          <path d={`M 254 58 L 410 58 L 410 ${cy - 17} L 362 ${cy - 17} L 362 80 L 272 80 L 254 68 Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d={`M 254 176 L 272 164 L 362 164 L 362 ${cy + 17} L 410 ${cy + 17} L 410 186 L 254 186 Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="362" y={cy - 17} width="48" height="34" fill={p.boreFill} />
          <line x1="254" y1="68" x2="272" y2="80" stroke={p.sealInk} strokeWidth="2.4" />
          <line x1="254" y1="176" x2="272" y2="164" stroke={p.sealInk} strokeWidth="2.4" />

          <polyline points="107,66 126,34 364,34" fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
          <text x="130" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            {type === 'orb' ? 'AS568 O-RING + 12° CHAMFER' : 'ISO 6149 O-RING / ED SEAL'}
          </text>
          <text x="30" y="216" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            {type === 'orb' ? 'UN/UNF PARALLEL STUD' : 'METRIC PARALLEL STUD'}
          </text>
          <text x="256" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
            CHAMFERED PORT BLOCK
          </text>
        </g>
      )}

      {/* 4. Komatsu 30° & BSPP 60° Internal Cone */}
      {(type === 'komatsu30' || type === 'bspp') && (() => {
        const isKomatsu = type === 'komatsu30';
        const depth = isKomatsu ? 28 : 18;
        return (
          <g>
            <OrthoHex x={26} cy={cy} w={30} h={108} uid={uid} p={p} />
            <path d={`M 56 66 L 82 66 L 82 76 L 204 76 L 204 88 L ${204 - depth} ${cy - 17} L 56 ${cy - 17} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <path d={`M 56 ${cy + 17} L ${204 - depth} ${cy + 17} L 204 156 L 204 168 L 82 168 L 82 178 L 56 178 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <rect x="56" y={cy - 17} width={148 - depth} height="34" fill={p.boreFill} />
            <SchematicThread x={90} cy={78} majorHalfH={3.5} length={96} pitch={5.5} p={p} uid={uid} />
            <SchematicThread x={90} cy={166} majorHalfH={3.5} length={96} pitch={5.5} p={p} uid={uid} />
            <line x1="204" y1="88" x2={204 - depth} y2={cy - 17} stroke={p.sealInk} strokeWidth="2.4" />
            <line x1="204" y1="156" x2={204 - depth} y2={cy + 17} stroke={p.sealInk} strokeWidth="2.4" />

            {/* Bonded Dowty seal washer for BSPP */}
            {!isKomatsu && (
              <g>
                <rect x="82" y="60" width="9" height="16" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
                <rect x="82" y="168" width="9" height="16" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
                <rect x="82" y="72" width="9" height="4" fill={p.sealInk} />
                <rect x="82" y="168" width="9" height="4" fill={p.sealInk} />
              </g>
            )}

            {/* Female swivel nut (hatch B) + protruding cone nose */}
            <path d="M 240 60 L 330 60 L 330 80 L 292 80 L 292 84 L 240 84 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d="M 240 160 L 292 160 L 292 164 L 330 164 L 330 184 L 240 184 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d={`M 250 ${cy - 19} L 280 82 L 408 82 L 408 ${cy - 15} L 250 ${cy - 15} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d={`M 250 ${cy + 15} L 408 ${cy + 15} L 408 162 L 280 162 L 250 ${cy + 19} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <rect x="250" y={cy - 15} width="158" height="30" fill={p.boreFill} />
            <line x1="250" y1={cy - 19} x2="280" y2="82" stroke={p.sealInk} strokeWidth="2.2" strokeDasharray="3.5 2" />
            <line x1="250" y1={cy + 19} x2="280" y2="162" stroke={p.sealInk} strokeWidth="2.2" strokeDasharray="3.5 2" />

            <polyline points="196,94 214,34 404,34" fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <text x="218" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {isKomatsu ? '30° INT. CONE (M1.5)' : '60° CONE + DOWTY SEAL'}
            </text>
            <text x="30" y="216" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {isKomatsu ? 'METRIC PARALLEL' : '55° BSPP (G)'}
            </text>
            <text x="256" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              PROTRUDING CONE NOSE
            </text>
          </g>
        );
      })()}

      {/* 5. BSPT & NPT/NPTF 1:16 Taper */}
      {isTapered(type) && (
        <g>
          <OrthoHex x={26} cy={cy} w={30} h={108} uid={uid} p={p} />
          <path d={`M 56 66 L 86 66 L 86 73 L 214 86 L 214 ${cy - 17} L 56 ${cy - 17} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d={`M 56 ${cy + 17} L 214 ${cy + 17} L 214 158 L 86 171 L 86 178 L 56 178 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="56" y={cy - 17} width="158" height="34" fill={p.boreFill} />
          <line x1="86" y1="71" x2="214" y2="84" stroke={p.sealInk} strokeWidth="2.4" />
          <line x1="86" y1="173" x2="214" y2="160" stroke={p.sealInk} strokeWidth="2.4" />

          {/* Female tapered port block */}
          <path d={`M 260 60 L 410 60 L 410 ${cy - 17} L 364 ${cy - 17} L 364 82 L 260 71 Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <path d={`M 260 173 L 364 162 L 364 ${cy + 17} L 410 ${cy + 17} L 410 184 L 260 184 Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
          <rect x="364" y={cy - 17} width="46" height="34" fill={p.boreFill} />
          <line x1="260" y1="71" x2="364" y2="82" stroke={p.warn} strokeWidth="2" strokeDasharray="4 2.5" />
          <line x1="260" y1="173" x2="364" y2="162" stroke={p.warn} strokeWidth="2" strokeDasharray="4 2.5" />

          <polyline points="154,78 176,34 404,34" fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
          <text x="180" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
            1:16 TAPER (1°47&apos;) FIT
          </text>
          <text x="30" y="216" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
            {type === 'bspt' ? '55° BSPT (R)' : '60° NPTF DRYSEAL'}
          </text>
          <text x="256" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
            FLANK INTERFERENCE
          </text>
        </g>
      )}

      {/* 6. DIN 24° Light (L) & Heavy (S) + DKO O-Ring */}
      {(type === 'din_l' || type === 'din_s') && (() => {
        const isHeavy = type === 'din_s';
        const boreHalf = isHeavy ? 13 : 18;
        return (
          <g>
            <OrthoHex x={26} cy={cy} w={30} h={isHeavy ? 116 : 108} uid={uid} p={p} />
            <path d={`M 56 ${isHeavy ? 60 : 66} L 82 ${isHeavy ? 60 : 66} L 82 76 L 208 76 L 208 ${cy - boreHalf - 17} L 172 ${cy - boreHalf} L 56 ${cy - boreHalf} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <path d={`M 56 ${cy + boreHalf} L 172 ${cy + boreHalf} L 208 ${cy + boreHalf + 17} L 208 168 L 82 168 L 82 ${isHeavy ? 184 : 178} L 56 ${isHeavy ? 184 : 178} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <rect x="56" y={cy - boreHalf} width="116" height={boreHalf * 2} fill={p.boreFill} />
            <SchematicThread x={88} cy={78} majorHalfH={3.5} length={106} pitch={5.5} p={p} uid={uid} />
            <SchematicThread x={88} cy={166} majorHalfH={3.5} length={106} pitch={5.5} p={p} uid={uid} />
            <line x1="208" y1={cy - boreHalf - 17} x2="172" y2={cy - boreHalf} stroke={p.sealInk} strokeWidth="2.4" />
            <line x1="208" y1={cy + boreHalf + 17} x2="172" y2={cy + boreHalf} stroke={p.sealInk} strokeWidth="2.4" />

            <path d="M 240 60 L 330 60 L 330 80 L 292 80 L 292 84 L 240 84 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d="M 240 160 L 292 160 L 292 164 L 330 164 L 330 184 L 240 184 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d={`M 246 ${cy - boreHalf} L 284 ${cy - boreHalf - 17} L 408 ${cy - boreHalf - 17} L 408 ${cy - boreHalf + 2} L 246 ${cy - boreHalf + 2} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <path d={`M 246 ${cy + boreHalf - 2} L 408 ${cy + boreHalf - 2} L 408 ${cy + boreHalf + 17} L 284 ${cy + boreHalf + 17} L 246 ${cy + boreHalf} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
            <rect x="246" y={cy - boreHalf + 2} width="162" height={boreHalf * 2 - 4} fill={p.boreFill} />
            <circle cx="264" cy={cy - boreHalf - 8.5} r="4.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
            <circle cx="264" cy={cy + boreHalf + 8.5} r="4.8" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

            <polyline points={`194,${cy - boreHalf - 11} 214,34 404,34`} fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <text x="218" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {isHeavy ? '24° HEAVY (S) + DKOS' : '24° LIGHT (L) + DKOL'}
            </text>
            <text x="30" y="216" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              METRIC FINE THREAD
            </text>
            <text x="248" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              DKO O-RING NOSE
            </text>
          </g>
        );
      })()}

      {/* 7. SAE J518 / ISO 6162 Code 61 / Code 62 Flange */}
      {isFlange(type) && (() => {
        const isHeavy = type === 'sae62';
        const headW = isHeavy ? 34 : 24;
        const headX = 198 - headW;
        const headTop = isHeavy ? 60 : 66;
        const headBot = isHeavy ? 184 : 178;
        return (
          <g>
            {/* Flanged shoulder cutaway (hatch A) */}
            <path d={`M 42 86 L ${headX} 86 L ${headX} ${headTop} L 198 ${headTop} L 198 ${cy - 17} L 42 ${cy - 17} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <path d={`M 42 ${cy + 17} L 198 ${cy + 17} L 198 ${headBot} L ${headX} ${headBot} L ${headX} 158 L 42 158 Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <rect x="42" y={cy - 17} width="156" height="34" fill={p.boreFill} />
            {isHeavy && (
              <rect x={headX - 13} y={headTop} width="13" height={headBot - headTop} fill="none" stroke={p.warn} strokeWidth="1.35" strokeDasharray="4 2" />
            )}
            {/* Split clamp halves */}
            <rect x={headX - 4} y={headTop - 11} width={headW + 2} height="11" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
            <rect x={headX - 4} y={headBot} width={headW + 2} height="11" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
            {/* Face O-ring */}
            <circle cx="198" cy="78" r="5.2" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
            <circle cx="198" cy="166" r="5.2" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

            {/* Mating flat port pad (hatch B) with bolt holes */}
            <path d={`M 254 58 L 410 58 L 410 ${cy - 17} L 254 ${cy - 17} Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <path d={`M 254 ${cy + 17} L 410 ${cy + 17} L 410 186 L 254 186 Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <rect x="254" y={cy - 17} width="156" height="34" fill={p.boreFill} />
            <rect x="254" y="64" width="48" height="11" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="0.9" />
            <rect x="254" y="169" width="48" height="11" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="0.9" />
            <line x1="254" y1="58" x2="254" y2="186" stroke={p.sealInk} strokeWidth="2.4" />

            <polyline points="198,73 216,34 404,34" fill="none" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <text x="220" y="29" fill={p.sealInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {isHeavy ? 'CODE 62 · CAT 14.2 DASHED' : 'CODE 61 + FACE O-RING'}
            </text>
            <text x="36" y="216" fill={isHeavy ? p.warn : p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {isHeavy ? 'DASHED = CAT 14.2 mm' : 'SPLIT CLAMP SHOULDER'}
            </text>
            <text x="256" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              4-BOLT FLAT PORT PAD
            </text>
          </g>
        );
      })()}
    </g>
  );
};

/**
 * Enlarged Thread Tooth Form & Vernier Caliper / ISO 6162 4-Bolt Pattern (coordinate space: 440 x 240)
 */
const ToothAndCheckScene: React.FC<{
  type: ThreadStandard['diagramType'];
  uid: string;
  p: DraftingPalette;
}> = ({ type, uid, p }) => {
  if (isFlange(type)) {
    return (
      <g>
        {/* ISO 6162 4-Bolt Pattern Orthographic Face View */}
        <line x1="24" y1="120" x2="212" y2="120" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="14 3 2.5 3" />
        <line x1="118" y1="42" x2="118" y2="196" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="14 3 2.5 3" />

        <rect x="40" y="60" width="156" height="120" rx="8" fill={p.partFill} stroke={p.inkHeavy} strokeWidth="1.5" />
        <rect x="62" y="82" width="112" height="76" fill="none" stroke={p.inkThin} strokeWidth="0.7" strokeDasharray="4 3" />
        {[
          [62, 82],
          [174, 82],
          [62, 158],
          [174, 158],
        ].map(([bx, by], i) => (
          <g key={i}>
            <circle cx={bx} cy={by} r="6.8" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.35" />
            <line x1={bx - 10} y1={by} x2={bx + 10} y2={by} stroke={p.centerline} strokeWidth="0.55" />
            <line x1={bx} y1={by - 10} x2={bx} y2={by + 10} stroke={p.centerline} strokeWidth="0.55" />
          </g>
        ))}

        <circle cx="118" cy="120" r="36" fill={`url(#isoCyl-${uid})`} stroke={p.inkHeavy} strokeWidth="1.3" />
        <circle cx="118" cy="120" r="25" fill="none" stroke={p.sealInk} strokeWidth="2.4" />
        <circle cx="118" cy="120" r="16" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.3" />

        <IsoDimensionLine
          x1={62}
          x2={174}
          yDim={36}
          yRef1={74}
          label="A × B"
          labelWidth={48}
          uid={uid}
          p={p}
          bg={p.paper}
        />
        <text x="40" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
          BOLT CENTERS + FACE GROOVE
        </text>

        {/* Divider */}
        <line x1="228" y1="30" x2="228" y2="218" stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 4" />

        {/* Head Thickness (C) Scale Comparison */}
        <text x="242" y="54" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
          HEAD THICKNESS (C)
        </text>
        <line x1="242" y1="64" x2="242" y2="178" stroke={p.inkHeavy} strokeWidth="1.1" />

        <rect x="242" y="76" width="58" height="20" fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
        <text x="308" y="90" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
          61: 6.7–9.5 mm
        </text>

        <rect x="242" y="110" width="80" height="20" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.3" />
        <text x="330" y="124" fill={p.inkHeavy} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
          62: 7.8–12.6
        </text>

        <rect x="242" y="144" width="102" height="20" fill={`url(#isoHatchTight-${uid})`} stroke={p.warn} strokeWidth="1.4" />
        <text x="352" y="158" fill={p.warn} fontSize="11" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
          CAT: 14.2
        </text>

        <text x="242" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
          VERIFY (C) BEFORE ORDERING
        </text>
      </g>
    );
  }

  const whitworth = isWhitworth(type);
  const metric = type === 'din_l' || type === 'din_s' || type === 'metric' || type === 'komatsu30';

  return (
    <g>
      {/* Enlarged Tooth Profile (solid cross-hatched base below profile) */}
      {whitworth ? (
        <path
          d="M 28 144 L 28 118 Q 44 62 60 118 Q 76 128 92 118 Q 108 62 124 118 Q 140 128 156 118 Q 172 62 188 118 Q 204 128 218 118 L 218 144 Z"
          fill={`url(#isoHatchA-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M 28 144 L 28 118 L 44 76 L 58 76 L 74 118 L 88 118 L 104 76 L 118 76 L 134 118 L 148 118 L 164 76 L 178 76 L 194 118 L 208 118 L 218 88 L 218 144 Z"
          fill={`url(#isoHatchA-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}

      {/* Thin major & minor construction lines */}
      <line x1="22" y1={whitworth ? 88 : 76} x2="224" y2={whitworth ? 88 : 76} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 2" />
      <line x1="22" y1={whitworth ? 123 : 118} x2="224" y2={whitworth ? 123 : 118} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 2" />

      {/* Flank angle callout */}
      <line x1="111" y1="54" x2="88" y2="118" stroke={p.dimInk} strokeWidth="0.8" />
      <line x1="111" y1="54" x2="134" y2="118" stroke={p.dimInk} strokeWidth="0.8" />
      <path d="M 97 92 Q 111 98 125 92" fill="none" stroke={p.dimInk} strokeWidth="0.9" />
      <text x="111" y="45" textAnchor="middle" fill={p.dimInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
        {whitworth ? '55° ROUNDED' : '60° FLAT CREST'}
      </text>

      {/* Pitch dimension line P */}
      <IsoDimensionLine
        x1={whitworth ? 44 : 51}
        x2={whitworth ? 108 : 111}
        yDim={168}
        yRef1={144}
        label="PITCH (P)"
        labelWidth={70}
        uid={uid}
        p={p}
        bg={p.paper}
      />

      <text x="28" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
        {metric ? 'PITCH GAUGE: mm' : 'PITCH GAUGE: TPI'}
      </text>

      {/* Vertical orthographic divider */}
      <line x1="234" y1="30" x2="234" y2="218" stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 4" />

      {/* Right Side: Male stub (OrthoHex + SchematicThread) + Vernier Caliper Check */}
      <line x1="246" y1="120" x2="424" y2="120" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="14 3 2.5 3" />
      <OrthoHex x={256} cy={120} w={26} h={74} uid={uid} p={p} />
      <SchematicThread
        x={282}
        cy={120}
        majorHalfH={26}
        length={122}
        tapered={isTapered(type)}
        taperDir={1}
        p={p}
        uid={uid}
        chamferRight
      />

      {/* Precision vernier caliper jaws across crests */}
      <path d="M 326 52 L 326 93 L 317 93 L 317 52 Z" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.25" />
      <path d="M 326 147 L 326 188 L 317 188 L 317 147 Z" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.25" />
      <line x1="321.5" y1="94" x2="321.5" y2="146" stroke={p.dimInk} strokeWidth="1" strokeDasharray="3 2" />
      <text x="334" y="68" fill={p.dimInk} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
        Ø MAJOR OD
      </text>
      <text x="248" y="216" fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
        {isTapered(type) ? 'CHECK AT 4TH THREAD (1:16)' : 'MEASURE ACROSS CRESTS'}
      </text>
    </g>
  );
};

export const ThreadProfileSvg: React.FC<ThreadProfileSvgProps> = ({ standard }) => {
  const uid = useId().replace(/:/g, '');
  const [viewMode, setViewMode] = useState<ThreadViewMode>('SHEET');
  const [theme, setTheme] = useState<CadSheetTheme>(() =>
    typeof document !== 'undefined' && !document.documentElement.classList.contains('dark')
      ? 'WORKSHOP_LIGHT'
      : 'BLUEPRINT'
  );
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const next = (e as CustomEvent<'dark' | 'light'>).detail;
      setTheme(next === 'light' ? 'WORKSHOP_LIGHT' : 'BLUEPRINT');
    };
    window.addEventListener('hydraforge-theme-change', onThemeChange);
    return () => window.removeEventListener('hydraforge-theme-change', onThemeChange);
  }, []);

  const p = useMemo(() => getDraftingPalette(theme), [theme]);
  const type = standard.diagramType;
  const titles = getViewTitles(type);
  const sheetW = viewMode === 'SHEET' ? 920 : 500;
  const sheetH = viewMode === 'SHEET' ? 404 : 384;
  const titleBlockY = sheetH - 82;

  return (
    <div className="rounded-md border border-line bg-surface-0 overflow-hidden">
      {/* Workbench-style CAD Toolbar */}
      <div className="px-3 py-2 border-b border-line bg-surface-1 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Reference drawing view mode">
          <button
            type="button"
            aria-pressed={viewMode === 'SHEET'}
            onClick={() => setViewMode('SHEET')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded font-mono cursor-pointer border transition-colors ${
              viewMode === 'SHEET'
                ? 'bg-brand-600/20 border-brand-400/70 text-brand-700 dark:text-brand-300 font-semibold'
                : 'bg-surface-2 border-line text-text-muted hover:text-text'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Full Sheet
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'SECTION'}
            onClick={() => setViewMode('SECTION')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded font-mono cursor-pointer border transition-colors ${
              viewMode === 'SECTION'
                ? 'bg-brand-600/20 border-brand-400/70 text-brand-700 dark:text-brand-300 font-semibold'
                : 'bg-surface-2 border-line text-text-muted hover:text-text'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            Section A-A
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'PROFILE'}
            onClick={() => setViewMode('PROFILE')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded font-mono cursor-pointer border transition-colors ${
              viewMode === 'PROFILE'
                ? 'bg-brand-600/20 border-brand-400/70 text-brand-700 dark:text-brand-300 font-semibold'
                : 'bg-surface-2 border-line text-text-muted hover:text-text'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
            {isFlange(type) ? '4-Bolt Pattern' : 'Tooth & Caliper'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'BLUEPRINT' ? 'WORKSHOP_LIGHT' : 'BLUEPRINT'))}
            aria-label={theme === 'BLUEPRINT' ? 'Switch to white ISO print sheet' : 'Switch to dark CAD sheet'}
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded bg-surface-2 border border-line text-text hover:border-text-muted/60 font-mono cursor-pointer"
          >
            {theme === 'BLUEPRINT' ? (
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
            onClick={() => setZoom((z) => (z >= 2 ? 1 : Number((z + 0.5).toFixed(1))))}
            aria-label={zoom === 1 ? 'Zoom drawing, currently fitted to device' : `Cycle drawing zoom, currently ${Math.round(zoom * 100)} percent`}
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded bg-surface-2 border border-line text-text-muted hover:text-text font-mono tabular-nums cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`}
          </button>
        </div>
      </div>

      {/* Responsive ISO 128 Sheet */}
      <div className="p-2 sm:p-3 overflow-x-auto bg-surface-0">
        <div
          className="w-full transition-[width] duration-150 ease-out"
          style={zoom > 1 ? { width: `${Math.round(zoom * 100)}%` } : undefined}
        >
          <svg
            viewBox={`0 0 ${sheetW} ${sheetH}`}
            preserveAspectRatio="xMidYMid meet"
            xmlns="http://www.w3.org/2000/svg"
            data-cad-theme={theme}
            data-cad-bg={p.paper}
            className="w-full max-w-full h-auto block rounded border select-none"
            style={{ backgroundColor: p.paper, borderColor: p.border }}
            role="img"
            aria-label={`ISO 128 engineering sheet for ${standard.standardName}`}
          >
            <DraftingDefs uid={uid} p={p} />
            <IsoSheetFrame width={sheetW} height={sheetH} p={p} uid={uid} showGrid />

            {/* Main Drawing Content */}
            {viewMode === 'SHEET' ? (
              <g>
                {/* View titles header strip */}
                <text x="34" y="42" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  {titles.left}
                </text>
                <text x="480" y="42" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  {titles.right}
                </text>
                <line x1="28" y1="50" x2={sheetW - 22} y2="50" stroke={p.border} strokeWidth="0.8" />
                <line x1="468" y1="26" x2="468" y2={titleBlockY - 12} stroke={p.border} strokeWidth="0.8" strokeDasharray="5 4" />

                <g transform="translate(22, 62)">
                  <MatingSectionScene type={type} uid={uid} p={p} />
                </g>
                <g transform="translate(468, 62)">
                  <ToothAndCheckScene type={type} uid={uid} p={p} />
                </g>
              </g>
            ) : (
              <g>
                <text x="32" y="42" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  {viewMode === 'SECTION' ? titles.left : titles.right}
                </text>
                <line x1="26" y1="50" x2={sheetW - 20} y2="50" stroke={p.border} strokeWidth="0.8" />
                <g transform="translate(30, 52)">
                  {viewMode === 'SECTION' ? (
                    <MatingSectionScene type={type} uid={uid} p={p} />
                  ) : (
                    <ToothAndCheckScene type={type} uid={uid} p={p} />
                  )}
                </g>
              </g>
            )}

            {/* Authentic ISO 7200 Title Block */}
            {viewMode === 'SHEET' ? (
              <g>
                <rect x="20" y={titleBlockY} width={sheetW - 34} height="72" fill={p.paperTint} stroke={p.border} strokeWidth="1.4" />
                <line x1="20" y1={titleBlockY + 34} x2={sheetW - 14 - 190} y2={titleBlockY + 34} stroke={p.border} strokeWidth="0.8" />
                <line x1="305" y1={titleBlockY} x2="305" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
                <line x1="515" y1={titleBlockY} x2="515" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
                <line x1="620" y1={titleBlockY} x2="620" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
                <line x1={sheetW - 14 - 190} y1={titleBlockY} x2={sheetW - 14 - 190} y2={titleBlockY + 72} stroke={p.border} strokeWidth="1.2" />

                <text x="30" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  TITLE · THREAD STANDARD
                </text>
                <text x="30" y={titleBlockY + 57} fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  {truncateLabel(standard.standardName, 30)}
                </text>

                <text x="315" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  GOVERNING NORM
                </text>
                <text x="315" y={titleBlockY + 57} fill={p.inkMid} fontSize="11.5" fontFamily='"IBM Plex Mono", monospace'>
                  {truncateLabel(standard.governingNorms, 23)}
                </text>

                <text x="525" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  PROJECTION
                </text>
                <ThirdAngleProjectionSymbol x={538} y={titleBlockY + 41} p={p} />

                <text x="630" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  CODE
                </text>
                <text x="630" y={titleBlockY + 57} fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                  {truncateLabel(standard.shortCode, 10)}
                </text>

                <rect x={sheetW - 14 - 189} y={titleBlockY + 1} width="188" height="70" fill={p.okBg} />
                <text x={sheetW - 14 - 95} y={titleBlockY + 29} textAnchor="middle" fill={p.ok} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  {truncateLabel(getShortSealLabel(type), 21)}
                </text>
                <text x={sheetW - 14 - 95} y={titleBlockY + 55} textAnchor="middle" fill={p.inkMid} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  ISO 128 · NTS · REF
                </text>
              </g>
            ) : (
              <g>
                <rect x="20" y={titleBlockY} width={sheetW - 34} height="72" fill={p.paperTint} stroke={p.border} strokeWidth="1.4" />
                <line x1="20" y1={titleBlockY + 34} x2={sheetW - 14} y2={titleBlockY + 34} stroke={p.border} strokeWidth="0.8" />
                <line x1="316" y1={titleBlockY} x2="316" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
                <text x="30" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  {truncateLabel(standard.shortCode, 16)} · {truncateLabel(standard.governingNorms, 22)}
                </text>
                <text x="30" y={titleBlockY + 57} fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
                  {truncateLabel(standard.standardName, 31)}
                </text>
                <text x="326" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
                  PROJECTION · NTS
                </text>
                <ThirdAngleProjectionSymbol x={346} y={titleBlockY + 41} p={p} />
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
};
