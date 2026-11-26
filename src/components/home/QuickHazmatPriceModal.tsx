import React from 'react';
import { X } from 'lucide-react';
import { CURRENCY_OPTIONS } from '../../types/fitting';

export interface QuickPriceTarget {
  hazmatCode: string;
  description: string;
  unitPrice: string;
  currency: string;
  uom: string;
  notes: string;
}

interface QuickHazmatPriceModalProps {
  target: QuickPriceTarget | null;
  canViewPrices: boolean;
  isAdmin: boolean;
  saving: boolean;
  error: string | null;
  onChangeTarget: (next: QuickPriceTarget) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
}

export const QuickHazmatPriceModal: React.FC<QuickHazmatPriceModalProps> = ({
  target,
  canViewPrices,
  isAdmin,
  saving,
  error,
  onChangeTarget,
  onClose,
  onSubmit,
}) => {
  if (!target || !canViewPrices || !isAdmin) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void onSubmit(e)}
        className="w-full max-w-md bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Set Hazmat Unit Price</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 bg-red-950/40 border border-red-800/60 rounded text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Hazmat / Supplier Code</label>
            <input
              type="text"
              required
              value={target.hazmatCode}
              onChange={(e) => onChangeTarget({ ...target, hazmatCode: e.target.value })}
              className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-1">
              <label className="block text-xs font-medium text-slate-400 mb-1">Unit Price</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={target.unitPrice}
                onChange={(e) => onChangeTarget({ ...target, unitPrice: e.target.value })}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Currency</label>
              <select
                value={target.currency}
                onChange={(e) => onChangeTarget({ ...target, currency: e.target.value })}
                className="w-full px-2.5 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {!CURRENCY_OPTIONS.some((c) => c.code === target.currency) && target.currency && (
                  <option value={target.currency}>{target.currency}</option>
                )}
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">UOM</label>
              <input
                type="text"
                maxLength={32}
                value={target.uom}
                onChange={(e) => onChangeTarget({ ...target, uom: e.target.value })}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
            <input
              type="text"
              maxLength={500}
              value={target.description}
              onChange={(e) => onChangeTarget({ ...target, description: e.target.value })}
              className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-sm text-slate-300 bg-[#181D28] border border-[#2A3242] rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Hazmat Price'}
          </button>
        </div>
      </form>
    </div>
  );
};
