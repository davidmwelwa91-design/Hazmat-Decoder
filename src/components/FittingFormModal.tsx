import React, { useEffect, useState } from 'react';
import { X, AlertCircle, Save } from 'lucide-react';
import { CURRENCY_OPTIONS, FittingInput, FittingRecord, HazmatPriceInput, HazmatPriceRecord } from '../types/fitting';
import { CANONICAL_CATEGORIES } from '../lib/fittingClassifier';
import { CANONICAL_BRANDS, normalizeBrandName } from '../lib/brandNormalization';

interface FittingFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialRecord?: FittingRecord | null;
  prefill?: Partial<FittingInput> | null;
  canViewPrices?: boolean;
  initialHazmatPrice?: HazmatPriceRecord | null;
  onClose: () => void;
  onSubmit: (input: FittingInput, editId?: string) => Promise<void>;
  onSaveHazmatPrice?: (input: HazmatPriceInput) => Promise<void>;
}

const EMPTY_FORM: FittingInput = {
  jachrisCode: '',
  regularCode: '',
  category: 'Adapter / plug',
  description: '',
  size: '',
  angle: 'Straight',
  hoseType: '',
  gatesCode: '',
  supplierItemCode: '',
  threadType: '',
  connectionType: '',
  technicalNotes: '',
  brand: '',
  stockItemCode: '',
  subcategory: '',
  isSample: false,
};

const CATEGORY_OPTIONS = [...CANONICAL_CATEGORIES];
const ANGLE_OPTIONS = ['Straight', '45°', '90°', '90° Short Drop', '90° Medium Drop', '90° Long Drop', 'Tee', 'Other'];
const THREAD_OPTIONS = [
  'JIC 37°',
  'ORFS',
  'BSPP',
  'BSPT',
  'NPT',
  'SAE Code 61',
  'SAE Code 62',
  'DIN Light Series',
  'DIN Heavy Series',
  'Metric threads',
  'Komatsu metric 30°',
  'Multi-Thread / Adapter',
];

export const FittingFormModal: React.FC<FittingFormModalProps> = ({
  isOpen,
  mode,
  initialRecord,
  prefill,
  canViewPrices = false,
  initialHazmatPrice = null,
  onClose,
  onSubmit,
  onSaveHazmatPrice,
}) => {
  const [form, setForm] = useState<FittingInput>(EMPTY_FORM);
  const [hazmatUnitPrice, setHazmatUnitPrice] = useState('');
  const [hazmatCurrency, setHazmatCurrency] = useState('USD');
  const [hazmatUom, setHazmatUom] = useState('EA');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (mode === 'edit' && initialRecord) {
      setForm({
        jachrisCode: initialRecord.jachrisCode,
        regularCode: initialRecord.regularCode,
        category: initialRecord.category,
        description: initialRecord.description,
        size: initialRecord.size,
        angle: initialRecord.angle,
        hoseType: initialRecord.hoseType,
        gatesCode: initialRecord.gatesCode,
        supplierItemCode: initialRecord.supplierItemCode,
        threadType: initialRecord.threadType,
        connectionType: initialRecord.connectionType,
        technicalNotes: initialRecord.technicalNotes,
        brand: normalizeBrandName(initialRecord.brand),
        stockItemCode: initialRecord.stockItemCode || '',
        mainCategory: initialRecord.mainCategory,
        subcategory: initialRecord.subcategory || '',
        isSample: initialRecord.isSample,
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        ...prefill,
        brand: normalizeBrandName(prefill?.brand),
        isSample: false,
      });
    }
    if (initialHazmatPrice) {
      setHazmatUnitPrice(String(initialHazmatPrice.unitPrice));
      setHazmatCurrency(initialHazmatPrice.currency || 'USD');
      setHazmatUom(initialHazmatPrice.uom || 'EA');
    } else {
      setHazmatUnitPrice('');
      setHazmatCurrency('USD');
      setHazmatUom('EA');
    }
  }, [isOpen, mode, initialRecord, prefill, initialHazmatPrice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !form.jachrisCode.trim() &&
      !form.regularCode.trim() &&
      !form.gatesCode.trim() &&
      !form.supplierItemCode.trim()
    ) {
      setError('Enter at least one code (Item, Regular, Gates, or Hazmat / Supplier code).');
      return;
    }
    if (canViewPrices && hazmatUnitPrice.trim() !== '') {
      const parsed = Number(hazmatUnitPrice);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError('Hazmat unit price must be a valid non-negative number.');
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(form, mode === 'edit' ? initialRecord?.id : undefined);
      if (canViewPrices && onSaveHazmatPrice && hazmatUnitPrice.trim() !== '') {
        const priceCode =
          form.supplierItemCode.trim() ||
          form.regularCode.trim() ||
          form.jachrisCode.trim() ||
          form.gatesCode.trim();
        if (priceCode) {
          await onSaveHazmatPrice({
            hazmatCode: priceCode.toUpperCase(),
            unitPrice: Number(hazmatUnitPrice),
            currency: hazmatCurrency.trim().toUpperCase() || 'USD',
            uom: hazmatUom.trim().toUpperCase() || 'EA',
            description: form.description.trim(),
            notes: initialHazmatPrice?.notes || '',
          });
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fitting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222834]">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-white">
              {mode === 'edit' ? 'Edit fitting record' : 'Add new fitting'}
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">
              Duplicate item codes are automatically checked before saving to Firestore.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-4">
            {error && (
              <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-sm text-red-200">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Item code
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.jachrisCode}
                onChange={(e) => setForm({ ...form, jachrisCode: e.target.value })}
                placeholder="e.g. CDGMSLH9S25025"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Regular code</label>
              <input
                type="text"
                maxLength={120}
                value={form.regularCode}
                onChange={(e) => setForm({ ...form, regularCode: e.target.value })}
                placeholder="e.g. 16G16FL90S"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Gates code</label>
              <input
                type="text"
                maxLength={80}
                value={form.gatesCode}
                onChange={(e) => setForm({ ...form, gatesCode: e.target.value })}
                placeholder="e.g. 16GS-16FL90S"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Hazmat / Supplier code</label>
              <input
                type="text"
                maxLength={80}
                value={form.supplierItemCode}
                onChange={(e) => setForm({ ...form, supplierItemCode: e.target.value })}
                placeholder="e.g. R2AT16 or BSPF1212"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Brand</label>
              <input
                type="text"
                list="fitting-brands"
                maxLength={100}
                value={form.brand || ''}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Parker, Fluiconnecto, Alfagomma, Gates, CAT..."
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <datalist id="fitting-brands">
                {CANONICAL_BRANDS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Category</label>
              <input
                type="text"
                list="fitting-categories"
                maxLength={80}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Hose Fitting, Adapter, Flange..."
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <datalist id="fitting-categories">
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Size</label>
              <input
                type="text"
                maxLength={60}
                value={form.size}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
                placeholder='e.g. -16 (1") or -06 × -08'
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Angle</label>
              <input
                type="text"
                list="fitting-angles"
                maxLength={40}
                value={form.angle}
                onChange={(e) => setForm({ ...form, angle: e.target.value })}
                placeholder="Straight, 45°, 90°..."
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <datalist id="fitting-angles">
                {ANGLE_OPTIONS.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Hose type</label>
              <input
                type="text"
                maxLength={80}
                value={form.hoseType}
                onChange={(e) => setForm({ ...form, hoseType: e.target.value })}
                placeholder="e.g. GS / 4-Spiral, 2-Wire"
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Thread type</label>
              <input
                type="text"
                list="fitting-threads"
                maxLength={80}
                value={form.threadType}
                onChange={(e) => setForm({ ...form, threadType: e.target.value })}
                placeholder="JIC 37°, ORFS, BSPP, SAE Code 62..."
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
              <datalist id="fitting-threads">
                {THREAD_OPTIONS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Connection type</label>
              <input
                type="text"
                maxLength={80}
                value={form.connectionType}
                onChange={(e) => setForm({ ...form, connectionType: e.target.value })}
                placeholder="Female Swivel, Male Rigid, 4-Bolt Flange..."
                className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Description</label>
            <input
              type="text"
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Full hydraulic fitting description"
              className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>

          {canViewPrices && onSaveHazmatPrice && (
            <div className="p-3.5 bg-[#090B0F] border border-[#222834] rounded-md space-y-2.5">
              <div className="text-xs font-medium text-slate-300">
                Hazmat Unit Price (Optional · Admin Only)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Unit Price</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={hazmatUnitPrice}
                    onChange={(e) => setHazmatUnitPrice(e.target.value)}
                    placeholder="Leave blank if unset"
                    className="w-full px-3 py-2 bg-[#12161F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Currency</label>
                  <select
                    value={hazmatCurrency}
                    onChange={(e) => setHazmatCurrency(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#12161F] border border-[#262D3B] rounded-md text-sm font-mono text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {!CURRENCY_OPTIONS.some((c) => c.code === hazmatCurrency) && hazmatCurrency && (
                      <option value={hazmatCurrency}>{hazmatCurrency}</option>
                    )}
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">UOM</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={hazmatUom}
                    onChange={(e) => setHazmatUom(e.target.value)}
                    className="w-full px-3 py-2 bg-[#12161F] border border-[#262D3B] rounded-md text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Technical notes</label>
            <textarea
              rows={3}
              maxLength={1500}
              value={form.technicalNotes}
              onChange={(e) => setForm({ ...form, technicalNotes: e.target.value })}
              placeholder="Seat specs, pressure rating, OEM compatibility notes..."
              className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>

          </div>

          <div className="shrink-0 flex flex-wrap items-center justify-end gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-t border-[#222834] bg-[#12161F]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white bg-[#181D28] hover:bg-[#202736] border border-[#2A3242] rounded-md transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : mode === 'edit' ? 'Update fitting' : 'Save fitting'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
