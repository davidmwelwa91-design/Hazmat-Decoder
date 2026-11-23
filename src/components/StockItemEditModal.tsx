import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { FastMoverSettings, StockItemRecord, StockMainCategory } from '../types/fitting';
import { STOCK_CATEGORY_TAXONOMY, STOCK_MAIN_CATEGORIES } from '../lib/stockClassifier';
import { updateStockItemCategoryAndCodes } from '../lib/firestoreService';

interface StockItemEditModalProps {
  item: StockItemRecord | null;
  fastMoverSettings: FastMoverSettings;
  isAdmin: boolean;
  onClose: () => void;
  onStockUpdated: () => Promise<void>;
}

export const StockItemEditModal: React.FC<StockItemEditModalProps> = ({
  item,
  fastMoverSettings,
  isAdmin,
  onClose,
  onStockUpdated,
}) => {
  const [editMainCategory, setEditMainCategory] = useState<StockMainCategory>('Unclassified');
  const [editSubcategory, setEditSubcategory] = useState('Unclassified');
  const [editJachris, setEditJachris] = useState('');
  const [editRegular, setEditRegular] = useState('');
  const [editGates, setEditGates] = useState('');
  const [editSupplier, setEditSupplier] = useState('');
  const [editSize, setEditSize] = useState('');
  const [editAngle, setEditAngle] = useState('');
  const [editHoseType, setEditHoseType] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setEditMainCategory(item.mainCategory);
    setEditSubcategory(item.subcategory);
    setEditJachris(item.jachrisCode || '');
    setEditRegular(item.regularCode || '');
    setEditGates(item.gatesCode || '');
    setEditSupplier(item.supplierItemCode || '');
    setEditSize(item.size || '');
    setEditAngle(item.angle || '');
    setEditHoseType(item.hoseType || '');
    setSaveError(null);
    setSaveSuccess(null);
  }, [item]);

  if (!item) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await updateStockItemCategoryAndCodes(
        item,
        {
          mainCategory: editMainCategory,
          subcategory: editSubcategory,
          jachrisCode: editJachris,
          regularCode: editRegular,
          gatesCode: editGates,
          supplierItemCode: editSupplier,
          size: editSize,
          angle: editAngle,
          hoseType: editHoseType,
        },
        fastMoverSettings
      );
      setSaveSuccess('Stock classification and cross-reference saved.');
      await onStockUpdated();
      setTimeout(() => {
        onClose();
      }, 400);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save stock item updates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-2xl bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#222834] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white truncate">
              Stock Item: {item.itemCode || '(Missing Item Code)'}
            </h2>
            <p className="text-sm text-slate-400 truncate">
              {item.description || 'No description provided'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[78dvh] overflow-y-auto">
          {/* Compact ERP Snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-[#090B0F] border border-[#222834] rounded-md text-sm">
            <div>
              <div className="text-xs text-slate-400">Avg Monthly Demand</div>
              <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                {item.avgMonthlyDemand.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">On Hand / Min / Max</div>
              <div className="font-mono text-slate-200 tabular-nums mt-0.5">
                {item.qtyOnHand} / {item.minStock} / {item.maxStock}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Brand / UOM</div>
              <div className="font-mono text-slate-200 truncate mt-0.5">
                {item.brand || '—'} · {item.uomCode || '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Replenishment</div>
              <div className="font-mono text-orange-300 tabular-nums mt-0.5">
                {item.recommendedReplenishment !== null && item.recommendedReplenishment > 0
                  ? `+${item.recommendedReplenishment} units`
                  : item.stockAlertStatus}
              </div>
            </div>
          </div>

          {item.reviewReason && (
            <div className="flex items-start gap-2 p-3 bg-amber-950/30 border border-amber-800/50 rounded-md text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>Review Flag: {item.reviewReason}</span>
            </div>
          )}

          {saveError && (
            <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-sm text-red-200">
              {saveError}
            </div>
          )}
          {saveSuccess && (
            <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}

          {/* Category Override */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Main Category
              </label>
              <select
                disabled={!isAdmin}
                value={editMainCategory}
                onChange={(e) => {
                  const nextMain = e.target.value as StockMainCategory;
                  setEditMainCategory(nextMain);
                  const subs = STOCK_CATEGORY_TAXONOMY[nextMain] || ['Unclassified'];
                  setEditSubcategory(subs[0]);
                }}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white disabled:opacity-60"
              >
                {STOCK_MAIN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Subcategory
              </label>
              <select
                disabled={!isAdmin}
                value={editSubcategory}
                onChange={(e) => setEditSubcategory(e.target.value)}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white disabled:opacity-60"
              >
                {(STOCK_CATEGORY_TAXONOMY[editMainCategory] || ['Unclassified']).map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Linked Fitting Codes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Jachris Code
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editJachris}
                onChange={(e) => setEditJachris(e.target.value)}
                placeholder="Optional until mapped"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Regular Code
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editRegular}
                onChange={(e) => setEditRegular(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Gates Code
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editGates}
                onChange={(e) => setEditGates(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Supplier / Hazmat Code
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editSupplier}
                onChange={(e) => setEditSupplier(e.target.value)}
                placeholder="Supplier reference"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Size</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editSize}
                onChange={(e) => setEditSize(e.target.value)}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Angle</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editAngle}
                onChange={(e) => setEditAngle(e.target.value)}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Hose Type</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={editHoseType}
                onChange={(e) => setEditHoseType(e.target.value)}
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#222834]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 bg-[#181D28] hover:bg-[#202736] border border-[#2A3242] rounded-md cursor-pointer"
            >
              Close
            </button>
            {isAdmin && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-md cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Category & Codes'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
