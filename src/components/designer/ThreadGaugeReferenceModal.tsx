import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Ruler,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { THREAD_PROFILES } from '../../data/designerTechnicalDb';
import { ThreadProfileSpec, ThreadStandardKey } from '../../types/designer';

interface ThreadGaugeReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDash?: string;
}

const DASH_TABS = ['ALL', '-04', '-06', '-08', '-10', '-12', '-16', '-20', '-24', '-32'] as const;

export const ThreadGaugeReferenceModal: React.FC<ThreadGaugeReferenceModalProps> = ({
  isOpen,
  onClose,
  initialDash = '-12',
}) => {
  const [selectedDash, setSelectedDash] = useState<string>(initialDash || '-12');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredProfiles = useMemo(() => {
    return (THREAD_PROFILES as ThreadProfileSpec[]).filter((prof: ThreadProfileSpec) => {
      if (selectedDash !== 'ALL' && prof.dashSize !== selectedDash) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          prof.standard.toLowerCase().includes(q) ||
          prof.nominalLabel.toLowerCase().includes(q) ||
          prof.threadDesignation.toLowerCase().includes(q) ||
          prof.threadForm.toLowerCase().includes(q) ||
          prof.pitchOrTpi.toLowerCase().includes(q) ||
          prof.sealingMethod.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [selectedDash, searchQuery]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#0C1018] border border-[#232B3D] w-full max-w-5xl rounded-xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E2638] flex items-center justify-between bg-[#111724]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-950/80 border border-emerald-600/50 flex items-center justify-center text-emerald-400">
              <Ruler className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white tracking-tight">
                Thread Caliper &amp; Pitch Gauge Quick Reference
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Exact thread OD, female ID, pitch / TPI, seat angle, and sealing geometry for hydraulic standards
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

        {/* Dash Filter Tabs + Search */}
        <div className="px-5 py-3 border-b border-[#1E2638] bg-[#0E131E] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-xs font-mono text-slate-400 mr-1">Dash Size:</span>
            {DASH_TABS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDash(d)}
                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                  selectedDash === d
                    ? 'bg-blue-600 text-white font-bold'
                    : 'bg-[#151C2B] text-slate-300 hover:text-white hover:bg-[#1C263B]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search thread (e.g. 7/8-14, M22, G 3/4)..."
              className="pl-8 pr-3 py-1.5 bg-[#0A0E17] border border-[#232B3D] rounded-md text-xs text-white placeholder:text-slate-500 w-56 sm:w-64"
            />
          </div>
        </div>

        {/* 3-Step Unknown Fitting Identification Box */}
        <div className="px-5 py-2.5 bg-blue-950/20 border-b border-blue-900/30 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-blue-400 shrink-0" />
            <span>
              <strong>3-Step Caliper Rule:</strong> 1. Measure Male OD (or Female ID) with calipers · 2. Measure Pitch/TPI with thread gauge · 3. Inspect cone seat angle with angle gauge
            </span>
          </div>
          <span className="font-mono text-blue-300 text-[11px]">
            Showing {filteredProfiles.length} verified profile(s)
          </span>
        </div>

        {/* Main Content Table */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="overflow-x-auto border border-[#232B3D] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#121824] text-slate-300 font-mono">
                <tr>
                  <th className="px-3 py-2.5">Standard &amp; Dash</th>
                  <th className="px-3 py-2.5">Thread Designation</th>
                  <th className="px-3 py-2.5">Pitch / TPI</th>
                  <th className="px-3 py-2.5">Male OD (Caliper)</th>
                  <th className="px-3 py-2.5">Female ID (Caliper)</th>
                  <th className="px-3 py-2.5">Seat Angle</th>
                  <th className="px-3 py-2.5">Sealing Geometry</th>
                  <th className="px-3 py-2.5 text-right">Max WP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2536] font-mono">
                {filteredProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No thread profiles found matching &quot;{searchQuery}&quot; in dash {selectedDash}.
                    </td>
                  </tr>
                ) : (
                  filteredProfiles.map((prof: ThreadProfileSpec, idx: number) => (
                    <tr key={`${prof.standard}_${prof.dashSize}_${idx}`} className="hover:bg-[#121826] transition-colors">
                      <td className="px-3 py-2.5 font-bold text-white whitespace-nowrap">
                        <span className="text-blue-400 mr-1.5">{prof.dashSize}</span>
                        <span>{prof.standard.replace(/_/g, ' ')}</span>
                      </td>
                      <td className="px-3 py-2.5 text-emerald-300 font-semibold">{prof.threadDesignation}</td>
                      <td className="px-3 py-2.5 text-slate-300">{prof.pitchOrTpi} ({prof.threadForm})</td>
                      <td className="px-3 py-2.5 text-white tabular-nums">
                        {prof.maleOdMm ? `${prof.maleOdMm} mm` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 tabular-nums">
                        {prof.femaleIdMm ? `${prof.femaleIdMm} mm` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-amber-300">
                        {prof.seatAngleDeg !== null ? `${prof.seatAngleDeg}°` : prof.taperRatio || 'Flat'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 max-w-xs truncate" title={prof.sealingMethod}>
                        {prof.sealingMethod}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-blue-300 tabular-nums">
                        {prof.maxRecommendedPsi} PSI
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Lookalikes Trap Warning */}
          <div className="p-4 bg-amber-950/25 border border-amber-800/50 rounded-lg space-y-2">
            <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wide flex items-center gap-1.5 font-mono">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Critical Workshop Lookalike Traps (Never Cross-Connect!)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-300">
              <div className="p-2.5 bg-[#090D14] border border-[#1E2638] rounded space-y-1">
                <span className="font-semibold text-rose-300">JIC 37° vs SAE 45° (Dash -04, -05, -08 &amp; -10):</span>
                <p>
                  Both standards share identical UN/UNF threads in -04 (7/16-20), -05 (1/2-20), -08 (3/4-16), and -10 (7/8-14), while -06 and -12 use different pitches. Mixing 37° and 45° seats crushes the nose cone and leaks under pressure.
                </p>
              </div>
              <div className="p-2.5 bg-[#090D14] border border-[#1E2638] rounded space-y-1">
                <span className="font-semibold text-rose-300">NPTF 60° vs BSPT 55° (1:16 Taper):</span>
                <p>
                  Both have 1:16 taper, but NPT uses 60° Sellers flank while BSPT uses 55° Whitworth flank. Screwing them together will bind after 1.5 turns and crack female housings!
                </p>
              </div>
              <div className="p-2.5 bg-[#090D14] border border-[#1E2638] rounded space-y-1">
                <span className="font-semibold text-rose-300">JIC 37° vs SAE ORFS (Flat Face):</span>
                <p>
                  JIC seals on a metal cone nose. ORFS seals on an elastomeric O-ring against a flat shoulder. They cannot mate without a certified adapter!
                </p>
              </div>
              <div className="p-2.5 bg-[#090D14] border border-[#1E2638] rounded space-y-1">
                <span className="font-semibold text-rose-300">DIN 24° Light (L) vs Heavy (S):</span>
                <p>
                  For -08 hose, 15L Light uses M22×1.5 while 16S Heavy uses M24×1.5; meanwhile pairs like 15L &amp; 14S (M22×1.5) or 22L &amp; 20S (M30×2.0) share the exact same thread! Never mix L &amp; S cutting rings or DKO cones.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#1E2638] bg-[#0E131E] flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono">Standards: SAE J514, SAE J1453, ISO 1179, DIN 3861, ANSI B1.20.1</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
          >
            Close Reference
          </button>
        </div>
      </div>
    </div>
  );
};
