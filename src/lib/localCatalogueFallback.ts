import {
  FastMoverSettings,
  FittingInput,
  FittingRecord,
  GatesReferenceRecord,
  HazmatStockRecord,
  StockItemRecord,
} from '../types/fitting';
import { compactCode } from './codeNormalization';
import { isGenericBrandLabel, normalizeBrandName } from './brandNormalization';
import {
  applyHazmatMatchToFitting,
  buildHazmatMasterList,
  createHazmatIndex,
  hazmatStockItemToFittingInput,
  isGenericHazmatLabel,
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
import { buildLocalKomatsuWa500Records } from './services/equipmentPartsService';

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

function fittingDedupKey(
  f: Pick<FittingInput, 'jachrisCode' | 'gatesCode' | 'regularCode' | 'supplierItemCode' | 'stockItemCode'>
): string {
  const j = compactCode(f.jachrisCode);
  const r = compactCode(f.regularCode);
  const g = compactCode(f.gatesCode);
  const s = compactCode(f.supplierItemCode);
  const st = compactCode(f.stockItemCode);
  if (j && !r && !g && !s && !st) return `J:${j}`;
  return `C:${j}|${g}|${r}|${s}|${st}`;
}

function mergeNote(existingNotes: string, extraNote: string): string {
  const a = existingNotes.trim();
  const b = extraNote.trim();
  if (!b) return a;
  if (!a) return b.slice(0, 1500);
  if (a.toUpperCase().includes(b.toUpperCase())) return a;
  return `${a} · ${b}`.slice(0, 1500);
}

/**
 * Builds a complete, deduplicated read-only workspace snapshot directly from local attached datasets
 * (Softr Fittings CSV, Hazmat STOCK, Gates abbreviations, Aeroquip, Manuli, HAW/Intertraco/Weatherhead,
 * Fluiconnecto/Parker/Alfagomma/CAT/Komatsu, and Mining Stock CSV).
 * Used automatically whenever Cloud Firestore daily quota is exhausted and no prior IndexedDB snapshot exists.
 */
export async function buildLocalWorkspaceFallback(): Promise<Omit<CachedWorkspaceSnapshot, 'version'>> {
  const [
    aeroquipMod,
    hawMod,
    oemPeerMod,
    gatesJachrisMod,
    greaseMod,
    manuliMod,
    spreadsheetMod,
  ] = await Promise.all([
    import('../data/aeroquipCatalogue'),
    import('../data/hawIntertracoWeatherheadCatalogue'),
    import('../data/oemAndPeerBrandsCatalogue'),
    import('../data/gatesAndJachrisExpandedCatalogue'),
    import('../data/greaseNipplesCatalogue'),
    import('./manuliCatalogue'),
    import('./spreadsheet'),
  ]);
  const { buildAeroquipCatalogueInputs } = aeroquipMod;
  const {
    buildHawIntertracoWeatherheadCatalogueInputs,
    buildHazmatCrossRefEnrichment,
    isGenericHazmatStubDescription,
  } = hawMod;
  const {
    buildOemAndPeerBrandsCatalogueInputs,
    buildPeerOemHazmatCrossRefEnrichment,
  } = oemPeerMod;
  const { buildGatesAndJachrisExpandedInputs } = gatesJachrisMod;
  const { buildGreaseNipplesCatalogueInputs } = greaseMod;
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
  const byStockCode = new Map<string, FittingInput>();
  const byBrandCompact = new Map<string, FittingInput>();
  const byPrimaryCompact = new Map<string, FittingInput>();

  const indexEntry = (entry: FittingInput) => {
    const st = compactCode(entry.stockItemCode);
    if (st && !byStockCode.has(st)) byStockCode.set(st, entry);
    const bUp = normalizeBrandName(entry.brand).toUpperCase();
    for (const raw of [entry.regularCode, entry.gatesCode, entry.supplierItemCode]) {
      const cmp = compactCode(raw);
      if (!cmp) continue;
      if (bUp && !isGenericBrandLabel(bUp) && !byBrandCompact.has(`${bUp}|${cmp}`)) {
        byBrandCompact.set(`${bUp}|${cmp}`, entry);
      }
      if (!byPrimaryCompact.has(cmp)) {
        byPrimaryCompact.set(cmp, entry);
      }
    }
  };

  const mergeEntryInto = (target: FittingInput, incoming: FittingInput) => {
    const tBrand = normalizeBrandName(target.brand);
    const iBrand = normalizeBrandName(incoming.brand);
    if (isGenericBrandLabel(tBrand) && !isGenericBrandLabel(iBrand)) {
      target.brand = iBrand;
    } else if (tBrand) {
      target.brand = tBrand;
    }
    if (!target.jachrisCode?.trim() && incoming.jachrisCode?.trim()) {
      target.jachrisCode = incoming.jachrisCode;
    }
    if (!target.regularCode?.trim() && incoming.regularCode?.trim()) {
      target.regularCode = incoming.regularCode;
    }
    if (!target.gatesCode?.trim() && incoming.gatesCode?.trim()) {
      target.gatesCode = incoming.gatesCode;
    }
    if (!target.stockItemCode?.trim() && incoming.stockItemCode?.trim()) {
      target.stockItemCode = incoming.stockItemCode;
    }
    if (
      (!target.supplierItemCode?.trim() || isGenericHazmatLabel(target.supplierItemCode)) &&
      incoming.supplierItemCode?.trim() &&
      !isGenericHazmatLabel(incoming.supplierItemCode)
    ) {
      target.supplierItemCode = incoming.supplierItemCode;
    }
    if ((!target.category || target.category === 'Other') && incoming.category) {
      target.category = incoming.category;
    }
    if (!target.mainCategory && incoming.mainCategory) target.mainCategory = incoming.mainCategory;
    if (!target.subcategory?.trim() && incoming.subcategory?.trim()) {
      target.subcategory = incoming.subcategory;
    }
    if (!target.description?.trim() && incoming.description?.trim()) {
      target.description = incoming.description;
    }
    if (!target.size?.trim() && incoming.size?.trim()) target.size = incoming.size;
    if (!target.angle?.trim() && incoming.angle?.trim()) target.angle = incoming.angle;
    if (!target.hoseType?.trim() && incoming.hoseType?.trim()) target.hoseType = incoming.hoseType;
    if (!target.threadType?.trim() && incoming.threadType?.trim()) {
      target.threadType = incoming.threadType;
    }
    if (!target.connectionType?.trim() && incoming.connectionType?.trim()) {
      target.connectionType = incoming.connectionType;
    }
    if (incoming.technicalNotes?.trim()) {
      target.technicalNotes = mergeNote(target.technicalNotes || '', incoming.technicalNotes);
    }
    indexEntry(target);
  };

  const upsertUniqueInput = (rawInput: FittingInput, allowCrossMerge = false) => {
    const input: FittingInput = {
      ...rawInput,
      brand: normalizeBrandName(rawInput.brand),
    };
    if (isGenericHazmatLabel(input.supplierItemCode)) {
      input.supplierItemCode = (
        input.regularCode ||
        input.gatesCode ||
        input.stockItemCode ||
        input.jachrisCode ||
        ''
      ).trim();
    }

    const key = fittingDedupKey(input);
    if (seenKeys.has(key)) return;

    if (allowCrossMerge) {
      const bUp = normalizeBrandName(input.brand).toUpperCase();
      const cmpReg = compactCode(input.regularCode);
      const cmpGates = compactCode(input.gatesCode);
      const cmpSup = compactCode(input.supplierItemCode);
      const cmpStock = compactCode(input.stockItemCode);

      let match: FittingInput | undefined =
        (cmpStock ? byStockCode.get(cmpStock) : undefined) ||
        (cmpReg && bUp ? byBrandCompact.get(`${bUp}|${cmpReg}`) : undefined) ||
        (cmpSup && bUp ? byBrandCompact.get(`${bUp}|${cmpSup}`) : undefined);

      if (!match) {
        const candidate =
          (cmpReg ? byPrimaryCompact.get(cmpReg) : undefined) ||
          (cmpGates && cmpGates === cmpReg ? byPrimaryCompact.get(cmpGates) : undefined);
        if (candidate) {
          const candBrandUp = normalizeBrandName(candidate.brand).toUpperCase();
          if (isGenericBrandLabel(candBrandUp) || candBrandUp === bUp) {
            match = candidate;
          }
        }
      }

      if (match) {
        mergeEntryInto(match, input);
        seenKeys.add(key);
        return;
      }
    }

    seenKeys.add(key);
    combinedInputs.push(input);
    indexEntry(input);
  };

  if (hazmatIndex) {
    for (const fit of parsedFittings) {
      const match = matchFittingToHazmatEntry(fit, hazmatIndex);
      upsertUniqueInput(match ? applyHazmatMatchToFitting(fit, match).updated : fit, false);
    }
    for (const st of masterHazmat) {
      if (!isHazmatItemRepresentedInCatalogue(st, combinedInputs)) {
        upsertUniqueInput(hazmatStockItemToFittingInput(st), false);
      }
    }
  } else {
    for (const fit of parsedFittings) {
      upsertUniqueInput(fit, false);
    }
  }

  for (const item of combinedInputs) {
    const hazCode = (item.supplierItemCode || item.regularCode || item.jachrisCode || '').trim();
    if (hazCode) {
      const enrichment = buildHazmatCrossRefEnrichment(hazCode);
      if (enrichment) {
        if (isGenericHazmatStubDescription(item.description)) {
          item.description = enrichment.description;
        }
        item.technicalNotes = mergeNote(
          item.technicalNotes || '',
          `Cross-Ref: ${enrichment.crossRefNote}`
        );
      }
    }

    const peerEnrichment = buildPeerOemHazmatCrossRefEnrichment(
      hazCode,
      item.stockItemCode || ''
    );
    if (peerEnrichment) {
      item.technicalNotes = mergeNote(
        item.technicalNotes || '',
        `Cross-Ref: ${peerEnrichment.crossRefNote}`
      );
      if (peerEnrichment.preferredBrand && isGenericBrandLabel(item.brand)) {
        item.brand = peerEnrichment.preferredBrand;
      }
    }
  }

  for (const aero of buildAeroquipCatalogueInputs()) {
    upsertUniqueInput(aero, true);
  }
  for (const man of manuliResult.items) {
    upsertUniqueInput(man, true);
  }
  for (const brandItem of buildHawIntertracoWeatherheadCatalogueInputs(masterHazmat)) {
    upsertUniqueInput(brandItem, true);
  }
  for (const oemItem of buildOemAndPeerBrandsCatalogueInputs(masterHazmat)) {
    upsertUniqueInput(oemItem, true);
  }
  for (const gjItem of buildGatesAndJachrisExpandedInputs(masterHazmat)) {
    upsertUniqueInput(gjItem, true);
  }
  for (const gnItem of buildGreaseNipplesCatalogueInputs()) {
    upsertUniqueInput(gnItem, true);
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
      brand: normalizeBrandName(op.record.brand),
      createdBy: 'local-fallback',
    }));

    const existingByStockCode = new Map<string, FittingRecord>();
    for (const c of catalogue) {
      const sc = compactCode(c.stockItemCode);
      if (sc && !existingByStockCode.has(sc)) existingByStockCode.set(sc, c);
    }

    for (const st of stockItems) {
      if (!isStockEligibleForFittingsCatalogue(st)) continue;
      if (st.fittingId) continue;
      const sc = compactCode(st.itemCode);
      const linked = sc ? existingByStockCode.get(sc) : undefined;
      if (linked) {
        st.fittingId = linked.id;
        continue;
      }
      const fInput = stockItemToFittingInput(st, hazmatIndex);
      const id = makeFallbackId('fit_st', `${st.itemCode}|${st.apn}`);
      st.fittingId = id;
      const newRec: FittingRecord = {
        id,
        ...fInput,
        createdBy: 'local-fallback',
      };
      if (sc) existingByStockCode.set(sc, newRec);
      catalogue.push(newRec);
    }
  }

  const snapshot: Omit<CachedWorkspaceSnapshot, 'version'> = {
    syncedAt: Date.now(),
    source: 'local-fallback',
    catalogue,
    hazmatStock,
    gatesReferences,
    stockItems,
    equipmentParts: buildLocalKomatsuWa500Records(),
    fastMoverSettings: fmSettings,
    stats: computeStatsFromCatalogue(catalogue),
  };

  await saveCachedWorkspaceSnapshot(snapshot);
  return snapshot;
}
