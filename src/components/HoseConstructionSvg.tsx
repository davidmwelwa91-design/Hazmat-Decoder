import React, { useId } from 'react';
import { HoseTypeGuide } from '../types/fitting';
import {
  CylindricalBreakPair,
  DraftingDefs,
  IsoSheetFrame,
  getDraftingPalette,
} from './designer/CadDraftingPrimitives';

interface HoseConstructionSvgProps {
  hose: HoseTypeGuide;
}

interface LayerSpec {
  title: string;
  specCode: string;
  coverLabel: string;
  reinforcementLabel: string;
  tubeLabel: string;
  plyMode: 'braid_1' | 'braid_2' | 'spiral_4' | 'spiral_6' | 'suction_helix' | 'thermoplastic' | 'air_gp' | 'sleeve_guard';
  hasHelix?: boolean;
  hasGuard?: boolean;
}

const VARIANT_LAYERS: Record<HoseTypeGuide['diagramVariant'], LayerSpec> = {
  braid_1: {
    title: 'Single Wire Braid Cutaway — SAE 100R1AT / EN 853 1SN',
    specCode: '1× BRAID',
    coverLabel: 'Abrasion-resistant cover',
    reinforcementLabel: '1× high-tensile steel braid',
    tubeLabel: 'Oil-resistant synthetic tube',
    plyMode: 'braid_1',
  },
  braid_2: {
    title: 'Double Wire Braid Cutaway — SAE 100R2AT / EN 853 2SN',
    specCode: '2× BRAID',
    coverLabel: 'MSHA abrasion / HT cover',
    reinforcementLabel: '2× steel braids + insulation',
    tubeLabel: 'Synthetic / HT elastomer tube',
    plyMode: 'braid_2',
  },
  spiral_4: {
    title: '4-Spiral Heavy Impulse Cutaway — EN 856 4SP / 4SH / R12',
    specCode: '4× SPIRAL',
    coverLabel: 'Heavy mining cover',
    reinforcementLabel: '4× alternating steel spirals',
    tubeLabel: 'Thick high-impulse NBR tube',
    plyMode: 'spiral_4',
  },
  spiral_6: {
    title: '4/6-Spiral Constant Pressure Cutaway — SAE 100R13 / R15',
    specCode: '4–6× SPIRAL',
    coverLabel: 'Super-abrasion MSHA cover',
    reinforcementLabel: '4–6× alternating wire spirals',
    tubeLabel: 'High-temp 121°C inner tube',
    plyMode: 'spiral_6',
  },
  suction_helix: {
    title: 'Suction & Vacuum Helix Cutaway — SAE 100R4',
    specCode: 'TEXTILE + HELIX',
    coverLabel: 'Flexible suction cover',
    reinforcementLabel: 'Textile plies + helix wire',
    tubeLabel: 'Fuel / hydraulic suction tube',
    plyMode: 'suction_helix',
    hasHelix: true,
  },
  thermoplastic: {
    title: 'Non-Conductive Thermoplastic Cutaway — SAE 100R8',
    specCode: 'NON-COND.',
    coverLabel: 'Unperforated PU cover',
    reinforcementLabel: 'Aramid fiber braid (no wire)',
    tubeLabel: 'Seamless thermoplastic liner',
    plyMode: 'thermoplastic',
  },
  air_gp: {
    title: 'Multi-Ply Textile Cutaway — GST / AP20',
    specCode: 'TEXTILE PLY',
    coverLabel: 'Ozone-resistant rubber cover',
    reinforcementLabel: 'Multi-ply textile cord',
    tubeLabel: 'Oil-mist resistant tube',
    plyMode: 'air_gp',
  },
  sleeve_guard: {
    title: 'External Hose Armor Cutaway — SGX / S-B100 / PJA',
    specCode: 'EXT. ARMOR',
    coverLabel: 'Spiral HDPE / sleeve guard',
    reinforcementLabel: 'Base hose reinforcement',
    tubeLabel: 'Inner hydraulic hose core',
    plyMode: 'sleeve_guard',
    hasGuard: true,
  },
};

export const HoseConstructionSvg: React.FC<HoseConstructionSvgProps> = ({ hose }) => {
  const uid = useId().replace(/:/g, '');
  const p = getDraftingPalette('BLUEPRINT');
  const spec = VARIANT_LAYERS[hose.diagramVariant];

  // Shared vertical geometry around hose centerline cy = 114
  const cy = 114;
  const coverHalf = 48; // OD
  const reinfOuterHalf = 40;
  const reinfInnerHalf = spec.plyMode === 'spiral_6' ? 25 : spec.plyMode === 'spiral_4' ? 27 : 30;
  const tubeOuterHalf = reinfInnerHalf;
  const boreHalf = 19;

  // Longitudinal step positions (Gates / Parker stepped cutaway convention)
  const xStart = 52;
  const xCoverCut = 232;
  const xPly1Cut = spec.plyMode === 'braid_1' ? 364 : 292;
  const xPly2Cut =
    spec.plyMode === 'spiral_6'
      ? 338
      : spec.plyMode === 'spiral_4'
        ? 344
        : 368;
  const xPly3Cut = spec.plyMode === 'spiral_6' ? 378 : spec.plyMode === 'spiral_4' ? 396 : xPly2Cut;
  const xReinfCut = spec.plyMode === 'spiral_6' ? 416 : spec.plyMode === 'spiral_4' ? 430 : 398;
  const xTubeCut = 508;
  const xEnd = 564;

  // Spiral diagonal stripe helper inside a band
  const renderSpiralBand = (
    x1: number,
    x2: number,
    yTop: number,
    yBot: number,
    slope: 1 | -1,
    spacing: number,
    keyPrefix: string,
    strokeW = 0.85,
  ) => {
    const lines: React.ReactNode[] = [];
    const span = yBot - yTop;
    const dx = slope * span * 0.55;
    for (let x = x1 - Math.abs(dx); x <= x2 + Math.abs(dx); x += spacing) {
      lines.push(
        <line
          key={`${keyPrefix}-${x}`}
          x1={x}
          y1={yTop}
          x2={x + dx}
          y2={yBot}
          stroke={p.inkMid}
          strokeWidth={strokeW}
        />,
      );
    }
    return lines;
  };

  return (
    <div className="bg-surface-0 border border-line rounded-md p-3.5 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted mb-2">
        <span className="font-medium text-text">{spec.title}</span>
        <span className="font-mono text-text-muted uppercase">{spec.specCode}</span>
      </div>

      <svg
        viewBox="0 0 680 232"
        className="w-full h-auto select-none"
        role="img"
        aria-label={`ISO 128 stepped longitudinal cutaway drawing for ${hose.name}`}
      >
        <DraftingDefs uid={uid} p={p} />
        <clipPath id={`hc-clip-ply-${uid}`}>
          <rect x={xCoverCut} y={cy - reinfOuterHalf} width={xReinfCut - xCoverCut} height={reinfOuterHalf * 2} />
        </clipPath>
        <clipPath id={`hc-clip-top-a-${uid}`}>
          <rect x={xCoverCut} y={cy - reinfOuterHalf} width={xPly1Cut - xCoverCut} height={reinfOuterHalf * 2} />
        </clipPath>
        <clipPath id={`hc-clip-top-b-${uid}`}>
          <rect x={xPly1Cut} y={cy - reinfOuterHalf + 3.5} width={xPly2Cut - xPly1Cut} height={(reinfOuterHalf - 3.5) * 2} />
        </clipPath>
        <clipPath id={`hc-clip-top-c-${uid}`}>
          <rect x={xPly2Cut} y={cy - reinfOuterHalf + 7} width={xPly3Cut - xPly2Cut} height={(reinfOuterHalf - 7) * 2} />
        </clipPath>
        <clipPath id={`hc-clip-top-d-${uid}`}>
          <rect x={xPly3Cut} y={cy - reinfOuterHalf + 10.5} width={xReinfCut - xPly3Cut} height={(reinfOuterHalf - 10.5) * 2} />
        </clipPath>

        <IsoSheetFrame width={680} height={232} p={p} uid={uid} showGrid />

        {/* Thin ISO chain centerline */}
        <line
          x1="28"
          y1={cy}
          x2="626"
          y2={cy}
          stroke={p.centerline}
          strokeWidth="0.65"
          strokeDasharray="14 3 2.5 3"
        />

        {/* SECTION 1: OUTER COVER (matte cylinder + hatched upper/lower cut edges) */}
        <rect
          x={xStart}
          y={cy - coverHalf}
          width={xCoverCut - xStart}
          height={coverHalf * 2}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.5"
        />
        {/* Cut-wall elastomer cross-section strips (top & bottom edges) */}
        <rect
          x={xStart}
          y={cy - coverHalf}
          width={xCoverCut - xStart}
          height={coverHalf - reinfOuterHalf}
          fill={`url(#isoRubber-${uid})`}
          stroke={p.inkMid}
          strokeWidth="0.7"
        />
        <rect
          x={xStart}
          y={cy + reinfOuterHalf}
          width={xCoverCut - xStart}
          height={coverHalf - reinfOuterHalf}
          fill={`url(#isoRubber-${uid})`}
          stroke={p.inkMid}
          strokeWidth="0.7"
        />
        {/* Subtle technical layline mark along cover face */}
        <line
          x1={xStart + 36}
          y1={cy - 18}
          x2={xCoverCut - 12}
          y2={cy - 18}
          stroke={p.inkThin}
          strokeWidth="0.55"
          strokeDasharray="8 4"
        />
        <text
          x={xStart + 42}
          y={cy - 22}
          fill={p.inkMuted}
          fontSize="12"
          fontFamily='"IBM Plex Mono", monospace'
          opacity="0.75"
        >
          LAYLINE / SPEC
        </text>
        {/* Right cut end edge bevel */}
        <line x1={xCoverCut} y1={cy - coverHalf} x2={xCoverCut} y2={cy + coverHalf} stroke={p.inkHeavy} strokeWidth="1.5" />

        {/* External Armor / Spiral Wrap Bands (for SGX / S-B100 / PJA) */}
        {spec.hasGuard && (
          <g>
            {[74, 108, 142, 176, 206].map((wx) => (
              <g key={wx}>
                <path
                  d={`M ${wx} ${cy - coverHalf - 5} L ${wx + 14} ${cy - coverHalf - 5} L ${wx + 20} ${cy + coverHalf + 5} L ${wx + 6} ${cy + coverHalf + 5} Z`}
                  fill={`url(#isoHatchTight-${uid})`}
                  stroke={p.inkHeavy}
                  strokeWidth="1.2"
                />
                <line
                  x1={wx + 2}
                  y1={cy - coverHalf - 2}
                  x2={wx + 12}
                  y2={cy - coverHalf - 2}
                  stroke={p.inkThin}
                  strokeWidth="0.6"
                />
              </g>
            ))}
          </g>
        )}

        {/* Authentic ISO S-curve cylindrical break on left hose continuation */}
        <CylindricalBreakPair x={xStart + 16} cy={cy} halfH={coverHalf} uid={uid} p={p} />

        {/* SECTION 2: REINFORCEMENT PLIES */}
        {/* Base backing for reinforcement */}
        <rect
          x={xCoverCut}
          y={cy - reinfOuterHalf}
          width={xReinfCut - xCoverCut}
          height={reinfOuterHalf * 2}
          fill={p.partFill}
          stroke={p.inkHeavy}
          strokeWidth="1.35"
        />

        {(spec.plyMode === 'braid_1' || spec.plyMode === 'air_gp' || spec.plyMode === 'thermoplastic' || spec.plyMode === 'sleeve_guard') && (
          <g>
            <rect
              x={xCoverCut}
              y={cy - reinfOuterHalf}
              width={xReinfCut - xCoverCut}
              height={reinfOuterHalf * 2}
              fill={`url(#isoBraid-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.25"
            />
            {spec.plyMode !== 'braid_1' && (
              <>
                <rect
                  x={xPly1Cut}
                  y={cy - reinfOuterHalf + 4}
                  width={xReinfCut - xPly1Cut}
                  height={(reinfOuterHalf - 4) * 2}
                  fill={p.partFill}
                  stroke={p.inkHeavy}
                  strokeWidth="1.15"
                />
                <rect
                  x={xPly1Cut}
                  y={cy - reinfOuterHalf + 4}
                  width={xReinfCut - xPly1Cut}
                  height={(reinfOuterHalf - 4) * 2}
                  fill={`url(#isoHatchB-${uid})`}
                  opacity="0.8"
                />
              </>
            )}
          </g>
        )}

        {spec.plyMode === 'braid_2' && (
          <g>
            {/* Outer braid ply */}
            <rect
              x={xCoverCut}
              y={cy - reinfOuterHalf}
              width={xPly1Cut - xCoverCut}
              height={reinfOuterHalf * 2}
              fill={`url(#isoBraid-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.25"
            />
            {/* Thin elastomeric insulation cushion between braids */}
            <rect
              x={xPly1Cut}
              y={cy - reinfOuterHalf + 3}
              width={18}
              height={(reinfOuterHalf - 3) * 2}
              fill={`url(#isoRubber-${uid})`}
              stroke={p.inkMid}
              strokeWidth="0.9"
            />
            {/* Inner braid ply */}
            <rect
              x={xPly1Cut + 18}
              y={cy - reinfOuterHalf + 6}
              width={xReinfCut - (xPly1Cut + 18)}
              height={(reinfOuterHalf - 6) * 2}
              fill={`url(#isoBraid-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.25"
            />
          </g>
        )}

        {(spec.plyMode === 'spiral_4' || spec.plyMode === 'spiral_6') && (
          <g>
            {/* Alternating +45° / -45° wire spiral plies */}
            <g clipPath={`url(#hc-clip-top-a-${uid})`}>
              <rect x={xCoverCut} y={cy - reinfOuterHalf} width={xPly1Cut - xCoverCut} height={reinfOuterHalf * 2} fill={p.partFill} />
              {renderSpiralBand(xCoverCut, xPly1Cut, cy - reinfOuterHalf, cy + reinfOuterHalf, 1, 6, 'sp1')}
            </g>
            <rect x={xCoverCut} y={cy - reinfOuterHalf} width={xPly1Cut - xCoverCut} height={reinfOuterHalf * 2} fill="none" stroke={p.inkHeavy} strokeWidth="1.1" />

            <g clipPath={`url(#hc-clip-top-b-${uid})`}>
              <rect x={xPly1Cut} y={cy - reinfOuterHalf + 3.5} width={xPly2Cut - xPly1Cut} height={(reinfOuterHalf - 3.5) * 2} fill={p.partFillDark} />
              {renderSpiralBand(xPly1Cut, xPly2Cut, cy - reinfOuterHalf + 3.5, cy + reinfOuterHalf - 3.5, -1, 6, 'sp2')}
            </g>
            <rect x={xPly1Cut} y={cy - reinfOuterHalf + 3.5} width={xPly2Cut - xPly1Cut} height={(reinfOuterHalf - 3.5) * 2} fill="none" stroke={p.inkHeavy} strokeWidth="1.1" />

            <g clipPath={`url(#hc-clip-top-c-${uid})`}>
              <rect x={xPly2Cut} y={cy - reinfOuterHalf + 7} width={xPly3Cut - xPly2Cut} height={(reinfOuterHalf - 7) * 2} fill={p.partFill} />
              {renderSpiralBand(xPly2Cut, xPly3Cut, cy - reinfOuterHalf + 7, cy + reinfOuterHalf - 7, 1, 6, 'sp3')}
            </g>
            <rect x={xPly2Cut} y={cy - reinfOuterHalf + 7} width={xPly3Cut - xPly2Cut} height={(reinfOuterHalf - 7) * 2} fill="none" stroke={p.inkHeavy} strokeWidth="1.1" />

            <g clipPath={`url(#hc-clip-top-d-${uid})`}>
              <rect x={xPly3Cut} y={cy - reinfOuterHalf + 10.5} width={xReinfCut - xPly3Cut} height={(reinfOuterHalf - 10.5) * 2} fill={p.partFillDark} />
              {renderSpiralBand(xPly3Cut, xReinfCut, cy - reinfOuterHalf + 10.5, cy + reinfOuterHalf - 10.5, -1, 6, 'sp4')}
            </g>
            <rect x={xPly3Cut} y={cy - reinfOuterHalf + 10.5} width={xReinfCut - xPly3Cut} height={(reinfOuterHalf - 10.5) * 2} fill="none" stroke={p.inkHeavy} strokeWidth="1.1" />
          </g>
        )}

        {spec.hasHelix && (
          <g>
            <rect
              x={xCoverCut}
              y={cy - reinfOuterHalf}
              width={xReinfCut - xCoverCut}
              height={reinfOuterHalf * 2}
              fill={`url(#isoBraid-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.2"
            />
            {/* Steel vacuum helix wire cross-sections along top & bottom wall cut faces */}
            {[258, 294, 330, 366].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy={cy - reinfOuterHalf + 6} r="4.2" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
                <circle cx={cx + 18} cy={cy + reinfOuterHalf - 6} r="4.2" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
              </g>
            ))}
            {/* Thin helical pitch guideline connecting top & bottom wire crests */}
            {[258, 294, 330, 366].map((cx) => (
              <line
                key={`hl-${cx}`}
                x1={cx}
                y1={cy - reinfOuterHalf + 10}
                x2={cx + 18}
                y2={cy + reinfOuterHalf - 10}
                stroke={p.inkThin}
                strokeWidth="0.65"
                strokeDasharray="3 2"
              />
            ))}
          </g>
        )}

        {/* SECTION 3: INNER ELASTOMERIC TUBE (stepped cut with hatched cross-section wall) */}
        <rect
          x={xReinfCut}
          y={cy - tubeOuterHalf}
          width={xTubeCut - xReinfCut}
          height={tubeOuterHalf * 2}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.45"
        />
        {/* Top & bottom tube wall cut faces hatched opposite to cover */}
        <rect
          x={xReinfCut}
          y={cy - tubeOuterHalf}
          width={xTubeCut - xReinfCut}
          height={tubeOuterHalf - boreHalf}
          fill={`url(#isoHatchTight-${uid})`}
          stroke={p.inkMid}
          strokeWidth="0.7"
        />
        <rect
          x={xReinfCut}
          y={cy + boreHalf}
          width={xTubeCut - xReinfCut}
          height={tubeOuterHalf - boreHalf}
          fill={`url(#isoHatchTight-${uid})`}
          stroke={p.inkMid}
          strokeWidth="0.7"
        />

        {/* SECTION 4: UNHATCHED FLUID BORE + ELLIPTICAL HOSE END FACE */}
        <rect
          x={xTubeCut}
          y={cy - boreHalf}
          width={xEnd - xTubeCut}
          height={boreHalf * 2}
          fill={p.boreFill}
          stroke={p.inkHeavy}
          strokeWidth="1.35"
        />
        {/* Elliptical hose end view showing concentric tube & bore */}
        <ellipse cx={xEnd} cy={cy} rx="11" ry={tubeOuterHalf} fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
        <ellipse cx={xEnd} cy={cy} rx="7.2" ry={boreHalf} fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.3" />

        {/* Subtle flow direction arrow inside bore */}
        <line
          x1={xTubeCut + 6}
          y1={cy}
          x2={xEnd - 12}
          y2={cy}
          stroke={p.inkHeavy}
          strokeWidth="0.95"
          markerEnd={`url(#isoArrInkEnd-${uid})`}
        />

        {/* Concentric OD/ID vertical datum tick on right */}
        <line x1={xEnd + 20} y1={cy - boreHalf} x2={xEnd + 20} y2={cy + boreHalf} stroke={p.dimInk} strokeWidth="0.85" markerStart={`url(#isoArrStart-${uid})`} markerEnd={`url(#isoArrEnd-${uid})`} />
        <line x1={xEnd + 10} y1={cy - boreHalf} x2={xEnd + 26} y2={cy - boreHalf} stroke={p.inkThin} strokeWidth="0.6" />
        <line x1={xEnd + 10} y1={cy + boreHalf} x2={xEnd + 26} y2={cy + boreHalf} stroke={p.inkThin} strokeWidth="0.6" />
        <text x={xEnd + 30} y={cy - 4} fill={p.dimInk} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
          Ø ID
        </text>
        <text x={xEnd + 30} y={cy + 12} fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
          (-XX)
        </text>

        {/* Left OD vertical dimension indicator */}
        <line x1="40" y1={cy - coverHalf} x2="40" y2={cy + coverHalf} stroke={p.inkHeavy} strokeWidth="0.85" markerStart={`url(#isoArrInkStart-${uid})`} markerEnd={`url(#isoArrInkEnd-${uid})`} />
        <line x1="34" y1={cy - coverHalf} x2={xStart - 2} y2={cy - coverHalf} stroke={p.inkThin} strokeWidth="0.6" />
        <line x1="34" y1={cy + coverHalf} x2={xStart - 2} y2={cy + coverHalf} stroke={p.inkThin} strokeWidth="0.6" />

        {/* ISO ANGLED LEADER CALLOUTS WITH LANDING SHELVES */}
        {/* 1. Outer cover */}
        <polyline
          points={`136,${cy - coverHalf + 4} 118,40 42,40`}
          fill="none"
          stroke={p.inkHeavy}
          strokeWidth="0.8"
          markerStart={`url(#isoLeaderDot-${uid})`}
        />
        <text x="42" y="34" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
          1. {spec.coverLabel}
        </text>

        {/* 2. Reinforcement */}
        <polyline
          points={`332,${cy + reinfOuterHalf - 4} 316,188 180,188`}
          fill="none"
          stroke={p.inkHeavy}
          strokeWidth="0.8"
          markerStart={`url(#isoLeaderDot-${uid})`}
        />
        <text x="180" y="206" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
          2. {spec.reinforcementLabel}
        </text>

        {/* 3. Inner tube */}
        <polyline
          points={`470,${cy - tubeOuterHalf + 4} 452,40 622,40`}
          fill="none"
          stroke={p.inkHeavy}
          strokeWidth="0.8"
          markerStart={`url(#isoLeaderDot-${uid})`}
        />
        <text x="454" y="34" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
          3. {spec.tubeLabel}
        </text>
      </svg>
    </div>
  );
};
