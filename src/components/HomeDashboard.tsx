import React, { useRef, useState } from 'react';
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
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AiOrderLineResult,
  FittingInput,
  FittingRecord,
  GatesReferenceRecord,
  HazmatStockRecord,
  SearchHistoryEntry,
  SingleDecodeResult,
} from '../types/fitting';
import {
  bulkImportFittings,
  createFitting,
  DashboardStats,
  logAiDecodingHistory,
  logSearchHistory,
} from '../lib/firestoreService';
import { decodeSingleCode, interpretFittingPattern } from '../lib/decodingEngine';
import { inferFittingCategory } from '../lib/fittingClassifier';
import {
  createHazmatIndex,
  extractHazmatAttributes,
  matchFittingToHazmatEntry,
} from '../lib/hazmatMatcher';
import { exportAiResultsToCsv, exportAiResultsToExcel } from '../lib/spreadsheet';

interface HomeDashboardProps {
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  gatesReferences: GatesReferenceRecord[];
  stats: DashboardStats;
  statsLoading: boolean;
  isAdmin: boolean;
  searchHistory: SearchHistoryEntry[];
  onBrowseFittings: () => void;
  onOpenFittingDetail: (record: FittingRecord) => void;
  onOpenAddFitting: (prefill?: Partial<FittingInput>) => void;
  onOpenImportModal: () => void;
  onCatalogueUpdated: () => Promise<void>;
}

function normCode(v?: string): string {
  return (v || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function compactCode(v?: string): string {
  return (v || '').trim().toUpperCase().replace(/[\s\-_./]/g, '');
}

function isFittingInCatalogue(
  codes: {
    jachrisCode?: string;
    regularCode?: string;
    gatesCode?: string;
    supplierItemCode?: string;
    extractedCode?: string;
  },
  catalogue: FittingRecord[]
): boolean {
  const j = normCode(codes.jachrisCode);
  const r = normCode(codes.regularCode);
  const g = normCode(codes.gatesCode);
  const s = normCode(codes.supplierItemCode);
  const ex = normCode(codes.extractedCode);

  const jc = compactCode(codes.jachrisCode);
  const rc = compactCode(codes.regularCode);
  const gc = compactCode(codes.gatesCode);
  const sc = compactCode(codes.supplierItemCode);

  return catalogue.some((rec) => {
    const rj = normCode(rec.jachrisCode);
    const rr = normCode(rec.regularCode);
    const rg = normCode(rec.gatesCode);
    const rs = normCode(rec.supplierItemCode);

    if (j && rj && (rj === j || (jc.length >= 4 && compactCode(rec.jachrisCode) === jc))) return true;
    if (r && rr && (rr === r || (rc.length >= 4 && compactCode(rec.regularCode) === rc))) return true;
    if (g && rg && (rg === g || (gc.length >= 4 && compactCode(rec.gatesCode) === gc))) return true;
    if (s && rs && (rs === s || (sc.length >= 4 && compactCode(rec.supplierItemCode) === sc))) return true;
    if (!j && !r && !g && !s && ex) {
      return [rj, rr, rg, rs].some((existing) => existing && existing === ex);
    }
    return false;
  });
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
  EXACT_JACHRIS: 'Exact Jachris Code Match',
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
  stats,
  statsLoading,
  isAdmin,
  searchHistory,
  onBrowseFittings,
  onOpenFittingDetail,
  onOpenAddFitting,
  onOpenImportModal,
  onCatalogueUpdated,
}) => {
  // Single-code decoder state
  const [singleQuery, setSingleQuery] = useState('');
  const [singleResult, setSingleResult] = useState<SingleDecodeResult | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Decode with AI & OCR state
  const ocrInputRef = useRef<HTMLInputElement | null>(null);
  const [orderText, setOrderText] = useState('');
  const [ocrFileName, setOcrFileName] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [ocrUsed, setOcrUsed] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<AiOrderLineResult[]>([]);
  const [autoAddedCount, setAutoAddedCount] = useState(0);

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

    let res = decodeSingleCode(q, catalogue, hazmatStock, gatesReferences);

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
          !isFittingInCatalogue(candidateCodes, catalogue)
        ) {
          try {
            const category = inferFittingCategory({
              section: exactStock.section,
              description: exactStock.itemDescription,
              threadType: res.patternInterpretation?.detectedStandard,
              connectionType: res.patternInterpretation?.detectedConnectionType,
              code: candidateCodes.jachrisCode || candidateCodes.regularCode || candidateCodes.supplierItemCode,
            });
            const created = await createFitting({
              ...candidateCodes,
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

  const handleOcrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError(null);
    setOcrLoading(true);
    setOcrFileName(file.name);

    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'OCR extraction failed.');
      }

      const lines: string[] = Array.isArray(data.orderLines) ? data.orderLines : [];
      setOcrRawText(data.rawText || '');
      setOcrUsed(true);
      setOrderText((prev) => {
        const extracted = lines.join('\n').trim();
        if (!extracted) return prev;
        return prev.trim() ? `${prev.trim()}\n${extracted}` : extracted;
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to extract text from document.');
    } finally {
      setOcrLoading(false);
      if (ocrInputRef.current) ocrInputRef.current.value = '';
    }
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

    try {
      // Step 1: Run deterministic catalogue & exact Hazmat Stock matching on each line first
      const preDecoded: Array<{
        lineNumber: number;
        line: string;
        exact?: FittingRecord;
        hazmatMatch?: HazmatStockRecord;
        pattern?: ReturnType<typeof interpretFittingPattern>;
      }> = [];
      const linesForAi: string[] = [];

      rawLines.forEach((line, idx) => {
        const tokens = line.split(/[\s,;:/|]+/).filter(Boolean);
        const bigrams: string[] = [];
        for (let i = 0; i < tokens.length - 1; i++) {
          bigrams.push(`${tokens[i]} ${tokens[i + 1]}`);
        }
        const candidates = [line, ...bigrams.slice().reverse(), ...tokens.slice().reverse()];
        let exactMatch: FittingRecord | undefined;

        for (const cand of candidates) {
          const d = decodeSingleCode(cand, catalogue, hazmatStock, gatesReferences);
          if (
            d.exactMatch &&
            (d.matchType === 'EXACT_JACHRIS' ||
              d.matchType === 'EXACT_REGULAR' ||
              d.matchType === 'EXACT_SUPPLIER' ||
              d.matchType === 'EXACT_GATES')
          ) {
            exactMatch = d.exactMatch;
            break;
          }
        }

        const hazmatMatch = !exactMatch ? findExactHazmatStockMatch(candidates, hazmatStock) : undefined;
        const pattern = interpretFittingPattern(line, gatesReferences);

        preDecoded.push({
          lineNumber: idx + 1,
          line,
          exact: exactMatch,
          hazmatMatch,
          pattern,
        });

        if (!exactMatch && !hazmatMatch) {
          linesForAi.push(line);
        }
      });

      // Step 2: Score and send relevant catalogue, Hazmat Stock, and Gates references to Gemini backend
      let aiDecodedMap = new Map<string, AiOrderLineResult>();
      if (linesForAi.length > 0) {
        const queryTokens = Array.from(
          new Set(
            linesForAi
              .join(' ')
              .toUpperCase()
              .split(/[\s,;:/|]+/)
              .map((t) => t.trim())
              .filter((t) => t.length >= 2)
          )
        );

        const scoredCatalogue = catalogue
          .map((f) => {
            const hay = `${f.jachrisCode} ${f.regularCode} ${f.gatesCode} ${f.supplierItemCode} ${f.description}`.toUpperCase();
            let score = f.jachrisCode ? 1 : 0;
            for (const tok of queryTokens) {
              if (hay.includes(tok)) score += tok.length >= 4 ? 10 : 3;
            }
            return { f, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 120)
          .map(({ f }) => ({
            id: f.id,
            jachrisCode: f.jachrisCode,
            regularCode: f.regularCode,
            category: f.category,
            description: f.description,
            size: f.size,
            angle: f.angle,
            hoseType: f.hoseType,
            gatesCode: f.gatesCode,
            supplierItemCode: f.supplierItemCode,
            threadType: f.threadType,
            connectionType: f.connectionType,
          }));

        const scoredStock = hazmatStock
          .map((s) => {
            const hay = `${s.customerStockCode} ${s.stockCode} ${s.hazmatCode} ${s.itemDescription}`.toUpperCase();
            let score = 0;
            for (const tok of queryTokens) {
              if (hay.includes(tok)) score += tok.length >= 4 ? 10 : 3;
            }
            return { s, score };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 50)
          .map(({ s }) => ({
            stockCode: s.stockCode,
            customerStockCode: s.customerStockCode,
            hazmatCode: s.hazmatCode,
            itemDescription: s.itemDescription,
            section: s.section,
          }));

        const matchedGates = gatesReferences
          .filter((g) => {
            const abbr = g.abbreviation.toUpperCase();
            return linesForAi.some((l) => l.toUpperCase().includes(abbr));
          })
          .slice(0, 60)
          .map((g) => ({
            abbreviation: g.abbreviation,
            number: g.number,
            description: g.description,
          }));

        const response = await fetch('/api/decode-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lines: linesForAi,
            catalogueReferences: scoredCatalogue,
            hazmatStockReferences: scoredStock,
            gatesReferences: matchedGates,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'AI decoding request failed.');
        }

        const aiList: AiOrderLineResult[] = Array.isArray(data.results) ? data.results : [];
        aiList.forEach((item, i) => {
          const original = linesForAi[i] || item.originalLine;
          aiDecodedMap.set(original, item);
        });
      }

      // Step 3: Merge confirmed catalogue matches, exact Hazmat Stock matches, and AI results
      const hazmatIndex = createHazmatIndex(hazmatStock);
      const merged: AiOrderLineResult[] = preDecoded.map((entry) => {
        if (entry.exact) {
          const rec = entry.exact;
          const hazmatFallback = !rec.supplierItemCode
            ? matchFittingToHazmatEntry(rec, hazmatIndex)
            : null;
          const resolvedHazmatCode = rec.supplierItemCode || hazmatFallback?.hazmatCode || '';
          const missingSupplier = !resolvedHazmatCode;
          return {
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
            extractedCode: rec.jachrisCode || rec.regularCode || rec.gatesCode || resolvedHazmatCode,
            matchSource: 'CATALOGUE_EXACT',
            confidence: 'HIGH',
            uncertain: false,
            uncertaintyReason: missingSupplier
              ? 'Confirmed in catalogue, but Hazmat / supplier code is not yet populated.'
              : '',
            fittingDescription: rec.description,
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
            notes: rec.technicalNotes || 'Confirmed directly from Hazmat Firestore catalogue.',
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
          return {
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
            extractedCode: code,
            matchSource: 'PATTERN_BASED',
            confidence: 'HIGH',
            uncertain: false,
            uncertaintyReason: '',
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
            notes: `Matched Hazmat Stock sheet (${st.section || 'Stock'}).`,
          };
        }

        const aiItem = aiDecodedMap.get(entry.line);
        if (aiItem) {
          const category = inferFittingCategory({
            category: aiItem.category,
            description: aiItem.fittingDescription,
            threadType: aiItem.threadType,
            connectionType: aiItem.connectionType,
            code: aiItem.jachrisCode || aiItem.regularCode || aiItem.gatesCode || aiItem.extractedCode,
          });
          return {
            ...aiItem,
            category,
            lineNumber: entry.lineNumber,
            originalLine: entry.line,
          };
        }

        return {
          lineNumber: entry.lineNumber,
          originalLine: entry.line,
          extractedCode: entry.line,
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
          size: '',
          angle: '',
          hoseType: '',
          threadType: '',
          connectionType: '',
          notes: '',
        };
      });

      // Step 4: Automatically add HIGH-confidence non-duplicate matches to the catalogue (Admin)
      if (isAdmin) {
        const autoAddRows = merged.filter((row) => {
          if (row.matchSource === 'CATALOGUE_EXACT') return false;
          if (row.confidence !== 'HIGH' || row.uncertain) return false;
          const hasCode = Boolean(
            row.jachrisCode?.trim() ||
              row.regularCode?.trim() ||
              row.gatesCode?.trim() ||
              row.supplierItemCode?.trim() ||
              row.extractedCode?.trim()
          );
          if (!hasCode) return false;
          return !isFittingInCatalogue(row, catalogue);
        });

        if (autoAddRows.length > 0) {
          const inputsToInsert: FittingInput[] = [];
          const rowLineNumbersAdded: number[] = [];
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

            inputsToInsert.push({
              jachrisCode: jachris || fallbackCode,
              regularCode: regular,
              category: inferFittingCategory({
                category: row.category,
                description: row.fittingDescription,
                threadType: row.threadType,
                connectionType: row.connectionType,
                code: jachris || regular || gates || supplier || fallbackCode,
              }),
              description: (row.fittingDescription || row.originalLine || '').trim(),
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
          <div className="text-xs text-slate-400 mb-1 tabular-nums">{todayFormatted}</div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Fittings catalogue</h1>
          <p className="text-sm text-slate-400 mt-1">
            Look up any fitting by its Jachris, regular or supplier code.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && stats.sampleCount > 0 && (
            <button
              type="button"
              onClick={onOpenImportModal}
              className="px-3.5 py-2 text-xs font-medium text-amber-300 bg-amber-950/30 hover:bg-amber-950/50 border border-amber-800/50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import Softr Catalogue
            </button>
          )}
          <button
            type="button"
            onClick={onBrowseFittings}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Browse fittings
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
            <div className="text-xs font-medium text-slate-400">{card.label}</div>
            <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-white">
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
          <label htmlFor="single-code-input" className="block text-base font-semibold text-white">
            Decode a Jachris code
          </label>
          <p className="text-xs text-slate-400 mt-0.5">
            Priority lookup across Jachris codes, regular fitting codes, Hazmat codes, Gates codes, partial fragments, and deterministic pattern parsing.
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
              placeholder="Type or paste a code, e.g. CDGMSLH9S25025, 16G16FL90S or NIP 06J08N."
              className="w-full pl-10 pr-4 py-2.5 bg-[#090B0F] border border-[#262D3B] rounded-md text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Decode code
          </button>
        </form>

        {/* Quick example triggers */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Quick examples:</span>
          {['CDGMSLH9S25025', '16G16FL90S', 'NIP 06J08N', '12GS12FLH90M'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => void executeSingleDecode(sample)}
              className="px-2 py-0.5 font-mono text-blue-400 hover:text-blue-300 bg-[#090B0F] border border-[#222834] hover:border-blue-500/40 rounded transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Single-code lookup result */}
        {singleResult && (
          <div className="pt-4 border-t border-[#1E2430] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {singleResult.exactMatch ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="text-sm font-semibold text-white">
                  {MATCH_TYPE_LABELS[singleResult.matchType]}
                </span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs font-mono text-slate-300">
                  Confidence: {singleResult.confidence}
                </span>
              </div>

              {singleResult.exactMatch && (
                <button
                  type="button"
                  onClick={() => onOpenFittingDetail(singleResult.exactMatch!)}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Open full record
                </button>
              )}
            </div>

            {singleResult.autoAddedFitting && (
              <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  High-confidence match automatically added to the{' '}
                  <strong className="text-white">{singleResult.autoAddedFitting.category || 'Fittings'}</strong>{' '}
                  catalogue.
                </span>
              </div>
            )}

            {singleResult.warning && (
              <div className="p-3 bg-amber-950/30 border border-amber-800/50 rounded-md text-xs text-amber-200 space-y-1">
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
              <div className="bg-[#090B0F] border border-[#222834] rounded-md p-4 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-sm font-medium text-white">
                    {singleResult.exactMatch.description || 'No description'}
                  </div>
                  {singleResult.exactMatch.isSample && (
                    <span className="text-xs text-amber-400">Sample starter record</span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: 'Jachris code', val: singleResult.exactMatch.jachrisCode, mono: true },
                    { label: 'Regular code', val: singleResult.exactMatch.regularCode, mono: true },
                    { label: 'Gates code', val: singleResult.exactMatch.gatesCode, mono: true },
                    {
                      label: 'Hazmat / Supplier code',
                      val: singleResult.exactMatch.supplierItemCode,
                      mono: true,
                    },
                    { label: 'Category', val: singleResult.exactMatch.category },
                    { label: 'Size', val: singleResult.exactMatch.size, mono: true },
                    { label: 'Angle', val: singleResult.exactMatch.angle },
                    { label: 'Hose type', val: singleResult.exactMatch.hoseType },
                    { label: 'Thread type', val: singleResult.exactMatch.threadType },
                    { label: 'Connection type', val: singleResult.exactMatch.connectionType },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-[#12161F] border border-[#1E2430] rounded min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-slate-500">{item.label}</div>
                        <div
                          className={`text-xs mt-0.5 overflow-x-auto break-words ${
                            item.val
                              ? item.mono
                                ? 'font-mono text-slate-100'
                                : 'text-slate-100'
                              : 'text-slate-600 italic'
                          }`}
                        >
                          {item.val || 'Missing'}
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
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {singleResult.exactMatch.technicalNotes && (
                  <div className="text-xs text-slate-400 pt-1">
                    Notes: <span className="text-slate-300">{singleResult.exactMatch.technicalNotes}</span>
                  </div>
                )}
              </div>
            )}

            {/* Partial Matches List */}
            {singleResult.partialMatches.length > 0 && (
              <div className="w-full overflow-x-auto max-h-[55vh] overflow-y-auto border border-[#222834] rounded-md">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">Jachris code</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">Regular code</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">Gates code</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">Hazmat code</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2330]">
                    {singleResult.partialMatches.map((m) => (
                      <tr
                        key={m.id}
                        onClick={() => onOpenFittingDetail(m)}
                        className="hover:bg-white/[0.03] cursor-pointer"
                      >
                        <td className="px-3 py-2 font-mono text-blue-400 whitespace-nowrap">
                          {m.jachrisCode || <span className="text-slate-600 italic">Missing</span>}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-200 whitespace-nowrap">{m.regularCode || '—'}</td>
                        <td className="px-3 py-2 font-mono text-slate-200 whitespace-nowrap">{m.gatesCode || '—'}</td>
                        <td className="px-3 py-2 font-mono text-slate-200 whitespace-nowrap">{m.supplierItemCode || '—'}</td>
                        <td className="px-3 py-2 text-slate-300 min-w-[200px]">{m.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Hazmat Stock Cross-Reference Matches */}
            {singleResult.hazmatStockMatches && singleResult.hazmatStockMatches.length > 0 && (
              <div className="space-y-2 min-w-0">
                <div className="text-xs font-medium text-slate-300">
                  Hazmat Stock Cross-References ({singleResult.hazmatStockMatches.length})
                </div>
                <div className="w-full overflow-x-auto max-h-[55vh] overflow-y-auto border border-[#222834] rounded-md">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                      <tr>
                        <th className="px-3 py-2 font-medium whitespace-nowrap">Customer stock code</th>
                        <th className="px-3 py-2 font-medium whitespace-nowrap">Stock code</th>
                        <th className="px-3 py-2 font-medium whitespace-nowrap">Hazmat code</th>
                        <th className="px-3 py-2 font-medium whitespace-nowrap">Section</th>
                        <th className="px-3 py-2 font-medium whitespace-nowrap">Item description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2330]">
                      {singleResult.hazmatStockMatches.map((st) => (
                        <tr key={st.id} className="hover:bg-white/[0.02]">
                          <td className="px-3 py-2 font-mono text-blue-400 whitespace-nowrap">
                            {st.customerStockCode || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-200 whitespace-nowrap">
                            {st.stockCode || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-200 whitespace-nowrap">
                            {st.hazmatCode || '—'}
                          </td>
                          <td className="px-3 py-2 text-slate-400 whitespace-nowrap">{st.section || '—'}</td>
                          <td className="px-3 py-2 text-slate-300 min-w-[200px]">{st.itemDescription || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Deterministic Pattern Interpretation */}
            {singleResult.patternInterpretation && !singleResult.exactMatch && (
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-2.5">
                <div className="text-xs font-medium text-slate-200">
                  Hydraulic Pattern Breakdown
                </div>
                <div className="flex flex-wrap gap-2">
                  {singleResult.patternInterpretation.tokenBreakdown.map((t, idx) => (
                    <div
                      key={`${t.token}-${idx}`}
                      className="px-2.5 py-1 bg-[#12161F] border border-[#222834] rounded text-xs"
                    >
                      <span className="font-mono text-blue-400">{t.token}</span>
                      <span className="text-slate-500 mx-1.5">→</span>
                      <span className="text-slate-300">{t.meaning}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-400">{singleResult.patternInterpretation.reasoning}</p>
              </div>
            )}

            {/* Similar Catalogue Records + Admin Add Option when Not Found */}
            {!singleResult.exactMatch && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {singleResult.similarMatches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add "{singleResult.query}" to catalogue
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Recent searches strip */}
        {searchHistory.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <History className="w-3.5 h-3.5" />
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
              <h2 className="text-base font-semibold text-white">Decode with AI</h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Paste an order line or a code, one per line, such as a full description ending in{' '}
              <span className="font-mono text-slate-200">12GS12FLH90M</span>. The AI follows the
              pattern of the codes already in the catalogue.
            </p>
          </div>

          {aiResults.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => exportAiResultsToCsv(aiResults)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => exportAiResultsToExcel(aiResults)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181D28] hover:bg-[#222938] text-slate-200 border border-[#2A3242] rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>
            </div>
          )}
        </div>

        {/* 1. Document Upload & OCR */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-w-0">
          <div className="min-w-0 bg-[#090B0F] border border-[#222834] rounded-md p-4 flex flex-col justify-between space-y-3">
            <div>
              <div className="text-xs font-medium text-slate-200">1. Document upload (OCR)</div>
              <p className="text-xs text-slate-500 mt-1">
                Upload PDF order sheets, scanned requisitions, or photographs of fitting labels. Extracted lines populate the editor for your verification before decoding.
              </p>
            </div>

            <input
              ref={ocrInputRef}
              type="file"
              accept="application/pdf,image/*"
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
                  <span className="text-xs text-slate-300">Extracting order lines via OCR...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  <Upload className="w-5 h-5 text-blue-400" />
                  <span className="text-xs font-medium text-slate-200">
                    {ocrFileName ? `Uploaded: ${ocrFileName}` : 'Upload PDF, Photo or Scan'}
                  </span>
                  <span className="text-[11px] text-slate-500">PDF · PNG · JPG · WEBP</span>
                </div>
              )}
            </button>

            {ocrRawText && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setShowRawOcr((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {showRawOcr ? 'Hide raw OCR text' : 'Inspect raw OCR text'}
                </button>
                {showRawOcr && (
                  <pre className="p-2.5 bg-[#12161F] border border-[#222834] rounded text-[11px] font-mono text-slate-300 max-h-36 overflow-y-auto whitespace-pre-wrap">
                    {ocrRawText}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* 2. Multiline Order Lines Textarea + 3. Decode Button */}
          <div className="lg:col-span-2 min-w-0 flex flex-col space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="ai-order-lines" className="text-xs font-medium text-slate-200">
                2. Codes or order lines (one per line — verify extracted text before decoding)
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500">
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
                  className="text-xs text-slate-400 hover:text-blue-400 cursor-pointer"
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
                        setOcrUsed(false);
                      }}
                      className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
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
          <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-xs text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        {/* Structured AI Decoding Results Table */}
        {aiResults.length > 0 && (
          <div className="space-y-3 pt-2">
            {autoAddedCount > 0 && (
              <div className="flex items-center gap-2.5 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded-md text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Automatically added <strong>{autoAddedCount}</strong> high-confidence match(es) not previously in the catalogue.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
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

            <div className="w-full overflow-x-auto max-h-[65vh] overflow-y-auto border border-[#222834] rounded-md">
              <table className="w-full min-w-[1060px] text-left text-xs">
                <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">#</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Source & Confidence</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Description</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Jachris code</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Regular code</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Hazmat / Supplier code</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Gates code</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Size</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Angle</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Hose type</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2330]">
                  {aiResults.map((row) => (
                    <tr
                      key={row.lineNumber}
                      className={row.uncertain ? 'bg-amber-950/10 hover:bg-amber-950/20' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                        {row.lineNumber}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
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
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {row.confidence} {row.uncertain ? '· Uncertain' : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 min-w-[200px] max-w-[260px]">
                        <div className="text-slate-100">
                          {row.fittingDescription || row.originalLine}
                        </div>
                        {row.category && (
                          <div className="text-[11px] text-blue-400/90 mt-0.5">
                            Category: {row.category}
                          </div>
                        )}
                        {row.uncertaintyReason && (
                          <div className="text-[11px] text-amber-300/90 mt-0.5">
                            {row.uncertaintyReason}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-100 whitespace-nowrap">
                        {row.jachrisCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                        {row.regularCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                        {row.supplierItemCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                        {row.gatesCode || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                        {row.size || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">
                        {row.angle || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">
                        {row.hoseType || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `ai-${row.lineNumber}`,
                              [
                                row.jachrisCode,
                                row.regularCode,
                                row.supplierItemCode,
                                row.gatesCode,
                                row.fittingDescription,
                              ]
                                .filter(Boolean)
                                .join(' | ')
                            )
                          }
                          className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer"
                          title="Copy decoded row"
                        >
                          {copiedCode === `ai-${row.lineNumber}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400 inline" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 inline" />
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
                            className="text-[11px] text-blue-400 hover:underline cursor-pointer"
                          >
                            + Save
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
