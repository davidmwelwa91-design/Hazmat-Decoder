import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { useModalFocusTrap } from '../useModalFocusTrap';
import {
  ApprovedCombo,
  CrimpSpec,
  DataLayerFitting,
  DataLayerHose,
  DesignerPolicy,
  UserRole,
  VersionedDataLayer,
} from '../../types/designer';
import {
  bumpDataLayerVersion,
  createSampleDataLayer,
  exportDataLayerJson,
  importDataLayerJson,
  isUsingSampleData,
} from '../../data/designerDataLayer';

interface DataLayerAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  dataLayer: VersionedDataLayer;
  onUpdateDataLayer: (next: VersionedDataLayer) => void;
  policy: DesignerPolicy;
  onUpdatePolicy: (next: DesignerPolicy) => void;
  userRole: UserRole;
  hasLiveStock?: boolean;
}

export const DataLayerAdminModal: React.FC<DataLayerAdminModalProps> = ({
  isOpen,
  onClose,
  dataLayer,
  onUpdateDataLayer,
  policy,
  onUpdatePolicy,
  userRole,
  hasLiveStock = false,
}) => {
  const [activeTab, setActiveTab] = useState<'hoses' | 'fittings' | 'combos' | 'crimp' | 'policy'>('hoses');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocusTrap(isOpen, dialogRef, onClose);

  // Add record quick forms
  const [newHoseForm, setNewHoseForm] = useState({
    manufacturer: '',
    series: '',
    partNumber: '',
    standard: 'EN 856 4SH',
    dashSize: '12',
    workingPressureBar: '420',
    minBendRadiusMm: '280',
    source: '',
    sourceDoc: '',
  });

  const [newCrimpForm, setNewCrimpForm] = useState({
    hoseId: dataLayer.hoses[0]?.id || '',
    fittingId: dataLayer.fittings.find((f) => f.role === 'hose_end')?.id || '',
    ferruleId: 'fer-custom',
    dieSet: '',
    machine: '',
    crimpDiameterMm: '',
    tolMm: '0.25',
    source: '',
    sourceDoc: '',
  });

  const [newComboForm, setNewComboForm] = useState({
    hoseId: dataLayer.hoses[0]?.id || '',
    fittingId: dataLayer.fittings.find((f) => f.role === 'hose_end')?.id || '',
    ferruleId: '',
    assemblyRatedPressureBar: '350',
    source: '',
    sourceDoc: '',
  });

  if (!isOpen) return null;

  const sampleActive = isUsingSampleData(dataLayer);

  const handleToggleRetire = (
    collection: 'hoses' | 'fittings' | 'approvedCombos' | 'crimpSpecs',
    id: string
  ) => {
    const next = structuredClone(dataLayer);
    const list = next[collection] as Array<{ id: string; retired?: boolean; retiredAt?: string }>;
    const target = list.find((r) => r.id === id);
    if (!target) return;
    target.retired = !target.retired;
    target.retiredAt = target.retired ? new Date().toISOString() : undefined;
    next.version = bumpDataLayerVersion(next.version);
    next.updatedAt = new Date().toISOString();
    next.isSampleData = isUsingSampleData(next);
    onUpdateDataLayer(next);
  };

  const handleAddHose = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newHoseForm.partNumber.trim() || !newHoseForm.source.trim() || !newHoseForm.sourceDoc.trim()) {
      setErrorMsg('Part number, verified source (manufacturer), and source document reference are required.');
      return;
    }
    const wp = Number(newHoseForm.workingPressureBar);
    const dash = Number(newHoseForm.dashSize);
    const mbr = Number(newHoseForm.minBendRadiusMm);
    if (!wp || !dash || !mbr) {
      setErrorMsg('Enter valid numeric dash size, working pressure (bar), and minimum bend radius (mm).');
      return;
    }

    const record: DataLayerHose = {
      id: `hose-${newHoseForm.partNumber.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`,
      manufacturer: newHoseForm.manufacturer.trim() || newHoseForm.source.trim(),
      series: newHoseForm.series.trim() || newHoseForm.standard,
      partNumber: newHoseForm.partNumber.trim(),
      standard: newHoseForm.standard.trim(),
      dashSize: dash,
      idMm: Math.round((dash / 16) * 25.4 * 10) / 10,
      odMm: Math.round(((dash / 16) * 25.4 + 10) * 10) / 10,
      workingPressureBar: wp,
      burstPressureBar: wp * 4,
      tempMinC: -40,
      tempMaxC: 100,
      minBendRadiusMm: mbr,
      fluidCompat: ['hydraulic_oil', 'mineral_oil'],
      impulseRated: newHoseForm.standard.includes('4S') || newHoseForm.standard.includes('R12') || newHoseForm.standard.includes('R13') || newHoseForm.standard.includes('R15'),
      pressureDeratingByTemp: [
        { tempC: 80, factor: 1.0 },
        { tempC: 100, factor: 0.92 },
      ],
      source: newHoseForm.source.trim(),
      sourceDoc: newHoseForm.sourceDoc.trim(),
      effectiveDate: new Date().toISOString().slice(0, 10),
      dataVersion: bumpDataLayerVersion(dataLayer.version),
    };

    const next: VersionedDataLayer = {
      ...dataLayer,
      version: record.dataVersion,
      updatedAt: new Date().toISOString(),
      hoses: [record, ...dataLayer.hoses],
    };
    next.isSampleData = isUsingSampleData(next);
    onUpdateDataLayer(next);
    setInfoMsg(`Added verified hose record ${record.partNumber} (${record.source}).`);
    setNewHoseForm({ ...newHoseForm, partNumber: '', series: '', sourceDoc: '' });
  };

  const handleAddCombo = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newComboForm.hoseId || !newComboForm.fittingId || !newComboForm.source.trim() || !newComboForm.sourceDoc.trim()) {
      setErrorMsg('Select hose & fitting and enter verified manufacturer source + document.');
      return;
    }
    const bar = Number(newComboForm.assemblyRatedPressureBar);
    if (!bar || bar <= 0) {
      setErrorMsg('Enter valid assembly rated pressure (bar).');
      return;
    }
    const combo: ApprovedCombo = {
      id: `combo-${Date.now().toString().slice(-6)}`,
      hoseId: newComboForm.hoseId,
      fittingId: newComboForm.fittingId,
      ferruleId: newComboForm.ferruleId.trim() || undefined,
      assemblyRatedPressureBar: bar,
      source: newComboForm.source.trim(),
      sourceDoc: newComboForm.sourceDoc.trim(),
      effectiveDate: new Date().toISOString().slice(0, 10),
      dataVersion: bumpDataLayerVersion(dataLayer.version),
    };
    const next: VersionedDataLayer = {
      ...dataLayer,
      version: combo.dataVersion,
      updatedAt: new Date().toISOString(),
      approvedCombos: [combo, ...dataLayer.approvedCombos],
    };
    next.isSampleData = isUsingSampleData(next);
    onUpdateDataLayer(next);
    setInfoMsg(`Added ApprovedCombo ${combo.id}.`);
  };

  const handleAddCrimpSpec = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const od = Number(newCrimpForm.crimpDiameterMm);
    const tol = Number(newCrimpForm.tolMm);
    if (!newCrimpForm.hoseId || !newCrimpForm.fittingId || !newCrimpForm.dieSet.trim() || !newCrimpForm.machine.trim() || !od || !newCrimpForm.source.trim() || !newCrimpForm.sourceDoc.trim()) {
      setErrorMsg('All crimp fields, die set, machine, crimp OD, source, and document reference are required.');
      return;
    }
    const spec: CrimpSpec = {
      id: `crp-${Date.now().toString().slice(-6)}`,
      hoseId: newCrimpForm.hoseId,
      fittingId: newCrimpForm.fittingId,
      ferruleId: newCrimpForm.ferruleId.trim() || undefined,
      dieSet: newCrimpForm.dieSet.trim(),
      machine: newCrimpForm.machine.trim(),
      crimpDiameterMm: od,
      tolMm: tol || 0.2,
      source: newCrimpForm.source.trim(),
      sourceDoc: newCrimpForm.sourceDoc.trim(),
      effectiveDate: new Date().toISOString().slice(0, 10),
      dataVersion: bumpDataLayerVersion(dataLayer.version),
    };
    const next: VersionedDataLayer = {
      ...dataLayer,
      version: spec.dataVersion,
      updatedAt: new Date().toISOString(),
      crimpSpecs: [spec, ...dataLayer.crimpSpecs],
    };
    next.isSampleData = isUsingSampleData(next);
    onUpdateDataLayer(next);
    setInfoMsg(`Added CrimpSpec ${spec.id} (${spec.crimpDiameterMm} ± ${spec.tolMm} mm).`);
  };

  const handleExportJson = () => {
    const blob = new Blob([exportDataLayerJson(dataLayer)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hydraforge_datalayer_v${dataLayer.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const txt = await file.text();
      const imported = importDataLayerJson(txt);
      onUpdateDataLayer(imported);
      setInfoMsg(`Imported data layer v${imported.version} (${imported.hoses.length} hoses, ${imported.fittings.length} fittings, ${imported.crimpSpecs.length} crimp specs).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse Data Layer JSON.');
    }
    e.target.value = '';
  };

  const handleRetireAllPlaceholders = () => {
    const next = structuredClone(dataLayer);
    const now = new Date().toISOString();
    [next.hoses, next.fittings, next.approvedCombos, next.crimpSpecs].forEach((arr) => {
      arr.forEach((r) => {
        if (r.source.toUpperCase() === 'PLACEHOLDER') {
          r.retired = true;
          r.retiredAt = now;
        }
      });
    });
    next.isSampleData = isUsingSampleData(next);
    next.version = bumpDataLayerVersion(next.version);
    next.updatedAt = now;
    onUpdateDataLayer(next);
    setInfoMsg('Retired all PLACEHOLDER sample records.');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-layer-admin-title"
        tabIndex={-1}
        className="w-full max-w-5xl max-h-[90vh] bg-surface-1 border border-line rounded-xl flex flex-col overflow-hidden text-text focus:outline-none"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 bg-surface-0">
          <div className="flex items-center gap-3">
            <Database className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <div>
              <h2 id="data-layer-admin-title" className="text-base font-bold text-text">Versioned Data Layer &amp; Policy Admin</h2>
              <p className="text-xs text-text-muted font-mono tabular-nums">
                Version: v{dataLayer.version} · Updated: {new Date(dataLayer.updatedAt).toLocaleString()} · Active Role: {userRole}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Export JSON
            </button>
            {!hasLiveStock && (
              <button
                type="button"
                onClick={() => {
                  onUpdateDataLayer(createSampleDataLayer());
                  setInfoMsg('Reset data layer to SAMPLE_DATA (PLACEHOLDER).');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Reset Sample
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-2 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sample Data Notice */}
        {sampleActive && !hasLiveStock && (
          <div className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-700/50 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Sample data, not for production:</strong> Records marked <code className="px-1 py-0.5 bg-amber-100 dark:bg-amber-900/60 rounded">source: &quot;PLACEHOLDER&quot;</code> are illustrative seed entries only. Load verified manufacturer datasheets before production workshop release.
              </span>
            </div>
            <button
              type="button"
              onClick={handleRetireAllPlaceholders}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
            >
              Retire All Placeholders
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-line flex flex-wrap gap-2 bg-surface-0">
          {(
            [
              ['hoses', `Hoses (${dataLayer.hoses.filter((h) => !h.retired).length})`],
              ['fittings', `Fittings & Adapters (${dataLayer.fittings.filter((f) => !f.retired).length})`],
              ['combos', `Approved Combos (${dataLayer.approvedCombos.filter((c) => !c.retired).length})`],
              ['crimp', `Crimp Specs (${dataLayer.crimpSpecs.filter((c) => !c.retired).length})`],
              ['policy', 'Override & Release Policy'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                activeTab === id
                  ? 'border-brand-600 dark:border-brand-400 text-text bg-surface-1'
                  : 'border-transparent text-text-muted hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-700 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {infoMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {activeTab === 'hoses' && (
            <div className="space-y-4">
              <form onSubmit={handleAddHose} className="p-4 rounded-lg bg-surface-0 border border-line grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                <div className="col-span-full font-semibold text-brand-700 dark:text-brand-300 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Add Verified Hose Record
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-hose-part" className="block text-text-muted font-medium">Part Number *</label>
                  <input id="dl-hose-part" placeholder="e.g. EFH4K-12" value={newHoseForm.partNumber} onChange={(e) => setNewHoseForm({ ...newHoseForm, partNumber: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-hose-std" className="block text-text-muted font-medium">Standard</label>
                  <input id="dl-hose-std" placeholder="e.g. EN 856 4SH" value={newHoseForm.standard} onChange={(e) => setNewHoseForm({ ...newHoseForm, standard: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-hose-dash" className="block text-text-muted font-medium">Dash Size</label>
                  <input id="dl-hose-dash" placeholder="e.g. 12" value={newHoseForm.dashSize} onChange={(e) => setNewHoseForm({ ...newHoseForm, dashSize: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-hose-wp" className="block text-text-muted font-medium">Max WP (bar) *</label>
                  <input id="dl-hose-wp" placeholder="420" value={newHoseForm.workingPressureBar} onChange={(e) => setNewHoseForm({ ...newHoseForm, workingPressureBar: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-hose-mbr" className="block text-text-muted font-medium">Min Bend (mm) *</label>
                  <input id="dl-hose-mbr" placeholder="280" value={newHoseForm.minBendRadiusMm} onChange={(e) => setNewHoseForm({ ...newHoseForm, minBendRadiusMm: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1 sm:col-span-1 md:col-span-2">
                  <label htmlFor="dl-hose-source" className="block text-text-muted font-medium">Source Manufacturer *</label>
                  <input id="dl-hose-source" placeholder="Gates / Manuli" value={newHoseForm.source} onChange={(e) => setNewHoseForm({ ...newHoseForm, source: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1 sm:col-span-1 md:col-span-2">
                  <label htmlFor="dl-hose-doc" className="block text-text-muted font-medium">Source Doc &amp; Page *</label>
                  <input id="dl-hose-doc" placeholder="Catalogue p. 14" value={newHoseForm.sourceDoc} onChange={(e) => setNewHoseForm({ ...newHoseForm, sourceDoc: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="flex items-end">
                  <button type="submit" className="w-full px-3 py-2 min-h-[44px] sm:min-h-0 rounded-lg bg-brand-600 hover:bg-brand-700 font-semibold text-white cursor-pointer">
                    Save Hose
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto max-h-[45vh] border border-line rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-2 text-text-muted sticky top-0 z-10 border-b border-line">
                    <tr>
                      <th className="p-2.5">Part / Series</th>
                      <th className="p-2.5">Std / Dash</th>
                      <th className="p-2.5">WP / Burst (bar)</th>
                      <th className="p-2.5">Source / Doc</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {dataLayer.hoses.map((h) => (
                      <tr key={h.id} className={h.retired ? 'opacity-45 bg-surface-0' : ''}>
                        <td className="p-2.5 font-mono font-semibold text-text">{h.partNumber} ({h.series})</td>
                        <td className="p-2.5 text-text">{h.standard} · -{h.dashSize}</td>
                        <td className="p-2.5 font-mono tabular-nums text-text">{h.workingPressureBar} / {h.burstPressureBar}</td>
                        <td className="p-2.5">
                          <span className={`px-1.5 py-0.5 rounded font-mono text-xs mr-1.5 ${h.source === 'PLACEHOLDER' ? 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200' : 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'}`}>
                            {h.source}
                          </span>
                          <span className="text-text-muted">{h.sourceDoc}</span>
                        </td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() => handleToggleRetire('hoses', h.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            {h.retired ? 'Restore' : 'Retire'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'fittings' && (
            <div className="overflow-x-auto max-h-[60vh] border border-line rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-2 text-text-muted sticky top-0 z-10 border-b border-line">
                  <tr>
                    <th className="p-2.5">Code / Role</th>
                    <th className="p-2.5">Standard / Thread</th>
                    <th className="p-2.5">Dash / WP / Ded</th>
                    <th className="p-2.5">Source</th>
                    <th className="p-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {dataLayer.fittings.map((f) => (
                    <tr key={f.id} className={f.retired ? 'opacity-45' : ''}>
                      <td className="p-2.5 font-mono font-semibold text-text">{f.manufacturerCode} ({f.role})</td>
                      <td className="p-2.5 text-text">{f.connection.standard} · {f.connection.threadSize} · {f.connection.gender}</td>
                      <td className="p-2.5 font-mono tabular-nums text-text">-{f.hoseDash || f.connection.dashSize} · {f.ratedPressureBar} bar · ded {f.deductionMm}mm</td>
                      <td className="p-2.5">
                        <span className={`px-1.5 py-0.5 rounded font-mono text-xs ${f.source === 'PLACEHOLDER' ? 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200' : 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'}`}>
                          {f.source}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleRetire('fittings', f.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer"
                        >
                          <Archive className="w-3 h-3" />
                          {f.retired ? 'Restore' : 'Retire'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'combos' && (
            <div className="space-y-4">
              <form onSubmit={handleAddCombo} className="p-4 rounded-lg bg-surface-0 border border-line grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label htmlFor="dl-combo-hose" className="block text-text-muted font-medium">Hose</label>
                  <select id="dl-combo-hose" value={newComboForm.hoseId} onChange={(e) => setNewComboForm({ ...newComboForm, hoseId: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text focus:outline-none focus:border-brand-400">
                    {dataLayer.hoses.filter((h) => !h.retired).map((h) => (
                      <option key={h.id} value={h.id}>{h.partNumber}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-combo-fit" className="block text-text-muted font-medium">Fitting</label>
                  <select id="dl-combo-fit" value={newComboForm.fittingId} onChange={(e) => setNewComboForm({ ...newComboForm, fittingId: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text focus:outline-none focus:border-brand-400">
                    {dataLayer.fittings.filter((f) => !f.retired && f.role === 'hose_end').map((f) => (
                      <option key={f.id} value={f.id}>{f.manufacturerCode}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-combo-fer" className="block text-text-muted font-medium">Ferrule ID</label>
                  <input id="dl-combo-fer" placeholder="Optional" value={newComboForm.ferruleId} onChange={(e) => setNewComboForm({ ...newComboForm, ferruleId: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-combo-bar" className="block text-text-muted font-medium">Rated Bar *</label>
                  <input id="dl-combo-bar" placeholder="350" value={newComboForm.assemblyRatedPressureBar} onChange={(e) => setNewComboForm({ ...newComboForm, assemblyRatedPressureBar: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-combo-src" className="block text-text-muted font-medium">Source *</label>
                  <input id="dl-combo-src" placeholder="Manufacturer" value={newComboForm.source} onChange={(e) => setNewComboForm({ ...newComboForm, source: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-combo-doc" className="block text-text-muted font-medium">Source Doc *</label>
                  <div className="flex gap-2">
                    <input id="dl-combo-doc" placeholder="Chart / p." value={newComboForm.sourceDoc} onChange={(e) => setNewComboForm({ ...newComboForm, sourceDoc: e.target.value })} className="px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400 flex-1 min-w-0" />
                    <button type="submit" className="px-3 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 font-semibold text-white cursor-pointer">Add</button>
                  </div>
                </div>
              </form>

              <div className="overflow-x-auto max-h-[45vh] border border-line rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-2 text-text-muted sticky top-0 z-10 border-b border-line">
                    <tr>
                      <th className="p-2.5">Hose ID</th>
                      <th className="p-2.5">Fitting ID</th>
                      <th className="p-2.5">Ferrule</th>
                      <th className="p-2.5">Assembly Rated Bar</th>
                      <th className="p-2.5">Source</th>
                      <th className="p-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {dataLayer.approvedCombos.map((c) => (
                      <tr key={c.id} className={c.retired ? 'opacity-45' : ''}>
                        <td className="p-2.5 font-mono text-text">{c.hoseId}</td>
                        <td className="p-2.5 font-mono text-text">{c.fittingId}</td>
                        <td className="p-2.5 font-mono text-text-muted">{c.ferruleId || '—'}</td>
                        <td className="p-2.5 font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">{c.assemblyRatedPressureBar} bar</td>
                        <td className="p-2.5 text-text">{c.source} · <span className="text-text-muted">{c.sourceDoc}</span></td>
                        <td className="p-2.5">
                          <button type="button" onClick={() => handleToggleRetire('approvedCombos', c.id)} className="px-2 py-1 rounded bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer">
                            {c.retired ? 'Restore' : 'Retire'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'crimp' && (
            <div className="space-y-4">
              <form onSubmit={handleAddCrimpSpec} className="p-4 rounded-lg bg-surface-0 border border-line grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-hose" className="block text-text-muted font-medium">Hose</label>
                  <select id="dl-crimp-hose" value={newCrimpForm.hoseId} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, hoseId: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text focus:outline-none focus:border-brand-400">
                    {dataLayer.hoses.filter((h) => !h.retired).map((h) => (
                      <option key={h.id} value={h.id}>{h.partNumber}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-fit" className="block text-text-muted font-medium">Fitting</label>
                  <select id="dl-crimp-fit" value={newCrimpForm.fittingId} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, fittingId: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text focus:outline-none focus:border-brand-400">
                    {dataLayer.fittings.filter((f) => !f.retired && f.role === 'hose_end').map((f) => (
                      <option key={f.id} value={f.id}>{f.manufacturerCode}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-die" className="block text-text-muted font-medium">Die Set *</label>
                  <input id="dl-crimp-die" placeholder="e.g. 746" value={newCrimpForm.dieSet} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, dieSet: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-machine" className="block text-text-muted font-medium">Crimping Machine *</label>
                  <input id="dl-crimp-machine" placeholder="e.g. PC707" value={newCrimpForm.machine} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, machine: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-od" className="block text-text-muted font-medium">Crimp OD (mm) *</label>
                  <input id="dl-crimp-od" placeholder="32.4" value={newCrimpForm.crimpDiameterMm} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, crimpDiameterMm: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-tol" className="block text-text-muted font-medium">Tolerance (mm)</label>
                  <input id="dl-crimp-tol" placeholder="0.25" value={newCrimpForm.tolMm} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, tolMm: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-src" className="block text-text-muted font-medium">Source Manufacturer *</label>
                  <input id="dl-crimp-src" placeholder="Gates / Manuli" value={newCrimpForm.source} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, source: e.target.value })} className="w-full px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="dl-crimp-doc" className="block text-text-muted font-medium">Source Doc *</label>
                  <div className="flex gap-2">
                    <input id="dl-crimp-doc" placeholder="Chart / p." value={newCrimpForm.sourceDoc} onChange={(e) => setNewCrimpForm({ ...newCrimpForm, sourceDoc: e.target.value })} className="px-2.5 py-2 rounded-lg bg-surface-2 border border-line text-text placeholder:text-text-muted/75 focus:outline-none focus:border-brand-400 flex-1 min-w-0" />
                    <button type="submit" className="px-3 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 font-semibold text-white cursor-pointer">Add</button>
                  </div>
                </div>
              </form>

              <div className="overflow-x-auto max-h-[45vh] border border-line rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-2 text-text-muted sticky top-0 z-10 border-b border-line">
                    <tr>
                      <th className="p-2.5">Hose + Fitting</th>
                      <th className="p-2.5">Die / Machine</th>
                      <th className="p-2.5">Crimp OD ± Tol</th>
                      <th className="p-2.5">Source</th>
                      <th className="p-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {dataLayer.crimpSpecs.map((c) => (
                      <tr key={c.id} className={c.retired ? 'opacity-45' : ''}>
                        <td className="p-2.5 font-mono text-text">{c.hoseId} + {c.fittingId} ({c.ferruleId || '—'})</td>
                        <td className="p-2.5 text-text">{c.dieSet} · {c.machine}</td>
                        <td className="p-2.5 font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">{c.crimpDiameterMm} ± {c.tolMm} mm</td>
                        <td className="p-2.5 text-text">{c.source} · <span className="text-text-muted">{c.sourceDoc}</span></td>
                        <td className="p-2.5">
                          <button type="button" onClick={() => handleToggleRetire('crimpSpecs', c.id)} className="px-2 py-1 rounded bg-surface-2 hover:border-text-muted/50 border border-line text-text cursor-pointer">
                            {c.retired ? 'Restore' : 'Retire'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'policy' && (
            <div className="p-5 rounded-lg bg-surface-0 border border-line space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-text flex items-center gap-2">
                    <Lock className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    approved_combinations_only Policy
                  </h3>
                  <p className="text-xs text-text-muted mt-1">
                    Default ON: Blocks any hose + fitting (+ ferrule) combination not listed in ApprovedCombo (R-APP-01 Fail).
                    When switched to Supervisor Override Allowed, an Approver with a typed justification may apply a logged override (capping readiness at Compatible until a proof test is recorded).
                  </p>
                </div>
                <div className="shrink-0">
                  {userRole === 'Admin' ? (
                    <button
                      type="button"
                      onClick={() => onUpdatePolicy({ approved_combinations_only: !policy.approved_combinations_only })}
                      className={`px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer border ${
                        policy.approved_combinations_only
                          ? 'bg-emerald-700/80 border-emerald-500 text-white'
                          : 'bg-amber-700/80 border-amber-500 text-white'
                      }`}
                    >
                      {policy.approved_combinations_only
                        ? 'ON — Strict ApprovedCombo Only'
                        : 'OFF — Supervisor Override Allowed'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs bg-surface-2 border border-line text-text-muted">
                      <Lock className="w-3.5 h-3.5" />
                      Admin role required to toggle (Current: {policy.approved_combinations_only ? 'ON' : 'OFF'})
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
