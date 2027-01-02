import React, { useRef } from 'react';
import { Download, X } from 'lucide-react';
import { AiOrderLineResult, ExportPricingSource } from '../../types/fitting';
import { useModalFocusTrap } from '../useModalFocusTrap';

interface ExportPricingModalProps {
  exportModalFormat: 'csv' | 'xlsx' | null;
  canViewPrices: boolean;
  isAdmin: boolean;
  aiResults: AiOrderLineResult[];
  selectedPricingSource: ExportPricingSource;
  onSelectPricingSource: (source: ExportPricingSource) => void;
  resolveRowUnitPrice: (
    row: AiOrderLineResult,
    source: ExportPricingSource
  ) => { unitPrice: number | null; currency?: string; uom?: string };
  onClose: () => void;
  onOpenHazmatPrices: () => void;
  onConfirmExport: () => Promise<void>;
}

const PRICING_OPTIONS = [
  {
    id: 'HAZMAT' as ExportPricingSource,
    title: 'Client Contract Price List',
    desc: 'Applies negotiated client unit prices maintained against Supplier / Client codes.',
  },
  {
    id: 'MINING' as ExportPricingSource,
    title: 'Mining Stock List',
    desc: 'Applies Mining Stock List average costs linked by stock code, APN, or catalogue item.',
  },
  {
    id: 'NONE' as ExportPricingSource,
    title: 'No Pricing (Technical Codes & Quantities Only)',
    desc: 'Exports decoded cross-reference codes and client quantities without price columns.',
  },
] as const;

export const ExportPricingModal: React.FC<ExportPricingModalProps> = ({
  exportModalFormat,
  canViewPrices,
  isAdmin,
  aiResults,
  selectedPricingSource,
  onSelectPricingSource,
  resolveRowUnitPrice,
  onClose,
  onOpenHazmatPrices,
  onConfirmExport,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const open = Boolean(exportModalFormat && canViewPrices);
  useModalFocusTrap(open, dialogRef, onClose);

  if (!exportModalFormat || !canViewPrices) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-pricing-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-surface-1 border border-line rounded-xl p-5 sm:p-6 space-y-5 focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="export-pricing-title" className="text-lg font-display font-semibold text-text">
              Select Pricing List for {exportModalFormat === 'csv' ? 'CSV' : 'Excel (.xlsx)'} Export
            </h3>
            <p className="text-sm text-text-muted mt-1">
              Which pricing list should be applied to the {aiResults.length} decoded line(s)? Line totals will use your Client Qty values.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer"
            aria-label="Close export modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {PRICING_OPTIONS.map((opt) => {
            const statsForOpt =
              opt.id === 'NONE'
                ? null
                : aiResults.reduce(
                    (acc, row) => {
                      const qty =
                        typeof row.clientQty === 'number' && Number.isFinite(row.clientQty)
                          ? row.clientQty
                          : 1;
                      const resolved = resolveRowUnitPrice(row, opt.id);
                      if (resolved.unitPrice !== null) {
                        acc.priced++;
                        acc.total += resolved.unitPrice * qty;
                      }
                      return acc;
                    },
                    { priced: 0, total: 0 }
                  );

            const active = selectedPricingSource === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                  active
                    ? 'bg-brand-50 dark:bg-brand-950/35 border-brand-600/70 dark:border-brand-400/70'
                    : 'bg-surface-0 border-line hover:border-text-muted/50'
                }`}
              >
                <input
                  type="radio"
                  name="export-pricing-source"
                  checked={active}
                  onChange={() => onSelectPricingSource(opt.id)}
                  className="mt-1 accent-brand-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-text">{opt.title}</span>
                    {statsForOpt && (
                      <span className="text-xs font-mono tabular-nums text-brand-700 dark:text-brand-300">
                        {statsForOpt.priced}/{aiResults.length} priced · Est. {statsForOpt.total.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-muted mt-1">{opt.desc}</p>
                </div>
              </label>
            );
          })}
        </div>

        {selectedPricingSource === 'HAZMAT' && isAdmin && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-0 border border-line rounded-md text-xs text-text-muted">
            <span>Need to add or update client prices before exporting?</span>
            <button
              type="button"
              onClick={onOpenHazmatPrices}
              className="text-brand-700 dark:text-brand-400 hover:underline font-medium shrink-0 cursor-pointer"
            >
              Open Client Prices
            </button>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void onConfirmExport()}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download {exportModalFormat === 'csv' ? 'CSV' : 'Excel (.xlsx)'}
          </button>
        </div>
      </div>
    </div>
  );
};
