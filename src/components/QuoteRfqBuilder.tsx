import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Trash2,
} from 'lucide-react';
import {
  calculateQuoteSubtotal,
  createQuoteReference,
  QuoteDocumentDraft,
  QuoteDocumentMode,
  QuoteLineItem,
} from '../types/quote';
import { exportQuoteToExcel, exportQuoteToPdf } from '../lib/quoteExport';

interface QuoteRfqBuilderProps {
  draft: QuoteDocumentDraft;
  canViewPrices: boolean;
  onUpdateDraft: (updater: (prev: QuoteDocumentDraft) => QuoteDocumentDraft) => void;
  onClearDraft: () => void;
  onOpenQuickAddScan?: () => void;
  onNavigateCatalogue: () => void;
  onNavigateEquipment: () => void;
}

export const QuoteRfqBuilder: React.FC<QuoteRfqBuilderProps> = ({
  draft,
  canViewPrices,
  onUpdateDraft,
  onClearDraft,
  onOpenQuickAddScan,
  onNavigateCatalogue,
  onNavigateEquipment,
}) => {
  const [exportingType, setExportingType] = useState<'pdf' | 'xlsx' | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customItemCode, setCustomItemCode] = useState('');
  const [customPartNumber, setCustomPartNumber] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState('EA');
  const [customPrice, setCustomPrice] = useState('');

  const showPricing = canViewPrices && draft.mode === 'QUOTE';
  const subtotal = useMemo(() => calculateQuoteSubtotal(draft.items), [draft.items]);
  const pricedLineCount = useMemo(
    () => draft.items.filter((i) => i.unitPrice !== null && Number.isFinite(i.unitPrice)).length,
    [draft.items],
  );

  const handleModeChange = (nextMode: QuoteDocumentMode) => {
    onUpdateDraft((prev) => {
      const shouldRotatePrefix =
        prev.referenceNumber.startsWith('HF-QT-') || prev.referenceNumber.startsWith('HF-RFQ-');
      return {
        ...prev,
        mode: nextMode,
        referenceNumber: shouldRotatePrefix
          ? prev.referenceNumber.replace(
              /^HF-(QT|RFQ)-/,
              nextMode === 'RFQ' ? 'HF-RFQ-' : 'HF-QT-',
            )
          : createQuoteReference(nextMode),
        updatedAt: Date.now(),
      };
    });
  };

  const handleUpdateLine = (id: string, patch: Partial<QuoteLineItem>) => {
    onUpdateDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      updatedAt: Date.now(),
    }));
  };

  const handleRemoveLine = (id: string) => {
    onUpdateDraft((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
      updatedAt: Date.now(),
    }));
  };

  const handleAddManualLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDesc.trim() && !customPartNumber.trim() && !customItemCode.trim()) return;
    const qtyNum = Number(customQty);
    const priceNum = Number(customPrice);
    const newItem: QuoteLineItem = {
      id: `MANUAL::${Date.now()}::${Math.random().toString(36).slice(2, 6)}`,
      source: 'manual',
      itemCode: customItemCode.trim().toUpperCase(),
      partNumber: customPartNumber.trim().toUpperCase(),
      supplierCode: '',
      description: customDesc.trim() || customPartNumber.trim() || customItemCode.trim(),
      brand: 'Manual Entry',
      category: 'Custom',
      qty: Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 1,
      unit: customUnit.trim().toUpperCase() || 'EA',
      unitPrice:
        showPricing && customPrice.trim() !== '' && Number.isFinite(priceNum) && priceNum >= 0
          ? priceNum
          : null,
    };

    onUpdateDraft((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
      updatedAt: Date.now(),
    }));

    setCustomItemCode('');
    setCustomPartNumber('');
    setCustomDesc('');
    setCustomQty('1');
    setCustomUnit('EA');
    setCustomPrice('');
    setShowCustomForm(false);
  };

  const handleExport = async (type: 'pdf' | 'xlsx') => {
    if (draft.items.length === 0) return;
    setExportingType(type);
    try {
      if (type === 'pdf') {
        await exportQuoteToPdf(draft, canViewPrices);
      } else {
        await exportQuoteToExcel(draft, canViewPrices);
      }
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-text tracking-tight">
            Quote &amp; Supplier RFQ Builder
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Combine hose assemblies, hydraulic fittings, decoded requisition rows, and machine spare parts into a single Client Quote or Supplier RFQ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Document mode"
            className="inline-flex rounded-md border border-line bg-surface-1 p-0.5"
          >
            <button
              type="button"
              onClick={() => handleModeChange('QUOTE')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                draft.mode === 'QUOTE'
                  ? 'bg-brand-600 text-white'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              Client Quote
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('RFQ')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                draft.mode === 'RFQ'
                  ? 'bg-brand-600 text-white'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              Supplier RFQ
            </button>
          </div>

          <button
            type="button"
            disabled={draft.items.length === 0 || exportingType !== null}
            onClick={() => void handleExport('pdf')}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportingType === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            Export PDF
          </button>

          <button
            type="button"
            disabled={draft.items.length === 0 || exportingType !== null}
            onClick={() => void handleExport('xlsx')}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportingType === 'xlsx' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            )}
            Export Excel
          </button>
        </div>
      </div>

      {/* Document Details Card */}
      <div className="bg-surface-1 border border-line rounded-lg p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="quote-ref" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Reference Number
            </label>
            <div className="flex gap-1.5">
              <input
                id="quote-ref"
                type="text"
                value={draft.referenceNumber}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({
                    ...prev,
                    referenceNumber: e.target.value,
                    updatedAt: Date.now(),
                  }))
                }
                className="flex-1 min-h-[42px] px-3 py-1.5 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                title="Generate new reference number"
                aria-label="Generate new reference number"
                onClick={() =>
                  onUpdateDraft((prev) => ({
                    ...prev,
                    referenceNumber: createQuoteReference(prev.mode),
                    updatedAt: Date.now(),
                  }))
                }
                className="min-h-[42px] px-2.5 bg-surface-2 hover:bg-line border border-line rounded-md text-text-muted hover:text-text cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="quote-party" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              {draft.mode === 'RFQ' ? 'Supplier / Vendor Name' : 'Client / Site Name'}
            </label>
            <input
              id="quote-party"
              type="text"
              placeholder={draft.mode === 'RFQ' ? 'e.g. Komatsu Southern Africa' : 'e.g. Lumwana Fleet Maintenance'}
              value={draft.partyName}
              onChange={(e) =>
                onUpdateDraft((prev) => ({
                  ...prev,
                  partyName: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              className="w-full min-h-[42px] px-3 py-1.5 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="quote-contact" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Attention / Email / Phone
            </label>
            <input
              id="quote-contact"
              type="text"
              placeholder="Contact person or email"
              value={draft.partyContact}
              onChange={(e) =>
                onUpdateDraft((prev) => ({
                  ...prev,
                  partyContact: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              className="w-full min-h-[42px] px-3 py-1.5 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="quote-currency" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              {showPricing ? 'Currency' : 'Document Mode'}
            </label>
            {showPricing ? (
              <select
                id="quote-currency"
                value={draft.currency}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({
                    ...prev,
                    currency: e.target.value,
                    updatedAt: Date.now(),
                  }))
                }
                className="w-full min-h-[42px] px-3 py-1.5 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
              >
                <option value="USD">USD ($)</option>
                <option value="ZMW">ZMW (K)</option>
                <option value="ZAR">ZAR (R)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            ) : (
              <div
                id="quote-currency"
                className="w-full min-h-[42px] px-3 py-2 bg-surface-0 border border-line rounded-md text-xs text-text-muted flex items-center"
              >
                {draft.mode === 'RFQ'
                  ? 'Supplier RFQ (No internal unit prices exported)'
                  : 'Technical Quote List (Pricing hidden by role)'}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="quote-notes" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Delivery / Lead Time / Technical Notes
          </label>
          <input
            id="quote-notes"
            type="text"
            placeholder="Optional terms, lead time instructions, or machine serial numbers..."
            value={draft.notes}
            onChange={(e) =>
              onUpdateDraft((prev) => ({
                ...prev,
                notes: e.target.value,
                updatedAt: Date.now(),
              }))
            }
            className="w-full min-h-[40px] px-3 py-1.5 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>

      {/* Summary Bar + Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="px-3 py-1.5 rounded-md bg-surface-1 border border-line font-mono tabular-nums text-text">
            {draft.items.length} line{draft.items.length === 1 ? '' : 's'}
          </span>
          {showPricing && (
            <span className="px-3 py-1.5 rounded-md bg-surface-1 border border-line font-mono tabular-nums text-brand-700 dark:text-brand-300 font-semibold">
              Subtotal ({draft.currency}):{' '}
              {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              <span className="text-xs font-normal text-text-muted ml-2">
                ({pricedLineCount}/{draft.items.length} priced)
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenQuickAddScan && (
            <button
              type="button"
              onClick={onOpenQuickAddScan}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-1 hover:bg-surface-2 text-text border border-line rounded-md cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              Scan Code to Add
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-1 hover:bg-surface-2 text-text border border-line rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
            Add Manual Line
          </button>
          {draft.items.length > 0 && (
            <button
              type="button"
              onClick={onClearDraft}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-1 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300 border border-line rounded-md cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Draft
            </button>
          )}
        </div>
      </div>

      {/* Add Manual Line Form */}
      {showCustomForm && (
        <form
          onSubmit={handleAddManualLine}
          className="bg-surface-1 border border-brand-500/40 rounded-lg p-4 space-y-3"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300">
            Add Custom / Unlisted Line Item
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              placeholder="Item / Stock Code"
              value={customItemCode}
              onChange={(e) => setCustomItemCode(e.target.value)}
              className="px-3 py-2 bg-surface-0 border border-line rounded-md text-xs font-mono text-text"
            />
            <input
              type="text"
              placeholder="OEM / Part Number"
              value={customPartNumber}
              onChange={(e) => setCustomPartNumber(e.target.value)}
              className="px-3 py-2 bg-surface-0 border border-line rounded-md text-xs font-mono text-text"
            />
            <input
              type="text"
              required
              placeholder="Description / Specification"
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              className="sm:col-span-2 px-3 py-2 bg-surface-0 border border-line rounded-md text-xs text-text"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                min="0.1"
                step="any"
                value={customQty}
                onChange={(e) => setCustomQty(e.target.value)}
                aria-label="Quantity"
                className="w-20 px-2.5 py-2 bg-surface-0 border border-line rounded-md text-xs font-mono text-text"
              />
              <input
                type="text"
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
                aria-label="Unit"
                placeholder="EA"
                className="w-16 px-2.5 py-2 bg-surface-0 border border-line rounded-md text-xs font-mono text-text"
              />
            </div>
            <div className="flex gap-1.5">
              {showPricing && (
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Unit Price"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="flex-1 px-2.5 py-2 bg-surface-0 border border-line rounded-md text-xs font-mono text-text"
                />
              )}
              <button
                type="submit"
                className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium rounded-md cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Line Items Table / Empty State */}
      {draft.items.length === 0 ? (
        <div className="bg-surface-1 border border-line rounded-lg p-8 sm:p-12 text-center space-y-4">
          <ClipboardList className="w-10 h-10 text-text-muted mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-display font-semibold text-text">
              Your {draft.mode === 'RFQ' ? 'RFQ' : 'Quote'} Draft is Empty
            </h2>
            <p className="text-sm text-text-muted">
              Click <strong className="text-text">+ Quote</strong> on any fitting, equipment spare part, service kit, hose assembly, or decoded requisition line to build your document.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onNavigateCatalogue}
              className="min-h-[42px] px-4 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
            >
              Browse Hoses &amp; Fittings
            </button>
            <button
              type="button"
              onClick={onNavigateEquipment}
              className="min-h-[42px] px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer"
            >
              Open Equipment Parts
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-surface-1 border border-line rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-surface-0 border-b border-line text-xs uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="p-3 font-semibold w-10">#</th>
                  <th className="p-3 font-semibold">Item / OEM Code</th>
                  <th className="p-3 font-semibold min-w-[240px]">Description &amp; Notes</th>
                  <th className="p-3 font-semibold">Source / Machine</th>
                  <th className="p-3 font-semibold w-28">Qty</th>
                  <th className="p-3 font-semibold w-20">UOM</th>
                  {showPricing && <th className="p-3 font-semibold w-32 text-right">Unit ({draft.currency})</th>}
                  {showPricing && <th className="p-3 font-semibold w-32 text-right">Line Total</th>}
                  <th className="p-3 font-semibold w-14 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {draft.items.map((item, idx) => {
                  const lineTotal =
                    item.unitPrice !== null && Number.isFinite(item.unitPrice)
                      ? item.qty * item.unitPrice
                      : null;
                  return (
                    <tr key={item.id} className="hover:bg-surface-2/40 transition-colors align-top">
                      <td className="p-3 font-mono text-xs text-text-muted tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="p-3 font-mono text-xs space-y-0.5">
                        {item.itemCode && (
                          <div className="font-semibold text-text">{item.itemCode}</div>
                        )}
                        {item.partNumber && (
                          <div className="text-brand-700 dark:text-brand-300">
                            PN: {item.partNumber}
                          </div>
                        )}
                        {item.supplierCode && item.supplierCode !== item.itemCode && (
                          <div className="text-text-muted">SUP: {item.supplierCode}</div>
                        )}
                        {!item.itemCode && !item.partNumber && (
                          <span className="text-text-muted">—</span>
                        )}
                      </td>
                      <td className="p-3 space-y-1">
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => handleUpdateLine(item.id, { description: e.target.value })}
                          aria-label={`Description line ${idx + 1}`}
                          className="w-full px-2 py-1 bg-transparent hover:bg-surface-0 focus:bg-surface-0 border border-transparent focus:border-line rounded text-sm text-text focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.notes || ''}
                          placeholder="Add line note or cross-ref..."
                          onChange={(e) => handleUpdateLine(item.id, { notes: e.target.value })}
                          aria-label={`Note line ${idx + 1}`}
                          className="w-full px-2 py-0.5 bg-transparent hover:bg-surface-0 focus:bg-surface-0 border border-transparent focus:border-line rounded text-xs text-text-muted focus:outline-none"
                        />
                      </td>
                      <td className="p-3 text-xs text-text-muted">
                        <div className="font-medium text-text">
                          {item.machineRef || item.category || item.source.toUpperCase()}
                        </div>
                        <div>{item.brand}</div>
                      </td>
                      <td className="p-3">
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          value={item.qty}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            handleUpdateLine(item.id, {
                              qty: Number.isFinite(val) && val > 0 ? val : 1,
                            });
                          }}
                          aria-label={`Quantity line ${idx + 1}`}
                          className="w-20 px-2 py-1 bg-surface-0 border border-line rounded text-xs font-mono tabular-nums text-text"
                        />
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          value={item.unit}
                          onChange={(e) =>
                            handleUpdateLine(item.id, { unit: e.target.value.toUpperCase() })
                          }
                          aria-label={`Unit line ${idx + 1}`}
                          className="w-16 px-2 py-1 bg-surface-0 border border-line rounded text-xs font-mono text-text"
                        />
                      </td>
                      {showPricing && (
                        <td className="p-3 text-right">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="TBD"
                            value={item.unitPrice ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                handleUpdateLine(item.id, { unitPrice: null });
                                return;
                              }
                              const num = Number(raw);
                              if (Number.isFinite(num) && num >= 0) {
                                handleUpdateLine(item.id, { unitPrice: num });
                              }
                            }}
                            aria-label={`Unit price line ${idx + 1}`}
                            className="w-24 px-2 py-1 bg-surface-0 border border-line rounded text-xs font-mono tabular-nums text-right text-text"
                          />
                        </td>
                      )}
                      {showPricing && (
                        <td className="p-3 text-right font-mono text-xs font-semibold tabular-nums text-text whitespace-nowrap">
                          {lineTotal !== null
                            ? lineTotal.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : 'TBD'}
                        </td>
                      )}
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(item.id)}
                          aria-label={`Remove line ${idx + 1}`}
                          className="p-1.5 text-red-600/80 dark:text-red-400/80 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
