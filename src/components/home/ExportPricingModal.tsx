import React from 'react';
import { Download, X } from 'lucide-react';
import { AiOrderLineResult, ExportPricingSource } from '../../types/fitting';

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
    title: 'Hazmat Price List',
    desc: 'Applies Hazmat unit prices maintained by Admins against Hazmat / Supplier codes.',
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
  if (!exportModalFormat || !canViewPrices) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Select Pricing List for {exportModalFormat === 'csv' ? 'CSV' : 'Excel (.xlsx)'} Export
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Which pricing list should be applied to the {aiResults.length} decoded line(s)? Line totals will use your Client Qty values.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-white/5 cursor-pointer"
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
                className={`flex items-start gap-3 p-3.5 rounded-md border cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-950/30 border-blue-500/70'
                    : 'bg-[#090B0F] border-[#222834] hover:border-[#323C4E]'
                }`}
              >
                <input
                  type="radio"
                  name="export-pricing-source"
                  checked={active}
                  onChange={() => onSelectPricingSource(opt.id)}
                  className="mt-1 accent-blue-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{opt.title}</span>
                    {statsForOpt && (
                      <span className="text-xs font-mono tabular-nums text-blue-300">
                        {statsForOpt.priced}/{aiResults.length} priced · Est. {statsForOpt.total.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{opt.desc}</p>
                </div>
              </label>
            );
          })}
        </div>

        {selectedPricingSource === 'HAZMAT' && isAdmin && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#090B0F] border border-[#222834] rounded text-xs text-slate-300">
            <span>Need to add or update Hazmat prices before exporting?</span>
            <button
              type="button"
              onClick={onOpenHazmatPrices}
              className="text-blue-400 hover:underline font-medium shrink-0 cursor-pointer"
            >
              Open Hazmat Prices
            </button>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-slate-300 bg-[#181D28] border border-[#2A3242] rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void onConfirmExport()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download {exportModalFormat === 'csv' ? 'CSV' : 'Excel (.xlsx)'}
          </button>
        </div>
      </div>
    </div>
  );
};
