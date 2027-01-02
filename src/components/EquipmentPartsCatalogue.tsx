import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  Loader2,
  PackageCheck,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EquipmentPartInput,
  EquipmentPartLookupMatch,
  EquipmentPartRecord,
} from '../types/equipmentPart';
import { QuoteLineItem } from '../types/quote';
import { BinLabelItem } from '../lib/barcode';
import { findAftermarketCrossRefs } from '../data/aftermarketFilterCrossRefs';
import {
  EQUIPMENT_SYSTEM_GROUPS,
  lookupEquipmentParts,
  parseEquipmentPartsCsv,
} from '../lib/equipmentPartExtractor';
import {
  EQUIPMENT_SERVICE_KITS,
  findServiceKitSpecForPart,
  resolveServiceKitItems,
  SERVICE_KIT_CATEGORY_ORDER,
  ServiceIntervalHours,
  ServiceKitCategory,
} from '../data/equipmentServiceKits';
import { ScrollableContainer } from './ScrollableContainer';

interface EquipmentPartsCatalogueProps {
  parts: EquipmentPartRecord[];
  defaultPageSize: number;
  isAdmin: boolean;
  isLocalReferenceMode?: boolean;
  loading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onAddPart: (defaults?: { equipmentMake?: string; equipmentModel?: string }) => void;
  onViewPart: (record: EquipmentPartRecord) => void;
  onEditPart: (record: EquipmentPartRecord) => void;
  onDeletePart: (record: EquipmentPartRecord) => Promise<void>;
  onBulkImportParts: (inputs: EquipmentPartInput[]) => Promise<{
    inserted: number;
    updated: number;
    skipped: number;
  }>;
  onSyncDefaultKomatsu?: () => Promise<void>;
  externalSearchQuery?: string | null;
  onClearExternalSearch?: () => void;
  onAddToQuote?: (items: Array<Omit<QuoteLineItem, 'id'>>) => void;
  onPrintLabels?: (items: BinLabelItem[]) => void;
  onOpenBarcodeScan?: () => void;
}

type SortField = 'itemCode' | 'partNumber' | 'description' | 'systemGroup' | 'brand';
type ViewTab = 'lookup' | 'service-kits';

const SERVICE_INTERVALS: ServiceIntervalHours[] = [250, 500, 1000, 2000];

function escapeCsvCell(value: string): string {
  const s = value ?? '';
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const EquipmentPartsCatalogue: React.FC<EquipmentPartsCatalogueProps> = ({
  parts,
  defaultPageSize,
  isAdmin,
  isLocalReferenceMode = false,
  loading = false,
  errorMessage = null,
  onRetry,
  onAddPart,
  onViewPart,
  onEditPart,
  onDeletePart,
  onBulkImportParts,
  onSyncDefaultKomatsu,
  externalSearchQuery,
  onClearExternalSearch,
  onAddToQuote,
  onPrintLabels,
  onOpenBarcodeScan,
}) => {
  const [activeView, setActiveView] = useState<ViewTab>('lookup');

  // Parts Lookup state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMachineKey, setSelectedMachineKey] = useState('ALL');
  const [selectedSeries, setSelectedSeries] = useState('ALL');
  const [selectedSystemGroup, setSelectedSystemGroup] = useState('ALL');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [sortField, setSortField] = useState<SortField>('itemCode');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize || 25);

  // Service Kits state
  const [kitSeries, setKitSeries] = useState<string>('WA500-6');
  const [kitInterval, setKitInterval] = useState<ServiceIntervalHours>(500);
  const [kitCategoryFilter, setKitCategoryFilter] = useState<'ALL' | ServiceKitCategory>('ALL');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncingSeed, setSyncingSeed] = useState(false);

  // CSV Import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPanelOpen, setImportPanelOpen] = useState(false);
  const [importMake, setImportMake] = useState('KOMATSU');
  const [importModel, setImportModel] = useState('WA500');
  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    items: EquipmentPartInput[];
    skippedRows: number;
  } | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const [importResultMsg, setImportResultMsg] = useState<string | null>(null);
  const [importErrorMsg, setImportErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPageSize(defaultPageSize || 25);
  }, [defaultPageSize]);

  useEffect(() => {
    if (externalSearchQuery && externalSearchQuery.trim()) {
      setActiveView('lookup');
      setSelectedMachineKey('ALL');
      setSelectedSeries('ALL');
      setSelectedSystemGroup('ALL');
      setSelectedBrand('ALL');
      setSearchQuery(externalSearchQuery.trim());
      onClearExternalSearch?.();
    }
  }, [externalSearchQuery, onClearExternalSearch]);

  // Distinct machine models (e.g. "KOMATSU|WA500")
  const machineOptions = useMemo(() => {
    const counts = new Map<string, { make: string; model: string; count: number }>();
    for (const p of parts) {
      const make = (p.equipmentMake || 'KOMATSU').toUpperCase();
      const model = (p.equipmentModel || 'WA500').toUpperCase();
      const key = `${make}|${model}`;
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { make, model, count: 1 });
    }
    return Array.from(counts.entries()).map(([key, val]) => ({
      key,
      ...val,
      label: `${val.make} ${val.model}${val.make === 'KOMATSU' && val.model === 'WA500' ? ' Front End Loader' : ''}`,
    }));
  }, [parts]);

  const machineScopedParts = useMemo(() => {
    if (selectedMachineKey === 'ALL') return parts;
    return parts.filter(
      (p) => `${p.equipmentMake.toUpperCase()}|${p.equipmentModel.toUpperCase()}` === selectedMachineKey,
    );
  }, [parts, selectedMachineKey]);

  const seriesOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of machineScopedParts) {
      const s = p.machineSeries || p.equipmentModel;
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [machineScopedParts]);

  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of machineScopedParts) {
      if (p.brand && p.brand !== 'Unspecified') set.add(p.brand);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [machineScopedParts]);

  const systemGroupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of machineScopedParts) {
      counts.set(p.systemGroup, (counts.get(p.systemGroup) || 0) + 1);
    }
    return counts;
  }, [machineScopedParts]);

  const lookupResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return null;
    return lookupEquipmentParts(machineScopedParts, trimmed);
  }, [machineScopedParts, searchQuery]);

  const exactTopMatch: EquipmentPartLookupMatch | null = useMemo(() => {
    if (!lookupResults || lookupResults.length === 0) return null;
    const top = lookupResults[0];
    if (
      top.matchKind === 'EXACT_PART_NUMBER' ||
      top.matchKind === 'EXACT_ALTERNATE_PN' ||
      top.matchKind === 'EXACT_ITEM_CODE' ||
      top.matchKind === 'AFTERMARKET_CROSS_REF' ||
      top.matchKind === 'NORMALIZED_CODE'
    ) {
      return top;
    }
    return null;
  }, [lookupResults]);

  const filteredParts = useMemo(() => {
    const baseList = lookupResults
      ? lookupResults.map((m) => m.part)
      : machineScopedParts;

    const filtered = baseList.filter((p) => {
      if (selectedSeries !== 'ALL' && (p.machineSeries || p.equipmentModel) !== selectedSeries) {
        return false;
      }
      if (selectedSystemGroup !== 'ALL' && p.systemGroup !== selectedSystemGroup) {
        return false;
      }
      if (selectedBrand !== 'ALL' && p.brand !== selectedBrand) {
        return false;
      }
      return true;
    });

    if (lookupResults) {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      const av = (a[sortField] || '').toString().toUpperCase();
      const bv = (b[sortField] || '').toString().toUpperCase();
      const cmp = av.localeCompare(bv, undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    lookupResults,
    machineScopedParts,
    selectedSeries,
    selectedSystemGroup,
    selectedBrand,
    sortField,
    sortDir,
  ]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, selectedMachineKey, selectedSeries, selectedSystemGroup, selectedBrand, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredParts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredParts.slice(start, start + pageSize);
  }, [filteredParts, safePage, pageSize]);

  const kitMachineOptions = useMemo(() => {
    const seen = new Map<string, { series: string; label: string; intervals: ServiceIntervalHours[] }>();
    for (const k of EQUIPMENT_SERVICE_KITS) {
      const existing = seen.get(k.series);
      if (existing) {
        if (!existing.intervals.includes(k.intervalHours)) {
          existing.intervals.push(k.intervalHours);
        }
      } else {
        const displayLabel =
          k.series === 'WA500-6'
            ? 'Komatsu WA500-6 / 6R'
            : k.series === 'WA500-3'
              ? 'Komatsu WA500-3'
              : `${k.equipmentMake} ${k.series}`;
        seen.set(k.series, { series: k.series, label: displayLabel, intervals: [k.intervalHours] });
      }
    }
    return Array.from(seen.values());
  }, []);

  const availableKitIntervals = useMemo(() => {
    const opt = kitMachineOptions.find((m) => m.series === kitSeries);
    return opt ? opt.intervals : SERVICE_INTERVALS;
  }, [kitMachineOptions, kitSeries]);

  // Active Service Kit & Categorized Items
  const activeKit = useMemo(
    () =>
      EQUIPMENT_SERVICE_KITS.find(
        (k) => k.series === kitSeries && k.intervalHours === kitInterval,
      ) ??
      EQUIPMENT_SERVICE_KITS.find((k) => k.series === kitSeries) ??
      EQUIPMENT_SERVICE_KITS[0],
    [kitSeries, kitInterval],
  );

  const resolvedKitItems = useMemo(
    () => resolveServiceKitItems(activeKit, parts),
    [activeKit, parts],
  );

  const kitCategoryCounts = useMemo(() => {
    const map = new Map<ServiceKitCategory, number>();
    for (const item of resolvedKitItems) {
      map.set(item.category, (map.get(item.category) || 0) + 1);
    }
    return map;
  }, [resolvedKitItems]);

  const groupedKitCategories = useMemo(() => {
    const categories =
      kitCategoryFilter === 'ALL' ? SERVICE_KIT_CATEGORY_ORDER : [kitCategoryFilter];
    return categories
      .map((category) => ({
        category,
        items: resolvedKitItems.filter((item) => item.category === category),
      }))
      .filter((group) => group.items.length > 0);
  }, [resolvedKitItems, kitCategoryFilter]);

  const kitTotalPieces = useMemo(
    () => resolvedKitItems.reduce((sum, item) => sum + item.qty, 0),
    [resolvedKitItems],
  );

  const kitBomText = useMemo(() => {
    const lines = [
      `${activeKit.equipmentMake} ${activeKit.series} — ${activeKit.intervalHours} Hour Service Kit (ERP Kit Code: ${activeKit.kitItemCode})`,
      ...resolvedKitItems.map(
        (item) =>
          `[${item.category}] ${item.qty}x ${item.name} | OEM P/N: ${item.partNumber}${
            item.alternatePartNumbers?.length
              ? ` (Alt: ${item.alternatePartNumbers.join(', ')})`
              : ''
          }${item.matchedPart ? ` | ERP: ${item.matchedPart.itemCode}` : ''}`,
      ),
    ];
    return lines.join('\n');
  }, [activeKit, resolvedKitItems]);

  const handleCopyValue = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Clipboard ignored
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handleCsvFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErrorMsg(null);
    setImportResultMsg(null);
    try {
      const text = await file.text();
      const parsed = parseEquipmentPartsCsv(text, {
        equipmentMake: importMake,
        equipmentModel: importModel,
      });
      if (parsed.items.length === 0) {
        setImportErrorMsg(
          'No valid equipment part rows found in CSV. Ensure columns include Item Code and Full Description (or Part Number).',
        );
        setImportPreview(null);
      } else {
        setImportPreview({
          fileName: file.name,
          items: parsed.items,
          skippedRows: parsed.skippedRows,
        });
      }
    } catch (err) {
      setImportErrorMsg(err instanceof Error ? err.message : 'Unable to read CSV file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmCsvImport = async () => {
    if (!importPreview || importPreview.items.length === 0) return;
    setImportingCsv(true);
    setImportErrorMsg(null);
    setImportResultMsg(null);
    try {
      const res = await onBulkImportParts(importPreview.items);
      setImportResultMsg(
        `Imported ${res.inserted} new parts, updated ${res.updated}, skipped ${res.skipped} unchanged.`,
      );
      setImportPreview(null);
    } catch (err) {
      setImportErrorMsg(err instanceof Error ? err.message : 'Failed to import equipment parts.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExportPartsCsv = () => {
    const headers = [
      'Item Code',
      'Part Number',
      'Alternate Part Numbers',
      'Description',
      'Full Description',
      'Equipment Make',
      'Equipment Model',
      'Machine Series',
      'System Group',
      'Brand',
      'Notes',
    ];
    const rows = filteredParts.map((p) =>
      [
        p.itemCode,
        p.partNumber,
        (p.alternatePartNumbers || []).join('; '),
        p.description,
        p.fullDescription,
        p.equipmentMake,
        p.equipmentModel,
        p.machineSeries,
        p.systemGroup,
        p.brand,
        p.notes,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equipment_parts_${selectedMachineKey === 'ALL' ? 'all' : selectedMachineKey.replace('|', '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportKitCsv = () => {
    const headers = [
      'Machine Series',
      'Service Interval',
      'Kit Item Code',
      'Category',
      'Item Name',
      'Qty',
      'OEM Part Number',
      'Alternate Part Numbers',
      'Registered ERP Item Code',
      'Notes',
    ];
    const rows = resolvedKitItems.map((item) =>
      [
        activeKit.series,
        `${activeKit.intervalHours} HR`,
        activeKit.kitItemCode,
        item.category,
        item.name,
        String(item.qty),
        item.partNumber,
        (item.alternatePartNumbers || []).join('; '),
        item.matchedPart?.itemCode || '',
        item.notes || '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeKit.equipmentMake}_${activeKit.series}_${activeKit.intervalHours}HR_service_kit.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeFiltersCount =
    (selectedSeries !== 'ALL' ? 1 : 0) +
    (selectedSystemGroup !== 'ALL' ? 1 : 0) +
    (selectedBrand !== 'ALL' ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSeries('ALL');
    setSelectedSystemGroup('ALL');
    setSelectedBrand('ALL');
  };

  const openKitBreakdown = (series: string, interval: ServiceIntervalHours) => {
    setKitSeries(series);
    setKitInterval(interval);
    setKitCategoryFilter('ALL');
    setActiveView('service-kits');
  };

  return (
    <div className="space-y-4">
      {/* Clean Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-text tracking-tight">
            Equipment Parts &amp; Service Kits
          </h1>
          <p className="text-sm text-text-muted mt-0.5">
            Verify exact OEM part numbers, ERP item codes, and service interval kits by machine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && onSyncDefaultKomatsu && isLocalReferenceMode && (
            <button
              type="button"
              disabled={syncingSeed}
              onClick={() => {
                setSyncingSeed(true);
                void onSyncDefaultKomatsu().finally(() => setSyncingSeed(false));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium bg-amber-100 dark:bg-amber-600/20 hover:bg-amber-200 dark:hover:bg-amber-600/30 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-600/50 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {syncingSeed ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Sync Cloud</span>
            </button>
          )}
          <button
            type="button"
            onClick={activeView === 'service-kits' ? handleExportKitCsv : handleExportPartsCsv}
            disabled={activeView === 'lookup' && filteredParts.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-text-muted hover:text-text bg-surface-1 hover:bg-surface-2 border border-line rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{activeView === 'service-kits' ? 'Export Kit CSV' : 'Export CSV'}</span>
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportPanelOpen((v) => !v);
                  setImportErrorMsg(null);
                  setImportResultMsg(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-text-muted hover:text-text bg-surface-1 hover:bg-surface-2 border border-line rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const [make, model] =
                    selectedMachineKey !== 'ALL'
                      ? selectedMachineKey.split('|')
                      : ['KOMATSU', 'WA500'];
                  onAddPart({ equipmentMake: make, equipmentModel: model });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Part</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Collapsible CSV Import Panel */}
      {isAdmin && importPanelOpen && (
        <div className="p-4 bg-surface-1 border border-line rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-text">Import Machine Parts CSV</h2>
              <p className="text-xs text-text-muted mt-0.5">
                Extracts item code, clean description, and OEM part numbers automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportPanelOpen(false)}
              className="p-1 text-text-muted hover:text-text cursor-pointer"
              aria-label="Close import panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">Make</label>
              <input
                type="text"
                value={importMake}
                onChange={(e) => setImportMake(e.target.value)}
                placeholder="e.g. KOMATSU"
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">Model</label>
              <input
                type="text"
                value={importModel}
                onChange={(e) => setImportModel(e.target.value)}
                placeholder="e.g. WA500"
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFileSelected(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-surface-2 hover:bg-line border border-line rounded-md text-sm font-medium text-text cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Choose CSV File</span>
              </button>
            </div>
          </div>

          {importErrorMsg && (
            <div className="p-2.5 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 rounded text-xs text-red-800 dark:text-red-200">
              {importErrorMsg}
            </div>
          )}
          {importResultMsg && (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 rounded text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{importResultMsg}</span>
            </div>
          )}

          {importPreview && (
            <div className="p-3 bg-surface-0 border border-line rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-text-muted space-y-0.5">
                <div className="text-sm font-medium text-text">
                  Ready to import{' '}
                  <span className="font-mono text-brand-700 dark:text-brand-400 tabular-nums">
                    {importPreview.items.length}
                  </span>{' '}
                  items from <span className="font-mono">{importPreview.fileName}</span>
                </div>
                <div>
                  {importMake.toUpperCase()} {importModel.toUpperCase()} · Skipped rows:{' '}
                  {importPreview.skippedRows}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="px-3 py-1.5 text-xs font-medium text-text-muted hover:text-text bg-surface-2 border border-line rounded cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={importingCsv}
                  onClick={() => void handleConfirmCsvImport()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-brand-600 hover:bg-brand-700 rounded cursor-pointer disabled:opacity-60"
                >
                  {importingCsv && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{importingCsv ? 'Importing...' : 'Save to Catalogue'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode Switcher & Machine Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-line">
        <div className="inline-flex items-center gap-1 p-1 bg-surface-1 border border-line rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveView('lookup')}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
              activeView === 'lookup'
                ? 'bg-surface-2 text-text'
                : 'text-text-muted hover:text-text'
            }`}
          >
            Parts Lookup ({machineScopedParts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('service-kits')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeView === 'service-kits'
                ? 'bg-surface-2 text-text'
                : 'text-text-muted hover:text-text'
            }`}
          >
            <PackageCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Service Kits</span>
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-0 sm:w-72">
          <select
            aria-label="Select machine model"
            value={selectedMachineKey}
            onChange={(e) => {
              setSelectedMachineKey(e.target.value);
              setSelectedSeries('ALL');
            }}
            className="w-full px-3 py-2 bg-surface-1 border border-line rounded-md text-xs sm:text-sm font-medium text-text focus:outline-none focus:border-brand-500"
          >
            <option value="ALL">
              All Registered Equipment ({parts.length.toLocaleString()})
            </option>
            {machineOptions.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label} ({m.count.toLocaleString()})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Error State */}
      {errorMessage && (
        <div className="p-3.5 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 rounded-lg flex items-center justify-between gap-3 text-sm text-red-800 dark:text-red-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 text-xs font-medium bg-red-100 dark:bg-red-900/50 hover:bg-red-200 dark:hover:bg-red-900/80 border border-red-300 dark:border-red-700 text-red-900 dark:text-red-100 rounded cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* VIEW 1: CLEAN PARTS LOOKUP */}
      {activeView === 'lookup' && (
        <div className="space-y-4">
          {/* Search + Focused Filters */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search OEM P/N, Donaldson/Fleetguard/Baldwin code, Item Code, or part name..."
                  aria-label="Search equipment parts"
                  className="w-full pl-10 pr-10 py-2.5 bg-surface-1 border border-line rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-brand-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {onOpenBarcodeScan && (
                <button
                  type="button"
                  onClick={onOpenBarcodeScan}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-surface-1 hover:bg-surface-2 border border-line rounded-md text-xs sm:text-sm font-medium text-text cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ScanLine className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  <span>Scan Barcode</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select
                aria-label="Filter by system"
                value={selectedSystemGroup}
                onChange={(e) => setSelectedSystemGroup(e.target.value)}
                className="px-3 py-2 bg-surface-1 border border-line rounded-md text-xs sm:text-sm text-text focus:outline-none focus:border-brand-500"
              >
                <option value="ALL">All Systems ({machineScopedParts.length})</option>
                {EQUIPMENT_SYSTEM_GROUPS.map((g) => {
                  const count = systemGroupCounts.get(g) || 0;
                  if (count === 0) return null;
                  return (
                    <option key={g} value={g}>
                      {g} ({count})
                    </option>
                  );
                })}
              </select>

              <select
                aria-label="Filter by series"
                value={selectedSeries}
                onChange={(e) => setSelectedSeries(e.target.value)}
                className="px-3 py-2 bg-surface-1 border border-line rounded-md text-xs sm:text-sm text-text focus:outline-none focus:border-brand-500"
              >
                <option value="ALL">All Machine Series</option>
                {seriesOptions.map(([series, count]) => (
                  <option key={series} value={series}>
                    {series} ({count})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by brand"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-3 py-2 bg-surface-1 border border-line rounded-md text-xs sm:text-sm text-text focus:outline-none focus:border-brand-500"
              >
                <option value="ALL">All Brands</option>
                {brandOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-1 border border-line rounded-md text-xs text-text-muted">
                <span className="tabular-nums">
                  <strong className="text-text">{filteredParts.length}</strong> matching parts
                </span>
                {(activeFiltersCount > 0 || searchQuery) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 font-medium cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Exact Match Highlight */}
          {exactTopMatch && (() => {
            const topAfRefs = findAftermarketCrossRefs(
              exactTopMatch.part.partNumber,
              exactTopMatch.part.alternatePartNumbers,
            );
            return (
            <div className="p-4 bg-surface-1 border border-emerald-500/60 dark:border-emerald-700/60 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {exactTopMatch.matchKind === 'EXACT_PART_NUMBER'
                      ? 'Exact OEM Part Number Match'
                      : exactTopMatch.matchKind === 'EXACT_ALTERNATE_PN'
                        ? 'Alternate / Supersession P/N Match'
                        : exactTopMatch.matchKind === 'AFTERMARKET_CROSS_REF'
                          ? 'Aftermarket Filter Cross-Ref Match'
                          : exactTopMatch.matchKind === 'EXACT_ITEM_CODE'
                            ? 'Exact ERP Item Code Match'
                            : 'Normalized Code Match'}
                  </span>
                  <span className="text-text-muted font-normal">
                    · {exactTopMatch.part.equipmentMake} {exactTopMatch.part.machineSeries} ·{' '}
                    {exactTopMatch.part.systemGroup}
                  </span>
                </div>
                <div className="text-base font-medium text-text break-words">
                  {exactTopMatch.part.fullDescription}
                </div>
                {topAfRefs && (
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-brand-700 dark:text-brand-300 pt-0.5">
                    {topAfRefs.donaldson && <span>Donaldson: {topAfRefs.donaldson}</span>}
                    {topAfRefs.fleetguard && <span>· Fleetguard: {topAfRefs.fleetguard}</span>}
                    {topAfRefs.baldwin && <span>· Baldwin: {topAfRefs.baldwin}</span>}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {exactTopMatch.part.partNumber && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyValue(
                        `banner_pn_${exactTopMatch.part.id}`,
                        exactTopMatch.part.partNumber,
                      )
                    }
                    className="inline-flex items-center gap-2 px-3 py-2 bg-surface-0 hover:bg-surface-2 border border-line rounded-md text-xs sm:text-sm font-mono text-text cursor-pointer"
                  >
                    <span>P/N: {exactTopMatch.part.partNumber}</span>
                    {copiedId === `banner_pn_${exactTopMatch.part.id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-text-muted" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyValue(
                      `banner_ic_${exactTopMatch.part.id}`,
                      exactTopMatch.part.itemCode,
                    )
                  }
                  className="inline-flex items-center gap-2 px-3 py-2 bg-surface-0 hover:bg-surface-2 border border-line rounded-md text-xs sm:text-sm font-mono text-brand-700 dark:text-brand-400 cursor-pointer"
                >
                  <span>Item: {exactTopMatch.part.itemCode}</span>
                  {copiedId === `banner_ic_${exactTopMatch.part.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-text-muted" />
                  )}
                </button>
                {onAddToQuote && (
                  <button
                    type="button"
                    onClick={() =>
                      onAddToQuote([
                        {
                          source: 'equipment',
                          itemCode: exactTopMatch.part.itemCode || '',
                          partNumber: exactTopMatch.part.partNumber || '',
                          supplierCode: '',
                          brand: exactTopMatch.part.brand || exactTopMatch.part.equipmentMake,
                          category: exactTopMatch.part.systemGroup,
                          machineRef: `${exactTopMatch.part.equipmentMake} ${exactTopMatch.part.machineSeries || exactTopMatch.part.equipmentModel}`,
                          description: exactTopMatch.part.fullDescription || exactTopMatch.part.description,
                          qty: 1,
                          unit: 'EA',
                          unitPrice: null,
                          notes: `${exactTopMatch.part.equipmentMake} ${exactTopMatch.part.machineSeries || exactTopMatch.part.equipmentModel}`,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-surface-0 hover:bg-surface-2 border border-line rounded-md text-xs sm:text-sm font-semibold text-brand-700 dark:text-brand-300 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Quote</span>
                  </button>
                )}
                {onPrintLabels && (
                  <button
                    type="button"
                    onClick={() =>
                      onPrintLabels([
                        {
                          id: exactTopMatch.part.id,
                          itemCode: exactTopMatch.part.partNumber || exactTopMatch.part.itemCode,
                          secondaryCode:
                            exactTopMatch.part.partNumber &&
                            exactTopMatch.part.itemCode &&
                            exactTopMatch.part.partNumber !== exactTopMatch.part.itemCode
                              ? exactTopMatch.part.itemCode
                              : '',
                          description: exactTopMatch.part.description,
                          binLocation: '',
                          brand: exactTopMatch.part.brand || exactTopMatch.part.equipmentMake,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-surface-0 hover:bg-surface-2 border border-line rounded-md text-xs sm:text-sm font-medium text-text cursor-pointer whitespace-nowrap"
                  >
                    <QrCode className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Label</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onViewPart(exactTopMatch.part)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-medium rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-4 h-4" />
                  <span>Inspect</span>
                </button>
              </div>
            </div>
            );
          })()}

          {/* Mobile Card List (clean vertical scannability without horizontal scroll) */}
          <div className="md:hidden space-y-2.5">
            {loading && paginatedRows.length === 0 ? (
              <div className="py-12 text-center text-sm text-text-muted bg-surface-1 border border-line rounded-lg">
                <Loader2 className="w-5 h-5 animate-spin text-brand-600 dark:text-brand-400 inline mr-2" />
                Loading parts...
              </div>
            ) : paginatedRows.length === 0 ? (
              <div className="py-12 text-center text-sm text-text-muted bg-surface-1 border border-line rounded-lg px-4">
                No matching parts found. Clear filters or search by Part Number or Item Code.
              </div>
            ) : (
              paginatedRows.map((part) => {
                const matchedKit = findServiceKitSpecForPart(part);
                const afRef = findAftermarketCrossRefs(part.partNumber, part.alternatePartNumbers);
                return (
                  <div
                    key={part.id}
                    onClick={() => onViewPart(part)}
                    className="p-3.5 bg-surface-1 border border-line rounded-lg space-y-2 cursor-pointer hover:bg-surface-2/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
                      <span className="truncate">
                        {part.equipmentMake} {part.machineSeries || part.equipmentModel} ·{' '}
                        {part.systemGroup}
                      </span>
                      {part.brand && part.brand !== 'Unspecified' && (
                        <span className="shrink-0 font-medium text-text">{part.brand}</span>
                      )}
                    </div>

                    <div className="text-sm font-medium text-text leading-snug break-words">
                      {part.description}
                    </div>

                    {afRef && (
                      <div className="text-xs font-mono text-brand-700 dark:text-brand-300">
                        {[
                          afRef.donaldson ? `Don: ${afRef.donaldson}` : '',
                          afRef.fleetguard ? `FG: ${afRef.fleetguard}` : '',
                          afRef.baldwin ? `Bal: ${afRef.baldwin}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}

                    <div
                      className="flex flex-wrap items-center justify-between gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {part.partNumber ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyValue(`mob_pn_${part.id}`, part.partNumber)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-0 border border-line rounded text-xs font-mono font-semibold text-text cursor-pointer"
                          >
                            <span>P/N: {part.partNumber}</span>
                            {copiedId === `mob_pn_${part.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3 text-text-muted" />
                            )}
                          </button>
                        ) : matchedKit ? (
                          <button
                            type="button"
                            onClick={() =>
                              openKitBreakdown(matchedKit.series, matchedKit.intervalHours)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-600/10 dark:bg-brand-600/15 border border-brand-600/35 dark:border-brand-500/40 rounded text-xs font-medium text-brand-700 dark:text-brand-300 cursor-pointer"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>View {matchedKit.intervalHours}h Kit Items</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => void handleCopyValue(`mob_ic_${part.id}`, part.itemCode)}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-surface-0 border border-line rounded text-xs font-mono text-brand-700 dark:text-brand-400 cursor-pointer"
                        >
                          <span>{part.itemCode}</span>
                          {copiedId === `mob_ic_${part.id}` ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-text-muted" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {onAddToQuote && (
                          <button
                            type="button"
                            onClick={() =>
                              onAddToQuote([
                                {
                                  source: 'equipment',
                                  itemCode: part.itemCode || '',
                                  partNumber: part.partNumber || '',
                                  supplierCode: '',
                                  brand: part.brand || part.equipmentMake,
                                  category: part.systemGroup,
                                  machineRef: `${part.equipmentMake} ${part.machineSeries || part.equipmentModel}`,
                                  description: part.fullDescription || part.description,
                                  qty: 1,
                                  unit: 'EA',
                                  unitPrice: null,
                                  notes: `${part.equipmentMake} ${part.machineSeries || part.equipmentModel}`,
                                },
                              ])
                            }
                            aria-label={`Add ${part.itemCode} to quote`}
                            className="p-1.5 text-brand-700 dark:text-brand-300 hover:bg-surface-2 rounded"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        )}
                        {onPrintLabels && (
                          <button
                            type="button"
                            onClick={() =>
                              onPrintLabels([
                                {
                                  id: part.id,
                                  itemCode: part.partNumber || part.itemCode,
                                  secondaryCode:
                                    part.partNumber && part.itemCode !== part.partNumber
                                      ? part.itemCode
                                      : '',
                                  description: part.description,
                                  binLocation: '',
                                  brand: part.brand || part.equipmentMake,
                                },
                              ])
                            }
                            aria-label={`Print label for ${part.itemCode}`}
                            className="p-1.5 text-text-muted hover:text-text rounded"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewPart(part)}
                          aria-label={`Inspect ${part.itemCode}`}
                          className="p-1.5 text-text-muted hover:text-text rounded"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onEditPart(part)}
                            aria-label={`Edit ${part.itemCode}`}
                            className="p-1.5 text-text-muted hover:text-brand-700 dark:hover:text-brand-400 rounded"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Clean 6-Column Table (no irrelevant ERP warehouse columns) */}
          <div className="hidden md:block bg-surface-1 border border-line rounded-lg overflow-hidden">
            <ScrollableContainer>
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-line bg-surface-0 text-xs font-semibold text-text-muted">
                    <th className="py-3 px-3.5 w-[130px]">
                      <button
                        type="button"
                        onClick={() => handleSort('itemCode')}
                        className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                      >
                        <span>Item Code</span>
                        {sortField === 'itemCode' && (
                          <span className="text-brand-600 dark:text-brand-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3.5 w-[195px]">
                      <button
                        type="button"
                        onClick={() => handleSort('partNumber')}
                        className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                      >
                        <span>OEM Part #</span>
                        {sortField === 'partNumber' && (
                          <span className="text-brand-600 dark:text-brand-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3.5">
                      <button
                        type="button"
                        onClick={() => handleSort('description')}
                        className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                      >
                        <span>Part Description</span>
                        {sortField === 'description' && (
                          <span className="text-brand-600 dark:text-brand-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3.5 w-[180px]">
                      <button
                        type="button"
                        onClick={() => handleSort('systemGroup')}
                        className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                      >
                        <span>System</span>
                        {sortField === 'systemGroup' && (
                          <span className="text-brand-600 dark:text-brand-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3.5 w-[125px]">
                      <button
                        type="button"
                        onClick={() => handleSort('brand')}
                        className="inline-flex items-center gap-1 hover:text-text cursor-pointer"
                      >
                        <span>Brand</span>
                        {sortField === 'brand' && (
                          <span className="text-brand-600 dark:text-brand-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3.5 w-[115px] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {loading && paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-text-muted">
                        <Loader2 className="w-5 h-5 animate-spin text-brand-600 dark:text-brand-400 inline mr-2" />
                        Loading equipment parts...
                      </td>
                    </tr>
                  ) : paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-text-muted">
                        No matching spare parts found. Try clearing filters or searching by Item Code or Part Number.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((part) => {
                      const matchedKit = findServiceKitSpecForPart(part);
                      const afRef = findAftermarketCrossRefs(
                        part.partNumber,
                        part.alternatePartNumbers,
                      );
                      return (
                        <tr
                          key={part.id}
                          onClick={() => onViewPart(part)}
                          className="hover:bg-surface-2/50 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-3.5 align-top">
                            <div className="flex items-center gap-1">
                              <span className="font-mono font-semibold text-brand-700 dark:text-brand-400 tabular-nums">
                                {part.itemCode || '—'}
                              </span>
                              {part.itemCode && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleCopyValue(`ic_${part.id}`, part.itemCode);
                                  }}
                                  title="Copy Item Code"
                                  aria-label={`Copy item code ${part.itemCode}`}
                                  className="p-1 text-text-muted hover:text-text rounded cursor-pointer"
                                >
                                  {copiedId === `ic_${part.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>

                          <td className="py-2.5 px-3.5 align-top">
                            {part.partNumber ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono font-semibold text-text tabular-nums">
                                    {part.partNumber}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleCopyValue(`pn_${part.id}`, part.partNumber);
                                    }}
                                    title="Copy OEM Part Number"
                                    aria-label={`Copy part number ${part.partNumber}`}
                                    className="p-1 text-text-muted hover:text-text rounded cursor-pointer"
                                  >
                                    {copiedId === `pn_${part.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                                {part.alternatePartNumbers && part.alternatePartNumbers.length > 0 && (
                                  <div className="text-xs font-mono text-amber-700 dark:text-amber-300/90 tabular-nums">
                                    Alt: {part.alternatePartNumbers.join(', ')}
                                  </div>
                                )}
                                {afRef && (
                                  <div className="text-xs font-mono text-brand-700 dark:text-brand-300 tabular-nums">
                                    {[
                                      afRef.donaldson ? `Don: ${afRef.donaldson}` : '',
                                      afRef.fleetguard ? `FG: ${afRef.fleetguard}` : '',
                                      afRef.baldwin ? `Bal: ${afRef.baldwin}` : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </div>
                            ) : matchedKit ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openKitBreakdown(matchedKit.series, matchedKit.intervalHours);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 cursor-pointer"
                              >
                                <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>View {matchedKit.intervalHours}h Kit Items</span>
                              </button>
                            ) : (
                              <span className="text-xs text-text-muted">Order by Item Code</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3.5 align-top">
                            <div className="font-medium text-text leading-snug break-words">
                              {part.description}
                            </div>
                            <div className="text-xs text-text-muted mt-0.5 font-mono">
                              {part.equipmentMake} {part.machineSeries || part.equipmentModel}
                            </div>
                          </td>

                          <td className="py-2.5 px-3.5 align-top text-xs text-text-muted">
                            {part.systemGroup}
                          </td>

                          <td className="py-2.5 px-3.5 align-top text-xs text-text-muted">
                            {part.brand || '—'}
                          </td>

                          <td className="py-2.5 px-3.5 align-top text-right">
                            <div
                              className="inline-flex items-center justify-end gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {onAddToQuote && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAddToQuote([
                                      {
                                        source: 'equipment',
                                        itemCode: part.itemCode || '',
                                        partNumber: part.partNumber || '',
                                        supplierCode: '',
                                        brand: part.brand || part.equipmentMake,
                                        category: part.systemGroup,
                                        machineRef: `${part.equipmentMake} ${part.machineSeries || part.equipmentModel}`,
                                        description: part.fullDescription || part.description,
                                        qty: 1,
                                        unit: 'EA',
                                        unitPrice: null,
                                        notes: `${part.equipmentMake} ${part.machineSeries || part.equipmentModel}`,
                                      },
                                    ])
                                  }
                                  title="Add to Quote / RFQ"
                                  aria-label={`Add ${part.itemCode || part.partNumber} to Quote`}
                                  className="p-1.5 text-brand-700 dark:text-brand-300 hover:bg-surface-2 rounded cursor-pointer transition-colors"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              )}
                              {onPrintLabels && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPrintLabels([
                                      {
                                        id: part.id,
                                        itemCode: part.partNumber || part.itemCode,
                                        secondaryCode:
                                          part.partNumber && part.itemCode !== part.partNumber
                                            ? part.itemCode
                                            : '',
                                        description: part.description,
                                        binLocation: '',
                                        brand: part.brand || part.equipmentMake,
                                      },
                                    ])
                                  }
                                  title="Print bin label"
                                  aria-label={`Print bin label for ${part.itemCode || part.partNumber}`}
                                  className="p-1.5 text-text-muted hover:text-text hover:bg-surface-2 rounded cursor-pointer transition-colors"
                                >
                                  <QrCode className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onViewPart(part)}
                                title="Inspect part"
                                aria-label={`Inspect ${part.itemCode || part.partNumber}`}
                                className="p-1.5 text-text-muted hover:text-text hover:bg-surface-2 rounded cursor-pointer transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onEditPart(part)}
                                    title="Edit part"
                                    aria-label={`Edit ${part.itemCode || part.partNumber}`}
                                    className="p-1.5 text-text-muted hover:text-brand-700 dark:hover:text-brand-400 hover:bg-surface-2 rounded cursor-pointer transition-colors"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onDeletePart(part)}
                                    title="Delete part"
                                    aria-label={`Delete ${part.itemCode || part.partNumber}`}
                                    className="p-1.5 text-text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-surface-2 rounded cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </ScrollableContainer>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 py-3 border border-line bg-surface-1 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-text-muted">
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                Page <strong className="text-text">{safePage}</strong> of{' '}
                <strong className="text-text">{totalPages}</strong> ({filteredParts.length.toLocaleString()}{' '}
                items)
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="px-2 py-1 bg-surface-0 border border-line rounded text-text focus:outline-none"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-surface-0 hover:bg-surface-2 border border-line rounded text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-surface-0 hover:bg-surface-2 border border-line rounded text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: CATEGORIZED SERVICE KITS BY SERVICE INTERVAL */}
      {activeView === 'service-kits' && (
        <div className="space-y-4">
          {/* Kit Selector Controls */}
          <div className="p-4 bg-surface-1 border border-line rounded-lg space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-text-muted">Machine &amp; Series</div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-0 border border-line rounded-lg">
                  {kitMachineOptions.map((opt) => (
                    <button
                      key={opt.series}
                      type="button"
                      onClick={() => {
                        setKitSeries(opt.series);
                        if (!opt.intervals.includes(kitInterval)) {
                          setKitInterval(opt.intervals[0] ?? 500);
                        }
                      }}
                      className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        kitSeries === opt.series
                          ? 'bg-brand-600 text-white'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-text-muted">Service Type / Interval</div>
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-surface-0 border border-line rounded-lg">
                  {availableKitIntervals.map((hrs) => (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => setKitInterval(hrs)}
                      className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                        activeKit.intervalHours === hrs
                          ? 'bg-brand-600 text-white'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      {hrs} HR
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Selected Kit Summary + Copy BOM */}
            <div className="pt-3 border-t border-line flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h2 className="text-base sm:text-lg font-display font-semibold text-text">
                    {activeKit.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => void handleCopyValue('kit_code', activeKit.kitItemCode)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-surface-0 hover:bg-surface-2 border border-line rounded text-xs font-mono text-brand-700 dark:text-brand-400 cursor-pointer"
                    title="Copy Kit ERP Item Code"
                  >
                    <span>Kit Code: {activeKit.kitItemCode}</span>
                    {copiedId === 'kit_code' ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-text-muted" />
                    )}
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-text-muted">
                  {activeKit.seriesLabel} · {resolvedKitItems.length} line items ({kitTotalPieces}{' '}
                  pcs) · {activeKit.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onAddToQuote && (
                  <button
                    type="button"
                    onClick={() =>
                      onAddToQuote(
                        resolvedKitItems.map((ki) => ({
                          source: 'equipment',
                          itemCode: ki.matchedPart?.itemCode || activeKit.kitItemCode,
                          partNumber: ki.partNumber,
                          supplierCode: '',
                          brand: activeKit.equipmentMake,
                          category: ki.category,
                          machineRef: `${activeKit.equipmentMake} ${activeKit.series}`,
                          description: `${activeKit.equipmentMake} ${activeKit.series} (${activeKit.intervalHours}h Kit): ${ki.name}`,
                          qty: ki.qty,
                          unit: 'EA',
                          unitPrice: null,
                          notes: ki.category,
                        })),
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Full Kit to Quote</span>
                  </button>
                )}
                {onPrintLabels && (
                  <button
                    type="button"
                    onClick={() =>
                      onPrintLabels(
                        resolvedKitItems.map((ki) => ({
                          id: `${activeKit.kitItemCode}_${ki.id}`,
                          itemCode: ki.partNumber,
                          secondaryCode: ki.matchedPart?.itemCode || activeKit.kitItemCode,
                          description: `${ki.name} (${activeKit.equipmentMake} ${activeKit.series} ${activeKit.intervalHours}h)`,
                          binLocation: '',
                          brand: activeKit.equipmentMake,
                        })),
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium bg-surface-0 hover:bg-surface-2 border border-line text-text rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Print Kit Labels</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyValue('full_kit_bom', kitBomText)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium bg-surface-0 hover:bg-surface-2 border border-line text-text rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedId === 'full_kit_bom' ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied Full Kit BOM</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Full Kit BOM</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setKitCategoryFilter('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  kitCategoryFilter === 'ALL'
                    ? 'bg-surface-2 text-text border border-line'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                All Categories ({resolvedKitItems.length})
              </button>
              {SERVICE_KIT_CATEGORY_ORDER.map((cat) => {
                const count = kitCategoryCounts.get(cat) || 0;
                if (count === 0) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setKitCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      kitCategoryFilter === cat
                        ? 'bg-surface-2 text-text border border-line'
                        : 'text-text-muted hover:text-text'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grouped Service Items Checklist */}
          <div className="space-y-3">
            {groupedKitCategories.map((group) => (
              <div
                key={group.category}
                className="bg-surface-1 border border-line rounded-lg overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-surface-0 border-b border-line flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-semibold text-text">
                    {group.category}
                  </h3>
                  <span className="text-xs font-mono text-text-muted tabular-nums">
                    {group.items.length} item{group.items.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="divide-y divide-line">
                  {group.items.map((item) => {
                    const af = findAftermarketCrossRefs(item.partNumber, item.alternatePartNumbers);
                    return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-surface-2/30 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-medium text-text">
                          <span className="font-mono text-brand-700 dark:text-brand-400 tabular-nums mr-2">
                            {item.qty}x
                          </span>
                          <span>{item.name}</span>
                        </div>
                        {af && (
                          <div className="text-xs font-mono text-brand-700 dark:text-brand-300">
                            {[
                              af.donaldson ? `Donaldson: ${af.donaldson}` : '',
                              af.fleetguard ? `Fleetguard: ${af.fleetguard}` : '',
                              af.baldwin ? `Baldwin: ${af.baldwin}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        <div className="text-xs text-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {item.alternatePartNumbers && item.alternatePartNumbers.length > 0 && (
                            <span className="font-mono">
                              Alt P/N: {item.alternatePartNumbers.join(', ')}
                            </span>
                          )}
                          {item.alternatePartNumbers &&
                            item.alternatePartNumbers.length > 0 &&
                            item.notes && <span aria-hidden="true">·</span>}
                          {item.notes && <span>{item.notes}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyValue(`sk_pn_${item.id}`, item.partNumber)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-0 hover:bg-surface-2 border border-line rounded-md text-xs sm:text-sm font-mono font-semibold text-text tabular-nums cursor-pointer transition-colors"
                          title="Copy OEM Part Number"
                        >
                          <span>{item.partNumber}</span>
                          {copiedId === `sk_pn_${item.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-text-muted" />
                          )}
                        </button>

                        {item.matchedPart ? (
                          <button
                            type="button"
                            onClick={() => onViewPart(item.matchedPart!)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-brand-600/10 dark:bg-brand-600/15 hover:bg-brand-600/20 dark:hover:bg-brand-600/25 border border-brand-600/35 dark:border-brand-500/40 rounded-md text-xs font-mono text-brand-700 dark:text-brand-300 cursor-pointer transition-colors"
                            title="Inspect registered catalogue record"
                          >
                            <span>ERP: {item.matchedPart.itemCode}</span>
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-xs text-text-muted px-1">OEM Ref</span>
                        )}

                        {onAddToQuote && (
                          <button
                            type="button"
                            onClick={() =>
                              onAddToQuote([
                                {
                                  source: 'equipment',
                                  itemCode: item.matchedPart?.itemCode || activeKit.kitItemCode,
                                  partNumber: item.partNumber,
                                  supplierCode: '',
                                  brand: activeKit.equipmentMake,
                                  category: item.category,
                                  machineRef: `${activeKit.equipmentMake} ${activeKit.series}`,
                                  description: `${activeKit.equipmentMake} ${activeKit.series}: ${item.name}`,
                                  qty: item.qty,
                                  unit: 'EA',
                                  unitPrice: null,
                                  notes: `${activeKit.intervalHours}h Kit · ${item.category}`,
                                },
                              ])
                            }
                            title="Add item to Quote / RFQ"
                            className="inline-flex items-center gap-1 px-2 py-1.5 bg-surface-0 hover:bg-surface-2 border border-line rounded-md text-xs font-semibold text-brand-700 dark:text-brand-300 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Quote</span>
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

          <p className="text-xs text-text-muted px-1">
            Always verify your machine serial number (PIN) before ordering. Items tagged with an ERP code link directly to your registered stock item.
          </p>
        </div>
      )}
    </div>
  );
};
