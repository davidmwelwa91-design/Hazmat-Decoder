import React, { useId, useMemo, useState } from 'react';
import { Maximize2, Moon, Sun } from 'lucide-react';
import {
  ChainJointValidation,
  FittingCombinationSolution,
  FittingComponentItem,
  FittingSideSpec,
  inferFittingComponentSpecs,
} from '../../lib/designer/fittingCombiner';
import { lookupThreadProfile } from '../../data/designerTechnicalDb';
import { ThreadStandardKey } from '../../types/designer';
import {
  CadSheetTheme,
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

export type CombinerDrawingTheme = CadSheetTheme;

interface FittingCombinationSvgProps {
  sideA: FittingSideSpec;
  sideB: FittingSideSpec;
  solution: FittingCombinationSolution;
  joints?: ChainJointValidation[];
  svgRef?: React.RefObject<SVGSVGElement | null>;
}

function shortStd(std: ThreadStandardKey): string {
  switch (std) {
    case 'JIC_37':
      return 'JIC 37°';
    case 'SAE_ORFS':
      return 'ORFS';
    case 'SAE_ORB':
      return 'ORB';
    case 'DIN_24_LIGHT':
      return 'DIN-L';
    case 'DIN_24_HEAVY':
      return 'DIN-S';
    case 'SAE_FLANGE_61':
      return 'C61 FLG';
    case 'SAE_FLANGE_62':
      return 'C62 FLG';
    case 'KOMATSU_30':
      return 'KOM 30°';
    case 'JIS_30_BSPP':
      return 'JIS 30°';
    case 'GREASE_NIPPLE':
      return 'GREASE';
    default:
      return std.replace(/_/g, ' ');
  }
}

function dashHalfH(dash: string): number {
  const n = parseInt((dash || '08').replace(/[^0-9]/g, ''), 10) || 8;
  if (n <= 4) return 11;
  if (n <= 6) return 13;
  if (n <= 8) return 15;
  if (n <= 10) return 17;
  if (n <= 12) return 19;
  if (n <= 16) return 21;
  if (n <= 20) return 23;
  return 25;
}

/**
 * Cross-sectioned hydraulic manifold/port block (Parker/ISO 128 style).
 * Opposing 45° section hatch surrounds unhatched stepped internal port bore.
 */
function ManifoldPortCutaway({
  x,
  cy,
  side,
  spec,
  label,
  uid,
  p,
}: {
  x: number;
  cy: number;
  side: 'left' | 'right';
  spec: FittingSideSpec;
  label: string;
  uid: string;
  p: DraftingPalette;
}) {
  const blockW = 86;
  const blockH = 88;
  const top = cy - blockH / 2;
  const bot = cy + blockH / 2;
  const blockX = side === 'left' ? x : x - blockW;
  const faceX = side === 'left' ? blockX + blockW : blockX;
  const stubDir: 1 | -1 = side === 'left' ? 1 : -1;
  const halfH = Math.min(20, Math.max(12, dashHalfH(spec.dashSize) * 0.86));
  const boreH = halfH * 0.56;
  const stubLen = 28;
  const isInternalPort = spec.gender === 'FEMALE';

  // Left/right stepped bore coordinates inside the hatched block
  const boreStart = side === 'left' ? blockX : blockX + 18;
  const boreEnd = side === 'left' ? blockX + blockW - 18 : blockX + blockW;
  const blockCx = blockX + blockW / 2;

  return (
    <g>
      <g transform={spec.rotated180 ? `rotate(180 ${blockCx} ${cy})` : undefined}>
        {/* Solid cut metal block (outer heavy line + thin 45° ISO hatch) */}
        <rect
          x={blockX}
          y={top}
          width={blockW}
          height={blockH}
          fill={`url(#isoHatchA-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.5"
        />
        {/* Internal unhatched hydraulic passage (knockout) */}
        <rect
          x={blockX + 1}
          y={cy - boreH}
          width={blockW - 2}
          height={boreH * 2}
          fill={p.boreFill}
          stroke={p.inkHeavy}
          strokeWidth="1.1"
        />
        {/* Counterbore / tapped female seat pocket if port is internal */}
        {isInternalPort && (
          <rect
            x={side === 'left' ? faceX - 24 : faceX}
            y={cy - halfH}
            width={24}
            height={halfH * 2}
            fill={p.boreFill}
            stroke={p.inkHeavy}
            strokeWidth="1.2"
          />
        )}
        {/* Machined face spot-face step */}
        <line
          x1={faceX}
          y1={top + 4}
          x2={faceX}
          y2={bot - 4}
          stroke={p.inkHeavy}
          strokeWidth="1.8"
        />
        {/* Internal thread hidden line indication for female ports */}
        {isInternalPort && (
          <SchematicThread
            x={side === 'left' ? faceX - 21 : faceX + 2}
            cy={cy}
            majorHalfH={halfH - 0.5}
            length={19}
            tapered={spec.standard === 'NPT' || spec.standard === 'BSPT'}
            taperDir={side === 'left' ? -1 : 1}
            internal
            p={p}
            uid={uid}
          />
        )}
        {/* Datum centerline across port */}
        <line
          x1={Math.min(boreStart, boreEnd) - 24}
          y1={cy}
          x2={Math.max(boreStart, boreEnd) + 24}
          y2={cy}
          stroke={p.centerline}
          strokeWidth="0.6"
          strokeDasharray="12 3 2 3"
        />
        {/* Protruding actual end hardware (male stud, swivel hex, grease nipple, or flange shoulder) */}
        <HydraulicEndFeature
          x={faceX}
          cy={cy}
          dir={stubDir}
          standard={spec.standard}
          gender={spec.gender}
          halfH={halfH}
          len={stubLen}
          uid={uid}
          p={p}
          rotated180={false}
        />
      </g>
      {/* Clean ISO label above block (kept upright outside rotation) */}
      <text
        x={blockX + blockW / 2}
        y={top - 10}
        textAnchor="middle"
        fill={p.inkHeavy}
        fontSize="12"
        fontWeight="700"
        fontFamily='"IBM Plex Mono", monospace'
      >
        {label}
      </text>
      <text
        x={blockX + blockW / 2}
        y={bot + 16}
        textAnchor="middle"
        fill={p.inkMid}
        fontSize="12"
        fontFamily='"IBM Plex Mono", monospace'
      >
        {shortStd(spec.standard)} -{spec.dashSize}
      </text>
      <text
        x={blockX + blockW / 2}
        y={bot + 31}
        textAnchor="middle"
        fill={p.inkMuted}
        fontSize="12"
        fontFamily='"IBM Plex Mono", monospace'
      >
        {(spec.gender === 'FLANGE_HEAD' ? 'FLANGE' : spec.gender) + (spec.rotated180 ? ' · 180°' : '')}
      </text>
    </g>
  );
}

/**
 * True mechanical orthographic side elevation of a single hydraulic fitting.
 * Matches Parker/Eaton/Gates engineering catalogue sketches.
 */
function EngineeringFittingSketch({
  comp,
  specA,
  specB,
  cx,
  cy,
  slotW,
  uid,
  p,
  rotated180 = false,
}: {
  comp: FittingComponentItem;
  specA: FittingSideSpec;
  specB: FittingSideSpec;
  cx: number;
  cy: number;
  slotW: number;
  uid: string;
  p: DraftingPalette;
  rotated180?: boolean;
}) {
  const hA = Math.min(18, Math.max(11, dashHalfH(specA.dashSize) * 0.8));
  const hB = Math.min(18, Math.max(11, dashHalfH(specB.dashSize) * 0.8));
  const hexH = Math.max(hA, hB) * 2 + 16;
  const hexW = 24;
  const halfSlot = slotW / 2;
  const leftEndLen = Math.max(24, halfSlot - hexW / 2 - 4);
  const rightEndLen = Math.max(24, halfSlot - hexW / 2 - 4);
  const geo = comp.geometry || 'Straight';
  const rotTransform = rotated180 ? `rotate(180 ${cx} ${cy})` : undefined;

  // Split Flange Half Kit (half-sectioned ISO 6162 clamp + cap screws)
  if (comp.role === 'FLANGE_KIT') {
    const is62 = specA.standard === 'SAE_FLANGE_62';
    const clampW = 54;
    const clampH = is62 ? 15 : 12;
    return (
      <g transform={rotTransform}>
        {/* Top & bottom hatched split flange clamp halves */}
        <rect
          x={cx - clampW / 2}
          y={cy - 34}
          width={clampW}
          height={clampH}
          fill={`url(#isoHatchB-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.4"
        />
        <rect
          x={cx - clampW / 2}
          y={cy + 34 - clampH}
          width={clampW}
          height={clampH}
          fill={`url(#isoHatchB-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.4"
        />
        {/* Internal flange shoulder mating body */}
        <rect
          x={cx - 14}
          y={cy - 20}
          width={28}
          height={40}
          fill={`url(#isoCyl-${uid})`}
          stroke={p.inkHeavy}
          strokeWidth="1.45"
        />
        {/* Hidden bore lines */}
        <line x1={cx - 14} y1={cy - 10} x2={cx + 14} y2={cy - 10} stroke={p.inkThin} strokeWidth="0.65" strokeDasharray="3.5 2" />
        <line x1={cx - 14} y1={cy + 10} x2={cx + 14} y2={cy + 10} stroke={p.inkThin} strokeWidth="0.65" strokeDasharray="3.5 2" />
        {/* Socket-head cap screws (bolt axis centerlines) */}
        {[-16, 16].map((dx) => (
          <g key={dx}>
            <line x1={cx + dx} y1={cy - 44} x2={cx + dx} y2={cy + 44} stroke={p.centerline} strokeWidth="0.55" strokeDasharray="6 2 1.5 2" />
            <rect x={cx + dx - 4} y={cy - 41} width="8" height="7" fill={p.partFill} stroke={p.inkHeavy} strokeWidth="1.15" />
            <rect x={cx + dx - 4} y={cy + 34} width="8" height="7" fill={p.partFill} stroke={p.inkHeavy} strokeWidth="1.15" />
          </g>
        ))}
        {/* Face O-ring groove marks */}
        <rect x={cx - 15} y={cy - 15} width="2.2" height="3" fill={p.sealInk} />
        <rect x={cx - 15} y={cy + 12} width="2.2" height="3" fill={p.sealInk} />
        <rect x={cx + 12.8} y={cy - 15} width="2.2" height="3" fill={p.sealInk} />
        <rect x={cx + 12.8} y={cy + 12} width="2.2" height="3" fill={p.sealInk} />
      </g>
    );
  }

  // Forged / Swept 90° or 45° Elbow
  if (geo === '90°' || geo === '45°') {
    const is90 = geo === '90°';
    const bore = Math.max(8, Math.min(13, hA * 0.65));
    const tubeH = Math.max(12, Math.min(17, hA * 0.92));

    if (is90) {
      const turnR = 16;
      const bodyTop = cy - tubeH;
      const dropX = cx + 10;
      const dropBot = cy + 40;
      const rotDropX = 2 * cx - dropX;
      return (
        <g>
          <g transform={rotTransform}>
            {/* Left end connection into elbow forging */}
            <HydraulicEndFeature
              x={cx - 18}
              cy={cy}
              dir={-1}
              standard={specA.standard}
              gender={specA.gender}
              halfH={hA}
              len={Math.max(22, halfSlot - 22)}
              uid={uid}
              p={p}
              rotated180={false}
            />
            {/* Smooth forged/swept 90° elbow body */}
            <path
              d={`M ${cx - 18} ${bodyTop} L ${dropX - 4} ${bodyTop} A ${turnR + tubeH} ${turnR + tubeH} 0 0 1 ${dropX + tubeH} ${cy + 8} L ${dropX + tubeH} ${dropBot} L ${dropX - tubeH} ${dropBot} L ${dropX - tubeH} ${cy + tubeH} A ${turnR - tubeH + 6} ${turnR - tubeH + 6} 0 0 0 ${dropX - 8} ${cy + tubeH} L ${cx - 18} ${cy + tubeH} Z`}
              fill={`url(#isoCyl-${uid})`}
              stroke={p.inkHeavy}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Hidden internal bore lines */}
            <path
              d={`M ${cx - 18} ${cy - bore} L ${dropX - 6} ${cy - bore} A ${turnR} ${turnR} 0 0 1 ${dropX + bore} ${cy + 10} L ${dropX + bore} ${dropBot}`}
              fill="none"
              stroke={p.inkThin}
              strokeWidth="0.65"
              strokeDasharray="3.5 2"
            />
            {/* Bend centerline */}
            <path
              d={`M ${cx - 24} ${cy} L ${dropX - 6} ${cy} A 10 10 0 0 1 ${dropX} ${cy + 10} L ${dropX} ${dropBot + 16}`}
              fill="none"
              stroke={p.centerline}
              strokeWidth="0.65"
              strokeDasharray="10 2.5 2 2.5"
            />
            {/* Vertical elbow outlet hex nut */}
            <OrthoHex x={dropX - tubeH - 4} cy={dropBot + 8} w={(tubeH + 4) * 2} h={16} uid={uid} p={p} vertical />
            {/* Forged wrench pad hex on horizontal leg */}
            <OrthoHex x={cx - 18} cy={cy} w={16} h={hexH - 4} uid={uid} p={p} />
            {/* Dashed axis bridge to right-hand engagement marker */}
            <line x1={dropX + tubeH + 2} y1={cy} x2={cx + halfSlot - 28} y2={cy} stroke={p.centerline} strokeWidth="0.7" strokeDasharray="3 3" />
            <HydraulicEndFeature
              x={cx + halfSlot - 28}
              cy={cy}
              dir={1}
              standard={specB.standard}
              gender={specB.gender}
              halfH={hB}
              len={24}
              uid={uid}
              p={p}
              rotated180={false}
            />
          </g>
          {/* Thin leader indicating angle (always upright outside rotation) */}
          {!rotated180 ? (
            <g>
              <line x1={dropX + 6} y1={bodyTop + 2} x2={dropX + 20} y2={bodyTop - 10} stroke={p.inkMid} strokeWidth="0.7" />
              <line x1={dropX + 20} y1={bodyTop - 10} x2={dropX + 44} y2={bodyTop - 10} stroke={p.inkMid} strokeWidth="0.7" />
              <text x={dropX + 22} y={bodyTop - 14} fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                90°
              </text>
            </g>
          ) : (
            <g>
              <line x1={rotDropX - 6} y1={cy + tubeH - 2} x2={rotDropX - 20} y2={cy + tubeH + 12} stroke={p.inkMid} strokeWidth="0.7" />
              <line x1={rotDropX - 20} y1={cy + tubeH + 12} x2={rotDropX - 46} y2={cy + tubeH + 12} stroke={p.inkMid} strokeWidth="0.7" />
              <text x={rotDropX - 44} y={cy + tubeH + 8} fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
                90°
              </text>
            </g>
          )}
        </g>
      );
    }

    // 45° swept elbow
    return (
      <g>
        <g transform={rotTransform}>
          <HydraulicEndFeature
            x={cx - 18}
            cy={cy}
            dir={-1}
            standard={specA.standard}
            gender={specA.gender}
            halfH={hA}
            len={Math.max(22, halfSlot - 22)}
            uid={uid}
            p={p}
            rotated180={false}
          />
          <path
            d={`M ${cx - 18} ${cy - tubeH} L ${cx + 2} ${cy - tubeH} Q ${cx + 14} ${cy - tubeH} ${cx + 22} ${cy - 4} L ${cx + 38} ${cy + 14} L ${cx + 22} ${cy + 30} L ${cx + 6} ${cy + 12} Q ${cx + 2} ${cy + tubeH} ${cx - 2} ${cy + tubeH} L ${cx - 18} ${cy + tubeH} Z`}
            fill={`url(#isoCyl-${uid})`}
            stroke={p.inkHeavy}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d={`M ${cx - 22} ${cy} L ${cx + 4} ${cy} L ${cx + 31} ${cy + 24}`}
            fill="none"
            stroke={p.centerline}
            strokeWidth="0.65"
            strokeDasharray="10 2.5 2 2.5"
          />
          <OrthoHex x={cx - 18} cy={cy} w={16} h={hexH - 4} uid={uid} p={p} />
          <line x1={cx + 28} y1={cy} x2={cx + halfSlot - 28} y2={cy} stroke={p.centerline} strokeWidth="0.7" strokeDasharray="3 3" />
          <HydraulicEndFeature
            x={cx + halfSlot - 28}
            cy={cy}
            dir={1}
            standard={specB.standard}
            gender={specB.gender}
            halfH={hB}
            len={24}
            uid={uid}
            p={p}
            rotated180={false}
          />
        </g>
        {!rotated180 ? (
          <g>
            <line x1={cx + 18} y1={cy - 8} x2={cx + 32} y2={cy - 20} stroke={p.inkMid} strokeWidth="0.7" />
            <line x1={cx + 32} y1={cy - 20} x2={cx + 56} y2={cy - 20} stroke={p.inkMid} strokeWidth="0.7" />
            <text x={cx + 34} y={cy - 24} fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              45°
            </text>
          </g>
        ) : (
          <g>
            <line x1={cx - 18} y1={cy + 8} x2={cx - 32} y2={cy + 22} stroke={p.inkMid} strokeWidth="0.7" />
            <line x1={cx - 32} y1={cy + 22} x2={cx - 56} y2={cy + 22} stroke={p.inkMid} strokeWidth="0.7" />
            <text x={cx - 54} y={cy + 18} fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              45°
            </text>
          </g>
        )}
      </g>
    );
  }

  // Standard inline fitting: Straight Adapter, Reducer, Jump-Size, Hex Nipple, Swivel Union, Bulkhead
  return (
    <g transform={rotTransform}>
      {/* Left End Connection */}
      <HydraulicEndFeature
        x={cx - hexW / 2}
        cy={cy}
        dir={-1}
        standard={specA.standard}
        gender={specA.gender}
        halfH={hA}
        len={leftEndLen}
        uid={uid}
        p={p}
        rotated180={false}
      />
      {/* Right End Connection */}
      <HydraulicEndFeature
        x={cx + hexW / 2}
        cy={cy}
        dir={1}
        standard={specB.standard}
        gender={specB.gender}
        halfH={hB}
        len={rightEndLen}
        uid={uid}
        p={p}
        rotated180={false}
      />
      {/* Tapered transition shoulder if reducer / jump size */}
      {Math.abs(hA - hB) >= 2 && (
        <polygon
          points={`${cx - hexW / 2},${cy - hA} ${cx + hexW / 2},${cy - hB} ${cx + hexW / 2},${cy + hB} ${cx - hexW / 2},${cy + hA}`}
          fill="none"
          stroke={p.inkThin}
          strokeWidth="0.65"
          strokeDasharray="3 2"
        />
      )}
      {/* Center True Orthographic 3-Flat Wrench Hex with chamfer arcs */}
      <OrthoHex x={cx - hexW / 2} cy={cy} w={hexW} h={hexH} uid={uid} p={p} />
      {/* Thin internal through-bore hidden lines (ISO 128) */}
      <line
        x1={cx - halfSlot + 8}
        y1={cy - Math.min(hA, hB) * 0.48}
        x2={cx + halfSlot - 8}
        y2={cy - Math.min(hA, hB) * 0.48}
        stroke={p.inkThin}
        strokeWidth="0.6"
        strokeDasharray="3.5 2.2"
      />
      <line
        x1={cx - halfSlot + 8}
        y1={cy + Math.min(hA, hB) * 0.48}
        x2={cx + halfSlot - 8}
        y2={cy + Math.min(hA, hB) * 0.48}
        stroke={p.inkThin}
        strokeWidth="0.6"
        strokeDasharray="3.5 2.2"
      />
      {/* Bulkhead Panel Line & Locknut */}
      {geo === 'Bulkhead' && (
        <g>
          <line x1={cx + 18} y1={cy - 44} x2={cx + 18} y2={cy + 44} stroke={p.inkMid} strokeWidth="2.2" strokeDasharray="6 3" />
          <OrthoHex x={cx + 10} cy={cy} w={10} h={hexH + 4} uid={uid} p={p} />
        </g>
      )}
    </g>
  );
}

export const FittingCombinationSvg: React.FC<FittingCombinationSvgProps> = ({
  sideA,
  sideB,
  solution,
  joints,
  svgRef,
}) => {
  const uid = useId().replace(/:/g, '');
  const [theme, setTheme] = useState<CombinerDrawingTheme>(() =>
    typeof document !== 'undefined' && !document.documentElement.classList.contains('dark')
      ? 'WORKSHOP_LIGHT'
      : 'BLUEPRINT'
  );
  const [zoom, setZoom] = useState<number>(1);

  React.useEffect(() => {
    const onThemeChange = (e: Event) => {
      const next = (e as CustomEvent<'dark' | 'light'>).detail;
      setTheme(next === 'light' ? 'WORKSHOP_LIGHT' : 'BLUEPRINT');
    };
    window.addEventListener('hydraforge-theme-change', onThemeChange);
    return () => window.removeEventListener('hydraforge-theme-change', onThemeChange);
  }, []);

  const p = useMemo(() => getDraftingPalette(theme), [theme]);

  const realParts = useMemo(
    () => solution.components.filter((c) => c.role !== 'DIRECT_MATE'),
    [solution.components]
  );

  // Horizontal CAD sheet layout scaling cleanly for 0, 1, 2, 3, 4, 5, 6+ fittings
  const portW = 86;
  const portStub = 28;
  const fitSlotW = 132;
  const gapW = 36;
  const totalParts = realParts.length;

  const contentW =
    totalParts === 0
      ? portW * 2 + portStub * 2 + 120
      : portW * 2 + portStub * 2 + totalParts * fitSlotW + (totalParts + 1) * gapW;

  const sheetW = Math.max(920, contentW + 132);
  const sheetH = 384;
  const cy = 186;

  const startX = (sheetW - contentW) / 2;
  const sideAX = startX;
  const sideAFaceX = sideAX + portW;
  const sideAStubTipX = sideAFaceX + portStub;
  const sideBRightX = startX + contentW;
  const sideBLeftX = sideBRightX - portW;
  const sideBStubTipX = sideBLeftX - portStub;

  const profA = lookupThreadProfile(sideA.standard, `-${sideA.dashSize.replace(/[^0-9]/g, '')}`);
  const profB = lookupThreadProfile(sideB.standard, `-${sideB.dashSize.replace(/[^0-9]/g, '')}`);
  const inStockCount = realParts.filter((c) => c.inStock).length;

  const verdictColor =
    solution.verdict === 'RED' ? p.err : solution.verdict === 'AMBER' ? p.warn : p.ok;
  const verdictBg =
    solution.verdict === 'RED' ? p.errBg : solution.verdict === 'AMBER' ? p.warnBg : p.okBg;

  const getJointStatus = (idx: number): 'GREEN' | 'AMBER' | 'RED' => {
    if (joints && joints[idx]) return joints[idx].status;
    return solution.verdict;
  };

  return (
    <div className="rounded-md border border-line bg-surface-0 overflow-hidden">
      {/* Minimal CAD Toolbar */}
      <div className="px-3 py-2 border-b border-line bg-surface-1 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono text-text-muted flex flex-wrap items-center gap-2">
          <span className="font-semibold text-text">
            {totalParts === 0 ? 'DIRECT ENGAGEMENT · ISO 128' : `${totalParts}-PIECE ASSEMBLY · ISO 128`}
          </span>
          <span className="tabular-nums">· {solution.leakPointsCount} joint{solution.leakPointsCount === 1 ? '' : 's'}</span>
          <span className="tabular-nums">· {solution.maxPressureBar} bar max</span>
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

      {/* Responsive Sheet */}
      <div className="p-2 sm:p-3 overflow-x-auto bg-surface-0">
        <div
          className="w-full transition-[width] duration-150 ease-out"
          style={zoom > 1 ? { width: `${Math.round(zoom * 100)}%` } : undefined}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${sheetW} ${sheetH}`}
            preserveAspectRatio="xMidYMid meet"
            xmlns="http://www.w3.org/2000/svg"
            data-cad-theme={theme}
            data-cad-bg={p.paper}
            className="w-full max-w-full h-auto block rounded border"
            style={{ backgroundColor: p.paper, borderColor: p.border }}
            role="img"
            aria-label={`ISO engineering drawing of ${totalParts}-fitting chain from ${shortStd(sideA.standard)} -${sideA.dashSize} to ${shortStd(sideB.standard)} -${sideB.dashSize}`}
          >
            <DraftingDefs uid={uid} p={p} />
            <IsoSheetFrame width={sheetW} height={sheetH} p={p} uid={uid} />

            {/* Continuous main datum axis centerline (ISO 128 long-short-long) */}
            <line
              x1="34"
              y1={cy}
              x2={sheetW - 30}
              y2={cy}
              stroke={p.centerline}
              strokeWidth="0.65"
              strokeDasharray="16 3.5 2.5 3.5"
            />

            {/* Top ISO 129 overall span dimension line */}
            <IsoDimensionLine
              x1={sideAFaceX}
              x2={sideBLeftX}
              yDim={50}
              yRef1={cy - 44}
              yRef2={cy - 44}
              label={
                totalParts === 0
                  ? 'DIRECT MATE · 0 ADAPTERS'
                  : `CHAIN SPAN · ${totalParts} PART${totalParts === 1 ? '' : 'S'} · ${solution.leakPointsCount} JOINTS`
              }
              uid={uid}
              p={p}
              color={p.inkHeavy}
              bg={p.paper}
            />

            {/* Cross-Sectioned Side A & Side B Manifold Ports */}
            <ManifoldPortCutaway x={sideAX} cy={cy} side="left" spec={sideA} label="SIDE A" uid={uid} p={p} />
            <ManifoldPortCutaway x={sideBRightX} cy={cy} side="right" spec={sideB} label="SIDE B" uid={uid} p={p} />

            {/* Direct Mate Engagement (0 connecting fittings) */}
            {totalParts === 0 && (() => {
              const jStatus = getJointStatus(0);
              const jCol = jStatus === 'RED' ? p.err : jStatus === 'AMBER' ? p.warn : p.inkHeavy;
              const midX = (sideAStubTipX + sideBStubTipX) / 2;
              return (
                <g>
                  <line x1={sideAStubTipX} y1={cy} x2={sideBStubTipX} y2={cy} stroke={jCol} strokeWidth="1" strokeDasharray="4 3" />
                  <line x1={midX} y1={cy - 22} x2={midX} y2={cy + 36} stroke={jCol} strokeWidth="0.9" strokeDasharray="2 2" />
                  <text
                    x={midX}
                    y={cy + 52}
                    textAnchor="middle"
                    fill={jCol}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    {jStatus === 'RED' ? 'J1 · MISMATCH' : 'J1 · DIRECT MATE'}
                  </text>
                </g>
              );
            })()}

            {/* Individual Connecting Fittings (1, 2, 3, 4, 5, 6+ cleanly spaced) */}
            {realParts.map((comp, idx) => {
              const inferred = inferFittingComponentSpecs(comp, sideA, sideB);
              const fitLeft = sideAStubTipX + gapW + idx * (fitSlotW + gapW);
              const fitCx = fitLeft + fitSlotW / 2;
              const jointX = idx === 0 ? sideAStubTipX + gapW / 2 : fitLeft - gapW / 2;
              const jStatus = getJointStatus(idx);
              const jCol = jStatus === 'RED' ? p.err : jStatus === 'AMBER' ? p.warn : p.inkMid;

              // Staggered top leader line landing height for clean separation
              const shelfY = idx % 2 === 0 ? 84 : 106;

              // Propagate Side A / Side B whole-side 180° rotation onto its linked fittings
              const ownRotated = Boolean(comp.sideASpec?.rotated180 || comp.sideBSpec?.rotated180);
              const sideLinkedRotated =
                totalParts === 1
                  ? Boolean(sideA.rotated180) || Boolean(sideB.rotated180)
                  : idx < Math.floor(totalParts / 2)
                    ? Boolean(sideA.rotated180)
                    : idx >= Math.ceil(totalParts / 2)
                      ? Boolean(sideB.rotated180)
                      : Boolean(sideA.rotated180) && Boolean(sideB.rotated180);
              const compRotated180 = ownRotated !== sideLinkedRotated;

              return (
                <g key={comp.id}>
                  {/* Joint J(i+1) engagement datum tick below centerline */}
                  <line x1={jointX - gapW / 2 + 2} y1={cy} x2={jointX + gapW / 2 - 2} y2={cy} stroke={jCol} strokeWidth="0.9" strokeDasharray="3 2.5" />
                  <line x1={jointX} y1={cy + 28} x2={jointX} y2={cy + 56} stroke={jCol} strokeWidth="0.85" />
                  <polygon points={`${jointX - 3},${cy + 33} ${jointX},${cy + 26} ${jointX + 3},${cy + 33}`} fill={jCol} />
                  <text
                    x={jointX}
                    y={cy + 70}
                    textAnchor="middle"
                    fill={jCol}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    {jStatus === 'RED' ? `J${idx + 1}!` : `J${idx + 1}`}
                  </text>

                  {/* Actual Mechanical Orthographic Sketch */}
                  <EngineeringFittingSketch
                    comp={comp}
                    specA={inferred.sideASpec}
                    specB={inferred.sideBSpec}
                    cx={fitCx}
                    cy={cy}
                    slotW={fitSlotW - 4}
                    uid={uid}
                    p={p}
                    rotated180={compRotated180}
                  />

                  {/* Crisp Angled ISO Leader Line + Item Callout Shelf */}
                  <line
                    x1={fitCx - 6}
                    y1={cy - 22}
                    x2={fitCx + 6}
                    y2={shelfY}
                    stroke={p.inkMid}
                    strokeWidth="0.7"
                    markerStart={`url(#isoLeaderDot-${uid})`}
                  />
                  <line x1={fitCx + 6} y1={shelfY} x2={fitCx + 52} y2={shelfY} stroke={p.inkMid} strokeWidth="0.7" />
                  <circle cx={fitCx - 4} cy={shelfY} r="9.5" fill={p.paper} stroke={p.inkHeavy} strokeWidth="1" />
                  <text
                    x={fitCx - 4}
                    y={shelfY + 4}
                    textAnchor="middle"
                    fill={p.inkHeavy}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    {idx + 1}
                  </text>
                  <text
                    x={fitCx + 9}
                    y={shelfY - 4}
                    fill={p.inkHeavy}
                    fontSize="12"
                    fontWeight="600"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    {comp.partNumber.slice(0, 12)}
                  </text>

                  {/* Compact Bottom Spec Legend (unboxed technical notes) */}
                  <text
                    x={fitCx}
                    y={268}
                    textAnchor="middle"
                    fill={p.inkMid}
                    fontSize="12"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    -{inferred.sideASpec.dashSize}{inferred.sideASpec.gender === 'FEMALE' ? 'F' : inferred.sideASpec.gender === 'MALE' ? 'M' : ''}×-{inferred.sideBSpec.dashSize}{inferred.sideBSpec.gender === 'FEMALE' ? 'F' : inferred.sideBSpec.gender === 'MALE' ? 'M' : ''}
                  </text>
                  <text
                    x={fitCx}
                    y={284}
                    textAnchor="middle"
                    fill={comp.inStock ? p.ok : p.warn}
                    fontSize="12"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    {comp.ratedPressureBar} BAR · {comp.inStock ? 'STK' : 'EXT'}
                  </text>
                </g>
              );
            })}

            {/* Final Joint J(N+1) datum tick */}
            {totalParts > 0 && (() => {
              const lastIdx = totalParts;
              const jX = sideBStubTipX - gapW / 2;
              const jStatus = getJointStatus(lastIdx);
              const jCol = jStatus === 'RED' ? p.err : jStatus === 'AMBER' ? p.warn : p.inkMid;
              return (
                <g>
                  <line x1={jX - gapW / 2 + 2} y1={cy} x2={jX + gapW / 2 - 2} y2={cy} stroke={jCol} strokeWidth="0.9" strokeDasharray="3 2.5" />
                  <line x1={jX} y1={cy + 28} x2={jX} y2={cy + 56} stroke={jCol} strokeWidth="0.85" />
                  <polygon points={`${jX - 3},${cy + 33} ${jX},${cy + 26} ${jX + 3},${cy + 33}`} fill={jCol} />
                  <text
                    x={jX}
                    y={cy + 70}
                    textAnchor="middle"
                    fill={jCol}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily='"IBM Plex Mono", monospace'
                  >
                    {jStatus === 'RED' ? `J${lastIdx + 1}!` : `J${lastIdx + 1}`}
                  </text>
                </g>
              );
            })()}

            {/* Authentic ISO 7200 Title Block (bottom edge, monochrome ruled grid) */}
            <rect x="20" y="302" width={sheetW - 34} height="72" fill={p.paperTint} stroke={p.border} strokeWidth="1.4" />
            <line x1="20" y1="336" x2={sheetW - 14 - 190} y2="336" stroke={p.border} strokeWidth="0.8" />
            <line x1="305" y1="302" x2="305" y2="374" stroke={p.border} strokeWidth="0.8" />
            <line x1="515" y1="302" x2="515" y2="374" stroke={p.border} strokeWidth="0.8" />
            <line x1="650" y1="302" x2="650" y2="374" stroke={p.border} strokeWidth="0.8" />
            <line x1={sheetW - 14 - 190} y1="302" x2={sheetW - 14 - 190} y2="374" stroke={p.border} strokeWidth="1.2" />

            <text x="30" y="323" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              TITLE · FITTING COMBINATION
            </text>
            <text x="30" y="359" fill={p.inkHeavy} fontSize="12" fontWeight="700" fontFamily='"IBM Plex Mono", monospace'>
              {shortStd(sideA.standard)} -{sideA.dashSize} → {shortStd(sideB.standard)} -{sideB.dashSize}
            </text>

            <text x="315" y="323" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              THREADS (A / B)
            </text>
            <text x="315" y="359" fill={p.inkMid} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              {(profA?.threadDesignation || `-${sideA.dashSize}`).split(' ')[0]} / {(profB?.threadDesignation || `-${sideB.dashSize}`).split(' ')[0]}
            </text>

            <text x="525" y="323" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              PROJECTION
            </text>
            <ThirdAngleProjectionSymbol x={534} y={343} p={p} />

            <text x="660" y="323" fill={p.inkMuted} fontSize="12" fontFamily='"IBM Plex Mono", monospace'>
              STOCK / WP
            </text>
            <text x="660" y="359" fill={p.inkHeavy} fontSize="12" fontWeight="600" fontFamily='"IBM Plex Mono", monospace'>
              {totalParts === 0 ? 'DIRECT' : `${inStockCount}/${totalParts}`} · {solution.maxPressureBar} BAR
            </text>

            {/* Right Review Status Cell */}
            <rect x={sheetW - 14 - 189} y="303" width="188" height="70" fill={verdictBg} />
            <text
              x={sheetW - 14 - 95}
              y="331"
              textAnchor="middle"
              fill={verdictColor}
              fontSize="12"
              fontWeight="700"
              fontFamily='"IBM Plex Mono", monospace'
            >
              STATUS: {solution.verdict}
            </text>
            <text
              x={sheetW - 14 - 95}
              y="357"
              textAnchor="middle"
              fill={p.inkMid}
              fontSize="12"
              fontFamily='"IBM Plex Mono", monospace'
            >
              ISO 128 · NTS · {solution.leakPointsCount} JTS
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};
