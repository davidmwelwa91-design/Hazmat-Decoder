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
      <div className="bg-[#090B0F] border border-[#222834] rounded-md p-3.5 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-2">
          <span className="font-medium text-slate-300">{titles.left}</span>
          <span className="font-mono text-blue-400 uppercase shrink-0">{standard.shortCode}</span>
        </div>

        <svg
          viewBox="0 0 420 175"
          className="w-full h-44 select-none"
          role="img"
          aria-label={`Mating seal cross-section schematic for ${standard.standardName}`}
        >
          <defs>
            <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#151A24" strokeWidth="1" />
            </pattern>
            <pattern id={hatchId} width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#334155" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="420" height="175" fill={`url(#${gridId})`} />
          <line x1="16" y1="88" x2="404" y2="88" stroke="#475569" strokeDasharray="6 4" strokeWidth="1" />

          {/* JIC 37°, SAE 45°, JIS 30° BSPP (External Male Nose + Female Flared Swivel) */}
          {(type === 'jic37' || type === 'sae45' || type === 'jis30_bspp') && (() => {
            const noseDx = type === 'sae45' ? 26 : type === 'jic37' ? 35 : 44;
            const label = type === 'sae45' ? '45° Cone (90° Incl.)' : type === 'jic37' ? '37° Cone (74° Incl.)' : '30° Ext. Flare (60°)';
            const threadNote = type === 'jis30_bspp' ? '55° BSPP Parallel (G)' : '60° UN/UNF Parallel';
            return (
              <g>
                {/* Male body + hex shoulder */}
                <path
                  d={`M 32 34 L 70 34 L 70 42 L 170 42 L ${170 + noseDx} 66 L ${170 + noseDx} 110 L 170 134 L 70 134 L 70 142 L 32 142 Z`}
                  fill="#1E293B"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                {/* Flow bore */}
                <rect x="32" y="70" width={138 + noseDx} height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
                {/* External thread serrations */}
                <path d="M 80 42 L 85 37 L 90 42 L 95 37 L 100 42 L 105 37 L 110 42 L 115 37 L 120 42 L 125 37 L 130 42 L 135 37 L 140 42 L 145 37 L 150 42" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
                <path d="M 80 134 L 85 139 L 90 134 L 95 139 L 100 134 L 105 139 L 110 134 L 115 139 L 120 134 L 125 139 L 130 134 L 135 139 L 140 134 L 145 139 L 150 134" fill="none" stroke="#94A3B8" strokeWidth="1.4" />

                {/* Highlighted Male Sealing Nose */}
                <line x1="170" y1="42" x2={170 + noseDx} y2="66" stroke="#38BDF8" strokeWidth="3" />
                <line x1="170" y1="134" x2={170 + noseDx} y2="110" stroke="#38BDF8" strokeWidth="3" />

                {/* Female swivel nut + flared seat */}
                <path
                  d={`M 232 28 L 322 28 L 322 46 L 284 46 L ${250 + (noseDx - 26) * 0.2} 68 L 385 68 L 385 108 L ${250 + (noseDx - 26) * 0.2} 108 L 284 130 L 322 130 L 322 148 L 232 148 L 232 128 L 270 128 L 245 108 L 245 68 L 270 48 L 232 48 Z`}
                  fill="#172030"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                {/* Female bore */}
                <rect x="275" y="72" width="110" height="32" fill="#090B0F" />
                {/* Female matching flare line */}
                <line x1="246" y1="68" x2="274" y2="48" stroke="#F59E0B" strokeWidth="2.2" strokeDasharray="3 2" />
                <line x1="246" y1="108" x2="274" y2="128" stroke="#F59E0B" strokeWidth="2.2" strokeDasharray="3 2" />

                {/* Labels */}
                <text x="165" y="18" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                  {label}
                </text>
                <line x1="190" y1="54" x2="205" y2="23" stroke="#38BDF8" strokeWidth="1" />
                <text x="34" y="164" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {threadNote}
                </text>
                <text x="242" y="164" fill="#F59E0B" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  Female Swivel Seat
                </text>
              </g>
            );
          })()}

          {/* ORFS: Flat face with recessed face O-ring groove */}
          {type === 'orfs' && (
            <g>
              {/* Male flat-face body */}
              <path d="M 36 32 L 72 32 L 72 40 L 188 40 L 188 136 L 72 136 L 72 144 L 36 144 Z" fill="#1E293B" stroke="#64748B" strokeWidth="1.5" />
              <rect x="36" y="70" width="152" height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
              {/* Thread ridges */}
              <path d="M 85 40 L 91 35 L 97 40 L 103 35 L 109 40 L 115 35 L 121 40 L 127 35 L 133 40 L 139 35 L 145 40 L 151 35 L 157 40" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              <path d="M 85 136 L 91 141 L 97 136 L 103 141 L 109 136 L 115 141 L 121 136 L 127 141 L 133 136 L 139 141 L 145 136 L 151 141 L 157 136" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              {/* Recessed O-ring grooves on flat face */}
              <rect x="178" y="51" width="10" height="12" fill="#090B0F" stroke="#64748B" strokeWidth="1" />
              <rect x="178" y="113" width="10" height="12" fill="#090B0F" stroke="#64748B" strokeWidth="1" />
              <circle cx="185" cy="57" r="5.5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
              <circle cx="185" cy="119" r="5.5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
              {/* Flat seal plane */}
              <line x1="191" y1="26" x2="191" y2="150" stroke="#38BDF8" strokeDasharray="4 3" strokeWidth="1.5" />

              {/* Female flat sleeve + captive swivel nut */}
              <path d="M 225 28 L 315 28 L 315 48 L 285 48 L 285 128 L 315 128 L 315 148 L 225 148 L 225 130 L 265 130 L 265 46 L 225 46 Z" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
              <rect x="238" y="42" width="142" height="92" fill="#1E293B" stroke="#64748B" strokeWidth="1.5" />
              <rect x="238" y="70" width="142" height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
              <line x1="238" y1="42" x2="238" y2="134" stroke="#F59E0B" strokeWidth="2.5" />

              <text x="148" y="18" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                0° Flat Face + Groove O-Ring
              </text>
              <text x="38" y="164" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                UN/UNF Thread · No Cone
              </text>
              <text x="240" y="164" fill="#F59E0B" fontSize="10" fontFamily="JetBrains Mono, monospace">
                Flat Sleeve Drop-In Seal
              </text>
            </g>
          )}

          {/* SAE ORB & Metric ISO 6149 Port Boss */}
          {(type === 'orb' || type === 'metric') && (
            <g>
              {/* Male port stud with undercut O-ring shoulder */}
              <path d="M 42 26 L 92 26 L 92 42 L 106 42 L 106 46 L 195 46 L 195 130 L 106 130 L 106 134 L 92 134 L 92 150 L 42 150 Z" fill="#1E293B" stroke="#64748B" strokeWidth="1.5" />
              <rect x="42" y="70" width="153" height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
              {/* Thread crests */}
              <path d="M 114 46 L 120 41 L 126 46 L 132 41 L 138 46 L 144 41 L 150 46 L 156 41 L 162 46 L 168 41 L 174 46 L 180 41 L 186 46" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              <path d="M 114 130 L 120 135 L 126 130 L 132 135 L 138 130 L 144 135 L 150 130 L 156 135 L 162 130 L 168 135 L 174 130 L 180 135 L 186 130" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              {/* Boss O-ring at hex shoulder */}
              <circle cx="99" cy="40" r="6" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
              <circle cx="99" cy="136" r="6" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />

              {/* Female tapped manifold block with 12°-15° O-ring chamfer */}
              <path d="M 240 24 L 385 24 L 385 152 L 240 152 L 240 138 L 254 128 L 350 128 L 350 48 L 254 48 L 240 38 Z" fill={`url(#${hatchId})`} stroke="#64748B" strokeWidth="1.5" />
              <line x1="240" y1="38" x2="254" y2="48" stroke="#38BDF8" strokeWidth="2.5" />
              <line x1="240" y1="138" x2="254" y2="128" stroke="#38BDF8" strokeWidth="2.5" />
              <rect x="350" y="70" width="35" height="36" fill="#090B0F" />

              <text x="108" y="16" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                {type === 'orb' ? 'Boss O-Ring (AS568-9xx) + 12° Chamfer' : 'ISO 6149 Boss O-Ring / ED Seal'}
              </text>
              <line x1="103" y1="36" x2="120" y2="20" stroke="#38BDF8" strokeWidth="1" />
              <text x="40" y="166" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {type === 'orb' ? 'UN/UNF Parallel Stud' : 'Metric Parallel Stud'}
              </text>
              <text x="242" y="166" fill="#38BDF8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                Chamfered Port Block
              </text>
            </g>
          )}

          {/* Komatsu 30° & British BSPP 60° (Male Internal Cone + Female Protruding Nose) */}
          {(type === 'komatsu30' || type === 'bspp') && (() => {
            const isKomatsu = type === 'komatsu30';
            const seatDepth = isKomatsu ? 26 : 16;
            return (
              <g>
                {/* Male body with internal conical seat */}
                <path
                  d={`M 36 30 L 74 30 L 74 42 L 190 42 L 190 54 L ${190 - seatDepth} 70 L ${190 - seatDepth} 106 L 190 122 L 190 134 L 74 134 L 74 146 L 36 146 Z`}
                  fill="#1E293B"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                <rect x="36" y="70" width={154 - seatDepth} height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
                {/* Threads */}
                <path d="M 86 42 L 92 37 L 98 42 L 104 37 L 110 42 L 116 37 L 122 42 L 128 37 L 134 42 L 140 37 L 146 42 L 152 37 L 158 42 L 164 37 L 170 42" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
                <path d="M 86 134 L 92 139 L 98 134 L 104 139 L 110 134 L 116 139 L 122 134 L 128 139 L 134 134 L 140 139 L 146 134 L 152 139 L 158 134 L 164 139 L 170 134" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
                {/* Internal cone highlight */}
                <line x1="190" y1="54" x2={190 - seatDepth} y2="70" stroke="#38BDF8" strokeWidth="3" />
                <line x1="190" y1="122" x2={190 - seatDepth} y2="106" stroke="#38BDF8" strokeWidth="3" />

                {/* Bonded Dowty washer option on BSPP shoulder */}
                {!isKomatsu && (
                  <g>
                    <rect x="75" y="28" width="9" height="14" rx="1" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.2" />
                    <rect x="75" y="134" width="9" height="14" rx="1" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.2" />
                  </g>
                )}

                {/* Female protruding cone nose inside swivel nut */}
                <path d="M 225 28 L 315 28 L 315 48 L 285 48 L 285 128 L 315 128 L 315 148 L 225 148 L 225 128 L 260 128 L 260 48 L 225 48 Z" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
                <path
                  d={`M 235 66 L 264 52 L 385 52 L 385 124 L 264 124 L 235 110 Z`}
                  fill="#1E293B"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                <rect x="235" y="72" width="150" height="32" fill="#090B0F" />
                <line x1="235" y1="66" x2="264" y2="52" stroke="#F59E0B" strokeWidth="2.5" />
                <line x1="235" y1="110" x2="264" y2="124" stroke="#F59E0B" strokeWidth="2.5" />

                <text x="128" y="18" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                  {isKomatsu ? '30° Internal Cone (Metric 1.5 mm)' : '60° Internal Cone (+ Dowty Port Option)'}
                </text>
                <text x="36" y="164" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {isKomatsu ? 'Parallel Metric Thread' : '55° BSPP Parallel (G)'}
                </text>
                <text x="235" y="164" fill="#F59E0B" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  Protruding Female Nose
                </text>
              </g>
            );
          })()}

          {/* BSPT & NPT/NPTF (1:16 Taper Interference) */}
          {isTapered(type) && (
            <g>
              {/* 1:16 Tapered Male Pipe */}
              <path d="M 40 30 L 80 30 L 80 38 L 200 49 L 200 127 L 80 138 L 80 146 L 40 146 Z" fill="#1E293B" stroke="#64748B" strokeWidth="1.5" />
              <rect x="40" y="70" width="160" height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
              {/* Tapered thread ticks */}
              <path d="M 90 39 L 95 34 L 100 40 L 105 35 L 110 41 L 115 36 L 120 42 L 125 37 L 130 43 L 135 38 L 140 44 L 145 39 L 150 45 L 155 40 L 160 46 L 165 41 L 170 47 L 175 42 L 180 48" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              <path d="M 90 137 L 95 142 L 100 136 L 105 141 L 110 135 L 115 140 L 120 134 L 125 139 L 130 133 L 135 138 L 140 132 L 145 137 L 150 131 L 155 136 L 160 130 L 165 135 L 170 129 L 175 134 L 180 128" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
              {/* Highlighted 1:16 taper lines */}
              <line x1="80" y1="35" x2="200" y2="46" stroke="#38BDF8" strokeWidth="2.5" />
              <line x1="80" y1="141" x2="200" y2="130" stroke="#38BDF8" strokeWidth="2.5" />

              {/* Female tapered pipe port */}
              <path d="M 245 26 L 385 26 L 385 150 L 245 150 L 245 138 L 345 128 L 345 48 L 245 38 Z" fill={`url(#${hatchId})`} stroke="#64748B" strokeWidth="1.5" />
              <rect x="345" y="70" width="40" height="36" fill="#090B0F" />
              <line x1="245" y1="38" x2="345" y2="48" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 2" />
              <line x1="245" y1="138" x2="345" y2="128" stroke="#F59E0B" strokeWidth="2" strokeDasharray="4 2" />

              <text x="86" y="18" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                1:16 Taper (1°47&apos; Half Angle) · Thread Interference
              </text>
              <text x="42" y="165" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {type === 'bspt' ? '55° Whitworth Taper (R)' : '60° Sellers Taper (NPTF)'}
              </text>
              <text x="242" y="165" fill="#F59E0B" fontSize="10" fontFamily="JetBrains Mono, monospace">
                PTFE / Sealant / Dryseal
              </text>
            </g>
          )}

          {/* DIN 24° Light (L) & Heavy (S) with Captive O-Ring DKO Nose */}
          {(type === 'din_l' || type === 'din_s') && (() => {
            const isHeavy = type === 'din_s';
            const boreHalf = isHeavy ? 14 : 18;
            return (
              <g>
                {/* Male DIN 24° internal cone body */}
                <path
                  d={`M 36 ${isHeavy ? 28 : 34} L 74 ${isHeavy ? 28 : 34} L 74 40 L 195 40 L 195 ${88 - boreHalf - 16} L 160 ${88 - boreHalf} L 160 ${88 + boreHalf} L 195 ${88 + boreHalf + 16} L 195 136 L 74 136 L 74 ${isHeavy ? 148 : 142} L 36 ${isHeavy ? 148 : 142} Z`}
                  fill="#1E293B"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                <rect x="36" y={88 - boreHalf} width="124" height={boreHalf * 2} fill="#090B0F" stroke="#334155" strokeWidth="1" />
                {/* Metric threads */}
                <path d="M 86 40 L 92 35 L 98 40 L 104 35 L 110 40 L 116 35 L 122 40 L 128 35 L 134 40 L 140 35 L 146 40 L 152 35 L 158 40 L 164 35 L 170 40 L 176 35 L 182 40" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
                <path d="M 86 136 L 92 141 L 98 136 L 104 141 L 110 136 L 116 141 L 122 136 L 128 141 L 134 136 L 140 141 L 146 136 L 152 141 L 158 136 L 164 141 L 170 136 L 176 141 L 182 136" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
                {/* 24° internal cone highlight */}
                <line x1="195" y1={88 - boreHalf - 16} x2="160" y2={88 - boreHalf} stroke="#38BDF8" strokeWidth="3" />
                <line x1="195" y1={88 + boreHalf + 16} x2="160" y2={88 + boreHalf} stroke="#38BDF8" strokeWidth="3" />

                {/* Female DKO 24° swivel nose + captive O-ring */}
                <path d="M 224 28 L 312 28 L 312 46 L 282 46 L 282 130 L 312 130 L 312 148 L 224 148 L 224 128 L 260 128 L 260 48 L 224 48 Z" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
                <path
                  d={`M 232 ${88 - boreHalf} L 268 ${88 - boreHalf - 16} L 385 ${88 - boreHalf - 16} L 385 ${88 + boreHalf + 16} L 268 ${88 + boreHalf + 16} L 232 ${88 + boreHalf} Z`}
                  fill="#1E293B"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                <rect x="232" y={88 - boreHalf + 3} width="153" height={boreHalf * 2 - 6} fill="#090B0F" />
                {/* Captive O-ring on DKO nose */}
                <circle cx="249" cy={88 - boreHalf - 8} r="4.8" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.4" />
                <circle cx="249" cy={88 + boreHalf + 8} r="4.8" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.4" />

                <text x="128" y="18" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                  {isHeavy ? '24° Heavy (S) Thick-Wall + DKOS O-Ring' : '24° Light (L) Cone + DKOL O-Ring'}
                </text>
                <text x="38" y="165" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  Tube Seat ID + Metric Fine
                </text>
                <text x="232" y="165" fill="#93C5FD" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  DKO O-Ring Nose
                </text>
              </g>
            );
          })()}

          {/* SAE J518 Code 61 / Code 62 & CAT Flange Cross-Section */}
          {isFlange(type) && (() => {
            const isHeavy = type === 'sae62';
            const headW = isHeavy ? 34 : 24;
            const headX = 185 - headW;
            return (
              <g>
                {/* Flange stem + shoulder head */}
                <path
                  d={`M 36 56 L ${headX} 56 L ${headX} ${isHeavy ? 26 : 32} L 185 ${isHeavy ? 26 : 32} L 185 ${isHeavy ? 150 : 144} L ${headX} ${isHeavy ? 150 : 144} L ${headX} 120 L 36 120 Z`}
                  fill="#1E293B"
                  stroke="#64748B"
                  strokeWidth="1.5"
                />
                {/* CAT 14.2mm extra-thick head overlay on Code 62 */}
                {isHeavy && (
                  <rect
                    x={headX - 14}
                    y="26"
                    width="14"
                    height="124"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}
                {/* Flow bore */}
                <rect x="36" y="70" width="149" height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
                {/* Split clamp halves ghost */}
                <rect x={headX - 4} y="16" width={headW + 2} height="16" fill="#334155" fillOpacity="0.45" stroke="#94A3B8" strokeWidth="1" />
                <rect x={headX - 4} y="144" width={headW + 2} height="16" fill="#334155" fillOpacity="0.45" stroke="#94A3B8" strokeWidth="1" />
                {/* Face O-ring groove */}
                <circle cx="185" cy="48" r="5.5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
                <circle cx="185" cy="128" r="5.5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />

                {/* Flat mating port pad */}
                <rect x="242" y="22" width="136" height="132" fill={`url(#${hatchId})`} stroke="#64748B" strokeWidth="1.5" />
                <rect x="242" y="70" width="136" height="36" fill="#090B0F" stroke="#334155" strokeWidth="1" />
                {/* Bolt holes */}
                <rect x="242" y="28" width="44" height="12" fill="#090B0F" stroke="#475569" strokeWidth="1" />
                <rect x="242" y="136" width="44" height="12" fill="#090B0F" stroke="#475569" strokeWidth="1" />
                <line x1="242" y1="22" x2="242" y2="154" stroke="#38BDF8" strokeWidth="2.5" />

                <text x="108" y="14" fill="#38BDF8" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                  {isHeavy ? 'Code 62 (7.8–12.6 mm) · CAT = 14.2 mm' : 'Code 61 Std Head (6.7–9.5 mm) + O-Ring'}
                </text>
                {isHeavy && (
                  <text x="40" y="168" fill="#F59E0B" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    Dashed = CAT 14.2 mm Head
                  </text>
                )}
                {!isHeavy && (
                  <text x="40" y="168" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    4-Bolt Clamp Shoulder
                  </text>
                )}
                <text x="242" y="168" fill="#38BDF8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  Flat Port Pad + 4 Bolts
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Panel 2: Thread Form Flank Profile & Caliper Check (or Flange Pattern & Thickness Ruler) */}
      <div className="bg-[#090B0F] border border-[#222834] rounded-md p-3.5 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-2">
          <span className="font-medium text-slate-300">{titles.right}</span>
          <span className="font-mono text-amber-400 uppercase shrink-0">
            {isFlange(type) ? 'ISO 6162' : isWhitworth(type) ? '55° WHITWORTH' : '60° ISO / UN'}
          </span>
        </div>

        <svg
          viewBox="0 0 420 175"
          className="w-full h-44 select-none"
          role="img"
          aria-label={`Thread tooth geometry and measurement points for ${standard.standardName}`}
        >
          <rect width="420" height="175" fill={`url(#${gridId})`} />

          {!isFlange(type) ? (
            <g>
              {/* Enlarged thread flank profile (55° rounded Whitworth vs 60° flat-crest UN/Metric/NPT) */}
              {isWhitworth(type) ? (
                <path
                  d="M 42 74 Q 56 32 70 74 Q 84 116 98 74 Q 112 32 126 74 Q 140 116 154 74 Q 168 32 182 74 Q 196 116 210 74"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                />
              ) : (
                <path
                  d="M 42 76 L 54 44 L 62 44 L 74 76 L 82 76 L 94 44 L 102 44 L 114 76 L 122 76 L 134 44 L 142 44 L 154 76 L 162 76 L 174 44 L 182 44 L 194 76 L 202 76"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                />
              )}
              {/* Flank angle callout lines */}
              <line x1="98" y1="38" x2="77" y2="86" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
              <line x1="98" y1="38" x2="119" y2="86" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
              <text x="72" y="25" fill="#F59E0B" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                {isWhitworth(type) ? '55° Flank · Rounded' : '60° Flank · Flat Crest'}
              </text>

              {/* Pitch gauge spacing marker */}
              <line x1="58" y1="100" x2="98" y2="100" stroke="#10B981" strokeWidth="2" />
              <line x1="58" y1="93" x2="58" y2="107" stroke="#10B981" strokeWidth="1.5" />
              <line x1="98" y1="93" x2="98" y2="107" stroke="#10B981" strokeWidth="1.5" />
              <text x="42" y="122" fill="#10B981" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {type === 'din_l' || type === 'din_s' || type === 'metric' || type === 'komatsu30'
                  ? 'Metric Pitch (mm)'
                  : 'Threads / Inch (TPI)'}
              </text>

              {/* Right side: Caliper OD / Taper check diagram */}
              <rect
                x="265"
                y="56"
                width="105"
                height="62"
                fill="#1E293B"
                stroke="#64748B"
                strokeWidth="1.5"
              />
              {/* Caliper jaws across Male OD */}
              <path d="M 285 28 L 285 55 L 273 55 L 273 28 Z" fill="#334155" stroke="#94A3B8" strokeWidth="1.2" />
              <path d="M 285 119 L 285 146 L 273 146 L 273 119 Z" fill="#334155" stroke="#94A3B8" strokeWidth="1.2" />
              <line x1="279" y1="56" x2="279" y2="118" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="3 2" />
              <text x="294" y="45" fill="#F59E0B" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                Male OD
              </text>
              <text x="294" y="138" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {isTapered(type) ? 'Check at 4th Thread' : 'Caliper Across Crests'}
              </text>
              <text x="268" y="91" fill="#E2E8F0" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {isTapered(type) ? '1:16 Taper' : 'Parallel OD'}
              </text>

              <text x="42" y="160" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                Pitch Gauge + Vernier Caliper = Zero Mismatch
              </text>
            </g>
          ) : (
            <g>
              {/* 4-Bolt Face Pattern + Head Thickness Comparison */}
              <rect x="34" y="30" width="166" height="114" rx="10" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
              {/* 4 bolt holes */}
              <circle cx="58" cy="52" r="7" fill="#090B0F" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="176" cy="52" r="7" fill="#090B0F" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="58" cy="122" r="7" fill="#090B0F" stroke="#F59E0B" strokeWidth="1.6" />
              <circle cx="176" cy="122" r="7" fill="#090B0F" stroke="#F59E0B" strokeWidth="1.6" />
              {/* Flange head & O-ring */}
              <circle cx="117" cy="87" r="34" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.4" />
              <circle cx="117" cy="87" r="24" fill="none" stroke="#2563EB" strokeWidth="3" />
              <circle cx="117" cy="87" r="15" fill="#090B0F" stroke="#475569" strokeWidth="1.2" />
              {/* Center-to-center dimension lines */}
              <line x1="58" y1="52" x2="176" y2="52" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
              <line x1="58" y1="52" x2="58" y2="122" stroke="#10B981" strokeWidth="1.2" strokeDasharray="3 2" />
              <text x="90" y="21" fill="#F59E0B" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                Bolt Centers (W × H)
              </text>
              <text x="42" y="162" fill="#93C5FD" fontSize="10" fontFamily="JetBrains Mono, monospace">
                O-Ring + Head OD (Caliper)
              </text>

              {/* Head Thickness (C) comparison bar */}
              <text x="232" y="34" fill="#E2E8F0" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                Head Thickness (C)
              </text>
              <rect x="232" y="50" width="66" height="16" fill="#334155" stroke="#64748B" strokeWidth="1" />
              <text x="306" y="62" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                61: 6.7–9.5 mm
              </text>
              <rect x="232" y="80" width="90" height="16" fill="#2563EB" fillOpacity="0.65" stroke="#60A5FA" strokeWidth="1" />
              <text x="329" y="92" fill="#93C5FD" fontSize="10" fontFamily="JetBrains Mono, monospace">
                62: 7.8–12.6
              </text>
              <rect x="232" y="110" width="114" height="16" fill="#D97706" fillOpacity="0.7" stroke="#FBBF24" strokeWidth="1" />
              <text x="352" y="122" fill="#FCD34D" fontSize="10" fontFamily="JetBrains Mono, monospace">
                CAT: 14.2
              </text>
              <text x="232" y="152" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
                Verify C before ordering clamps
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
