import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  History,
  Loader2,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  AiOrderLineResult,
  CURRENCY_OPTIONS,
  ExportPricingSource,
  FittingInput,
  FittingRecord,
  GatesReferenceRecord,
  HazmatPriceInput,
  HazmatPriceRecord,
  HazmatStockRecord,
  SearchHistoryEntry,
  SingleDecodeResult,
  StockItemRecord,
} from '../types/fitting';
import {
  bulkImportFittings,
  createFitting,
  DashboardStats,
  logAiDecodingHistory,
  logSearchHistory,
} from '../lib/firestoreService';
import {
  CatalogueDecoderIndex,
  createCatalogueDecoderIndex,
  decodeSingleCodeFast,
  expandCodeAliases,
  parseClientQuantityFromLine,
  resolveOrderLineFast,
  selectTopReferencesForAi,
} from '../lib/decodingEngine';
import { prepareDocumentForOcr } from '../lib/documentReader';
import { inferBestCategoryFromDescription, inferFittingCategory } from '../lib/fittingClassifier';
import { ScrollableContainer } from './ScrollableContainer';
import {
  createHazmatIndex,
  extractHazmatAttributes,
  HazmatIndex,
  matchFittingToHazmatEntry,
} from '../lib/hazmatMatcher';
import { exportAiResultsToCsv, exportAiResultsToExcel } from '../lib/spreadsheet';
import { parseApiJsonResponse } from '../lib/apiResponse';

interface HomeDashboardProps {
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  gatesReferences: GatesReferenceRecord[];
  stockItems?: StockItemRecord[];
  hazmatPrices?: HazmatPriceRecord[];
  canViewPrices?: boolean;
  stats: DashboardStats;
  statsLoading: boolean;
  isAdmin: boolean;
  searchHistory: SearchHistoryEntry[];
  onBrowseFittings: () => void;
  onOpenFittingDetail: (record: FittingRecord) => void;
  onOpenAddFitting: (prefill?: Partial<FittingInput>) => void;
  onOpenImportModal: (initialTab?: 'stock' | 'fittings' | 'hazmat-prices' | 'history') => void;
  onCatalogueUpdated: () => Promise<void>;
  onSaveSingleHazmatPrice?: (input: HazmatPriceInput) => Promise<void>;
}

function normCode(v?: string): string {
  return (v || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function compactCode(v?: string): string {
  return (v || '').trim().toUpperCase().replace(/[\s\-_./°º]+/g, '');
}

function synthesizeFittingDescription(
  rec: FittingRecord,
  hazmatIndex: HazmatIndex,
  resolvedHazmatCode: string
): string {
  if (rec.description?.trim()) return rec.description.trim();
  const hm = matchFittingToHazmatEntry(rec, hazmatIndex);
  if (hm?.entry?.itemDescription?.trim()) {
    const parts = [hm.entry.itemDescription.trim(), rec.hoseType, rec.size].filter(Boolean);
    return Array.from(new Set(parts)).join(' · ');
  }
  const parts = [
    rec.regularCode,
    rec.hoseType || rec.category,
    rec.size,
    rec.angle && rec.angle !== 'Straight' ? rec.angle : '',
    rec.threadType,
  ].filter(Boolean);
  return parts.join(' · ') || resolvedHazmatCode || rec.jachrisCode;
}

function isFittingInIndex(
  codes: {
    jachrisCode?: string;
    regularCode?: string;
    gatesCode?: string;
    supplierItemCode?: string;
    extractedCode?: string;
  },
  index: CatalogueDecoderIndex
): boolean {
  const j = normCode(codes.jachrisCode);
  const jc = compactCode(codes.jachrisCode);
  if (j && (index.exactJachris.has(j) || (jc.length >= 4 && index.exactJachris.has(jc)))) {
    return true;
  }

  const r = normCode(codes.regularCode);
  const rc = compactCode(codes.regularCode);
  if (r && (index.exactRegular.has(r) || (rc.length >= 4 && index.exactRegular.has(rc)))) {
    return true;
  }

  const g = normCode(codes.gatesCode);
  const gc = compactCode(codes.gatesCode);
  if (g && (index.exactGates.has(g) || (gc.length >= 4 && index.exactGates.has(gc)))) {
    return true;
  }

  const s = normCode(codes.supplierItemCode);
  const sc = compactCode(codes.supplierItemCode);
  if (s && (index.exactSupplier.has(s) || (sc.length >= 4 && index.exactSupplier.has(sc)))) {
    return true;
  }

  const ex = normCode(codes.extractedCode);
  const exc = compactCode(codes.extractedCode);
  if (!j && !r && !g && !s && ex) {
    return Boolean(
      index.exactJachris.get(ex) ||
        index.exactRegular.get(ex) ||
        index.exactGates.get(ex) ||
        index.exactSupplier.get(ex) ||
        (exc.length >= 4 &&
          (index.exactJachris.get(exc) ||
            index.exactRegular.get(exc) ||
            index.exactGates.get(exc) ||
            index.exactSupplier.get(exc)))
    );
  }
  return false;
}

function findExactHazmatStockMatch(
  candidates: string[],
  hazmatStock: HazmatStockRecord[]
): HazmatStockRecord | undefined {
  for (const cand of candidates) {
    const n = normCode(cand);
    const c = compactCode(cand);
    if (!n) continue;
    const hit = hazmatStock.find((st) => {
      const fields = [st.customerStockCode, st.stockCode, st.hazmatCode].filter(Boolean);
      return fields.some((f) => normCode(f) === n || (c.length >= 4 && compactCode(f) === c));
    });
    if (hit) return hit;
  }
  return undefined;
}

const MATCH_TYPE_LABELS: Record<SingleDecodeResult['matchType'], string> = {
  EXACT_JACHRIS: 'Exact Item Code Match',
  EXACT_REGULAR: 'Exact Regular Code Match',
  EXACT_SUPPLIER: 'Exact Hazmat / Supplier Code Match',
  EXACT_GATES: 'Exact Gates Code Match',
  PARTIAL: 'Partial Catalogue Match',
  PATTERN: 'Pattern-Based Interpretation',
  AI_SUGGESTION: 'AI-Assisted Interpretation',
  NOT_FOUND: 'Not Found in Catalogue',
};

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  catalogue,
  hazmatStock,
  gatesReferences,
  stockItems = [],
  hazmatPrices = [],
  canViewPrices = false,
  stats,
  statsLoading,
  isAdmin,
  searchHistory,
  onBrowseFittings,
  onOpenFittingDetail,
  onOpenAddFitting,
  onOpenImportModal,
  onCatalogueUpdated,
  onSaveSingleHazmatPrice,
}) => {
  // O(1) indexed multi-brand decoder across Jachris, Gates, Aeroquip, Manuli, Hazmat & Mining Stock
  const decoderIndex = useMemo(
    () => createCatalogueDecoderIndex(catalogue, hazmatStock, gatesReferences, stockItems),
    [catalogue, hazmatStock, gatesReferences, stockItems]
  );

  // Fast pricing lookup indexes (active only when canViewPrices is true)
  const { hazmatPriceByCompact, miningStockById, miningStockByCode } = useMemo(() => {
    const hMap = new Map<string, HazmatPriceRecord>();
    const sById = new Map<string, StockItemRecord>();
    const sByCode = new Map<string, StockItemRecord>();
    if (!canViewPrices) {
      return { hazmatPriceByCompact: hMap, miningStockById: sById, miningStockByCode: sByCode };
    }
    for (const p of hazmatPrices) {
      for (const alias of expandCodeAliases(p.compactCode || p.hazmatCode)) {
        if (!hMap.has(alias)) hMap.set(alias, p);
      }
    }
    for (const s of stockItems) {
      if (s.fittingId && !sById.has(s.fittingId)) {
        sById.set(s.fittingId, s);
      }
      const codeFields = [s.itemCode, s.apn, s.supplierItemCode, s.jachrisCode, s.gatesCode, s.regularCode];
      for (const cf of codeFields) {
        if (!cf) continue;
        for (const alias of expandCodeAliases(cf)) {
          if (!sByCode.has(alias)) sByCode.set(alias, s);
        }
      }
    }
    return { hazmatPriceByCompact: hMap, miningStockById: sById, miningStockByCode: sByCode };
  }, [canViewPrices, hazmatPrices, stockItems]);

  const fittingById = useMemo(() => {
    const m = new Map<string, FittingRecord>();
    for (const f of catalogue) m.set(f.id, f);
    return m;
  }, [catalogue]);

  // Single-code decoder state
  const [singleQuery, setSingleQuery] = useState('');
  const [singleResult, setSingleResult] = useState<SingleDecodeResult | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Decode with AI & OCR state
  const ocrInputRef = useRef<HTMLInputElement | null>(null);
  const [orderText, setOrderText] = useState('');
  const [ocrFileName, setOcrFileName] = useState<string | null>(null);
  const [lastOcrFile, setLastOcrFile] = useState<File | null>(null);
  const [lastOcrIsImage, setLastOcrIsImage] = useState(false);
  const [ocrRotation, setOcrRotation] = useState<0 | 90 | 180 | 270>(0);
  const [ocrOrientationNote, setOcrOrientationNote] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [ocrUsed, setOcrUsed] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<AiOrderLineResult[]>([]);
  const [autoAddedCount, setAutoAddedCount] = useState(0);
  const [autoAddedCategories, setAutoAddedCategories] = useState<string[]>([]);

  // Export pricing choice modal & inline Hazmat price editor
  const [exportModalFormat, setExportModalFormat] = useState<'csv' | 'xlsx' | null>(null);
  const [selectedPricingSource, setSelectedPricingSource] = useState<ExportPricingSource>('HAZMAT');
  const [quickPriceTarget, setQuickPriceTarget] = useState<{
    hazmatCode: string;
    description: string;
    unitPrice: string;
    currency: string;
    uom: string;
    notes: string;
  } | null>(null);
  const [quickPriceSaving, setQuickPriceSaving] = useState(false);
  const [quickPriceError, setQuickPriceError] = useState<string | null>(null);

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const handleCopy = (key: string, val: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedCode(key);
    setTimeout(() => setCopiedCode(null), 1500);
  };

  const executeSingleDecode = async (inputOverride?: string) => {
    const q = (inputOverride ?? singleQuery).trim();
    if (!q) return;
    if (inputOverride !== undefined) setSingleQuery(inputOverride);

    let res = decodeSingleCodeFast(q, decoderIndex, true);

    // Auto-add exact high-confidence Hazmat Stock match if admin and not yet in main Fittings catalogue
    if (
      isAdmin &&
      !res.exactMatch &&
      res.matchType === 'PATTERN' &&
      res.confidence === 'HIGH' &&
      res.hazmatStockMatches &&
      res.hazmatStockMatches.length > 0
    ) {
      const exactStock = findExactHazmatStockMatch([q], res.hazmatStockMatches);
      if (exactStock) {
        const candidateCodes = {
          jachrisCode: exactStock.customerStockCode.trim(),
          regularCode: exactStock.stockCode.trim(),
          supplierItemCode: exactStock.hazmatCode.trim(),
          gatesCode: '',
        };
        if (
          (candidateCodes.jachrisCode || candidateCodes.regularCode || candidateCodes.supplierItemCode) &&
          !isFittingInIndex(candidateCodes, decoderIndex)
        ) {
          try {
            const category = inferBestCategoryFromDescription({
              section: exactStock.section,
              description: exactStock.itemDescription || res.patternInterpretation?.reasoning,
              threadType: res.patternInterpretation?.detectedStandard,
              connectionType: res.patternInterpretation?.detectedConnectionType,
              code: candidateCodes.jachrisCode || candidateCodes.regularCode || candidateCodes.supplierItemCode,
            });
            const created = await createFitting({
              ...candidateCodes,
              brand: res.patternInterpretation?.detectedBrand || 'Hazmat',
              category,
              description: exactStock.itemDescription || `${q} (Hazmat Stock cross-reference)`,
              size: res.patternInterpretation?.detectedSize || '',
              angle: res.patternInterpretation?.detectedAngle || '',
              hoseType: res.patternInterpretation?.detectedHoseType || '',
              threadType: res.patternInterpretation?.detectedStandard || '',
              connectionType: res.patternInterpretation?.detectedConnectionType || '',
              technicalNotes: `Auto-added from high-confidence Hazmat Stock match (${exactStock.section || 'Stock'}).`,
              isSample: false,
            });
            res = {
              ...res,
              exactMatch: created,
              autoAddedFitting: created,
              warning: undefined,
            };
            await onCatalogueUpdated();
          } catch {
            // Non-blocking: continue displaying decoded result if save fails
          }
        }
      }
    }

    setSingleResult(res);

    try {
      await logSearchHistory({
        query: q,
        matchType: res.matchType === 'AI_SUGGESTION' ? 'PATTERN' : res.matchType,
        matchedFittingId: res.exactMatch?.id,
        matchedJachrisCode: res.exactMatch?.jachrisCode || res.exactMatch?.gatesCode || res.exactMatch?.regularCode,
      });
    } catch {
      // Non-blocking history logging
    }
  };

  const runOcrExtraction = async (
    file: File,
    rotationDeg: 0 | 90 | 180 | 270,
    replacePreviousOcrText = false
  ) => {
    setAiError(null);
    setOcrLoading(true);
    setOcrFileName(file.name);
    setLastOcrFile(file);
    setOcrRotation(rotationDeg);

    try {
      const prepared = await prepareDocumentForOcr(file, rotationDeg);
      setLastOcrIsImage(prepared.isImage);

      if (prepared.plainText !== undefined) {
        const plainLines = prepared.plainText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        setOcrRawText(prepared.plainText);
        setOcrOrientationNote('Plain text document loaded');
        setOcrUsed(true);
        setOrderText((prev) => {
          const extracted = plainLines.join('\n').trim();
          if (!extracted) return prev;
          if (replacePreviousOcrText || !prev.trim()) return extracted;
          return `${prev.trim()}\n${extracted}`;
        });
        return;
      }

      if (prepared.base64Data.length > 14 * 1024 * 1024) {
        throw new Error(
          'Document payload exceeds the 10 MB upload limit. Please upload a smaller PDF (or split large multi-page PDFs) or a compressed photo.'
        );
      }

      const payloadBody = JSON.stringify({
        fileName: file.name,
        mimeType: prepared.mimeType,
        base64Data: prepared.base64Data,
      });

      const sendOcrRequest = () =>
        fetch('/api/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadBody,
        });

      let response: Response;
      try {
        response = await sendOcrRequest();
        if ([429, 502, 503, 504].includes(response.status)) {
          await new Promise((r) => setTimeout(r, 900));
          response = await sendOcrRequest();
        }
      } catch (networkErr) {
        await new Promise((r) => setTimeout(r, 900));
        try {
          response = await sendOcrRequest();
        } catch {
          throw networkErr;
        }
      }

      const data = await parseApiJsonResponse<{
        detectedOrientation?: string;
        orientationNote?: string;
        rawText?: string;
        orderLines?: string[];
      }>(response, 'OCR extraction');

      const lines: string[] = Array.isArray(data.orderLines) ? data.orderLines : [];
      const orientationLabels: Record<string, string> = {
        UPRIGHT_0: 'Upright (0°)',
        ROTATED_90_CW: 'Rotated 90° clockwise — auto-corrected',
        ROTATED_180: 'Upside-down (180°) — auto-corrected',
        ROTATED_90_CCW: 'Rotated 90° counter-clockwise — auto-corrected',
        MIXED_OR_SKEWED: 'Skewed / mixed orientation — auto-corrected',
      };
      const detectedLabel =
        (data.detectedOrientation ? orientationLabels[data.detectedOrientation] : undefined) ||
        data.orientationNote ||
        'Auto-oriented';
      setOcrOrientationNote(
        data.orientationNote ? `${detectedLabel} · ${data.orientationNote}` : detectedLabel
      );
      setOcrRawText(data.rawText || '');
      setOcrUsed(true);
      setOrderText((prev) => {
        const extracted = lines.join('\n').trim();
        if (!extracted) return prev;
        if (replacePreviousOcrText || !prev.trim()) return extracted;
        return `${prev.trim()}\n${extracted}`;
      });
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Unable to extract text from document.';
      if (msg.includes('received an HTML page instead of JSON')) {
        try {
          const healthRes = await fetch('/api/health', { cache: 'no-store' });
          const healthCt = (healthRes.headers.get('content-type') || '').toLowerCase();
          if (healthCt.includes('text/html')) {
            msg =
              'Backend API routes (/api/*) are not active on this deployed site — the host returned index.html for both /api/ocr and /api/health. Push the latest files (wrangler.jsonc, cloudflare-worker.ts, functions/api/*, shared/edgeBackend.ts) to GitHub and redeploy with GEMINI_API_KEY configured.';
          }
        } catch {
          // Keep original message if health probe fails
        }
      }
      setAiError(msg);
    } finally {
      setOcrLoading(false);
      if (ocrInputRef.current) ocrInputRef.current.value = '';
    }
  };

  const handleOcrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runOcrExtraction(file, 0, false);
  };

  const handleRotateAndReread = async () => {
    if (!lastOcrFile || ocrLoading) return;
    const nextRotation = (((ocrRotation + 90) % 360) as 0 | 90 | 180 | 270);
    await runOcrExtraction(lastOcrFile, nextRotation, true);
  };

  const handleAiDecode = async () => {
    const rawLines = orderText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      setAiError('Enter at least one order line or code, or upload a document first.');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setAutoAddedCount(0);
    setAutoAddedCategories([]);

    try {
      // Step 1: O(1) indexed multi-brand matching across Jachris, Regular, Gates, Aeroquip, Manuli, Hazmat & Mining Stock
      const preDecoded: Array<{
        lineNumber: number;
        line: string;
        exact?: FittingRecord;
        hazmatMatch?: HazmatStockRecord;
        pattern: ReturnType<typeof resolveOrderLineFast>['pattern'];
        crossBrandMatches: FittingRecord[];
      }> = [];
      const linesForAi: string[] = [];

      rawLines.forEach((line, idx) => {
        const resolved = resolveOrderLineFast(line, decoderIndex);
        preDecoded.push({
          lineNumber: idx + 1,
          line,
          exact: resolved.exact,
          hazmatMatch: resolved.hazmatMatch,
          pattern: resolved.pattern,
          crossBrandMatches: resolved.crossBrandMatches,
        });

        if (!resolved.exact && !resolved.hazmatMatch) {
          linesForAi.push(line);
        }
      });

      // Step 2: Select balanced per-line multi-brand references and send unresolved lines to Gemini backend
      const aiDecodedMap = new Map<string, AiOrderLineResult>();
      if (linesForAi.length > 0) {
        const {
          catalogueReferences,
          hazmatStockReferences,
          gatesReferences: matchedGates,
        } = selectTopReferencesForAi(linesForAi, decoderIndex);

        const response = await fetch('/api/decode-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lines: linesForAi,
            catalogueReferences,
            hazmatStockReferences,
            gatesReferences: matchedGates,
          }),
        });

        const data = await parseApiJsonResponse<{ results?: AiOrderLineResult[] }>(
          response,
          'AI order decoding'
        );

        const aiList: AiOrderLineResult[] = Array.isArray(data.results) ? data.results : [];
        aiList.forEach((item, i) => {
          const original = linesForAi[i] || item.originalLine;
          aiDecodedMap.set(original, item);
        });
      }

      // Step 3: Merge confirmed catalogue matches, exact Hazmat Stock matches, and AI results
      const hazmatIndex = createHazmatIndex(hazmatStock);
      const merged: AiOrderLineResult[] = preDecoded.map((entry) => {
        const parsedQty = parseClientQuantityFromLine(entry.line);
        const lineUpper = entry.line.toUpperCase();

        if (entry.exact) {
          const rec = entry.exact;
          const hazmatFallback = !rec.supplierItemCode
            ? matchFittingToHazmatEntry(rec, hazmatIndex)
            : null;
          const resolvedHazmatCode = rec.supplierItemCode || hazmatFallback?.hazmatCode || '';
          const missingSupplier = !resolvedHazmatCode;
          const isWc5305JicJicMismatch =
            compactCode(resolvedHazmatCode).startsWith('WC5305') &&
            /\bJIC\s*\/\s*JIC\b/.test(lineUpper);
          const uncertaintyReasons: string[] = [];
          if (missingSupplier) {
            uncertaintyReasons.push('Confirmed in catalogue, but Hazmat / supplier code is not yet populated.');
          }
          if (isWc5305JicJicMismatch) {
            uncertaintyReasons.push(
              'Thread verification needed: WC5305 is Male JIC × Female NPT in Hazmat Stock (JIC/JIC Male Union is WC5015 series).'
            );
          }

          return {
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
            extractedCode:
              rec.jachrisCode ||
              rec.regularCode ||
              rec.gatesCode ||
              resolvedHazmatCode ||
              rec.stockItemCode ||
              entry.line,
            brand: rec.brand || entry.pattern?.detectedBrand || '',
            matchSource: 'CATALOGUE_EXACT',
            confidence: 'HIGH',
            uncertain: isWc5305JicJicMismatch,
            uncertaintyReason: uncertaintyReasons.join(' '),
            fittingDescription: synthesizeFittingDescription(rec, hazmatIndex, resolvedHazmatCode),
            category: inferFittingCategory({
              category: rec.category,
              description: rec.description,
              threadType: rec.threadType,
              connectionType: rec.connectionType,
              code: resolvedHazmatCode || rec.jachrisCode || rec.regularCode || rec.gatesCode,
            }),
            jachrisCode: rec.jachrisCode,
            regularCode: rec.regularCode,
            supplierItemCode: resolvedHazmatCode,
            gatesCode: rec.gatesCode,
            size: rec.size,
            angle: rec.angle,
            hoseType: rec.hoseType,
            threadType: rec.threadType,
            connectionType: rec.connectionType,
            matchedFittingId: rec.id,
            clientQty: parsedQty,
            notes:
              rec.technicalNotes ||
              `Confirmed from ${rec.brand || 'Hazmat'} catalogue record.`,
          };
        }

        if (entry.hazmatMatch) {
          const st = entry.hazmatMatch;
          const pat = entry.pattern;
          const attrs = extractHazmatAttributes({
            stockCode: st.stockCode,
            customerStockCode: st.customerStockCode,
            hazmatCode: st.hazmatCode || st.stockCode,
            itemDescription: st.itemDescription,
            section: st.section,
          });
          const hazmatCode = (st.hazmatCode || st.stockCode).trim();
          const code = st.customerStockCode || st.stockCode || hazmatCode;
          const isWc5305JicJicMismatch =
            compactCode(hazmatCode).startsWith('WC5305') &&
            /\bJIC\s*\/\s*JIC\b/.test(lineUpper);
          return {
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
            extractedCode: code,
            brand: pat?.detectedBrand || 'Hazmat',
            matchSource: 'PATTERN_BASED',
            confidence: 'HIGH',
            uncertain: isWc5305JicJicMismatch,
            uncertaintyReason: isWc5305JicJicMismatch
              ? 'Thread verification needed: WC5305 is Male JIC × Female NPT in Hazmat Stock (JIC/JIC Male Union is WC5015 series).'
              : '',
            fittingDescription: st.itemDescription || entry.line,
            category: inferFittingCategory({
              section: st.section,
              description: st.itemDescription,
              threadType: attrs.threadType || pat?.detectedStandard,
              connectionType: attrs.connectionType || pat?.detectedConnectionType,
              code: hazmatCode || code,
            }),
            jachrisCode: st.customerStockCode,
            regularCode: st.stockCode,
            supplierItemCode: hazmatCode,
            gatesCode: '',
            size: attrs.size || pat?.detectedSize || '',
            angle: attrs.angle || pat?.detectedAngle || '',
            hoseType: attrs.hoseType || pat?.detectedHoseType || '',
            threadType: attrs.threadType || pat?.detectedStandard || '',
            connectionType: attrs.connectionType || pat?.detectedConnectionType || '',
            clientQty: parsedQty,
            notes: `Matched Hazmat Stock sheet (${st.section || 'Stock'}).`,
          };
        }

        const aiItem = aiDecodedMap.get(entry.line);
        if (aiItem) {
          const category = inferBestCategoryFromDescription({
            fallbackCategory: aiItem.category,
            description: aiItem.fittingDescription || entry.line,
            threadType: aiItem.threadType,
            connectionType: aiItem.connectionType,
            code: aiItem.jachrisCode || aiItem.regularCode || aiItem.gatesCode || aiItem.extractedCode,
          });
          const equivHint =
            entry.crossBrandMatches.length > 0 && !aiItem.notes?.includes('Equivalent')
              ? ` Cross-brand equiv: ${entry.crossBrandMatches
                  .slice(0, 2)
                  .map(
                    (m) =>
                      `${m.brand ? `${m.brand} ` : ''}${m.jachrisCode || m.gatesCode || m.supplierItemCode || m.regularCode}`
                  )
                  .filter(Boolean)
                  .join(', ')}.`
              : '';
          return {
            ...aiItem,
            brand: aiItem.brand || entry.pattern?.detectedBrand || '',
            category,
            clientQty: aiItem.clientQty ?? parsedQty,
            notes: `${aiItem.notes || ''}${equivHint}`.trim(),
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
          };
        }

        return {
          lineNumber: entry.lineNumber,
          originalLine: entry.line,
          extractedCode: entry.line,
          brand: entry.pattern?.detectedBrand || '',
          matchSource: 'NOT_FOUND',
          confidence: 'LOW',
          uncertain: true,
          uncertaintyReason: 'No catalogue match or AI interpretation returned.',
          fittingDescription: '',
          category: 'Other',
          jachrisCode: '',
          regularCode: '',
          supplierItemCode: '',
          gatesCode: '',
          size: entry.pattern?.detectedSize || '',
          angle: entry.pattern?.detectedAngle || '',
          hoseType: entry.pattern?.detectedHoseType || '',
          threadType: entry.pattern?.detectedStandard || '',
          connectionType: entry.pattern?.detectedConnectionType || '',
          clientQty: parsedQty,
          notes: '',
        };
      });

      // Step 4: Automatically add HIGH-confidence non-duplicate matches to the catalogue category best matching description (Admin)
      if (isAdmin) {
        const autoAddRows = merged.filter((row) => {
          if (row.matchSource === 'CATALOGUE_EXACT' || row.matchSource === 'NOT_FOUND') return false;
          if (row.confidence !== 'HIGH' || row.uncertain) return false;
          const hasCode = Boolean(
            row.jachrisCode?.trim() ||
              row.regularCode?.trim() ||
              row.gatesCode?.trim() ||
              row.supplierItemCode?.trim() ||
              row.extractedCode?.trim()
          );
          if (!hasCode) return false;
          return !isFittingInIndex(row, decoderIndex);
        });

        if (autoAddRows.length > 0) {
          const inputsToInsert: FittingInput[] = [];
          const rowLineNumbersAdded: number[] = [];
          const categorySet = new Set<string>();
          const seenKeys = new Set<string>();

          for (const row of autoAddRows) {
            const jachris = (row.jachrisCode || '').trim();
            const regular = (row.regularCode || '').trim();
            const gates = (row.gatesCode || '').trim();
            const supplier = (row.supplierItemCode || '').trim();
            const fallbackCode = !jachris && !regular && !gates && !supplier ? (row.extractedCode || '').trim() : '';
            const dedupKey = `${jachris || fallbackCode}|${regular}|${gates}|${supplier}`.toUpperCase();
            if (seenKeys.has(dedupKey)) continue;
            seenKeys.add(dedupKey);

            const descriptionText = (row.fittingDescription || row.originalLine || '').trim();
            const resolvedCategory = inferBestCategoryFromDescription({
              fallbackCategory: row.category,
              description: descriptionText,
              threadType: row.threadType,
              connectionType: row.connectionType,
              code: jachris || regular || gates || supplier || fallbackCode,
            });
            categorySet.add(resolvedCategory);

            inputsToInsert.push({
              jachrisCode: jachris || fallbackCode,
              regularCode: regular,
              brand: (row.brand || '').trim(),
              category: resolvedCategory,
              description: descriptionText,
              size: (row.size || '').trim(),
              angle: (row.angle || '').trim(),
              hoseType: (row.hoseType || '').trim(),
              gatesCode: gates,
              supplierItemCode: supplier,
              threadType: (row.threadType || '').trim(),
              connectionType: (row.connectionType || '').trim(),
              technicalNotes: (row.notes || `Auto-added from high-confidence AI order decode.`).trim(),
              isSample: false,
            });
            rowLineNumbersAdded.push(row.lineNumber);
          }

          if (inputsToInsert.length > 0) {
            try {
              const summary = await bulkImportFittings(inputsToInsert, 'skip-duplicates', catalogue);
              if (summary.inserted > 0) {
                const addedSet = new Set(rowLineNumbersAdded);
                for (const r of merged) {
                  if (addedSet.has(r.lineNumber)) {
                    r.autoAddedToCatalogue = true;
                  }
                }
                setAutoAddedCount(summary.inserted);
                setAutoAddedCategories(Array.from(categorySet));
                await onCatalogueUpdated();
              }
            } catch {
              // Non-blocking: still display decoded order lines even if background auto-save fails
            }
          }
        }
      }

      setAiResults(merged);

      // Persist session summary to Firestore aiDecodingHistory
      try {
        const confirmedCount = merged.filter((r) => r.matchSource === 'CATALOGUE_EXACT').length;
        const notFoundCount = merged.filter((r) => r.matchSource === 'NOT_FOUND').length;
        const aiSuggestedCount = merged.length - confirmedCount - notFoundCount;
        await logAiDecodingHistory({
          sourceType: ocrUsed ? 'OCR_DOCUMENT' : 'TEXT',
          inputLinesCount: merged.length,
          confirmedCount,
          aiSuggestedCount,
          notFoundCount,
          summaryPreview: rawLines.slice(0, 3).join(' | ').slice(0, 280),
          results: merged.map((r) => ({ ...r })),
        });
      } catch {
        // Non-blocking history save
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to decode order lines.');
    } finally {
      setAiLoading(false);
    }
  };

  const resolveHazmatPriceRecord = (row: AiOrderLineResult): HazmatPriceRecord | undefined => {
    if (!canViewPrices) return undefined;
    const keys = [
      row.supplierItemCode,
      row.regularCode,
      row.jachrisCode,
      row.extractedCode,
    ].filter(Boolean);
    for (const k of keys) {
      for (const alias of expandCodeAliases(k)) {
        const hit = hazmatPriceByCompact.get(alias);
        if (hit) return hit;
      }
    }
    return undefined;
  };

  const resolveMiningStockRecord = (row: AiOrderLineResult): StockItemRecord | undefined => {
    if (!canViewPrices) return undefined;
    if (row.matchedFittingId) {
      const byFit = miningStockById.get(row.matchedFittingId);
      if (byFit) return byFit;
    }
    const keys = [
      row.jachrisCode,
      row.supplierItemCode,
      row.regularCode,
      row.gatesCode,
      row.extractedCode,
    ].filter(Boolean);
    for (const k of keys) {
      for (const alias of expandCodeAliases(k)) {
        const hit = miningStockByCode.get(alias);
        if (hit) return hit;
      }
    }
    return undefined;
  };

  const resolveRowUnitPrice = (
    row: AiOrderLineResult,
    source: ExportPricingSource
  ): { unitPrice: number | null; currency?: string; uom?: string } => {
    if (!canViewPrices || source === 'NONE') {
      return { unitPrice: null };
    }
    if (source === 'HAZMAT') {
      const hp = resolveHazmatPriceRecord(row);
      return hp
        ? { unitPrice: hp.unitPrice, currency: hp.currency, uom: hp.uom }
        : { unitPrice: null };
    }
    const ms = resolveMiningStockRecord(row);
    const linkedFit = row.matchedFittingId ? fittingById.get(row.matchedFittingId) : undefined;
    const cost = ms?.averageCost ?? linkedFit?.averageCost ?? null;
    if (typeof cost === 'number' && Number.isFinite(cost) && cost > 0) {
      return {
        unitPrice: cost,
        currency: 'USD',
        uom: ms?.uomCode || linkedFit?.uom || 'EA',
      };
    }
    return { unitPrice: null };
  };

  const updateRowClientQty = (lineNumber: number, rawValue: string) => {
    const parsed = Number(rawValue);
    const nextQty = rawValue === '' ? 0 : Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
    setAiResults((prev) =>
      prev.map((r) => (r.lineNumber === lineNumber ? { ...r, clientQty: nextQty } : r))
    );
  };

  const triggerAiExport = async (format: 'csv' | 'xlsx') => {
    if (canViewPrices) {
      setSelectedPricingSource(hazmatPrices.length > 0 ? 'HAZMAT' : 'MINING');
      setExportModalFormat(format);
      return;
    }
    if (format === 'csv') {
      exportAiResultsToCsv(aiResults, 'hazmat_decoded_order.csv', { pricingSource: 'NONE' });
    } else {
      await exportAiResultsToExcel(aiResults, 'hazmat_decoded_order.xlsx', { pricingSource: 'NONE' });
    }
  };

  const executeConfirmedExport = async () => {
    if (!exportModalFormat) return;
    const format = exportModalFormat;
    const pricingOptions = {
      pricingSource: selectedPricingSource,
      resolveUnitPrice: (row: AiOrderLineResult) => resolveRowUnitPrice(row, selectedPricingSource),
    };
    const suffix =
      selectedPricingSource === 'HAZMAT'
        ? '_hazmat_priced'
        : selectedPricingSource === 'MINING'
          ? '_mining_priced'
          : '';
    setExportModalFormat(null);
    if (format === 'csv') {
      exportAiResultsToCsv(aiResults, `hazmat_decoded_order${suffix}.csv`, pricingOptions);
    } else {
      await exportAiResultsToExcel(aiResults, `hazmat_decoded_order${suffix}.xlsx`, pricingOptions);
    }
  };

  const openQuickPriceEditor = (row: AiOrderLineResult) => {
    const existing = resolveHazmatPriceRecord(row);
    const code =
      existing?.hazmatCode ||
      row.supplierItemCode ||
      row.regularCode ||
      row.jachrisCode ||
      row.extractedCode;
    setQuickPriceError(null);
    setQuickPriceTarget({
      hazmatCode: code,
      description: existing?.description || row.fittingDescription || row.originalLine,
      unitPrice: existing ? String(existing.unitPrice) : '',
      currency: existing?.currency || 'USD',
      uom: existing?.uom || (row.category === 'Hose' ? 'M' : 'EA'),
      notes: existing?.notes || '',
    });
  };

  const handleSaveQuickPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPriceTarget || !onSaveSingleHazmatPrice) return;
    const parsed = Number(quickPriceTarget.unitPrice);
    if (!quickPriceTarget.hazmatCode.trim()) {
      setQuickPriceError('Hazmat / Supplier code is required.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed < 0) {
      setQuickPriceError('Enter a valid non-negative unit price.');
      return;
    }
    setQuickPriceSaving(true);
    setQuickPriceError(null);
    try {
      await onSaveSingleHazmatPrice({
        hazmatCode: quickPriceTarget.hazmatCode.trim().toUpperCase(),
        description: quickPriceTarget.description.trim(),
        unitPrice: parsed,
        currency: quickPriceTarget.currency.trim().toUpperCase() || 'USD',
        uom: quickPriceTarget.uom.trim().toUpperCase() || 'EA',
        notes: quickPriceTarget.notes.trim(),
      });
      setQuickPriceTarget(null);
    } catch (err) {
      setQuickPriceError(err instanceof Error ? err.message : 'Unable to save Hazmat price.');
    } finally {
      setQuickPriceSaving(false);
    }
  };

  const statCards = [
    {
      label: 'Total codes',
      value: stats.totalCodes,
      sub:
        stats.sampleCount > 0
          ? `${stats.sampleCount} starter sample · Ready for Softr import`
          : 'Live Firestore catalogue records',
    },
    {
      label: 'Missing regular code',
      value: stats.missingRegularCode,
      sub: 'Records awaiting standard code mapping',
    },
    {
      label: 'Missing Hazmat / supplier code',
      value: stats.missingSupplierCode,
      sub: 'Records awaiting Hazmat code cross-reference',
    },
    {
      label: 'Added this week',
      value: stats.addedThisWeek,
      sub: 'Created in the past 7 days',
    },
  ];

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Header matching Home dashboard */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#1E2430]">
        <div>
          <div className="text-sm text-slate-400 mb-1 tabular-nums">{todayFormatted}</div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">Fittings catalogue</h1>
          <p className="text-base text-slate-400 mt-1">
            Look up any fitting by its item, regular or supplier code.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && stats.sampleCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenImportModal()}
              className="px-3.5 py-2 text-sm font-medium text-amber-300 bg-amber-950/30 hover:bg-amber-950/50 border border-amber-800/50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import Softr Catalogue
            </button>
          )}
          <button
            type="button"
            onClick={onBrowseFittings}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Browse Catalogue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* C. Four Dynamic Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-[#12161F] border border-[#222834] rounded-lg px-5 py-4 min-w-0"
          >
            <div className="text-sm font-medium text-slate-400">{card.label}</div>
            <div className="mt-2 text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-white">
              {statsLoading ? (
                <span className="inline-block w-14 h-7 bg-[#1D2330] rounded animate-pulse" />
              ) : (
                card.value.toLocaleString()
              )}
            </div>
            <div className="mt-1 text-xs text-slate-500 leading-snug">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* A. Single-Code Decoder */}
      <section className="bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-4">
        <div>
          <label htmlFor="single-code-input" className="block text-lg font-semibold text-white">
            Decode an item code
          </label>
          <p className="text-sm text-slate-400 mt-0.5">
            Priority lookup across Jachris, Regular, Gates, Aeroquip, Manuli, Hazmat, and Mining Stock codes with cross-brand equivalence matching.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeSingleDecode();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="single-code-input"
              type="text"
              value={singleQuery}
              onChange={(e) => setSingleQuery(e.target.value)}
              placeholder="Type or paste any brand code, e.g. CDGMSLH9S25025, 12GS12FLH90M, M20512-08, or FCM4432"
              className="w-full pl-10 pr-9 py-2.5 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
            />
            {singleQuery && (
              <button
                type="button"
                onClick={() => {
                  setSingleQuery('');
                  setSingleResult(null);
                }}
                aria-label="Clear code input"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Decode code
          </button>
        </form>

        {/* Quick example triggers */}
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
          <span>Quick examples:</span>
          {['CDGMSLH9S25025', '12GS12FLH90M', 'M20512-08', 'FCM4432'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => void executeSingleDecode(sample)}
              className="px-2.5 py-0.5 font-mono text-sm text-blue-400 hover:text-blue-300 bg-[#090B0F] border border-[#222834] hover:border-blue-500/40 rounded transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Single-code lookup result */}
        {singleResult && (
          <div className="pt-4 border-t border-[#1E2430] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {singleResult.exactMatch ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="text-base font-semibold text-white">
                  {MATCH_TYPE_LABELS[singleResult.matchType]}
                </span>
                {(singleResult.exactMatch?.brand || singleResult.patternInterpretation?.detectedBrand) && (
                  <>
                    <span className="text-sm text-slate-400">·</span>
                    <span className="text-sm font-medium text-blue-300">
                      Brand: {singleResult.exactMatch?.brand || singleResult.patternInterpretation?.detectedBrand}
                    </span>
                  </>
                )}
                <span className="text-sm text-slate-400">·</span>
                <span className="text-sm font-mono text-slate-300">
                  Confidence: {singleResult.confidence}
                </span>
              </div>

              {singleResult.exactMatch && (
                <button
                  type="button"
                  onClick={() => onOpenFittingDetail(singleResult.exactMatch!)}
                  className="text-sm font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Open full record
                </button>
              )}
            </div>

            {singleResult.autoAddedFitting && (
              <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-sm text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  High-confidence match automatically added to the{' '}
                  <strong className="text-white">{singleResult.autoAddedFitting.category || 'Fittings'}</strong>{' '}
                  catalogue.
                </span>
              </div>
            )}

            {singleResult.warning && (
              <div className="p-3 bg-amber-950/30 border border-amber-800/50 rounded-md text-sm text-amber-200 space-y-1">
                <div className="font-medium">{singleResult.warning}</div>
                {singleResult.missingFields.length > 0 && (
                  <div className="text-amber-300/90">
                    Missing data: {singleResult.missingFields.join(' · ')}
                  </div>
                )}
              </div>
            )}

            {/* Exact Match Detail Grid */}
            {singleResult.exactMatch && (
              <div className="bg-[#090B0F] border border-[#222834] rounded-md p-4 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2.5 border-b border-[#1A202C]">
                  <div className="text-base font-medium text-white">
                    {singleResult.exactMatch.description || 'No description recorded'}
                  </div>
                  <div className="flex items-center gap-3">
                    {singleResult.exactMatch.brand && (
                      <span className="text-xs font-mono text-blue-300">
                        {singleResult.exactMatch.brand}
                      </span>
                    )}
                    {singleResult.exactMatch.isSample && (
                      <span className="text-xs text-amber-400">Sample starter record</span>
                    )}
                  </div>
                </div>

                {/* Primary Cross-Reference Codes — Hazmat code placed first right after Description */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {[
                    {
                      label: 'Hazmat / Brand / Supplier code',
                      val: singleResult.exactMatch.supplierItemCode,
                      highlight: true,
                    },
                    { label: 'Item code', val: singleResult.exactMatch.jachrisCode },
                    { label: 'Regular code', val: singleResult.exactMatch.regularCode },
                    { label: 'Gates code', val: singleResult.exactMatch.gatesCode },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#12161F] border border-[#1E2430] rounded min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-slate-400">{item.label}</div>
                        <div
                          className={`text-sm font-mono mt-0.5 break-all ${
                            item.val
                              ? item.highlight
                                ? 'text-blue-300 font-medium'
                                : 'text-slate-100'
                              : 'text-slate-600'
                          }`}
                        >
                          {item.val || '—'}
                        </div>
                      </div>
                      {item.val && (
                        <button
                          type="button"
                          onClick={() => handleCopy(item.label, item.val)}
                          className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer shrink-0"
                          title={`Copy ${item.label}`}
                        >
                          {copiedCode === item.label ? (
                            <Check className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Specifications */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    { label: 'Category', val: singleResult.exactMatch.category },
                    { label: 'Size', val: singleResult.exactMatch.size, mono: true },
                    { label: 'Angle', val: singleResult.exactMatch.angle },
                    { label: 'Hose type', val: singleResult.exactMatch.hoseType },
                    { label: 'Thread type', val: singleResult.exactMatch.threadType },
                    { label: 'Connection type', val: singleResult.exactMatch.connectionType },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="px-3 py-2.5 bg-[#10141C] border border-[#1B212C] rounded min-w-0"
                    >
                      <div className="text-xs text-slate-400">{item.label}</div>
                      <div
                        className={`text-sm mt-0.5 break-words ${
                          item.val
                            ? item.mono
                              ? 'font-mono text-slate-100'
                              : 'text-slate-100'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.val || '—'}
                      </div>
                    </div>
                  ))}
                </div>

                {singleResult.exactMatch.technicalNotes && (
                  <div className="text-sm text-slate-400 pt-1">
                    Notes: <span className="text-slate-300">{singleResult.exactMatch.technicalNotes}</span>
                  </div>
                )}
              </div>
            )}

            {/* Partial Matches List */}
            {singleResult.partialMatches.length > 0 && (
              <ScrollableContainer
                direction="both"
                maxHeightClass="max-h-[55vh]"
                className="border border-[#222834] rounded-md overflow-hidden"
              >
                <table className="w-max min-w-full text-left text-sm">
                  <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Description</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Hazmat code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                      <th className="px-4 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2330]">
                    {singleResult.partialMatches.map((m) => (
                      <tr
                        key={m.id}
                        onClick={() => onOpenFittingDetail(m)}
                        className="hover:bg-white/[0.03] cursor-pointer"
                      >
                        <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{m.description}</td>
                        <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                          {m.supplierItemCode || <span className="text-slate-600">—</span>}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                          {m.jachrisCode || <span className="text-slate-600">—</span>}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">{m.regularCode || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">{m.gatesCode || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableContainer>
            )}

            {/* Hazmat Stock Cross-Reference Matches */}
            {singleResult.hazmatStockMatches && singleResult.hazmatStockMatches.length > 0 && (
              <div className="space-y-2 min-w-0">
                <div className="text-sm font-medium text-slate-300">
                  Hazmat Stock Cross-References ({singleResult.hazmatStockMatches.length})
                </div>
                <ScrollableContainer
                  direction="both"
                  maxHeightClass="max-h-[55vh]"
                  className="border border-[#222834] rounded-md overflow-hidden"
                >
                  <table className="w-max min-w-full text-left text-sm">
                    <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item description</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Hazmat code</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Stock code</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Customer stock code</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Section</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2330]">
                      {singleResult.hazmatStockMatches.map((st) => (
                        <tr key={st.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{st.itemDescription || '—'}</td>
                          <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                            {st.hazmatCode || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                            {st.stockCode || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                            {st.customerStockCode || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{st.section || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableContainer>
              </div>
            )}

            {/* Cross-Brand Equivalent Catalogue Records */}
            {singleResult.crossBrandMatches && singleResult.crossBrandMatches.length > 0 && (
              <div className="space-y-2 min-w-0">
                <div className="text-sm font-medium text-slate-300">
                  Cross-Brand Equivalents ({singleResult.crossBrandMatches.length})
                </div>
                <ScrollableContainer
                  direction="both"
                  maxHeightClass="max-h-[40vh]"
                  className="border border-[#222834] rounded-md overflow-hidden"
                >
                  <table className="w-max min-w-full text-left text-sm">
                    <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Brand</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Description</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Hazmat / Supplier code</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Item code</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                        <th className="px-4 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2330]">
                      {singleResult.crossBrandMatches.map((m) => (
                        <tr
                          key={`cb-${m.id}`}
                          onClick={() => onOpenFittingDetail(m)}
                          className="hover:bg-white/[0.03] cursor-pointer"
                        >
                          <td className="px-4 py-2.5 font-medium text-blue-300 whitespace-nowrap">
                            {m.brand || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-slate-200 whitespace-nowrap">{m.description}</td>
                          <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                            {m.supplierItemCode || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-100 whitespace-nowrap">
                            {m.jachrisCode || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                            {m.regularCode || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                            {m.gatesCode || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableContainer>
              </div>
            )}

            {/* Deterministic Pattern Interpretation */}
            {singleResult.patternInterpretation && !singleResult.exactMatch && (
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-200">
                    Multi-Brand Hydraulic Pattern Breakdown
                  </div>
                  {singleResult.patternInterpretation.detectedBrand && (
                    <span className="text-xs font-mono text-blue-300">
                      Detected Nomenclature: {singleResult.patternInterpretation.detectedBrand}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {singleResult.patternInterpretation.tokenBreakdown.map((t, idx) => (
                    <div
                      key={`${t.token}-${idx}`}
                      className="px-3 py-1 bg-[#12161F] border border-[#222834] rounded text-sm"
                    >
                      <span className="font-mono text-blue-400">{t.token}</span>
                      <span className="text-slate-500 mx-1.5">→</span>
                      <span className="text-slate-300">{t.meaning}</span>
                    </div>
                  ))}
                </div>
                <p className="text-sm text-slate-400">{singleResult.patternInterpretation.reasoning}</p>
              </div>
            )}

            {/* Similar Catalogue Records + Admin Add Option when Not Found */}
            {!singleResult.exactMatch && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {singleResult.similarMatches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
                    <span>Similar catalogue records:</span>
                    {singleResult.similarMatches.map((sim) => (
                      <button
                        key={sim.id}
                        type="button"
                        onClick={() => onOpenFittingDetail(sim)}
                        className="font-mono text-blue-400 hover:underline cursor-pointer"
                      >
                        {sim.jachrisCode || sim.regularCode || sim.gatesCode || sim.supplierItemCode}
                      </button>
                    ))}
                  </div>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAddFitting({
                        jachrisCode: singleResult.query,
                        size: singleResult.patternInterpretation?.detectedSize || '',
                        angle: singleResult.patternInterpretation?.detectedAngle || 'Straight',
                        hoseType: singleResult.patternInterpretation?.detectedHoseType || '',
                        threadType: singleResult.patternInterpretation?.detectedStandard || '',
                        connectionType:
                          singleResult.patternInterpretation?.detectedConnectionType || '',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add "{singleResult.query}" to catalogue
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Recent searches strip */}
        {searchHistory.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <History className="w-4 h-4" />
            <span>Recent:</span>
            {searchHistory.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void executeSingleDecode(item.query)}
                className="font-mono text-slate-300 hover:text-blue-400 transition-colors cursor-pointer"
              >
                {item.query}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* B. Decode with AI Panel */}
      <section className="bg-[#12161F] border border-[#222834] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-400" />
              <h2 className="text-lg font-semibold text-white">Decode with AI</h2>
            </div>
            <p className="text-sm text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Paste an order line or a code, one per line, such as a full description ending in{' '}
              <span className="font-mono text-slate-200">12GS12FLH90M</span>. The AI follows the
              pattern of the codes already in the catalogue.
            </p>
          </div>

          {aiResults.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canViewPrices && isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenImportModal('hazmat-prices')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#222938] text-blue-300 border border-blue-800/50 rounded-md cursor-pointer"
                >
                  Manage Hazmat Prices ({hazmatPrices.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerAiExport('csv')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded-md cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {canViewPrices ? 'Export CSV (with Pricing...)' : 'Export CSV'}
              </button>
              <button
                type="button"
                onClick={() => triggerAiExport('xlsx')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {canViewPrices ? 'Export Excel (with Pricing...)' : 'Export Excel'}
              </button>
            </div>
          )}
        </div>

        {/* 1. Document Upload & OCR */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch min-w-0">
          <div className="min-w-0 bg-[#090B0F] border border-[#222834] rounded-md p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="text-sm font-medium text-slate-200">1. Document upload (OCR)</div>
              <p className="text-sm text-slate-400 mt-1">
                Upload PDF order sheets, scanned requisitions, or photos in any orientation (portrait, landscape, rotated, or upside-down). Extracted lines populate the editor for verification.
              </p>
            </div>

            <input
              ref={ocrInputRef}
              type="file"
              accept="application/pdf,image/*,.txt,.csv"
              onChange={handleOcrFileUpload}
              className="hidden"
            />

            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => ocrInputRef.current?.click()}
              className="w-full py-5 px-3 border border-dashed border-[#2E3748] hover:border-blue-500/70 rounded-md bg-[#0E121A] text-center transition-colors cursor-pointer disabled:opacity-60"
            >
              {ocrLoading ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
                  <span className="text-sm text-slate-300">Reading &amp; auto-orienting document...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  <Upload className="w-5 h-5 text-blue-400" />
                  <span className="text-sm font-medium text-slate-200">
                    {ocrFileName ? `Uploaded: ${ocrFileName}` : 'Upload PDF, Photo or Scan'}
                  </span>
                  <span className="text-xs text-slate-500">PDF · PNG · JPG · WEBP · Any orientation</span>
                </div>
              )}
            </button>

            {(ocrRawText || ocrOrientationNote) && (
              <div className="space-y-1.5">
                {ocrOrientationNote && (
                  <div className="text-xs text-slate-400 leading-snug">
                    {ocrOrientationNote}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  {ocrRawText && (
                    <button
                      type="button"
                      onClick={() => setShowRawOcr((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      {showRawOcr ? 'Hide raw OCR text' : 'Inspect raw OCR text'}
                    </button>
                  )}
                  {lastOcrFile && lastOcrIsImage && (
                    <button
                      type="button"
                      disabled={ocrLoading}
                      onClick={() => void handleRotateAndReread()}
                      className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                      Rotate 90° &amp; re-read
                    </button>
                  )}
                </div>
                {showRawOcr && ocrRawText && (
                  <pre className="p-2.5 bg-[#12161F] border border-[#222834] rounded text-xs font-mono text-slate-300 max-h-36 overflow-y-auto whitespace-pre-wrap">
                    {ocrRawText}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* 2. Multiline Order Lines Textarea + 3. Decode Button */}
          <div className="lg:col-span-2 min-w-0 flex flex-col space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="ai-order-lines" className="text-sm font-medium text-slate-200">
                2. Codes or order lines (one per line — verify extracted text before decoding)
              </label>
              <span className="text-sm font-mono tabular-nums text-slate-500">
                {orderText.split(/\r?\n/).filter((l) => l.trim()).length} line(s)
              </span>
            </div>

            <textarea
              id="ai-order-lines"
              rows={6}
              value={orderText}
              onChange={(e) => setOrderText(e.target.value)}
              placeholder={`2x Hose Assembly 3/4" 4SH w/ 12GS12FLH90M\nCDGMSLH9S25025\nNIP 06J08N\n10G-10FORFS45`}
              className="w-full flex-1 px-3.5 py-2.5 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setOrderText(
                      '2x 3/4" 4SH Hydraulic Hose End 12GS12FLH90M\nCDGMSLH9S25025\nNIP 06J08N\n16G16FL90S'
                    )
                  }
                  className="text-sm text-slate-400 hover:text-blue-400 cursor-pointer"
                >
                  Load sample order lines
                </button>
                {orderText && (
                  <>
                    <span className="text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderText('');
                        setAiResults([]);
                        setAutoAddedCount(0);
                        setOcrRawText(null);
                        setOcrFileName(null);
                        setLastOcrFile(null);
                        setLastOcrIsImage(false);
                        setOcrRotation(0);
                        setOcrOrientationNote(null);
                        setOcrUsed(false);
                      }}
                      className="text-sm text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleAiDecode()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Decoding order...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Decode
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {aiError && (
          <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-sm text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        {/* Structured AI Decoding Results Table */}
        {aiResults.length > 0 && (
          <div className="space-y-3 pt-2">
            {autoAddedCount > 0 && (
              <div className="flex items-center gap-2.5 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-sm text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Automatically added <strong>{autoAddedCount}</strong> high-confidence match(es) to the{' '}
                  {autoAddedCategories.length > 0 ? (
                    <strong className="text-white">{autoAddedCategories.join(', ')}</strong>
                  ) : (
                    'matching'
                  )}{' '}
                  catalogue {autoAddedCategories.length === 1 ? 'category' : 'categories'}.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
              <span>
                Decoded {aiResults.length} line(s) ·{' '}
                <strong className="text-emerald-400">
                  {aiResults.filter((r) => r.matchSource === 'CATALOGUE_EXACT').length} catalogue confirmed
                </strong>{' '}
                {autoAddedCount > 0 && (
                  <>
                    · <strong className="text-emerald-300">{autoAddedCount} auto-added</strong>{' '}
                  </>
                )}
                ·{' '}
                <strong className="text-amber-300">
                  {aiResults.filter((r) => r.uncertain).length} flagged uncertain
                </strong>
              </span>
              <span>Catalogue database remains source of truth</span>
            </div>

            <ScrollableContainer
              direction="both"
              maxHeightClass="max-h-[65vh]"
              className="border border-[#222834] rounded-md overflow-hidden"
            >
              <table className="w-max min-w-full text-left text-sm">
                <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">#</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Source & Confidence</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Description</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Hazmat / Supplier code</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Client Qty</th>
                    {canViewPrices && (
                      <th className="px-4 py-3 font-medium whitespace-nowrap">Hazmat / Mining Price</th>
                    )}
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Item code</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Regular code</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Gates code</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Size</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Angle</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Hose type</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2330]">
                  {aiResults.map((row) => {
                    const qty =
                      typeof row.clientQty === 'number' && Number.isFinite(row.clientQty)
                        ? row.clientQty
                        : 1;
                    const hp = canViewPrices ? resolveHazmatPriceRecord(row) : undefined;
                    const mp = canViewPrices ? resolveRowUnitPrice(row, 'MINING') : { unitPrice: null };
                    return (
                    <tr
                      key={row.lineNumber}
                      className={row.uncertain ? 'bg-amber-950/10 hover:bg-amber-950/20' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {row.lineNumber}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div
                          className={`font-medium ${
                            row.matchSource === 'CATALOGUE_EXACT' || row.autoAddedToCatalogue
                              ? 'text-emerald-400'
                              : row.matchSource === 'NOT_FOUND'
                                ? 'text-red-400'
                                : 'text-amber-300'
                          }`}
                        >
                          {row.matchSource === 'CATALOGUE_EXACT'
                            ? 'Confirmed Match'
                            : row.autoAddedToCatalogue
                              ? 'Auto-Added to Catalogue'
                              : row.matchSource === 'PATTERN_BASED'
                                ? 'Pattern Interpreted'
                                : row.matchSource === 'AI_ASSISTED'
                                  ? 'AI Suggestion'
                                  : 'Not Found'}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {row.confidence} {row.uncertain ? '· Uncertain' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 min-w-[240px] max-w-[360px]">
                        <div className="text-slate-100">
                          {row.fittingDescription || row.originalLine}
                        </div>
                        {(row.brand || row.category) && (
                          <div className="text-xs text-blue-400/90 mt-0.5">
                            {[row.brand ? `Brand: ${row.brand}` : '', row.category ? `Category: ${row.category}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {row.uncertaintyReason && (
                          <div className="text-xs text-amber-300/90 mt-0.5">
                            {row.uncertaintyReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-blue-300 whitespace-nowrap">
                        {row.supplierItemCode || <span className="text-slate-600 font-normal">—</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label={`Client quantity for line ${row.lineNumber}`}
                          value={qty}
                          onChange={(e) => updateRowClientQty(row.lineNumber, e.target.value)}
                          className="w-20 px-2 py-1 bg-[#090B0F] border border-[#2A3242] rounded text-sm font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
                        />
                      </td>
                      {canViewPrices && (
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-mono tabular-nums">
                          <div className="space-y-1">
                            {hp ? (
                              <div className="flex items-center gap-1.5 text-emerald-300">
                                <span>
                                  HZ: {hp.currency} {hp.unitPrice.toFixed(2)}/{hp.uom || 'EA'}
                                </span>
                                {isAdmin && onSaveSingleHazmatPrice && (
                                  <button
                                    type="button"
                                    onClick={() => openQuickPriceEditor(row)}
                                    className="text-blue-400 hover:underline cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                )}
                              </div>
                            ) : (
                              isAdmin &&
                              onSaveSingleHazmatPrice && (
                                <button
                                  type="button"
                                  onClick={() => openQuickPriceEditor(row)}
                                  className="text-blue-400 hover:underline cursor-pointer"
                                >
                                  + Set Hazmat price
                                </button>
                              )
                            )}
                            {mp.unitPrice !== null && (
                              <div className="text-slate-400">
                                MN: {mp.currency || 'USD'} {mp.unitPrice.toFixed(2)}/{mp.uom || 'EA'}
                              </div>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono text-slate-100 whitespace-nowrap">
                        {row.jachrisCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200 whitespace-nowrap">
                        {row.regularCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200 whitespace-nowrap">
                        {row.gatesCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                        {row.size || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {row.angle || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {row.hoseType || '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `ai-${row.lineNumber}`,
                              [
                                row.brand,
                                row.fittingDescription,
                                row.supplierItemCode,
                                row.jachrisCode,
                                row.regularCode,
                                row.gatesCode,
                              ]
                                .filter(Boolean)
                                .join(' | ')
                            )
                          }
                          className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer"
                          title="Copy decoded row"
                        >
                          {copiedCode === `ai-${row.lineNumber}` ? (
                            <Check className="w-4 h-4 text-emerald-400 inline" />
                          ) : (
                            <Copy className="w-4 h-4 inline" />
                          )}
                        </button>
                        {isAdmin && row.matchSource !== 'CATALOGUE_EXACT' && !row.autoAddedToCatalogue && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAddFitting({
                                jachrisCode: row.jachrisCode || row.extractedCode,
                                regularCode: row.regularCode,
                                gatesCode: row.gatesCode,
                                supplierItemCode: row.supplierItemCode,
                                brand: row.brand || '',
                                category: row.category || 'Adapter / plug',
                                description: row.fittingDescription,
                                size: row.size,
                                angle: row.angle,
                                hoseType: row.hoseType,
                                threadType: row.threadType,
                                connectionType: row.connectionType,
                                technicalNotes: row.notes,
                              })
                            }
                            className="text-xs text-blue-400 hover:underline cursor-pointer"
                          >
                            + Save
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollableContainer>
          </div>
        )}
      </section>

      {/* Export Pricing Source Selection Modal (Admins Only) */}
      {exportModalFormat && canViewPrices && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setExportModalFormat(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Select Pricing List for {exportModalFormat === 'csv' ? 'CSV' : 'Excel (.xlsx)'} Export
                </h3>
                <p className="text-sm text-slate-400 mt-1">
                  Which pricing list should be applied to the {aiResults.length} decoded line(s)? Line totals will use your Client Qty values.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportModalFormat(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-white/5 cursor-pointer"
                aria-label="Close export modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  {
                    id: 'HAZMAT' as ExportPricingSource,
                    title: 'Hazmat Price List',
                    desc: 'Applies Hazmat unit prices maintained by Admins against Hazmat / Supplier codes.',
                  },
                  {
                    id: 'MINING' as ExportPricingSource,
                    title: 'Mining Stock List',
                    desc: 'Applies Mining Stock List average costs linked by stock code, APN, or catalogue item.',
                  },
                  {
                    id: 'NONE' as ExportPricingSource,
                    title: 'No Pricing (Technical Codes & Quantities Only)',
                    desc: 'Exports decoded cross-reference codes and client quantities without price columns.',
                  },
                ] as const
              ).map((opt) => {
                const statsForOpt =
                  opt.id === 'NONE'
                    ? null
                    : aiResults.reduce(
                        (acc, row) => {
                          const qty =
                            typeof row.clientQty === 'number' && Number.isFinite(row.clientQty)
                              ? row.clientQty
                              : 1;
                          const resolved = resolveRowUnitPrice(row, opt.id);
                          if (resolved.unitPrice !== null) {
                            acc.priced++;
                            acc.total += resolved.unitPrice * qty;
                          }
                          return acc;
                        },
                        { priced: 0, total: 0 }
                      );

                const active = selectedPricingSource === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 p-3.5 rounded-md border cursor-pointer transition-colors ${
                      active
                        ? 'bg-blue-950/30 border-blue-500/70'
                        : 'bg-[#090B0F] border-[#222834] hover:border-[#323C4E]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="export-pricing-source"
                      checked={active}
                      onChange={() => setSelectedPricingSource(opt.id)}
                      className="mt-1 accent-blue-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{opt.title}</span>
                        {statsForOpt && (
                          <span className="text-xs font-mono tabular-nums text-blue-300">
                            {statsForOpt.priced}/{aiResults.length} priced · Est. {statsForOpt.total.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{opt.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            {selectedPricingSource === 'HAZMAT' && isAdmin && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#090B0F] border border-[#222834] rounded text-xs text-slate-300">
                <span>Need to add or update Hazmat prices before exporting?</span>
                <button
                  type="button"
                  onClick={() => {
                    setExportModalFormat(null);
                    onOpenImportModal('hazmat-prices');
                  }}
                  className="text-blue-400 hover:underline font-medium shrink-0 cursor-pointer"
                >
                  Open Hazmat Prices
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setExportModalFormat(null)}
                className="px-4 py-2 text-sm text-slate-300 bg-[#181D28] border border-[#2A3242] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedExport}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download {exportModalFormat === 'csv' ? 'CSV' : 'Excel (.xlsx)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Inline Hazmat Price Modal */}
      {quickPriceTarget && canViewPrices && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuickPriceTarget(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveQuickPrice}
            className="w-full max-w-md bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Set Hazmat Unit Price</h3>
              <button
                type="button"
                onClick={() => setQuickPriceTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickPriceError && (
              <div className="p-2.5 bg-red-950/40 border border-red-800/60 rounded text-xs text-red-200">
                {quickPriceError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Hazmat / Supplier Code</label>
                <input
                  type="text"
                  required
                  value={quickPriceTarget.hazmatCode}
                  onChange={(e) =>
                    setQuickPriceTarget({ ...quickPriceTarget, hazmatCode: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-slate-400 mb-1">Unit Price</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={quickPriceTarget.unitPrice}
                    onChange={(e) =>
                      setQuickPriceTarget({ ...quickPriceTarget, unitPrice: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Currency</label>
                  <select
                    value={quickPriceTarget.currency}
                    onChange={(e) =>
                      setQuickPriceTarget({ ...quickPriceTarget, currency: e.target.value })
                    }
                    className="w-full px-2.5 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {!CURRENCY_OPTIONS.some((c) => c.code === quickPriceTarget.currency) &&
                      quickPriceTarget.currency && (
                        <option value={quickPriceTarget.currency}>{quickPriceTarget.currency}</option>
                      )}
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">UOM</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={quickPriceTarget.uom}
                    onChange={(e) =>
                      setQuickPriceTarget({ ...quickPriceTarget, uom: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
                <input
                  type="text"
                  maxLength={500}
                  value={quickPriceTarget.description}
                  onChange={(e) =>
                    setQuickPriceTarget({ ...quickPriceTarget, description: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#090B0F] border border-[#262D3B] rounded text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickPriceTarget(null)}
                className="px-3.5 py-2 text-sm text-slate-300 bg-[#181D28] border border-[#2A3242] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={quickPriceSaving}
                className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
              >
                {quickPriceSaving ? 'Saving...' : 'Save Hazmat Price'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
