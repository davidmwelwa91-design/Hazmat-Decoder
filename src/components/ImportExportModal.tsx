import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  DollarSign,
  Download,
  Edit2,
  FileSpreadsheet,
  History,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  HazmatPriceInput,
  HazmatPriceRecord,
  HazmatStockRecord,
  StockImportHistoryEntry,
  StockImportPreviewResult,
  StockItemRecord,
} from '../types/fitting';
import {
  buildStockImportPreview,
  exportFastMoversToCsv,
  exportFastMoversToExcel,
  exportFittingsToCsv,
  exportFittingsToExcel,
  exportHazmatPricesToCsv,
  exportHazmatPricesToExcel,
  exportHazmatPriceTemplateCsv,
  exportStockCatalogueToCsv,
  exportStockCatalogueToExcel,
  parseCatalogueSpreadsheet,
  parseHazmatPricesSpreadsheet,
  parseStockSpreadsheet,
} from '../lib/spreadsheet';
import { createHazmatIndex } from '../lib/hazmatMatcher';
import {
  AeroquipSyncResult,
  AttachedDatabaseImportResult,
  auditAndSyncHazmatWithAi,
  bulkImportFittings,
  bulkImportHazmatPrices,
  BulkImportSummary,
  clearSampleFittings,
  commitStockImport,
  deleteHazmatPrice,
  GatesAdaptersSyncResult,
  HazmatAiAuditResult,
  HazmatPdfSyncResult,
  importAttachedSoftrDatabase,
  importDefaultMiningStockCsv,
  JicCategorySyncResult,
  ManuliSyncResult,
  StockToCatalogueSyncResult,
  syncAeroquipCatalog,
  syncGatesAdaptersCatalog,
  syncHazmatPdfCatalog,
  syncJicCategoryCatalogue,
  syncManuliCatalog,
  syncStockItemsToFittingsCatalogue,
  upsertHazmatPrice,
} from '../lib/firestoreService';

interface ImportExportModalProps {
  isOpen: boolean;
  initialTab?: 'stock' | 'fittings' | 'hazmat-prices' | 'history';
  canUploadCatalogue: boolean;
  canRunSystemSyncs: boolean;
  canViewFastMovers: boolean;
  canViewPrices: boolean;
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  stockItems: StockItemRecord[];
  hazmatPrices?: HazmatPriceRecord[];
  fastMoverSettings: FastMoverSettings;
  importHistory: StockImportHistoryEntry[];
  userEmail: string;
  sampleCount: number;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  isOpen,
  initialTab,
  canUploadCatalogue,
  canRunSystemSyncs,
  canViewFastMovers,
  canViewPrices,
  catalogue,
  hazmatStock,
  stockItems,
  hazmatPrices = [],
  fastMoverSettings,
  importHistory,
  userEmail,
  sampleCount,
  onClose,
  onCompleted,
}) => {
  const [modalTab, setModalTab] = useState<'stock' | 'fittings' | 'hazmat-prices' | 'history'>('stock');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const stockFileRef = useRef<HTMLInputElement | null>(null);
  const hazmatPriceFileRef = useRef<HTMLInputElement | null>(null);

  // Hazmat price management state
  const [hpCode, setHpCode] = useState('');
  const [hpUnitPrice, setHpUnitPrice] = useState('');
  const [hpCurrency, setHpCurrency] = useState('USD');
  const [hpUom, setHpUom] = useState('EA');
  const [hpDescription, setHpDescription] = useState('');
  const [hpNotes, setHpNotes] = useState('');
  const [hpEditingId, setHpEditingId] = useState<string | undefined>(undefined);
  const [hpSaving, setHpSaving] = useState(false);
  const [hpSearch, setHpSearch] = useState('');
  const [hpSummary, setHpSummary] = useState<string | null>(null);

  const hazmatCodeSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ code: string; desc: string }> = [];
    for (const h of hazmatStock) {
      const code = (h.hazmatCode || h.stockCode || '').trim();
      if (code && !seen.has(code)) {
        seen.add(code);
        list.push({ code, desc: h.itemDescription || '' });
      }
      if (list.length >= 300) break;
    }
    for (const f of catalogue) {
      const code = (f.supplierItemCode || '').trim();
      if (code && !seen.has(code)) {
        seen.add(code);
        list.push({ code, desc: f.description || '' });
      }
      if (list.length >= 600) break;
    }
    return list;
  }, [hazmatStock, catalogue]);

  const filteredHazmatPrices = useMemo(() => {
    const q = hpSearch.trim().toUpperCase();
    if (!q) return hazmatPrices;
    return hazmatPrices.filter(
      (p) =>
        p.hazmatCode.toUpperCase().includes(q) ||
        p.description.toUpperCase().includes(q) ||
        p.notes.toUpperCase().includes(q)
    );
  }, [hazmatPrices, hpSearch]);

  // Stock workbook preview & commit state
  const [stockSourceType, setStockSourceType] = useState<'EXCEL' | 'CSV'>('EXCEL');
  const [stockPreview, setStockPreview] = useState<StockImportPreviewResult | null>(null);
  const [stockCommitResult, setStockCommitResult] = useState<{
    importedCount: number;
    updatedCount: number;
    skippedDuplicateCount: number;
    linkedFittingsUpdated: number;
  } | null>(null);
  const [stockToCatalogueResult, setStockToCatalogueResult] =
    useState<StockToCatalogueSyncResult | null>(null);

  // Existing fittings spreadsheet import state
  const [parsedRows, setParsedRows] = useState<FittingInput[] | null>(null);
  const [fileStats, setFileStats] = useState<{
    fileName: string;
    totalRows: number;
    skippedInvalid: number;
    detectedColumns: string[];
  } | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<'skip-duplicates' | 'update-duplicates'>(
    'skip-duplicates'
  );
  const [progress, setProgress] = useState<{ stage: string; processed: number; total: number } | null>(null);
  const [summary, setSummary] = useState<BulkImportSummary | null>(null);
  const [attachedSummary, setAttachedSummary] = useState<AttachedDatabaseImportResult | null>(null);
  const [hazmatSyncSummary, setHazmatSyncSummary] = useState<HazmatPdfSyncResult | null>(null);
  const [gatesSyncSummary, setGatesSyncSummary] = useState<GatesAdaptersSyncResult | null>(null);
  const [jicSyncSummary, setJicSyncSummary] = useState<JicCategorySyncResult | null>(null);
  const [aeroquipSyncSummary, setAeroquipSyncSummary] = useState<AeroquipSyncResult | null>(null);
  const [manuliSyncSummary, setManuliSyncSummary] = useState<ManuliSyncResult | null>(null);
  const [aiAuditSummary, setAiAuditSummary] = useState<HazmatAiAuditResult | null>(null);
  const [clearingSamples, setClearingSamples] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialTab) {
      if (initialTab === 'hazmat-prices' && (!canViewPrices || !canUploadCatalogue)) {
        setModalTab('stock');
      } else if (initialTab === 'history' && !canUploadCatalogue) {
        setModalTab('stock');
      } else {
        setModalTab(initialTab);
      }
    }
  }, [isOpen, initialTab, canViewPrices, canUploadCatalogue]);

  useEffect(() => {
    if (!canUploadCatalogue && (modalTab === 'history' || modalTab === 'hazmat-prices')) {
      setModalTab('stock');
    }
    if (!canViewPrices && modalTab === 'hazmat-prices') {
      setModalTab('stock');
    }
  }, [canUploadCatalogue, canViewPrices, modalTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setAiAuditSummary(null);
    try {
      const parsed = await parseCatalogueSpreadsheet(file);
      setParsedRows(parsed.records);
      setFileStats({
        fileName: file.name,
        totalRows: parsed.totalRows,
        skippedInvalid: parsed.skippedInvalid,
        detectedColumns: parsed.detectedColumns,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
    }
  };

  const handleRunImport = async () => {
    if (!parsedRows || parsedRows.length === 0) return;
    setError(null);
    setAttachedSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Importing to Cloud Firestore...', processed: 0, total: parsedRows.length });
    try {
      const res = await bulkImportFittings(
        parsedRows,
        duplicateMode,
        catalogue,
        (processed, total) => setProgress({ stage: 'Importing to Cloud Firestore...', processed, total })
      );
      setSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    }
  };

  const handleSyncAttachedCsvs = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Starting attached CSV database import...', processed: 0, total: 1 });
    try {
      const res = await importAttachedSoftrDatabase(
        catalogue,
        hazmatStock,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('hazmat_pdf_synced_v1', '1');
        localStorage.setItem('hazmat_pdf_synced_v4', '1');
        localStorage.setItem('gates_adapters_synced_v1', '1');
        localStorage.setItem('jic_category_synced_v1', '1');
        localStorage.setItem('hazmat_ai_audit_v2', '1');
      } catch {
        // Ignore storage errors
      }
      setAttachedSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Attached CSV import failed.');
    }
  };

  const handleSyncHazmatPdf = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Matching Hazmat Fittings codes from STOCK file...', processed: 0, total: 1 });
    try {
      const res = await syncHazmatPdfCatalog(
        catalogue,
        hazmatStock,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('hazmat_pdf_synced_v1', '1');
        localStorage.setItem('hazmat_pdf_synced_v4', '1');
      } catch {
        // Ignore storage errors
      }
      setHazmatSyncSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Hazmat STOCK sync failed.');
    }
  };

  const handleSyncGatesAdapters = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Syncing Gates Adapters catalogue...', processed: 0, total: 1 });
    try {
      const res = await syncGatesAdaptersCatalog(catalogue, (stage, processed, total) =>
        setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('gates_adapters_synced_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setGatesSyncSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Gates Adapters sync failed.');
    }
  };

  const handleSyncJicCategory = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Scanning catalogue for JIC fittings...', processed: 0, total: 1 });
    try {
      const res = await syncJicCategoryCatalogue(
        catalogue,
        hazmatStock,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('jic_category_synced_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setJicSyncSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'JIC category sync failed.');
    }
  };

  const handleSyncAeroquipCatalogue = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAeroquipSyncSummary(null);
    setManuliSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Adding Aeroquip fittings & hoses to catalogue...', processed: 0, total: 1 });
    try {
      const res = await syncAeroquipCatalog(catalogue, (stage, processed, total) =>
        setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('aeroquip_catalogue_synced_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setAeroquipSyncSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Aeroquip catalogue sync failed.');
    }
  };

  const handleSyncManuliCatalogue = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAeroquipSyncSummary(null);
    setManuliSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Adding Manuli hoses & fittings to catalogue...', processed: 0, total: 1 });
    try {
      const res = await syncManuliCatalog(catalogue, (stage, processed, total) =>
        setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('manuli_catalogue_synced_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setManuliSyncSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Manuli catalogue sync failed.');
    }
  };

  const handleRunAiHazmatAudit = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
    setAiAuditSummary(null);
    setProgress({ stage: 'Auditing Hazmat STOCK file with AI...', processed: 0, total: 1 });
    try {
      const res = await auditAndSyncHazmatWithAi(
        catalogue,
        hazmatStock,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('hazmat_ai_audit_v2', '1');
        localStorage.setItem('hazmat_pdf_synced_v1', '1');
        localStorage.setItem('hazmat_pdf_synced_v4', '1');
        localStorage.setItem('jic_category_synced_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setAiAuditSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'AI Hazmat audit failed.');
    }
  };

  const handleClearSamples = async () => {
    setClearingSamples(true);
    setError(null);
    try {
      await clearSampleFittings();
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear sample records.');
    } finally {
      setClearingSamples(false);
    }
  };

  const handleStockFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setStockCommitResult(null);
    try {
      const lower = file.name.toLowerCase();
      setStockSourceType(lower.endsWith('.csv') ? 'CSV' : 'EXCEL');
      const parsed = await parseStockSpreadsheet(file);
      const hazmatIndex = hazmatStock.length > 0 ? createHazmatIndex(hazmatStock) : undefined;
      const preview = buildStockImportPreview(
        file.name,
        parsed.rows,
        stockItems,
        catalogue,
        fastMoverSettings,
        undefined,
        hazmatIndex
      );
      setStockPreview(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse stock spreadsheet.');
    }
  };

  const handleCommitStockImport = async () => {
    if (!stockPreview) return;
    setError(null);
    setProgress({
      stage: `Importing ${stockPreview.fileName}...`,
      processed: 0,
      total: Math.max(1, stockPreview.previewItems.length),
    });
    try {
      const res = await commitStockImport(
        stockPreview,
        stockSourceType,
        userEmail,
        fastMoverSettings,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      setStockCommitResult(res);
      setStockPreview(null);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Stock import commit failed.');
    }
  };

  const handleSyncDefaultMiningStock = async () => {
    setError(null);
    setStockCommitResult(null);
    setProgress({ stage: 'Loading attached Mining stock list Copy...', processed: 0, total: 1 });
    try {
      const res = await importDefaultMiningStockCsv(
        stockItems,
        catalogue,
        fastMoverSettings,
        userEmail,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      setStockCommitResult({
        importedCount: res.importedCount,
        updatedCount: res.updatedCount,
        skippedDuplicateCount: 0,
        linkedFittingsUpdated: 0,
      });
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Default stock import failed.');
    }
  };

  const handleSyncStockToCatalogue = async () => {
    setError(null);
    setStockToCatalogueResult(null);
    setProgress({
      stage: 'Adding uploaded fittings & hoses to Fittings Catalogue...',
      processed: 0,
      total: Math.max(1, stockItems.length),
    });
    try {
      const res = await syncStockItemsToFittingsCatalogue(
        stockItems,
        catalogue,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('mining_stock_to_catalogue_synced_v1', '1');
        localStorage.setItem('hazmat_stock_file_v3', '1');
      } catch {
        // Ignore storage errors
      }
      setStockToCatalogueResult(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Sync to Fittings Catalogue failed.');
    }
  };

  const resetHazmatPriceForm = () => {
    setHpCode('');
    setHpUnitPrice('');
    setHpCurrency('USD');
    setHpUom('EA');
    setHpDescription('');
    setHpNotes('');
    setHpEditingId(undefined);
  };

  const handleSaveSingleHazmatPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number(hpUnitPrice);
    if (!hpCode.trim()) {
      setError('Hazmat / Supplier code is required.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Unit price must be a valid non-negative number.');
      return;
    }
    setError(null);
    setHpSummary(null);
    setHpSaving(true);
    try {
      const payload: HazmatPriceInput = {
        hazmatCode: hpCode.trim().toUpperCase(),
        unitPrice: parsedPrice,
        currency: hpCurrency.trim().toUpperCase() || 'USD',
        uom: hpUom.trim().toUpperCase() || 'EA',
        description: hpDescription.trim(),
        notes: hpNotes.trim(),
      };
      const saved = await upsertHazmatPrice(payload, hpEditingId);
      setHpSummary(
        `${hpEditingId ? 'Updated' : 'Saved'} Hazmat price for ${saved.hazmatCode}: ${saved.currency} ${saved.unitPrice.toFixed(2)}/${saved.uom || 'EA'}.`
      );
      resetHazmatPriceForm();
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Hazmat price.');
    } finally {
      setHpSaving(false);
    }
  };

  const handleHazmatPriceSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setHpSummary(null);
    try {
      const parsed = await parseHazmatPricesSpreadsheet(file);
      if (parsed.items.length === 0) {
        setError(
          `No valid Hazmat price rows found in "${file.name}". Ensure columns include "Hazmat Code" and "Unit Price".`
        );
        return;
      }
      setProgress({
        stage: `Importing ${parsed.items.length} Hazmat price(s) to Firestore...`,
        processed: 0,
        total: parsed.items.length,
      });
      const res = await bulkImportHazmatPrices(parsed.items, hazmatPrices, (processed, total) =>
        setProgress({
          stage: `Importing ${parsed.items.length} Hazmat price(s) to Firestore...`,
          processed,
          total,
        })
      );
      setProgress(null);
      setHpSummary(
        `Imported "${file.name}": ${res.inserted} added · ${res.updated} updated · ${res.skipped} unchanged/skipped (${parsed.skippedInvalid} invalid rows ignored).`
      );
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Failed to import Hazmat price spreadsheet.');
    }
  };

  const handleDeleteHazmatPrice = async (rec: HazmatPriceRecord) => {
    setError(null);
    setHpSummary(null);
    try {
      await deleteHazmatPrice(rec.id);
      setHpSummary(`Removed Hazmat price for ${rec.hazmatCode}.`);
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete Hazmat price.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222834]">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-white">Catalogue &amp; Stock Import / Export</h2>
            <p className="text-sm text-slate-400 mt-0.5">
              {canRunSystemSyncs
                ? 'Import stock workbooks, upload fittings data, export reports, and run system catalogue syncs.'
                : canUploadCatalogue
                  ? 'Upload and download catalogue & stock workbooks, or review import history.'
                  : 'Download fittings & stock reference sheets (pricing and Fast Movers excluded).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="shrink-0 px-4 sm:px-6 pt-3 flex items-center gap-2 border-b border-[#222834] overflow-x-auto">
          <button
            type="button"
            onClick={() => setModalTab('stock')}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              modalTab === 'stock'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {canViewFastMovers ? 'Stock Sheet & Fast Movers Export' : 'Stock Sheet Export'}
          </button>
          <button
            type="button"
            onClick={() => setModalTab('fittings')}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              modalTab === 'fittings'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {canRunSystemSyncs
              ? 'Fittings Decoder Import & AI Sync'
              : canUploadCatalogue
                ? 'Fittings Catalogue Import / Export'
                : 'Fittings Catalogue Export'}
          </button>
          {canUploadCatalogue && canViewPrices && (
            <button
              type="button"
              onClick={() => setModalTab('hazmat-prices')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                modalTab === 'hazmat-prices'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <DollarSign className="w-4 h-4" />
              Hazmat Prices ({hazmatPrices.length})
            </button>
          )}
          {canUploadCatalogue && (
            <button
              type="button"
              onClick={() => setModalTab('history')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                modalTab === 'history'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="w-4 h-4" />
              Import History ({importHistory.length})
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {error && (
            <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-sm text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {modalTab === 'stock' && (
            <div className="space-y-5">
              {/* Stock & Fast Movers Exports */}
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-medium text-white">
                      {canViewFastMovers
                        ? 'Export Stock Catalogue & Fast Movers'
                        : 'Export Stock Catalogue'}
                    </h3>
                    <p className="text-sm text-slate-400">
                      {stockItems.length.toLocaleString()} stock items loaded in Firestore.
                    </p>
                  </div>
                  <FileSpreadsheet className="w-5 h-5 text-blue-400" />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {canViewFastMovers && (
                    <>
                      <button
                        type="button"
                        disabled={stockItems.length === 0}
                        onClick={() => exportFastMoversToCsv(stockItems)}
                        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#202736] text-blue-300 border border-blue-800/50 rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <Download className="w-4 h-4" /> Fast Movers CSV
                      </button>
                      <button
                        type="button"
                        disabled={stockItems.length === 0}
                        onClick={() => exportFastMoversToExcel(stockItems)}
                        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#202736] text-blue-300 border border-blue-800/50 rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <Download className="w-4 h-4" /> Fast Movers Excel (.xlsx)
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={stockItems.length === 0}
                    onClick={() =>
                      exportStockCatalogueToCsv(stockItems, 'hazmat_complete_stock_catalogue.csv', {
                        includePrices: canViewPrices,
                        includeFastMoverStatus: canViewFastMovers,
                      })
                    }
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-4 h-4" /> Complete Catalogue CSV
                  </button>
                  <button
                    type="button"
                    disabled={stockItems.length === 0}
                    onClick={() =>
                      exportStockCatalogueToExcel(
                        stockItems,
                        'hazmat_complete_stock_catalogue.xlsx',
                        {
                          includePrices: canViewPrices,
                          includeFastMoverStatus: canViewFastMovers,
                        }
                      )
                    }
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-4 h-4" /> Complete Catalogue (.xlsx)
                  </button>
                </div>
                {(!canViewPrices || !canViewFastMovers) && (
                  <p className="text-xs text-slate-400">
                    Item pricing and Fast Movers columns are omitted for Standard User accounts.
                  </p>
                )}
              </div>

              {canUploadCatalogue ? (
                <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-4">
                  <div className="p-3.5 bg-[#0E131D] border border-blue-900/40 rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {canRunSystemSyncs
                          ? 'Attached Mining stock list Copy.xlsx & Fittings Sync'
                          : 'Sync Stock to Fittings Catalogue'}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {canRunSystemSyncs
                          ? 'Re-sync or populate all 1,259 mining stock records cleanly without overwriting manual codes.'
                          : 'Link eligible uploaded stock items into the Fittings & Hoses cross-reference catalogue.'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(progress) || stockItems.length === 0}
                        onClick={() => void handleSyncStockToCatalogue()}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${progress ? 'animate-spin' : ''}`} />
                        Add Fittings &amp; Hoses to Catalogue
                      </button>
                      {canRunSystemSyncs && (
                        <button
                          type="button"
                          disabled={Boolean(progress)}
                          onClick={() => void handleSyncDefaultMiningStock()}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${progress ? 'animate-spin' : ''}`} />
                          Sync Mining Stock List
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    ref={stockFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleStockFileChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => stockFileRef.current?.click()}
                    className="w-full py-5 px-4 border border-dashed border-[#30394C] hover:border-blue-500/70 rounded-md bg-[#0E121A] text-center transition-colors cursor-pointer"
                  >
                    <Upload className="w-5 h-5 text-blue-400 mx-auto mb-2" />
                    <div className="text-sm font-medium text-slate-200">
                      {stockPreview
                        ? stockPreview.fileName
                        : 'Upload New Stock Workbook (.xlsx, .xls, .csv) for Preview'}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Preview inserted, updated, duplicate, review &amp; missing-info counts before committing
                    </div>
                  </button>

                  {progress && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                        <span>{progress.stage}</span>
                        <span>
                          {progress.processed} / {progress.total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#1C222E] rounded overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all"
                          style={{
                            width: `${Math.round(
                              (progress.processed / Math.max(1, progress.total)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {stockPreview && (
                    <div className="p-4 bg-[#12161F] border border-blue-900/50 rounded-md space-y-3">
                      <div className="text-sm font-semibold text-white">
                        Pre-Commit Import Preview · {stockPreview.fileName}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="p-2.5 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Records to Import</div>
                          <div className="text-lg font-bold font-mono text-emerald-300">
                            {stockPreview.toInsertCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Records to Update</div>
                          <div className="text-lg font-bold font-mono text-blue-300">
                            {stockPreview.toUpdateCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Duplicates Skipped</div>
                          <div className="text-lg font-bold font-mono text-slate-300">
                            {stockPreview.duplicateInFileCount + stockPreview.unchangedSkippedCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Requires Review</div>
                          <div className="text-lg font-bold font-mono text-amber-300">
                            {stockPreview.requiresReviewCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Missing Information</div>
                          <div className="text-lg font-bold font-mono text-orange-300">
                            {stockPreview.missingInfoCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-[#090B0F] border border-[#222834] rounded">
                          <div className="text-slate-400">Fast Movers Detected</div>
                          <div className="text-lg font-bold font-mono text-blue-400">
                            {stockPreview.fastMoversCount}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs text-slate-300">
                        {Object.entries(stockPreview.categoryBreakdown).map(([cat, count]) => (
                          <span
                            key={cat}
                            className="px-2 py-1 bg-[#090B0F] border border-[#222834] rounded font-mono"
                          >
                            {cat}: {count}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setStockPreview(null)}
                          className="px-3.5 py-2 text-sm text-slate-300 bg-[#181D28] border border-[#2A3242] rounded-md cursor-pointer"
                        >
                          Cancel Preview
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(progress) || stockPreview.previewItems.length === 0}
                          onClick={() => void handleCommitStockImport()}
                          className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                        >
                          Commit {stockPreview.previewItems.length.toLocaleString()} Changes
                        </button>
                      </div>
                    </div>
                  )}

                  {stockCommitResult && (
                    <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        Stock import committed: {stockCommitResult.importedCount} imported ·{' '}
                        {stockCommitResult.updatedCount} updated ·{' '}
                        {stockCommitResult.skippedDuplicateCount} duplicates/unchanged skipped ·{' '}
                        {stockCommitResult.linkedFittingsUpdated} linked fittings updated.
                      </span>
                    </div>
                  )}

                  {stockToCatalogueResult && (
                    <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        Added to Fittings Catalogue: {stockToCatalogueResult.hosesAdded} hoses &amp;{' '}
                        {stockToCatalogueResult.fittingsAdded} fittings/couplings/accessories inserted ·{' '}
                        {stockToCatalogueResult.linkedExisting} linked to existing records.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md text-xs text-slate-400">
                  Stock workbook uploads are restricted to Admin and Main Admin accounts. Standard users can download the price-free stock catalogue above.
                </div>
              )}
            </div>
          )}

          {modalTab === 'hazmat-prices' && canUploadCatalogue && canViewPrices && (
            <div className="space-y-5">
              {/* Export & Bulk Upload Hazmat Prices */}
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-medium text-white">Hazmat Price List</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Restricted to Admin and Main Admin accounts. Used when exporting decoded orders under Hazmat pricing.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => exportHazmatPriceTemplateCsv()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV Template
                    </button>
                    <button
                      type="button"
                      disabled={hazmatPrices.length === 0}
                      onClick={() => exportHazmatPricesToCsv(hazmatPrices)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                    <button
                      type="button"
                      disabled={hazmatPrices.length === 0}
                      onClick={() => exportHazmatPricesToExcel(hazmatPrices)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Excel
                    </button>
                  </div>
                </div>

                <input
                  ref={hazmatPriceFileRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleHazmatPriceSpreadsheetUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={Boolean(progress)}
                  onClick={() => hazmatPriceFileRef.current?.click()}
                  className="w-full py-4 px-4 border border-dashed border-[#30394C] hover:border-blue-500/70 rounded-md bg-[#0E121A] text-center transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 text-blue-400 mx-auto mb-1.5" />
                  <div className="text-sm font-medium text-slate-200">
                    Bulk Upload Hazmat Price List (.csv, .xlsx, .xls)
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Columns: Hazmat Code (required), Unit Price (required), Currency, UOM, Description, Notes
                  </div>
                </button>

                {progress && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                      <span>{progress.stage}</span>
                      <span>
                        {progress.processed} / {progress.total}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1C222E] rounded overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all"
                        style={{
                          width: `${Math.round((progress.processed / Math.max(1, progress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {hpSummary && (
                  <div className="flex items-start gap-2 p-2.5 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{hpSummary}</span>
                  </div>
                )}
              </div>

              {/* Add / Update Single Hazmat Price */}
              <form
                onSubmit={handleSaveSingleHazmatPrice}
                className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-white">
                    {hpEditingId ? 'Edit Hazmat Price Entry' : 'Add / Update Single Hazmat Price'}
                  </h4>
                  {hpEditingId && (
                    <button
                      type="button"
                      onClick={resetHazmatPriceForm}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">Hazmat / Supplier Code *</label>
                    <input
                      type="text"
                      list="hazmat-price-code-list"
                      required
                      value={hpCode}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHpCode(val);
                        if (!hpDescription) {
                          const match = hazmatCodeSuggestions.find(
                            (s) => s.code.toUpperCase() === val.trim().toUpperCase()
                          );
                          if (match?.desc) setHpDescription(match.desc);
                        }
                      }}
                      placeholder="e.g. R2AT16 or WC5205X04X02"
                      className="w-full px-3 py-2 bg-[#12161F] border border-[#262D3B] rounded text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                    <datalist id="hazmat-price-code-list">
                      {hazmatCodeSuggestions.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.desc}
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Unit Price *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={hpUnitPrice}
                      onChange={(e) => setHpUnitPrice(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-[#12161F] border border-[#262D3B] rounded text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Currency</label>
                      <select
                        value={hpCurrency}
                        onChange={(e) => setHpCurrency(e.target.value)}
                        className="w-full px-2 py-2 bg-[#12161F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        {!CURRENCY_OPTIONS.some((c) => c.code === hpCurrency) && hpCurrency && (
                          <option value={hpCurrency}>{hpCurrency}</option>
                        )}
                        {CURRENCY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">UOM</label>
                      <input
                        type="text"
                        maxLength={32}
                        value={hpUom}
                        onChange={(e) => setHpUom(e.target.value)}
                        className="w-full px-2.5 py-2 bg-[#12161F] border border-[#262D3B] rounded text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Description</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={hpDescription}
                      onChange={(e) => setHpDescription(e.target.value)}
                      placeholder="Optional item description"
                      className="w-full px-3 py-2 bg-[#12161F] border border-[#262D3B] rounded text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Notes</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={hpNotes}
                      onChange={(e) => setHpNotes(e.target.value)}
                      placeholder="Quote ref, supplier batch, etc."
                      className="w-full px-3 py-2 bg-[#12161F] border border-[#262D3B] rounded text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={hpSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {hpSaving ? 'Saving...' : hpEditingId ? 'Update Price' : 'Save Hazmat Price'}
                  </button>
                </div>
              </form>

              {/* Current Hazmat Prices Table */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-white">
                    Saved Hazmat Prices ({filteredHazmatPrices.length})
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={hpSearch}
                      onChange={(e) => setHpSearch(e.target.value)}
                      placeholder="Filter by code or description..."
                      className="w-full pl-8 pr-3 py-1.5 bg-[#090B0F] border border-[#262D3B] rounded text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {filteredHazmatPrices.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400 bg-[#090B0F] border border-[#222834] rounded-md">
                    {hazmatPrices.length === 0
                      ? 'No Hazmat prices entered yet. Add prices above or upload a CSV/Excel price sheet.'
                      : 'No Hazmat prices match your search.'}
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto overflow-x-auto border border-[#222834] rounded-md">
                    <table className="w-max min-w-full text-left text-xs">
                      <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834] sticky top-0">
                        <tr>
                          <th className="px-3 py-2">Hazmat Code</th>
                          <th className="px-3 py-2">Description</th>
                          <th className="px-3 py-2 text-right">Unit Price</th>
                          <th className="px-3 py-2">UOM</th>
                          <th className="px-3 py-2">Updated By</th>
                          <th className="px-3 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1D2330]">
                        {filteredHazmatPrices.slice(0, 200).map((p) => (
                          <tr key={p.id} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2 font-mono font-medium text-blue-300 whitespace-nowrap">
                              {p.hazmatCode}
                            </td>
                            <td className="px-3 py-2 text-slate-200 max-w-[240px] truncate">
                              {p.description || '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                              {p.currency} {p.unitPrice.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-400 whitespace-nowrap">
                              {p.uom || 'EA'}
                            </td>
                            <td className="px-3 py-2 text-slate-400 whitespace-nowrap">
                              {p.updatedBy}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setHpEditingId(p.id);
                                  setHpCode(p.hazmatCode);
                                  setHpUnitPrice(String(p.unitPrice));
                                  setHpCurrency(p.currency || 'USD');
                                  setHpUom(p.uom || 'EA');
                                  setHpDescription(p.description || '');
                                  setHpNotes(p.notes || '');
                                }}
                                className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer"
                                title="Edit price"
                              >
                                <Edit2 className="w-3.5 h-3.5 inline" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteHazmatPrice(p)}
                                className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                                title="Delete price"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {modalTab === 'history' && canUploadCatalogue && (
            <div className="space-y-3">
              {importHistory.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400 bg-[#090B0F] border border-[#222834] rounded-md">
                  No stock imports recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#222834] rounded-md">
                  <table className="w-max min-w-full text-left text-xs">
                    <thead className="bg-[#0B0E14] text-slate-400 border-b border-[#222834]">
                      <tr>
                        <th className="px-3 py-2.5">File Name</th>
                        <th className="px-3 py-2.5">Source</th>
                        <th className="px-3 py-2.5 text-right">Imported</th>
                        <th className="px-3 py-2.5 text-right">Updated</th>
                        <th className="px-3 py-2.5 text-right">Skipped</th>
                        <th className="px-3 py-2.5 text-right">Review</th>
                        <th className="px-3 py-2.5 text-right">Missing Info</th>
                        <th className="px-3 py-2.5 text-right">Fast Movers</th>
                        <th className="px-3 py-2.5">By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2330]">
                      {importHistory.map((h) => (
                        <tr key={h.id} className="hover:bg-white/[0.02]">
                          <td className="px-3 py-2.5 font-medium text-white">{h.fileName}</td>
                          <td className="px-3 py-2.5 font-mono text-slate-300">{h.sourceType}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-emerald-300">
                            {h.importedCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-blue-300">
                            {h.updatedCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-400">
                            {h.skippedDuplicateCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                            {h.requiresReviewCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-orange-300">
                            {h.missingInfoCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-blue-400">
                            {h.fastMoversDetected}
                          </td>
                          <td className="px-3 py-2.5 text-slate-400">{h.importedByEmail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {modalTab === 'fittings' && (
            <>
              {/* Export Section */}
              <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-medium text-white">Export Fittings Catalogue</h3>
                    <p className="text-sm text-slate-400">
                      Download all {catalogue.length.toLocaleString()} loaded fitting records.
                    </p>
                  </div>
                  <FileSpreadsheet className="w-5 h-5 text-slate-400" />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => exportFittingsToCsv(catalogue)}
                    disabled={catalogue.length === 0}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportFittingsToExcel(catalogue)}
                    disabled={catalogue.length === 0}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Export Excel (.xlsx)
                  </button>
                </div>
              </div>

              {/* Admin & Main Admin Bulk Import Section */}
              {canUploadCatalogue ? (
            <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-4">
              {/* Attached Softr Database & Hazmat PDF One-Click Sync (Main Admin only) */}
              {canRunSystemSyncs && (
              <div className="p-3.5 bg-[#0E131D] border border-blue-900/40 rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">
                    Attached Catalogue Bundles, Aeroquip &amp; Manuli Sync
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Fittings.csv (2,287) · Gates Adapters (2,025) · Hazmat STOCK (765) · Aeroquip PDF (1,269) · Manuli CSVs (4,587)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleRunAiHazmatAudit()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-50 text-emerald-200 border border-emerald-700/60 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    AI Audit &amp; Sync Hazmat
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleSyncJicCategory()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] disabled:opacity-50 text-blue-300 border border-blue-800/50 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync JIC Category
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleSyncGatesAdapters()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] disabled:opacity-50 text-blue-300 border border-blue-800/50 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync Gates Adapters
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleSyncHazmatPdf()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] disabled:opacity-50 text-blue-300 border border-blue-800/50 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync Hazmat STOCK Codes
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleSyncAeroquipCatalogue()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] disabled:opacity-50 text-sky-300 border border-sky-800/50 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync Aeroquip Catalogue
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleSyncManuliCatalogue()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] disabled:opacity-50 text-cyan-300 border border-cyan-800/50 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync Manuli Catalogue
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(progress)}
                    onClick={() => void handleSyncAttachedCsvs()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md whitespace-nowrap cursor-pointer"
                  >
                    {progress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Database className="w-3.5 h-3.5" />
                    )}
                    Import Attached CSVs
                  </button>
                </div>
              </div>
              )}

              {aiAuditSummary && (
                <div className="p-3.5 bg-emerald-950/30 border border-emerald-800/50 rounded-md space-y-2.5 text-sm text-emerald-100">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                      <div className="font-semibold text-white tabular-nums">
                        Hazmat AI Audit Complete · {aiAuditSummary.totalHazmatItems} Hazmat items verified
                      </div>
                      <div className="text-emerald-200/90 tabular-nums">
                        Already represented: <strong>{aiAuditSummary.alreadyInCatalogCount}</strong> ·
                        Missing items added: <strong>{aiAuditSummary.missingAddedCount}</strong> ·
                        Recategorized: <strong>{aiAuditSummary.recategorizedCount}</strong> ·
                        {aiAuditSummary.aiUsed
                          ? ` AI interpreted ${aiAuditSummary.aiClassifiedGroups} description groups`
                          : ' Deterministic description rules applied'}
                      </div>
                      {aiAuditSummary.aiWarning && (
                        <div className="text-xs text-amber-300">{aiAuditSummary.aiWarning}</div>
                      )}
                    </div>
                  </div>
                  {aiAuditSummary.changes.length > 0 && (
                    <div className="max-h-56 overflow-y-auto overflow-x-auto bg-[#090C12] border border-[#1E293B] rounded p-2.5 space-y-1.5">
                      {aiAuditSummary.changes.slice(0, 120).map((ch, idx) => (
                        <div
                          key={`${ch.code}-${idx}`}
                          className="flex flex-wrap items-baseline justify-between gap-2 text-xs border-b border-white/5 pb-1 last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <span
                              className={`inline-block font-mono font-semibold mr-1.5 ${
                                ch.action === 'ADDED' ? 'text-blue-300' : 'text-amber-300'
                              }`}
                            >
                              [{ch.action}]
                            </span>
                            <span className="font-mono text-white mr-1.5">{ch.code}</span>
                            <span className="text-slate-400">{ch.description}</span>
                          </div>
                          <div className="text-slate-300 whitespace-nowrap font-mono">
                            {ch.previousCategory ? `${ch.previousCategory} → ` : ''}
                            <span className="text-emerald-300">{ch.newCategory}</span>
                          </div>
                        </div>
                      ))}
                      {aiAuditSummary.changes.length > 120 && (
                        <div className="text-xs text-slate-400 pt-1">
                          Showing first 120 of {aiAuditSummary.changes.length} updates.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {aeroquipSyncSummary && (
                <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Aeroquip catalogue sync complete: {aeroquipSyncSummary.inserted} items inserted ·{' '}
                    {aeroquipSyncSummary.updatedExisting} existing records enriched ·{' '}
                    {aeroquipSyncSummary.skippedDuplicates} duplicates skipped ({aeroquipSyncSummary.totalCatalogItems} verified SKUs).
                  </span>
                </div>
              )}

              {manuliSyncSummary && (
                <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Manuli catalogue sync complete: {manuliSyncSummary.inserted} items inserted ·{' '}
                    {manuliSyncSummary.updatedExisting} existing records enriched ·{' '}
                    {manuliSyncSummary.skippedDuplicates} duplicates skipped ({manuliSyncSummary.hosesCount} hoses +{' '}
                    {manuliSyncSummary.fittingsCount} fittings/accessories).
                  </span>
                </div>
              )}

              {jicSyncSummary && (
                <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    JIC category sync complete: {jicSyncSummary.updatedToJic} fittings moved to JIC ·{' '}
                    {jicSyncSummary.updatedOtherCategories} misclassified adaptors corrected.
                  </span>
                </div>
              )}

              {gatesSyncSummary && (
                <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Gates Adapters sync complete: {gatesSyncSummary.updatedExisting} existing records updated ·{' '}
                    {gatesSyncSummary.insertedMissing} missing codes inserted.
                  </span>
                </div>
              )}

              {hazmatSyncSummary && (
                <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Hazmat STOCK sync complete: {hazmatSyncSummary.updatedExisting} existing fittings matched ·{' '}
                    {hazmatSyncSummary.insertedFromPdf} hoses & fittings added ·{' '}
                    {hazmatSyncSummary.hazmatStockCount} Hazmat stock references synced.
                  </span>
                </div>
              )}

              {attachedSummary && (
                <div className="flex items-start gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Database synced: {attachedSummary.fittingsSummary.inserted} fittings inserted ·{' '}
                    {attachedSummary.fittingsSummary.updated} updated ·{' '}
                    {attachedSummary.hazmatStockImported} Hazmat stock items ·{' '}
                    {attachedSummary.gatesRefsImported} Gates abbreviations.
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-[#1D2330]">
                <h3 className="text-sm font-medium text-white">Upload Another CSV / Excel File</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automatically maps Item code, Regular code, Category, Description, Size, Angle, Hose type, Gates code, Hazmat / Supplier code, and Notes.
                </p>
              </div>

              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-5 px-4 border border-dashed border-[#30394C] hover:border-blue-500/70 rounded-md bg-[#0E121A] text-center transition-colors cursor-pointer"
              >
                <Upload className="w-5 h-5 text-blue-400 mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-200">
                  {fileStats ? fileStats.fileName : 'Select CSV or Excel (.xlsx / .xls) file'}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Supports batch migration of 2,286 to 10,000+ fitting records
                </div>
              </button>

              {progress && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                    <span>{progress.stage}</span>
                    <span>{progress.processed} / {progress.total}</span>
                  </div>
                  <div className="h-1.5 w-full bg-[#1C222E] rounded overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{ width: `${Math.round((progress.processed / Math.max(1, progress.total)) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {fileStats && parsedRows && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 tabular-nums">
                    <span>Valid rows: <strong className="text-white">{parsedRows.length}</strong></span>
                    <span className="text-slate-600">·</span>
                    <span>Skipped blank rows: <strong className="text-slate-200">{fileStats.skippedInvalid}</strong></span>
                    <span className="text-slate-600">·</span>
                    <span>Detected headers: {fileStats.detectedColumns.length}</span>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="radio"
                        name="dupMode"
                        checked={duplicateMode === 'skip-duplicates'}
                        onChange={() => setDuplicateMode('skip-duplicates')}
                        className="accent-blue-600"
                      />
                      Skip existing records (preserve current records)
                    </label>
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="radio"
                        name="dupMode"
                        checked={duplicateMode === 'update-duplicates'}
                        onChange={() => setDuplicateMode('update-duplicates')}
                        className="accent-blue-600"
                      />
                      Update matching records with imported fields
                    </label>
                  </div>

                  {summary && (
                    <div className="flex items-center gap-2 p-3 bg-emerald-950/30 border border-emerald-800/50 rounded text-xs text-emerald-200 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        Import complete: {summary.inserted} inserted · {summary.updated} updated · {summary.skipped} skipped · {summary.errors} errors.
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(progress) || parsedRows.length === 0}
                    onClick={handleRunImport}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Import {parsedRows.length.toLocaleString()} records to Firestore
                  </button>
                </div>
              )}

              {canRunSystemSyncs && sampleCount > 0 && (
                <div className="flex items-center justify-between pt-3 border-t border-[#1D2330]">
                  <span className="text-xs text-amber-300">
                    {sampleCount} starter sample record(s) are currently in the catalogue.
                  </span>
                  <button
                    type="button"
                    disabled={clearingSamples}
                    onClick={handleClearSamples}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 bg-amber-950/30 border border-amber-800/50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {clearingSamples ? 'Removing...' : 'Clear sample records'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md text-xs text-slate-400">
              Bulk CSV/Excel importing is restricted to Admin and Main Admin accounts. Standard users can export the fittings catalogue above.
            </div>
          )}
            </>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-end px-4 sm:px-6 py-3 border-t border-[#222834] bg-[#12161F]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-sm font-medium text-slate-300 hover:text-white bg-[#181D28] hover:bg-[#202736] border border-[#2A3242] rounded-md transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
