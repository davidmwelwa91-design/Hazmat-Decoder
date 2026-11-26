import React, { useId } from 'react';
import { HoseTypeGuide } from '../types/fitting';

interface HoseConstructionSvgProps {
  hose: HoseTypeGuide;
}

const VARIANT_LAYERS: Record<
  HoseTypeGuide['diagramVariant'],
  {
    title: string;
    badge: string;
    tubeLabel: string;
    reinforcementLabel: string;
    coverLabel: string;
    coverColor: string;
    accentColor: string;
    plyCount: number;
    hasHelix?: boolean;
    hasGuard?: boolean;
  }
> = {
  braid_1: {
    title: 'Single Wire Braid Cutaway (SAE 100R1AT / 1SN)',
    badge: '1× STEEL BRAID',
    tubeLabel: 'Oil-Resistant Synthetic Tube',
    reinforcementLabel: '1× High-Tensile Steel Wire Braid',
    coverLabel: 'Abrasion & Weather Cover',
    coverColor: '#1E293B',
    accentColor: '#38BDF8',
    plyCount: 1,
  },
  braid_2: {
    title: 'Double Wire Braid Cutaway (SAE 100R2AT / 2SN)',
    badge: '2× STEEL BRAID',
    tubeLabel: 'Synthetic / HT Elastomer Tube',
    reinforcementLabel: '2× Steel Wire Braids + Insulation Layer',
    coverLabel: 'MSHA Abrasion / HT Cover',
    coverColor: '#1E293B',
    accentColor: '#60A5FA',
    plyCount: 2,
  },
  spiral_4: {
    title: '4-Spiral Heavy Impulse Cutaway (4SP / 4SH / R12)',
    badge: '4× STEEL SPIRAL',
    tubeLabel: 'Thick High-Impulse NBR Tube',
    reinforcementLabel: '4× Alternating Steel Spiral Plies',
    coverLabel: 'Heavy Mining / Abrasion Cover',
    coverColor: '#1E293B',
    accentColor: '#F59E0B',
    plyCount: 4,
  },
  spiral_6: {
    title: '4/6-Spiral Constant Pressure Cutaway (R13 / R15)',
    badge: '4–6× ISO SPIRAL',
    tubeLabel: 'High-Temp 121°C Inner Tube',
    reinforcementLabel: '4 to 6× Alternating Wire Spirals',
    coverLabel: 'Super-Abrasion MSHA Cover',
    coverColor: '#1E293B',
    accentColor: '#EF4444',
    plyCount: 6,
  },
  suction_helix: {
    title: 'Suction & Vacuum Helix Cutaway (SAE 100R4)',
    badge: 'TEXTILE + HELIX',
    tubeLabel: 'Fuel & Hydraulic Suction Tube',
    reinforcementLabel: 'Textile Plies + Steel Vacuum Helix Wire',
    coverLabel: 'Flexible Corrugated / Smooth Cover',
    coverColor: '#1E293B',
    accentColor: '#10B981',
    plyCount: 2,
    hasHelix: true,
  },
  thermoplastic: {
    title: 'Non-Conductive Thermoplastic Cutaway (SAE 100R8)',
    badge: 'NON-CONDUCTIVE',
    tubeLabel: 'Seamless Thermoplastic Liner',
    reinforcementLabel: 'Synthetic Aramid Fiber Braid (No Wire)',
    coverLabel: 'Unperforated Orange PU Cover',
    coverColor: '#9A3412',
    accentColor: '#FB923C',
    plyCount: 2,
  },
  air_gp: {
    title: 'Multi-Ply Textile Reinforcement Cutaway (GST / AP20)',
    badge: 'TEXTILE BRAID',
    tubeLabel: 'Oil-Mist / Solvent Resistant Tube',
    reinforcementLabel: 'Multi-Ply Synthetic Textile Cord',
    coverLabel: 'Ozone / Cut-Resistant Rubber Cover',
    coverColor: '#1E293B',
    accentColor: '#22D3EE',
    plyCount: 2,
  },
  sleeve_guard: {
    title: 'External Hose Armor Cutaway (SGX / S-B100 / PJA)',
    badge: 'EXTERNAL ARMOR',
    tubeLabel: 'Base Hydraulic Hose Assembly',
    reinforcementLabel: 'S-B100 Nylon / PJA Silicone Fiberglass',
    coverLabel: 'HDPE Spiral Wrap (SGX) Shield',
    coverColor: '#1E293B',
    accentColor: '#FBBF24',
    plyCount: 2,
    hasGuard: true,
  },
};

export const HoseConstructionSvg: React.FC<HoseConstructionSvgProps> = ({ hose }) => {
  const uid = useId().replace(/:/g, '');
  const gridId = `hose-grid-${uid}`;
  const braidId = `hose-braid-${uid}`;
  const spec = VARIANT_LAYERS[hose.diagramVariant];

  return (
    <div className="bg-[#090B0F] border border-[#222834] rounded-md p-3.5 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-2">
        <span className="font-medium text-slate-300">{spec.title}</span>
        <span className="font-mono text-blue-400 uppercase">{spec.badge}</span>
      </div>

      <svg
        viewBox="0 0 640 185"
        className="w-full h-44 sm:h-48 select-none"
        role="img"
        aria-label={`Stepped longitudinal cutaway diagram for ${hose.name}`}
      >
        <defs>
          <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#151A24" strokeWidth="1" />
          </pattern>
          <pattern id={braidId} width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M 0 12 L 12 0 M 0 0 L 12 12" stroke={spec.accentColor} strokeWidth="1.2" opacity="0.65" />
          </pattern>
        </defs>

        <rect width="640" height="185" fill={`url(#${gridId})`} />

        {/* Stepped Longitudinal Hose Cutaway */}
        {/* Layer 1 (Outermost): Cover */}
        <rect x="36" y="42" width="230" height="86" rx="4" fill={spec.coverColor} stroke="#64748B" strokeWidth="1.5" />
        {/* Optional Spiral Guard / Sleeve bands */}
        {spec.hasGuard && (
          <g>
            {[55, 85, 115, 145, 175, 205, 235].map((x) => (
              <rect
                key={x}
                x={x}
                y="38"
                width="14"
                height="94"
                rx="3"
                fill="#D97706"
                fillOpacity="0.85"
                stroke="#FCD34D"
                strokeWidth="1"
              />
            ))}
          </g>
        )}

        {/* Layer 2: Reinforcement Plies (stepped out to right) */}
        <rect
          x="266"
          y={48}
          width={spec.plyCount >= 4 ? 175 : 145}
          height={74}
          fill="#0F172A"
          stroke="#475569"
          strokeWidth="1.2"
        />
        <rect
          x="266"
          y={48}
          width={spec.plyCount >= 4 ? 175 : 145}
          height={74}
          fill={`url(#${braidId})`}
        />

        {/* Multi-spiral / double-braid stepped sub-layers */}
        {spec.plyCount >= 2 && (
          <rect
            x="335"
            y="53"
            width={spec.plyCount >= 4 ? 106 : 76}
            height="64"
            fill="#172030"
            stroke="#64748B"
            strokeWidth="1"
          />
        )}
        {spec.plyCount >= 4 && (
          <>
            <line x1="295" y1="48" x2="295" y2="122" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
            <line x1="365" y1="53" x2="365" y2="117" stroke="#F59E0B" strokeWidth="1.2" strokeDasharray="3 2" />
          </>
        )}
        {spec.plyCount >= 6 && (
          <line x1="400" y1="53" x2="400" y2="117" stroke="#EF4444" strokeWidth="1.4" strokeDasharray="3 2" />
        )}

        {/* Vacuum Helix Wire Coils (SAE 100R4) */}
        {spec.hasHelix && (
          <g>
            {[285, 315, 345, 375, 405].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy="56" r="4.5" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
                <circle cx={cx + 14} cy="114" r="4.5" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
              </g>
            ))}
          </g>
        )}

        {/* Layer 3 (Innermost): Synthetic Tube */}
        <rect
          x={spec.plyCount >= 4 ? 441 : 411}
          y="58"
          width="115"
          height="54"
          fill="#334155"
          stroke="#94A3B8"
          strokeWidth="1.4"
        />
        {/* Hollow Fluid Bore Cut */}
        <rect
          x={spec.plyCount >= 4 ? 465 : 435}
          y="67"
          width="135"
          height="36"
          fill="#090B0F"
          stroke="#475569"
          strokeWidth="1.2"
        />
        <ellipse
          cx="570"
          cy="85"
          rx="9"
          ry="18"
          fill="#090B0F"
          stroke="#64748B"
          strokeWidth="1.5"
        />
        {/* Flow direction arrow inside bore */}
        <line x1="485" y1="85" x2="545" y2="85" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="4 3" />
        <polygon points="545,81 554,85 545,89" fill="#38BDF8" />

        {/* Engineering Callouts */}
        <line x1="145" y1="42" x2="145" y2="22" stroke="#94A3B8" strokeWidth="1" />
        <text x="36" y="17" fill="#CBD5E1" fontSize="11" fontFamily="JetBrains Mono, monospace">
          1. {spec.coverLabel}
        </text>

        <line x1="345" y1="122" x2="345" y2="152" stroke={spec.accentColor} strokeWidth="1" />
        <text x="190" y="167" fill={spec.accentColor} fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          2. {spec.reinforcementLabel}
        </text>

        <line x1="505" y1="58" x2="505" y2="22" stroke="#93C5FD" strokeWidth="1" />
        <text x="395" y="17" fill="#93C5FD" fontSize="11" fontFamily="JetBrains Mono, monospace">
          3. {spec.tubeLabel}
        </text>

        <text x="530" y="142" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono, monospace">
          ID Dash (-XX)
        </text>
      </svg>
    </div>
  );
};
