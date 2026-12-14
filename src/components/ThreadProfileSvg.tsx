import React, { useId } from 'react';
import { ThreadStandard } from '../types/fitting';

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
      return { left: 'Mating Seal: 37° Metal-to-Metal Cone', right: '60° UN/UNF Flank & Caliper Check' };
    case 'sae45':
      return { left: 'Mating Seal: 45° Flare Cone (vs 37°)', right: '60° UN/UNF Flank & Caliper Check' };
    case 'orfs':
      return { left: 'Mating Seal: 0° Flat Face + Groove O-Ring', right: '60° UN/UNF Flank & Face Check' };
    case 'orb':
      return { left: 'Mating Seal: Chamfered Boss + AS568-9xx O-Ring', right: '60° UN/UNF Straight Boss Check' };
    case 'komatsu30':
      return { left: 'Mating Seal: 30° Internal Cone (Metric)', right: '60° Metric 1.5 mm Pitch Check' };
    case 'jis30_bspp':
      return { left: 'Mating Seal: 30° External BSPP Flare', right: '55° Whitworth Flank & Caliper Check' };
    case 'bspp':
      return { left: 'Mating Seal: 60° Internal Cone & Dowty Port', right: '55° Whitworth Flank & Caliper Check' };
    case 'bspt':
      return { left: 'Mating Seal: 1:16 Taper Thread Interference', right: '55° Whitworth Taper (1°47\') Check' };
    case 'npt':
      return { left: 'Mating Seal: 1:16 Taper + Dryseal Interference', right: '60° Sellers Taper (1°47\') Check' };
    case 'din_l':
      return { left: 'Mating Seal: 24° Light Cone + DKO O-Ring', right: '60° Metric Fine & Tube Bore Check' };
    case 'din_s':
      return { left: 'Mating Seal: 24° Heavy Wall Cone + DKO O-Ring', right: '60° Metric Fine & Heavy Bore Check' };
    case 'metric':
      return { left: 'Mating Seal: ISO 6149 Boss / ED Seal Ring', right: '60° ISO Metric Parallel Check' };
    case 'sae61':
      return { left: 'Mating Seal: Code 61 Shoulder & Face O-Ring', right: '4-Bolt Pattern & Head Thickness (C)' };
    case 'sae62':
      return { left: 'Mating Seal: Code 62 vs CAT 14.2 mm Head', right: '4-Bolt Pattern & Head Thickness (C)' };
  }
};

export const ThreadProfileSvg: React.FC<ThreadProfileSvgProps> = ({ standard }) => {
  const uid = useId().replace(/:/g, '');
  const gridId = `cad-grid-${uid}`;
  const hatchId = `cad-hatch-${uid}`;
  const type = standard.diagramType;
  const titles = getPanelTitles(type);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
      {/* Panel 1: Mating Geometry & Seal Location */}
      <div className="bg-surface-0 border border-line rounded-md p-3.5 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-text-muted mb-2">
          <span className="font-medium text-text">{titles.left}</span>
          <span className="font-mono text-brand-400 uppercase shrink-0">{standard.shortCode}</span>
        </div>

        <svg
          viewBox="0 0 420 180"
          className="w-full h-44 select-none"
          role="img"
          aria-label={`Mating seal cross-section schematic for ${standard.standardName}`}
        >
          <defs>
            <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#1A1917" strokeWidth="1" />
            </pattern>
            <pattern id={hatchId} width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#2E2C28" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="420" height="180" fill={`url(#${gridId})`} />
          <line x1="16" y1="90" x2="404" y2="90" stroke="#46433D" strokeDasharray="6 4" strokeWidth="1" />

          {/* JIC 37°, SAE 45°, JIS 30° BSPP */}
          {(type === 'jic37' || type === 'sae45' || type === 'jis30_bspp') && (() => {
            const noseDx = type === 'sae45' ? 26 : type === 'jic37' ? 35 : 44;
            const label = type === 'sae45' ? '45° Cone (90° Incl.)' : type === 'jic37' ? '37° Cone (74° Incl.)' : '30° Ext. Flare (60°)';
            const threadNote = type === 'jis30_bspp' ? '55° BSPP Parallel (G)' : '60° UN/UNF Parallel';
            return (
              <g>
                <path
                  d={`M 32 36 L 70 36 L 70 44 L 170 44 L ${170 + noseDx} 68 L ${170 + noseDx} 112 L 170 136 L 70 136 L 70 144 L 32 144 Z`}
                  fill="#22211E"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                <rect x="32" y="72" width={138 + noseDx} height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
                <path d="M 80 44 L 85 39 L 90 44 L 95 39 L 100 44 L 105 39 L 110 44 L 115 39 L 120 44 L 125 39 L 130 44 L 135 39 L 140 44 L 145 39 L 150 44" fill="none" stroke="#A09B92" strokeWidth="1.4" />
                <path d="M 80 136 L 85 141 L 90 136 L 95 141 L 100 136 L 105 141 L 110 136 L 115 141 L 120 136 L 125 141 L 130 136 L 135 141 L 140 136 L 145 141 L 150 136" fill="none" stroke="#A09B92" strokeWidth="1.4" />

                <line x1="170" y1="44" x2={170 + noseDx} y2="68" stroke="#4FC9B6" strokeWidth="3" />
                <line x1="170" y1="136" x2={170 + noseDx} y2="112" stroke="#4FC9B6" strokeWidth="3" />

                <path
                  d={`M 232 30 L 322 30 L 322 48 L 284 48 L ${250 + (noseDx - 26) * 0.2} 70 L 385 70 L 385 110 L ${250 + (noseDx - 26) * 0.2} 110 L 284 132 L 322 132 L 322 150 L 232 150 L 232 130 L 270 130 L 245 110 L 245 70 L 270 50 L 232 50 Z`}
                  fill="#1A1917"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                <rect x="275" y="74" width="110" height="32" fill="#0D0C0B" />
                <line x1="246" y1="70" x2="274" y2="50" stroke="#F59E0B" strokeWidth="2.2" strokeDasharray="3 2" />
                <line x1="246" y1="110" x2="274" y2="130" stroke="#F59E0B" strokeWidth="2.2" strokeDasharray="3 2" />

                <text x="155" y="18" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                  {label}
                </text>
                <line x1="190" y1="56" x2="205" y2="23" stroke="#4FC9B6" strokeWidth="1" />
                <text x="26" y="168" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  {threadNote}
                </text>
                <text x="234" y="168" fill="#F59E0B" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  Female Swivel Seat
                </text>
              </g>
            );
          })()}

          {/* ORFS */}
          {type === 'orfs' && (
            <g>
              <path d="M 36 34 L 72 34 L 72 42 L 188 42 L 188 138 L 72 138 L 72 146 L 36 146 Z" fill="#22211E" stroke="#78736A" strokeWidth="1.5" />
              <rect x="36" y="72" width="152" height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
              <path d="M 85 42 L 91 37 L 97 42 L 103 37 L 109 42 L 115 37 L 121 42 L 127 37 L 133 42 L 139 37 L 145 42 L 151 37 L 157 42" fill="none" stroke="#A09B92" strokeWidth="1.4" />
              <path d="M 85 138 L 91 143 L 97 138 L 103 143 L 109 138 L 115 143 L 121 138 L 127 143 L 133 138 L 139 143 L 145 138 L 151 143 L 157 138" fill="none" stroke="#A09B92" strokeWidth="1.4" />
              <rect x="178" y="53" width="10" height="12" fill="#0D0C0B" stroke="#78736A" strokeWidth="1" />
              <rect x="178" y="115" width="10" height="12" fill="#0D0C0B" stroke="#78736A" strokeWidth="1" />
              <circle cx="185" cy="59" r="5.5" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.5" />
              <circle cx="185" cy="121" r="5.5" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.5" />
              <line x1="191" y1="28" x2="191" y2="152" stroke="#4FC9B6" strokeDasharray="4 3" strokeWidth="1.5" />

              <path d="M 225 30 L 315 30 L 315 50 L 285 50 L 285 130 L 315 130 L 315 150 L 225 150 L 225 132 L 265 132 L 265 48 L 225 48 Z" fill="#1A1917" stroke="#78736A" strokeWidth="1.5" />
              <rect x="238" y="44" width="142" height="92" fill="#22211E" stroke="#78736A" strokeWidth="1.5" />
              <rect x="238" y="72" width="142" height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
              <line x1="238" y1="44" x2="238" y2="136" stroke="#F59E0B" strokeWidth="2.5" />

              <text x="128" y="18" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                0° Flat Face + Groove O-Ring
              </text>
              <text x="24" y="168" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                UN/UNF Thread · No Cone
              </text>
              <text x="224" y="168" fill="#F59E0B" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                Flat Sleeve Drop Seal
              </text>
            </g>
          )}

          {/* SAE ORB & Metric ISO 6149 */}
          {(type === 'orb' || type === 'metric') && (
            <g>
              <path d="M 42 28 L 92 28 L 92 44 L 106 44 L 106 48 L 195 48 L 195 132 L 106 132 L 106 136 L 92 136 L 92 152 L 42 152 Z" fill="#22211E" stroke="#78736A" strokeWidth="1.5" />
              <rect x="42" y="72" width="153" height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
              <path d="M 114 48 L 120 43 L 126 48 L 132 43 L 138 48 L 144 43 L 150 48 L 156 43 L 162 48 L 168 43 L 174 48 L 180 43 L 186 48" fill="none" stroke="#A09B92" strokeWidth="1.4" />
              <path d="M 114 132 L 120 137 L 126 132 L 132 137 L 138 132 L 144 137 L 150 132 L 156 137 L 162 132 L 168 137 L 174 132 L 180 137 L 186 132" fill="none" stroke="#A09B92" strokeWidth="1.4" />
              <circle cx="99" cy="42" r="6" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.5" />
              <circle cx="99" cy="138" r="6" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.5" />

              <path d="M 240 26 L 385 26 L 385 154 L 240 154 L 240 140 L 254 130 L 350 130 L 350 50 L 254 50 L 240 40 Z" fill={`url(#${hatchId})`} stroke="#78736A" strokeWidth="1.5" />
              <line x1="240" y1="40" x2="254" y2="50" stroke="#4FC9B6" strokeWidth="2.5" />
              <line x1="240" y1="140" x2="254" y2="130" stroke="#4FC9B6" strokeWidth="2.5" />
              <rect x="350" y="72" width="35" height="36" fill="#0D0C0B" />

              <text x="90" y="16" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                {type === 'orb' ? 'Boss O-Ring (AS568) + 12° Chamfer' : 'ISO 6149 Boss O-Ring / ED Seal'}
              </text>
              <line x1="103" y1="38" x2="115" y2="20" stroke="#4FC9B6" strokeWidth="1" />
              <text x="32" y="169" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                {type === 'orb' ? 'UN/UNF Parallel Stud' : 'Metric Parallel Stud'}
              </text>
              <text x="234" y="169" fill="#4FC9B6" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                Chamfered Port Block
              </text>
            </g>
          )}

          {/* Komatsu 30° & British BSPP 60° */}
          {(type === 'komatsu30' || type === 'bspp') && (() => {
            const isKomatsu = type === 'komatsu30';
            const seatDepth = isKomatsu ? 26 : 16;
            return (
              <g>
                <path
                  d={`M 36 32 L 74 32 L 74 44 L 190 44 L 190 56 L ${190 - seatDepth} 72 L ${190 - seatDepth} 108 L 190 124 L 190 136 L 74 136 L 74 148 L 36 148 Z`}
                  fill="#22211E"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                <rect x="36" y="72" width={154 - seatDepth} height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
                <path d="M 86 44 L 92 39 L 98 44 L 104 39 L 110 44 L 116 39 L 122 44 L 128 39 L 134 44 L 140 39 L 146 44 L 152 39 L 158 44 L 164 39 L 170 44" fill="none" stroke="#A09B92" strokeWidth="1.4" />
                <path d="M 86 136 L 92 141 L 98 136 L 104 141 L 110 136 L 116 141 L 122 136 L 128 141 L 134 136 L 140 141 L 146 136 L 152 141 L 158 136 L 164 141 L 170 136" fill="none" stroke="#A09B92" strokeWidth="1.4" />
                <line x1="190" y1="56" x2={190 - seatDepth} y2="72" stroke="#4FC9B6" strokeWidth="3" />
                <line x1="190" y1="124" x2={190 - seatDepth} y2="108" stroke="#4FC9B6" strokeWidth="3" />

                {!isKomatsu && (
                  <g>
                    <rect x="75" y="30" width="9" height="14" rx="1" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.2" />
                    <rect x="75" y="136" width="9" height="14" rx="1" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.2" />
                  </g>
                )}

                <path d="M 225 30 L 315 30 L 315 50 L 285 50 L 285 130 L 315 130 L 315 150 L 225 150 L 225 130 L 260 130 L 260 50 L 225 50 Z" fill="#1A1917" stroke="#78736A" strokeWidth="1.5" />
                <path
                  d={`M 235 68 L 264 54 L 385 54 L 385 126 L 264 126 L 235 112 Z`}
                  fill="#22211E"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                <rect x="235" y="74" width="150" height="32" fill="#0D0C0B" />
                <line x1="235" y1="68" x2="264" y2="54" stroke="#F59E0B" strokeWidth="2.5" />
                <line x1="235" y1="112" x2="264" y2="126" stroke="#F59E0B" strokeWidth="2.5" />

                <text x="108" y="18" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                  {isKomatsu ? '30° Internal Cone (Metric 1.5 mm)' : '60° Internal Cone (+ Dowty Port)'}
                </text>
                <text x="26" y="168" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  {isKomatsu ? 'Parallel Metric Thread' : '55° BSPP Parallel (G)'}
                </text>
                <text x="228" y="168" fill="#F59E0B" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  Protruding Female Nose
                </text>
              </g>
            );
          })()}

          {/* BSPT & NPT/NPTF */}
          {isTapered(type) && (
            <g>
              <path d="M 40 32 L 80 32 L 80 40 L 200 51 L 200 129 L 80 140 L 80 148 L 40 148 Z" fill="#22211E" stroke="#78736A" strokeWidth="1.5" />
              <rect x="40" y="72" width="160" height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
              <path d="M 90 41 L 95 36 L 100 42 L 105 37 L 110 43 L 115 38 L 120 44 L 125 39 L 130 45 L 135 40 L 140 46 L 145 41 L 150 47 L 155 42 L 160 48 L 165 43 L 170 49 L 175 44 L 180 50" fill="none" stroke="#A09B92" strokeWidth="1.4" />
              <path d="M 90 139 L 95 144 L 100 138 L 105 143 L 110 137 L 115 142 L 120 136 L 125 141 L 130 135 L 135 140 L 140 134 L 145 139 L 150 133 L 155 138 L 160 132 L 165 137 L 170 131 L 175 136 L 180 130" fill="none" stroke="#A09B92" strokeWidth="1.4" />
              <line x1="80" y1="37" x2="200" y2="48" stroke="#4FC9B6" strokeWidth="2.5" />
              <line x1="80" y1="143" x2="200" y2="132" stroke="#4FC9B6" strokeWidth="2.5" />

              <path d="M 245 28 L 385 28 L 385 152 L 245 152 L 245 140 L 345 130 L 345 50 L 245 40 Z" fill={`url(#${hatchId})`} stroke="#78736A" strokeWidth="1.5" />
              <rect x="345" y="72" width="40" height="36" fill="#0D0C0B" />
              <line x1="245" y1="40" x2="345" y2="50" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 2" />
              <line x1="245" y1="140" x2="345" y2="130" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 2" />

              <text x="68" y="18" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                1:16 Taper (1°47&apos;) · Thread Interference
              </text>
              <text x="26" y="169" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                {type === 'bspt' ? '55° Whitworth Taper (R)' : '60° Sellers Taper (NPTF)'}
              </text>
              <text x="236" y="169" fill="#F59E0B" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                PTFE / Sealant / Dryseal
              </text>
            </g>
          )}

          {/* DIN 24° Light (L) & Heavy (S) */}
          {(type === 'din_l' || type === 'din_s') && (() => {
            const isHeavy = type === 'din_s';
            const boreHalf = isHeavy ? 14 : 18;
            return (
              <g>
                <path
                  d={`M 36 ${isHeavy ? 30 : 36} L 74 ${isHeavy ? 30 : 36} L 74 42 L 195 42 L 195 ${90 - boreHalf - 16} L 160 ${90 - boreHalf} L 160 ${90 + boreHalf} L 195 ${90 + boreHalf + 16} L 195 138 L 74 138 L 74 ${isHeavy ? 150 : 144} L 36 ${isHeavy ? 150 : 144} Z`}
                  fill="#22211E"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                <rect x="36" y={90 - boreHalf} width="124" height={boreHalf * 2} fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
                <path d="M 86 42 L 92 37 L 98 42 L 104 37 L 110 42 L 116 37 L 122 42 L 128 37 L 134 42 L 140 37 L 146 42 L 152 37 L 158 42 L 164 37 L 170 42 L 176 37 L 182 42" fill="none" stroke="#A09B92" strokeWidth="1.4" />
                <path d="M 86 138 L 92 143 L 98 138 L 104 143 L 110 138 L 116 143 L 122 138 L 128 143 L 134 138 L 140 143 L 146 138 L 152 143 L 158 138 L 164 143 L 170 138 L 176 143 L 182 138" fill="none" stroke="#A09B92" strokeWidth="1.4" />
                <line x1="195" y1={90 - boreHalf - 16} x2="160" y2={90 - boreHalf} stroke="#4FC9B6" strokeWidth="3" />
                <line x1="195" y1={90 + boreHalf + 16} x2="160" y2={90 + boreHalf} stroke="#4FC9B6" strokeWidth="3" />

                <path d="M 224 30 L 312 30 L 312 48 L 282 48 L 282 132 L 312 132 L 312 150 L 224 150 L 224 130 L 260 130 L 260 50 L 224 50 Z" fill="#1A1917" stroke="#78736A" strokeWidth="1.5" />
                <path
                  d={`M 232 ${90 - boreHalf} L 268 ${90 - boreHalf - 16} L 385 ${90 - boreHalf - 16} L 385 ${90 + boreHalf + 16} L 268 ${90 + boreHalf + 16} L 232 ${90 + boreHalf} Z`}
                  fill="#22211E"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                <rect x="232" y={90 - boreHalf + 3} width="153" height={boreHalf * 2 - 6} fill="#0D0C0B" />
                <circle cx="249" cy={90 - boreHalf - 8} r="4.8" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.4" />
                <circle cx="249" cy={90 + boreHalf + 8} r="4.8" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.4" />

                <text x="108" y="18" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                  {isHeavy ? '24° Heavy (S) + DKOS O-Ring' : '24° Light (L) Cone + DKOL O-Ring'}
                </text>
                <text x="26" y="169" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  Tube Seat ID + Metric Fine
                </text>
                <text x="232" y="169" fill="#9EEFE3" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  DKO O-Ring Nose
                </text>
              </g>
            );
          })()}

          {/* SAE J518 Code 61 / Code 62 */}
          {isFlange(type) && (() => {
            const isHeavy = type === 'sae62';
            const headW = isHeavy ? 34 : 24;
            const headX = 185 - headW;
            return (
              <g>
                <path
                  d={`M 36 58 L ${headX} 58 L ${headX} ${isHeavy ? 28 : 34} L 185 ${isHeavy ? 28 : 34} L 185 ${isHeavy ? 152 : 146} L ${headX} ${isHeavy ? 152 : 146} L ${headX} 122 L 36 122 Z`}
                  fill="#22211E"
                  stroke="#78736A"
                  strokeWidth="1.5"
                />
                {isHeavy && (
                  <rect
                    x={headX - 14}
                    y="28"
                    width="14"
                    height="124"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}
                <rect x="36" y="72" width="149" height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
                <rect x={headX - 4} y="18" width={headW + 2} height="16" fill="#2E2C28" fillOpacity="0.6" stroke="#A09B92" strokeWidth="1" />
                <rect x={headX - 4} y="146" width={headW + 2} height="16" fill="#2E2C28" fillOpacity="0.6" stroke="#A09B92" strokeWidth="1" />
                <circle cx="185" cy="50" r="5.5" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.5" />
                <circle cx="185" cy="130" r="5.5" fill="#0F7D6F" stroke="#9EEFE3" strokeWidth="1.5" />

                <rect x="242" y="24" width="136" height="132" fill={`url(#${hatchId})`} stroke="#78736A" strokeWidth="1.5" />
                <rect x="242" y="72" width="136" height="36" fill="#0D0C0B" stroke="#2E2C28" strokeWidth="1" />
                <rect x="242" y="30" width="44" height="12" fill="#0D0C0B" stroke="#46433D" strokeWidth="1" />
                <rect x="242" y="138" width="44" height="12" fill="#0D0C0B" stroke="#46433D" strokeWidth="1" />
                <line x1="242" y1="24" x2="242" y2="156" stroke="#4FC9B6" strokeWidth="2.5" />

                <text x="86" y="15" fill="#4FC9B6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                  {isHeavy ? 'Code 62 (7.8–12.6) · CAT = 14.2 mm' : 'Code 61 Std (6.7–9.5) + O-Ring'}
                </text>
                {isHeavy ? (
                  <text x="28" y="172" fill="#F59E0B" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                    Dashed = CAT 14.2 mm Head
                  </text>
                ) : (
                  <text x="28" y="172" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                    4-Bolt Clamp Shoulder
                  </text>
                )}
                <text x="238" y="172" fill="#4FC9B6" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                  Flat Port Pad + 4 Bolts
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Panel 2: Thread Form Flank Profile & Caliper Check */}
      <div className="bg-surface-0 border border-line rounded-md p-3.5 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-text-muted mb-2">
          <span className="font-medium text-text">{titles.right}</span>
          <span className="font-mono text-amber-400 uppercase shrink-0">
            {isFlange(type) ? 'ISO 6162' : isWhitworth(type) ? '55° WHITWORTH' : '60° ISO / UN'}
          </span>
        </div>

        <svg
          viewBox="0 0 420 180"
          className="w-full h-44 select-none"
          role="img"
          aria-label={`Thread tooth geometry and measurement points for ${standard.standardName}`}
        >
          <rect width="420" height="180" fill={`url(#${gridId})`} />

          {!isFlange(type) ? (
            <g>
              {isWhitworth(type) ? (
                <path
                  d="M 42 76 Q 56 34 70 76 Q 84 118 98 76 Q 112 34 126 76 Q 140 118 154 76 Q 168 34 182 76 Q 196 118 210 76"
                  fill="none"
                  stroke="#4FC9B6"
                  strokeWidth="2.5"
                />
              ) : (
                <path
                  d="M 42 78 L 54 46 L 62 46 L 74 78 L 82 78 L 94 46 L 102 46 L 114 78 L 122 78 L 134 46 L 142 46 L 154 78 L 162 78 L 174 46 L 182 46 L 194 78 L 202 78"
                  fill="none"
                  stroke="#4FC9B6"
                  strokeWidth="2.5"
                />
              )}
              <line x1="98" y1="40" x2="77" y2="88" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
              <line x1="98" y1="40" x2="119" y2="88" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
              <text x="58" y="25" fill="#F59E0B" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                {isWhitworth(type) ? '55° Flank · Rounded' : '60° Flank · Flat Crest'}
              </text>

              <line x1="58" y1="102" x2="98" y2="102" stroke="#10B981" strokeWidth="2" />
              <line x1="58" y1="95" x2="58" y2="109" stroke="#10B981" strokeWidth="1.5" />
              <line x1="98" y1="95" x2="98" y2="109" stroke="#10B981" strokeWidth="1.5" />
              <text x="38" y="126" fill="#10B981" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                {type === 'din_l' || type === 'din_s' || type === 'metric' || type === 'komatsu30'
                  ? 'Metric Pitch (mm)'
                  : 'Threads / Inch (TPI)'}
              </text>

              <rect
                x="265"
                y="58"
                width="115"
                height="62"
                fill="#22211E"
                stroke="#78736A"
                strokeWidth="1.5"
              />
              <path d="M 285 30 L 285 57 L 273 57 L 273 30 Z" fill="#2E2C28" stroke="#A09B92" strokeWidth="1.2" />
              <path d="M 285 121 L 285 148 L 273 148 L 273 121 Z" fill="#2E2C28" stroke="#A09B92" strokeWidth="1.2" />
              <line x1="279" y1="58" x2="279" y2="120" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="3 2" />
              <text x="294" y="45" fill="#F59E0B" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                Male OD
              </text>
              <text x="262" y="142" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                {isTapered(type) ? 'At 4th Thread' : 'Across Crests'}
              </text>
              <text x="268" y="93" fill="#EEEBE6" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                {isTapered(type) ? '1:16 Taper' : 'Parallel OD'}
              </text>

              <text x="26" y="168" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                Pitch Gauge + Caliper = Zero Mismatch
              </text>
            </g>
          ) : (
            <g>
              <rect x="34" y="32" width="166" height="114" rx="10" fill="#1A1917" stroke="#78736A" strokeWidth="1.5" />
              <circle cx="58" cy="54" r="7" fill="#0D0C0B" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="176" cy="54" r="7" fill="#0D0C0B" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="58" cy="124" r="7" fill="#0D0C0B" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="176" cy="124" r="7" fill="#0D0C0B" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="117" cy="89" r="34" fill="#22211E" stroke="#A09B92" strokeWidth="1.4" />
              <circle cx="117" cy="89" r="24" fill="none" stroke="#0F7D6F" strokeWidth="3" />
              <circle cx="117" cy="89" r="15" fill="#0D0C0B" stroke="#46433D" strokeWidth="1.2" />
              <line x1="58" y1="54" x2="176" y2="54" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
              <line x1="58" y1="54" x2="58" y2="124" stroke="#10B981" strokeWidth="1.2" strokeDasharray="3 2" />
              <text x="64" y="21" fill="#F59E0B" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                Bolt Centers (W × H)
              </text>
              <text x="26" y="168" fill="#9EEFE3" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                O-Ring + Head OD (Caliper)
              </text>

              <text x="224" y="34" fill="#EEEBE6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                Head Thickness (C)
              </text>
              <rect x="224" y="50" width="60" height="16" fill="#2E2C28" stroke="#78736A" strokeWidth="1" />
              <text x="292" y="62" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                61: 6.7–9.5
              </text>
              <rect x="224" y="80" width="84" height="16" fill="#0F7D6F" fillOpacity="0.7" stroke="#4FC9B6" strokeWidth="1" />
              <text x="316" y="92" fill="#9EEFE3" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                62: 7.8–12.6
              </text>
              <rect x="224" y="110" width="108" height="16" fill="#D97706" fillOpacity="0.7" stroke="#FBBF24" strokeWidth="1" />
              <text x="340" y="122" fill="#FCD34D" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                CAT: 14.2
              </text>
              <text x="224" y="154" fill="#A09B92" fontSize="12" fontFamily="IBM Plex Mono, monospace">
                Verify C before ordering
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
