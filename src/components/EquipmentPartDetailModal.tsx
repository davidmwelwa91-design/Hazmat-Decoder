import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit2,
  PackageCheck,
  Plus,
  QrCode,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { EquipmentPartRecord } from '../types/equipmentPart';
import { QuoteLineItem } from '../types/quote';
import { BinLabelItem } from '../lib/barcode';
import { findAftermarketCrossRefs } from '../data/aftermarketFilterCrossRefs';
import {
  findServiceKitSpecForPart,
  resolveServiceKitItems,
  SERVICE_KIT_CATEGORY_ORDER,
} from '../data/equipmentServiceKits';

interface EquipmentPartDetailModalProps {
  record: EquipmentPartRecord;
  allParts?: EquipmentPartRecord[];
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (record: EquipmentPartRecord) => void;
  onDelete: (record: EquipmentPartRecord) => Promise<void>;
  onSelectPart?: (record: EquipmentPartRecord) => void;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
  onPrintLabel?: (item: BinLabelItem) => void;
}

export const EquipmentPartDetailModal: React.FC<EquipmentPartDetailModalProps> = ({
  record,
  allParts = [],
  isAdmin,
  onClose,
  onEdit,
  onDelete,
  onSelectPart,
  onAddToQuote,
  onPrintLabel,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const aftermarketRefs = useMemo(
    () => findAftermarketCrossRefs(record.partNumber, record.alternatePartNumbers),
    [record.partNumber, record.alternatePartNumbers],
  );

  const matchedKitSpec = useMemo(() => findServiceKitSpecForPart(record), [record]);
  const resolvedKitItems = useMemo(
    () => (matchedKitSpec ? resolveServiceKitItems(matchedKitSpec, allParts) : []),
    [matchedKitSpec, allParts],
  );

  const kitByCategory = useMemo(() => {
    if (!matchedKitSpec) return [];
    return SERVICE_KIT_CATEGORY_ORDER.map((category) => ({
      category,
      items: resolvedKitItems.filter((item) => item.category === category),
    })).filter((group) => group.items.length > 0);
  }, [matchedKitSpec, resolvedKitItems]);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const rfqSummaryLine = [
    record.equipmentMake,
    record.machineSeries || record.equipmentModel,
    record.itemCode ? `Item: ${record.itemCode}` : '',
    record.partNumber ? `P/N: ${record.partNumber}` : '',
    record.fullDescription || record.description,
  ]
    .filter(Boolean)
    .join(' | ');

  const kitBomCopyText = useMemo(() => {
    if (!matchedKitSpec) return '';
    const lines = [
      `${matchedKitSpec.equipmentMake} ${matchedKitSpec.series} — ${matchedKitSpec.intervalHours} HR Service Kit (Kit Code: ${matchedKitSpec.kitItemCode})`,
      ...resolvedKitItems.map(
        (item) =>
          `[${item.category}] ${item.qty}x ${item.name} — OEM P/N: ${item.partNumber}${
            item.matchedPart ? ` (ERP: ${item.matchedPart.itemCode})` : ''
          }`,
      ),
    ];
    return lines.join('\n');
  }, [matchedKitSpec, resolvedKitItems]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(record);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="eqp-detail-title"
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-surface-1 border border-line rounded-lg overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-4 bg-surface-1">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-text-muted">
              <Wrench className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="text-brand-700 dark:text-brand-400">
                {record.equipmentMake} {record.machineSeries || record.equipmentModel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{record.systemGroup}</span>
              {record.brand && record.brand !== 'Unspecified' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{record.brand}</span>
                </>
              )}
            </div>
            <h2
              id="eqp-detail-title"
              className="mt-1 text-lg font-display font-semibold text-text break-words"
            >
              {record.description}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close part verification modal"
            className="p-1.5 text-text-muted hover:text-text hover:bg-surface-2 rounded-md cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Primary Verification Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 bg-surface-0 border border-line rounded-md space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-text-muted">
                  Exact OEM / Reference Part #
                </span>
                {record.partNumber && (
                  <button
                    type="button"
                    onClick={() => void handleCopy('pn', record.partNumber)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-text-muted hover:text-text bg-surface-2 border border-line rounded cursor-pointer transition-colors"
                  >
                    {copiedKey === 'pn' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-700 dark:text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy P/N</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              {record.partNumber ? (
                <div className="font-mono text-xl font-bold text-text tabular-nums tracking-tight break-all">
                  {record.partNumber}
                </div>
              ) : matchedKitSpec ? (
                <div className="flex items-center gap-2 text-xs text-brand-700 dark:text-brand-300 pt-1">
                  <PackageCheck className="w-4 h-4 shrink-0" />
                  <span>
                    Multi-item {matchedKitSpec.intervalHours} HR kit ({resolvedKitItems.length} parts listed below)
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded p-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Order using ERP Item Code{' '}
                    <span className="font-mono font-semibold text-amber-900 dark:text-amber-200">{record.itemCode}</span> and full specification.
                  </span>
                </div>
              )}
            </div>

            <div className="p-4 bg-surface-0 border border-line rounded-md space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-text-muted">ERP Item Code</span>
                {record.itemCode && (
                  <button
                    type="button"
                    onClick={() => void handleCopy('itemCode', record.itemCode)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-text-muted hover:text-text bg-surface-2 border border-line rounded cursor-pointer transition-colors"
                  >
                    {copiedKey === 'itemCode' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-700 dark:text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="font-mono text-xl font-bold text-brand-700 dark:text-brand-400 tabular-nums tracking-tight break-all">
                {record.itemCode || '—'}
              </div>
              <div className="text-xs text-text-muted">
                Brand: <span className="text-text font-medium">{record.brand || 'Unspecified'}</span>
              </div>
            </div>
          </div>

          {/* Alternate / Supersession Part Numbers */}
          {record.alternatePartNumbers && record.alternatePartNumbers.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-muted">
                Alternate / Supersession Part Numbers
              </div>
              <div className="flex flex-wrap gap-2">
                {record.alternatePartNumbers.map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() => void handleCopy(`alt_${alt}`, alt)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-0 hover:bg-surface-2 border border-line rounded text-xs font-mono text-text cursor-pointer transition-colors"
                  >
                    <span>{alt}</span>
                    {copiedKey === `alt_${alt}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-text-muted" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Aftermarket Filter Cross-References */}
          {aftermarketRefs && (
            <div className="p-3.5 bg-surface-0 border border-line rounded-md space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Verified Aftermarket Filter Cross-References
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[aftermarketRefs].map((ref) => (
                  <React.Fragment key={ref.oemPartNumber}>
                    {ref.donaldson && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(`af_don_${ref.donaldson}`, ref.donaldson!)}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-1 hover:bg-surface-2 border border-line rounded text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs text-text-muted">Donaldson</div>
                          <div className="font-mono text-sm font-semibold text-text truncate">{ref.donaldson}</div>
                        </div>
                        {copiedKey === `af_don_${ref.donaldson}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        )}
                      </button>
                    )}
                    {ref.fleetguard && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(`af_fg_${ref.fleetguard}`, ref.fleetguard!)}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-1 hover:bg-surface-2 border border-line rounded text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs text-text-muted">Fleetguard</div>
                          <div className="font-mono text-sm font-semibold text-text truncate">{ref.fleetguard}</div>
                        </div>
                        {copiedKey === `af_fg_${ref.fleetguard}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        )}
                      </button>
                    )}
                    {ref.baldwin && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(`af_bal_${ref.baldwin}`, ref.baldwin!)}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-1 hover:bg-surface-2 border border-line rounded text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs text-text-muted">Baldwin</div>
                          <div className="font-mono text-sm font-semibold text-text truncate">{ref.baldwin}</div>
                        </div>
                        {copiedKey === `af_bal_${ref.baldwin}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        )}
                      </button>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {/* Full RFQ Specification */}
          <div className="p-3.5 bg-surface-0 border border-line rounded-md space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-text-muted">
                Full Specification (RFQ Copy)
              </span>
              <button
                type="button"
                onClick={() => void handleCopy('rfq', rfqSummaryLine)}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 cursor-pointer"
              >
                {copiedKey === 'rfq' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied RFQ Line</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy RFQ Line</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-sm font-mono text-text leading-relaxed break-words">
              {record.fullDescription}
            </p>
          </div>

          {/* Service Kit Contents Breakdown (when inspecting a Service Kit record) */}
          {matchedKitSpec && kitByCategory.length > 0 && (
            <div className="border-t border-line pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-text">
                    Included Service Items ({resolvedKitItems.length})
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">{matchedKitSpec.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy('kit_bom', kitBomCopyText)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line border border-line text-text rounded-md cursor-pointer transition-colors"
                >
                  {copiedKey === 'kit_bom' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied Kit List</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Full Kit BOM</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-3">
                {kitByCategory.map((group) => (
                  <div key={group.category} className="border border-line rounded-md overflow-hidden bg-surface-0">
                    <div className="px-3 py-2 bg-surface-2/60 border-b border-line flex items-center justify-between text-xs font-semibold text-text">
                      <span>{group.category}</span>
                      <span className="font-mono text-text-muted tabular-nums">
                        {group.items.length} item{group.items.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="divide-y divide-line">
                      {group.items.map((item) => {
                        const af = findAftermarketCrossRefs(item.partNumber, item.alternatePartNumbers);
                        return (
                        <div
                          key={item.id}
                          className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-text">
                              <span className="font-mono text-text-muted tabular-nums mr-1.5">
                                {item.qty}x
                              </span>
                              {item.name}
                            </div>
                            {af && (
                              <div className="font-mono text-xs text-brand-700 dark:text-brand-300 mt-0.5">
                                {[
                                  af.donaldson ? `Donaldson: ${af.donaldson}` : '',
                                  af.fleetguard ? `Fleetguard: ${af.fleetguard}` : '',
                                  af.baldwin ? `Baldwin: ${af.baldwin}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                            {item.notes && (
                              <div className="text-text-muted mt-0.5">{item.notes}</div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleCopy(`kit_pn_${item.id}`, item.partNumber)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-surface-1 hover:bg-surface-2 border border-line rounded font-mono text-text cursor-pointer"
                              title="Copy OEM Part Number"
                            >
                              <span>{item.partNumber}</span>
                              {copiedKey === `kit_pn_${item.id}` ? (
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3 text-text-muted" />
                              )}
                            </button>
                            {item.matchedPart && onSelectPart && (
                              <button
                                type="button"
                                onClick={() => onSelectPart(item.matchedPart!)}
                                className="px-2 py-1 bg-brand-600/15 hover:bg-brand-600/25 border border-brand-600/35 dark:border-brand-500/40 rounded font-mono text-brand-700 dark:text-brand-300 cursor-pointer"
                                title="Open registered catalogue item"
                              >
                                ERP {item.matchedPart.itemCode}
                              </button>
                            )}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clean Summary Specs (no internal ERP warehouse clutter) */}
          <div className="border-t border-line pt-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-text-muted">Machine &amp; Series</div>
              <div className="font-medium text-text mt-0.5">
                {record.equipmentMake} {record.machineSeries || record.equipmentModel}
              </div>
            </div>
            <div>
              <div className="text-xs text-text-muted">System Category</div>
              <div className="font-medium text-text mt-0.5">{record.systemGroup}</div>
            </div>
            <div>
              <div className="text-xs text-text-muted">Brand</div>
              <div className="font-medium text-text mt-0.5">{record.brand || 'Unspecified'}</div>
            </div>
          </div>

          {record.notes && (
            <div className="text-xs text-text-muted border-t border-line pt-3">
              <span className="font-medium text-text">Notes:</span> {record.notes}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-line bg-surface-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-sm font-medium text-text-muted hover:text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer transition-colors"
            >
              Close
            </button>
            {onPrintLabel && (
              <button
                type="button"
                onClick={() =>
                  onPrintLabel({
                    id: record.id,
                    itemCode: record.partNumber || record.itemCode || record.id,
                    secondaryCode:
                      record.partNumber && record.itemCode && record.partNumber !== record.itemCode
                        ? record.itemCode
                        : '',
                    description: record.description,
                    binLocation: '',
                    brand: record.brand || record.equipmentMake,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer transition-colors"
              >
                <QrCode className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Print Label</span>
              </button>
            )}
            {onAddToQuote && (
              <button
                type="button"
                onClick={() => {
                  if (matchedKitSpec && resolvedKitItems.length > 0) {
                    onAddToQuote(
                      resolvedKitItems.map((ki) => ({
                        source: 'equipment',
                        itemCode: ki.matchedPart?.itemCode || matchedKitSpec.kitItemCode,
                        partNumber: ki.partNumber,
                        supplierCode: '',
                        brand: matchedKitSpec.equipmentMake,
                        category: ki.category,
                        machineRef: `${matchedKitSpec.equipmentMake} ${matchedKitSpec.series}`,
                        description: `${matchedKitSpec.equipmentMake} ${matchedKitSpec.series} (${matchedKitSpec.intervalHours}h Kit): ${ki.name}`,
                        qty: ki.qty,
                        unit: 'EA',
                        unitPrice: null,
                        notes: ki.category,
                      })),
                    );
                  } else {
                    onAddToQuote([
                      {
                        source: 'equipment',
                        itemCode: record.itemCode || '',
                        partNumber: record.partNumber || '',
                        supplierCode: '',
                        brand: record.brand || record.equipmentMake,
                        category: record.systemGroup,
                        machineRef: `${record.equipmentMake} ${record.machineSeries || record.equipmentModel}`,
                        description: record.fullDescription || record.description,
                        qty: 1,
                        unit: 'EA',
                        unitPrice: null,
                        notes: `${record.equipmentMake} ${record.machineSeries || record.equipmentModel} · ${record.systemGroup}`,
                      },
                    ]);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-600/10 hover:bg-brand-600/20 border border-brand-600/35 dark:border-brand-500/40 rounded-md cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{matchedKitSpec ? 'Add Kit BOM to Quote' : '+ Quote'}</span>
              </button>
            )}
          </div>
          {isAdmin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 dark:text-red-300 hover:text-red-800 dark:hover:text-red-200 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 border border-red-200 dark:border-red-800/60 rounded-md cursor-pointer transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deleting ? 'Deleting...' : 'Delete'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(record);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md cursor-pointer transition-colors"
              >
                <Edit2 className="w-4 h-4" />
                <span>Edit Part</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
