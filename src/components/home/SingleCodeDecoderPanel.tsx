import React from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  History,
  Plus,
  ScanLine,
  Search,
  X,
  XCircle,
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
  EXACT_SUPPLIER: 'Exact Supplier / Cross-Ref Code Match',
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
  onOpenBarcodeScan?: () => void;
  onAddToQuote?: (result: SingleDecodeResult) => void;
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
  onOpenBarcodeScan,
  onAddToQuote,
}) => {
  return (
    <section
      aria-label="Single code decoder"
      className="bg-surface-1 border border-line rounded-lg p-5 sm:p-6 space-y-4"
    >
      <div>
        <label htmlFor="single-code-input" className="block text-xl font-display font-semibold text-text tracking-tight">
          Decode a part or fitting code
        </label>
        <p className="text-sm text-text-muted mt-0.5">
          Instant cross-reference across Jachris, Regular, Gates, Parker, Fluiconnecto, Alfagomma, Aeroquip, Manuli, CAT/Komatsu OEM, and Mining Stock.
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
          <Search className="w-5 h-5 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="single-code-input"
            type="text"
            autoFocus
            value={singleQuery}
            onChange={(e) => onSingleQueryChange(e.target.value)}
            placeholder="Enter any brand or supplier code, e.g. CDGMSLH9S25025, 10643-8-8, 2TJ/16, T2SN-08..."
            className="w-full min-h-[48px] pl-11 pr-11 py-3 bg-surface-2 border border-line rounded-lg text-base font-mono text-text placeholder:text-text-muted focus:outline-none focus:border-brand-400"
          />
          {singleQuery && (
            <button
              type="button"
              onClick={onClearResult}
              aria-label="Clear code input"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-surface-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {onOpenBarcodeScan && (
          <button
            type="button"
            onClick={onOpenBarcodeScan}
            title="Scan barcode or QR label"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanLine className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Scan</span>
          </button>
        )}
        <button
          type="submit"
          className="min-h-[48px] px-6 py-3 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Decode code
        </button>
      </form>

      {/* Quick example triggers */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
        <span className="font-medium">Try:</span>
        {QUICK_EXAMPLES.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => void onExecuteDecode(sample)}
            className="min-h-[32px] px-2.5 py-1 font-mono text-xs text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 bg-surface-0 border border-line hover:border-brand-600/50 dark:hover:border-brand-400/50 rounded-md transition-colors cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Single-code lookup result directly beneath search input */}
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
        const isNotFound = !singleResult.exactMatch && singleResult.matchType === 'NOT_FOUND';

        return (
        <div className="pt-4 border-t border-line space-y-4">
          {/* Status & Action Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {singleResult.exactMatch ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{MATCH_TYPE_LABELS[singleResult.matchType]}</span>
                </span>
              ) : isNotFound ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-400">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{MATCH_TYPE_LABELS[singleResult.matchType]}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{MATCH_TYPE_LABELS[singleResult.matchType]}</span>
                </span>
              )}

              {isJumpSizeResult && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 rounded-md">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Jump size
                </span>
              )}

              {(singleResult.exactMatch?.brand || singleResult.patternInterpretation?.detectedBrand) && (
                <>
                  <span className="text-xs text-text-muted">·</span>
                  <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                    {singleResult.exactMatch?.brand || singleResult.patternInterpretation?.detectedBrand}
                  </span>
                </>
              )}
              <span className="text-xs text-text-muted">·</span>
              <span className="text-xs font-mono text-text-muted">
                Confidence: {singleResult.confidence}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onFlagSingle && (
                <button
                  type="button"
                  disabled={singleFlagged}
                  onClick={onFlagSingle}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                    singleFlagged
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 cursor-default'
                      : 'bg-surface-0 hover:bg-surface-2 border-line text-text-muted hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer'
                  }`}
                  title="Flag this result for Main Admin investigation"
                >
                  {singleFlagged ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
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
              {singleResult.exactMatch && onAddToQuote && (
                <button
                  type="button"
                  onClick={() => onAddToQuote(singleResult)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-600/10 hover:bg-brand-600/20 border border-brand-600/35 dark:border-brand-500/40 rounded-md transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Quote</span>
                </button>
              )}
              {singleResult.exactMatch && (
                <button
                  type="button"
                  onClick={() => onOpenFittingDetail(singleResult.exactMatch!)}
                  className="px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 bg-surface-0 hover:bg-surface-2 border border-line rounded-md transition-colors cursor-pointer"
                >
                  Open full record
                </button>
              )}
            </div>
          </div>

          {singleResult.autoAddedFitting && (
            <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-sm text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                High-confidence match automatically added to the{' '}
                <strong className="text-text">{singleResult.autoAddedFitting.category || 'Fittings'}</strong>{' '}
                catalogue.
              </span>
            </div>
          )}

          {/* ANSWER FIRST: Exact Matched Fitting, Brand Cross-Reference, Thread & Size */}
          {singleResult.exactMatch && (
            <div className="bg-surface-0 border border-line rounded-lg p-4 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-line">
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wider font-semibold text-text-muted">
                    Matched Fitting
                  </div>
                  <div className="text-base font-semibold text-text mt-0.5">
                    {singleResult.exactMatch.description || 'No description recorded'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {singleResult.exactMatch.threadType && (
                    <span className="px-2.5 py-1 text-xs font-mono bg-surface-1 border border-line rounded-md text-text">
                      Thread: {singleResult.exactMatch.threadType}
                    </span>
                  )}
                  {singleResult.exactMatch.size && (
                    <span className="px-2.5 py-1 text-xs font-mono bg-surface-1 border border-line rounded-md text-text">
                      Size: {singleResult.exactMatch.size}
                    </span>
                  )}
                  {singleResult.exactMatch.isSample && (
                    <span className="text-xs text-amber-700 dark:text-amber-400">Sample starter record</span>
                  )}
                </div>
              </div>

              {/* Brand Cross-Reference Strip */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">
                  Brand Cross-Reference
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {[
                    {
                      label: 'Supplier / Cross-Ref Code',
                      val: singleResult.exactMatch.supplierItemCode,
                      highlight: true,
                    },
                    { label: 'Item / Jachris Code', val: singleResult.exactMatch.jachrisCode },
                    { label: 'Regular Code', val: singleResult.exactMatch.regularCode },
                    { label: 'Gates Code', val: singleResult.exactMatch.gatesCode },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 bg-surface-1 border border-line rounded-md min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-text-muted">{item.label}</div>
                        <div
                          className={`text-sm font-mono mt-0.5 break-all ${
                            item.val
                              ? item.highlight
                                ? 'text-brand-700 dark:text-brand-300 font-medium'
                                : 'text-text'
                              : 'text-text-muted'
                          }`}
                        >
                          {item.val || '—'}
                        </div>
                      </div>
                      {item.val && (
                        <button
                          type="button"
                          onClick={() => onCopy(item.label, item.val)}
                          aria-label={`Copy ${item.label}`}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded text-text-muted hover:text-brand-700 dark:hover:text-brand-400 cursor-pointer shrink-0"
                          title={`Copy ${item.label}`}
                        >
                          {copiedCode === item.label ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Technical Detail Grid (Second) */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">
                  Specifications &amp; Geometry
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    { label: 'Thread type', val: singleResult.exactMatch.threadType },
                    { label: 'Size', val: singleResult.exactMatch.size, mono: true },
                    { label: 'Category', val: singleResult.exactMatch.category },
                    { label: 'Angle', val: singleResult.exactMatch.angle },
                    { label: 'Hose type', val: singleResult.exactMatch.hoseType },
                    { label: 'Connection', val: singleResult.exactMatch.connectionType },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="px-3 py-2.5 bg-surface-1 border border-line rounded-md min-w-0"
                    >
                      <div className="text-xs text-text-muted">{item.label}</div>
                      <div
                        className={`text-sm mt-0.5 break-words ${
                          item.val
                            ? item.mono
                              ? 'font-mono text-text'
                              : 'text-text'
                            : 'text-text-muted'
                        }`}
                      >
                        {item.val || '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {singleResult.exactMatch.technicalNotes && (
                <div className="text-xs text-text-muted pt-1 border-t border-line">
                  <span className="font-semibold uppercase tracking-wider">Notes:</span>{' '}
                  <span className="text-text">{singleResult.exactMatch.technicalNotes}</span>
                </div>
              )}
            </div>
          )}

          {/* ANSWER FIRST for Pattern / Unmatched queries when no exact match */}
          {singleResult.patternInterpretation && !singleResult.exactMatch && (
            <div className="p-4 bg-surface-0 border border-line rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
                <div className="min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                    Decoded Interpretation
                  </div>
                  <div className="text-base font-semibold text-text mt-0.5">
                    {singleResult.patternInterpretation.classificationSummary ||
                      'Multi-Brand Hydraulic Pattern Breakdown'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {singleResult.patternInterpretation.detectedStandard && (
                    <span className="px-2.5 py-1 text-xs font-mono bg-surface-1 border border-line rounded-md text-text">
                      Thread: {singleResult.patternInterpretation.detectedStandard}
                    </span>
                  )}
                  {singleResult.patternInterpretation.detectedSize && (
                    <span className="px-2.5 py-1 text-xs font-mono bg-surface-1 border border-line rounded-md text-text">
                      Size: {singleResult.patternInterpretation.detectedSize}
                    </span>
                  )}
                  {singleResult.patternInterpretation.recommendedCategory && (
                    <span className="px-2.5 py-1 text-xs font-medium bg-surface-1 border border-line rounded-md text-emerald-700 dark:text-emerald-300">
                      {singleResult.patternInterpretation.recommendedCategory}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {singleResult.patternInterpretation.tokenBreakdown.map((t, idx) => (
                  <div
                    key={`${t.token}-${idx}`}
                    className="px-3 py-1.5 bg-surface-1 border border-line rounded-md text-xs"
                  >
                    <span className="font-mono text-brand-700 dark:text-brand-400">{t.token}</span>
                    <span className="text-text-muted mx-1.5">→</span>
                    <span className="text-text">{t.meaning}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                {singleResult.patternInterpretation.reasoning}
              </p>
            </div>
          )}

          {singleResult.warning && (
            <div className="flex items-start gap-2.5 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-md text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-medium">{singleResult.warning}</div>
                {singleResult.missingFields.length > 0 && (
                  <div className="text-xs text-amber-800 dark:text-amber-300">
                    Missing data: {singleResult.missingFields.join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* DETAIL SECOND: Partial Matches List */}
          {singleResult.partialMatches.length > 0 && (
            <div className="space-y-2 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Partial Catalogue Matches ({singleResult.partialMatches.length})
              </div>
              <ScrollableContainer
                direction="both"
                maxHeightClass="max-h-[45vh]"
                className="border border-line rounded-md overflow-hidden"
              >
                <table className="w-max min-w-full text-left text-sm">
                  <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Description</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Supplier code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {singleResult.partialMatches.map((m) => (
                      <tr
                        key={m.id}
                        tabIndex={0}
                        onClick={() => onOpenFittingDetail(m)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenFittingDetail(m);
                          }
                        }}
                        className="hover:bg-surface-2 focus-visible:bg-surface-2 cursor-pointer"
                      >
                        <td className="px-4 py-2.5 text-text whitespace-nowrap">{m.description}</td>
                        <td className="px-4 py-2.5 font-mono text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {m.supplierItemCode || <span className="text-text-muted">—</span>}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text whitespace-nowrap">
                          {m.jachrisCode || <span className="text-text-muted">—</span>}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-muted whitespace-nowrap">{m.regularCode || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-text-muted whitespace-nowrap">{m.gatesCode || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableContainer>
            </div>
          )}

          {/* Hazmat Stock Cross-Reference Matches */}
          {singleResult.hazmatStockMatches && singleResult.hazmatStockMatches.length > 0 && (
            <div className="space-y-2 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Stock Cross-References ({singleResult.hazmatStockMatches.length})
              </div>
              <ScrollableContainer
                direction="both"
                maxHeightClass="max-h-[45vh]"
                className="border border-line rounded-md overflow-hidden"
              >
                <table className="w-max min-w-full text-left text-sm">
                  <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item description</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Supplier code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Stock code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Customer stock code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Section</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {singleResult.hazmatStockMatches.map((st) => (
                      <tr key={st.id} className="hover:bg-surface-2">
                        <td className="px-4 py-2.5 text-text whitespace-nowrap">{st.itemDescription || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {st.hazmatCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text whitespace-nowrap">
                          {st.stockCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-muted whitespace-nowrap">
                          {st.customerStockCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">{st.section || '—'}</td>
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
              <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Cross-Brand Equivalents ({singleResult.crossBrandMatches.length})
              </div>
              <ScrollableContainer
                direction="both"
                maxHeightClass="max-h-[40vh]"
                className="border border-line rounded-md overflow-hidden"
              >
                <table className="w-max min-w-full text-left text-sm">
                  <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Brand</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Description</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Supplier / Cross-Ref code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {singleResult.crossBrandMatches.map((m) => (
                      <tr
                        key={`cb-${m.id}`}
                        tabIndex={0}
                        onClick={() => onOpenFittingDetail(m)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenFittingDetail(m);
                          }
                        }}
                        className="hover:bg-surface-2 focus-visible:bg-surface-2 cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-medium text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {m.brand || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-text whitespace-nowrap">{m.description}</td>
                        <td className="px-4 py-2.5 font-mono text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {m.supplierItemCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text whitespace-nowrap">
                          {m.jachrisCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-muted whitespace-nowrap">
                          {m.regularCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-text-muted whitespace-nowrap">
                          {m.gatesCode || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableContainer>
            </div>
          )}

          {/* Similar Catalogue Records + Admin Add Option when Not Found */}
          {!singleResult.exactMatch && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {singleResult.similarMatches.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
                  <span>Similar catalogue records:</span>
                  {singleResult.similarMatches.map((sim) => (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => onOpenFittingDetail(sim)}
                      className="font-mono text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  Add &ldquo;{singleResult.query}&rdquo; to catalogue
                </button>
              )}
            </div>
          )}
        </div>
        );
      })()}

      {/* Recent searches strip */}
      {searchHistory.length > 0 && (
        <div className="pt-2 border-t border-line/60 flex flex-wrap items-center gap-2 text-xs text-text-muted">
          <History className="w-3.5 h-3.5" />
          <span>Recent:</span>
          {searchHistory.slice(0, 6).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void onExecuteDecode(item.query)}
              className="px-2 py-0.5 rounded bg-surface-0 border border-line font-mono text-text-muted hover:text-brand-700 dark:hover:text-brand-400 hover:border-brand-600/50 dark:hover:border-brand-400/50 transition-colors cursor-pointer"
            >
              {item.query}
            </button>
          ))}
        </div>
      )}
    </section>
  );
};

