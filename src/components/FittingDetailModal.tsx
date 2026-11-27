import React, { useEffect, useState } from 'react';
import { Check, Copy, Edit2, Trash2, X } from 'lucide-react';
import { FittingRecord, HazmatPriceRecord, StockItemRecord } from '../types/fitting';
import { analyzeJumpSize } from '../lib/jumpSize';
import { getFastMoverBadgeClasses, getStockAlertBadgeClasses } from './FastMoversDashboard';

interface FittingDetailModalProps {
  record: FittingRecord | null;
  linkedStock?: StockItemRecord | null;
  hazmatPrice?: HazmatPriceRecord | null;
  isAdmin: boolean;
  canViewFastMovers?: boolean;
  canViewPrices?: boolean;
  onClose: () => void;
  onEdit: (record: FittingRecord) => void;
  onDelete: (record: FittingRecord) => Promise<void>;
}

export const FittingDetailModal: React.FC<FittingDetailModalProps> = ({
  record,
  linkedStock,
  hazmatPrice,
  isAdmin,
  canViewFastMovers = true,
  canViewPrices = false,
  onClose,
  onEdit,
  onDelete,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    setDeleting(false);
  }, [record?.id]);

  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  const handleCopy = (label: string, value: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const codeFields: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: 'Item code', value: record.jachrisCode, highlight: true },
    { label: 'Regular code', value: record.regularCode },
    { label: 'Gates code', value: record.gatesCode },
    { label: 'Hazmat / Supplier code', value: record.supplierItemCode },
  ];

  const specFields: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Category', value: record.category },
    { label: 'Brand', value: record.brand || linkedStock?.brand || '' },
    { label: 'Size', value: record.size, mono: true },
    { label: 'Angle', value: record.angle },
    { label: 'Hose type', value: record.hoseType },
    { label: 'Thread type', value: record.threadType },
    { label: 'Connection type', value: record.connectionType },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fitting-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl"
      >
        <div className="shrink-0 flex items-start justify-between gap-4 px-4 sm:px-6 py-4 border-b border-[#222834]">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
              <span>{record.category || 'Fitting record'}</span>
              {record.size && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-300">{record.size}</span>
                </>
              )}
              {analyzeJumpSize({
                size: record.size,
                code: record.jachrisCode || record.gatesCode || record.supplierItemCode || record.regularCode,
                description: record.description,
                connectionType: record.connectionType,
              }).isJumpSize && (
                <span className="px-2 py-0.5 text-xs font-medium bg-amber-950/60 text-amber-300 border border-amber-700/50 rounded">
                  Jump size
                </span>
              )}
              {record.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-medium">Sample starter record</span>
                </>
              )}
            </div>
            <h2
              id="fitting-detail-title"
              className="text-xl sm:text-2xl font-semibold font-mono text-white mt-1 break-words"
            >
              {record.jachrisCode || record.regularCode || record.gatesCode || record.supplierItemCode}
            </h2>
            <p className="text-base text-slate-300 mt-1 max-h-24 overflow-y-auto break-words leading-relaxed">
              {record.description || 'No description recorded'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            aria-label="Close detail"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Cross-reference Codes */}
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-400">Cross-reference codes</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {codeFields.map((field) => (
                <div
                  key={field.label}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#090B0F] border border-[#222834] rounded-md min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400">{field.label}</div>
                    <div
                      className={`text-sm font-mono mt-0.5 break-all ${
                        field.value
                          ? field.highlight
                            ? 'text-blue-300 font-medium'
                            : 'text-slate-100'
                          : 'text-slate-600'
                      }`}
                    >
                      {field.value || '—'}
                    </div>
                  </div>
                  {field.value && (
                    <button
                      type="button"
                      onClick={() => handleCopy(field.label, field.value)}
                      className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-white/5 rounded transition-colors cursor-pointer shrink-0"
                      title={`Copy ${field.label}`}
                    >
                      {copiedKey === field.label ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Technical Specifications */}
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-400">Specifications</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {specFields.map((field) => (
                <div
                  key={field.label}
                  className="px-3.5 py-2.5 bg-[#090B0F] border border-[#222834] rounded-md min-w-0"
                >
                  <div className="text-xs text-slate-400">{field.label}</div>
                  <div
                    className={`text-sm mt-0.5 break-words ${
                      field.value
                        ? field.mono
                          ? 'font-mono text-slate-100'
                          : 'text-slate-100'
                        : 'text-slate-600'
                    }`}
                  >
                    {field.value || '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Linked Stock Inventory Snapshot (if available) */}
          {(linkedStock || record.stockItemCode) && (
            <div className="space-y-2">
              <div className="text-sm font-medium text-slate-400">
                {canViewFastMovers ? 'Stock & Fast Mover Status' : 'Stock Snapshot'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="px-3 py-2 bg-[#090B0F] border border-[#222834] rounded-md">
                  <div className="text-xs text-slate-400">Stock Item Code</div>
                  <div className="text-sm font-mono text-blue-300 mt-0.5">
                    {record.stockItemCode || linkedStock?.itemCode || '—'}
                  </div>
                </div>
                <div className="px-3 py-2 bg-[#090B0F] border border-[#222834] rounded-md">
                  <div className="text-xs text-slate-400">Avg Monthly Demand</div>
                  <div className="text-sm font-mono text-white mt-0.5">
                    {(record.avgMonthlyDemand ?? linkedStock?.avgMonthlyDemand ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="px-3 py-2 bg-[#090B0F] border border-[#222834] rounded-md">
                  <div className="text-xs text-slate-400">Qty / Min / Max</div>
                  <div className="text-sm font-mono text-slate-200 mt-0.5">
                    {record.qtyOnHand ?? linkedStock?.qtyOnHand ?? 0} /{' '}
                    {record.minStock ?? linkedStock?.minStock ?? 0} /{' '}
                    {record.maxStock ?? linkedStock?.maxStock ?? 0}
                  </div>
                </div>
                <div className="px-3 py-2 bg-[#090B0F] border border-[#222834] rounded-md">
                  <div className="text-xs text-slate-400">Bin / Brand</div>
                  <div className="text-sm text-slate-200 mt-0.5 truncate">
                    {record.binLocation || linkedStock?.binLocation || '—'} ·{' '}
                    {record.brand || linkedStock?.brand || '—'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {canViewFastMovers && (record.fastMoverStatus || linkedStock?.fastMoverStatus) && (
                  <span
                    className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded ${getFastMoverBadgeClasses(
                      (record.fastMoverStatus || linkedStock?.fastMoverStatus)!
                    )}`}
                  >
                    {record.fastMoverStatus || linkedStock?.fastMoverStatus}
                  </span>
                )}
                {(record.stockAlertStatus || linkedStock?.stockAlertStatus) && (
                  <span
                    className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded ${getStockAlertBadgeClasses(
                      (record.stockAlertStatus || linkedStock?.stockAlertStatus)!
                    )}`}
                  >
                    {record.stockAlertStatus || linkedStock?.stockAlertStatus}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Admin-Only Pricing Snapshot */}
          {canViewPrices && (
            <div className="space-y-2">
              <div className="text-sm font-medium text-slate-400">Pricing Snapshot (Admin Only)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="px-3.5 py-2.5 bg-[#090B0F] border border-[#222834] rounded-md">
                  <div className="text-xs text-slate-400">Hazmat List Price</div>
                  <div className="text-sm font-mono text-emerald-300 mt-0.5">
                    {hazmatPrice
                      ? `${hazmatPrice.currency} ${hazmatPrice.unitPrice.toFixed(2)} / ${hazmatPrice.uom || 'EA'}`
                      : 'Not set'}
                  </div>
                </div>
                <div className="px-3.5 py-2.5 bg-[#090B0F] border border-[#222834] rounded-md">
                  <div className="text-xs text-slate-400">Mining Stock Average Cost</div>
                  <div className="text-sm font-mono text-slate-200 mt-0.5">
                    {typeof (linkedStock?.averageCost ?? record.averageCost) === 'number' &&
                    (linkedStock?.averageCost ?? record.averageCost ?? 0) > 0
                      ? `USD ${(linkedStock?.averageCost ?? record.averageCost ?? 0).toFixed(2)} / ${linkedStock?.uomCode || record.uom || 'EA'}`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Technical Notes */}
          <div className="px-3.5 py-3 bg-[#090B0F] border border-[#222834] rounded-md">
            <div className="text-xs text-slate-400 mb-1">Technical notes</div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
              {record.technicalNotes || 'No technical notes recorded.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-[#222834] bg-[#12161F]">
          <div>
            {isAdmin && (
              confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-red-300">Delete permanently?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      try {
                        await onDelete(record);
                        onClose();
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded cursor-pointer"
                  >
                    {deleting ? 'Deleting...' : 'Confirm delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-950/40 border border-red-900/40 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete record
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white bg-[#181D28] hover:bg-[#202736] border border-[#2A3242] rounded-md transition-colors cursor-pointer"
            >
              Close
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(record);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
              >
                <Edit2 className="w-4 h-4" />
                Edit fitting
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
