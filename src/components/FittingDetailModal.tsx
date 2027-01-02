import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Copy, Edit2, Plus, QrCode, Trash2, X } from 'lucide-react';
import { FittingRecord, HazmatPriceRecord, StockItemRecord } from '../types/fitting';
import { QuoteLineItem } from '../types/quote';
import { BinLabelItem } from '../lib/barcode';
import { analyzeJumpSize } from '../lib/jumpSize';
import { getFastMoverBadgeClasses, getStockAlertBadgeClasses } from '../lib/stockAnalytics';
import { useModalFocusTrap } from './useModalFocusTrap';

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
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
  onPrintLabel?: (item: BinLabelItem) => void;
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
  onAddToQuote,
  onPrintLabel,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConfirmDelete(false);
    setDeleting(false);
    setDeleteError(null);
  }, [record?.id]);

  useModalFocusTrap(Boolean(record), dialogRef, onClose);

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
    { label: 'Supplier code', value: record.supplierItemCode },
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

  const isJump = analyzeJumpSize({
    size: record.size,
    code: record.jachrisCode || record.gatesCode || record.supplierItemCode || record.regularCode,
    description: record.description,
    connectionType: record.connectionType,
  }).isJumpSize;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fitting-detail-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-surface-1 border border-line rounded-xl focus:outline-none"
      >
        <div className="shrink-0 flex items-start justify-between gap-4 px-4 sm:px-6 py-4 border-b border-line">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
              <span>{record.category || 'Fitting record'}</span>
              {record.size && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-text">{record.size}</span>
                </>
              )}
              {isJump && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Jump size
                  </span>
                </>
              )}
              {record.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">Sample starter record</span>
                </>
              )}
            </div>
            <h2
              id="fitting-detail-title"
              className="text-xl sm:text-2xl font-display font-semibold font-mono text-text mt-1 break-words"
            >
              {record.jachrisCode || record.regularCode || record.gatesCode || record.supplierItemCode}
            </h2>
            <p className="text-base text-text-muted mt-1 max-h-24 overflow-y-auto break-words leading-relaxed">
              {record.description || 'No description recorded'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-text-muted hover:text-text rounded-md hover:bg-surface-2 transition-colors cursor-pointer shrink-0"
            aria-label="Close detail"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {deleteError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{deleteError}</span>
            </div>
          )}

          {/* Cross-reference Codes */}
          <div className="space-y-2">
            <div className="text-sm font-medium text-text-muted">Cross-reference codes</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {codeFields.map((field) => (
                <div
                  key={field.label}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-surface-0 border border-line rounded-md min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-text-muted">{field.label}</div>
                    <div
                      className={`text-sm font-mono mt-0.5 break-all ${
                        field.value
                          ? field.highlight
                            ? 'text-brand-700 dark:text-brand-400 font-medium'
                            : 'text-text'
                          : 'text-text-muted'
                      }`}
                    >
                      {field.value || '—'}
                    </div>
                  </div>
                  {field.value && (
                    <button
                      type="button"
                      onClick={() => handleCopy(field.label, field.value)}
                      aria-label={`Copy ${field.label}`}
                      className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 text-text-muted hover:text-brand-700 dark:hover:text-brand-400 hover:bg-surface-2 rounded-md transition-colors cursor-pointer shrink-0"
                      title={`Copy ${field.label}`}
                    >
                      {copiedKey === field.label ? (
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

          {/* Technical Specifications */}
          <div className="space-y-2">
            <div className="text-sm font-medium text-text-muted">Specifications</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {specFields.map((field) => (
                <div
                  key={field.label}
                  className="px-3.5 py-2.5 bg-surface-0 border border-line rounded-md min-w-0"
                >
                  <div className="text-xs text-text-muted">{field.label}</div>
                  <div
                    className={`text-sm mt-0.5 break-words ${
                      field.value
                        ? field.mono
                          ? 'font-mono text-text'
                          : 'text-text'
                        : 'text-text-muted'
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
              <div className="text-sm font-medium text-text-muted">
                {canViewFastMovers ? 'Stock & Fast Mover Status' : 'Stock Snapshot'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="px-3 py-2 bg-surface-0 border border-line rounded-md">
                  <div className="text-xs text-text-muted">Stock Item Code</div>
                  <div className="text-sm font-mono text-brand-700 dark:text-brand-400 mt-0.5">
                    {record.stockItemCode || linkedStock?.itemCode || '—'}
                  </div>
                </div>
                <div className="px-3 py-2 bg-surface-0 border border-line rounded-md">
                  <div className="text-xs text-text-muted">Avg Monthly Demand</div>
                  <div className="text-sm font-mono tabular-nums text-text mt-0.5">
                    {(record.avgMonthlyDemand ?? linkedStock?.avgMonthlyDemand ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="px-3 py-2 bg-surface-0 border border-line rounded-md">
                  <div className="text-xs text-text-muted">Qty / Min / Max</div>
                  <div className="text-sm font-mono tabular-nums text-text mt-0.5">
                    {record.qtyOnHand ?? linkedStock?.qtyOnHand ?? 0} /{' '}
                    {record.minStock ?? linkedStock?.minStock ?? 0} /{' '}
                    {record.maxStock ?? linkedStock?.maxStock ?? 0}
                  </div>
                </div>
                <div className="px-3 py-2 bg-surface-0 border border-line rounded-md">
                  <div className="text-xs text-text-muted">Bin / Brand</div>
                  <div className="text-sm text-text mt-0.5 truncate">
                    {record.binLocation || linkedStock?.binLocation || '—'} ·{' '}
                    {record.brand || linkedStock?.brand || '—'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {canViewFastMovers && (record.fastMoverStatus || linkedStock?.fastMoverStatus) && (
                  <span
                    className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-md ${getFastMoverBadgeClasses(
                      (record.fastMoverStatus || linkedStock?.fastMoverStatus)!
                    )}`}
                  >
                    {record.fastMoverStatus || linkedStock?.fastMoverStatus}
                  </span>
                )}
                {(record.stockAlertStatus || linkedStock?.stockAlertStatus) && (
                  <span
                    className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-md ${getStockAlertBadgeClasses(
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
              <div className="text-sm font-medium text-text-muted">Pricing Snapshot (Admin Only)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="px-3.5 py-2.5 bg-surface-0 border border-line rounded-md">
                  <div className="text-xs text-text-muted">Client List Price</div>
                  <div className="text-sm font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {hazmatPrice
                      ? `${hazmatPrice.currency} ${hazmatPrice.unitPrice.toFixed(2)} / ${hazmatPrice.uom || 'EA'}`
                      : 'Not set'}
                  </div>
                </div>
                <div className="px-3.5 py-2.5 bg-surface-0 border border-line rounded-md">
                  <div className="text-xs text-text-muted">Mining Stock Average Cost</div>
                  <div className="text-sm font-mono tabular-nums text-text mt-0.5">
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
          <div className="px-3.5 py-3 bg-surface-0 border border-line rounded-md">
            <div className="text-xs text-text-muted mb-1">Technical notes</div>
            <p className="text-sm text-text leading-relaxed whitespace-pre-wrap break-words">
              {record.technicalNotes || 'No technical notes recorded.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5 border-t border-line bg-surface-1">
          <div className="flex items-center">
            {isAdmin &&
              (confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2 p-1.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-md">
                  <span className="text-xs font-medium text-red-700 dark:text-red-300 px-1">Delete permanently?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      setDeleteError(null);
                      try {
                        await onDelete(record);
                        onClose();
                      } catch (err) {
                        setDeleteError(
                          err instanceof Error ? err.message : 'Unable to delete fitting record.'
                        );
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                  >
                    {deleting ? 'Deleting...' : 'Confirm delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[36px] px-2.5 py-1.5 text-xs text-text-muted hover:text-text cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete record
                </button>
              ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {onPrintLabel && (
              <button
                type="button"
                onClick={() =>
                  onPrintLabel({
                    id: record.id,
                    itemCode:
                      record.jachrisCode ||
                      record.supplierItemCode ||
                      record.gatesCode ||
                      record.regularCode ||
                      record.stockItemCode ||
                      record.id,
                    secondaryCode:
                      record.supplierItemCode &&
                      record.supplierItemCode !== record.jachrisCode
                        ? record.supplierItemCode
                        : record.gatesCode || record.regularCode || '',
                    description: record.description || record.category,
                    binLocation: linkedStock?.binLocation || '',
                    brand: record.brand || '',
                  })
                }
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Print Label</span>
              </button>
            )}
            {onAddToQuote && (
              <button
                type="button"
                onClick={() => {
                  const unitPrice = canViewPrices
                    ? hazmatPrice?.unitPrice ?? linkedStock?.averageCost ?? record.averageCost ?? null
                    : null;
                  onAddToQuote([
                    {
                      source: 'catalogue',
                      itemCode: record.jachrisCode || record.stockItemCode || '',
                      partNumber: record.gatesCode || record.regularCode || '',
                      supplierCode: record.supplierItemCode || '',
                      brand: record.brand || '',
                      category: record.category || '',
                      description: record.description || record.category,
                      qty: 1,
                      unit: hazmatPrice?.uom || linkedStock?.uomCode || record.uom || 'EA',
                      unitPrice,
                      notes: [record.threadType, record.size].filter(Boolean).join(' · '),
                    },
                  ]);
                }}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-600/10 hover:bg-brand-600/20 border border-brand-600/35 dark:border-brand-500/40 rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Quote</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer"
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
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors cursor-pointer"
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
