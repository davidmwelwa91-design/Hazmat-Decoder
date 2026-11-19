import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FittingInput, FittingRecord, HazmatStockRecord } from '../types/fitting';
import {
  exportFittingsToCsv,
  exportFittingsToExcel,
  parseCatalogueSpreadsheet,
} from '../lib/spreadsheet';
import {
  AttachedDatabaseImportResult,
  bulkImportFittings,
  BulkImportSummary,
  clearSampleFittings,
  GatesAdaptersSyncResult,
  HazmatPdfSyncResult,
  importAttachedSoftrDatabase,
  JicCategorySyncResult,
  syncGatesAdaptersCatalog,
  syncHazmatPdfCatalog,
  syncJicCategoryCatalogue,
} from '../lib/firestoreService';

interface ImportExportModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  catalogue: FittingRecord[];
  hazmatStock: HazmatStockRecord[];
  sampleCount: number;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  isOpen,
  isAdmin,
  catalogue,
  hazmatStock,
  sampleCount,
  onClose,
  onCompleted,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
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
  const [clearingSamples, setClearingSamples] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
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
    setProgress({ stage: 'Starting attached CSV database import...', processed: 0, total: 1 });
    try {
      const res = await importAttachedSoftrDatabase(
        catalogue,
        hazmatStock,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('hazmat_pdf_synced_v1', '1');
        localStorage.setItem('gates_adapters_synced_v1', '1');
        localStorage.setItem('jic_category_synced_v1', '1');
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
    setProgress({ stage: 'Matching Hazmat Stock PDF codes...', processed: 0, total: 1 });
    try {
      const res = await syncHazmatPdfCatalog(
        catalogue,
        hazmatStock,
        (stage, processed, total) => setProgress({ stage, processed, total })
      );
      try {
        localStorage.setItem('hazmat_pdf_synced_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setHazmatSyncSummary(res);
      setProgress(null);
      await onCompleted();
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Hazmat PDF sync failed.');
    }
  };

  const handleSyncGatesAdapters = async () => {
    setError(null);
    setSummary(null);
    setAttachedSummary(null);
    setHazmatSyncSummary(null);
    setGatesSyncSummary(null);
    setJicSyncSummary(null);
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

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      <div className="w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222834]">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white">Catalogue Import & Export</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Import or export your Softr catalogue CSV/Excel files without losing data.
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

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {error && (
            <div className="flex items-start gap-2.5 p-3 bg-red-950/40 border border-red-800/60 rounded-md text-sm text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Export Section */}
          <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-white">Export Catalogue</h3>
                <p className="text-xs text-slate-400">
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
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded-md disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => exportFittingsToExcel(catalogue)}
                disabled={catalogue.length === 0}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#181D28] hover:bg-[#202736] text-slate-200 border border-[#2A3242] rounded-md disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel (.xlsx)
              </button>
            </div>
          </div>

          {/* Admin Bulk Import Section */}
          {isAdmin ? (
            <div className="p-4 bg-[#090B0F] border border-[#222834] rounded-md space-y-4">
              {/* Attached Softr Database & Hazmat PDF One-Click Sync */}
              <div className="p-3.5 bg-[#0E131D] border border-blue-900/40 rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-white">
                    Attached Softr CSV & Hazmat Stock PDF Bundle
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Fittings.csv (2,287) · Gates Adapters PDF (2,025) · Hazmat Stock (830+) · Gates 1.csv (209)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    Sync Hazmat PDF Codes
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
                    Hazmat PDF sync complete: {hazmatSyncSummary.updatedExisting} existing fittings matched ·{' '}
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
                  Automatically maps Jachris code, Regular code, Category, Description, Size, Angle, Hose type, Gates code, Hazmat / Supplier code, and Notes.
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

              {sampleCount > 0 && (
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
              Bulk CSV/Excel importing is restricted to Administrator accounts. Standard users can export the catalogue above.
            </div>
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
