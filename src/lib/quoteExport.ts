import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import hydraforgeLogoUrl from '../assets/images/hydraforge_logo_1797743639031.jpg';
import { calculateQuoteSubtotal, QuoteDocumentDraft } from '../types/quote';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function loadLogoPng(): Promise<{
  dataUrl: string;
  buffer: Uint8Array;
  width: number;
  height: number;
} | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  try {
    const res = await fetch(hydraforgeLogoUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load HydraForge logo'));
        el.src = objUrl;
      });
      const width = img.naturalWidth || 240;
      const height = img.naturalHeight || 80;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/png');
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      const buffer = pngBlob ? new Uint8Array(await pngBlob.arrayBuffer()) : new Uint8Array();
      return { dataUrl, buffer, width, height };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

function safeFileSlug(raw: string): string {
  return (raw || 'document')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

export async function exportQuoteToPdf(
  draft: QuoteDocumentDraft,
  canViewPrices: boolean,
): Promise<void> {
  const showPricing = canViewPrices && draft.mode === 'QUOTE';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const logo = await loadLogoPng();
  if (logo?.dataUrl) {
    const logoHeight = 14;
    const logoWidth = (logo.width / Math.max(1, logo.height)) * logoHeight;
    doc.addImage(logo.dataUrl, 'PNG', margin, y, logoWidth, logoHeight);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 125, 111);
  doc.text(
    draft.mode === 'RFQ' ? 'SUPPLIER REQUEST FOR QUOTATION (RFQ)' : 'CLIENT QUOTATION',
    pageWidth - margin,
    y + 5,
    { align: 'right' },
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text(`Ref: ${draft.referenceNumber || 'DRAFT'}`, pageWidth - margin, y + 10.5, {
    align: 'right',
  });
  doc.text(`Date: ${new Date().toLocaleDateString('en-GB')}`, pageWidth - margin, y + 15, {
    align: 'right',
  });

  y += 22;
  doc.setDrawColor(215, 212, 205);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Party block
  doc.setFillColor(246, 244, 239);
  doc.rect(margin, y, contentWidth, 18, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 40);
  doc.text(draft.mode === 'RFQ' ? 'TO SUPPLIER / VENDOR:' : 'PREPARED FOR CLIENT:', margin + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text(draft.partyName.trim() || 'Unspecified Recipient', margin + 4, y + 10.5);
  if (draft.partyContact.trim()) {
    doc.setFontSize(8.5);
    doc.setTextColor(95, 95, 95);
    doc.text(draft.partyContact.trim(), margin + 4, y + 15);
  }
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`Line Items: ${draft.items.length}`, pageWidth - margin - 4, y + 6, { align: 'right' });
  if (showPricing) {
    doc.text(`Currency: ${draft.currency || 'USD'}`, pageWidth - margin - 4, y + 11.5, {
      align: 'right',
    });
  }

  y += 24;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(23, 22, 20);
    doc.rect(margin, topY, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('#', margin + 2.5, topY + 5.3);
    doc.text('ITEM / PART NO.', margin + 10, topY + 5.3);
    doc.text('DESCRIPTION & SPEC', margin + 52, topY + 5.3);
    doc.text('QTY', margin + (showPricing ? 132 : 158), topY + 5.3, { align: 'right' });
    if (showPricing) {
      doc.text('UNIT', margin + 157, topY + 5.3, { align: 'right' });
      doc.text('TOTAL', pageWidth - margin - 2, topY + 5.3, { align: 'right' });
    } else {
      doc.text('BRAND / REF', pageWidth - margin - 2, topY + 5.3, { align: 'right' });
    }
    return topY + 9;
  };

  y = drawTableHeader(y);

  draft.items.forEach((item, idx) => {
    const codeLabel = [item.itemCode, item.partNumber, item.supplierCode]
      .filter((v, i, arr) => v && arr.indexOf(v) === i)
      .slice(0, 2)
      .join(' / ') || 'MANUAL';
    const descWidth = showPricing ? 76 : 96;
    const descText = [item.description, item.machineRef ? `Machine: ${item.machineRef}` : '', item.notes]
      .filter(Boolean)
      .join(' · ');
    const wrappedDesc = doc.splitTextToSize(descText || '—', descWidth) as string[];
    const rowHeight = Math.max(8, wrappedDesc.length * 4 + 3.5);

    if (y + rowHeight > pageHeight - 28) {
      doc.addPage();
      y = drawTableHeader(14);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(249, 248, 245);
      doc.rect(margin, y - 1, contentWidth, rowHeight, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(60, 60, 60);
    doc.text(String(idx + 1), margin + 2.5, y + 3.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(23, 22, 20);
    const wrappedCode = doc.splitTextToSize(codeLabel, 38) as string[];
    doc.text(wrappedCode.slice(0, 2), margin + 10, y + 3.5);

    doc.setFont('helvetica', 'normal');
    doc.text(wrappedDesc, margin + 52, y + 3.5);

    const qtyLabel = `${item.qty} ${item.unit || 'EA'}`;
    doc.text(qtyLabel, margin + (showPricing ? 132 : 158), y + 3.5, { align: 'right' });

    if (showPricing) {
      const unitStr =
        item.unitPrice !== null && Number.isFinite(item.unitPrice)
          ? item.unitPrice.toFixed(2)
          : 'TBD';
      const lineTotal =
        item.unitPrice !== null && Number.isFinite(item.unitPrice)
          ? (item.qty * item.unitPrice).toFixed(2)
          : 'TBD';
      doc.text(unitStr, margin + 157, y + 3.5, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(lineTotal, pageWidth - margin - 2, y + 3.5, { align: 'right' });
    } else {
      doc.text((item.brand || item.category || '—').slice(0, 18), pageWidth - margin - 2, y + 3.5, {
        align: 'right',
      });
    }

    doc.setDrawColor(232, 229, 223);
    doc.line(margin, y + rowHeight - 1, pageWidth - margin, y + rowHeight - 1);
    y += rowHeight;
  });

  if (showPricing) {
    const subtotal = calculateQuoteSubtotal(draft.items);
    if (y + 18 > pageHeight - 20) {
      doc.addPage();
      y = 20;
    }
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 125, 111);
    doc.text(
      `ESTIMATED SUBTOTAL (${draft.currency || 'USD'}): ${subtotal.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      pageWidth - margin,
      y + 4,
      { align: 'right' },
    );
    y += 10;
  }

  if (draft.notes.trim()) {
    if (y + 18 > pageHeight - 16) {
      doc.addPage();
      y = 20;
    }
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 60, 60);
    doc.text('COMMERCIAL / TECHNICAL NOTES:', margin, y);
    doc.setFont('helvetica', 'normal');
    const wrappedNotes = doc.splitTextToSize(draft.notes.trim(), contentWidth) as string[];
    doc.text(wrappedNotes, margin, y + 4.5);
  }

  const filename = `${safeFileSlug(draft.referenceNumber || draft.mode)}.pdf`;
  doc.save(filename);
}

export async function exportQuoteToExcel(
  draft: QuoteDocumentDraft,
  canViewPrices: boolean,
): Promise<void> {
  const showPricing = canViewPrices && draft.mode === 'QUOTE';
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HydraForge Workshop Desk';
  wb.created = new Date();

  const sheetName = draft.mode === 'RFQ' ? 'Supplier RFQ' : 'Client Quotation';
  const ws = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 6 }] });

  const logo = await loadLogoPng();
  if (logo?.buffer?.byteLength) {
    const imgId = wb.addImage({
      buffer: logo.buffer as unknown as ExcelJS.Buffer,
      extension: 'png',
    });
    ws.addImage(imgId, {
      tl: { col: 0, row: 0 },
      ext: { width: 120, height: 42 },
    });
  }

  ws.mergeCells('C1:H1');
  ws.getCell('C1').value =
    draft.mode === 'RFQ'
      ? 'HYDRAFORGE — SUPPLIER REQUEST FOR QUOTATION (RFQ)'
      : 'HYDRAFORGE — CLIENT QUOTATION';
  ws.getCell('C1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F7D6F' } };

  ws.getCell('C2').value = `Reference: ${draft.referenceNumber}`;
  ws.getCell('F2').value = `Date: ${new Date().toLocaleDateString('en-GB')}`;
  ws.getCell('C3').value = `${draft.mode === 'RFQ' ? 'Supplier' : 'Client'}: ${draft.partyName || 'Unspecified'}`;
  ws.getCell('F3').value = `Contact: ${draft.partyContact || '—'}`;
  ws.getCell('C4').value = `Notes: ${draft.notes || '—'}`;

  const headers = [
    '#',
    'Item Code',
    'OEM / Part No.',
    'Supplier Code',
    'Description',
    'Machine / Source',
    'Brand',
    'Qty',
    'Unit',
    ...(showPricing ? [`Unit Price (${draft.currency || 'USD'})`, 'Line Total'] : ['Required Price / Lead Time']),
  ];

  const headerRow = ws.getRow(6);
  headerRow.values = headers;
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF171614' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  draft.items.forEach((item, idx) => {
    const lineTotal =
      showPricing && item.unitPrice !== null && Number.isFinite(item.unitPrice)
        ? Number((item.qty * item.unitPrice).toFixed(2))
        : null;
    const row = ws.addRow([
      idx + 1,
      item.itemCode || '',
      item.partNumber || '',
      item.supplierCode || '',
      item.notes ? `${item.description} (${item.notes})` : item.description,
      item.machineRef || item.category || item.source.toUpperCase(),
      item.brand || '',
      item.qty,
      item.unit || 'EA',
      ...(showPricing ? [item.unitPrice ?? '', lineTotal ?? ''] : ['']),
    ]);
    row.alignment = { vertical: 'middle', wrapText: true };
  });

  if (showPricing) {
    const subtotal = calculateQuoteSubtotal(draft.items);
    const totalRow = ws.addRow([
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'SUBTOTAL',
      draft.currency || 'USD',
      Number(subtotal.toFixed(2)),
    ]);
    totalRow.font = { bold: true };
  }

  ws.columns = [
    { width: 6 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 42 },
    { width: 22 },
    { width: 16 },
    { width: 10 },
    { width: 9 },
    { width: 18 },
    ...(showPricing ? [{ width: 16 }] : []),
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `${safeFileSlug(draft.referenceNumber || draft.mode)}.xlsx`);
}
