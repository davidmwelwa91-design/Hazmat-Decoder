import React, { useEffect, useId, useMemo, useState } from 'react';
import { Maximize2, Moon, Sun } from 'lucide-react';
import { HoseTypeGuide } from '../types/fitting';
import {
  CadSheetTheme,
  CylindricalBreakPair,
  DraftingDefs,
  IsoDimensionLine,
  IsoSheetFrame,
  ThirdAngleProjectionSymbol,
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

function truncateLabel(value: string, maxLen: number): string {
  const clean = value.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export const HoseConstructionSvg: React.FC<HoseConstructionSvgProps> = ({ hose }) => {
  const uid = useId().replace(/:/g, '');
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
  const spec = VARIANT_LAYERS[hose.diagramVariant];

  // Unified ISO 128 sheet matching Workbench dimensions
  const sheetW = 920;
  const sheetH = 408;
  const titleBlockY = sheetH - 82; // 326
  const cy = 186;

  // Longitudinal cutaway geometry
  const coverHalf = 52;
  const reinfOuterHalf = 42;
  const reinfInnerHalf = spec.plyMode === 'spiral_6' ? 25 : spec.plyMode === 'spiral_4' ? 28 : 31;
  const tubeOuterHalf = reinfInnerHalf;
  const boreHalf = 20;

  const xStart = 88;
  const xCoverCut = 278;
  const xPly1Cut = spec.plyMode === 'braid_1' ? 420 : 344;
  const xPly2Cut =
    spec.plyMode === 'spiral_6' ? 392 : spec.plyMode === 'spiral_4' ? 402 : 424;
  const xPly3Cut = spec.plyMode === 'spiral_6' ? 434 : spec.plyMode === 'spiral_4' ? 454 : xPly2Cut;
  const xReinfCut = spec.plyMode === 'spiral_6' ? 474 : spec.plyMode === 'spiral_4' ? 492 : 458;
  const xTubeCut = 576;
  const xEnd = 636;

  // True Third-Angle Orthographic End Section View B-B (projected to the right)
  const endCx = 786;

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
    <div className="rounded-md border border-line bg-surface-0 overflow-hidden">
      {/* Workbench-style CAD Toolbar */}
      <div className="px-3 py-2 border-b border-line bg-surface-1 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono text-text-muted flex flex-wrap items-center gap-2">
          <span className="font-semibold text-text">
            {spec.title}
          </span>
          <span className="text-text-muted">· {spec.specCode}</span>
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
            aria-label={`ISO 128 stepped longitudinal cutaway and end section drawing for ${hose.name}`}
          >
            <DraftingDefs uid={uid} p={p} />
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

            <IsoSheetFrame width={sheetW} height={sheetH} p={p} uid={uid} showGrid />

            {/* View headers */}
            <text x="34" y="42" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              STEPPED CUTAWAY · SECTION A-A
            </text>
            <text x={endCx} y="42" textAnchor="middle" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              END SECTION B-B
            </text>
            <line x1="28" y1="50" x2={sheetW - 22} y2="50" stroke={p.border} strokeWidth="0.8" />
            <line x1="692" y1="26" x2="692" y2={titleBlockY - 12} stroke={p.border} strokeWidth="0.8" strokeDasharray="5 4" />

            {/* Shared continuous ISO chain centerline projecting into End View B-B */}
            <line
              x1="34"
              y1={cy}
              x2="866"
              y2={cy}
              stroke={p.centerline}
              strokeWidth="0.65"
              strokeDasharray="16 3.5 2.5 3.5"
            />
            <line
              x1={endCx}
              y1={cy - coverHalf - 34}
              x2={endCx}
              y2={cy + coverHalf + 34}
              stroke={p.centerline}
              strokeWidth="0.65"
              strokeDasharray="16 3.5 2.5 3.5"
            />

            {/* LEFT OD vertical dimension line */}
            <line x1="48" y1={cy - coverHalf} x2="84" y2={cy - coverHalf} stroke={p.inkThin} strokeWidth="0.6" />
            <line x1="48" y1={cy + coverHalf} x2="84" y2={cy + coverHalf} stroke={p.inkThin} strokeWidth="0.6" />
            <line
              x1="56"
              y1={cy - coverHalf + 1}
              x2="56"
              y2={cy + coverHalf - 1}
              stroke={p.inkHeavy}
              strokeWidth="0.85"
              markerStart={`url(#isoArrInkStart-${uid})`}
              markerEnd={`url(#isoArrInkEnd-${uid})`}
            />
            <text
              x="44"
              y={cy + 4}
              textAnchor="end"
              fill={p.inkHeavy}
              fontSize="11"
              fontWeight="600"
              fontFamily='"IBM Plex Mono", monospace'
            >
              OD
            </text>

            {/* SECTION 1: OUTER COVER */}
            <rect
              x={xStart}
              y={cy - coverHalf}
              width={xCoverCut - xStart}
              height={coverHalf * 2}
              fill={`url(#isoCyl-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.5"
            />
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
            <line
              x1={xStart + 42}
              y1={cy - 18}
              x2={xCoverCut - 14}
              y2={cy - 18}
              stroke={p.inkThin}
              strokeWidth="0.55"
              strokeDasharray="8 4"
            />
            <text
              x={xStart + 46}
              y={cy - 24}
              fill={p.inkMuted}
              fontSize="11"
              fontFamily='"IBM Plex Mono", monospace'
              opacity="0.85"
            >
              LAYLINE / {spec.specCode}
            </text>
            <line x1={xCoverCut} y1={cy - coverHalf} x2={xCoverCut} y2={cy + coverHalf} stroke={p.inkHeavy} strokeWidth="1.5" />

            {/* External Spiral Armor / Sleeve Guard */}
            {spec.hasGuard && (
              <g>
                {[116, 152, 188, 224, 254].map((wx) => (
                  <g key={wx}>
                    <path
                      d={`M ${wx} ${cy - coverHalf - 6} L ${wx + 15} ${cy - coverHalf - 6} L ${wx + 21} ${cy + coverHalf + 6} L ${wx + 6} ${cy + coverHalf + 6} Z`}
                      fill={`url(#isoHatchTight-${uid})`}
                      stroke={p.inkHeavy}
                      strokeWidth="1.25"
                    />
                    <line x1={wx + 2} y1={cy - coverHalf - 3} x2={wx + 13} y2={cy - coverHalf - 3} stroke={p.inkThin} strokeWidth="0.6" />
                  </g>
                ))}
              </g>
            )}

            <CylindricalBreakPair x={xStart + 20} cy={cy} halfH={coverHalf} uid={uid} p={p} />

            {/* SECTION 2: REINFORCEMENT PLIES */}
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
                      opacity="0.82"
                    />
                  </>
                )}
              </g>
            )}

            {spec.plyMode === 'braid_2' && (
              <g>
                <rect x={xCoverCut} y={cy - reinfOuterHalf} width={xPly1Cut - xCoverCut} height={reinfOuterHalf * 2} fill={`url(#isoBraid-${uid})`} stroke={p.inkHeavy} strokeWidth="1.25" />
                <rect x={xPly1Cut} y={cy - reinfOuterHalf + 3} width={22} height={(reinfOuterHalf - 3) * 2} fill={`url(#isoRubber-${uid})`} stroke={p.inkMid} strokeWidth="0.9" />
                <rect x={xPly1Cut + 22} y={cy - reinfOuterHalf + 6} width={xReinfCut - (xPly1Cut + 22)} height={(reinfOuterHalf - 6) * 2} fill={`url(#isoBraid-${uid})`} stroke={p.inkHeavy} strokeWidth="1.25" />
              </g>
            )}

            {(spec.plyMode === 'spiral_4' || spec.plyMode === 'spiral_6') && (
              <g>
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
                <rect x={xCoverCut} y={cy - reinfOuterHalf} width={xReinfCut - xCoverCut} height={reinfOuterHalf * 2} fill={`url(#isoBraid-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
                {[306, 344, 382, 420].map((hx) => (
                  <g key={hx}>
                    <circle cx={hx} cy={cy - reinfOuterHalf + 6} r="4.5" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
                    <circle cx={hx + 18} cy={cy + reinfOuterHalf - 6} r="4.5" fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.2" />
                    <line x1={hx} y1={cy - reinfOuterHalf + 10} x2={hx + 18} y2={cy + reinfOuterHalf - 10} stroke={p.inkThin} strokeWidth="0.65" strokeDasharray="3 2" />
                  </g>
                ))}
              </g>
            )}

            {/* SECTION 3: INNER ELASTOMERIC TUBE */}
            <rect
              x={xReinfCut}
              y={cy - tubeOuterHalf}
              width={xTubeCut - xReinfCut}
              height={tubeOuterHalf * 2}
              fill={`url(#isoCyl-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.45"
            />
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

            {/* SECTION 4: UNHATCHED FLUID BORE + FLOW ARROW */}
            <rect
              x={xTubeCut}
              y={cy - boreHalf}
              width={xEnd - xTubeCut}
              height={boreHalf * 2}
              fill={p.boreFill}
              stroke={p.inkHeavy}
              strokeWidth="1.35"
            />
            <ellipse cx={xEnd} cy={cy} rx="10" ry={tubeOuterHalf} fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.4" />
            <ellipse cx={xEnd} cy={cy} rx="6.5" ry={boreHalf} fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.3" />
            <line
              x1={xTubeCut + 8}
              y1={cy}
              x2={xEnd - 12}
              y2={cy}
              stroke={p.inkHeavy}
              strokeWidth="1"
              markerEnd={`url(#isoArrInkEnd-${uid})`}
            />

            {/* RIGHT SIDE: TRUE CONCENTRIC END SECTION B-B */}
            {spec.hasGuard && (
              <circle
                cx={endCx}
                cy={cy}
                r={coverHalf + 7}
                fill="none"
                stroke={p.inkHeavy}
                strokeWidth="2.4"
                strokeDasharray="10 4"
              />
            )}
            <circle cx={endCx} cy={cy} r={coverHalf} fill={`url(#isoRubber-${uid})`} stroke={p.inkHeavy} strokeWidth="1.5" />
            <circle cx={endCx} cy={cy} r={reinfOuterHalf} fill={`url(#isoBraid-${uid})`} stroke={p.inkHeavy} strokeWidth="1.35" />
            {spec.plyMode === 'braid_2' && (
              <circle cx={endCx} cy={cy} r={(reinfOuterHalf + reinfInnerHalf) / 2} fill="none" stroke={p.inkHeavy} strokeWidth="1" strokeDasharray="4 2" />
            )}
            {(spec.plyMode === 'spiral_4' || spec.plyMode === 'spiral_6') && (
              <>
                <circle cx={endCx} cy={cy} r={reinfOuterHalf - 4} fill="none" stroke={p.inkHeavy} strokeWidth="0.9" />
                <circle cx={endCx} cy={cy} r={reinfOuterHalf - 8} fill="none" stroke={p.inkHeavy} strokeWidth="0.9" />
                {spec.plyMode === 'spiral_6' && (
                  <circle cx={endCx} cy={cy} r={reinfOuterHalf - 12} fill="none" stroke={p.inkHeavy} strokeWidth="0.9" />
                )}
              </>
            )}
            {spec.hasHelix && (
              <>
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const rx = endCx + Math.cos(rad) * ((reinfOuterHalf + reinfInnerHalf) / 2);
                  const ry = cy + Math.sin(rad) * ((reinfOuterHalf + reinfInnerHalf) / 2);
                  return (
                    <circle
                      key={deg}
                      cx={rx}
                      cy={ry}
                      r="3"
                      fill={`url(#isoHatchTight-${uid})`}
                      stroke={p.inkHeavy}
                      strokeWidth="0.9"
                    />
                  );
                })}
              </>
            )}
            <circle cx={endCx} cy={cy} r={tubeOuterHalf} fill={`url(#isoHatchTight-${uid})`} stroke={p.inkHeavy} strokeWidth="1.3" />
            <circle cx={endCx} cy={cy} r={boreHalf} fill={p.boreFill} stroke={p.inkHeavy} strokeWidth="1.4" />

            {/* Ø ID dimension line under End View B-B */}
            <IsoDimensionLine
              x1={endCx - boreHalf}
              x2={endCx + boreHalf}
              yDim={cy + coverHalf + 30}
              yRef1={cy + boreHalf}
              label="ØID"
              labelWidth={28}
              uid={uid}
              p={p}
              bg={p.paper}
            />

            {/* BALLOON CALLOUTS (matching Workbench FittingCombinationSvg style) */}
            {/* 1. Outer cover */}
            <line x1="176" y1={cy - coverHalf + 4} x2="156" y2="86" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <line x1="54" y1="86" x2="156" y2="86" stroke={p.inkMid} strokeWidth="0.75" />
            <circle cx="48" cy="86" r="9.5" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1.1" />
            <text x="48" y="90" textAnchor="middle" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>1</text>
            <text x="64" y="81" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {truncateLabel(spec.coverLabel, 28)}
            </text>

            {/* 2. Reinforcement */}
            <line x1="366" y1={cy + reinfOuterHalf - 5} x2="346" y2="286" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <line x1="186" y1="286" x2="346" y2="286" stroke={p.inkMid} strokeWidth="0.75" />
            <circle cx="180" cy="286" r="9.5" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1.1" />
            <text x="180" y="290" textAnchor="middle" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>2</text>
            <text x="196" y="281" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {truncateLabel(spec.reinforcementLabel, 30)}
            </text>

            {/* 3. Inner tube */}
            <line x1="518" y1={cy - tubeOuterHalf + 4} x2="486" y2="86" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <line x1="486" y1="86" x2="668" y2="86" stroke={p.inkMid} strokeWidth="0.75" />
            <circle cx="486" cy="86" r="9.5" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1.1" />
            <text x="486" y="90" textAnchor="middle" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>3</text>
            <text x="502" y="81" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {truncateLabel(spec.tubeLabel, 24)}
            </text>

            {/* 4. Fluid bore */}
            <line x1={xTubeCut + 30} y1={cy + 6} x2="540" y2="286" stroke={p.inkMid} strokeWidth="0.75" markerStart={`url(#isoLeaderDot-${uid})`} />
            <line x1="540" y1="286" x2="668" y2="286" stroke={p.inkMid} strokeWidth="0.75" />
            <circle cx="540" cy="286" r="9.5" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1.1" />
            <text x="540" y="290" textAnchor="middle" fill={p.inkHeavy} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>4</text>
            <text x="556" y="281" fill={p.inkHeavy} fontSize="11" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              Fluid bore (-XX)
            </text>

            {/* Authentic ISO 7200 Title Block */}
            <rect x="20" y={titleBlockY} width={sheetW - 34} height="72" fill={p.paperTint} stroke={p.border} strokeWidth="1.4" />
            <line x1="20" y1={titleBlockY + 34} x2={sheetW - 14 - 190} y2={titleBlockY + 34} stroke={p.border} strokeWidth="0.8" />
            <line x1="315" y1={titleBlockY} x2="315" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
            <line x1="520" y1={titleBlockY} x2="520" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
            <line x1="622" y1={titleBlockY} x2="622" y2={titleBlockY + 72} stroke={p.border} strokeWidth="0.8" />
            <line x1={sheetW - 14 - 190} y1={titleBlockY} x2={sheetW - 14 - 190} y2={titleBlockY + 72} stroke={p.border} strokeWidth="1.2" />

            <text x="30" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              TITLE · HOSE CONSTRUCTION
            </text>
            <text x="30" y={titleBlockY + 57} fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {truncateLabel(hose.name, 31)}
            </text>

            <text x="325" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              STANDARDS
            </text>
            <text x="325" y={titleBlockY + 57} fill={p.inkMid} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              {truncateLabel(hose.standards, 23)}
            </text>

            <text x="530" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              PROJECTION
            </text>
            <ThirdAngleProjectionSymbol x={542} y={titleBlockY + 41} p={p} />

            <text x="632" y={titleBlockY + 21} fill={p.inkMuted} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              SERIES
            </text>
            <text x="632" y={titleBlockY + 57} fill={p.inkHeavy} fontSize="11.5" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {truncateLabel(hose.shortCode, 10)}
            </text>

            <rect x={sheetW - 14 - 189} y={titleBlockY + 1} width="188" height="70" fill={p.okBg} />
            <text x={sheetW - 14 - 95} y={titleBlockY + 29} textAnchor="middle" fill={p.ok} fontSize="11.5" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {spec.specCode}
            </text>
            <text x={sheetW - 14 - 95} y={titleBlockY + 55} textAnchor="middle" fill={p.inkMid} fontSize="11" fontFamily='"IBM Plex Mono", monospace'>
              ISO 128 · NTS · {truncateLabel(hose.category, 12)}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};
