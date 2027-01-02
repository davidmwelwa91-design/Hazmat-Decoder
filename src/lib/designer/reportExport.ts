import { jsPDF } from 'jspdf';
import {
  DataLayerStockItem,
  DesignerAssemblyState,
  EXACT_STOCK_STATUS_LABELS,
  HoseAssemblyDesign,
  RulesEvaluationResult,
  ScenarioRecommendationReport,
  VersionedDataLayer,
} from '../../types/designer';
import { StockItemRecord } from '../../types/fitting';
import { analyzeFailureDescription } from './fittingIdentifier';
import { resolveStockItemForFitting, resolveStockItemForHose } from './stockMatcher';
import hydraforgeLogoUrl from '../../assets/images/hydraforge_logo_1797743639031.jpg';

const APP_LOGO_ASSET_URL = hydraforgeLogoUrl;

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

async function loadLogoPngDataUrl(): Promise<{ dataUrl: string; buffer: Uint8Array; width: number; height: number } | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  try {
    const res = await fetch(APP_LOGO_ASSET_URL);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode logo'));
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
      const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      const buffer = pngBlob ? new Uint8Array(await pngBlob.arrayBuffer()) : new Uint8Array();
      return { dataUrl, buffer, width, height };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

async function svgElementToPngDataUrl(svgEl: SVGSVGElement | null): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!svgEl || typeof window === 'undefined') return null;
  try {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const viewBox = (clone.getAttribute('viewBox') || '0 0 980 420').split(/\s+/).map(Number);
    const vbW = viewBox[2] || 980;
    const vbH = viewBox[3] || 420;
    clone.setAttribute('width', String(vbW));
    clone.setAttribute('height', String(vbH));

    const serialized = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('SVG rasterize failed'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      const scale = 2;
      canvas.width = vbW * scale;
      canvas.height = vbH * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const cadBg = svgEl.getAttribute('data-cad-bg') || '#080C14';
      ctx.fillStyle = cadBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return {
        dataUrl: canvas.toDataURL('image/png'),
        width: vbW,
        height: vbH,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

export async function exportDesignBomToExcel(
  design: HoseAssemblyDesign,
  recommendations?: ScenarioRecommendationReport
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const logo = await loadLogoPngDataUrl();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HydraForge — Intelligent Hydraulic Hose & Fittings Designer';
  wb.created = new Date();

  const ws = wb.addWorksheet('Bill of Materials', {
    views: [{ state: 'frozen', ySplit: 6 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const headers = [
    'Line',
    'Component Role',
    'Mfg / Std Code',
    'Hazmat Code',
    'ERP Item Code',
    'Manufacturer',
    'Description',
    'Qty',
    'UOM',
    'Max WP (PSI)',
    'Stock Status',
    'Tier',
    'Warehouse / Bin',
    'Source Reference',
  ];

  ws.columns = [
    { key: 'Line', width: 7 },
    { key: 'Component Role', width: 22 },
    { key: 'Mfg / Std Code', width: 18 },
    { key: 'Hazmat Code', width: 16 },
    { key: 'ERP Item Code', width: 15 },
    { key: 'Manufacturer', width: 18 },
    { key: 'Description', width: 40 },
    { key: 'Qty', width: 9 },
    { key: 'UOM', width: 7 },
    { key: 'Max WP (PSI)', width: 13 },
    { key: 'Stock Status', width: 26 },
    { key: 'Tier', width: 7 },
    { key: 'Warehouse / Bin', width: 24 },
    { key: 'Source Reference', width: 32 },
  ];

  // Header Banner
  for (let r = 1; r <= 4; r++) {
    ws.getRow(r).height = r === 1 ? 24 : 18;
    for (let c = 1; c <= headers.length; c++) {
      ws.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
  }
  ws.mergeCells('A1:B4');
  if (logo && logo.buffer.length > 0) {
    const imgId = wb.addImage({ buffer: logo.buffer as unknown as ArrayBuffer, extension: 'png' });
    ws.addImage(imgId, { tl: { col: 0.1, row: 0.2 }, ext: { width: 140, height: 56 } });
  } else {
    ws.getCell('A1').value = 'HYDRAFORGE';
    ws.getCell('A1').font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0F172A' } };
  }

  ws.mergeCells('C1:N1');
  ws.getCell('C1').value = `HYDRAFORGE HYDRAULIC HOSE ASSEMBLY BOM — ${design.designId}`;
  ws.getCell('C1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };

  ws.mergeCells('C2:N2');
  ws.getCell('C2').value = `Customer: ${design.requirements.customerName}  |  Machine: ${design.requirements.machineModel}  |  Outcome: ${design.validation.overallOutcome} (${design.validation.effectiveAssemblyMaxPsi} PSI Cap)`;
  ws.getCell('C2').font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };

  ws.mergeCells('C3:N3');
  const clockingSuffix = design.cutCalculation.orientationClockingDeg !== undefined ? `  |  Elbow Clocking: ${design.cutCalculation.orientationClockingDeg}° CW` : '';
  ws.getCell('C3').value = `Overall Length: ${design.cutCalculation.overallLengthMm} mm  |  Cut Hose Length: ${design.cutCalculation.cutHoseLengthMm} mm (±${design.cutCalculation.toleranceMm} mm)${clockingSuffix}  |  Qty: ${design.requirements.quantity} Assembly`;
  ws.getCell('C3').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };

  const headerRow = ws.getRow(6);
  headerRow.height = 24;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: i === 0 || i === 7 || i === 8 || i === 11 ? 'center' : 'left', vertical: 'middle' };
  });

  design.bom.forEach((item, idx) => {
    const r = ws.getRow(7 + idx);
    r.height = 22;
    const vals = [
      item.lineNo,
      item.componentRole,
      item.partNumber,
      item.hazmatCode,
      item.erpItemCode,
      item.manufacturer,
      item.description,
      item.quantity,
      item.uom,
      item.pressureRatingPsi ?? '—',
      item.stockStatus,
      `T${item.priorityTier}`,
      item.warehouseBin,
      item.sourceReference,
    ];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (cIdx === 10) {
        const statusFill =
          item.stockStatus === 'IN STOCK'
            ? 'FFD1FAE5'
            : item.stockStatus === 'LOW STOCK'
              ? 'FFFEF3C7'
              : item.stockStatus === 'OUT OF STOCK' || item.stockStatus === 'TECHNICAL VERIFICATION REQUIRED'
                ? 'FFFEE2E2'
                : 'FFE0F2FE';
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusFill } };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      }
    });
  });

  // Sheet 2: 20-Section Engineering Dossier & 15 Checks
  const ws2 = wb.addWorksheet('Engineering Dossier');
  ws2.columns = [
    { key: 'Section', width: 28 },
    { key: 'Detail', width: 72 },
    { key: 'Outcome', width: 16 },
  ];
  ws2.addRow(['HYDRAFORGE ENGINEERING VALIDATION & 20-SECTION SUMMARY', '', '']).font = { bold: true, size: 13 };
  ws2.addRow(['1. Customer', design.requirements.customerName, '']);
  ws2.addRow(['2. Machine / Equipment', design.requirements.machineModel, '']);
  ws2.addRow(['3. Application', design.requirements.applicationLocation, '']);
  ws2.addRow(['4. Operating Conditions', `${design.requirements.operatingPressure} ${design.requirements.pressureUnit}, ${design.requirements.operatingTempMinC}..${design.requirements.operatingTempMaxC} °C`, '']);
  ws2.addRow(['5. Hydraulic Medium', design.requirements.hydraulicMedium, '']);
  ws2.addRow(['7. Selected Hose', `${design.selectedHose.manufacturer} ${design.selectedHose.family} (${design.selectedHose.partNumber})`, design.hoseStockMatch.availabilityStatus]);
  ws2.addRow(['13. Crimp End A', `${design.crimpEndA.statusMessage} | OD ${design.crimpEndA.crimpDiameterDisplay} | Die ${design.crimpEndA.dieSet}`, design.crimpEndA.verified ? 'VERIFIED' : 'UNVERIFIED']);
  ws2.addRow(['13. Crimp End B', `${design.crimpEndB.statusMessage} | OD ${design.crimpEndB.crimpDiameterDisplay} | Die ${design.crimpEndB.dieSet}`, design.crimpEndB.verified ? 'VERIFIED' : 'UNVERIFIED']);
  ws2.addRow(['14. Cut Length', `Overall ${design.cutCalculation.overallLengthMm} mm | Cut Hose ${design.cutCalculation.cutHoseLengthMm} mm`, '']);
  ws2.addRow(['20. Approval Status', design.validation.approvedForWorkshop ? 'APPROVED FOR WORKSHOP' : `HOLD / REJECTED (${design.validation.overallOutcome})`, design.validation.overallOutcome]);

  const failureReport =
    recommendations?.failureAnalysis ||
    analyzeFailureDescription(design.requirements.plainLanguageInput || '', {
      requiredPsi: design.requirements.operatingPressure,
      assemblyMaxPsi: design.validation.effectiveAssemblyMaxPsi,
      dashSize: design.selectedHose.dashSize,
    });
  if (failureReport.hasFailureDescription) {
    ws2.addRow(['', '', '']);
    ws2.addRow(['Failure Root-Cause & Prevention', failureReport.symptomSummary || 'Failure symptom analyzed', 'DIAGNOSIS']).font = { bold: true };
    failureReport.findings.forEach((f) => {
      ws2.addRow([f.label, `${f.evidence} | Action: ${f.preventiveActions.join(' ')}`, f.certainty]);
    });
  }
  if (recommendations) {
    ws2.addRow(['', '', '']);
    ws2.addRow(['Stock-First Priority & Inventory', recommendations.stockPriorityLabel, recommendations.inventoryConnected ? 'CONNECTED' : 'UNCONNECTED']).font = { bold: true };
    ws2.addRow(['Inventory Status Note', recommendations.inventoryStatusNote, '']);
  }

  ws2.addRow(['', '', '']);
  ws2.addRow(['16. 15-Point Engineering Validation Checks', 'Rule Detail', 'Outcome']).font = { bold: true };
  design.validation.checks.forEach((chk) => {
    ws2.addRow([chk.title, chk.ruleDetail, chk.outcome]);
  });

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${design.designId}_HydraForge_BOM.xlsx`
  );
}

export async function exportDesignReportToPdf(
  design: HoseAssemblyDesign,
  svgElement: SVGSVGElement | null,
  recommendations?: ScenarioRecommendationReport
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logo = await loadLogoPngDataUrl();
  const schematic = await svgElementToPngDataUrl(svgElement);

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 280) {
      doc.addPage();
      y = 14;
    }
  };

  // Header Banner
  doc.setFillColor(14, 17, 24);
  doc.rect(0, 0, pageWidth, 28, 'F');
  if (logo?.dataUrl) {
    doc.addImage(logo.dataUrl, 'PNG', margin, 4.5, 32, 19);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('HYDRAFORGE — HYDRAULIC HOSE & FITTINGS DESIGN REPORT', logo ? margin + 36 : margin, 12);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(186, 200, 224);
  doc.text(
    `Design ID: ${design.designId}  |  Generated: ${new Date(design.createdAtIso).toLocaleDateString('en-GB')}  |  Engineering Outcome: ${design.validation.overallOutcome}`,
    logo ? margin + 39 : margin,
    19
  );

  y = 35;

  // 20. Approval Status Banner
  const approvalBg: [number, number, number] =
    design.validation.overallOutcome === 'GREEN'
      ? [16, 185, 129]
      : design.validation.overallOutcome === 'AMBER'
        ? [245, 158, 11]
        : [225, 29, 72];
  doc.setFillColor(...approvalBg);
  doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const approvalText = design.validation.approvedForWorkshop
    ? `SECTION 20 STATUS: APPROVED FOR WORKSHOP FABRICATION — MAX ASSEMBLY WP ${design.validation.effectiveAssemblyMaxPsi} PSI`
    : `SECTION 20 STATUS: ${design.validation.overallOutcome} — DO NOT APPROVE UNTIL UNRESOLVED ITEMS ARE CLEARED`;
  doc.text(approvalText, margin + 3, y + 6.5);
  y += 15;

  // Sections 1–14 Structured Engineering Grid
  doc.setTextColor(15, 23, 42);
  const reportPairs: Array<[string, string]> = [
    ['1. Customer Details', design.requirements.customerName || '—'],
    ['2. Equipment Details', design.requirements.machineModel || '—'],
    ['3. Application', design.requirements.applicationLocation || '—'],
    [
      '4. Operating Conditions',
      `${design.requirements.operatingPressure} ${design.requirements.pressureUnit} (Temp ${design.requirements.operatingTempMinC}..${design.requirements.operatingTempMaxC}°C · ${design.requirements.abrasionEnvironment})`,
    ],
    ['5. Hydraulic Medium', design.requirements.hydraulicMedium.replace(/_/g, ' ')],
    [
      '6. Required Pressure',
      `${design.requirements.operatingPressure} ${design.requirements.pressureUnit}${design.requirements.maxSpikePressure ? ` (Spike ${design.requirements.maxSpikePressure} ${design.requirements.pressureUnit})` : ''} · Effective Assembly Cap: ${design.validation.effectiveAssemblyMaxPsi} PSI (${design.validation.effectiveAssemblyMaxBar} bar)`,
    ],
    [
      '7. Selected Hose',
      `${design.selectedHose.manufacturer} ${design.selectedHose.family} (${design.selectedHose.partNumber}) · ${design.selectedHose.standard} · Dash ${design.selectedHose.dashSize} · Rated ${design.selectedHose.maxWorkingPressurePsi} PSI · MBR ${design.selectedHose.minBendRadiusMm} mm`,
    ],
    [
      '8. End A Fitting Spec',
      `${design.endAHoseFitting.partNumber} · ${design.endAHoseFitting.description} (${design.endAHoseFitting.threadSpec} · ${design.endAHoseFitting.sealingMethod})`,
    ],
    [
      '9. End B Fitting Spec',
      `${design.endBHoseFitting.partNumber} · ${design.endBHoseFitting.description} (${design.endBHoseFitting.threadSpec} · ${design.endBHoseFitting.sealingMethod})`,
    ],
    [
      '10. Adapter / Reducer Chain',
      `End A: ${design.endAChain.map((n) => n.partNumber).join(' -> ')} | End B: ${design.endBChain.map((n) => n.partNumber).join(' -> ')}`,
    ],
    [
      '11. Manufacturer Codes',
      `Hose: ${design.selectedHose.partNumber} | End A: ${design.endAHoseFitting.partNumber} + ${design.crimpEndA.ferrulePartNumber} | End B: ${design.endBHoseFitting.partNumber} + ${design.crimpEndB.ferrulePartNumber}`,
    ],
    [
      '12. Client / ERP Stock Availability',
      `Hose: ${design.hoseStockMatch.availabilityStatus} | End A: ${design.endAFittingStock.availabilityStatus} | End B: ${design.endBFittingStock.availabilityStatus}`,
    ],
    [
      '13. Crimping Specs',
      `End A: ${design.crimpEndA.verified ? `${design.crimpEndA.crimpDiameterDisplay} (${design.crimpEndA.dieSet}, Insert ${design.crimpEndA.insertionDepthDisplay})` : design.crimpEndA.statusMessage}`,
    ],
    [
      '14. Hose Cutting Length',
      `Overall ${design.cutCalculation.overallLengthMm} mm − Cut-Off A (${design.cutCalculation.endACutOffMm} mm) − Cut-Off B (${design.cutCalculation.endBCutOffMm} mm) = Cut Hose ${design.cutCalculation.cutHoseLengthMm} mm ± ${design.cutCalculation.toleranceMm} mm${design.cutCalculation.orientationClockingDeg !== undefined ? ` · Elbow Phase Clocking: ${design.cutCalculation.orientationClockingDeg}° CW` : ''}`,
    ],
  ];

  reportPairs.forEach(([label, val]) => {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(val, contentWidth - 48);
    doc.text(wrapped, margin + 48, y);
    y += Math.max(5.5, wrapped.length * 4.2 + 1.5);
  });

  // 17. Technical Illustration (rasterized SVG when CAD canvas is mounted, or crisp vector fallback)
  ensureSpace(88);
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('17. Technical Assembly Schematic (Verify Against Manufacturer CAD Drawing)', margin, y);
  y += 4;

  if (schematic) {
    const drawH = Math.min(82, (contentWidth * schematic.height) / schematic.width);
    doc.addImage(schematic.dataUrl, 'PNG', margin, y, contentWidth, drawH);
    y += drawH + 6;
  } else {
    const boxH = 76;
    // Crisp White Engineering Print Sheet with Double Border
    doc.setFillColor(255, 255, 255);
    doc.rect(margin, y, contentWidth, boxH, 'F');
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.45);
    doc.rect(margin, y, contentWidth, boxH, 'S');
    doc.setLineWidth(0.18);
    doc.rect(margin + 1.2, y + 1.2, contentWidth - 2.4, boxH - 2.4, 'S');

    // Subtle CAD grid lines
    doc.setDrawColor(235, 240, 247);
    for (let gx = margin + 12; gx < margin + contentWidth; gx += 12) {
      doc.line(gx, y + 8, gx, y + boxH - 14);
    }
    for (let gy = y + 14; gy < y + boxH - 14; gy += 12) {
      doc.line(margin + 2, gy, margin + contentWidth - 2, gy);
    }

    // Header bar
    doc.setFillColor(241, 245, 249);
    doc.rect(margin + 1.2, y + 1.2, contentWidth - 2.4, 7, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.line(margin + 1.2, y + 8.2, margin + contentWidth - 1.2, y + 8.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(29, 78, 216);
    doc.text('HYDRAFORGE ENGINEERING CAD SCHEMATIC — VERIFY AGAINST MANUFACTURER DRAWING', margin + 3.5, y + 5.8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `DWG ${design.designId}  |  OAL ${design.cutCalculation.overallLengthMm} mm  |  CUT ${design.cutCalculation.cutHoseLengthMm} mm`,
      margin + contentWidth - 3.5,
      y + 5.8,
      { align: 'right' }
    );

    const midY = y + 36;
    const ferruleAX = margin + 40;
    const hoseStartX = ferruleAX + 12;
    const hoseEndX = margin + contentWidth - 52;
    const ferruleBX = hoseEndX;

    // Datum Centerline
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([3, 1.5], 0);
    doc.line(margin + 10, midY, margin + contentWidth - 10, midY);
    doc.setLineDashPattern([], 0);

    // Overall Length ISO Dimension Line
    const oalX1 = margin + 22;
    const oalX2 = margin + contentWidth - 22;
    doc.setDrawColor(29, 78, 216);
    doc.setLineWidth(0.25);
    doc.line(oalX1, y + 13, oalX1, midY - 7);
    doc.line(oalX2, y + 13, oalX2, midY - 7);
    doc.line(oalX1, y + 15.5, oalX2, y + 15.5);
    // Arrowheads
    doc.setFillColor(29, 78, 216);
    doc.triangle(oalX1, y + 15.5, oalX1 + 2.5, y + 14.5, oalX1 + 2.5, y + 16.5, 'F');
    doc.triangle(oalX2, y + 15.5, oalX2 - 2.5, y + 14.5, oalX2 - 2.5, y + 16.5, 'F');

    doc.setFillColor(239, 246, 255);
    doc.rect(margin + contentWidth / 2 - 42, y + 12.2, 84, 5.5, 'F');
    doc.setTextColor(29, 78, 216);
    doc.setFontSize(7);
    doc.text(
      `OAL: ${design.cutCalculation.overallLengthMm} ± ${design.cutCalculation.toleranceMm} mm (CUT HOSE: ${design.cutCalculation.cutHoseLengthMm} mm)`,
      margin + contentWidth / 2,
      y + 16,
      { align: 'center' }
    );

    // End A Fitting + Hex Nut
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.3);
    if (design.endAHoseFitting.geometry === '90°') {
      doc.setFillColor(203, 213, 225);
      doc.rect(ferruleAX - 11, midY - 3, 11, 6, 'FD');
      doc.rect(ferruleAX - 16, midY - 3, 5.5, 14, 'FD');
      doc.setFillColor(147, 197, 253);
      doc.rect(ferruleAX - 18.5, midY + 11, 10.5, 6, 'FD');
    } else if (design.endAHoseFitting.geometry === '45°') {
      doc.setFillColor(203, 213, 225);
      doc.rect(ferruleAX - 10, midY - 3, 10, 6, 'FD');
      doc.line(ferruleAX - 10, midY, ferruleAX - 18, midY + 8);
      doc.setFillColor(147, 197, 253);
      doc.rect(ferruleAX - 21, midY + 7, 7, 6, 'FD');
    } else {
      doc.setFillColor(203, 213, 225);
      doc.rect(ferruleAX - 10, midY - 3.5, 10, 7, 'FD');
      doc.setFillColor(147, 197, 253);
      doc.rect(ferruleAX - 18, midY - 5, 8, 10, 'FD');
      doc.line(ferruleAX - 18, midY - 2.3, ferruleAX - 10, midY - 2.3);
      doc.line(ferruleAX - 18, midY + 2.3, ferruleAX - 10, midY + 2.3);
    }

    // Ferrule A with Flutes
    doc.setFillColor(245, 158, 11);
    doc.rect(ferruleAX, midY - 6, 12, 12, 'FD');
    doc.setDrawColor(120, 53, 15);
    doc.line(ferruleAX + 3.5, midY - 6, ferruleAX + 3.5, midY + 6);
    doc.line(ferruleAX + 6.5, midY - 6, ferruleAX + 6.5, midY + 6);
    doc.line(ferruleAX + 9.5, midY - 6, ferruleAX + 9.5, midY + 6);

    // Hose Cylinder Body
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(15, 23, 42);
    doc.rect(hoseStartX, midY - 5.5, hoseEndX - hoseStartX, 11, 'FD');
    doc.setDrawColor(71, 85, 105);
    doc.line(hoseStartX + 2, midY - 3.5, hoseEndX - 2, midY - 3.5);
    doc.setTextColor(248, 250, 252);
    doc.setFontSize(7);
    doc.text(
      `${design.selectedHose.manufacturer.toUpperCase()} ${design.selectedHose.family.toUpperCase()} · ${design.selectedHose.dashSize} · ${design.selectedHose.maxWorkingPressurePsi} PSI`,
      margin + contentWidth / 2,
      midY + 1.5,
      { align: 'center' }
    );

    // Ferrule B with Flutes
    doc.setDrawColor(30, 41, 59);
    doc.setFillColor(245, 158, 11);
    doc.rect(ferruleBX, midY - 6, 12, 12, 'FD');
    doc.setDrawColor(120, 53, 15);
    doc.line(ferruleBX + 2.5, midY - 6, ferruleBX + 2.5, midY + 6);
    doc.line(ferruleBX + 5.5, midY - 6, ferruleBX + 5.5, midY + 6);
    doc.line(ferruleBX + 8.5, midY - 6, ferruleBX + 8.5, midY + 6);

    // End B Fitting + Hex Nut
    doc.setDrawColor(30, 41, 59);
    const bRight = ferruleBX + 12;
    if (design.endBHoseFitting.geometry === '90°') {
      doc.setFillColor(203, 213, 225);
      doc.rect(bRight, midY - 3, 11, 6, 'FD');
      doc.rect(bRight + 10.5, midY - 3, 5.5, 14, 'FD');
      doc.setFillColor(147, 197, 253);
      doc.rect(bRight + 8, midY + 11, 10.5, 6, 'FD');
    } else if (design.endBHoseFitting.geometry === '45°') {
      doc.setFillColor(203, 213, 225);
      doc.rect(bRight, midY - 3, 10, 6, 'FD');
      doc.line(bRight + 10, midY, bRight + 18, midY + 8);
      doc.setFillColor(147, 197, 253);
      doc.rect(bRight + 14, midY + 7, 7, 6, 'FD');
    } else {
      doc.setFillColor(203, 213, 225);
      doc.rect(bRight, midY - 3.5, 10, 7, 'FD');
      doc.setFillColor(147, 197, 253);
      doc.rect(bRight + 10, midY - 5, 8, 10, 'FD');
      doc.line(bRight + 10, midY - 2.3, bRight + 18, midY - 2.3);
      doc.line(bRight + 10, midY + 2.3, bRight + 18, midY + 2.3);
    }

    // Bottom ISO CAD Title / Callout Strip
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + 1.2, y + boxH - 16, contentWidth - 2.4, 14.8, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.line(margin + 1.2, y + boxH - 16, margin + contentWidth - 1.2, y + boxH - 16);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(6.8);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `[A] ${design.endAHoseFitting.partNumber} (${design.endAHoseFitting.geometry} ${design.endAHoseFitting.threadStandard.replace(/_/g, ' ')} ${design.endAHoseFitting.dashSize})`,
      margin + 3.5,
      y + boxH - 10.5
    );
    doc.text(
      `[B] ${design.endBHoseFitting.partNumber} (${design.endBHoseFitting.geometry} ${design.endBHoseFitting.threadStandard.replace(/_/g, ' ')} ${design.endBHoseFitting.dashSize})`,
      margin + contentWidth - 3.5,
      y + boxH - 10.5,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Ferrule A: ${design.crimpEndA.ferrulePartNumber}  |  Crimp A: ${design.crimpEndA.verified ? design.crimpEndA.crimpDiameterDisplay : 'UNVERIFIED'}`,
      margin + 3.5,
      y + boxH - 4.5
    );
    doc.text(
      `Ferrule B: ${design.crimpEndB.ferrulePartNumber}  |  WP Cap: ${design.validation.effectiveAssemblyMaxPsi} PSI`,
      margin + contentWidth - 3.5,
      y + boxH - 4.5,
      { align: 'right' }
    );

    y += boxH + 6;
  }

  // 15. Bill of Materials Table
  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('15. Bill of Materials (BOM)', margin, y);
  y += 5;

  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 6.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.5);
  doc.text('#', margin + 2, y + 4.3);
  doc.text('Role', margin + 8, y + 4.3);
  doc.text('Part / Hazmat Code', margin + 44, y + 4.3);
  doc.text('Qty', margin + 90, y + 4.3);
  doc.text('Stock Status', margin + 105, y + 4.3);
  doc.text('Description', margin + 144, y + 4.3);
  y += 7;

  doc.setFont('helvetica', 'normal');
  design.bom.forEach((line) => {
    ensureSpace(7);
    doc.setTextColor(30, 41, 59);
    doc.text(String(line.lineNo), margin + 2, y + 3.8);
    doc.text(line.componentRole.slice(0, 22), margin + 8, y + 3.8);
    doc.text(`${line.partNumber} / ${line.hazmatCode}`.slice(0, 24), margin + 44, y + 3.8);
    doc.text(`${line.quantity} ${line.uom}`, margin + 90, y + 3.8);
    doc.text(line.stockStatus.slice(0, 22), margin + 105, y + 3.8);
    doc.text(line.description.slice(0, 26), margin + 144, y + 3.8);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 5.5, margin + contentWidth, y + 5.5);
    y += 6;
  });

  // 16. 15-Check Validation Summary
  ensureSpace(28);
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('16. Automatic Engineering Validation (15 Checks)', margin, y);
  y += 5;
  doc.setFontSize(7.8);
  design.validation.checks.forEach((chk) => {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(
      chk.outcome === 'GREEN' ? 5 : chk.outcome === 'AMBER' ? 180 : 190,
      chk.outcome === 'GREEN' ? 120 : chk.outcome === 'AMBER' ? 100 : 18,
      chk.outcome === 'GREEN' ? 80 : chk.outcome === 'AMBER' ? 10 : 60
    );
    doc.text(`[${chk.outcome}]`, margin, y);
    doc.setTextColor(30, 41, 59);
    const lineTxt = `${chk.title} — ${chk.ruleDetail}`;
    const wrapped = doc.splitTextToSize(lineTxt, contentWidth - 18);
    doc.setFont('helvetica', 'normal');
    doc.text(wrapped, margin + 16, y);
    y += Math.max(4.8, wrapped.length * 3.8 + 1);
  });

  // 18 & 19. Assembly & Final Inspection Instructions
  ensureSpace(30);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('18. Assembly Instructions & 19. Final Inspection Requirements', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const combinedSteps = [
    ...design.crimpEndA.assemblyInstructions.map((s, i) => `18.${i + 1} ${s}`),
    ...design.crimpEndA.inspectionRequirements.map((s, i) => `19.${i + 1} [QA] ${s}`),
  ];
  combinedSteps.forEach((step) => {
    ensureSpace(7);
    const wrapped = doc.splitTextToSize(step, contentWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4 + 1;
  });

  // Failure Analysis & Data Provenance Disclosure
  const pdfFailure =
    recommendations?.failureAnalysis ||
    analyzeFailureDescription(design.requirements.plainLanguageInput || '', {
      requiredPsi: design.requirements.operatingPressure,
      assemblyMaxPsi: design.validation.effectiveAssemblyMaxPsi,
      dashSize: design.selectedHose.dashSize,
    });

  if (pdfFailure.hasFailureDescription && pdfFailure.findings.length > 0) {
    ensureSpace(22);
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('20. Root-Cause Failure Analysis & Preventive Actions', margin, y);
    y += 5;
    doc.setFontSize(8);
    pdfFailure.findings.forEach((f) => {
      ensureSpace(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9);
      doc.text(`${f.label} [${f.certainty === 'CONFIRMED_SYMPTOM' ? 'Confirmed Symptom' : 'Suspected Cause'}]`, margin, y);
      y += 4;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      const wrapped = doc.splitTextToSize(`${f.evidence} Preventive actions: ${f.preventiveActions.join(' ')}`, contentWidth);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 3.8 + 1.5;
    });
  }

  if (recommendations) {
    ensureSpace(18);
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('21. Stock-First Verification & Data Provenance', margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    const invWrapped = doc.splitTextToSize(
      `${recommendations.stockPriorityLabel} — ${recommendations.inventoryStatusNote}`,
      contentWidth
    );
    doc.text(invWrapped, margin, y);
    y += invWrapped.length * 3.8 + 1.5;
    recommendations.provenance.slice(0, 6).forEach((p) => {
      ensureSpace(6);
      const line = `${p.field}: ${p.value} [${p.provenance.replace(/_/g, ' ')}]`;
      const wrapped = doc.splitTextToSize(line, contentWidth);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 3.6 + 0.8;
    });
  }

  doc.save(`${design.designId}_HydraForge_Engineering_Report.pdf`);
}

// ============================================================================
// WORKBENCH ASSEMBLY DESIGNER PDF & BOM EXPORTS (PROVENANCE, WATERMARK, AUDIT)
// ============================================================================

export interface WorkbenchExportInspection {
  readinessStatus: string;
  isIncomplete: boolean;
  watermarkApplied: boolean;
  watermarkText: string | null;
  outstandingChecks: Array<{ ruleId: string; status: string; message: string }>;
  bomRows: Array<{
    lineNo: number;
    role: string;
    sku: string;
    manufacturerCode: string;
    description: string;
    qtyRequired: string;
    stockStatus: string;
    procurementFlag: boolean;
    provenance: string;
  }>;
}

export function inspectWorkbenchExportState(
  state: DesignerAssemblyState,
  evaluation: RulesEvaluationResult,
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[] = [],
  erpRecords: StockItemRecord[] = []
): WorkbenchExportInspection {
  const isIncomplete = evaluation.readiness !== 'Verified' && evaluation.readiness !== 'Released';
  const watermarkText = isIncomplete ? 'NOT APPROVED FOR BUILD' : null;
  const outstandingChecks = evaluation.checks
    .filter((c) => c.status !== 'Pass')
    .map((c) => ({ ruleId: c.ruleId, status: c.status, message: c.message }));

  const hosesById = new Map(dataLayer.hoses.map((h) => [h.id, h]));
  const fittingsById = new Map(dataLayer.fittings.map((f) => [f.id, f]));
  const bomRows: WorkbenchExportInspection['bomRows'] = [];

  let lineNo = 1;
  const hose = state.selectedHoseId ? hosesById.get(state.selectedHoseId) : null;
  if (hose) {
    const stock = resolveStockItemForHose(hose, stockPool, erpRecords);
    const cutLen = evaluation.cutLengthResult.cutLengthMm;
    bomRows.push({
      lineNo: lineNo++,
      role: 'Hydraulic Hose',
      sku: stock.sku,
      manufacturerCode: hose.partNumber,
      description: `${hose.manufacturer} ${hose.series} ${hose.standard} (-${hose.dashSize})`,
      qtyRequired: cutLen ? `${(cutLen / 1000).toFixed(3)} m (${cutLen} mm cut)` : 'Length Pending',
      stockStatus: EXACT_STOCK_STATUS_LABELS[stock.status],
      procurementFlag: stock.status !== 'in_stock',
      provenance: hose.source,
    });
  }

  const pushFittingGroup = (endLabel: 'End A' | 'End B', adapterIds: string[], fittingId: string | null) => {
    adapterIds.forEach((id, idx) => {
      const adp = fittingsById.get(id);
      if (!adp) return;
      const st = resolveStockItemForFitting(adp, stockPool, erpRecords);
      bomRows.push({
        lineNo: lineNo++,
        role: `${endLabel} Adapter #${idx + 1}`,
        sku: st.sku,
        manufacturerCode: adp.manufacturerCode,
        description: adp.description,
        qtyRequired: '1 EA',
        stockStatus: EXACT_STOCK_STATUS_LABELS[st.status],
        procurementFlag: st.status !== 'in_stock',
        provenance: adp.source,
      });
    });

    if (fittingId) {
      const fit = fittingsById.get(fittingId);
      if (fit) {
        const st = resolveStockItemForFitting(fit, stockPool, erpRecords);
        bomRows.push({
          lineNo: lineNo++,
          role: `${endLabel} Hose Fitting`,
          sku: st.sku,
          manufacturerCode: fit.manufacturerCode,
          description: fit.description,
          qtyRequired: '1 EA',
          stockStatus: EXACT_STOCK_STATUS_LABELS[st.status],
          procurementFlag: st.status !== 'in_stock',
          provenance: fit.source,
        });
      }
    }
  };

  pushFittingGroup('End A', state.endA.adapterIds, state.endA.hoseEndFittingId);
  pushFittingGroup('End B', state.endB.adapterIds, state.endB.hoseEndFittingId);

  return {
    readinessStatus: evaluation.readiness,
    isIncomplete,
    watermarkApplied: isIncomplete,
    watermarkText,
    outstandingChecks,
    bomRows,
  };
}

export async function buildWorkbenchJobReportPdf(
  state: DesignerAssemblyState,
  evaluation: RulesEvaluationResult,
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[] = [],
  erpRecords: StockItemRecord[] = [],
  svgElement: SVGSVGElement | null = null
): Promise<{ doc: jsPDF; inspection: WorkbenchExportInspection }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const inspection = inspectWorkbenchExportState(state, evaluation, dataLayer, stockPool, erpRecords);
  const logo = await loadLogoPngDataUrl();
  const schematic = await svgElementToPngDataUrl(svgElement);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  const drawWatermarkIfIncomplete = () => {
    if (!inspection.watermarkApplied || !inspection.watermarkText) return;
    doc.saveGraphicsState();
    doc.setTextColor(220, 38, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(34);
    doc.text(inspection.watermarkText, pageWidth / 2, pageHeight / 2, {
      align: 'center',
      angle: 35,
    });
    doc.setFontSize(10);
    doc.text(`READINESS: ${inspection.readinessStatus.toUpperCase()} — ${inspection.outstandingChecks.length} OUTSTANDING CHECK(S)`, pageWidth / 2, pageHeight / 2 + 12, {
      align: 'center',
      angle: 35,
    });
    doc.restoreGraphicsState();
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 278) {
      doc.addPage();
      drawWatermarkIfIncomplete();
      y = 14;
    }
  };

  // Header
  doc.setFillColor(14, 17, 24);
  doc.rect(0, 0, pageWidth, 26, 'F');
  if (logo?.dataUrl) {
    doc.addImage(logo.dataUrl, 'PNG', margin, 4, 28, 17);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('HYDRAFORGE ASSEMBLY DESIGNER — JOB REPORT', logo ? margin + 32 : margin, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(186, 200, 224);
  doc.text(
    `Job ID: ${state.assemblyId}  |  Readiness: ${evaluation.readiness}  |  Pass: ${evaluation.counts.pass} · Pending: ${evaluation.counts.pending} · Fail: ${evaluation.counts.fail}`,
    logo ? margin + 32 : margin,
    18
  );

  y = 32;
  drawWatermarkIfIncomplete();

  if (inspection.watermarkApplied) {
    doc.setFillColor(225, 29, 72);
    doc.roundedRect(margin, y, contentWidth, 9, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(`NOT APPROVED FOR BUILD — STATUS: ${evaluation.readiness.toUpperCase()} (${inspection.outstandingChecks.length} OUTSTANDING CHECKS)`, margin + 3, y + 6);
    y += 13;
  }

  // Customer request & extracted fields with provenance
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. Customer Request & Extracted Specifications (with Provenance)', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const rawReqLines = doc.splitTextToSize(`Request: ${state.rawIntakeText || 'No free-text request entered.'}`, contentWidth);
  doc.text(rawReqLines, margin, y);
  y += rawReqLines.length * 4 + 2;

  const specRows: Array<[string, string, string]> = [
    ['Equipment', state.equipment.value || 'Unknown / not in data layer', state.equipment.provenance],
    ['Application', state.application.value || 'Unknown / not in data layer', state.application.provenance],
    ['Reported Pressure', state.reportedPressureBar.value !== null ? `${state.reportedPressureBar.value} bar` : 'Unknown', state.reportedPressureBar.provenance],
    ['Relief Valve Setting', state.reliefValveBar.value !== null ? `${state.reliefValveBar.value} bar` : 'Unknown', state.reliefValveBar.provenance],
    ['Expected Surge', state.expectedSurgeBar.value !== null ? `${state.expectedSurgeBar.value} bar` : 'Unknown', state.expectedSurgeBar.provenance],
    ['Hydraulic Fluid', state.fluidType.value || 'Unknown', state.fluidType.provenance],
    ['Working Temperature', state.workingTempC.value !== null ? `${state.workingTempC.value} °C` : 'Unknown', state.workingTempC.provenance],
    ['Overall Length (OAL)', state.overallLengthMm.value !== null ? `${state.overallLengthMm.value} mm` : 'Unknown', state.overallLengthMm.provenance],
    ['Effective Rating Cap', evaluation.effectiveAssemblyRatingBar !== null ? `${evaluation.effectiveAssemblyRatingBar} bar (${evaluation.limitingComponent})` : 'Pending', 'manufacturer_data'],
  ];

  specRows.forEach(([k, v, prov]) => {
    ensureSpace(6);
    doc.setFont('helvetica', 'bold');
    doc.text(`${k}:`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(`${v}  [${prov}]`, margin + 45, y);
    y += 4.8;
  });

  // Failure Record
  ensureSpace(20);
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('2. Failure Record (3-Field Separation)', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Observed Damage: ${state.failure.observedDamage.value || 'None recorded'} [${state.failure.observedDamage.provenance}]`, margin, y);
  y += 4.5;
  doc.text(`Suspected Cause: ${state.failure.suspectedCause.value || 'None recorded'} [${state.failure.suspectedCause.provenance}]`, margin, y);
  y += 4.5;
  doc.text(`Confirmed Cause (Tech Only): ${state.failure.confirmedCause.value || 'Not yet confirmed by technician'} [${state.failure.confirmedCause.provenance}]`, margin, y);
  y += 6;

  // Schematic label
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('3. Connection Diagram — Illustrative (Not for dimensional fabrication unless verified)', margin, y);
  y += 5;
  if (schematic) {
    const drawH = Math.min(60, (contentWidth * schematic.height) / schematic.width);
    ensureSpace(drawH + 6);
    doc.addImage(schematic.dataUrl, 'PNG', margin, y, contentWidth, drawH);
    y += drawH + 5;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.text('Illustrative schematic not captured; refer to live Assembly Diagram panel.', margin, y);
    y += 6;
  }

  // Outstanding Checks & Full Rules Table
  ensureSpace(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`4. Rules Engine Checks (Outstanding: ${inspection.outstandingChecks.length})`, margin, y);
  y += 5;
  doc.setFontSize(7.8);
  evaluation.checks.forEach((chk) => {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.text(`[${chk.status.toUpperCase()}] ${chk.ruleId}`, margin, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(`${chk.title} — ${chk.message}`, contentWidth - 28);
    doc.text(wrapped, margin + 28, y);
    y += Math.max(4.5, wrapped.length * 3.8 + 1);
  });

  // Override Log & Sign-Offs
  ensureSpace(22);
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('5. Supervisor Overrides & Sign-Offs', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  if (state.overrides.length === 0) {
    doc.text('No supervisor overrides recorded.', margin, y);
    y += 4.5;
  } else {
    state.overrides.forEach((ov) => {
      ensureSpace(6);
      doc.text(`${ov.ruleId} override by ${ov.approverName} (${ov.timestamp}): ${ov.reason}`, margin, y);
      y += 4.5;
    });
  }
  doc.text(`Builder: ${state.builderName} (${state.builderId})  |  Approver: ${state.approverName || 'Pending Sign-Off'} ${state.releasedAt ? `on ${state.releasedAt}` : ''}`, margin, y);

  return { doc, inspection };
}

export async function exportWorkbenchReportToPdf(
  state: DesignerAssemblyState,
  evaluation: RulesEvaluationResult,
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[] = [],
  erpRecords: StockItemRecord[] = [],
  svgElement: SVGSVGElement | null = null
): Promise<WorkbenchExportInspection> {
  const { doc, inspection } = await buildWorkbenchJobReportPdf(
    state,
    evaluation,
    dataLayer,
    stockPool,
    erpRecords,
    svgElement
  );
  doc.save(`${state.assemblyId}_HydraForge_Job_Report.pdf`);
  return inspection;
}

export async function exportWorkbenchBomToExcel(
  state: DesignerAssemblyState,
  evaluation: RulesEvaluationResult,
  dataLayer: VersionedDataLayer,
  stockPool: DataLayerStockItem[] = [],
  erpRecords: StockItemRecord[] = []
): Promise<WorkbenchExportInspection> {
  const { default: ExcelJS } = await import('exceljs');
  const inspection = inspectWorkbenchExportState(state, evaluation, dataLayer, stockPool, erpRecords);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Workbench BOM');

  ws.addRow([`HYDRAFORGE BOM — ${state.assemblyId}`, `READINESS: ${evaluation.readiness}`, inspection.watermarkText || 'VERIFIED / RELEASED']).font = { bold: true };
  ws.addRow(['Line', 'Role', 'SKU', 'Manufacturer Code', 'Description', 'Qty Required', 'Stock Status', 'Procurement Flag', 'Data Source / Provenance']).font = { bold: true };

  inspection.bomRows.forEach((r) => {
    ws.addRow([
      r.lineNo,
      r.role,
      r.sku,
      r.manufacturerCode,
      r.description,
      r.qtyRequired,
      r.stockStatus,
      r.procurementFlag ? 'PROCUREMENT REQUIRED' : 'OK',
      r.provenance,
    ]);
  });

  if (inspection.outstandingChecks.length > 0) {
    ws.addRow([]);
    ws.addRow(['OUTSTANDING CHECKS', 'STATUS', 'DETAIL']).font = { bold: true };
    inspection.outstandingChecks.forEach((c) => {
      ws.addRow([c.ruleId, c.status, c.message]);
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${state.assemblyId}_HydraForge_BOM.xlsx`
  );
  return inspection;
}

