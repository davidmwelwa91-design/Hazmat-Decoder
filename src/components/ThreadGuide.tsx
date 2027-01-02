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
      <div className="pb-5 border-b border-line flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-text tracking-tight">
            Reference Guide
          </h1>
          <p className="text-base text-text-muted mt-1">
            Verified hydraulic thread &amp; flange identification ({guides.length} standards) and common hose types, pressures &amp; applications ({hoseGuides.length} series).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-surface-1 border border-line rounded-md">
            <button
              type="button"
              onClick={() => setSection('threads')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                section === 'threads'
                  ? 'bg-brand-600 text-white'
                  : 'text-text-muted hover:text-text'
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
                  ? 'bg-brand-600 text-white'
                  : 'text-text-muted hover:text-text'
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
                ? 'bg-brand-600/15 border-brand-600/40 dark:border-brand-400/40 text-brand-700 dark:text-brand-300'
                : 'bg-surface-1 border-line text-text-muted hover:text-text'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            {section === 'threads' ? '4-Step Thread ID' : 'STAMPED Checklist'}
          </button>
        </div>
      </div>

      {/* Collapsible Field Checklist Drawer */}
      {showQuickChecklist && (
        <div className="bg-surface-1 border border-line rounded-lg p-4">
          <div className="text-sm font-semibold text-text mb-3">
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
                  className="p-3 bg-surface-0 border border-line rounded-md space-y-1"
                >
                  <div className="text-xs font-mono font-semibold text-brand-700 dark:text-brand-400">{title}</div>
                  <p className="text-xs text-text-muted leading-relaxed">{item.detail}</p>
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
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={threadQuery}
                onChange={(e) => setThreadQuery(e.target.value)}
                placeholder="Search standard, norm (ISO/SAE/JIS/DIN), or thread size..."
                className="w-full pl-9 pr-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-brand-400"
              />
            </div>

            <ScrollableContainer direction="horizontal" className="lg:w-auto lg:max-w-2xl" scrollStepPx={180}>
              <div className="flex items-center gap-1 p-1 bg-surface-1 border border-line rounded-md w-max">
                {THREAD_FAMILIES.map((fam) => (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setFamily(fam)}
                    className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      family === fam
                        ? 'bg-brand-600 text-white'
                        : 'text-text-muted hover:text-text'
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
            <div className="lg:col-span-3 min-w-0 bg-surface-1 border border-line rounded-lg divide-y divide-line max-h-[42vh] lg:max-h-[78vh] overflow-y-auto">
              {filteredThreads.length === 0 ? (
                <div className="p-6 text-center text-sm text-text-muted">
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
                        isSelected ? 'bg-brand-600/15' : 'hover:bg-surface-2/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[15px] font-semibold leading-snug ${
                            isSelected ? 'text-brand-700 dark:text-brand-400' : 'text-text'
                          }`}
                        >
                          {g.standardName}
                        </span>
                        <span className="text-xs font-mono text-text-muted shrink-0">
                          {g.shortCode}
                        </span>
                      </div>
                      <div className="text-xs text-text-muted mt-1">{g.governingNorms}</div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Thread Datasheet */}
            {activeThread && (
              <div className="lg:col-span-9 min-w-0 bg-surface-1 border border-line rounded-lg p-5 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                  <div>
                    <div className="text-sm text-text-muted">
                      {activeThread.family} · {activeThread.governingNorms}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold text-text mt-1">
                      {activeThread.standardName}
                    </h2>
                  </div>
                  <div className="text-sm font-mono text-brand-700 dark:text-brand-400 bg-surface-0 border border-line px-3.5 py-1.5 rounded">
                    {activeThread.shortCode}
                  </div>
                </div>

                {/* Compatibility Safety Warning */}
                <div className="flex items-start gap-3 p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-md">
                  <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">Compatibility Guard: </span>
                    {activeThread.compatibilityWarning}
                  </div>
                </div>

                {/* Dual Verified CAD Cross-Section & Flank Profile Schematics */}
                <ThreadProfileSvg standard={activeThread} />

                {/* Core Technical Characteristics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-text-muted">Thread &amp; seat angle</div>
                    <div className="text-[15px] text-text leading-relaxed">
                      {activeThread.threadAngle}
                    </div>
                  </div>
                  <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-text-muted">Sealing method</div>
                    <div className="text-[15px] text-text leading-relaxed">
                      {activeThread.sealingMethod}
                    </div>
                  </div>
                  {activeThread.calloutSpecs && (
                    <>
                      <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                        <div className="text-xs font-medium text-text-muted">Male geometry</div>
                        <div className="text-sm text-text leading-relaxed">
                          {activeThread.calloutSpecs.maleFeature}
                        </div>
                      </div>
                      <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                        <div className="text-xs font-medium text-text-muted">Female geometry</div>
                        <div className="text-sm text-text leading-relaxed">
                          {activeThread.calloutSpecs.femaleFeature}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-text flex items-center gap-2 mb-1.5">
                      <Wrench className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      Identification characteristics
                    </h3>
                    <p className="text-[15px] text-text-muted leading-relaxed">
                      {activeThread.identification}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-text flex items-center gap-2 mb-1.5">
                      <Ruler className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      Measurement guidance
                    </h3>
                    <p className="text-[15px] text-text-muted leading-relaxed">
                      {activeThread.measurementGuidance}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-text mb-1">
                      Applicable fitting types
                    </h3>
                    <p className="text-[15px] text-text-muted leading-relaxed">
                      {activeThread.applicableFittings}
                    </p>
                  </div>
                </div>

                {/* Verified Dash & Thread Size Specification Table */}
                <div className="w-full min-w-0">
                  <h3 className="text-base font-semibold text-text mb-2.5">
                    Verified Size, Caliper OD/ID &amp; Thread Specification Table
                  </h3>
                  <ScrollableContainer
                    direction="both"
                    maxHeightClass="max-h-[60vh]"
                    className="w-full border border-line rounded-md overflow-hidden"
                  >
                    <table className="w-max min-w-full text-left text-sm">
                      <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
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
                      <tbody className="divide-y divide-line font-mono tabular-nums">
                        {activeThread.commonDashTable.map((row) => (
                          <tr key={row.dash} className="hover:bg-surface-2/60">
                            <td className="px-4 py-2.5 text-brand-700 dark:text-brand-400 font-medium whitespace-nowrap">
                              {row.dash}
                            </td>
                            <td className="px-4 py-2.5 text-text whitespace-nowrap">
                              {row.nominalInchOrMm}
                            </td>
                            <td className="px-4 py-2.5 text-text whitespace-nowrap">
                              {row.threadSpec}
                            </td>
                            <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
                              {row.pitchOrTpi}
                            </td>
                            {hasExtendedThreadCols && (
                              <>
                                <td className="px-4 py-2.5 text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                  {row.maleOdMm || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
                                  {row.femaleIdMm || '—'}
                                </td>
                                <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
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
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={hoseQuery}
                onChange={(e) => setHoseQuery(e.target.value)}
                placeholder="Search hose type (R2AT, 4SH, R15, GST, SGX) or application..."
                className="w-full pl-9 pr-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-brand-400"
              />
            </div>

            <ScrollableContainer direction="horizontal" className="lg:w-auto lg:max-w-3xl" scrollStepPx={200}>
              <div className="flex items-center gap-1 p-1 bg-surface-1 border border-line rounded-md w-max">
                {HOSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setHoseCategory(cat)}
                    className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      hoseCategory === cat
                        ? 'bg-brand-600 text-white'
                        : 'text-text-muted hover:text-text'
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
            <div className="lg:col-span-3 min-w-0 bg-surface-1 border border-line rounded-lg divide-y divide-line max-h-[42vh] lg:max-h-[78vh] overflow-y-auto">
              {filteredHoses.length === 0 ? (
                <div className="p-6 text-center text-sm text-text-muted">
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
                        isSelected ? 'bg-brand-600/15' : 'hover:bg-surface-2/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[15px] font-semibold leading-snug ${
                            isSelected ? 'text-brand-700 dark:text-brand-400' : 'text-text'
                          }`}
                        >
                          {h.name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-text-muted mt-1">
                        <span>{h.category}</span>
                        <span className="font-mono text-text-muted shrink-0">{h.shortCode}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Hose Datasheet */}
            {activeHose && (
              <div className="lg:col-span-9 min-w-0 bg-surface-1 border border-line rounded-lg p-5 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                  <div>
                    <div className="text-sm text-text-muted">
                      {activeHose.category} · {activeHose.standards}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold text-text mt-1">
                      {activeHose.name}
                    </h2>
                  </div>
                  <div className="text-sm font-mono text-brand-700 dark:text-brand-400 bg-surface-0 border border-line px-3.5 py-1.5 rounded">
                    {activeHose.shortCode}
                  </div>
                </div>

                {/* Safety & Selection Warning */}
                <div className="flex items-start gap-3 p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-md">
                  <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">Selection Guard: </span>
                    {activeHose.selectionWarning}
                  </div>
                </div>

                {/* Cutaway Construction Diagram */}
                <HoseConstructionSvg hose={activeHose} />

                {/* Key Operating Parameters */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-text-muted flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                      Working Pressure Rating
                    </div>
                    <div className="text-[15px] text-text leading-relaxed">
                      {activeHose.pressureRange}
                    </div>
                  </div>
                  <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-text-muted flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      Operating Temperature Range
                    </div>
                    <div className="text-[15px] text-text leading-relaxed">
                      {activeHose.temperatureRange}
                    </div>
                  </div>
                  <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-text-muted">Construction &amp; Cover</div>
                    <div className="text-sm text-text leading-relaxed">
                      {activeHose.construction} {activeHose.tubeAndCover}
                    </div>
                  </div>
                  <div className="p-4 bg-surface-0 border border-line rounded-md space-y-1.5">
                    <div className="text-xs font-medium text-text-muted">Compatible Fitting Series</div>
                    <div className="text-sm text-text leading-relaxed">
                      {activeHose.compatibleFittings}
                    </div>
                  </div>
                </div>

                {/* Typical Applications */}
                <div className="bg-surface-0 border border-line rounded-md p-4 space-y-2.5">
                  <h3 className="text-base font-semibold text-text">
                    Common Applications &amp; Field Duty
                  </h3>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {activeHose.applications.map((app) => (
                      <li key={app} className="flex items-start gap-2 text-sm text-text leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{app}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-line text-xs text-text-muted">
                    <span className="font-medium text-text">Routing &amp; Bend Radius Note: </span>
                    {activeHose.bendRadiusNote}
                  </div>
                </div>

                {/* Stock & Cross-Reference Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div className="p-3.5 bg-surface-0 border border-line rounded-md">
                    <div className="text-xs text-text-muted mb-1">Stock Cross-Ref Codes</div>
                    <div className="font-mono text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                      {activeHose.hazmatCodes}
                    </div>
                  </div>
                  <div className="p-3.5 bg-surface-0 border border-line rounded-md">
                    <div className="text-xs text-text-muted mb-1">Jachris / Mining Codes</div>
                    <div className="font-mono text-xs text-brand-700 dark:text-brand-300 leading-relaxed">
                      {activeHose.jachrisCodes}
                    </div>
                  </div>
                  <div className="p-3.5 bg-surface-0 border border-line rounded-md">
                    <div className="text-xs text-text-muted mb-1">Gates &amp; Manuli Equivalent</div>
                    <div className="font-mono text-xs text-text leading-relaxed">
                      {activeHose.gatesManuliCrossRef}
                    </div>
                  </div>
                </div>

                {/* Dash Size Pressure & Bend Radius Table */}
                <div className="w-full min-w-0">
                  <h3 className="text-base font-semibold text-text mb-2.5">
                    Verified Hose Dash Size, Working Pressure &amp; Minimum Bend Radius
                  </h3>
                  <ScrollableContainer
                    direction="both"
                    maxHeightClass="max-h-[60vh]"
                    className="w-full border border-line rounded-md overflow-hidden"
                  >
                    <table className="w-max min-w-full text-left text-sm">
                      <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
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
                      <tbody className="divide-y divide-line font-mono tabular-nums">
                        {activeHose.sizeSpecTable.map((row) => (
                          <tr key={row.dash} className="hover:bg-surface-2/60">
                            <td className="px-4 py-2.5 text-brand-700 dark:text-brand-400 font-medium whitespace-nowrap">
                              {row.dash}
                            </td>
                            <td className="px-4 py-2.5 text-text whitespace-nowrap">
                              {row.idInch}
                            </td>
                            <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
                              {row.idMm}
                            </td>
                            <td className="px-4 py-2.5 text-emerald-700 dark:text-emerald-300 font-medium whitespace-nowrap">
                              {row.maxWpBar}
                            </td>
                            <td className="px-4 py-2.5 text-text whitespace-nowrap">
                              {row.maxWpPsi}
                            </td>
                            <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">
                              {row.minBurstPsi}
                            </td>
                            <td className="px-4 py-2.5 text-amber-700 dark:text-amber-300 whitespace-nowrap">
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
