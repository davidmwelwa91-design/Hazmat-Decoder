import React, { useMemo, useState } from 'react';
import { AlertTriangle, Ruler, Search, ShieldAlert, Wrench } from 'lucide-react';
import { ThreadStandard } from '../types/fitting';
import { ThreadProfileSvg } from './ThreadProfileSvg';

interface ThreadGuideProps {
  guides: ThreadStandard[];
}

const FAMILIES = ['ALL', 'Flare & Face Seal', 'Pipe & Tapered', 'Metric & DIN', 'Flange'] as const;

export const ThreadGuide: React.FC<ThreadGuideProps> = ({ guides }) => {
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<(typeof FAMILIES)[number]>('ALL');
  const [selectedId, setSelectedId] = useState<string>(guides[0]?.id || 'jic-37');
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guides.filter((g) => {
      if (family !== 'ALL' && g.family !== family) return false;
      if (!q) return true;
      return (
        g.standardName.toLowerCase().includes(q) ||
        g.shortCode.toLowerCase().includes(q) ||
        g.governingNorms.toLowerCase().includes(q) ||
        g.identification.toLowerCase().includes(q) ||
        g.applicableFittings.toLowerCase().includes(q)
      );
    });
  }, [guides, query, family]);

  const activeGuide =
    filtered.find((g) => g.id === selectedId) || filtered[0] || guides[0];

  return (
    <div className="space-y-5 min-w-0 w-full">
      {/* Header */}
      <div className="pb-5 border-b border-[#1E2430]">
        <h1 className="text-2xl font-semibold text-white tracking-tight">Thread guide</h1>
        <p className="text-sm text-slate-400 mt-1">
          Verified hydraulic thread identification, sealing geometry, measurement guidance, and compatibility rules across 11 global standards.
        </p>
      </div>

      {/* Search & Family Segmented Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search standard, norm (ISO/SAE/DIN), or thread spec..."
            className="w-full pl-9 pr-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#12161F] border border-[#222834] rounded-md overflow-x-auto max-w-full">
          {FAMILIES.map((fam) => (
            <button
              key={fam}
              type="button"
              onClick={() => setFamily(fam)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                family === fam
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {fam === 'ALL' ? 'All Standards' : fam}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Reference Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
        {/* Left index */}
        <div className="lg:col-span-4 min-w-0 bg-[#12161F] border border-[#222834] rounded-lg divide-y divide-[#1D2330] max-h-[45vh] lg:max-h-[75vh] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No thread standard matches "{query}".
            </div>
          ) : (
            filtered.map((g) => {
              const isSelected = activeGuide?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedId(g.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-600/15' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold ${isSelected ? 'text-blue-400' : 'text-white'}`}>
                      {g.standardName}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {g.shortCode}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{g.governingNorms}</div>
                </button>
              );
            })
          )}
        </div>

        {/* Right technical datasheet */}
        {activeGuide && (
          <div className="lg:col-span-8 min-w-0 bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#1E2430]">
              <div>
                <div className="text-xs text-slate-400">
                  {activeGuide.family} · {activeGuide.governingNorms}
                </div>
                <h2 className="text-xl font-semibold text-white mt-1">
                  {activeGuide.standardName}
                </h2>
              </div>
              <div className="text-xs font-mono text-blue-400 bg-[#090B0F] border border-[#222834] px-3 py-1.5 rounded">
                {activeGuide.shortCode}
              </div>
            </div>

            {/* Compatibility Safety Warning */}
            <div className="flex items-start gap-3 p-3.5 bg-amber-950/30 border border-amber-800/50 rounded-md">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-200 leading-relaxed">
                <span className="font-semibold text-amber-300">Compatibility Guard: </span>
                {activeGuide.compatibilityWarning}
              </div>
            </div>

            {/* Core Technical Characteristics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                <div className="text-xs font-medium text-slate-400">Thread & seat angle</div>
                <div className="text-sm text-slate-100 leading-relaxed">{activeGuide.threadAngle}</div>
              </div>
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-1.5">
                <div className="text-xs font-medium text-slate-400">Sealing method</div>
                <div className="text-sm text-slate-100 leading-relaxed">{activeGuide.sealingMethod}</div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1.5">
                  <Wrench className="w-4 h-4 text-blue-400" />
                  Identification characteristics
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">{activeGuide.identification}</p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1.5">
                  <Ruler className="w-4 h-4 text-blue-400" />
                  Measurement guidance
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {activeGuide.measurementGuidance}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white mb-1">Applicable fitting types</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {activeGuide.applicableFittings}
                </p>
              </div>
            </div>

            {/* Visual Diagrams: Verified Engineering Illustration + Cross-Section SVG */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#090B0F] border border-[#222834] rounded-md overflow-hidden flex flex-col">
                <div className="px-3 py-2 text-xs text-slate-400 border-b border-[#1D2330]">
                  Technical Reference Illustration
                </div>
                {!imgFailed[activeGuide.diagramImage] ? (
                  <img
                    src={activeGuide.diagramImage}
                    alt={`${activeGuide.standardName} technical reference diagram`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setImgFailed((prev) => ({ ...prev, [activeGuide.diagramImage]: true }))
                    }
                    className="w-full h-44 object-cover"
                  />
                ) : (
                  <div className="h-44 flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                    <AlertTriangle className="w-4 h-4 mr-2 text-slate-500" />
                    Reference diagram image unavailable — use cross-section schematic.
                  </div>
                )}
              </div>

              <ThreadProfileSvg type={activeGuide.diagramType} />
            </div>

            {/* Verified Dash & Thread Size Specification Table */}
            <div>
              <h3 className="text-sm font-semibold text-white mb-2.5">
                Verified Size & Thread Reference Table
              </h3>
              <div className="w-full overflow-x-auto max-h-[55vh] overflow-y-auto border border-[#222834] rounded-md">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Dash / Code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Nominal Bore / OD</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Thread / Head Spec</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Pitch / TPI / Bolts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2330] font-mono tabular-nums">
                    {activeGuide.commonDashTable.map((row) => (
                      <tr key={row.dash} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-2 text-blue-400 font-medium">{row.dash}</td>
                        <td className="px-4 py-2 text-slate-200">{row.nominalInchOrMm}</td>
                        <td className="px-4 py-2 text-white">{row.threadSpec}</td>
                        <td className="px-4 py-2 text-slate-300">{row.pitchOrTpi}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
