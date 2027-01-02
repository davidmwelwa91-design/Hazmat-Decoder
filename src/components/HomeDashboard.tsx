import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronRight, ClipboardList } from 'lucide-react';
import { QuoteLineItem } from '../types/quote';
import {
  AiOrderLineResult,
  ExportPricingSource,
  FittingInput,
  FittingRecord,
  FlaggedItemInput,
  GatesReferenceRecord,
  HazmatPriceInput,
  HazmatPriceRecord,
  HazmatStockRecord,
  SearchHistoryEntry,
  SingleDecodeResult,
  StockItemRecord,
} from '../types/fitting';
import { auth } from '../lib/firebase';
import { compactCode, normCode } from '../lib/codeNormalization';
import {
  bulkImportFittings,
  createFitting,
  DashboardStats,
  logAiDecodingHistory,
  logFlaggedItem,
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
import {
  createHazmatIndex,
  extractHazmatAttributes,
  HazmatIndex,
  matchFittingToHazmatEntry,
} from '../lib/hazmatMatcher';
import { parseApiJsonResponse } from '../lib/apiResponse';
import {
  buildAiCacheSignature,
  getCachedAiDecodeResult,
  saveCachedAiDecodeResults,
} from '../lib/aiDecodeCache';
import { SingleCodeDecoderPanel } from './home/SingleCodeDecoderPanel';
import { OrderBatchDecoderPanel } from './home/OrderBatchDecoderPanel';
import { ExportPricingModal } from './home/ExportPricingModal';
import { QuickHazmatPriceModal, QuickPriceTarget } from './home/QuickHazmatPriceModal';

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
  onBrowseFittings: (scope?: 'ALL' | 'FITTINGS' | 'STOCK' | 'NEEDS_REVIEW') => void;
  onOpenFittingDetail: (record: FittingRecord) => void;
  onOpenAddFitting: (prefill?: Partial<FittingInput>) => void;
  onOpenImportModal: (initialTab?: 'stock' | 'fittings' | 'hazmat-prices' | 'history') => void;
  onCatalogueUpdated: () => Promise<void>;
  onSaveSingleHazmatPrice?: (input: HazmatPriceInput) => Promise<void>;
  onOpenBarcodeScan?: () => void;
  externalSearchQuery?: string | null;
  onClearExternalSearch?: () => void;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
  quoteDraftCount?: number;
  quoteDraftMode?: 'QUOTE' | 'RFQ';
  onOpenQuotes?: () => void;
  canViewStockAlerts?: boolean;
  onOpenStockReorder?: () => void;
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
  onOpenBarcodeScan,
  externalSearchQuery,
  onClearExternalSearch,
  onAddToQuote,
  quoteDraftCount = 0,
  quoteDraftMode = 'QUOTE',
  onOpenQuotes,
  canViewStockAlerts = false,
  onOpenStockReorder,
}) => {
  const decoderIndex = useMemo(
    () => createCatalogueDecoderIndex(catalogue, hazmatStock, gatesReferences, stockItems),
    [catalogue, hazmatStock, gatesReferences, stockItems]
  );

  const hazmatIndex = useMemo(() => createHazmatIndex(hazmatStock), [hazmatStock]);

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

  const [singleQuery, setSingleQuery] = useState('');
  const [singleResult, setSingleResult] = useState<SingleDecodeResult | null>(null);
  const [singleFlagged, setSingleFlagged] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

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
  const [flaggedRowNumbers, setFlaggedRowNumbers] = useState<number[]>([]);
  const [autoAddedCount, setAutoAddedCount] = useState(0);
  const [autoAddedCategories, setAutoAddedCategories] = useState<string[]>([]);

  const [exportModalFormat, setExportModalFormat] = useState<'csv' | 'xlsx' | null>(null);
  const [selectedPricingSource, setSelectedPricingSource] = useState<ExportPricingSource>('HAZMAT');
  const [quickPriceTarget, setQuickPriceTarget] = useState<QuickPriceTarget | null>(null);
  const [quickPriceSaving, setQuickPriceSaving] = useState(false);
  const [quickPriceError, setQuickPriceError] = useState<string | null>(null);

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  useEffect(() => {
    if (externalSearchQuery && externalSearchQuery.trim()) {
      void executeSingleDecode(externalSearchQuery.trim());
      onClearExternalSearch?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSearchQuery]);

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
              fallbackCategory: res.patternInterpretation?.recommendedCategory,
              section: exactStock.section,
              description: exactStock.itemDescription || res.patternInterpretation?.reasoning,
              threadType: res.patternInterpretation?.detectedStandard,
              connectionType: res.patternInterpretation?.detectedConnectionType,
              code: candidateCodes.jachrisCode || candidateCodes.regularCode || candidateCodes.supplierItemCode,
            });
            const created = await createFitting({
              ...candidateCodes,
              brand: res.patternInterpretation?.detectedBrand || 'Unspecified',
              category,
              description: exactStock.itemDescription || `${q} (Stock cross-reference)`,
              size: res.patternInterpretation?.detectedSize || '',
              angle: res.patternInterpretation?.detectedAngle || '',
              hoseType: res.patternInterpretation?.detectedHoseType || '',
              threadType: res.patternInterpretation?.detectedStandard || '',
              connectionType: res.patternInterpretation?.detectedConnectionType || '',
              technicalNotes: `Auto-added from high-confidence stock cross-reference (${exactStock.section || 'Stock'}).`,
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
            // Non-blocking
          }
        }
      }
    }

    setSingleResult(res);
    setSingleFlagged(false);

    // Non-blocking auto-flagging for Main Admin Log Bank when decode is unresolved or missing Hazmat link
    let autoFlagPayload: FlaggedItemInput | null = null;
    if (!res.exactMatch && res.matchType === 'NOT_FOUND') {
      autoFlagPayload = {
        rawInput: q,
        normalizedCode: normCode(q),
        source: 'SINGLE_DECODE',
        flagType: 'NOT_FOUND',
        severity: 'HIGH',
        reason: 'Code not found in fittings catalogue, stock cross-references, or multi-brand pattern rules.',
        detectedSummary: res.patternInterpretation?.classificationSummary || '',
        suggestedHazmatCode: res.hazmatStockMatches?.[0]?.hazmatCode || '',
      };
    } else if (!res.exactMatch && res.matchType === 'PATTERN') {
      const hasHazmatMatch = Boolean(res.hazmatStockMatches && res.hazmatStockMatches.length > 0);
      autoFlagPayload = {
        rawInput: q,
        normalizedCode: normCode(q),
        source: 'SINGLE_DECODE',
        flagType: 'UNCONFIRMED_PATTERN',
        severity: hasHazmatMatch ? 'MEDIUM' : 'HIGH',
        reason: hasHazmatMatch
          ? 'Decoded via pattern & stock cross-reference, not yet saved in fittings catalogue.'
          : 'Pattern-based interpretation only — no exact catalogue or stock cross-reference match.',
        detectedSummary:
          res.patternInterpretation?.classificationSummary ||
          res.patternInterpretation?.reasoning ||
          '',
        suggestedHazmatCode: res.hazmatStockMatches?.[0]?.hazmatCode || '',
      };
    } else if (res.exactMatch && !res.exactMatch.supplierItemCode) {
      const hazmatFallback = matchFittingToHazmatEntry(res.exactMatch, hazmatIndex);
      if (!hazmatFallback) {
        autoFlagPayload = {
          rawInput: q,
          normalizedCode: (
            res.exactMatch.jachrisCode ||
            res.exactMatch.regularCode ||
            res.exactMatch.gatesCode ||
            q
          ).toUpperCase(),
          source: 'SINGLE_DECODE',
          flagType: 'MISSING_HAZMAT_CODE',
          severity: 'MEDIUM',
          reason: 'Matched catalogue record is missing a supplier cross-reference code.',
          detectedSummary: res.exactMatch.description || '',
          matchedFittingId: res.exactMatch.id,
        };
      }
    }

    if (autoFlagPayload) {
      void logFlaggedItem(autoFlagPayload).catch(() => {});
    }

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

  const handleFlagSingleDecode = async () => {
    if (!singleResult) return;
    const raw = singleResult.query.trim();
    if (!raw) return;
    const exact = singleResult.exactMatch;
    try {
      await logFlaggedItem(
        {
          rawInput: raw,
          normalizedCode: (
            exact?.jachrisCode ||
            exact?.supplierItemCode ||
            exact?.regularCode ||
            exact?.gatesCode ||
            normCode(raw)
          ).toUpperCase(),
          source: 'MANUAL_FLAG',
          flagType: 'MANUAL_INVESTIGATION',
          severity: exact ? 'MEDIUM' : 'HIGH',
          reason: exact
            ? 'Manually flagged by user during single-code decode for Main Admin verification.'
            : 'Manually flagged unresolved code during single-code decode for Main Admin investigation.',
          detectedSummary:
            exact?.description ||
            singleResult.patternInterpretation?.classificationSummary ||
            singleResult.warning ||
            '',
          suggestedHazmatCode:
            exact?.supplierItemCode || singleResult.hazmatStockMatches?.[0]?.hazmatCode || '',
          matchedFittingId: exact?.id || '',
        },
        { skipSessionDedup: true }
      );
      setSingleFlagged(true);
    } catch {
      // Non-blocking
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

      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Authentication token unavailable. Please sign in again.');
      }

      const payloadBody = JSON.stringify({
        fileName: file.name,
        mimeType: prepared.mimeType,
        base64Data: prepared.base64Data,
      });

      const sendOcrRequest = () =>
        fetch('/api/ocr', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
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
          // Keep original message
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
    setFlaggedRowNumbers([]);

    try {
      const cacheSig = buildAiCacheSignature(catalogue.length, hazmatStock.length);
      const preDecoded: Array<{
        lineNumber: number;
        line: string;
        exact?: FittingRecord;
        hazmatMatch?: HazmatStockRecord;
        pattern: ReturnType<typeof resolveOrderLineFast>['pattern'];
        matchedPatternToken?: string;
        canResolveLocally: boolean;
        cachedAi?: AiOrderLineResult;
        crossBrandMatches: FittingRecord[];
      }> = [];
      const linesForAi: string[] = [];

      rawLines.forEach((line, idx) => {
        const resolved = resolveOrderLineFast(line, decoderIndex);
        const cachedAi =
          !resolved.exact && !resolved.hazmatMatch && !resolved.canResolveLocally
            ? getCachedAiDecodeResult(line, cacheSig)
            : undefined;

        preDecoded.push({
          lineNumber: idx + 1,
          line,
          exact: resolved.exact,
          hazmatMatch: resolved.hazmatMatch,
          pattern: resolved.pattern,
          matchedPatternToken: resolved.matchedPatternToken,
          canResolveLocally: resolved.canResolveLocally,
          cachedAi,
          crossBrandMatches: resolved.crossBrandMatches,
        });

        if (!resolved.exact && !resolved.hazmatMatch && !resolved.canResolveLocally && !cachedAi) {
          linesForAi.push(line);
        }
      });

      const buildMergedResults = (
        aiMap: Map<string, AiOrderLineResult>,
        pendingAiSet: Set<string>
      ): AiOrderLineResult[] =>
        preDecoded.map((entry) => {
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
              uncertaintyReasons.push('Confirmed in catalogue, but supplier cross-reference code is not yet populated.');
            }
            if (isWc5305JicJicMismatch) {
              uncertaintyReasons.push(
                'Thread verification needed: WC5305 is Male JIC × Female NPT in stock cross-reference (JIC/JIC Male Union is WC5015 series).'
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
                `Confirmed from ${rec.brand || 'catalogue'} record.`,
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
              brand: pat?.detectedBrand || 'Unspecified',
              matchSource: 'PATTERN_BASED',
              confidence: 'HIGH',
              uncertain: isWc5305JicJicMismatch,
              uncertaintyReason: isWc5305JicJicMismatch
                ? 'Thread verification needed: WC5305 is Male JIC × Female NPT in stock cross-reference (JIC/JIC Male Union is WC5015 series).'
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
              notes: `Matched stock cross-reference sheet (${st.section || 'Stock'}).`,
            };
          }

          const equivHint =
            entry.crossBrandMatches.length > 0
              ? `Cross-brand equiv: ${entry.crossBrandMatches
                  .slice(0, 2)
                  .map(
                    (m) =>
                      `${m.brand ? `${m.brand} ` : ''}${m.jachrisCode || m.gatesCode || m.supplierItemCode || m.regularCode}`
                  )
                  .filter(Boolean)
                  .join(', ')}.`
              : '';

          if (entry.canResolveLocally && entry.pattern) {
            const pat = entry.pattern;
            const summaryParts = [
              pat.detectedBrand,
              pat.detectedSize,
              pat.detectedAngle && pat.detectedAngle !== 'Straight' ? pat.detectedAngle : '',
              pat.detectedStandard,
              pat.detectedHoseType || pat.detectedConnectionType,
            ].filter(Boolean);
            const localDesc =
              summaryParts.length > 0
                ? summaryParts.join(' · ')
                : pat.classificationSummary || entry.line;

            return {
              lineNumber: entry.lineNumber,
              originalLine: entry.line,
              extractedCode: entry.matchedPatternToken || entry.line,
              brand: pat.detectedBrand || '',
              matchSource: 'PATTERN_BASED',
              confidence:
                pat.detectedBrand && pat.detectedSize && (pat.detectedStandard || pat.detectedHoseType)
                  ? 'HIGH'
                  : 'MEDIUM',
              uncertain: true,
              uncertaintyReason:
                'Decoded instantly via multi-brand nomenclature rules (not yet saved in catalogue).',
              fittingDescription: localDesc,
              category: pat.recommendedCategory || 'Other',
              jachrisCode: '',
              regularCode: '',
              supplierItemCode: '',
              gatesCode: '',
              size: pat.detectedSize || '',
              angle: pat.detectedAngle || '',
              hoseType: pat.detectedHoseType || '',
              threadType: pat.detectedStandard || '',
              connectionType: pat.detectedConnectionType || '',
              clientQty: parsedQty,
              notes: [equivHint, pat.classificationSummary || pat.reasoning].filter(Boolean).join(' '),
            };
          }

          const aiItem = entry.cachedAi || aiMap.get(entry.line);
          if (aiItem) {
            const category = inferBestCategoryFromDescription({
              fallbackCategory: aiItem.category || entry.pattern?.recommendedCategory,
              description: aiItem.fittingDescription || entry.line,
              threadType: aiItem.threadType,
              connectionType: aiItem.connectionType,
              code: aiItem.jachrisCode || aiItem.regularCode || aiItem.gatesCode || aiItem.extractedCode,
            });
            const appendEquiv =
              equivHint && !aiItem.notes?.includes('Equivalent') && !aiItem.notes?.includes('Cross-brand equiv')
                ? ` ${equivHint}`
                : '';
            return {
              ...aiItem,
              brand: aiItem.brand || entry.pattern?.detectedBrand || '',
              category,
              clientQty: aiItem.clientQty ?? parsedQty,
              notes: `${aiItem.notes || ''}${appendEquiv}`.trim(),
              lineNumber: entry.lineNumber,
              originalLine: entry.line,
            };
          }

          if (pendingAiSet.has(entry.line)) {
            return {
              lineNumber: entry.lineNumber,
              originalLine: entry.line,
              extractedCode: entry.matchedPatternToken || entry.line,
              brand: entry.pattern?.detectedBrand || '',
              matchSource: 'AI_ASSISTED',
              confidence: 'LOW',
              uncertain: true,
              uncertaintyReason: 'Analyzing line with AI...',
              fittingDescription: 'Analyzing with AI...',
              category: entry.pattern?.recommendedCategory || 'Other',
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
          }

          const patternJumpHint =
            entry.pattern?.isJumpSize && entry.pattern.classificationSummary
              ? entry.pattern.classificationSummary
              : entry.pattern?.reasoning || '';

          return {
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
            extractedCode: entry.line,
            brand: entry.pattern?.detectedBrand || '',
            matchSource: entry.pattern ? 'PATTERN_BASED' : 'NOT_FOUND',
            confidence: entry.pattern?.isJumpSize ? 'MEDIUM' : 'LOW',
            uncertain: true,
            uncertaintyReason: entry.pattern
              ? 'Decoded from hydraulic sizing/pattern rules (no exact catalogue match).'
              : 'No catalogue match or AI interpretation returned.',
            fittingDescription: entry.pattern?.isJumpSize
              ? entry.pattern.classificationSummary || ''
              : '',
            category: entry.pattern?.recommendedCategory || 'Other',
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
            notes: patternJumpHint,
          };
        });

      const aiDecodedMap = new Map<string, AiOrderLineResult>();
      if (linesForAi.length > 0) {
        // Show exact, Hazmat, cached, and local-pattern decodes immediately while AI processes remaining lines
        setAiResults(buildMergedResults(aiDecodedMap, new Set(linesForAi)));

        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          throw new Error('Authentication token unavailable. Please sign in again.');
        }

        const CHUNK_SIZE = 15;
        const chunks: string[][] = [];
        for (let i = 0; i < linesForAi.length; i += CHUNK_SIZE) {
          chunks.push(linesForAi.slice(i, i + CHUNK_SIZE));
        }

        const chunkResults = await Promise.all(
          chunks.map(async (chunk) => {
            const {
              catalogueReferences,
              hazmatStockReferences,
              gatesReferences: matchedGates,
            } = selectTopReferencesForAi(chunk, decoderIndex);

            const response = await fetch('/api/decode-ai', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                lines: chunk,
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
            return { chunk, aiList };
          })
        );

        const toCache: Array<{ line: string; result: AiOrderLineResult }> = [];
        for (const { chunk, aiList } of chunkResults) {
          aiList.forEach((item, i) => {
            const original = chunk[i] || item.originalLine;
            if (original) {
              aiDecodedMap.set(original, item);
              toCache.push({ line: original, result: item });
            }
          });
        }
        if (toCache.length > 0) {
          saveCachedAiDecodeResults(toCache, cacheSig);
        }
      }

      const merged = buildMergedResults(aiDecodedMap, new Set());
      let finalResults = merged;
      setAiResults(merged);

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
                finalResults = merged.map((r) =>
                  addedSet.has(r.lineNumber) ? { ...r, autoAddedToCatalogue: true } : r
                );
                setAiResults(finalResults);
                setAutoAddedCount(summary.inserted);
                setAutoAddedCategories(Array.from(categorySet));
                await onCatalogueUpdated();
              }
            } catch {
              // Non-blocking
            }
          }
        }
      }

      // Non-blocking auto-logging of unresolved / flagged order lines (capped per batch to protect quota)
      const flaggedPayloads: FlaggedItemInput[] = [];
      for (const row of finalResults) {
        if (flaggedPayloads.length >= 15) break;
        if (row.autoAddedToCatalogue) continue;

        const codeNorm = (
          row.extractedCode ||
          row.jachrisCode ||
          row.supplierItemCode ||
          row.regularCode ||
          row.gatesCode ||
          ''
        )
          .trim()
          .toUpperCase();

        if (row.matchSource === 'NOT_FOUND') {
          flaggedPayloads.push({
            rawInput: row.originalLine,
            normalizedCode: codeNorm,
            source: 'ORDER_DECODE',
            flagType: 'NOT_FOUND',
            severity: 'HIGH',
            reason: row.uncertaintyReason || 'Order line could not be matched to catalogue or stock cross-references.',
            detectedSummary: row.fittingDescription || row.notes || '',
            suggestedHazmatCode: row.supplierItemCode || '',
          });
        } else if (row.uncertaintyReason?.includes('Thread verification needed')) {
          flaggedPayloads.push({
            rawInput: row.originalLine,
            normalizedCode: codeNorm,
            source: 'ORDER_DECODE',
            flagType: 'THREAD_MISMATCH',
            severity: 'HIGH',
            reason: row.uncertaintyReason,
            detectedSummary: row.fittingDescription || '',
            suggestedHazmatCode: row.supplierItemCode || '',
            matchedFittingId: row.matchedFittingId || '',
          });
        } else if (row.uncertain && row.matchSource === 'AI_ASSISTED') {
          flaggedPayloads.push({
            rawInput: row.originalLine,
            normalizedCode: codeNorm,
            source: 'ORDER_DECODE',
            flagType: 'AI_UNCERTAIN',
            severity: 'MEDIUM',
            reason: row.uncertaintyReason || 'AI-suggested interpretation requires Main Admin verification.',
            detectedSummary: row.fittingDescription || '',
            suggestedHazmatCode: row.supplierItemCode || '',
            matchedFittingId: row.matchedFittingId || '',
          });
        } else if (row.uncertain && row.matchSource === 'PATTERN_BASED') {
          flaggedPayloads.push({
            rawInput: row.originalLine,
            normalizedCode: codeNorm,
            source: 'ORDER_DECODE',
            flagType: 'UNCONFIRMED_PATTERN',
            severity: 'MEDIUM',
            reason: row.uncertaintyReason || 'Pattern-decoded order line not yet in catalogue.',
            detectedSummary: row.fittingDescription || '',
            suggestedHazmatCode: row.supplierItemCode || '',
          });
        } else if (row.matchSource === 'CATALOGUE_EXACT' && !row.supplierItemCode) {
          flaggedPayloads.push({
            rawInput: row.originalLine,
            normalizedCode: codeNorm,
            source: 'ORDER_DECODE',
            flagType: 'MISSING_HAZMAT_CODE',
            severity: 'LOW',
            reason: row.uncertaintyReason || 'Confirmed catalogue item is missing a supplier cross-reference code.',
            detectedSummary: row.fittingDescription || '',
            matchedFittingId: row.matchedFittingId || '',
          });
        }
      }
      if (flaggedPayloads.length > 0) {
        void Promise.allSettled(flaggedPayloads.map((p) => logFlaggedItem(p)));
      }

      try {
        const confirmedCount = finalResults.filter((r) => r.matchSource === 'CATALOGUE_EXACT').length;
        const notFoundCount = finalResults.filter((r) => r.matchSource === 'NOT_FOUND').length;
        const aiSuggestedCount = finalResults.length - confirmedCount - notFoundCount;
        await logAiDecodingHistory({
          sourceType: ocrUsed ? 'OCR_DOCUMENT' : 'TEXT',
          inputLinesCount: finalResults.length,
          confirmedCount,
          aiSuggestedCount,
          notFoundCount,
          summaryPreview: rawLines.slice(0, 3).join(' | ').slice(0, 280),
          results: finalResults.map((r) => ({ ...r })),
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

  const handleFlagOrderRow = async (row: AiOrderLineResult) => {
    const codeNorm = (
      row.extractedCode ||
      row.jachrisCode ||
      row.supplierItemCode ||
      row.regularCode ||
      row.gatesCode ||
      ''
    )
      .trim()
      .toUpperCase();
    try {
      await logFlaggedItem(
        {
          rawInput: row.originalLine,
          normalizedCode: codeNorm,
          source: 'MANUAL_FLAG',
          flagType: 'MANUAL_INVESTIGATION',
          severity: row.matchSource === 'NOT_FOUND' || row.uncertain ? 'HIGH' : 'MEDIUM',
          reason:
            row.uncertaintyReason ||
            'Manually flagged by user from batch decode results for Main Admin investigation.',
          detectedSummary: row.fittingDescription || row.notes || '',
          suggestedHazmatCode: row.supplierItemCode || '',
          matchedFittingId: row.matchedFittingId || '',
        },
        { skipSessionDedup: true }
      );
      setFlaggedRowNumbers((prev) =>
        prev.includes(row.lineNumber) ? prev : [...prev, row.lineNumber]
      );
    } catch {
      // Non-blocking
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
    const { exportAiResultsToCsv, exportAiResultsToExcel } = await import('../lib/spreadsheet');
    if (format === 'csv') {
      exportAiResultsToCsv(aiResults, 'hydraforge_decoded_order.csv', { pricingSource: 'NONE' });
    } else {
      await exportAiResultsToExcel(aiResults, 'hydraforge_decoded_order.xlsx', { pricingSource: 'NONE' });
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
    const { exportAiResultsToCsv, exportAiResultsToExcel } = await import('../lib/spreadsheet');
    if (format === 'csv') {
      exportAiResultsToCsv(aiResults, `hydraforge_decoded_order${suffix}.csv`, pricingOptions);
    } else {
      await exportAiResultsToExcel(aiResults, `hydraforge_decoded_order${suffix}.xlsx`, pricingOptions);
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
      setQuickPriceError('Supplier / Client code is required.');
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
      setQuickPriceError(err instanceof Error ? err.message : 'Unable to save client price.');
    } finally {
      setQuickPriceSaving(false);
    }
  };

  const stockAlertCounts = useMemo(() => {
    let critical = 0;
    let reorder = 0;
    for (const item of stockItems) {
      if (item.stockAlertStatus === 'CRITICAL') critical += 1;
      else if (item.stockAlertStatus === 'REORDER') reorder += 1;
    }
    return { critical, reorder, total: critical + reorder };
  }, [stockItems]);

  const statCards: Array<{
    label: string;
    value: number;
    scope: 'ALL' | 'FITTINGS' | 'NEEDS_REVIEW';
  }> = [
    {
      label: 'Total codes',
      value: stats.totalCodes,
      scope: 'ALL',
    },
    {
      label: 'Missing regular',
      value: stats.missingRegularCode,
      scope: 'NEEDS_REVIEW',
    },
    {
      label: 'Missing supplier',
      value: stats.missingSupplierCode,
      scope: 'NEEDS_REVIEW',
    },
    {
      label: 'Added (7d)',
      value: stats.addedThisWeek,
      scope: 'FITTINGS',
    },
  ];

  const showQuickStrip =
    (quoteDraftCount > 0 && Boolean(onOpenQuotes)) ||
    (canViewStockAlerts && stockAlertCounts.total > 0 && Boolean(onOpenStockReorder));

  return (
    <div className="space-y-6 min-w-0 w-full">
      {/* Compact Workshop Desk Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-line">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-text-muted mb-1 tabular-nums">
            {todayFormatted}
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-text tracking-tight">
            Parts &amp; Code Desk
          </h1>
          <p className="text-sm text-text-muted mt-0.5">
            Translate brand codes, verify thread specs, and decode requisition sheets.
          </p>
        </div>

        {isAdmin && stats.sampleCount > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenImportModal()}
              className="min-h-[44px] px-3.5 py-2 text-sm font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import Catalogue
            </button>
          </div>
        )}
      </div>

      {/* Hero: Single-Code Lookup */}
      <SingleCodeDecoderPanel
        singleQuery={singleQuery}
        onSingleQueryChange={setSingleQuery}
        singleResult={singleResult}
        singleFlagged={singleFlagged}
        onFlagSingle={() => void handleFlagSingleDecode()}
        onClearResult={() => {
          setSingleQuery('');
          setSingleResult(null);
          setSingleFlagged(false);
        }}
        onExecuteDecode={executeSingleDecode}
        copiedCode={copiedCode}
        onCopy={handleCopy}
        isAdmin={isAdmin}
        searchHistory={searchHistory}
        onOpenFittingDetail={onOpenFittingDetail}
        onOpenAddFitting={onOpenAddFitting}
        onOpenBarcodeScan={onOpenBarcodeScan}
        onAddToQuote={
          onAddToQuote
            ? (result: SingleDecodeResult) => {
                const exact = result.exactMatch;
                if (exact) {
                  let unitPrice: number | null = null;
                  let uom = exact.uom || (exact.category === 'Hose' ? 'M' : 'EA');
                  if (canViewPrices) {
                    const aliases = [
                      exact.supplierItemCode,
                      exact.jachrisCode,
                      exact.gatesCode,
                      exact.regularCode,
                    ]
                      .filter(Boolean)
                      .flatMap((c) => expandCodeAliases(c));
                    const hp = aliases
                      .map((a) => hazmatPriceByCompact.get(a))
                      .find(Boolean);
                    const ms =
                      miningStockById.get(exact.id) ||
                      aliases.map((a) => miningStockByCode.get(a)).find(Boolean);
                    unitPrice = hp?.unitPrice ?? ms?.averageCost ?? exact.averageCost ?? null;
                    uom = hp?.uom || ms?.uomCode || uom;
                  }
                  onAddToQuote([
                    {
                      source: 'decoder',
                      itemCode: exact.jachrisCode || exact.stockItemCode || result.query,
                      partNumber: exact.gatesCode || exact.regularCode || '',
                      supplierCode: exact.supplierItemCode || '',
                      brand: exact.brand || '',
                      category: exact.category || '',
                      description: exact.description || exact.category || result.query,
                      qty: 1,
                      unit: uom,
                      unitPrice,
                      notes: [exact.threadType, exact.size].filter(Boolean).join(' · '),
                    },
                  ]);
                } else {
                  const hs = result.hazmatStockMatches?.[0];
                  onAddToQuote([
                    {
                      source: 'decoder',
                      itemCode: hs?.customerStockCode || result.query,
                      partNumber: hs?.stockCode || result.query,
                      supplierCode: hs?.hazmatCode || '',
                      brand: result.patternInterpretation?.detectedBrand || '',
                      category: result.patternInterpretation?.recommendedCategory || '',
                      description:
                        hs?.itemDescription ||
                        result.patternInterpretation?.classificationSummary ||
                        result.query,
                      qty: 1,
                      unit: 'EA',
                      unitPrice: null,
                      notes: 'From Single Code Decoder',
                    },
                  ]);
                }
              }
            : undefined
        }
      />

      {/* Clickable Statistics Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
        {statCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onBrowseFittings(card.scope)}
            className="group text-left bg-surface-1 hover:bg-surface-2/70 border border-line hover:border-brand-600/40 dark:hover:border-brand-400/40 border-t-2 border-t-brand-600/50 dark:border-t-brand-400/50 rounded-lg px-3 py-2.5 sm:px-4 sm:py-3 min-w-0 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wide text-text-muted truncate">
                {card.label}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
            <div className="mt-1 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-text leading-tight">
              {statsLoading ? (
                <span className="inline-block w-12 h-6 bg-surface-2 rounded animate-pulse" />
              ) : (
                card.value.toLocaleString()
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Compact Resume / Alerts Strip (shown only when actionable items exist) */}
      {showQuickStrip && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {quoteDraftCount > 0 && onOpenQuotes && (
            <button
              type="button"
              onClick={onOpenQuotes}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-surface-1 hover:bg-surface-2/70 border border-line rounded-lg text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardList className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                <span className="text-sm font-medium text-text truncate">
                  Resume {quoteDraftMode === 'RFQ' ? 'RFQ' : 'Quote'} Draft ({quoteDraftCount})
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </button>
          )}
          {canViewStockAlerts && stockAlertCounts.total > 0 && onOpenStockReorder && (
            <button
              type="button"
              onClick={onOpenStockReorder}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/25 hover:bg-amber-100/70 dark:hover:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-lg text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="text-sm font-medium text-amber-900 dark:text-amber-200 truncate tabular-nums">
                  {stockAlertCounts.total.toLocaleString()} Stock Alert{stockAlertCounts.total === 1 ? '' : 's'}
                  {stockAlertCounts.critical > 0 ? ` (${stockAlertCounts.critical} zero)` : ''}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            </button>
          )}
        </div>
      )}

      <OrderBatchDecoderPanel
        orderText={orderText}
        onOrderTextChange={setOrderText}
        ocrInputRef={ocrInputRef}
        ocrFileName={ocrFileName}
        lastOcrFile={lastOcrFile}
        lastOcrIsImage={lastOcrIsImage}
        ocrLoading={ocrLoading}
        ocrRawText={ocrRawText}
        showRawOcr={showRawOcr}
        onToggleRawOcr={() => setShowRawOcr((v) => !v)}
        ocrOrientationNote={ocrOrientationNote}
        onOcrFileUpload={handleOcrFileUpload}
        onRotateAndReread={handleRotateAndReread}
        onClearOrder={() => {
          setOrderText('');
          setAiResults([]);
          setFlaggedRowNumbers([]);
          setAutoAddedCount(0);
          setOcrRawText(null);
          setOcrFileName(null);
          setLastOcrFile(null);
          setLastOcrIsImage(false);
          setOcrRotation(0);
          setOcrOrientationNote(null);
          setOcrUsed(false);
        }}
        aiLoading={aiLoading}
        aiError={aiError}
        onAiDecode={handleAiDecode}
        aiResults={aiResults}
        flaggedRowNumbers={flaggedRowNumbers}
        onFlagRow={(row) => void handleFlagOrderRow(row)}
        autoAddedCount={autoAddedCount}
        autoAddedCategories={autoAddedCategories}
        canViewPrices={canViewPrices}
        isAdmin={isAdmin}
        hazmatPricesCount={hazmatPrices.length}
        onOpenImportModal={onOpenImportModal}
        onTriggerAiExport={triggerAiExport}
        resolveHazmatPriceRecord={resolveHazmatPriceRecord}
        resolveMiningPrice={(row) => resolveRowUnitPrice(row, 'MINING')}
        onUpdateRowClientQty={updateRowClientQty}
        onOpenQuickPriceEditor={openQuickPriceEditor}
        copiedCode={copiedCode}
        onCopy={handleCopy}
        onOpenAddFitting={onOpenAddFitting}
        canSaveSingleHazmatPrice={Boolean(onSaveSingleHazmatPrice)}
        onAddRowToQuote={
          onAddToQuote
            ? (row: AiOrderLineResult) => {
                const priceInfo = canViewPrices
                  ? resolveRowUnitPrice(row, hazmatPrices.length > 0 ? 'HAZMAT' : 'MINING')
                  : { unitPrice: null };
                onAddToQuote([
                  {
                    source: 'decoder',
                    itemCode: row.jachrisCode || row.regularCode || row.extractedCode || `L${row.lineNumber}`,
                    partNumber: row.gatesCode || row.regularCode || row.extractedCode || '',
                    supplierCode: row.supplierItemCode || '',
                    brand: row.brand || '',
                    category: row.category || '',
                    description: row.fittingDescription || row.originalLine,
                    qty: row.clientQty && row.clientQty > 0 ? row.clientQty : 1,
                    unit: priceInfo.uom || (row.category === 'Hose' ? 'M' : 'EA'),
                    unitPrice: canViewPrices ? priceInfo.unitPrice : null,
                    notes: [row.threadType, row.size].filter(Boolean).join(' · '),
                  },
                ]);
              }
            : undefined
        }
        onAddBatchToQuote={
          onAddToQuote
            ? () => {
                if (aiResults.length === 0) return;
                const priceSrc: ExportPricingSource = hazmatPrices.length > 0 ? 'HAZMAT' : 'MINING';
                onAddToQuote(
                  aiResults.map((row) => {
                    const priceInfo = canViewPrices
                      ? resolveRowUnitPrice(row, priceSrc)
                      : { unitPrice: null };
                    return {
                      source: 'decoder',
                      itemCode: row.jachrisCode || row.regularCode || row.extractedCode || `L${row.lineNumber}`,
                      partNumber: row.gatesCode || row.regularCode || row.extractedCode || '',
                      supplierCode: row.supplierItemCode || '',
                      brand: row.brand || '',
                      category: row.category || '',
                      description: row.fittingDescription || row.originalLine,
                      qty: row.clientQty && row.clientQty > 0 ? row.clientQty : 1,
                      unit: priceInfo.uom || (row.category === 'Hose' ? 'M' : 'EA'),
                      unitPrice: canViewPrices ? priceInfo.unitPrice : null,
                      notes: [row.threadType, row.size].filter(Boolean).join(' · '),
                    };
                  }),
                );
              }
            : undefined
        }
      />

      <ExportPricingModal
        exportModalFormat={exportModalFormat}
        canViewPrices={canViewPrices}
        isAdmin={isAdmin}
        aiResults={aiResults}
        selectedPricingSource={selectedPricingSource}
        onSelectPricingSource={setSelectedPricingSource}
        resolveRowUnitPrice={resolveRowUnitPrice}
        onClose={() => setExportModalFormat(null)}
        onOpenHazmatPrices={() => {
          setExportModalFormat(null);
          onOpenImportModal('hazmat-prices');
        }}
        onConfirmExport={executeConfirmedExport}
      />

      <QuickHazmatPriceModal
        target={quickPriceTarget}
        canViewPrices={canViewPrices}
        isAdmin={isAdmin}
        saving={quickPriceSaving}
        error={quickPriceError}
        onChangeTarget={setQuickPriceTarget}
        onClose={() => setQuickPriceTarget(null)}
        onSubmit={handleSaveQuickPrice}
      />
    </div>
  );
};
