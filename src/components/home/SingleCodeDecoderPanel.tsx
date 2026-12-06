import React from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  History,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  FittingInput,
  FittingRecord,
  SearchHistoryEntry,
  SingleDecodeResult,
} from '../../types/fitting';
import { analyzeJumpSize } from '../../lib/jumpSize';
import { ScrollableContainer } from '../ScrollableContainer';

const MATCH_TYPE_LABELS: Record<SingleDecodeResult['matchType'], string> = {
  EXACT_JACHRIS: 'Exact Item Code Match',
  EXACT_REGULAR: 'Exact Regular Code Match',
  EXACT_SUPPLIER: 'Exact Hazmat / Supplier Code Match',
  EXACT_GATES: 'Exact Gates Code Match',
  PARTIAL: 'Partial Catalogue Match',
  PATTERN: 'Pattern-Based Interpretation',
  AI_SUGGESTION: 'AI-Assisted Interpretation',
  NOT_FOUND: 'Not Found in Catalogue',
};

const QUICK_EXAMPLES = [
  'CDGMSLH9S25025',
  '12GS12FLH90M',
  'NIP 06J08N',
  'M20512-08',
  'FCM4432',
];

interface SingleCodeDecoderPanelProps {
  singleQuery: string;
  onSingleQueryChange: (val: string) => void;
  singleResult: SingleDecodeResult | null;
  singleFlagged?: boolean;
  onFlagSingle?: () => void;
  onClearResult: () => void;
  onExecuteDecode: (inputOverride?: string) => Promise<void>;
  copiedCode: string | null;
  onCopy: (key: string, val: string) => void;
  isAdmin: boolean;
  searchHistory: SearchHistoryEntry[];
  onOpenFittingDetail: (record: FittingRecord) => void;
  onOpenAddFitting: (prefill?: Partial<FittingInput>) => void;
}

export const SingleCodeDecoderPanel: React.FC<SingleCodeDecoderPanelProps> = ({
  singleQuery,
  onSingleQueryChange,
  singleResult,
  singleFlagged = false,
  onFlagSingle,
  onClearResult,
  onExecuteDecode,
  copiedCode,
  onCopy,
  isAdmin,
  searchHistory,
  onOpenFittingDetail,
  onOpenAddFitting,
}) => {
  return (
    <section className="bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-4">
      <div>
        <label htmlFor="single-code-input" className="block text-lg font-semibold text-white">
          Decode an item code
        </label>
        <p className="text-sm text-slate-400 mt-0.5">
          Priority lookup across Jachris, Regular, Gates, Parker, Fluiconnecto, Alfagomma, Aeroquip, Manuli, CAT/Komatsu OEM, Hazmat, and Mining Stock codes.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onExecuteDecode();
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="single-code-input"
            type="text"
            value={singleQuery}
            onChange={(e) => onSingleQueryChange(e.target.value)}
            placeholder="Type or paste any brand code, e.g. CDGMSLH9S25025, 10643-8-8, 2TJ/16, T2SN-08, or XT3-16"
            className="w-full pl-10 pr-9 py-2.5 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
          />
          {singleQuery && (
            <button
              type="button"
              onClick={onClearResult}
              aria-label="Clear code input"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Decode code
        </button>
      </form>

      {/* Quick example triggers */}
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
        <span>Try:</span>
        {QUICK_EXAMPLES.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => void onExecuteDecode(sample)}
            className="px-2.5 py-0.5 font-mono text-sm text-blue-400 hover:text-blue-300 bg-[#090B0F] border border-[#222834] hover:border-blue-500/40 rounded transition-colors cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Single-code lookup result */}
      {singleResult && (() => {
        const exactJump = singleResult.exactMatch
          ? analyzeJumpSize({
              size: singleResult.exactMatch.size,
              code:
                singleResult.exactMatch.jachrisCode ||
                singleResult.exactMatch.gatesCode ||
                singleResult.exactMatch.supplierItemCode ||
                singleResult.exactMatch.regularCode,
              description: singleResult.exactMatch.description,
              connectionType: singleResult.exactMatch.connectionType,
            })
          : null;
        const isJumpSizeResult = Boolean(
          exactJump?.isJumpSize || singleResult.patternInterpretation?.isJumpSize
        );
        return (
        <div className="pt-4 border-t border-[#1E2430] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {singleResult.exactMatch ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span className="text-base font-semibold text-white">
                {MATCH_TYPE_LABELS[singleResult.matchType]}
              </span>
              {isJumpSizeResult && (
                <span className="px-2 py-0.5 text-xs font-medium bg-amber-950/60 text-amber-300 border border-amber-700/50 rounded">
                  Jump size
                </span>
              )}
              {(singleResult.exactMatch?.brand || singleResult.patternInterpretation?.detectedBrand) && (
                <>
                  <span className="text-sm text-slate-400">·</span>
                  <span className="text-sm font-medium text-blue-300">
                    Brand: {singleResult.exactMatch?.brand || singleResult.patternInterpretation?.detectedBrand}
                  </span>
                </>
              )}
              <span className="text-sm text-slate-400">·</span>
              <span className="text-sm font-mono text-slate-300">
                Confidence: {singleResult.confidence}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {onFlagSingle && (
                <button
                  type="button"
                  disabled={singleFlagged}
                  onClick={onFlagSingle}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                    singleFlagged
                      ? 'bg-amber-950/50 border-amber-700/60 text-amber-300 cursor-default'
                      : 'bg-[#090B0F] hover:bg-[#181D28] border-[#262D3B] text-slate-300 hover:text-amber-300 cursor-pointer'
                  }`}
                  title="Flag this result for Main Admin investigation"
                >
                  {singleFlagged ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-amber-400" />
                      <span>Flagged</span>
                    </>
                  ) : (
                    <>
                      <Flag className="w-3.5 h-3.5" />
                      <span>Flag for review</span>
                    </>
                  )}
                </button>
              )}
              {singleResult.exactMatch && (
                <button
                  type="button"
                  onClick={() => onOpenFittingDetail(singleResult.exactMatch!)}
                  className="text-sm font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Open full record
                </button>
              )}
            </div>
          </div>

          {singleResult.autoAddedFitting && (
            <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                High-confidence match automatically added to the{' '}
                <strong className="text-white">{singleResult.autoAddedFitting.category || 'Fittings'}</strong>{' '}
                catalogue.
              </span>
            </div>
          )}

          {singleResult.warning && (
            <div className="p-3 bg-amber-950/30 border border-amber-800/50 rounded-md text-sm text-amber-200 space-y-1">
              <div className="font-medium">{singleResult.warning}</div>
              {singleResult.missingFields.length > 0 && (
                <div className="text-amber-300/90">
                  Missing data: {singleResult.missingFields.join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* Exact Match Detail Grid */}
          {singleResult.exactMatch && (
            <div className="bg-[#090B0F] border border-[#222834] rounded-md p-4 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2.5 border-b border-[#1A202C]">
                <div className="text-base font-medium text-white">
                  {singleResult.exactMatch.description || 'No description recorded'}
                </div>
                <div className="flex items-center gap-3">
                  {singleResult.exactMatch.brand && (
                    <span className="text-xs font-mono text-blue-300">
                      {singleResult.exactMatch.brand}
                    </span>
                  )}
                  {singleResult.exactMatch.isSample && (
                    <span className="text-xs text-amber-400">Sample starter record</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  {
                    label: 'Hazmat / Brand / Supplier code',
                    val: singleResult.exactMatch.supplierItemCode,
                    highlight: true,
                  },
                  { label: 'Item code', val: singleResult.exactMatch.jachrisCode },
                  { label: 'Regular code', val: singleResult.exactMatch.regularCode },
                  { label: 'Gates code', val: singleResult.exactMatch.gatesCode },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#12161F] border border-[#1E2430] rounded min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-400">{item.label}</div>
                      <div
                        className={`text-sm font-mono mt-0.5 break-all ${
                          item.val
                            ? item.highlight
                              ? 'text-blue-300 font-medium'
                              : 'text-slate-100'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.val || '—'}
                      </div>
                    </div>
                    {item.val && (
                      <button
                        type="button"
                        onClick={() => onCopy(item.label, item.val)}
                        className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer shrink-0"
                        title={`Copy ${item.label}`}
                      >
                        {copiedCode === item.label ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {[
                  { label: 'Category', val: singleResult.exactMatch.category },
                  { label: 'Size', val: singleResult.exactMatch.size, mono: true },
                  { label: 'Angle', val: singleResult.exactMatch.angle },
                  { label: 'Hose type', val: singleResult.exactMatch.hoseType },
                  { label: 'Thread type', val: singleResult.exactMatch.threadType },
                  { label: 'Connection type', val: singleResult.exactMatch.connectionType },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="px-3 py-2.5 bg-[#10141C] border border-[#1B212C] rounded min-w-0"
                  >
                    <div className="text-xs text-slate-400">{item.label}</div>
                    <div
                      className={`text-sm mt-0.5 break-words ${
                        item.val
                          ? item.mono
                            ? 'font-mono text-slate-100'
                            : 'text-slate-100'
                          : 'text-slate-600'
                      }`}
                    >
                      {item.val || '—'}
                    </div>
                  </div>
                ))}
              </div>

              {singleResult.exactMatch.technicalNotes && (
                <div className="text-sm text-slate-400 pt-1">
                  Notes: <span className="text-slate-300">{singleResult.exactMatch.technicalNotes}</span>
                </div>
              )}
            </div>
          )}

          {/* Partial Matches List */}
          {singleResult.partialMatches.length > 0 && (
            <ScrollableContainer
              direction="both"
              maxHeightClass="max-h-[55vh]"
              className="border border-[#222834] rounded-md overflow-hidden"
            >
              <table className="w-max min-w-full text-left text-sm">
                <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Description</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Hazmat code</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item code</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2330]">
                  {singleResult.partialMatches.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => onOpenFittingDetail(m)}
                      className="hover:bg-white/[0.03] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{m.description}</td>
                      <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                        {m.supplierItemCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                        {m.jachrisCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">{m.regularCode || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">{m.gatesCode || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollableContainer>
          )}

          {/* Hazmat Stock Cross-Reference Matches */}
          {singleResult.hazmatStockMatches && singleResult.hazmatStockMatches.length > 0 && (
            <div className="space-y-2 min-w-0">
              <div className="text-sm font-medium text-slate-300">
                Hazmat Stock Cross-References ({singleResult.hazmatStockMatches.length})
              </div>
              <ScrollableContainer
                direction="both"
                maxHeightClass="max-h-[55vh]"
                className="border border-[#222834] rounded-md overflow-hidden"
              >
                <table className="w-max min-w-full text-left text-sm">
                  <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item description</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Hazmat code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Stock code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Customer stock code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Section</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2330]">
                    {singleResult.hazmatStockMatches.map((st) => (
                      <tr key={st.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{st.itemDescription || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                          {st.hazmatCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                          {st.stockCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                          {st.customerStockCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{st.section || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableContainer>
            </div>
          )}

          {/* Cross-Brand Equivalent Catalogue Records */}
          {singleResult.crossBrandMatches && singleResult.crossBrandMatches.length > 0 && (
            <div className="space-y-2 min-w-0">
              <div className="text-sm font-medium text-slate-300">
                Cross-Brand Equivalents ({singleResult.crossBrandMatches.length})
              </div>
              <ScrollableContainer
                direction="both"
                maxHeightClass="max-h-[40vh]"
                className="border border-[#222834] rounded-md overflow-hidden"
              >
                <table className="w-max min-w-full text-left text-sm">
                  <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Brand</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Description</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Hazmat / Supplier code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2330]">
                    {singleResult.crossBrandMatches.map((m) => (
                      <tr
                        key={`cb-${m.id}`}
                        onClick={() => onOpenFittingDetail(m)}
                        className="hover:bg-white/[0.03] cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-medium text-blue-300 whitespace-nowrap">
                          {m.brand || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{m.description}</td>
                        <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                          {m.supplierItemCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-100 whitespace-nowrap">
                          {m.jachrisCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                          {m.regularCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                          {m.gatesCode || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableContainer>
            </div>
          )}

          {/* Deterministic Pattern Interpretation */}
          {singleResult.patternInterpretation && !singleResult.exactMatch && (
            <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-sm font-medium text-slate-200">
                    Multi-Brand Hydraulic Pattern Breakdown
                  </div>
                  {singleResult.patternInterpretation.isJumpSize && (
                    <span className="px-2 py-0.5 text-xs font-medium bg-amber-950/60 text-amber-300 border border-amber-700/50 rounded">
                      {singleResult.patternInterpretation.jumpSizeLabel || 'Jump size'}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {singleResult.patternInterpretation.recommendedCategory && (
                    <span className="text-xs font-medium text-emerald-300">
                      Category: {singleResult.patternInterpretation.recommendedCategory}
                    </span>
                  )}
                  {singleResult.patternInterpretation.detectedBrand && (
                    <span className="text-xs font-mono text-blue-300">
                      Detected Nomenclature: {singleResult.patternInterpretation.detectedBrand}
                    </span>
                  )}
                </div>
              </div>
              {singleResult.patternInterpretation.classificationSummary && (
                <div className="text-sm font-medium text-slate-200">
                  {singleResult.patternInterpretation.classificationSummary}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {singleResult.patternInterpretation.tokenBreakdown.map((t, idx) => (
                  <div
                    key={`${t.token}-${idx}`}
                    className="px-3 py-1 bg-[#12161F] border border-[#222834] rounded text-sm"
                  >
                    <span className="font-mono text-blue-400">{t.token}</span>
                    <span className="text-slate-500 mx-1.5">→</span>
                    <span className="text-slate-300">{t.meaning}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm text-slate-400">{singleResult.patternInterpretation.reasoning}</p>
            </div>
          )}

          {/* Similar Catalogue Records + Admin Add Option when Not Found */}
          {!singleResult.exactMatch && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {singleResult.similarMatches.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
                  <span>Similar catalogue records:</span>
                  {singleResult.similarMatches.map((sim) => (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => onOpenFittingDetail(sim)}
                      className="font-mono text-blue-400 hover:underline cursor-pointer"
                    >
                      {sim.jachrisCode || sim.regularCode || sim.gatesCode || sim.supplierItemCode}
                    </button>
                  ))}
                </div>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenAddFitting({
                      jachrisCode: singleResult.query,
                      category: singleResult.patternInterpretation?.recommendedCategory || 'Adapter / plug',
                      size: singleResult.patternInterpretation?.detectedSize || '',
                      angle: singleResult.patternInterpretation?.detectedAngle || 'Straight',
                      hoseType: singleResult.patternInterpretation?.detectedHoseType || '',
                      threadType: singleResult.patternInterpretation?.detectedStandard || '',
                      connectionType:
                        singleResult.patternInterpretation?.detectedConnectionType || '',
                      description:
                        singleResult.patternInterpretation?.classificationSummary || '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add "{singleResult.query}" to catalogue
                </button>
              )}
            </div>
          )}
        </div>
        );
      })()}

      {/* Recent searches strip */}
      {searchHistory.length > 0 && (
        <div className="pt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <History className="w-4 h-4" />
          <span>Recent:</span>
          {searchHistory.slice(0, 6).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void onExecuteDecode(item.query)}
              className="font-mono text-slate-300 hover:text-blue-400 transition-colors cursor-pointer"
            >
              {item.query}
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
