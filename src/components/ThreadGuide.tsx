import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  Layers,
  Ruler,
  Search,
  ShieldAlert,
  Thermometer,
  Wrench,
} from 'lucide-react';
import { HoseCategory, HoseTypeGuide, ThreadStandard } from '../types/fitting';
import { HOSE_GUIDES } from '../data/hoseGuides';
import { ThreadProfileSvg } from './ThreadProfileSvg';
import { HoseConstructionSvg } from './HoseConstructionSvg';
import { ScrollableContainer } from './ScrollableContainer';

interface ThreadGuideProps {
  guides: ThreadStandard[];
  hoseGuides?: HoseTypeGuide[];
}

type GuideSection = 'threads' | 'hoses';

const THREAD_FAMILIES = ['ALL', 'Flare & Face Seal', 'Pipe & Tapered', 'Metric & DIN', 'Flange'] as const;
const HOSE_CATEGORIES: Array<'ALL' | HoseCategory> = [
  'ALL',
  'Wire Braid',
  'Heavy Multi-Spiral',
  'Suction & Return',
  'Specialty & Non-Conductive',
  'Air, Solvent & Protection',
];

const THREAD_ID_STEPS = [
  { step: '1. Taper vs Parallel', detail: 'Sight along thread crests or measure OD at first and last full thread. Tapered = NPT / BSPT.' },
  { step: '2. Pitch & Flank', detail: 'Use a pitch gauge: 55° Whitworth (BSP) vs 60° UN/UNF (JIC/ORFS/ORB) vs 60° Metric (mm).' },
  { step: '3. Caliper OD / ID', detail: 'Measure male major OD & female minor ID across crests in mm/inches (check DIN tube seat bore too).' },
  { step: '4. Seat & Seal Angle', detail: 'Confirm 37° JIC vs 45° SAE vs 30° Komatsu/JIS vs 24° DIN vs 0° ORFS flat face vs O-ring boss.' },
];

const STAMPED_ITEMS = [
  { key: 'S — Size', detail: 'Inside diameter in 1/16" dash increments (-04 = 1/4", -16 = 1") and overall assembly length.' },
  { key: 'T — Temperature', detail: 'Both fluid & ambient temperature (upgrade to HT above 100°C; add PJA fire sleeve near exhausts).' },
  { key: 'A — Application', detail: 'Impulse severity, suction vacuum (R4), non-conductive EWP (R8), or MSHA underground (XC2).' },
  { key: 'M — Media', detail: 'Petroleum oil, water-glycol, diesel, solvent (GST), or oil-mist compressed air (AP20).' },
  { key: 'P — Pressure', detail: 'Match hose working pressure to max system surge/relief spikes (4:1 safety factor).' },
  { key: 'E / D — Ends & Delivery', detail: 'Correct fitting tails (1/2-wire vs 4SP/4SH interlock), orientation angle, and minimum bend radius.' },
];

export const ThreadGuide: React.FC<ThreadGuideProps> = ({
  guides,
  hoseGuides = HOSE_GUIDES,
}) => {
  const [section, setSection] = useState<GuideSection>('threads');
  const [showQuickChecklist, setShowQuickChecklist] = useState(false);

  // Threads state
  const [threadQuery, setThreadQuery] = useState('');
  const [family, setFamily] = useState<(typeof THREAD_FAMILIES)[number]>('ALL');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(guides[0]?.id || 'jic-37');

  // Hoses state
  const [hoseQuery, setHoseQuery] = useState('');
  const [hoseCategory, setHoseCategory] = useState<'ALL' | HoseCategory>('ALL');
  const [selectedHoseId, setSelectedHoseId] = useState<string>(hoseGuides[0]?.id || 'sae-100r2at-2sn');

  const filteredThreads = useMemo(() => {
    const q = threadQuery.trim().toLowerCase();
    return guides.filter((g) => {
      if (family !== 'ALL' && g.family !== family) return false;
      if (!q) return true;
      return (
        g.standardName.toLowerCase().includes(q) ||
        g.shortCode.toLowerCase().includes(q) ||
        g.governingNorms.toLowerCase().includes(q) ||
        g.identification.toLowerCase().includes(q) ||
        g.applicableFittings.toLowerCase().includes(q) ||
        g.commonDashTable.some(
          (r) =>
            r.dash.toLowerCase().includes(q) ||
            r.threadSpec.toLowerCase().includes(q)
        )
      );
    });
  }, [guides, threadQuery, family]);

  const activeThread =
    filteredThreads.find((g) => g.id === selectedThreadId) || filteredThreads[0] || guides[0];

  const filteredHoses = useMemo(() => {
    const q = hoseQuery.trim().toLowerCase();
    return hoseGuides.filter((h) => {
      if (hoseCategory !== 'ALL' && h.category !== hoseCategory) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.shortCode.toLowerCase().includes(q) ||
        h.standards.toLowerCase().includes(q) ||
        h.hazmatCodes.toLowerCase().includes(q) ||
        h.jachrisCodes.toLowerCase().includes(q) ||
        h.gatesManuliCrossRef.toLowerCase().includes(q) ||
        h.applications.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [hoseGuides, hoseQuery, hoseCategory]);

  const activeHose =
    filteredHoses.find((h) => h.id === selectedHoseId) || filteredHoses[0] || hoseGuides[0];

  const hasExtendedThreadCols = Boolean(
    activeThread?.commonDashTable.some((r) => r.maleOdMm || r.femaleIdMm || r.extraSpec)
  );

  return (
    <div className="space-y-5 min-w-0 w-full">
      {/* Header & Top Section Switcher */}
      <div className="pb-5 border-b border-[#1E2430] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Reference Guide
          </h1>
          <p className="text-base text-slate-400 mt-1">
            Verified hydraulic thread &amp; flange identification ({guides.length} standards) and common hose types, pressures &amp; applications ({hoseGuides.length} series).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-[#12161F] border border-[#222834] rounded-md">
            <button
              type="button"
              onClick={() => setSection('threads')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                section === 'threads'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Wrench className="w-4 h-4" />
              Threads &amp; Flanges ({guides.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('hoses')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                section === 'hoses'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4" />
              Hoses &amp; Protection ({hoseGuides.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowQuickChecklist((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border rounded-md transition-colors cursor-pointer ${
              showQuickChecklist
                ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                : 'bg-[#12161F] border-[#222834] text-slate-300 hover:text-white'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            {section === 'threads' ? '4-Step Thread ID' : 'STAMPED Checklist'}
          </button>
        </div>
      </div>

      {/* Collapsible Field Checklist Drawer */}
      {showQuickChecklist && (
        <div className="bg-[#12161F] border border-[#222834] rounded-lg p-4">
          <div className="text-sm font-semibold text-white mb-3">
            {section === 'threads'
              ? 'Workshop 4-Step Thread & Flange Identification Procedure'
              : 'STAMPED Hydraulic Hose Selection Method'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(section === 'threads' ? THREAD_ID_STEPS : STAMPED_ITEMS).map((item) => {
              const title = 'step' in item ? item.step : item.key;
              return (
                <div
                  key={title}
                  className="p-3 bg-[#090B0F] border border-[#1E2430] rounded-md space-y-1"
                >
                  <div className="text-xs font-mono font-semibold text-blue-400">{title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== THREADS & FLANGES SECTION ==================== */}
      {section === 'threads' && (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={threadQuery}
                onChange={(e) => setThreadQuery(e.target.value)}
                placeholder="Search standard, norm (ISO/SAE/JIS/DIN), or thread size..."
                className="w-full pl-9 pr-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <ScrollableContainer direction="horizontal" className="lg:w-auto lg:max-w-2xl" scrollStepPx={180}>
              <div className="flex items-center gap-1 p-1 bg-[#12161F] border border-[#222834] rounded-md w-max">
                {THREAD_FAMILIES.map((fam) => (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setFamily(fam)}
                    className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      family === fam
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {fam === 'ALL' ? 'All Standards' : fam}
                  </button>
                ))}
              </div>
            </ScrollableContainer>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
            {/* Left Thread Index */}
            <div className="lg:col-span-3 min-w-0 bg-[#12161F] border border-[#222834] rounded-lg divide-y divide-[#1D2330] max-h-[42vh] lg:max-h-[78vh] overflow-y-auto">
              {filteredThreads.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400">
                  No thread standard matches &ldquo;{threadQuery}&rdquo;.
                </div>
              ) : (
                filteredThreads.map((g) => {
                  const isSelected = activeThread?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedThreadId(g.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-600/15' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[15px] font-semibold leading-snug ${
                            isSelected ? 'text-blue-400' : 'text-white'
                          }`}
                        >
                          {g.standardName}
                        </span>
                        <span className="text-xs font-mono text-slate-400 shrink-0">
                          {g.shortCode}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{g.governingNorms}</div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Thread Datasheet */}
            {activeThread && (
              <div className="lg:col-span-9 min-w-0 bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#1E2430]">
                  <div>
                    <div className="text-sm text-slate-400">
                      {activeThread.family} · {activeThread.governingNorms}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold text-white mt-1">
                      {activeThread.standardName}
                    </h2>
                  </div>
                  <div className="text-sm font-mono text-blue-400 bg-[#090B0F] border border-[#222834] px-3.5 py-1.5 rounded">
                    {activeThread.shortCode}
                  </div>
                </div>

                {/* Compatibility Safety Warning */}
                <div className="flex items-start gap-3 p-4 bg-amber-950/30 border border-amber-800/50 rounded-md">
                  <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-200 leading-relaxed">
                    <span className="font-semibold text-amber-300">Compatibility Guard: </span>
                    {activeThread.compatibilityWarning}
                  </div>
                </div>

                {/* Dual Verified CAD Cross-Section & Flank Profile Schematics */}
                <ThreadProfileSvg standard={activeThread} />

                {/* Core Technical Characteristics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">Thread &amp; seat angle</div>
                    <div className="text-[15px] text-slate-100 leading-relaxed">
                      {activeThread.threadAngle}
                    </div>
                  </div>
                  <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">Sealing method</div>
                    <div className="text-[15px] text-slate-100 leading-relaxed">
                      {activeThread.sealingMethod}
                    </div>
                  </div>
                  {activeThread.calloutSpecs && (
                    <>
                      <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                        <div className="text-xs font-medium text-slate-400">Male geometry</div>
                        <div className="text-sm text-slate-200 leading-relaxed">
                          {activeThread.calloutSpecs.maleFeature}
                        </div>
                      </div>
                      <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                        <div className="text-xs font-medium text-slate-400">Female geometry</div>
                        <div className="text-sm text-slate-200 leading-relaxed">
                          {activeThread.calloutSpecs.femaleFeature}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-white flex items-center gap-2 mb-1.5">
                      <Wrench className="w-4 h-4 text-blue-400" />
                      Identification characteristics
                    </h3>
                    <p className="text-[15px] text-slate-300 leading-relaxed">
                      {activeThread.identification}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-white flex items-center gap-2 mb-1.5">
                      <Ruler className="w-4 h-4 text-blue-400" />
                      Measurement guidance
                    </h3>
                    <p className="text-[15px] text-slate-300 leading-relaxed">
                      {activeThread.measurementGuidance}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-white mb-1">
                      Applicable fitting types
                    </h3>
                    <p className="text-[15px] text-slate-300 leading-relaxed">
                      {activeThread.applicableFittings}
                    </p>
                  </div>
                </div>

                {/* Verified Dash & Thread Size Specification Table */}
                <div className="w-full min-w-0">
                  <h3 className="text-base font-semibold text-white mb-2.5">
                    Verified Size, Caliper OD/ID &amp; Thread Specification Table
                  </h3>
                  <ScrollableContainer
                    direction="both"
                    maxHeightClass="max-h-[60vh]"
                    className="w-full border border-[#222834] rounded-md overflow-hidden"
                  >
                    <table className="w-max min-w-full text-left text-sm">
                      <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Dash / Code</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Nominal Size</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Thread / Head Spec</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Pitch / Bolts</th>
                          {hasExtendedThreadCols && (
                            <>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">
                                {activeThread.family === 'Flange' ? 'Head Thick (C)' : 'Male OD (Caliper)'}
                              </th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">
                                {activeThread.family === 'Flange' ? 'Clamp Bolt' : 'Female ID'}
                              </th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Seal / Notes</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1D2330] font-mono tabular-nums">
                        {activeThread.commonDashTable.map((row) => (
                          <tr key={row.dash} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-2.5 text-blue-400 font-medium whitespace-nowrap">
                              {row.dash}
                            </td>
                            <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">
                              {row.nominalInchOrMm}
                            </td>
                            <td className="px-4 py-2.5 text-white whitespace-nowrap">
                              {row.threadSpec}
                            </td>
                            <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">
                              {row.pitchOrTpi}
                            </td>
                            {hasExtendedThreadCols && (
                              <>
                                <td className="px-4 py-2.5 text-amber-300 whitespace-nowrap">
                                  {row.maleOdMm || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">
                                  {row.femaleIdMm || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                                  {row.extraSpec || '—'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </ScrollableContainer>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== HOSES & PROTECTION SECTION ==================== */}
      {section === 'hoses' && (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={hoseQuery}
                onChange={(e) => setHoseQuery(e.target.value)}
                placeholder="Search hose type (R2AT, 4SH, R15, GST, SGX) or application..."
                className="w-full pl-9 pr-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <ScrollableContainer direction="horizontal" className="lg:w-auto lg:max-w-3xl" scrollStepPx={200}>
              <div className="flex items-center gap-1 p-1 bg-[#12161F] border border-[#222834] rounded-md w-max">
                {HOSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setHoseCategory(cat)}
                    className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      hoseCategory === cat
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Series' : cat}
                  </button>
                ))}
              </div>
            </ScrollableContainer>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
            {/* Left Hose Index */}
            <div className="lg:col-span-3 min-w-0 bg-[#12161F] border border-[#222834] rounded-lg divide-y divide-[#1D2330] max-h-[42vh] lg:max-h-[78vh] overflow-y-auto">
              {filteredHoses.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400">
                  No hose series matches &ldquo;{hoseQuery}&rdquo;.
                </div>
              ) : (
                filteredHoses.map((h) => {
                  const isSelected = activeHose?.id === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSelectedHoseId(h.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-600/15' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[15px] font-semibold leading-snug ${
                            isSelected ? 'text-blue-400' : 'text-white'
                          }`}
                        >
                          {h.name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mt-1">
                        <span>{h.category}</span>
                        <span className="font-mono text-slate-400 shrink-0">{h.shortCode}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Hose Datasheet */}
            {activeHose && (
              <div className="lg:col-span-9 min-w-0 bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#1E2430]">
                  <div>
                    <div className="text-sm text-slate-400">
                      {activeHose.category} · {activeHose.standards}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold text-white mt-1">
                      {activeHose.name}
                    </h2>
                  </div>
                  <div className="text-sm font-mono text-blue-400 bg-[#090B0F] border border-[#222834] px-3.5 py-1.5 rounded">
                    {activeHose.shortCode}
                  </div>
                </div>

                {/* Safety & Selection Warning */}
                <div className="flex items-start gap-3 p-4 bg-amber-950/30 border border-amber-800/50 rounded-md">
                  <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-200 leading-relaxed">
                    <span className="font-semibold text-amber-300">Selection Guard: </span>
                    {activeHose.selectionWarning}
                  </div>
                </div>

                {/* Cutaway Construction Diagram */}
                <HoseConstructionSvg hose={activeHose} />

                {/* Key Operating Parameters */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-blue-400" />
                      Working Pressure Rating
                    </div>
                    <div className="text-[15px] text-slate-100 leading-relaxed">
                      {activeHose.pressureRange}
                    </div>
                  </div>
                  <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                      Operating Temperature Range
                    </div>
                    <div className="text-[15px] text-slate-100 leading-relaxed">
                      {activeHose.temperatureRange}
                    </div>
                  </div>
                  <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">Construction &amp; Cover</div>
                    <div className="text-sm text-slate-200 leading-relaxed">
                      {activeHose.construction} {activeHose.tubeAndCover}
                    </div>
                  </div>
                  <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">Compatible Fitting Series</div>
                    <div className="text-sm text-slate-200 leading-relaxed">
                      {activeHose.compatibleFittings}
                    </div>
                  </div>
                </div>

                {/* Typical Applications */}
                <div className="bg-[#090B0F] border border-[#222834] rounded-md p-4 space-y-2.5">
                  <h3 className="text-base font-semibold text-white">
                    Common Applications &amp; Field Duty
                  </h3>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {activeHose.applications.map((app) => (
                      <li key={app} className="flex items-start gap-2 text-sm text-slate-300 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{app}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-[#1D2330] text-xs text-slate-400">
                    <span className="font-medium text-slate-300">Routing &amp; Bend Radius Note: </span>
                    {activeHose.bendRadiusNote}
                  </div>
                </div>

                {/* Stock & Cross-Reference Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div className="p-3.5 bg-[#090B0F] border border-[#222834] rounded-md">
                    <div className="text-xs text-slate-400 mb-1">Hazmat Stock Codes</div>
                    <div className="font-mono text-xs text-emerald-300 leading-relaxed">
                      {activeHose.hazmatCodes}
                    </div>
                  </div>
                  <div className="p-3.5 bg-[#090B0F] border border-[#222834] rounded-md">
                    <div className="text-xs text-slate-400 mb-1">Jachris / Mining Codes</div>
                    <div className="font-mono text-xs text-blue-300 leading-relaxed">
                      {activeHose.jachrisCodes}
                    </div>
                  </div>
                  <div className="p-3.5 bg-[#090B0F] border border-[#222834] rounded-md">
                    <div className="text-xs text-slate-400 mb-1">Gates &amp; Manuli Equivalent</div>
                    <div className="font-mono text-xs text-slate-200 leading-relaxed">
                      {activeHose.gatesManuliCrossRef}
                    </div>
                  </div>
                </div>

                {/* Dash Size Pressure & Bend Radius Table */}
                <div className="w-full min-w-0">
                  <h3 className="text-base font-semibold text-white mb-2.5">
                    Verified Hose Dash Size, Working Pressure &amp; Minimum Bend Radius
                  </h3>
                  <ScrollableContainer
                    direction="both"
                    maxHeightClass="max-h-[60vh]"
                    className="w-full border border-[#222834] rounded-md overflow-hidden"
                  >
                    <table className="w-max min-w-full text-left text-sm">
                      <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Dash / Code</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Nominal ID (in)</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Bore (mm)</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Max WP (bar)</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Max WP (PSI)</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Min Burst</th>
                          <th className="px-4 py-3 font-medium whitespace-nowrap">Min Bend / Fit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1D2330] font-mono tabular-nums">
                        {activeHose.sizeSpecTable.map((row) => (
                          <tr key={row.dash} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-2.5 text-blue-400 font-medium whitespace-nowrap">
                              {row.dash}
                            </td>
                            <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">
                              {row.idInch}
                            </td>
                            <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">
                              {row.idMm}
                            </td>
                            <td className="px-4 py-2.5 text-emerald-300 font-medium whitespace-nowrap">
                              {row.maxWpBar}
                            </td>
                            <td className="px-4 py-2.5 text-white whitespace-nowrap">
                              {row.maxWpPsi}
                            </td>
                            <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                              {row.minBurstPsi}
                            </td>
                            <td className="px-4 py-2.5 text-amber-300 whitespace-nowrap">
                              {row.minBendMm}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </ScrollableContainer>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const ReferenceGuide = ThreadGuide;
