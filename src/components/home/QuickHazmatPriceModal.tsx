import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { CURRENCY_OPTIONS } from '../../types/fitting';
import { useModalFocusTrap } from '../useModalFocusTrap';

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
  const dialogRef = useRef<HTMLFormElement | null>(null);
  const open = Boolean(target && canViewPrices && isAdmin);
  useModalFocusTrap(open, dialogRef, onClose);

  if (!target || !canViewPrices || !isAdmin) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-hazmat-price-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void onSubmit(e)}
        className="w-full max-w-md bg-surface-1 border border-line rounded-xl p-5 space-y-4 focus:outline-none"
      >
        <div className="flex items-center justify-between">
          <h3 id="quick-hazmat-price-title" className="text-base font-display font-semibold text-text">
            Set Hazmat Unit Price
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1 text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div role="alert" className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label htmlFor="qhp-code" className="block text-xs font-medium text-text-muted mb-1">
              Hazmat / Supplier Code
            </label>
            <input
              id="qhp-code"
              type="text"
              required
              value={target.hazmatCode}
              onChange={(e) => onChangeTarget({ ...target, hazmatCode: e.target.value })}
              className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-1">
              <label htmlFor="qhp-price" className="block text-xs font-medium text-text-muted mb-1">
                Unit Price
              </label>
              <input
                id="qhp-price"
                type="number"
                min="0"
                step="0.01"
                required
                value={target.unitPrice}
                onChange={(e) => onChangeTarget({ ...target, unitPrice: e.target.value })}
                className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono tabular-nums text-text focus:outline-none focus:border-brand-400"
              />
            </div>
            <div>
              <label htmlFor="qhp-currency" className="block text-xs font-medium text-text-muted mb-1">
                Currency
              </label>
              <select
                id="qhp-currency"
                value={target.currency}
                onChange={(e) => onChangeTarget({ ...target, currency: e.target.value })}
                className="w-full px-2.5 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400 cursor-pointer"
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
              <label htmlFor="qhp-uom" className="block text-xs font-medium text-text-muted mb-1">
                UOM
              </label>
              <input
                id="qhp-uom"
                type="text"
                maxLength={32}
                value={target.uom}
                onChange={(e) => onChangeTarget({ ...target, uom: e.target.value })}
                className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="qhp-desc" className="block text-xs font-medium text-text-muted mb-1">
              Description
            </label>
            <input
              id="qhp-desc"
              type="text"
              maxLength={500}
              value={target.description}
              onChange={(e) => onChangeTarget({ ...target, description: e.target.value })}
              className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-400"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Hazmat Price'}
          </button>
        </div>
      </form>
    </div>
  );
};
