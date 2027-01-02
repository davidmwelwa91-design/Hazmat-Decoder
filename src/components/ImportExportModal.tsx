import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DollarSign,
  Download,
  Edit2,
  FileSpreadsheet,
  History,
  Save,
  Search,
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
  bulkImportFittings,
  bulkImportHazmatPrices,
  BulkImportSummary,
  clearSampleFittings,
  commitStockImport,
  deleteHazmatPrice,
  fetchCatalogueSearchIndex,
  fetchStockItemsIndex,
  PostUploadSyncResult,
  StockToCatalogueSyncResult,
  syncCatalogueOnUpload,
  syncStockItemsToFittingsCatalogue,
  upsertHazmatPrice,
} from '../lib/firestoreService';
import { useModalFocusTrap } from './useModalFocusTrap';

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
  const dialogRef = useRef<HTMLDivElement | null>(null);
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
  const [postUploadSyncSummary, setPostUploadSyncSummary] = useState<PostUploadSyncResult | null>(null);
  const [clearingSamples, setClearingSamples] = useState(false);
  const [confirmClearSamples, setConfirmClearSamples] = useState(false);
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
    if (isOpen) {
      setConfirmClearSamples(false);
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

  useModalFocusTrap(isOpen, dialogRef, onClose);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSummary(null);
    setPostUploadSyncSummary(null);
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
    setPostUploadSyncSummary(null);
    setProgress({ stage: 'Importing to Cloud Firestore...', processed: 0, total: parsedRows.length });
    try {
      const res = await bulkImportFittings(
        parsedRows,
        duplicateMode,
        catalogue,
        (processed, total) => setProgress({ stage: 'Importing to Cloud Firestore...', processed, total })
      );
      setSummary(res);
      if (res.inserted > 0 || res.updated > 0) {
        const syncRes = await syncCatalogueOnUpload(hazmatStock, (stage, processed, total) =>
          setProgress({ stage, processed, total })
        );
        setPostUploadSyncSummary(syncRes);
      }
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    }
  };

  const handleClearSamples = async () => {
    setClearingSamples(true);
    setError(null);
    try {
      await clearSampleFittings();
      setConfirmClearSamples(false);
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
    setStockToCatalogueResult(null);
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
    setStockToCatalogueResult(null);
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
        (stage, processed, total) => setProgress({ stage, processed, total }),
        undefined,
        catalogue
      );
      setStockCommitResult(res);
      setStockPreview(null);
      if (res.importedCount > 0 || res.updatedCount > 0) {
        const [freshStockItems, freshCatalogue] = await Promise.all([
          fetchStockItemsIndex().catch(() => stockItems),
          fetchCatalogueSearchIndex().catch(() => catalogue),
        ]);
        const catRes = await syncStockItemsToFittingsCatalogue(
          freshStockItems,
          freshCatalogue,
          (stage, processed, total) => setProgress({ stage, processed, total }),
          fastMoverSettings
        );
        try {
          localStorage.setItem('hazmat_stock_file_v6', '1');
        } catch {
          // Ignore storage errors
        }
        setStockToCatalogueResult(catRes);
      }
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Stock import commit failed.');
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
      setError('Supplier / Client code is required.');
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
        `${hpEditingId ? 'Updated' : 'Saved'} client price for ${saved.hazmatCode}: ${saved.currency} ${saved.unitPrice.toFixed(2)}/${saved.uom || 'EA'}.`
      );
      resetHazmatPriceForm();
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save client price.');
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
          `No valid client price rows found in "${file.name}". Ensure columns include "Supplier / Client Code" (or "Hazmat Code") and "Unit Price".`
        );
        return;
      }
      setProgress({
        stage: `Importing ${parsed.items.length} client price(s) to Firestore...`,
        processed: 0,
        total: parsed.items.length,
      });
      const res = await bulkImportHazmatPrices(parsed.items, hazmatPrices, (processed, total) =>
        setProgress({
          stage: `Importing ${parsed.items.length} client price(s) to Firestore...`,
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
      setError(err instanceof Error ? err.message : 'Failed to import client price spreadsheet.');
    }
  };

  const handleDeleteHazmatPrice = async (rec: HazmatPriceRecord) => {
    setError(null);
    setHpSummary(null);
    try {
      await deleteHazmatPrice(rec.id);
      setHpSummary(`Removed client price for ${rec.hazmatCode}.`);
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete client price.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-export-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden bg-surface-1 border border-line rounded-xl focus:outline-none"
      >
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-line">
          <div className="min-w-0">
            <h2 id="import-export-title" className="text-xl font-display font-semibold text-text">
              Catalogue &amp; Stock Import / Export
            </h2>
            <p className="text-sm text-text-muted mt-0.5">
              {canUploadCatalogue
                ? 'Upload fittings or stock workbooks, review import history, and export catalogue reports. Catalog bundles sync automatically.'
                : 'Download fittings & stock reference sheets (pricing and Fast Movers excluded).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 text-text-muted hover:text-text rounded-md hover:bg-surface-2 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Import and export sections"
          className="shrink-0 px-4 sm:px-6 pt-3 flex items-center gap-2 border-b border-line overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modalTab === 'stock'}
            onClick={() => setModalTab('stock')}
            className={`min-h-[44px] sm:min-h-0 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              modalTab === 'stock'
                ? 'border-brand-600 dark:border-brand-400 text-text'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            {canViewFastMovers ? 'Stock Sheet & Fast Movers Export' : 'Stock Sheet Export'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modalTab === 'fittings'}
            onClick={() => setModalTab('fittings')}
            className={`min-h-[44px] sm:min-h-0 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              modalTab === 'fittings'
                ? 'border-brand-600 dark:border-brand-400 text-text'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            {canUploadCatalogue ? 'Fittings Catalogue Import / Export' : 'Fittings Catalogue Export'}
          </button>
          {canUploadCatalogue && canViewPrices && (
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'hazmat-prices'}
              onClick={() => setModalTab('hazmat-prices')}
              className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                modalTab === 'hazmat-prices'
                  ? 'border-brand-600 dark:border-brand-400 text-text'
                  : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              <DollarSign className="w-4 h-4" />
              Client Prices ({hazmatPrices.length})
            </button>
          )}
          {canUploadCatalogue && (
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'history'}
              onClick={() => setModalTab('history')}
              className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                modalTab === 'history'
                  ? 'border-brand-600 dark:border-brand-400 text-text'
                  : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              <History className="w-4 h-4" />
              Import History ({importHistory.length})
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {modalTab === 'stock' && (
            <div className="space-y-5">
              {/* Stock & Fast Movers Exports */}
              <div className="p-4 bg-surface-0 border border-line rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-medium text-text">
                      {canViewFastMovers
                        ? 'Export Stock Catalogue & Fast Movers'
                        : 'Export Stock Catalogue'}
                    </h3>
                    <p className="text-sm text-text-muted tabular-nums">
                      {stockItems.length.toLocaleString()} stock items loaded in Firestore.
                    </p>
                  </div>
                  <FileSpreadsheet className="w-5 h-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {canViewFastMovers && (
                    <>
                      <button
                        type="button"
                        disabled={stockItems.length === 0}
                        onClick={() => exportFastMoversToCsv(stockItems)}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800/50 rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <Download className="w-4 h-4" /> Fast Movers CSV
                      </button>
                      <button
                        type="button"
                        disabled={stockItems.length === 0}
                        onClick={() => exportFastMoversToExcel(stockItems)}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800/50 rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <Download className="w-4 h-4" /> Fast Movers Excel (.xlsx)
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={stockItems.length === 0}
                    onClick={() =>
                      exportStockCatalogueToCsv(stockItems, 'complete_stock_catalogue.csv', {
                        includePrices: canViewPrices,
                        includeFastMoverStatus: canViewFastMovers,
                      })
                    }
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-4 h-4" /> Complete Catalogue CSV
                  </button>
                  <button
                    type="button"
                    disabled={stockItems.length === 0}
                    onClick={() =>
                      exportStockCatalogueToExcel(
                        stockItems,
                        'complete_stock_catalogue.xlsx',
                        {
                          includePrices: canViewPrices,
                          includeFastMoverStatus: canViewFastMovers,
                        }
                      )
                    }
                    className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md disabled:opacity-40 cursor-pointer ${
                      stockPreview
                        ? 'bg-surface-2 hover:bg-line text-text border border-line'
                        : 'bg-brand-600 hover:bg-brand-700 text-white'
                    }`}
                  >
                    <Download className="w-4 h-4" /> Complete Catalogue (.xlsx)
                  </button>
                </div>
                {(!canViewPrices || !canViewFastMovers) && (
                  <p className="text-xs text-text-muted">
                    Item pricing and Fast Movers columns are omitted for Standard User accounts.
                  </p>
                )}
              </div>

              {canUploadCatalogue ? (
                <div className="p-4 bg-surface-0 border border-line rounded-md space-y-4">
                  <div>
                    <h3 className="text-sm font-medium text-text">Upload Stock Workbook</h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Eligible hydraulic fittings and hoses uploaded here are automatically matched and synced into the Fittings Catalogue.
                    </p>
                  </div>

                  <input
                    ref={stockFileRef}
                    id="stock-workbook-file"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleStockFileChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => stockFileRef.current?.click()}
                    className="w-full py-5 px-4 border border-dashed border-line hover:border-brand-600/70 dark:hover:border-brand-400/70 rounded-md bg-surface-2/60 text-center transition-colors cursor-pointer"
                  >
                    <Upload className="w-5 h-5 text-brand-600 dark:text-brand-400 mx-auto mb-2" />
                    <div className="text-sm font-medium text-text">
                      {stockPreview
                        ? stockPreview.fileName
                        : 'Upload New Stock Workbook (.xlsx, .xls, .csv) for Preview'}
                    </div>
                    <div className="text-xs text-text-muted mt-1">
                      Preview inserted, updated, duplicate, review &amp; missing-info counts before committing
                    </div>
                  </button>

                  {progress && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-text-muted tabular-nums">
                        <span>{progress.stage}</span>
                        <span>
                          {progress.processed} / {progress.total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-surface-2 rounded overflow-hidden">
                        <div
                          className="h-full bg-brand-600 transition-all"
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
                    <div className="p-4 bg-surface-1 border border-brand-200 dark:border-brand-800/60 rounded-md space-y-3">
                      <div className="text-sm font-semibold text-text">
                        Pre-Commit Import Preview · {stockPreview.fileName}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="p-2.5 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Records to Import</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                            {stockPreview.toInsertCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Records to Update</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-brand-700 dark:text-brand-300">
                            {stockPreview.toUpdateCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Duplicates Skipped</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-text">
                            {stockPreview.duplicateInFileCount + stockPreview.unchangedSkippedCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Requires Review</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                            {stockPreview.requiresReviewCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Missing Information</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {stockPreview.missingInfoCount}
                          </div>
                        </div>
                        <div className="p-2.5 bg-surface-0 border border-line rounded-md">
                          <div className="text-text-muted">Fast Movers Detected</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-brand-700 dark:text-brand-400">
                            {stockPreview.fastMoversCount}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs text-text">
                        {Object.entries(stockPreview.categoryBreakdown).map(([cat, count]) => (
                          <span
                            key={cat}
                            className="px-2 py-1 bg-surface-0 border border-line rounded-md font-mono tabular-nums"
                          >
                            {cat}: {count}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setStockPreview(null)}
                          className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-sm text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer"
                        >
                          Cancel Preview
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(progress) || stockPreview.previewItems.length === 0}
                          onClick={() => void handleCommitStockImport()}
                          className="min-h-[44px] sm:min-h-0 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
                        >
                          Commit {stockPreview.previewItems.length.toLocaleString()} Changes
                        </button>
                      </div>
                    </div>
                  )}

                  {stockCommitResult && (
                    <div className="flex items-start gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs text-emerald-800 dark:text-emerald-200 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Stock import committed: {stockCommitResult.importedCount} imported ·{' '}
                        {stockCommitResult.updatedCount} updated ·{' '}
                        {stockCommitResult.skippedDuplicateCount} duplicates/unchanged skipped ·{' '}
                        {stockCommitResult.linkedFittingsUpdated} linked fittings updated.
                      </span>
                    </div>
                  )}

                  {stockToCatalogueResult && (
                    <div className="flex items-start gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs text-emerald-800 dark:text-emerald-200 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Added to Fittings Catalogue: {stockToCatalogueResult.hosesAdded} hoses &amp;{' '}
                        {stockToCatalogueResult.fittingsAdded} fittings/couplings/accessories inserted ·{' '}
                        {stockToCatalogueResult.linkedExisting} linked to existing records ·{' '}
                        {stockToCatalogueResult.stockUpdated} stock classifications updated.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-surface-0 border border-line rounded-md text-xs text-text-muted">
                  Stock workbook uploads are restricted to Admin and Main Admin accounts. Standard users can download the price-free stock catalogue above.
                </div>
              )}
            </div>
          )}

          {modalTab === 'hazmat-prices' && canUploadCatalogue && canViewPrices && (
            <div className="space-y-5">
              {/* Export & Bulk Upload Hazmat Prices */}
              <div className="p-4 bg-surface-0 border border-line rounded-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-medium text-text">Client Price List (Hazmat)</h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Restricted to Admin and Main Admin accounts. Used when exporting decoded orders under Hazmat client pricing.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => exportHazmatPriceTemplateCsv()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV Template
                    </button>
                    <button
                      type="button"
                      disabled={hazmatPrices.length === 0}
                      onClick={() => exportHazmatPricesToCsv(hazmatPrices)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                    <button
                      type="button"
                      disabled={hazmatPrices.length === 0}
                      onClick={() => exportHazmatPricesToExcel(hazmatPrices)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Excel
                    </button>
                  </div>
                </div>

                <input
                  ref={hazmatPriceFileRef}
                  id="hazmat-price-file"
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleHazmatPriceSpreadsheetUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={Boolean(progress)}
                  onClick={() => hazmatPriceFileRef.current?.click()}
                  className="w-full py-4 px-4 border border-dashed border-line hover:border-brand-600/70 dark:hover:border-brand-400/70 rounded-md bg-surface-2/60 text-center transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 text-brand-600 dark:text-brand-400 mx-auto mb-1.5" />
                  <div className="text-sm font-medium text-text">
                    Bulk Upload Client Price List (.csv, .xlsx, .xls)
                  </div>
                  <div className="text-xs text-text-muted mt-0.5">
                    Columns: Supplier / Client Code (required), Unit Price (required), Currency, UOM, Description, Notes
                  </div>
                </button>

                {progress && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-text-muted tabular-nums">
                      <span>{progress.stage}</span>
                      <span>
                        {progress.processed} / {progress.total}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-surface-2 rounded overflow-hidden">
                      <div
                        className="h-full bg-brand-600 transition-all"
                        style={{
                          width: `${Math.round((progress.processed / Math.max(1, progress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {hpSummary && (
                  <div className="flex items-start gap-2 p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{hpSummary}</span>
                  </div>
                )}
              </div>

              {/* Add / Update Single Hazmat Price */}
              <form
                onSubmit={handleSaveSingleHazmatPrice}
                className="p-4 bg-surface-0 border border-line rounded-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-text">
                    {hpEditingId ? 'Edit Client Price Entry' : 'Add / Update Single Client Price'}
                  </h4>
                  {hpEditingId && (
                    <button
                      type="button"
                      onClick={resetHazmatPriceForm}
                      className="text-xs text-text-muted hover:text-text cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="hp-code" className="block text-xs text-text-muted mb-1">
                      Supplier / Client Code *
                    </label>
                    <input
                      id="hp-code"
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
                      className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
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
                    <label htmlFor="hp-unit-price" className="block text-xs text-text-muted mb-1">
                      Unit Price *
                    </label>
                    <input
                      id="hp-unit-price"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={hpUnitPrice}
                      onChange={(e) => setHpUnitPrice(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400 tabular-nums"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="hp-currency" className="block text-xs text-text-muted mb-1">
                        Currency
                      </label>
                      <select
                        id="hp-currency"
                        value={hpCurrency}
                        onChange={(e) => setHpCurrency(e.target.value)}
                        className="w-full px-2 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400 cursor-pointer"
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
                      <label htmlFor="hp-uom" className="block text-xs text-text-muted mb-1">
                        UOM
                      </label>
                      <input
                        id="hp-uom"
                        type="text"
                        maxLength={32}
                        value={hpUom}
                        onChange={(e) => setHpUom(e.target.value)}
                        className="w-full px-2.5 py-2 bg-surface-2 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="hp-description" className="block text-xs text-text-muted mb-1">
                      Description
                    </label>
                    <input
                      id="hp-description"
                      type="text"
                      maxLength={500}
                      value={hpDescription}
                      onChange={(e) => setHpDescription(e.target.value)}
                      placeholder="Optional item description"
                      className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="hp-notes" className="block text-xs text-text-muted mb-1">
                      Notes
                    </label>
                    <input
                      id="hp-notes"
                      type="text"
                      maxLength={500}
                      value={hpNotes}
                      onChange={(e) => setHpNotes(e.target.value)}
                      placeholder="Quote ref, supplier batch, etc."
                      className="w-full px-3 py-2 bg-surface-2 border border-line rounded-md text-sm text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={hpSaving}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {hpSaving ? 'Saving...' : hpEditingId ? 'Update Price' : 'Save Price'}
                  </button>
                </div>
              </form>

              {/* Current Client Prices Table */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-text">
                    Saved Client Prices ({filteredHazmatPrices.length})
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <label htmlFor="hp-search" className="text-xs text-text-muted shrink-0">
                      Filter
                    </label>
                    <div className="relative flex-1 sm:w-64">
                      <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="hp-search"
                        type="text"
                        value={hpSearch}
                        onChange={(e) => setHpSearch(e.target.value)}
                        placeholder="Code or description..."
                        className="w-full pl-8 pr-3 py-1.5 bg-surface-2 border border-line rounded-md text-xs text-text placeholder:text-text-muted/70 focus:outline-none focus:border-brand-400"
                      />
                    </div>
                  </div>
                </div>

                {filteredHazmatPrices.length === 0 ? (
                  <div className="p-5 text-center text-xs text-text-muted bg-surface-0 border border-line rounded-md">
                    {hazmatPrices.length === 0
                      ? 'No client prices entered yet. Add prices above or upload a CSV/Excel price sheet.'
                      : 'No client prices match your search.'}
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto overflow-x-auto border border-line rounded-md">
                    <table className="w-max min-w-full text-left text-xs">
                      <thead className="bg-surface-2 text-text-muted border-b border-line sticky top-0 z-10">
                        <tr>
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Description</th>
                          <th className="px-3 py-2 text-right">Unit Price</th>
                          <th className="px-3 py-2">UOM</th>
                          <th className="px-3 py-2">Updated By</th>
                          <th className="px-3 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {filteredHazmatPrices.slice(0, 200).map((p) => (
                          <tr key={p.id} className="hover:bg-surface-2/60">
                            <td className="px-3 py-2 font-mono font-medium text-brand-700 dark:text-brand-300 whitespace-nowrap">
                              {p.hazmatCode}
                            </td>
                            <td className="px-3 py-2 text-text max-w-[240px] truncate">
                              {p.description || '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                              {p.currency} {p.unitPrice.toFixed(2)}
                            </td>
                            <td className="px-3 py-2 font-mono text-text-muted whitespace-nowrap">
                              {p.uom || 'EA'}
                            </td>
                            <td className="px-3 py-2 text-text-muted whitespace-nowrap">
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
                                className="p-1.5 text-text-muted hover:text-brand-600 dark:hover:text-brand-400 rounded cursor-pointer"
                                title="Edit price"
                                aria-label={`Edit price for ${p.hazmatCode}`}
                              >
                                <Edit2 className="w-3.5 h-3.5 inline" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteHazmatPrice(p)}
                                className="p-1.5 text-red-600 dark:text-red-400/80 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                                title="Delete price"
                                aria-label={`Delete price for ${p.hazmatCode}`}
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
                <div className="p-6 text-center text-sm text-text-muted bg-surface-0 border border-line rounded-md">
                  No stock imports recorded yet.
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto overflow-x-auto border border-line rounded-md">
                  <table className="w-max min-w-full text-left text-xs">
                    <thead className="bg-surface-2 text-text-muted border-b border-line sticky top-0 z-10">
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
                    <tbody className="divide-y divide-line">
                      {importHistory.map((h) => (
                        <tr key={h.id} className="hover:bg-surface-2/60">
                          <td className="px-3 py-2.5 font-medium text-text">{h.fileName}</td>
                          <td className="px-3 py-2.5 font-mono text-text">{h.sourceType}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                            {h.importedCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-brand-700 dark:text-brand-300">
                            {h.updatedCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-muted">
                            {h.skippedDuplicateCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                            {h.requiresReviewCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {h.missingInfoCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-brand-700 dark:text-brand-400">
                            {h.fastMoversDetected}
                          </td>
                          <td className="px-3 py-2.5 text-text-muted">{h.importedByEmail}</td>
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
              <div className="p-4 bg-surface-0 border border-line rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-medium text-text">Export Fittings Catalogue</h3>
                    <p className="text-sm text-text-muted tabular-nums">
                      Download all {catalogue.length.toLocaleString()} loaded fitting records.
                    </p>
                  </div>
                  <FileSpreadsheet className="w-5 h-5 text-text-muted" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => exportFittingsToCsv(catalogue)}
                    disabled={catalogue.length === 0}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-surface-2 hover:bg-line text-text border border-line rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportFittingsToExcel(catalogue)}
                    disabled={catalogue.length === 0}
                    className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md disabled:opacity-50 cursor-pointer ${
                      parsedRows
                        ? 'bg-surface-2 hover:bg-line text-text border border-line'
                        : 'bg-brand-600 hover:bg-brand-700 text-white'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                    Export Excel (.xlsx)
                  </button>
                </div>
              </div>

              {/* Admin & Main Admin Bulk Import Section */}
              {canUploadCatalogue ? (
                <div className="p-4 bg-surface-0 border border-line rounded-md space-y-4">
                  <div>
                    <h3 className="text-sm font-medium text-text">Upload Fittings CSV / Excel File</h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Automatically maps codes and syncs newly uploaded fittings with stock cross-references, JIC categories, and brand equivalents.
                    </p>
                  </div>

                  <input
                    ref={fileRef}
                    id="fittings-catalogue-file"
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full py-5 px-4 border border-dashed border-line hover:border-brand-600/70 dark:hover:border-brand-400/70 rounded-md bg-surface-2/60 text-center transition-colors cursor-pointer"
                  >
                    <Upload className="w-5 h-5 text-brand-600 dark:text-brand-400 mx-auto mb-2" />
                    <div className="text-sm font-medium text-text">
                      {fileStats ? fileStats.fileName : 'Select CSV or Excel (.xlsx / .xls) file'}
                    </div>
                    <div className="text-xs text-text-muted mt-1">
                      Supports batch migration of 2,286 to 10,000+ fitting records
                    </div>
                  </button>

                  {progress && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-text-muted tabular-nums">
                        <span>{progress.stage}</span>
                        <span>
                          {progress.processed} / {progress.total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-surface-2 rounded overflow-hidden">
                        <div
                          className="h-full bg-brand-600 transition-all"
                          style={{
                            width: `${Math.round((progress.processed / Math.max(1, progress.total)) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {fileStats && parsedRows && (
                    <div className="space-y-3 pt-2">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text tabular-nums">
                        <span>
                          Valid rows: <strong className="text-text">{parsedRows.length}</strong>
                        </span>
                        <span className="text-text-muted">·</span>
                        <span>
                          Skipped blank rows: <strong className="text-text">{fileStats.skippedInvalid}</strong>
                        </span>
                        <span className="text-text-muted">·</span>
                        <span>Detected headers: {fileStats.detectedColumns.length}</span>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs">
                        <label className="flex items-center gap-2 text-text cursor-pointer">
                          <input
                            type="radio"
                            name="dupMode"
                            checked={duplicateMode === 'skip-duplicates'}
                            onChange={() => setDuplicateMode('skip-duplicates')}
                            className="accent-brand-600"
                          />
                          Skip existing records (preserve current records)
                        </label>
                        <label className="flex items-center gap-2 text-text cursor-pointer">
                          <input
                            type="radio"
                            name="dupMode"
                            checked={duplicateMode === 'update-duplicates'}
                            onChange={() => setDuplicateMode('update-duplicates')}
                            className="accent-brand-600"
                          />
                          Update matching records with imported fields
                        </label>
                      </div>

                      {summary && (
                        <div className="flex items-start gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md text-xs text-emerald-800 dark:text-emerald-200 tabular-nums">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <div className="space-y-0.5">
                            <div>
                              Import complete: {summary.inserted} inserted · {summary.updated} updated · {summary.skipped} skipped · {summary.errors} errors.
                            </div>
                            {postUploadSyncSummary && (
                              <div className="text-emerald-700 dark:text-emerald-300/90">
                                Auto-sync applied: {postUploadSyncSummary.hazmatUpdated} stock cross-ref matches · {postUploadSyncSummary.jicFixed} category updates · {postUploadSyncSummary.crossRefsEnriched} cross-references enriched.
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={Boolean(progress) || parsedRows.length === 0}
                        onClick={handleRunImport}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-md cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        Import {parsedRows.length.toLocaleString()} records to Firestore
                      </button>
                    </div>
                  )}

                  {canRunSystemSyncs && sampleCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-2 border-t border-line">
                      <span className="text-xs text-amber-700 dark:text-amber-300 tabular-nums">
                        {sampleCount} starter sample record(s) are currently in the catalogue.
                      </span>
                      {confirmClearSamples ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={clearingSamples}
                            onClick={() => void handleClearSamples()}
                            className="px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-md cursor-pointer"
                          >
                            {clearingSamples ? 'Removing...' : 'Confirm remove samples'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearSamples(false)}
                            className="px-2.5 py-1.5 text-xs text-text-muted hover:text-text cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearSamples(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Clear sample records
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-surface-0 border border-line rounded-md text-xs text-text-muted">
                  Bulk CSV/Excel importing is restricted to Admin and Main Admin accounts. Standard users can export the fittings catalogue above.
                </div>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-end px-4 sm:px-6 py-3 border-t border-line bg-surface-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-0 px-4 py-1.5 text-sm font-medium text-text bg-surface-2 hover:bg-line border border-line rounded-md transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
