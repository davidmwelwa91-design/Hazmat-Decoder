import React from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Flag,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  AiOrderLineResult,
  FittingInput,
  HazmatPriceRecord,
} from '../../types/fitting';
import { analyzeJumpSize } from '../../lib/jumpSize';
import { ScrollableContainer } from '../ScrollableContainer';

interface OrderBatchDecoderPanelProps {
  orderText: string;
  onOrderTextChange: (val: string) => void;
  ocrInputRef: React.RefObject<HTMLInputElement | null>;
  ocrFileName: string | null;
  lastOcrFile: File | null;
  lastOcrIsImage: boolean;
  ocrLoading: boolean;
  ocrRawText: string | null;
  showRawOcr: boolean;
  onToggleRawOcr: () => void;
  ocrOrientationNote: string | null;
  onOcrFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onRotateAndReread: () => Promise<void>;
  onClearOrder: () => void;
  aiLoading: boolean;
  aiError: string | null;
  onAiDecode: () => Promise<void>;
  aiResults: AiOrderLineResult[];
  flaggedRowNumbers?: number[];
  onFlagRow?: (row: AiOrderLineResult) => void;
  autoAddedCount: number;
  autoAddedCategories: string[];
  canViewPrices: boolean;
  isAdmin: boolean;
  hazmatPricesCount: number;
  onOpenImportModal: (initialTab?: 'stock' | 'fittings' | 'hazmat-prices' | 'history') => void;
  onTriggerAiExport: (format: 'csv' | 'xlsx') => Promise<void>;
  resolveHazmatPriceRecord: (row: AiOrderLineResult) => HazmatPriceRecord | undefined;
  resolveMiningPrice: (row: AiOrderLineResult) => {
    unitPrice: number | null;
    currency?: string;
    uom?: string;
  };
  onUpdateRowClientQty: (lineNumber: number, rawValue: string) => void;
  onOpenQuickPriceEditor: (row: AiOrderLineResult) => void;
  copiedCode: string | null;
  onCopy: (key: string, val: string) => void;
  onOpenAddFitting: (prefill?: Partial<FittingInput>) => void;
  canSaveSingleHazmatPrice: boolean;
  onAddBatchToQuote?: () => void;
  onAddRowToQuote?: (row: AiOrderLineResult) => void;
}

export const OrderBatchDecoderPanel: React.FC<OrderBatchDecoderPanelProps> = ({
  orderText,
  onOrderTextChange,
  ocrInputRef,
  ocrFileName,
  lastOcrFile,
  lastOcrIsImage,
  ocrLoading,
  ocrRawText,
  showRawOcr,
  onToggleRawOcr,
  ocrOrientationNote,
  onOcrFileUpload,
  onRotateAndReread,
  onClearOrder,
  aiLoading,
  aiError,
  onAiDecode,
  aiResults,
  flaggedRowNumbers = [],
  onFlagRow,
  autoAddedCount,
  autoAddedCategories,
  canViewPrices,
  isAdmin,
  hazmatPricesCount,
  onOpenImportModal,
  onTriggerAiExport,
  resolveHazmatPriceRecord,
  resolveMiningPrice,
  onUpdateRowClientQty,
  onOpenQuickPriceEditor,
  copiedCode,
  onCopy,
  onOpenAddFitting,
  canSaveSingleHazmatPrice,
  onAddBatchToQuote,
  onAddRowToQuote,
}) => {
  const hasResults = aiResults.length > 0;
  const matchedCount = aiResults.filter(
    (r) => (r.matchSource === 'CATALOGUE_EXACT' && !r.uncertain) || r.autoAddedToCatalogue
  ).length;
  const notFoundCount = aiResults.filter((r) => r.matchSource === 'NOT_FOUND').length;
  const reviewCount = aiResults.length - matchedCount - notFoundCount;

  return (
    <section
      aria-label="Batch order decoder"
      className="bg-surface-1 border border-line rounded-lg p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <h2 className="text-lg font-display font-semibold text-text">Batch Order &amp; OCR Decoder</h2>
          </div>
          <p className="text-sm text-text-muted mt-1 max-w-3xl leading-relaxed">
            Paste order lines or upload a requisition scan, one item per line, such as{' '}
            <span className="font-mono text-text">12GS12FLH90M</span>. Matched items resolve directly against the catalogue and stocked cross-references.
          </p>
        </div>

        {hasResults && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canViewPrices && isAdmin && (
              <button
                type="button"
                onClick={() => onOpenImportModal('hazmat-prices')}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-surface-2 hover:bg-line text-brand-700 dark:text-brand-300 border border-line rounded-md transition-colors cursor-pointer"
              >
                Manage Client Prices ({hazmatPricesCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => void onTriggerAiExport('csv')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {canViewPrices ? 'Export CSV (Pricing...)' : 'Export CSV'}
            </button>
            {onAddBatchToQuote && (
              <button
                type="button"
                onClick={onAddBatchToQuote}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-600/10 hover:bg-brand-600/20 border border-brand-600/35 dark:border-brand-500/40 rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add All to Quote</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void onTriggerAiExport('xlsx')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {canViewPrices ? 'Export Excel (Pricing...)' : 'Export Excel'}
            </button>
          </div>
        )}
      </div>

      {/* 1. Document Upload & OCR + 2. Multiline Order Lines Textarea */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch min-w-0">
        <div className="min-w-0 bg-surface-0 border border-line rounded-lg p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="text-sm font-semibold text-text">1. Document upload (OCR)</div>
            <p className="text-xs text-text-muted mt-1 leading-relaxed">
              Upload PDF order sheets, scanned requisitions, or photos in any orientation. Extracted lines populate the editor for verification.
            </p>
          </div>

          <input
            ref={ocrInputRef}
            id="ocr-document-upload"
            type="file"
            accept="application/pdf,image/*,.txt,.csv"
            onChange={(e) => void onOcrFileUpload(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={ocrLoading}
            onClick={() => ocrInputRef.current?.click()}
            className="w-full min-h-[88px] py-5 px-3 border border-dashed border-line hover:border-brand-600/70 dark:hover:border-brand-400/70 rounded-md bg-surface-1 text-center transition-colors cursor-pointer disabled:opacity-60"
          >
            {ocrLoading ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 text-brand-600 dark:text-brand-400 animate-spin" />
                <span className="text-sm text-text-muted">Reading &amp; auto-orienting document...</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <Upload className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <span className="text-sm font-medium text-text">
                  {ocrFileName ? `Uploaded: ${ocrFileName}` : 'Upload PDF, Photo or Scan'}
                </span>
                <span className="text-xs text-text-muted">PDF · PNG · JPG · WEBP · Any orientation</span>
              </div>
            )}
          </button>

          {(ocrRawText || ocrOrientationNote) && (
            <div className="space-y-1.5">
              {ocrOrientationNote && (
                <div className="text-xs text-text-muted leading-snug">{ocrOrientationNote}</div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {ocrRawText && (
                  <button
                    type="button"
                    onClick={onToggleRawOcr}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {showRawOcr ? 'Hide raw OCR text' : 'Inspect raw OCR text'}
                  </button>
                )}
                {lastOcrFile && lastOcrIsImage && (
                  <button
                    type="button"
                    disabled={ocrLoading}
                    onClick={() => void onRotateAndReread()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Rotate 90° &amp; re-read
                  </button>
                )}
              </div>
              {showRawOcr && ocrRawText && (
                <pre className="p-2.5 bg-surface-1 border border-line rounded-md text-xs font-mono text-text-muted max-h-36 overflow-y-auto whitespace-pre-wrap">
                  {ocrRawText}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 min-w-0 flex flex-col space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ai-order-lines" className="text-sm font-semibold text-text">
              2. Codes or order lines (one per line)
            </label>
            <span className="text-xs font-mono tabular-nums text-text-muted">
              {orderText.split(/\r?\n/).filter((l) => l.trim()).length} line(s)
            </span>
          </div>

          <textarea
            id="ai-order-lines"
            rows={6}
            value={orderText}
            onChange={(e) => onOrderTextChange(e.target.value)}
            placeholder={`2x Hose Assembly 3/4" 4SH w/ 12GS12FLH90M\nCDGMSLH9S25025\nNIP 06J08N\n10G-10FORFS45`}
            className="w-full flex-1 px-3.5 py-2.5 bg-surface-2 border border-line rounded-md text-sm font-mono text-text placeholder:text-text-muted focus:outline-none focus:border-brand-600 dark:focus:border-brand-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onOrderTextChange(
                    '2x 3/4" 4SH Hydraulic Hose End 12GS12FLH90M\nCDGMSLH9S25025\nNIP 06J08N\n16G16FL90S'
                  )
                }
                className="text-xs font-medium text-text-muted hover:text-brand-700 dark:hover:text-brand-400 cursor-pointer"
              >
                Load sample order lines
              </button>
              {orderText && (
                <>
                  <span className="text-text-muted">·</span>
                  <button
                    type="button"
                    onClick={onClearOrder}
                    className="text-xs font-medium text-text-muted hover:text-text cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void onAiDecode()}
              className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                hasResults
                  ? 'bg-surface-2 hover:bg-line text-text border border-line'
                  : 'bg-brand-600 hover:bg-brand-700 text-white'
              }`}
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Decoding order...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {hasResults ? 'Re-decode lines' : 'Decode'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {aiError && (
        <div className="flex items-start gap-2.5 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-sm text-red-800 dark:text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{aiError}</span>
        </div>
      )}

      {/* Structured AI Decoding Results Table */}
      {hasResults && (
        <div className="space-y-3 pt-2 border-t border-line">
          {autoAddedCount > 0 && (
            <div className="flex items-center gap-2.5 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-sm text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Automatically added <strong>{autoAddedCount}</strong> high-confidence match(es) to the{' '}
                {autoAddedCategories.length > 0 ? (
                  <strong className="text-text">{autoAddedCategories.join(', ')}</strong>
                ) : (
                  'matching'
                )}{' '}
                catalogue {autoAddedCategories.length === 1 ? 'category' : 'categories'}.
              </span>
            </div>
          )}

          {/* Status Summary Bar with Icon + Text */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-mono font-semibold text-text tabular-nums">
                {aiResults.length} line(s)
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {matchedCount} Matched
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {reviewCount} Needs Review
              </span>
              <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400 font-medium tabular-nums">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                {notFoundCount} Not Found
              </span>
              {autoAddedCount > 0 && (
                <span className="text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                  · {autoAddedCount} auto-added
                </span>
              )}
            </div>
            <span>Catalogue database remains source of truth</span>
          </div>

          <ScrollableContainer
            direction="both"
            maxHeightClass="max-h-[65vh]"
            className="border border-line rounded-lg overflow-hidden"
          >
            <table className="w-max min-w-full text-left text-xs sm:text-sm">
              <thead className="bg-surface-0 text-text-muted border-b border-line sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">#</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Row State</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Description</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Supplier Code</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Qty</th>
                  {canViewPrices && (
                    <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Client / Stock Price</th>
                  )}
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Item code</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Regular code</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Gates code</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Size</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Angle</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap">Hose type</th>
                  <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-xs whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {aiResults.map((row) => {
                  const qty =
                    typeof row.clientQty === 'number' && Number.isFinite(row.clientQty)
                      ? row.clientQty
                      : 1;
                  const hp = canViewPrices ? resolveHazmatPriceRecord(row) : undefined;
                  const mp = canViewPrices ? resolveMiningPrice(row) : { unitPrice: null };

                  const isMatched =
                    (row.matchSource === 'CATALOGUE_EXACT' && !row.uncertain) ||
                    Boolean(row.autoAddedToCatalogue);
                  const isNotFound = row.matchSource === 'NOT_FOUND';

                  return (
                    <tr
                      key={row.lineNumber}
                      className={
                        isNotFound
                          ? 'bg-red-50/70 dark:bg-red-950/15 hover:bg-red-100/70 dark:hover:bg-red-950/25'
                          : !isMatched
                            ? 'bg-amber-50/70 dark:bg-amber-950/10 hover:bg-amber-100/70 dark:hover:bg-amber-950/20'
                            : 'hover:bg-surface-2'
                      }
                    >
                      <td className="px-3 py-2.5 font-mono tabular-nums text-text-muted">
                        {row.lineNumber}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {isMatched ? (
                          <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Matched</span>
                          </div>
                        ) : isNotFound ? (
                          <div className="inline-flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-400">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Not Found</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>Needs Review</span>
                          </div>
                        )}
                        <div className="text-xs font-mono text-text-muted mt-0.5">
                          {row.autoAddedToCatalogue
                            ? 'Auto-added'
                            : row.matchSource === 'CATALOGUE_EXACT'
                              ? `Exact · ${row.confidence}`
                              : row.matchSource === 'PATTERN_BASED'
                                ? `Pattern · ${row.confidence}`
                                : row.matchSource === 'AI_ASSISTED'
                                  ? `AI · ${row.confidence}`
                                  : 'Unresolved'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 min-w-[220px] max-w-[340px]">
                        <div className="text-text font-medium">
                          {row.fittingDescription || row.originalLine}
                        </div>
                        {(row.brand || row.category) && (
                          <div className="text-xs text-brand-700 dark:text-brand-300 mt-0.5">
                            {[row.brand ? `Brand: ${row.brand}` : '', row.category ? `Category: ${row.category}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {row.uncertaintyReason && (
                          <div className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                            {row.uncertaintyReason}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-medium text-brand-700 dark:text-brand-300 whitespace-nowrap">
                        {row.supplierItemCode || <span className="text-text-muted font-normal">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label={`Client quantity for line ${row.lineNumber}`}
                          value={qty}
                          onChange={(e) => onUpdateRowClientQty(row.lineNumber, e.target.value)}
                          className="w-20 px-2 py-1 bg-surface-2 border border-line rounded-md text-xs font-mono tabular-nums text-text focus:outline-none focus:border-brand-600 dark:focus:border-brand-400"
                        />
                      </td>
                      {canViewPrices && (
                        <td className="px-3 py-2.5 whitespace-nowrap text-xs font-mono tabular-nums">
                          <div className="space-y-1">
                            {hp ? (
                              <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                                <span>
                                  Client: {hp.currency} {hp.unitPrice.toFixed(2)}/{hp.uom || 'EA'}
                                </span>
                                {isAdmin && canSaveSingleHazmatPrice && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenQuickPriceEditor(row)}
                                    className="text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                )}
                              </div>
                            ) : (
                              isAdmin &&
                              canSaveSingleHazmatPrice && (
                                <button
                                  type="button"
                                  onClick={() => onOpenQuickPriceEditor(row)}
                                  className="text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                                >
                                  + Set client price
                                </button>
                              )
                            )}
                            {mp.unitPrice !== null && (
                              <div className="text-text-muted">
                                MN: {mp.currency || 'USD'} {mp.unitPrice.toFixed(2)}/{mp.uom || 'EA'}
                              </div>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="px-3 py-2.5 font-mono text-text whitespace-nowrap">
                        {row.jachrisCode || <span className="text-text-muted">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-text-muted whitespace-nowrap">
                        {row.regularCode || <span className="text-text-muted">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-text-muted whitespace-nowrap">
                        {row.gatesCode || <span className="text-text-muted">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-text whitespace-nowrap">
                        <div>{row.size || '—'}</div>
                        {analyzeJumpSize({
                          size: row.size,
                          code:
                            row.extractedCode ||
                            row.jachrisCode ||
                            row.supplierItemCode ||
                            row.gatesCode ||
                            row.regularCode,
                          description: row.fittingDescription || row.originalLine,
                          connectionType: row.connectionType,
                        }).isJumpSize && (
                          <div className="text-xs font-sans font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                            Jump size
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">
                        {row.angle || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">
                        {row.hoseType || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                        {onAddRowToQuote && (
                          <button
                            type="button"
                            onClick={() => onAddRowToQuote(row)}
                            aria-label={`Add row ${row.lineNumber} to quote`}
                            className="p-1.5 text-brand-700 dark:text-brand-300 hover:bg-surface-2 rounded cursor-pointer"
                            title="Add to Quote / RFQ"
                          >
                            <Plus className="w-4 h-4 inline" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onCopy(
                              `ai-${row.lineNumber}`,
                              [
                                row.brand,
                                row.fittingDescription,
                                row.supplierItemCode,
                                row.jachrisCode,
                                row.regularCode,
                                row.gatesCode,
                              ]
                                .filter(Boolean)
                                .join(' | ')
                            )
                          }
                          aria-label={`Copy decoded row ${row.lineNumber}`}
                          className="p-1.5 text-text-muted hover:text-brand-700 dark:hover:text-brand-400 cursor-pointer rounded"
                          title="Copy decoded row"
                        >
                          {copiedCode === `ai-${row.lineNumber}` ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 inline" />
                          ) : (
                            <Copy className="w-4 h-4 inline" />
                          )}
                        </button>
                        {onFlagRow && (
                          <button
                            type="button"
                            disabled={flaggedRowNumbers.includes(row.lineNumber)}
                            onClick={() => onFlagRow(row)}
                            aria-label={
                              flaggedRowNumbers.includes(row.lineNumber)
                                ? `Line ${row.lineNumber} flagged`
                                : `Flag line ${row.lineNumber} for review`
                            }
                            className={`p-1.5 rounded ${
                              flaggedRowNumbers.includes(row.lineNumber)
                                ? 'text-amber-600 dark:text-amber-400 cursor-default'
                                : 'text-text-muted hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer'
                            }`}
                            title={
                              flaggedRowNumbers.includes(row.lineNumber)
                                ? 'Flagged for Main Admin review'
                                : 'Flag line for Main Admin review'
                            }
                          >
                            {flaggedRowNumbers.includes(row.lineNumber) ? (
                              <Check className="w-4 h-4 inline" />
                            ) : (
                              <Flag className="w-4 h-4 inline" />
                            )}
                          </button>
                        )}
                        {isAdmin && row.matchSource !== 'CATALOGUE_EXACT' && !row.autoAddedToCatalogue && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAddFitting({
                                jachrisCode: row.jachrisCode || row.extractedCode,
                                regularCode: row.regularCode,
                                gatesCode: row.gatesCode,
                                supplierItemCode: row.supplierItemCode,
                                brand: row.brand || '',
                                category: row.category || 'Adapter / plug',
                                description: row.fittingDescription,
                                size: row.size,
                                angle: row.angle,
                                hoseType: row.hoseType,
                                threadType: row.threadType,
                                connectionType: row.connectionType,
                                technicalNotes: row.notes,
                              })
                            }
                            className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                          >
                            + Save
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollableContainer>
        </div>
      )}
    </section>
  );
};

