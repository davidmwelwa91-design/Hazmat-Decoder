import React from 'react';
import { AlertCircle, RotateCw } from 'lucide-react';

interface ClockingAngleDialProps {
  angleDeg: number;
  onChange: (angle: number) => void;
  endAGeometry: string;
  endBGeometry: string;
}

const COMMON_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export const ClockingAngleDial: React.FC<ClockingAngleDialProps> = ({
  angleDeg,
  onChange,
  endAGeometry,
  endBGeometry,
}) => {
  const isDualElbow = endAGeometry !== 'Straight' && endBGeometry !== 'Straight';

  // Math for SVG dial hands
  const radius = 54;
  const centerX = 80;
  const centerY = 80;

  // Far fitting (End B) rotated by angleDeg (0° is 12 o'clock, clockwise)
  const radB = ((angleDeg - 90) * Math.PI) / 180;
  const xB = centerX + radius * Math.cos(radB);
  const yB = centerY + radius * Math.sin(radB);

  // Near fitting (End A) fixed at 12 o'clock (0°)
  const xA = centerX;
  const yA = centerY - radius;

  return (
    <div className="bg-[#0E131E] border border-[#232B3D] rounded-lg p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RotateCw className="w-4 h-4 text-blue-400" />
          <h4 className="text-xs font-semibold text-white uppercase tracking-wider font-mono">
            Elbow Orientation / Phase Clocking Angle
          </h4>
        </div>
        <span className="text-xs font-mono font-bold text-blue-300 bg-blue-950/70 border border-blue-700/50 px-2.5 py-0.5 rounded">
          {angleDeg}° CLOCKWISE
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        {/* SVG Dial */}
        <div className="relative shrink-0">
          <svg viewBox="0 0 160 160" className="w-36 h-36 bg-[#080B10] rounded-full border border-[#232B3D]">
            {/* Degree ticks */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const tickRad = ((deg - 90) * Math.PI) / 180;
              const x1 = centerX + (radius - 6) * Math.cos(tickRad);
              const y1 = centerY + (radius - 6) * Math.sin(tickRad);
              const x2 = centerX + radius * Math.cos(tickRad);
              const y2 = centerY + radius * Math.sin(tickRad);
              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={deg === 0 ? '#60A5FA' : '#475569'}
                  strokeWidth={deg % 90 === 0 ? 2 : 1}
                />
              );
            })}

            {/* Dial circle */}
            <circle cx={centerX} cy={centerY} r={radius} fill="none" stroke="#1E273A" strokeWidth="1.5" />

            {/* Hose Bore Cross Section (Center) */}
            <circle cx={centerX} cy={centerY} r="18" fill="#151C2B" stroke="#3B82F6" strokeWidth="2" />
            <circle cx={centerX} cy={centerY} r="10" fill="#0C1018" stroke="#1D2638" strokeWidth="1" />
            <text x={centerX} y={centerY + 3} textAnchor="middle" fill="#64748B" fontSize="8" fontFamily="monospace">
              HOSE
            </text>

            {/* End A Near Pointer (Fixed at 0° / 12 o'clock - Gold) */}
            <line x1={centerX} y1={centerY} x2={xA} y2={yA} stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
            <circle cx={xA} cy={yA} r="5" fill="#F59E0B" />
            <text x={centerX} y="15" textAnchor="middle" fill="#FBBF24" fontSize="9" fontWeight="700" fontFamily="monospace">
              NEAR (0°)
            </text>

            {/* End B Far Pointer (Rotated by angleDeg - Cyan) */}
            <line x1={centerX} y1={centerY} x2={xB} y2={yB} stroke="#06B6D4" strokeWidth="3" strokeLinecap="round" />
            <circle cx={xB} cy={yB} r="5" fill="#06B6D4" />

            {/* Sweep arc from 0 to angleDeg */}
            {angleDeg > 0 && angleDeg < 360 && (
              <path
                d={`M ${xA} ${yA} A ${radius} ${radius} 0 ${angleDeg > 180 ? 1 : 0} 1 ${xB} ${yB}`}
                fill="none"
                stroke="#06B6D4"
                strokeWidth="1.5"
                strokeDasharray="3 3"
                opacity="0.8"
              />
            )}
          </svg>
        </div>

        {/* Controls and Instructions */}
        <div className="flex-1 space-y-2.5 w-full">
          <div>
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1">
              <span>Slider Adjust (0° to 360°):</span>
              <span className="text-white font-bold">{angleDeg}°</span>
            </div>
            <input
              type="range"
              min="0"
              max="355"
              step="5"
              value={angleDeg}
              onChange={(e) => onChange(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {COMMON_ANGLES.map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => onChange(deg)}
                className={`px-2 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                  angleDeg === deg
                    ? 'bg-blue-600 text-white font-bold'
                    : 'bg-[#151C2B] text-slate-300 hover:text-white hover:bg-[#1C263B] border border-[#232B3D]'
                }`}
              >
                {deg}° {deg === 0 ? '(In-line)' : deg === 180 ? '(Opposed)' : ''}
              </button>
            ))}
          </div>

          <div className="p-2.5 bg-[#080B10] border border-[#1E273A] rounded text-[11px] text-slate-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              {isDualElbow ? (
                <span>
                  <strong>Dual Elbow Configuration:</strong> End A ({endAGeometry}) and End B ({endBGeometry}) are clocked at {angleDeg}°.
                  Inspect orientation in the workshop jig before crimping to prevent destructive line twist!
                </span>
              ) : (
                <span>
                  <strong>Single / Straight Configuration:</strong> Straight ends can rotate freely upon connection. Clocking angle becomes active when both ends are angled (45° or 90°).
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
