import React, { useId } from 'react';
import { ThreadStandard } from '../types/fitting';
import {
  DraftingDefs,
  IsoDimensionLine,
  IsoSheetFrame,
  SchematicThread,
  getDraftingPalette,
} from './designer/CadDraftingPrimitives';

interface ThreadProfileSvgProps {
  standard: ThreadStandard;
}

const isWhitworth = (t: ThreadStandard['diagramType']) =>
  t === 'bspp' || t === 'bspt' || t === 'jis30_bspp';

const isTapered = (t: ThreadStandard['diagramType']) => t === 'bspt' || t === 'npt';

const isFlange = (t: ThreadStandard['diagramType']) => t === 'sae61' || t === 'sae62';

const getPanelTitles = (type: ThreadStandard['diagramType']) => {
  switch (type) {
    case 'jic37':
      return { left: 'Section A-A · 37° Flare Cone Seat', right: '60° UN/UNF Tooth & Caliper Check' };
    case 'sae45':
      return { left: 'Section A-A · 45° Flare Cone Seat', right: '60° UN/UNF Tooth & Caliper Check' };
    case 'orfs':
      return { left: 'Section A-A · 0° Flat Face + O-Ring', right: '60° UN/UNF Tooth & Caliper Check' };
    case 'orb':
      return { left: 'Section A-A · Boss + AS568-9xx O-Ring', right: '60° UN/UNF Parallel Boss Check' };
    case 'komatsu30':
      return { left: 'Section A-A · 30° Internal Metric Cone', right: '60° Metric 1.5 mm Pitch Check' };
    case 'jis30_bspp':
      return { left: 'Section A-A · 30° External BSPP Flare', right: '55° Whitworth Tooth & Caliper Check' };
    case 'bspp':
      return { left: 'Section A-A · 60° Cone + Dowty Seal', right: '55° Whitworth Tooth & Caliper Check' };
    case 'bspt':
      return { left: 'Section A-A · 1:16 Taper Interference', right: "55° Whitworth Taper (1°47') Check" };
    case 'npt':
      return { left: 'Section A-A · 1:16 Dryseal Taper', right: "60° Sellers Taper (1°47') Check" };
    case 'din_l':
      return { left: 'Section A-A · 24° Light (L) + DKOL', right: '60° Metric Fine & Bore Check' };
    case 'din_s':
      return { left: 'Section A-A · 24° Heavy (S) + DKOS', right: '60° Metric Fine & Heavy Bore' };
    case 'metric':
      return { left: 'Section A-A · ISO 6149 Boss / ED Seal', right: '60° ISO Metric Parallel Check' };
    case 'sae61':
      return { left: 'Section A-A · Code 61 Flange + O-Ring', right: 'ISO 6162 4-Bolt Pattern & Head (C)' };
    case 'sae62':
      return { left: 'Section A-A · Code 62 / CAT 14.2 mm', right: 'ISO 6162 4-Bolt Pattern & Head (C)' };
  }
};

export const ThreadProfileSvg: React.FC<ThreadProfileSvgProps> = ({ standard }) => {
  const uid = useId().replace(/:/g, '');
  const p = getDraftingPalette('BLUEPRINT');
  const type = standard.diagramType;
  const titles = getPanelTitles(type);
  const cy = 96;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
      {/* Panel 1: ASME Y14.5 Opposing-Hatch Mating Seal Half-Section */}
      <div className="bg-surface-0 border border-line rounded-md p-3.5 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-text-muted mb-2">
          <span className="font-medium text-text">{titles.left}</span>
          <span className="font-mono text-text-muted uppercase shrink-0">{standard.shortCode}</span>
        </div>

        <svg
          viewBox="0 0 430 198"
          className="w-full h-auto select-none"
          role="img"
          aria-label={`ASME Y14.5 mating seal cross-section drawing for ${standard.standardName}`}
        >
          <DraftingDefs uid={uid} p={p} />
          <IsoSheetFrame width={430} height={198} p={p} uid={uid} showGrid />

          {/* Chain centerline */}
          <line x1="24" y1={cy} x2="408" y2={cy} stroke={p.centerline} strokeWidth="0.65" strokeDasharray="14 3 2.5 3" />

          {/* 1. JIC 37°, SAE 45°, JIS 30° BSPP */}
          {(type === 'jic37' || type === 'sae45' || type === 'jis30_bspp') && (() => {
            const noseDx = type === 'sae45' ? 22 : type === 'jic37' ? 30 : 38;
            const seatLabel = type === 'sae45' ? '45° CONE (90° INCL.)' : type === 'jic37' ? '37° CONE (74° INCL.)' : '30° EXT. FLARE (60°)';
            const threadNote = type === 'jis30_bspp' ? '55° BSPP (G)' : '60° UN/UNF';
            const boreHalf = 15;
            const noseTipX = 180 + noseDx;
            return (
              <g>
                {/* Male body cross-section (45° hatch A) */}
                <path
                  d={`M 36 42 L 74 42 L 74 52 L 180 52 L ${noseTipX} ${cy - boreHalf - 2} L ${noseTipX} ${cy - boreHalf} L 36 ${cy - boreHalf} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
                <path
                  d={`M 36 ${cy + boreHalf} L ${noseTipX} ${cy + boreHalf} L ${noseTipX} ${cy + boreHalf + 2} L 180 140 L 74 140 L 74 150 L 36 150 Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
                {/* Unhatched bore */}
                <rect x="36" y={cy - boreHalf} width={noseTipX - 36} height={boreHalf * 2} fill={p.boreFill} />
                <line x1="36" y1={cy - boreHalf} x2={noseTipX} y2={cy - boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />
                <line x1="36" y1={cy + boreHalf} x2={noseTipX} y2={cy + boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />

                {/* Schematic thread crest/root ticks along top & bottom OD */}
                {[84, 92, 100, 108, 116, 124, 132, 140, 148, 156, 164].map((tx, idx) => (
                  <g key={tx}>
                    <line x1={tx} y1={idx % 2 === 0 ? 48 : 52} x2={tx} y2={56} stroke={idx % 2 === 0 ? p.inkThin : p.inkHeavy} strokeWidth={idx % 2 === 0 ? 0.65 : 1.1} />
                    <line x1={tx} y1={idx % 2 === 0 ? 144 : 140} x2={tx} y2={136} stroke={idx % 2 === 0 ? p.inkThin : p.inkHeavy} strokeWidth={idx % 2 === 0 ? 0.65 : 1.1} />
                  </g>
                ))}
                {/* Thin minor-diameter thread root line */}
                <line x1="78" y1="56" x2="176" y2="56" stroke={p.inkThin} strokeWidth="0.6" />
                <line x1="78" y1="136" x2="176" y2="136" stroke={p.inkThin} strokeWidth="0.6" />

                {/* Primary metal-to-metal cone contact highlight */}
                <line x1="180" y1="52" x2={noseTipX} y2={cy - boreHalf - 2} stroke={p.sealInk} strokeWidth="2.2" />
                <line x1="180" y1="140" x2={noseTipX} y2={cy + boreHalf + 2} stroke={p.sealInk} strokeWidth="2.2" />

                {/* Female swivel nut & flared seat (opposing 135° hatch B) */}
                <path
                  d={`M 232 38 L 326 38 L 326 56 L 284 56 L 254 ${cy - boreHalf - 2} L 392 ${cy - boreHalf - 2} L 392 ${cy - boreHalf} L 246 ${cy - boreHalf} L 246 ${cy - boreHalf - 4} L 274 52 L 232 52 Z`}
                  fill={`url(#isoHatchB-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
                <path
                  d={`M 232 140 L 274 140 L 246 ${cy + boreHalf + 4} L 246 ${cy + boreHalf} L 392 ${cy + boreHalf} L 392 ${cy + boreHalf + 2} L 254 ${cy + boreHalf + 2} L 284 136 L 326 136 L 326 154 L 232 154 Z`}
                  fill={`url(#isoHatchB-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                  strokeLinejoin="round"
                />
                <rect x="246" y={cy - boreHalf} width="146" height={boreHalf * 2} fill={p.boreFill} />
                <line x1="246" y1={cy - boreHalf} x2="392" y2={cy - boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />
                <line x1="246" y1={cy + boreHalf} x2="392" y2={cy + boreHalf} stroke={p.inkHeavy} strokeWidth="1.2" />
                {/* Matching female flare face */}
                <line x1="246" y1={cy - boreHalf - 4} x2="274" y2="52" stroke={p.sealInk} strokeWidth="1.8" strokeDasharray="3 2" />
                <line x1="246" y1={cy + boreHalf + 4} x2="274" y2="140" stroke={p.sealInk} strokeWidth="1.8" strokeDasharray="3 2" />

                {/* ISO Callouts */}
                <polyline points={`196,64 210,33 348,33`} fill="none" stroke={p.inkHeavy} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
                <text x="214" y="29" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                  {seatLabel}
                </text>
                <text x="36" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  {threadNote}
                </text>
                <text x="234" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  Swivel Nut Seat
                </text>
              </g>
            );
          })()}

          {/* 2. ORFS (0° Flat Face + Groove O-Ring) */}
          {type === 'orfs' && (
            <g>
              {/* Male flat-face stud (hatch A) */}
              <path
                d={`M 42 40 L 76 40 L 76 48 L 194 48 L 194 ${cy - 15} L 42 ${cy - 15} Z`}
                fill={`url(#isoHatchA-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <path
                d={`M 42 ${cy + 15} L 194 ${cy + 15} L 194 144 L 76 144 L 76 152 L 42 152 Z`}
                fill={`url(#isoHatchA-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <rect x="42" y={cy - 15} width="152" height="30" fill={p.boreFill} />
              <line x1="42" y1={cy - 15} x2="194" y2={cy - 15} stroke={p.inkHeavy} strokeWidth="1.2" />
              <line x1="42" y1={cy + 15} x2="194" y2={cy + 15} stroke={p.inkHeavy} strokeWidth="1.2" />
              {/* O-ring face groove pockets & captive elastomer rings */}
              <rect x="184" y="56" width="10" height="12" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
              <rect x="184" y="124" width="10" height="12" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1" />
              <circle cx="191" cy="62" r="5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
              <circle cx="191" cy="130" r="5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
              {/* 0° vertical datum plane */}
              <line x1="196" y1="34" x2="196" y2="158" stroke={p.inkThin} strokeDasharray="4 2" strokeWidth="0.85" />

              {/* Female swivel nut (hatch B) + flat sleeve (hatch A) */}
              <path d="M 226 36 L 318 36 L 318 52 L 284 52 L 284 56 L 226 56 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
              <path d="M 226 136 L 284 136 L 284 140 L 318 140 L 318 156 L 226 156 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
              <rect x="240" y="52" width="148" height={cy - 15 - 52} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
              <rect x="240" y={cy + 15} width="148" height={140 - (cy + 15)} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
              <rect x="240" y={cy - 15} width="148" height="30" fill={p.boreFill} />
              <line x1="240" y1="52" x2="240" y2="140" stroke={p.sealInk} strokeWidth="2.2" />

              <polyline points="191,57 206,31 372,31" fill="none" stroke={p.inkHeavy} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
              <text x="210" y="27" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                0° FLAT FACE + O-RING
              </text>
              <text x="36" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                UN/UNF Thread · No Cone
              </text>
              <text x="236" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Flat Braze Sleeve
              </text>
            </g>
          )}

          {/* 3. SAE ORB & Metric ISO 6149 Boss */}
          {(type === 'orb' || type === 'metric') && (
            <g>
              {/* Stud with undercut neck (hatch A) */}
              <path
                d={`M 42 36 L 94 36 L 94 49 L 110 49 L 110 53 L 198 53 L 198 ${cy - 15} L 42 ${cy - 15} Z`}
                fill={`url(#isoHatchA-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <path
                d={`M 42 ${cy + 15} L 198 ${cy + 15} L 198 139 L 110 139 L 110 143 L 94 143 L 94 156 L 42 156 Z`}
                fill={`url(#isoHatchA-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <rect x="42" y={cy - 15} width="156" height="30" fill={p.boreFill} />
              {/* Captive O-ring in undercut groove */}
              <ellipse cx="102" cy="46" rx="5.5" ry="5.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
              <ellipse cx="102" cy="146" rx="5.5" ry="5.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

              {/* Port block with chamfered seat (hatch B) */}
              <path
                d={`M 244 34 L 392 34 L 392 ${cy - 15} L 348 ${cy - 15} L 348 54 L 260 54 L 244 44 Z`}
                fill={`url(#isoHatchB-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <path
                d={`M 244 148 L 260 138 L 348 138 L 348 ${cy + 15} L 392 ${cy + 15} L 392 158 L 244 158 Z`}
                fill={`url(#isoHatchB-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <rect x="348" y={cy - 15} width="44" height="30" fill={p.boreFill} />
              {/* 12° Boss chamfer edge */}
              <line x1="244" y1="44" x2="260" y2="54" stroke={p.sealInk} strokeWidth="2.2" />
              <line x1="244" y1="148" x2="260" y2="138" stroke={p.sealInk} strokeWidth="2.2" />

              <polyline points="104,41 118,28 340,28" fill="none" stroke={p.inkHeavy} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
              <text x="122" y="24" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                {type === 'orb' ? 'AS568 O-RING + 12° CHAMFER' : 'ISO 6149 O-RING / ED SEAL'}
              </text>
              <text x="36" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {type === 'orb' ? 'UN/UNF Parallel Stud' : 'Metric Parallel Stud'}
              </text>
              <text x="242" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Chamfered Port Block
              </text>
            </g>
          )}

          {/* 4. Komatsu 30° & BSPP 60° Internal Cone */}
          {(type === 'komatsu30' || type === 'bspp') && (() => {
            const isKomatsu = type === 'komatsu30';
            const depth = isKomatsu ? 26 : 16;
            return (
              <g>
                {/* Male body with internal seat cone */}
                <path
                  d={`M 38 38 L 76 38 L 76 50 L 194 50 L 194 62 L ${194 - depth} ${cy - 15} L 38 ${cy - 15} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                />
                <path
                  d={`M 38 ${cy + 15} L ${194 - depth} ${cy + 15} L 194 130 L 194 142 L 76 142 L 76 154 L 38 154 Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                />
                <rect x="38" y={cy - 15} width={156 - depth} height="30" fill={p.boreFill} />
                <line x1="194" y1="62" x2={194 - depth} y2={cy - 15} stroke={p.sealInk} strokeWidth="2.2" />
                <line x1="194" y1="130" x2={194 - depth} y2={cy + 15} stroke={p.sealInk} strokeWidth="2.2" />

                {/* Dowty bonded seal washer for BSPP */}
                {!isKomatsu && (
                  <g>
                    <rect x="78" y="34" width="8" height="15" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
                    <rect x="78" y="143" width="8" height="15" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
                    <rect x="78" y="45" width="8" height="4" fill={p.sealInk} />
                    <rect x="78" y="143" width="8" height="4" fill={p.sealInk} />
                  </g>
                )}

                {/* Female protruding cone nose (hatch A) + swivel nut (hatch B) */}
                <path d="M 228 36 L 316 36 L 316 54 L 278 54 L 278 58 L 228 58 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
                <path d="M 228 134 L 278 134 L 278 138 L 316 138 L 316 156 L 228 156 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
                <path d={`M 238 ${cy - 18} L 266 56 L 390 56 L 390 ${cy - 14} L 238 ${cy - 14} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
                <path d={`M 238 ${cy + 14} L 390 ${cy + 14} L 390 136 L 266 136 L 238 ${cy + 18} Z`} fill={`url(#isoHatchA-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
                <rect x="238" y={cy - 14} width="152" height="28" fill={p.boreFill} />
                <line x1="238" y1={cy - 18} x2="266" y2="56" stroke={p.sealInk} strokeWidth="2" strokeDasharray="3 2" />
                <line x1="238" y1={cy + 18} x2="266" y2="136" stroke={p.sealInk} strokeWidth="2" strokeDasharray="3 2" />

                <text x="86" y="25" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                  {isKomatsu ? '30° INT. CONE (METRIC 1.5)' : '60° INT. CONE + DOWTY SEAL'}
                </text>
                <text x="36" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  {isKomatsu ? 'Metric Parallel' : '55° BSPP (G)'}
                </text>
                <text x="234" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  Protruding Nose
                </text>
              </g>
            );
          })()}

          {/* 5. BSPT & NPT/NPTF 1:16 Taper */}
          {isTapered(type) && (
            <g>
              <path
                d={`M 42 40 L 82 40 L 82 47 L 204 59 L 204 ${cy - 15} L 42 ${cy - 15} Z`}
                fill={`url(#isoHatchA-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <path
                d={`M 42 ${cy + 15} L 204 ${cy + 15} L 204 133 L 82 145 L 82 152 L 42 152 Z`}
                fill={`url(#isoHatchA-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <rect x="42" y={cy - 15} width="162" height="30" fill={p.boreFill} />
              {/* Taper interference line */}
              <line x1="82" y1="45" x2="204" y2="57" stroke={p.sealInk} strokeWidth="2.2" />
              <line x1="82" y1="147" x2="204" y2="135" stroke={p.sealInk} strokeWidth="2.2" />

              {/* Tapped female taper block (hatch B) */}
              <path
                d={`M 248 36 L 392 36 L 392 ${cy - 15} L 348 ${cy - 15} L 348 56 L 248 46 Z`}
                fill={`url(#isoHatchB-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <path
                d={`M 248 146 L 348 136 L 348 ${cy + 15} L 392 ${cy + 15} L 392 156 L 248 156 Z`}
                fill={`url(#isoHatchB-${uid})`}
                stroke={p.inkHeavy}
                strokeWidth="1.45"
              />
              <rect x="348" y={cy - 15} width="44" height="30" fill={p.boreFill} />
              <line x1="248" y1="46" x2="348" y2="56" stroke={p.sealInk} strokeWidth="1.8" strokeDasharray="4 2" />
              <line x1="248" y1="146" x2="348" y2="136" stroke={p.sealInk} strokeWidth="1.8" strokeDasharray="4 2" />

              <text x="64" y="25" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                1:16 TAPER (1°47&apos;) · INTERFERENCE
              </text>
              <text x="36" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {type === 'bspt' ? '55° BSPT (R)' : '60° NPTF Dryseal'}
              </text>
              <text x="242" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Sealant / Thread Fit
              </text>
            </g>
          )}

          {/* 6. DIN 24° Light (L) & Heavy (S) + DKO O-Ring */}
          {(type === 'din_l' || type === 'din_s') && (() => {
            const isHeavy = type === 'din_s';
            const boreHalf = isHeavy ? 12 : 16;
            return (
              <g>
                <path
                  d={`M 40 ${isHeavy ? 34 : 40} L 76 ${isHeavy ? 34 : 40} L 76 48 L 198 48 L 198 ${cy - boreHalf - 16} L 164 ${cy - boreHalf} L 40 ${cy - boreHalf} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                />
                <path
                  d={`M 40 ${cy + boreHalf} L 164 ${cy + boreHalf} L 198 ${cy + boreHalf + 16} L 198 144 L 76 144 L 76 ${isHeavy ? 158 : 152} L 40 ${isHeavy ? 158 : 152} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                />
                <rect x="40" y={cy - boreHalf} width="124" height={boreHalf * 2} fill={p.boreFill} />
                <line x1="198" y1={cy - boreHalf - 16} x2="164" y2={cy - boreHalf} stroke={p.sealInk} strokeWidth="2.2" />
                <line x1="198" y1={cy + boreHalf + 16} x2="164" y2={cy + boreHalf} stroke={p.sealInk} strokeWidth="2.2" />

                <path d="M 228 36 L 316 36 L 316 54 L 278 54 L 278 58 L 228 58 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
                <path d="M 228 134 L 278 134 L 278 138 L 316 138 L 316 156 L 228 156 Z" fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
                <path
                  d={`M 234 ${cy - boreHalf} L 272 ${cy - boreHalf - 16} L 390 ${cy - boreHalf - 16} L 390 ${cy - boreHalf + 2} L 234 ${cy - boreHalf + 2} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.4"
                />
                <path
                  d={`M 234 ${cy + boreHalf - 2} L 390 ${cy + boreHalf - 2} L 390 ${cy + boreHalf + 16} L 272 ${cy + boreHalf + 16} L 234 ${cy + boreHalf} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.4"
                />
                <rect x="234" y={cy - boreHalf + 2} width="156" height={boreHalf * 2 - 4} fill={p.boreFill} />
                <circle cx="252" cy={cy - boreHalf - 8} r="4.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
                <circle cx="252" cy={cy + boreHalf + 8} r="4.5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

                <text x="90" y="25" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                  {isHeavy ? '24° HEAVY (S) + DKOS RING' : '24° LIGHT (L) + DKOL RING'}
                </text>
                <text x="36" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  Metric Fine Thread
                </text>
                <text x="236" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  DKO O-Ring Nose
                </text>
              </g>
            );
          })()}

          {/* 7. SAE J518 / ISO 6162 Code 61 / Code 62 Flange */}
          {isFlange(type) && (() => {
            const isHeavy = type === 'sae62';
            const headW = isHeavy ? 32 : 22;
            const headX = 188 - headW;
            const headTop = isHeavy ? 36 : 42;
            const headBot = isHeavy ? 156 : 150;
            return (
              <g>
                {/* Flanged head cutaway (hatch A) */}
                <path
                  d={`M 42 62 L ${headX} 62 L ${headX} ${headTop} L 188 ${headTop} L 188 ${cy - 15} L 42 ${cy - 15} Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                />
                <path
                  d={`M 42 ${cy + 15} L 188 ${cy + 15} L 188 ${headBot} L ${headX} ${headBot} L ${headX} 130 L 42 130 Z`}
                  fill={`url(#isoHatchA-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.45"
                />
                <rect x="42" y={cy - 15} width="146" height="30" fill={p.boreFill} />
                {/* CAT 14.2 mm thicker head phantom outline */}
                {isHeavy && (
                  <rect
                    x={headX - 13}
                    y={headTop}
                    width="13"
                    height={headBot - headTop}
                    fill="none"
                    stroke={p.warn}
                    strokeWidth="1.35"
                    strokeDasharray="4 2"
                  />
                )}
                {/* Split clamp halves */}
                <rect x={headX - 4} y={headTop - 10} width={headW + 2} height="10" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
                <rect x={headX - 4} y={headBot} width={headW + 2} height="10" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1" />
                {/* Face O-ring */}
                <circle cx="188" cy="54" r="5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />
                <circle cx="188" cy="138" r="5" fill={p.sealInk} stroke={p.inkHeavy} strokeWidth="0.9" />

                {/* Mating flat port pad (hatch B) with bolt holes */}
                <path d={`M 244 34 L 392 34 L 392 ${cy - 15} L 244 ${cy - 15} Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
                <path d={`M 244 ${cy + 15} L 392 ${cy + 15} L 392 158 L 244 158 Z`} fill={`url(#isoHatchB-${uid})`} stroke={p.inkHeavy} strokeWidth="1.45" />
                <rect x="244" y={cy - 15} width="148" height="30" fill={p.boreFill} />
                <rect x="244" y="40" width="44" height="10" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="0.9" />
                <rect x="244" y="142" width="44" height="10" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="0.9" />
                <line x1="244" y1="34" x2="244" y2="158" stroke={p.sealInk} strokeWidth="2.2" />

                <text x="68" y="25" fill={p.sealInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                  {isHeavy ? 'CODE 62 · CAT 14.2 mm DASHED' : 'CODE 61 STD (6.7–9.5) + O-RING'}
                </text>
                <text x="36" y="177" fill={isHeavy ? p.warn : p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  {isHeavy ? 'Dashed = CAT 14.2 mm' : 'Split Clamp Shoulder'}
                </text>
                <text x="242" y="177" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                  4-Bolt Flat Port Pad
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Panel 2: Enlarged Thread Tooth Form & Vernier Caliper / ISO 6162 4-Bolt Pattern */}
      <div className="bg-surface-0 border border-line rounded-md p-3.5 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-text-muted mb-2">
          <span className="font-medium text-text">{titles.right}</span>
          <span className="font-mono text-text-muted uppercase shrink-0">
            {isFlange(type) ? 'ISO 6162' : isWhitworth(type) ? '55° WHITWORTH' : '60° ISO / UN'}
          </span>
        </div>

        <svg
          viewBox="0 0 430 198"
          className="w-full h-auto select-none"
          role="img"
          aria-label={`Thread tooth geometry and caliper check drawing for ${standard.standardName}`}
        >
          <DraftingDefs uid={`p2-${uid}`} p={p} />
          <IsoSheetFrame width={430} height={198} p={p} uid={`p2-${uid}`} showGrid />

          {!isFlange(type) ? (
            <g>
              {/* Enlarged Tooth Profile (cross-hatched solid material below thread line) */}
              {isWhitworth(type) ? (
                <path
                  d="M 38 118 L 38 96 Q 54 44 70 96 Q 86 106 102 96 Q 118 44 134 96 Q 150 106 166 96 Q 182 44 198 96 Q 214 106 226 96 L 226 118 Z"
                  fill={`url(#isoHatchA-p2-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M 38 118 L 38 96 L 54 58 L 66 58 L 82 96 L 94 96 L 110 58 L 122 58 L 138 96 L 150 96 L 166 58 L 178 58 L 194 96 L 206 96 L 222 58 L 226 68 L 226 118 Z"
                  fill={`url(#isoHatchA-p2-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              )}
              {/* Thin major-diameter & minor-diameter construction lines */}
              <line x1="34" y1={isWhitworth(type) ? 70 : 58} x2="230" y2={isWhitworth(type) ? 70 : 58} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 2" />
              <line x1="34" y1={isWhitworth(type) ? 101 : 96} x2="230" y2={isWhitworth(type) ? 101 : 96} stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 2" />

              {/* Included flank angle extension lines & arc */}
              <line x1="116" y1="45" x2="94" y2="96" stroke={p.dimInk} strokeWidth="0.75" />
              <line x1="116" y1="45" x2="138" y2="96" stroke={p.dimInk} strokeWidth="0.75" />
              <path d="M 103 74 Q 116 80 129 74" fill="none" stroke={p.dimInk} strokeWidth="0.85" />
              <text x="116" y="40" textAnchor="middle" fill={p.dimInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                {isWhitworth(type) ? '55° RND' : '60° FLAT'}
              </text>

              {/* Pitch dimension line P */}
              <IsoDimensionLine
                x1={isWhitworth(type) ? 54 : 60}
                x2={isWhitworth(type) ? 118 : 116}
                yDim={136}
                yRef1={118}
                label="P"
                labelWidth={22}
                uid={`p2-${uid}`}
                p={p}
              />
              <text x="38" y="170" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {type === 'din_l' || type === 'din_s' || type === 'metric' || type === 'komatsu30'
                  ? 'Pitch gauge: mm'
                  : 'Pitch gauge: TPI'}
              </text>

              {/* Vertical divider */}
              <line x1="244" y1="28" x2="244" y2="176" stroke={p.inkThin} strokeWidth="0.6" strokeDasharray="4 4" />

              {/* Right Side: Male threaded stub + vernier caliper jaw check */}
              <line x1="252" y1="100" x2="404" y2="100" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="12 3 2 3" />
              <SchematicThread
                x={278}
                cy={100}
                majorHalfH={26}
                length={112}
                tapered={isTapered(type)}
                taperDir={1}
                p={p}
                uid={`p2-${uid}`}
                chamferRight
              />
              {/* Precision caliper measuring jaws across thread crests */}
              <path d="M 304 42 L 304 73 L 296 73 L 296 42 Z" fill={`url(#isoHatchTight-p2-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
              <path d="M 304 127 L 304 158 L 296 158 L 296 127 Z" fill={`url(#isoHatchTight-p2-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
              <line x1="300" y1="74" x2="300" y2="126" stroke={p.dimInk} strokeWidth="0.9" strokeDasharray="3 2" />
              <text x="312" y="54" fill={p.dimInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                Ø OD
              </text>
              <text x="256" y="175" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                {isTapered(type) ? 'At 4th thread (1:16)' : 'Across thread crests'}
              </text>
            </g>
          ) : (
            <g>
              {/* ISO 6162 4-Bolt Pattern Orthographic Face View */}
              <line x1="32" y1="98" x2="210" y2="98" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="12 3 2 3" />
              <line x1="121" y1="30" x2="121" y2="164" stroke={p.centerline} strokeWidth="0.6" strokeDasharray="12 3 2 3" />

              <rect x="44" y="42" width="154" height="112" rx="8" fill={p.partFill} stroke={p.inkHeavy} strokeWidth="1.5" />
              {/* Bolt pattern dashed pitch rectangle */}
              <rect x="66" y="62" width="110" height="72" fill="none" stroke={p.inkThin} strokeWidth="0.7" strokeDasharray="4 3" />
              {/* 4 Bolt holes with crosshairs */}
              {[
                [66, 62],
                [176, 62],
                [66, 134],
                [176, 134],
              ].map(([bx, by], i) => (
                <g key={i}>
                  <circle cx={bx} cy={by} r="6.5" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.35" />
                  <line x1={bx - 10} y1={by} x2={bx + 10} y2={by} stroke={p.centerline} strokeWidth="0.55" />
                  <line x1={bx} y1={by - 10} x2={bx} y2={by + 10} stroke={p.centerline} strokeWidth="0.55" />
                </g>
              ))}
              {/* Flanged shoulder OD, O-ring face groove, unhatched bore */}
              <circle cx="121" cy="98" r="34" fill={`url(#isoCyl-p2-${uid})`} stroke={p.inkHeavy} strokeWidth="1.3" />
              <circle cx="121" cy="98" r="24" fill="none" stroke={p.sealInk} strokeWidth="2.4" />
              <circle cx="121" cy="98" r="15" fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.3" />

              <IsoDimensionLine
                x1={66}
                x2={176}
                yDim={26}
                yRef1={54}
                label="A × B"
                labelWidth={48}
                uid={`p2-${uid}`}
                p={p}
              />
              <text x="42" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Bolt centers + face groove
              </text>

              {/* Right Side: Head Thickness (C) Scale Comparison */}
              <text x="234" y="42" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                Head Thickness (C)
              </text>
              <line x1="234" y1="50" x2="234" y2="148" stroke={p.inkHeavy} strokeWidth="1.1" />

              <rect x="234" y="60" width="58" height="17" fill={`url(#isoHatchA-p2-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
              <text x="300" y="73" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                61: 6.7–9.5
              </text>

              <rect x="234" y="90" width="80" height="17" fill={`url(#isoHatchB-p2-${uid})`} stroke={p.inkHeavy} strokeWidth="1.3" />
              <text x="322" y="103" fill={p.inkHeavy} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                62: 7.8–12.6
              </text>

              <rect x="234" y="120" width="100" height="17" fill={`url(#isoHatchTight-p2-${uid})`} stroke={p.warn} strokeWidth="1.4" />
              <text x="342" y="133" fill={p.warn} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                CAT: 14.2
              </text>

              <text x="234" y="177" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
                Verify C before ordering
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
