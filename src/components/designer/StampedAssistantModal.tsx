import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Gauge,
  HelpCircle,
  Layers,
  Thermometer,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

interface StampedAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyHoseDash?: (dash: string) => void;
}

type StampedTab = 'S' | 'T' | 'A' | 'M' | 'P' | 'E' | 'D';

export const StampedAssistantModal: React.FC<StampedAssistantModalProps> = ({
  isOpen,
  onClose,
  onApplyHoseDash,
}) => {
  const [activeTab, setActiveTab] = useState<StampedTab>('S');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#0C1018] border border-[#232B3D] w-full max-w-4xl rounded-xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E2638] flex items-center justify-between bg-[#111724]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-950/80 border border-blue-600/50 flex items-center justify-center text-blue-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white tracking-tight">
                S.T.A.M.P.E.D. Hydraulic Engineering Guide
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                The international industry standard protocol for zero-defect hydraulic hose assembly design
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-[#1E2638] rounded-md transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STAMPED Letter Tabs */}
        <div className="grid grid-cols-7 border-b border-[#1E2638] bg-[#0E131E] text-xs font-mono">
          {(
            [
              ['S', 'Size', 'Bore & Dash'],
              ['T', 'Temp', 'Fluid & Ambient'],
              ['A', 'App', 'Bend & Routing'],
              ['M', 'Media', 'Fluid Index'],
              ['P', 'Pressure', 'WP & Spikes'],
              ['E', 'Ends', 'Fittings & Seats'],
              ['D', 'Delivery', 'Cut & Inspection'],
            ] as const
          ).map(([letter, short, desc]) => {
            const isActive = activeTab === letter;
            return (
              <button
                key={letter}
                type="button"
                onClick={() => setActiveTab(letter)}
                className={`py-3 px-1 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 border-b-2 ${
                  isActive
                    ? 'border-blue-500 bg-[#141C2B] text-white font-bold'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#101622]'
                }`}
              >
                <span className={`text-base font-bold ${isActive ? 'text-blue-400' : 'text-slate-300'}`}>
                  {letter}
                </span>
                <span className="text-[11px] leading-tight">{short}</span>
                <span className="text-[9px] text-slate-400 hidden sm:inline leading-none">{desc}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm flex-1">
          {activeTab === 'S' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <Gauge className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Size: Internal Bore Diameter &amp; Flow Velocity</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Hydraulic dash sizes represent sixteenths of an inch (1/16&quot;). An undersized hose causes high
                    fluid velocity, creating extreme turbulent friction, heat buildup, power loss, and pump cavitation.
                    An oversized hose adds unnecessary weight, higher bend radius requirements, and higher cost.
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-mono font-semibold text-blue-300 uppercase tracking-wider mb-2">
                  Dash Size Conversion &amp; Standard Velocity Limits
                </h4>
                <div className="overflow-x-auto border border-[#232B3D] rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#121824] text-slate-300 font-mono">
                      <tr>
                        <th className="px-3 py-2">Dash</th>
                        <th className="px-3 py-2">Fraction</th>
                        <th className="px-3 py-2">Hose ID (mm)</th>
                        <th className="px-3 py-2">Max Pressure Flow (L/min @ 4 m/s)</th>
                        <th className="px-3 py-2">Max Return Flow (L/min @ 2 m/s)</th>
                        <th className="px-3 py-2">Max Suction Flow (L/min @ 1 m/s)</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2536] font-mono">
                      {[
                        ['-04', '1/4"', 6.3, 7.5, 3.7, 1.9],
                        ['-06', '3/8"', 9.5, 17.0, 8.5, 4.3],
                        ['-08', '1/2"', 12.7, 30.4, 15.2, 7.6],
                        ['-10', '5/8"', 15.9, 47.5, 23.8, 11.9],
                        ['-12', '3/4"', 19.0, 68.0, 34.0, 17.0],
                        ['-16', '1"', 25.4, 121.6, 60.8, 30.4],
                        ['-20', '1-1/4"', 31.8, 190.5, 95.3, 47.6],
                        ['-24', '1-1/2"', 38.1, 274.0, 137.0, 68.5],
                        ['-32', '2"', 50.8, 486.0, 243.0, 121.5],
                      ].map(([dash, frac, mm, presFlow, retFlow, sucFlow]) => (
                        <tr key={String(dash)} className="hover:bg-[#121826]">
                          <td className="px-3 py-2 font-bold text-white">{dash}</td>
                          <td className="px-3 py-2 text-blue-300">{frac}</td>
                          <td className="px-3 py-2 text-slate-300">{mm} mm</td>
                          <td className="px-3 py-2 text-emerald-300 tabular-nums">{presFlow} L/min</td>
                          <td className="px-3 py-2 text-amber-300 tabular-nums">{retFlow} L/min</td>
                          <td className="px-3 py-2 text-sky-300 tabular-nums">{sucFlow} L/min</td>
                          <td className="px-3 py-2 text-right">
                            {onApplyHoseDash && (
                              <button
                                type="button"
                                onClick={() => {
                                  onApplyHoseDash(String(dash));
                                  onClose();
                                }}
                                className="px-2 py-0.5 text-[11px] bg-[#1A2334] hover:bg-blue-600 text-slate-200 hover:text-white rounded transition-colors cursor-pointer"
                              >
                                Select {dash}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-3 bg-[#111724] border border-[#232B3D] rounded-lg space-y-1.5 text-xs text-slate-300">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Workshop Velocity Formula
                </div>
                <p className="font-mono text-slate-400">
                  Velocity (m/s) = (Flow in L/min × 21.22) / (Inside Diameter in mm)²
                </p>
                <p>
                  Target velocity: <strong>Pressure lines: 2.0 to 4.5 m/s</strong> ·{' '}
                  <strong>Return lines: 1.5 to 2.5 m/s</strong> ·{' '}
                  <strong>Suction lines: 0.5 to 1.2 m/s</strong> (never starve the pump!).
                </p>
              </div>
            </div>
          )}

          {activeTab === 'T' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <Thermometer className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Temperature: Dual Thermal Envelopes</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    A hydraulic hose experiences two separate temperatures: the <strong>continuous internal fluid temperature</strong>{' '}
                    and the <strong>external ambient environmental temperature</strong> (e.g. proximity to turbochargers, engine exhausts, or frozen copper open pits).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 bg-[#101622] border border-[#222C3F] rounded-lg space-y-2">
                  <h4 className="text-xs font-mono font-semibold text-emerald-300 uppercase">
                    Continuous vs Intermittent Limits
                  </h4>
                  <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
                    <li>
                      <strong>Standard Nitrile (NBR):</strong> -40°C to +100°C (-40°F to +212°F). Intermittent +120°C.
                    </li>
                    <li>
                      <strong>High-Temp Compounds (e.g. Cryoflex / Hi-Temp):</strong> -40°C to +135°C (+275°F).
                    </li>
                    <li>
                      <strong>Extreme Cold (Cryogenic):</strong> -55°C to +100°C (synthetic arctic mining fleets).
                    </li>
                    <li>
                      <strong>Phosphate Ester Fluids:</strong> EPDM tube only; standard nitrile decomposes in minutes!
                    </li>
                  </ul>
                </div>

                <div className="p-3.5 bg-[#101622] border border-[#222C3F] rounded-lg space-y-2">
                  <h4 className="text-xs font-mono font-semibold text-rose-300 uppercase">
                    Thermal Failure Modes to Prevent
                  </h4>
                  <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
                    <li>
                      <strong>Thermal Hardening:</strong> Overheated oil bakes the inner tube, making it hard and brittle like glass. Flexing causes micro-cracks and sudden burst.
                    </li>
                    <li>
                      <strong>Cold Fracture:</strong> Flexing a cold-soaked hose below its minimum temperature shatters the tube inner wall without warning.
                    </li>
                    <li>
                      <strong>Exhaust Radiance:</strong> Hoses within 250mm of an exhaust manifold require silicone-coated fiberglass thermal fire-sleeves.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'A' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <Compass className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Application: Routing, Bending &amp; Mechanical Stress</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Most premature hydraulic hose failures are mechanical, not pressure-related. Twisting a hose by just
                    7° during installation cuts its fatigue lifespan by up to 70%!
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3 bg-[#101622] border border-[#222C3F] rounded-lg space-y-1.5">
                  <div className="text-xs font-bold text-white">
                    Rule 1: Straight Length
                  </div>
                  <p className="text-xs text-slate-300">
                    Always allow at least <strong>1.5 × Hose Outside Diameter</strong> of straight hose immediately exiting the ferrule before any bend begins.
                  </p>
                </div>

                <div className="p-3 bg-[#101622] border border-[#222C3F] rounded-lg space-y-1.5">
                  <div className="text-xs font-bold text-white">
                    Rule 2: Pressure Length Change
                  </div>
                  <p className="text-xs text-slate-300">
                    Under full working pressure, hydraulic hoses change in length by <strong>+2% to -4%</strong>. Always provide slack; never stretch tight between ports.
                  </p>
                </div>

                <div className="p-3 bg-[#101622] border border-[#222C3F] rounded-lg space-y-1.5">
                  <div className="text-xs font-bold text-white">
                    Rule 3: Zero Torsion / Twist
                  </div>
                  <p className="text-xs text-slate-300">
                    Use layline text markings to ensure the hose is installed without twist. Use 45° or 90° elbow adapters instead of forcing tight S-bends.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'M' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <Layers className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Media: Chemical &amp; Fluid Compatibility Matrix</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    The hose tube elastomer, fitting plating (trivalent zinc vs stainless), and O-rings (Nitrile, Viton, EPDM)
                    must be 100% chemically compatible with the conveyed fluid.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#232B3D] rounded-lg">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#121824] text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Fluid Category</th>
                      <th className="px-3 py-2">Common Industry Types</th>
                      <th className="px-3 py-2">Approved Tube Elastomer</th>
                      <th className="px-3 py-2">Recommended O-Ring</th>
                      <th className="px-3 py-2">Standard Hose Examples</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2536] text-slate-300">
                    <tr>
                      <td className="px-3 py-2 font-bold text-white">Mineral Hydraulic Oil</td>
                      <td className="px-3 py-2">ISO VG 32, 46, 68, Tellus, DTE</td>
                      <td className="px-3 py-2 text-emerald-300">Synthetic Nitrile (NBR)</td>
                      <td className="px-3 py-2">Nitrile (NBR) 90 Shore A</td>
                      <td className="px-3 py-2">Tractor, Astro, 100R2, 100R12</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-white">Water-Glycol (HFC)</td>
                      <td className="px-3 py-2">Fire-resistant mining fluids</td>
                      <td className="px-3 py-2 text-emerald-300">NBR or Polychloroprene</td>
                      <td className="px-3 py-2">Nitrile or FKM (Viton)</td>
                      <td className="px-3 py-2">RockMaster, GoldenIso</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-white">Synthetic Esters (HEES)</td>
                      <td className="px-3 py-2">Biodegradable forestry/marine</td>
                      <td className="px-3 py-2 text-amber-300">Specially formulated NBR / FKM</td>
                      <td className="px-3 py-2">FKM (Viton) only</td>
                      <td className="px-3 py-2">ShieldMaster Bio</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-white">Diesel Fuel &amp; Oils</td>
                      <td className="px-3 py-2">Fuel delivery &amp; return</td>
                      <td className="px-3 py-2 text-emerald-300">High-grade Nitrile</td>
                      <td className="px-3 py-2">FKM (Viton) or Viton-A</td>
                      <td className="px-3 py-2">SAE 100R1 / 100R6</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-rose-400">Phosphate Ester</td>
                      <td className="px-3 py-2">Aviation Skydrol, Fyrquel</td>
                      <td className="px-3 py-2 text-rose-300">EPDM / Butyl ONLY</td>
                      <td className="px-3 py-2 text-rose-300">EPDM ONLY (No NBR!)</td>
                      <td className="px-3 py-2">Special Order Aviation</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'P' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <Zap className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Pressure: Dynamic Ratings, Spikes &amp; The Weakest Link</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    A hydraulic hose assembly is an engineered pressure vessel. Operating pressure, surge pressure spikes,
                    burst ratio safety factors, and individual fitting ratings must all be mathematically verified.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 bg-[#101622] border border-[#222C3F] rounded-lg space-y-2">
                  <h4 className="text-xs font-mono font-semibold text-emerald-300 uppercase">
                    The 4:1 Engineering Safety Factor
                  </h4>
                  <p className="text-xs text-slate-300">
                    Industrial hydraulic standards (SAE J517 / ISO 18752) require that a hose burst pressure must be at least{' '}
                    <strong>4 times the continuous working pressure</strong>.
                  </p>
                  <p className="text-xs text-slate-400 font-mono">
                    Example: A 5,000 PSI working pressure hose has a certified minimum burst pressure of 20,000 PSI!
                  </p>
                </div>

                <div className="p-3.5 bg-[#101622] border border-[#222C3F] rounded-lg space-y-2">
                  <h4 className="text-xs font-mono font-semibold text-amber-300 uppercase">
                    The Weakest Link Rule
                  </h4>
                  <p className="text-xs text-slate-300">
                    Even if you select a 6,000 PSI 6-wire spiral hose, if you install a 1,500 PSI low-pressure swivel adapter
                    in the chain, <strong>the maximum working pressure of the completed assembly is strictly 1,500 PSI!</strong>
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'E' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <Wrench className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Ends: Connection Standards &amp; Sealing Geometries</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Never identify a fitting by thread diameter alone. Different international standards share nearly identical
                    diameters but completely incompatible thread angles and sealing seats.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {[
                  {
                    name: 'JIC 37° (SAE J514)',
                    seal: 'Metal-to-metal 37° flare cone',
                    thread: 'UNF / UN parallel thread',
                    danger: 'Do not confuse with SAE 45° flare or metric cones!',
                  },
                  {
                    name: 'SAE ORFS (SAE J1453)',
                    seal: 'Flat face with captive O-ring in male nose',
                    thread: 'UNF parallel thread',
                    danger: 'Superior leak resistance under extreme impulse vibration.',
                  },
                  {
                    name: 'BSPP (ISO 1179 / G)',
                    seal: '60° internal cone or bonded washer',
                    thread: '55° Whitworth parallel thread',
                    danger: 'Never screw into NPT (which has 60° tapered threads)!',
                  },
                  {
                    name: 'NPT / NPTF (ANSI B1.20.1)',
                    seal: '1:16 tapered thread flank deformation',
                    thread: '60° Sellers tapered thread',
                    danger: 'Not recommended above 3000 PSI; prone to overtightening cracks.',
                  },
                  {
                    name: 'Metric DIN 24° (DIN 3861)',
                    seal: '24° internal cone with DKO O-ring nose',
                    thread: 'Metric parallel thread (M)',
                    danger: 'Light (L) and Heavy (S) series use different pitches and tube ODs.',
                  },
                  {
                    name: 'SAE Flange (Code 61 / 62)',
                    seal: 'Captive O-ring against flat face manifold block',
                    thread: 'Threadless 4-bolt split clamp',
                    danger: 'Code 62 (6000 PSI) has thicker flange heads and wider bolt patterns.',
                  },
                ].map((item) => (
                  <div key={item.name} className="p-3 bg-[#101622] border border-[#222C3F] rounded-lg space-y-1 text-xs">
                    <div className="font-bold text-white text-sm">{item.name}</div>
                    <div><span className="text-slate-400 font-mono">Seal:</span> <span className="text-blue-300">{item.seal}</span></div>
                    <div><span className="text-slate-400 font-mono">Thread:</span> <span className="text-slate-300">{item.thread}</span></div>
                    <div className="text-amber-300/90 text-[11px] pt-1 border-t border-[#1D2536]">{item.danger}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'D' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-lg flex items-start gap-3">
                <HelpCircle className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-white">Delivery: Cutting, Crimping &amp; Quality Inspection</h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    The difference between an amateur hose builder and a master hydraulic technician is adherence to exact
                    cut-off factors, insertion depth marking, and two-axis micrometer verification.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-[#101622] border border-[#222C3F] rounded-lg space-y-2">
                  <h4 className="font-mono font-semibold text-emerald-300 uppercase">
                    Hose Cut-Off Factor Math
                  </h4>
                  <p className="text-slate-300 leading-relaxed">
                    Overall Assembly Length (OAL) is measured from the sealing surface of End A to the sealing surface of End B.
                  </p>
                  <div className="p-2.5 bg-[#090D14] border border-[#1E2638] rounded font-mono text-blue-300 text-xs">
                    Cut Hose Length = OAL − (End A Cut-Off + End B Cut-Off)
                  </div>
                  <p className="text-slate-400">
                    If you don&apos;t deduct the fitting cut-off factors, the completed hose will be too long and will kink when pressurized!
                  </p>
                </div>

                <div className="p-3.5 bg-[#101622] border border-[#222C3F] rounded-lg space-y-2">
                  <h4 className="font-mono font-semibold text-amber-300 uppercase">
                    3-Point Workshop Inspection Check
                  </h4>
                  <ul className="text-slate-300 space-y-1.5 list-disc list-inside">
                    <li>
                      <strong>1. Insertion Depth:</strong> Chalk-mark hose at ferrule insertion depth before pushing onto stem. Ensure mark touches ferrule collar after crimping.
                    </li>
                    <li>
                      <strong>2. Dual-Axis Crimp OD:</strong> Measure crimp diameter with digital vernier at two points 90° apart on the center rib. Must be within ±0.1mm of table spec.
                    </li>
                    <li>
                      <strong>3. Bore Collapse Mandrel:</strong> Insert drop-ball or pin gauge through fitting stem to ensure crimping did not crush or restrict internal oil flow.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#1E2638] bg-[#0E131E] flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono">Reference: NAHAD Industrial Hose Guidelines &amp; SAE J517</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
          >
            Got It / Return to Designer
          </button>
        </div>
      </div>
    </div>
  );
};
