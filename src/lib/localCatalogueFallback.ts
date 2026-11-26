import {
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  GatesReferenceRecord,
  HazmatStockRecord,
  StockItemRecord,
} from '../types/fitting';
import {
  applyHazmatMatchToFitting,
  buildHazmatMasterList,
  createHazmatIndex,
  hazmatStockItemToFittingInput,
  isHazmatItemRepresentedInCatalogue,
  matchFittingToHazmatEntry,
} from './hazmatMatcher';
import {
  CachedWorkspaceSnapshot,
  computeStatsFromCatalogue,
  saveCachedWorkspaceSnapshot,
} from './localCache';
import { DEFAULT_FAST_MOVER_SETTINGS } from './stockClassifier';
import { isStockEligibleForFittingsCatalogue, stockItemToFittingInput } from './stockToCatalogue';

function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function makeFallbackId(prefix: string, raw: string): string {
  const slug = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${prefix}_${slug || 'rec'}_${shortHash(raw)}`;
}

function fittingDedupKey(f: Pick<FittingInput, 'jachrisCode' | 'gatesCode' | 'regularCode' | 'supplierItemCode' | 'stockItemCode'>): string {
  const j = (f.jachrisCode || '').trim().toUpperCase();
  const r = (f.regularCode || '').trim().toUpperCase();
  const g = (f.gatesCode || '').trim().toUpperCase();
  const s = (f.supplierItemCode || '').trim().toUpperCase();
  const st = (f.stockItemCode || '').trim().toUpperCase();
  if (j && !r && !g && !s && !st) return `J:${j}`;
  return `C:${j}|${g}|${r}|${s}|${st}`;
}

/**
 * Builds a complete, deduplicated read-only workspace snapshot directly from local attached datasets
 * (Softr Fittings CSV, Hazmat STOCK, Gates abbreviations, Aeroquip, Manuli, and Mining Stock CSV).
 * Used automatically whenever Cloud Firestore daily quota is exhausted and no prior IndexedDB snapshot exists.
 */
export async function buildLocalWorkspaceFallback(): Promise<Omit<CachedWorkspaceSnapshot, 'version'>> {
  const [
    aeroquipMod,
    hawMod,
    manuliMod,
    spreadsheetMod,
  ] = await Promise.all([
    import('../data/aeroquipCatalogue'),
    import('../data/hawIntertracoWeatherheadCatalogue'),
    import('./manuliCatalogue'),
    import('./spreadsheet'),
  ]);
  const { buildAeroquipCatalogueInputs } = aeroquipMod;
  const {
    buildHawIntertracoWeatherheadCatalogueInputs,
    buildHazmatCrossRefEnrichment,
    isGenericHazmatStubDescription,
  } = hawMod;
  const { loadAndBuildManuliCatalogueInputs } = manuliMod;
  const {
    buildStockImportPreview,
    parseFittingsCsvText,
    parseGatesCsvText,
    parseHazmatStockCsvText,
    parseStockCsvText,
  } = spreadsheetMod;

  const [fittingsRes, stockRes, gatesRes, miningRes, manuliResult] = await Promise.all([
    fetch('/assets/aistudio/Fittings_c3c05d12.csv').catch(() => null),
    fetch('/assets/aistudio/STOCK_d02281dd').catch(() => null),
    fetch('/assets/aistudio/Gates_1_8d7fdf13.csv').catch(() => null),
    fetch('/assets/aistudio/Mining_stock_list_Copy_ee17edec.csv').catch(() => null),
    loadAndBuildManuliCatalogueInputs().catch(() => ({ hoses: [], fittings: [], items: [] })),
  ]);

  const [fittingsCsv, stockCsv, gatesCsv, miningCsv] = await Promise.all([
    fittingsRes && fittingsRes.ok ? fittingsRes.text() : Promise.resolve(''),
    stockRes && stockRes.ok ? stockRes.text() : Promise.resolve(''),
    gatesRes && gatesRes.ok ? gatesRes.text() : Promise.resolve(''),
    miningRes && miningRes.ok ? miningRes.text() : Promise.resolve(''),
  ]);

  const parsedFittings = fittingsCsv ? parseFittingsCsvText(fittingsCsv).records : [];
  const parsedCsvStock = stockCsv ? parseHazmatStockCsvText(stockCsv) : [];
  const masterHazmat = buildHazmatMasterList(parsedCsvStock);
  const parsedGates = gatesCsv ? parseGatesCsvText(gatesCsv) : [];

  const hazmatStock: HazmatStockRecord[] = masterHazmat.map((item, idx) => ({
    id: makeFallbackId('hs', `${item.customerStockCode}|${item.stockCode}|${item.hazmatCode}|${idx}`),
    ...item,
    createdBy: 'local-fallback',
  }));

  const gatesReferences: GatesReferenceRecord[] = parsedGates.map((g, idx) => ({
    id: makeFallbackId('gates', `${g.abbreviation}|${g.number}|${idx}`),
    ...g,
    updatedBy: 'local-fallback',
  }));

  const hazmatIndex = masterHazmat.length > 0 ? createHazmatIndex(masterHazmat) : undefined;
  const combinedInputs: FittingInput[] = [];
  const seenKeys = new Set<string>();
  const seenSupplierBrand = new Set<string>();

  const pushUniqueInput = (input: FittingInput) => {
    const key = fittingDedupKey(input);
    const sup = (input.supplierItemCode || '').trim().toUpperCase();
    const reg = (input.regularCode || '').trim().toUpperCase();
    const brand = (input.brand || '').trim().toUpperCase();
    if (seenKeys.has(key)) return;
    if (sup && brand && !reg && seenSupplierBrand.has(`${brand}|${sup}`)) return;
    seenKeys.add(key);
    if (sup && brand && !reg) seenSupplierBrand.add(`${brand}|${sup}`);
    combinedInputs.push(input);
  };

  if (hazmatIndex) {
    for (const fit of parsedFittings) {
      const match = matchFittingToHazmatEntry(fit, hazmatIndex);
      pushUniqueInput(match ? applyHazmatMatchToFitting(fit, match).updated : fit);
    }
    for (const st of masterHazmat) {
      if (!isHazmatItemRepresentedInCatalogue(st, combinedInputs)) {
        pushUniqueInput(hazmatStockItemToFittingInput(st));
      }
    }
  } else {
    for (const fit of parsedFittings) {
      pushUniqueInput(fit);
    }
  }

  for (const item of combinedInputs) {
    const hazCode = (item.supplierItemCode || item.regularCode || '').trim();
    if (!hazCode) continue;
    const enrichment = buildHazmatCrossRefEnrichment(hazCode);
    if (!enrichment) continue;
    if (isGenericHazmatStubDescription(item.description)) {
      item.description = enrichment.description;
    }
    const existingNotes = (item.technicalNotes || '').trim();
    if (!existingNotes.toUpperCase().includes(enrichment.crossRefNote.toUpperCase())) {
      item.technicalNotes = existingNotes
        ? `${existingNotes} · Cross-Ref: ${enrichment.crossRefNote}`.slice(0, 1500)
        : `Cross-Ref: ${enrichment.crossRefNote}`.slice(0, 1500);
    }
  }

  for (const aero of buildAeroquipCatalogueInputs()) {
    pushUniqueInput(aero);
  }
  for (const man of manuliResult.items) {
    pushUniqueInput(man);
  }
  for (const brandItem of buildHawIntertracoWeatherheadCatalogueInputs(masterHazmat)) {
    pushUniqueInput(brandItem);
  }

  const catalogue: FittingRecord[] = combinedInputs.map((input, idx) => ({
    id: makeFallbackId(
      'fit',
      `${input.jachrisCode}|${input.gatesCode}|${input.regularCode}|${input.supplierItemCode}|${input.stockItemCode || ''}|${idx}`
    ),
    ...input,
    createdBy: 'local-fallback',
  }));

  const fmSettings: FastMoverSettings = {
    ...DEFAULT_FAST_MOVER_SETTINGS,
    updatedBy: 'local-fallback',
  };

  let stockItems: StockItemRecord[] = [];
  if (miningCsv) {
    const parsedStock = parseStockCsvText(miningCsv);
    const preview = buildStockImportPreview(
      'Mining stock list Copy.xlsx',
      parsedStock.rows,
      [],
      catalogue,
      fmSettings,
      undefined,
      hazmatIndex
    );
    stockItems = preview.previewItems.map((op) => ({
      id: op.docId,
      ...op.record,
      createdBy: 'local-fallback',
    }));

    // Include eligible hydraulic mining stock items not already represented in Fittings Catalogue
    const existingStockCodes = new Set(
      catalogue.map((c) => (c.stockItemCode || '').trim().toUpperCase()).filter(Boolean)
    );
    for (const st of stockItems) {
      if (!isStockEligibleForFittingsCatalogue(st)) continue;
      if (st.fittingId) continue;
      const ic = st.itemCode.trim().toUpperCase();
      if (ic && existingStockCodes.has(ic)) continue;
      const fInput = stockItemToFittingInput(st, hazmatIndex);
      const id = makeFallbackId('fit_st', `${st.itemCode}|${st.apn}`);
      st.fittingId = id;
      if (ic) existingStockCodes.add(ic);
      catalogue.push({
        id,
        ...fInput,
        createdBy: 'local-fallback',
      });
    }
  }

  const snapshot: Omit<CachedWorkspaceSnapshot, 'version'> = {
    syncedAt: Date.now(),
    source: 'local-fallback',
    catalogue,
    hazmatStock,
    gatesReferences,
    stockItems,
    fastMoverSettings: fmSettings,
    stats: computeStatsFromCatalogue(catalogue),
  };

  await saveCachedWorkspaceSnapshot(snapshot);
  return snapshot;
}
