import React from 'react';
import { ThreadStandard } from '../types/fitting';

export const ThreadProfileSvg: React.FC<{ type: ThreadStandard['diagramType'] }> = ({ type }) => {
  return (
    <div className="bg-[#090B0F] border border-[#222834] rounded-md p-4">
      <div className="flex items-center justify-between text-sm text-slate-400 mb-2">
        <span>Engineering Cross-Section Profile</span>
        <span className="font-mono text-blue-400 uppercase">{type.replace('_', ' ')}</span>
      </div>
      <svg
        viewBox="0 0 420 150"
        className="w-full h-36 select-none"
        role="img"
        aria-label={`Cross-section schematic for ${type}`}
      >
        <defs>
          <pattern id="grid-pattern" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#181D27" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="420" height="150" fill="url(#grid-pattern)" />
        {/* Center axis line */}
        <line x1="20" y1="75" x2="400" y2="75" stroke="#334155" strokeDasharray="6 4" strokeWidth="1" />

        {(type === 'jic37' || type === 'komatsu30') && (
          <g>
            {/* Male threaded body */}
            <path
              d="M 55 30 L 185 30 L 220 52 L 220 62 L 195 62 L 195 88 L 220 88 L 220 98 L 185 120 L 55 120 Z"
              fill="#1E293B"
              stroke="#64748B"
              strokeWidth="1.5"
            />
            {/* Thread serrations */}
            <path d="M 85 30 L 92 25 L 99 30 L 106 25 L 113 30 L 120 25 L 127 30 L 134 25 L 141 30 L 148 25 L 155 30" fill="none" stroke="#94A3B8" strokeWidth="1.5" />
            <path d="M 85 120 L 92 125 L 99 120 L 106 125 L 113 120 L 120 125 L 127 120 L 134 125 L 141 120 L 148 125 L 155 120" fill="none" stroke="#94A3B8" strokeWidth="1.5" />
            {/* Flare angle highlight */}
            <line x1="185" y1="30" x2="228" y2="57" stroke="#3B82F6" strokeWidth="2.5" />
            <line x1="185" y1="120" x2="228" y2="93" stroke="#3B82F6" strokeWidth="2.5" />
            {/* Female mating seat */}
            <path d="M 275 30 L 360 30 L 360 120 L 275 120 L 250 96 L 250 54 Z" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
            <text x="236" y="24" fill="#60A5FA" fontSize="11" fontFamily="JetBrains Mono, monospace">
              {type === 'jic37' ? '37° Flare Seat' : '30° Metric Cone'}
            </text>
            <text x="65" y="140" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              {type === 'jic37' ? 'UN/UNF Parallel Thread' : 'Metric 1.5mm Parallel Thread'}
            </text>
          </g>
        )}

        {type === 'orfs' && (
          <g>
            {/* Male flat face body */}
            <path d="M 55 32 L 200 32 L 200 118 L 55 118 Z" fill="#1E293B" stroke="#64748B" strokeWidth="1.5" />
            <rect x="65" y="58" width="135" height="34" fill="#0B0D11" />
            {/* O-ring grooves */}
            <circle cx="195" cy="46" r="6" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
            <circle cx="195" cy="104" r="6" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
            {/* Female flat face */}
            <path d="M 240 32 L 360 32 L 360 118 L 240 118 Z" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
            <rect x="240" y="58" width="120" height="34" fill="#0B0D11" />
            <line x1="201" y1="24" x2="201" y2="126" stroke="#3B82F6" strokeDasharray="3 3" strokeWidth="1.5" />
            <text x="165" y="20" fill="#60A5FA" fontSize="11" fontFamily="JetBrains Mono, monospace">
              O-Ring Face Seal (0° Flat)
            </text>
            <text x="245" y="140" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              Zero-Clearance Drop-In Face
            </text>
          </g>
        )}

        {(type === 'bspp' || type === 'bspt' || type === 'npt') && (
          <g>
            <path
              d={
                type === 'bspp'
                  ? 'M 65 34 L 220 34 L 220 116 L 65 116 Z'
                  : 'M 65 28 L 220 40 L 220 110 L 65 122 Z'
              }
              fill="#1E293B"
              stroke="#64748B"
              strokeWidth="1.5"
            />
            <rect x="65" y="58" width="155" height="34" fill="#0B0D11" />
            {type === 'bspp' ? (
              <>
                <rect x="100" y="28" width="10" height="94" fill="none" stroke="#3B82F6" strokeWidth="2" />
                <path d="M 220 44 L 204 58 M 220 106 L 204 92" stroke="#3B82F6" strokeWidth="2.5" />
                <text x="95" y="20" fill="#60A5FA" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  Bonded Seal / 60° Internal Cone (55° Whitworth)
                </text>
              </>
            ) : (
              <>
                <line x1="75" y1="26" x2="220" y2="38" stroke="#3B82F6" strokeWidth="2" />
                <text x="95" y="20" fill="#60A5FA" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  {type === 'bspt' ? '1:16 Taper · 55° Whitworth Flank' : '1:16 Taper · 60° Sellers Flank'}
                </text>
              </>
            )}
            <text x="80" y="140" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              {type === 'bspp' ? 'Parallel G-Thread' : 'Interference Taper Seal'}
            </text>
          </g>
        )}

        {(type === 'sae61' || type === 'sae62') && (
          <g>
            {/* Flange neck & head */}
            <path
              d={
                type === 'sae61'
                  ? 'M 60 52 L 195 52 L 195 26 L 225 26 L 225 124 L 195 124 L 195 98 L 60 98 Z'
                  : 'M 60 50 L 185 50 L 185 20 L 230 20 L 230 130 L 185 130 L 185 100 L 60 100 Z'
              }
              fill="#1E293B"
              stroke="#64748B"
              strokeWidth="1.5"
            />
            <rect x="60" y="62" width="170" height="26" fill="#0B0D11" />
            <circle cx="225" cy="40" r="5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
            <circle cx="225" cy="110" r="5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
            {/* Port pad */}
            <rect x="242" y="18" width="110" height="114" fill="#172030" stroke="#475569" strokeWidth="1.5" />
            <rect x="242" y="62" width="110" height="26" fill="#0B0D11" />
            <text x="150" y="14" fill="#60A5FA" fontSize="11" fontFamily="JetBrains Mono, monospace">
              {type === 'sae61' ? 'SAE Code 61 (Std Head)' : 'SAE Code 62 (Heavy 6000 PSI Head)'}
            </text>
            <text x="135" y="144" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              4-Bolt Split Clamp + Face O-Ring
            </text>
          </g>
        )}

        {(type === 'din_l' || type === 'din_s' || type === 'metric') && (
          <g>
            <path
              d="M 60 32 L 210 32 L 210 118 L 60 118 Z"
              fill="#1E293B"
              stroke="#64748B"
              strokeWidth="1.5"
            />
            <rect x="60" y="56" width="150" height="38" fill="#0B0D11" />
            {type !== 'metric' && (
              <>
                <path d="M 210 42 L 182 56 M 210 108 L 182 94" stroke="#3B82F6" strokeWidth="2.5" />
                {/* Nose DKO with O-ring */}
                <path d="M 290 42 L 212 56 L 212 94 L 290 108 L 350 108 L 350 42 Z" fill="#172030" stroke="#64748B" strokeWidth="1.5" />
                <circle cx="232" cy="52" r="4" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.2" />
                <circle cx="232" cy="98" r="4" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.2" />
              </>
            )}
            <text x="115" y="20" fill="#60A5FA" fontSize="11" fontFamily="JetBrains Mono, monospace">
              {type === 'din_l'
                ? 'DIN 24° Light Series (DKOL)'
                : type === 'din_s'
                  ? 'DIN 24° Heavy Series (DKOS)'
                  : 'Metric Parallel Boss / ISO 6149'}
            </text>
            <text x="105" y="140" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              {type === 'metric' ? '60° ISO Metric · O-Ring / ED Seal' : '24° Internal Cone + Metric Fine Thread'}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
