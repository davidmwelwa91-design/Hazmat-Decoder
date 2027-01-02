import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, Loader2, Printer, QrCode, Tag, X } from 'lucide-react';
import {
  BinLabelItem,
  encodeCode128B,
  generateQrDataUrl,
  sanitizeCode128Text,
} from '../lib/barcode';

type LabelLayoutFormat = 'thermal-50x25' | 'thermal-100x50' | 'a4-sheet';

interface BinLabelPrintModalProps {
  isOpen: boolean;
  items: BinLabelItem[];
  onClose: () => void;
}

const Code128Svg: React.FC<{ value: string; height?: number }> = ({ value, height = 34 }) => {
  const encoded = useMemo(() => encodeCode128B(value), [value]);
  return (
    <svg
      viewBox={`0 0 ${encoded.totalModules} ${height}`}
      className="w-full h-full"
      preserveAspectRatio="none"
      aria-label={`Barcode for ${encoded.normalizedText}`}
    >
      <rect x={0} y={0} width={encoded.totalModules} height={height} fill="#FFFFFF" />
      {encoded.bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.width} height={height} fill="#111111" />
      ))}
    </svg>
  );
};

export const BinLabelPrintModal: React.FC<BinLabelPrintModalProps> = ({
  isOpen,
  items,
  onClose,
}) => {
  const [format, setFormat] = useState<LabelLayoutFormat>('thermal-100x50');
  const [copies, setCopies] = useState(1);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [exportingPdf, setExportingPdf] = useState(false);

  const expandedItems = useMemo(() => {
    const safeCopies = Math.max(1, Math.min(24, copies));
    const list: Array<BinLabelItem & { copyKey: string }> = [];
    for (const item of items) {
      for (let c = 0; c < safeCopies; c++) {
        list.push({ ...item, copyKey: `${item.id}_${c}` });
      }
    }
    return list;
  }, [items, copies]);

  useEffect(() => {
    if (!isOpen || items.length === 0) return;
    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(
        items.map(async (item) => {
          const payload =
            item.qrPayload ||
            item.itemCode ||
            item.secondaryCode ||
            item.description.slice(0, 32);
          const url = await generateQrDataUrl(payload, 140);
          return [item.id, url] as const;
        }),
      );
      if (!cancelled) {
        setQrMap(Object.fromEntries(entries));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, items]);

  if (!isOpen || items.length === 0) return null;

  const handleDownloadLabelsPdf = async () => {
    setExportingPdf(true);
    try {
      const isA4 = format === 'a4-sheet';
      const labelW = format === 'thermal-50x25' ? 50 : format === 'thermal-100x50' ? 100 : 62;
      const labelH = format === 'thermal-50x25' ? 25 : format === 'thermal-100x50' ? 50 : 32;

      const doc = isA4
        ? new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
        : new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: [labelW, labelH],
          });

      const cols = isA4 ? 3 : 1;
      const rowsPerPage = isA4 ? 8 : 1;
      const marginX = isA4 ? 9 : 0;
      const marginY = isA4 ? 10 : 0;
      const gapX = isA4 ? 3 : 0;
      const gapY = isA4 ? 3 : 0;

      for (let i = 0; i < expandedItems.length; i++) {
        const item = expandedItems[i];
        if (i > 0 && (isA4 ? i % (cols * rowsPerPage) === 0 : true)) {
          doc.addPage();
        }
        const slot = isA4 ? i % (cols * rowsPerPage) : 0;
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const x = marginX + col * (labelW + gapX);
        const y = marginY + row * (labelH + gapY);

        const pad = format === 'thermal-50x25' ? 2 : 3;
        doc.setDrawColor(200, 200, 200);
        doc.rect(x, y, labelW, labelH);

        const qrSize = format === 'thermal-50x25' ? 11 : format === 'thermal-100x50' ? 20 : 14;
        const qrX = x + labelW - qrSize - pad;
        const qrY = y + pad;
        const qrUrl =
          qrMap[item.id] || (await generateQrDataUrl(item.qrPayload || item.itemCode, 140));
        doc.addImage(qrUrl, 'PNG', qrX, qrY, qrSize, qrSize);

        const textMaxW = labelW - qrSize - pad * 3;
        doc.setFont('courier', 'bold');
        doc.setFontSize(format === 'thermal-50x25' ? 8 : format === 'thermal-100x50' ? 13 : 9.5);
        doc.setTextColor(17, 17, 17);
        doc.text((item.itemCode || item.secondaryCode || 'PART').slice(0, 20), x + pad, y + pad + 3.2);

        if (item.secondaryCode && item.secondaryCode !== item.itemCode) {
          doc.setFont('courier', 'normal');
          doc.setFontSize(format === 'thermal-50x25' ? 6 : 7.5);
          doc.setTextColor(70, 70, 70);
          doc.text(item.secondaryCode.slice(0, 24), x + pad, y + pad + 6.8);
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(format === 'thermal-50x25' ? 5.5 : 7);
        doc.setTextColor(40, 40, 40);
        const wrappedDesc = doc.splitTextToSize(item.description || 'Hydraulic Part', textMaxW) as string[];
        doc.text(wrappedDesc.slice(0, 2), x + pad, y + pad + (format === 'thermal-50x25' ? 9.8 : 11));

        if (item.binLocation) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(format === 'thermal-50x25' ? 5.5 : 7);
          doc.setTextColor(15, 125, 111);
          doc.text(`BIN: ${item.binLocation}`.slice(0, 22), x + pad, y + labelH - (format === 'thermal-50x25' ? 8.5 : 13));
        }

        // Code 128 barcode strip at bottom
        const barcodeCode = sanitizeCode128Text(item.itemCode || item.secondaryCode);
        const encoded = encodeCode128B(barcodeCode);
        const barAreaW = labelW - pad * 2;
        const barH = format === 'thermal-50x25' ? 5.5 : format === 'thermal-100x50' ? 9.5 : 7;
        const barY = y + labelH - barH - pad;
        const modW = barAreaW / Math.max(1, encoded.totalModules);
        doc.setFillColor(17, 17, 17);
        for (const bar of encoded.bars) {
          doc.rect(x + pad + bar.x * modW, barY, bar.width * modW, barH, 'F');
        }
      }

      doc.save(`hydraforge_bin_labels_${format}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Print Bin & Part Labels"
    >
      <div className="bg-surface-1 border border-line rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-lg font-display font-semibold text-text truncate">
                Printable Shelf &amp; Part Labels ({expandedItems.length} label{expandedItems.length === 1 ? '' : 's'})
              </h2>
              <p className="text-xs text-text-muted">
                Generates Code128 barcodes + scannable QR stickers for warehouse bins and part bags.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close label printer"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Options Toolbar */}
        <div className="px-5 py-3 bg-surface-0 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Format:
            </span>
            {(
              [
                { id: 'thermal-100x50', label: 'Thermal 100×50mm' },
                { id: 'thermal-50x25', label: 'Shelf 50×25mm' },
                { id: 'a4-sheet', label: 'A4 24-Up Sheet' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  format === opt.id
                    ? 'bg-brand-600/15 border-brand-600 dark:border-brand-400 text-brand-700 dark:text-brand-300'
                    : 'bg-surface-1 border-line text-text-muted hover:text-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="label-copies" className="text-xs text-text-muted font-medium">
              Copies each:
            </label>
            <input
              id="label-copies"
              type="number"
              min={1}
              max={24}
              value={copies}
              onChange={(e) => setCopies(Math.max(1, Math.min(24, Number(e.target.value) || 1)))}
              className="w-16 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface-1 border border-line rounded-md text-text"
            />
          </div>
        </div>

        {/* Preview Canvas */}
        <div className="p-5 overflow-y-auto flex-1 bg-surface-2/40">
          <div
            id="hydraforge-print-labels"
            className={`grid gap-3 ${
              format === 'a4-sheet'
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                : format === 'thermal-50x25'
                  ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                  : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {expandedItems.map((item) => {
              const barcodeVal = item.itemCode || item.secondaryCode || 'HYDRAFORGE';
              return (
                <div
                  key={item.copyKey}
                  className="bg-white text-neutral-900 border border-neutral-300 rounded-md p-3 flex flex-col justify-between gap-2 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-base text-neutral-900 tracking-tight break-all">
                          {item.itemCode || item.secondaryCode}
                        </span>
                        {item.brand && (
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-neutral-100 border border-neutral-300 rounded text-neutral-700">
                            {item.brand}
                          </span>
                        )}
                      </div>
                      {item.secondaryCode && item.secondaryCode !== item.itemCode && (
                        <div className="font-mono text-xs text-neutral-600 truncate">
                          Alt / OEM: {item.secondaryCode}
                        </div>
                      )}
                      <div className="text-xs text-neutral-800 line-clamp-2 leading-snug pt-0.5">
                        {item.description}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 pt-0.5">
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>Bin: {item.binLocation || 'Unassigned'}</span>
                      </div>
                    </div>

                    <div className="w-16 h-16 shrink-0 border border-neutral-200 rounded bg-white p-0.5 flex items-center justify-center">
                      {qrMap[item.id] ? (
                        <img
                          src={qrMap[item.id]}
                          alt={`QR code for ${barcodeVal}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Loader2 className="w-4 h-4 animate-spin text-neutral-400" />
                      )}
                    </div>
                  </div>

                  <div className="pt-1 border-t border-neutral-200">
                    <div className="h-8 w-full">
                      <Code128Svg value={barcodeVal} height={32} />
                    </div>
                    <div className="text-[10px] font-mono text-center text-neutral-600 tracking-widest mt-0.5">
                      {sanitizeCode128Text(barcodeVal)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-line bg-surface-1 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-text-muted">
            Tip: Use <strong className="text-text">Download Labels PDF</strong> for thermal label printers or crisp A4 cutting guides.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" />
              Print Sheet
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleDownloadLabelsPdf()}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer transition-colors disabled:opacity-60"
            >
              {exportingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating PDF...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Download Labels PDF
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
