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
  RotateCw,
  Sparkles,
  Upload,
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
}) => {
  return (
    <section className="bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-400" />
            <h2 className="text-lg font-semibold text-white">Decode with AI</h2>
          </div>
          <p className="text-sm text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Paste an order line or a code, one per line, such as a full description ending in{' '}
            <span className="font-mono text-slate-200">12GS12FLH90M</span>. The AI follows the
            pattern of the codes already in the catalogue.
          </p>
        </div>

        {aiResults.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canViewPrices && isAdmin && (
              <button
                type="button"
                onClick={() => onOpenImportModal('hazmat-prices')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#222938] text-blue-300 border border-blue-800/50 rounded-md cursor-pointer"
              >
                Manage Hazmat Prices ({hazmatPricesCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => void onTriggerAiExport('csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded-md cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {canViewPrices ? 'Export CSV (with Pricing...)' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={() => void onTriggerAiExport('xlsx')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {canViewPrices ? 'Export Excel (with Pricing...)' : 'Export Excel'}
            </button>
          </div>
        )}
      </div>

      {/* 1. Document Upload & OCR + 2. Multiline Order Lines Textarea */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch min-w-0">
        <div className="min-w-0 bg-[#090B0F] border border-[#222834] rounded-md p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="text-sm font-medium text-slate-200">1. Document upload (OCR)</div>
            <p className="text-sm text-slate-400 mt-1">
              Upload PDF order sheets, scanned requisitions, or photos in any orientation (portrait, landscape, rotated, or upside-down). Extracted lines populate the editor for verification.
            </p>
          </div>

          <input
            ref={ocrInputRef}
            type="file"
            accept="application/pdf,image/*,.txt,.csv"
            onChange={(e) => void onOcrFileUpload(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={ocrLoading}
            onClick={() => ocrInputRef.current?.click()}
            className="w-full py-5 px-3 border border-dashed border-[#2E3748] hover:border-blue-500/70 rounded-md bg-[#0E121A] text-center transition-colors cursor-pointer disabled:opacity-60"
          >
            {ocrLoading ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
                <span className="text-sm text-slate-300">Reading &amp; auto-orienting document...</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <Upload className="w-5 h-5 text-blue-400" />
                <span className="text-sm font-medium text-slate-200">
                  {ocrFileName ? `Uploaded: ${ocrFileName}` : 'Upload PDF, Photo or Scan'}
                </span>
                <span className="text-xs text-slate-500">PDF · PNG · JPG · WEBP · Any orientation</span>
              </div>
            )}
          </button>

          {(ocrRawText || ocrOrientationNote) && (
            <div className="space-y-1.5">
              {ocrOrientationNote && (
                <div className="text-xs text-slate-400 leading-snug">{ocrOrientationNote}</div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {ocrRawText && (
                  <button
                    type="button"
                    onClick={onToggleRawOcr}
                    className="inline-flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    {showRawOcr ? 'Hide raw OCR text' : 'Inspect raw OCR text'}
                  </button>
                )}
                {lastOcrFile && lastOcrIsImage && (
                  <button
                    type="button"
                    disabled={ocrLoading}
                    onClick={() => void onRotateAndReread()}
                    className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                    Rotate 90° &amp; re-read
                  </button>
                )}
              </div>
              {showRawOcr && ocrRawText && (
                <pre className="p-2.5 bg-[#12161F] border border-[#222834] rounded text-xs font-mono text-slate-300 max-h-36 overflow-y-auto whitespace-pre-wrap">
                  {ocrRawText}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 min-w-0 flex flex-col space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="ai-order-lines" className="text-sm font-medium text-slate-200">
              2. Codes or order lines (one per line — verify extracted text before decoding)
            </label>
            <span className="text-sm font-mono tabular-nums text-slate-500">
              {orderText.split(/\r?\n/).filter((l) => l.trim()).length} line(s)
            </span>
          </div>

          <textarea
            id="ai-order-lines"
            rows={6}
            value={orderText}
            onChange={(e) => onOrderTextChange(e.target.value)}
            placeholder={`2x Hose Assembly 3/4" 4SH w/ 12GS12FLH90M\nCDGMSLH9S25025\nNIP 06J08N\n10G-10FORFS45`}
            className="w-full flex-1 px-3.5 py-2.5 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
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
                className="text-sm text-slate-400 hover:text-blue-400 cursor-pointer"
              >
                Load sample order lines
              </button>
              {orderText && (
                <>
                  <span className="text-slate-600">·</span>
                  <button
                    type="button"
                    onClick={onClearOrder}
                    className="text-sm text-slate-400 hover:text-slate-200 cursor-pointer"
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
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Decoding order...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Decode
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {aiError && (
        <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-sm text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{aiError}</span>
        </div>
      )}

      {/* Structured AI Decoding Results Table */}
      {aiResults.length > 0 && (
        <div className="space-y-3 pt-2">
          {autoAddedCount > 0 && (
            <div className="flex items-center gap-2.5 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Automatically added <strong>{autoAddedCount}</strong> high-confidence match(es) to the{' '}
                {autoAddedCategories.length > 0 ? (
                  <strong className="text-white">{autoAddedCategories.join(', ')}</strong>
                ) : (
                  'matching'
                )}{' '}
                catalogue {autoAddedCategories.length === 1 ? 'category' : 'categories'}.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
            <span>
              Decoded {aiResults.length} line(s) ·{' '}
              <strong className="text-emerald-400">
                {aiResults.filter((r) => r.matchSource === 'CATALOGUE_EXACT').length} catalogue confirmed
              </strong>{' '}
              {autoAddedCount > 0 && (
                <>
                  · <strong className="text-emerald-300">{autoAddedCount} auto-added</strong>{' '}
                </>
              )}
              ·{' '}
              <strong className="text-amber-300">
                {aiResults.filter((r) => r.uncertain).length} flagged uncertain
              </strong>
            </span>
            <span>Catalogue database remains source of truth</span>
          </div>

          <ScrollableContainer
            direction="both"
            maxHeightClass="max-h-[65vh]"
            className="border border-[#222834] rounded-md overflow-hidden"
          >
            <table className="w-max min-w-full text-left text-sm">
              <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">#</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Source & Confidence</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Description</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Hazmat / Supplier code</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Client Qty</th>
                  {canViewPrices && (
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Hazmat / Mining Price</th>
                  )}
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Item code</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Regular code</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Gates code</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Size</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Angle</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Hose type</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2330]">
                {aiResults.map((row) => {
                  const qty =
                    typeof row.clientQty === 'number' && Number.isFinite(row.clientQty)
                      ? row.clientQty
                      : 1;
                  const hp = canViewPrices ? resolveHazmatPriceRecord(row) : undefined;
                  const mp = canViewPrices ? resolveMiningPrice(row) : { unitPrice: null };
                  return (
                    <tr
                      key={row.lineNumber}
                      className={row.uncertain ? 'bg-amber-950/10 hover:bg-amber-950/20' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {row.lineNumber}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div
                          className={`font-medium ${
                            row.matchSource === 'CATALOGUE_EXACT' || row.autoAddedToCatalogue
                              ? 'text-emerald-400'
                              : row.matchSource === 'NOT_FOUND'
                                ? 'text-red-400'
                                : 'text-amber-300'
                          }`}
                        >
                          {row.matchSource === 'CATALOGUE_EXACT'
                            ? 'Confirmed Match'
                            : row.autoAddedToCatalogue
                              ? 'Auto-Added to Catalogue'
                              : row.matchSource === 'PATTERN_BASED'
                                ? 'Pattern Interpreted'
                                : row.matchSource === 'AI_ASSISTED'
                                  ? 'AI Suggestion'
                                  : 'Not Found'}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {row.confidence} {row.uncertain ? '· Uncertain' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 min-w-[240px] max-w-[360px]">
                        <div className="text-slate-100">
                          {row.fittingDescription || row.originalLine}
                        </div>
                        {(row.brand || row.category) && (
                          <div className="text-xs text-blue-400/90 mt-0.5">
                            {[row.brand ? `Brand: ${row.brand}` : '', row.category ? `Category: ${row.category}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {row.uncertaintyReason && (
                          <div className="text-xs text-amber-300/90 mt-0.5">
                            {row.uncertaintyReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-blue-300 whitespace-nowrap">
                        {row.supplierItemCode || <span className="text-slate-600 font-normal">—</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label={`Client quantity for line ${row.lineNumber}`}
                          value={qty}
                          onChange={(e) => onUpdateRowClientQty(row.lineNumber, e.target.value)}
                          className="w-20 px-2 py-1 bg-[#090B0F] border border-[#2A3242] rounded text-sm font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
                        />
                      </td>
                      {canViewPrices && (
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-mono tabular-nums">
                          <div className="space-y-1">
                            {hp ? (
                              <div className="flex items-center gap-1.5 text-emerald-300">
                                <span>
                                  HZ: {hp.currency} {hp.unitPrice.toFixed(2)}/{hp.uom || 'EA'}
                                </span>
                                {isAdmin && canSaveSingleHazmatPrice && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenQuickPriceEditor(row)}
                                    className="text-blue-400 hover:underline cursor-pointer"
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
                                  className="text-blue-400 hover:underline cursor-pointer"
                                >
                                  + Set Hazmat price
                                </button>
                              )
                            )}
                            {mp.unitPrice !== null && (
                              <div className="text-slate-400">
                                MN: {mp.currency || 'USD'} {mp.unitPrice.toFixed(2)}/{mp.uom || 'EA'}
                              </div>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono text-slate-100 whitespace-nowrap">
                        {row.jachrisCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200 whitespace-nowrap">
                        {row.regularCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200 whitespace-nowrap">
                        {row.gatesCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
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
                          <div className="text-[11px] font-sans font-medium text-amber-300 mt-0.5">
                            Jump size
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {row.angle || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {row.hoseType || '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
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
                          className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer"
                          title="Copy decoded row"
                        >
                          {copiedCode === `ai-${row.lineNumber}` ? (
                            <Check className="w-4 h-4 text-emerald-400 inline" />
                          ) : (
                            <Copy className="w-4 h-4 inline" />
                          )}
                        </button>
                        {onFlagRow && (
                          <button
                            type="button"
                            disabled={flaggedRowNumbers.includes(row.lineNumber)}
                            onClick={() => onFlagRow(row)}
                            className={`p-1 ${
                              flaggedRowNumbers.includes(row.lineNumber)
                                ? 'text-amber-400 cursor-default'
                                : 'text-slate-400 hover:text-amber-300 cursor-pointer'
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
                            className="text-xs text-blue-400 hover:underline cursor-pointer"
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
