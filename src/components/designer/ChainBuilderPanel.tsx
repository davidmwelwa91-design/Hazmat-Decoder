import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  Lock,
  Plus,
  Ruler,
  ShieldAlert,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  ChainNode,
  HoseAssemblyDesign,
  ManufacturerFittingSpec,
} from '../../types/designer';
import { getAvailableAdaptersAndReducers } from '../../lib/designer';

interface ChainBuilderPanelProps {
  design: HoseAssemblyDesign;
  endAAdapterIds: string[];
  endBAdapterIds: string[];
  onChangeEndAAdapters: (ids: string[]) => void;
  onChangeEndBAdapters: (ids: string[]) => void;
  onConfirmPortStandard: (end: 'A' | 'B', std: ManufacturerFittingSpec['threadStandard']) => void;
  onOpenThreadGauge?: () => void;
}

const VALIDATED_ADAPTERS = getAvailableAdaptersAndReducers();

function formatNodeKind(kind: ChainNode['kind']): string {
  switch (kind) {
    case 'MACHINE_PORT':
      return 'Machine Port';
    case 'HOSE_FITTING':
      return 'Hose Fitting';
    case 'ADAPTER':
      return 'Adapter';
    case 'REDUCER':
      return 'Reducer';
    case 'ELBOW':
      return 'Elbow';
    case 'BULKHEAD':
      return 'Bulkhead';
    default:
      return kind;
  }
}

function SingleEndChainColumn({
  end,
  chain,
  adapterIds,
  onChangeAdapters,
  onConfirmPortStandard,
}: {
  end: 'A' | 'B';
  chain: ChainNode[];
  adapterIds: string[];
  onChangeAdapters: (ids: string[]) => void;
  onConfirmPortStandard: (end: 'A' | 'B', std: ManufacturerFittingSpec['threadStandard']) => void;
}) {
  const portNode = chain[0];
  const hoseNode = chain[chain.length - 1];

  const { matchingAdapters, otherAdapters } = useMemo(() => {
    const portDash = portNode?.inputPort.dashSize;
    const hoseDash = hoseNode?.inputPort.dashSize;
    const portStd = portNode?.inputPort.threadStandard;
    const hoseStd = hoseNode?.outputPort.threadStandard;

    const isRelevant = (adp: ManufacturerFittingSpec) => {
      const dashMatch =
        adp.dashSize === portDash ||
        adp.dashSize === hoseDash ||
        adp.secondaryDashSize === portDash ||
        adp.secondaryDashSize === hoseDash;
      const stdMatch =
        (portStd && portStd !== 'UNSPECIFIED' && (adp.threadStandard === portStd || adp.secondaryThreadStandard === portStd)) ||
        (hoseStd && hoseStd !== 'UNSPECIFIED' && (adp.threadStandard === hoseStd || adp.secondaryThreadStandard === hoseStd));
      return Boolean(dashMatch && stdMatch) || Boolean(dashMatch);
    };

    const matching: ManufacturerFittingSpec[] = [];
    const others: ManufacturerFittingSpec[] = [];
    for (const adp of VALIDATED_ADAPTERS) {
      if (isRelevant(adp)) matching.push(adp);
      else others.push(adp);
    }
    return { matchingAdapters: matching, otherAdapters: others };
  }, [portNode?.inputPort.dashSize, portNode?.inputPort.threadStandard, hoseNode?.inputPort.dashSize, hoseNode?.outputPort.threadStandard]);

  const defaultCandidateId = matchingAdapters[0]?.id || otherAdapters[0]?.id || '';
  const [selectedAddId, setSelectedAddId] = useState<string>(defaultCandidateId);

  useEffect(() => {
    if (defaultCandidateId && !VALIDATED_ADAPTERS.some((a) => a.id === selectedAddId)) {
      setSelectedAddId(defaultCandidateId);
    }
  }, [defaultCandidateId, selectedAddId]);

  const currentAdapters = chain.filter((n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING');
  const effectiveAdapterIds =
    adapterIds.length > 0
      ? adapterIds
      : currentAdapters
          .map((n) => {
            const match = VALIDATED_ADAPTERS.find((a) => a.partNumber === n.partNumber);
            return match?.id || '';
          })
          .filter(Boolean);

  const allInterfacesPass = chain
    .slice(0, -1)
    .every((n) => n.interfaceToNextCheck?.compatible === true);

  const needsPortConfirm = portNode?.inputPort.threadStandard === 'UNSPECIFIED' || !portNode?.inputPort.confirmed;
  const minChainPsi = chain.length > 0 ? Math.min(...chain.map((n) => n.maxPressurePsi)) : 0;

  return (
    <div className="bg-[#12161F] border border-[#232A38] rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold text-white">End {end} Connection Chain</h4>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {currentAdapters.length} adapter{currentAdapters.length === 1 ? '' : 's'} · Min {minChainPsi} PSI
          </span>
        </div>
        {allInterfacesPass ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5" />
            Check Interface
          </span>
        )}
      </div>

      {/* Quick port resolution bar when port is unspecified */}
      {needsPortConfirm && (
        <div className="p-3 bg-amber-950/30 border border-amber-700/50 rounded space-y-2">
          <div className="text-xs font-semibold text-amber-300">
            Unspecified Port Standard — Select Verified Port Geometry to Unlock Chain:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['JIC_37', 'JIC 37° Flare'],
                ['BSPP', 'BSPP Parallel (G)'],
                ['BSPT', 'BSPT Tapered (R)'],
                ['SAE_ORB', 'SAE ORB (O-Ring Boss)'],
                ['SAE_ORFS', 'SAE ORFS (Flat Face)'],
                ['NPT', 'NPTF Taper Pipe'],
                ['DIN_24_HEAVY', 'DIN 24° Heavy (S)'],
                ['SAE_FLANGE_62', 'Code 62 Flange'],
              ] as const
            ).map(([std, label]) => (
              <button
                key={std}
                type="button"
                onClick={() => onConfirmPortStandard(end, std)}
                className="px-2 py-1 text-[11px] font-medium bg-[#182030] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#2C374C] rounded transition-colors cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Visual Nodes & Interface Gates */}
      <div className="space-y-2">
        {chain.map((node, index) => {
          const check = node.interfaceToNextCheck;
          const isIntermediate = node.kind !== 'MACHINE_PORT' && node.kind !== 'HOSE_FITTING';

          return (
            <React.Fragment key={node.id}>
              <div className="p-3 bg-[#0C1018] border border-[#242C3D] rounded-md space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-blue-300">
                      {formatNodeKind(node.kind)} · {node.partNumber}
                    </div>
                    <div className="text-sm font-medium text-white truncate">{node.label}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border ${
                        node.stockMatch.availabilityStatus === 'IN STOCK'
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                          : node.stockMatch.availabilityStatus === 'LOW STOCK'
                            ? 'bg-amber-950/60 text-amber-300 border-amber-700/50'
                            : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {node.stockMatch.availabilityStatus}
                    </span>
                    {isIntermediate && (
                      <button
                        type="button"
                        onClick={() => {
                          const match = VALIDATED_ADAPTERS.find((a) => a.partNumber === node.partNumber);
                          if (!match) return;
                          onChangeAdapters(effectiveAdapterIds.filter((id, i) => !(id === match.id && i === index - 1)));
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                        title="Remove adapter node"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400">
                  <div>
                    In: {node.inputPort.threadStandard} {node.inputPort.dashSize} ({node.inputPort.gender})
                  </div>
                  <div>
                    Out: {node.outputPort.threadStandard} {node.outputPort.dashSize} ({node.outputPort.gender})
                  </div>
                </div>
              </div>

              {check && (
                <div className="flex items-center gap-2 px-2 py-1">
                  <ArrowDown
                    className={`w-4 h-4 shrink-0 ${
                      check.severity === 'GREEN'
                        ? 'text-emerald-400'
                        : check.severity === 'AMBER'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  />
                  <div
                    className={`flex-1 px-2.5 py-1.5 text-[11px] rounded border ${
                      check.severity === 'GREEN'
                        ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-200'
                        : check.severity === 'AMBER'
                          ? 'bg-amber-950/30 border-amber-800/50 text-amber-200'
                          : 'bg-rose-950/35 border-rose-800/60 text-rose-200'
                    }`}
                  >
                    {check.reason}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {/* Hose Termination Status */}
        <div
          className={`px-3 py-2.5 rounded-md border flex items-center justify-between gap-2 ${
            allInterfacesPass
              ? 'bg-emerald-950/20 border-emerald-800/50 text-emerald-200'
              : 'bg-rose-950/20 border-rose-800/50 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-medium">
            {allInterfacesPass ? (
              <Unlock className="w-4 h-4 text-emerald-400" />
            ) : (
              <Lock className="w-4 h-4 text-rose-400" />
            )}
            <span>End {end} Hose Termination</span>
          </div>
          <span className="text-xs font-mono">
            {allInterfacesPass ? 'Verified' : 'Locked until valid'}
          </span>
        </div>
      </div>

      {/* Add Adapter / Reducer Control */}
      <div className="pt-2 border-t border-[#1E2534] flex flex-wrap items-center gap-2">
        <select
          value={selectedAddId}
          onChange={(e) => setSelectedAddId(e.target.value)}
          className="flex-1 min-w-[200px] bg-[#0B0E14] border border-[#283142] rounded px-2.5 py-1.5 text-xs text-slate-200"
        >
          {matchingAdapters.length > 0 && (
            <optgroup label="Matching End Dash & Standard">
              {matchingAdapters.map((adp) => (
                <option key={adp.id} value={adp.id}>
                  {adp.partNumber} — {adp.description} ({adp.maxWorkingPressurePsi} PSI)
                </option>
              ))}
            </optgroup>
          )}
          {otherAdapters.length > 0 && (
            <optgroup label="All Other Adapters & Reducers">
              {otherAdapters.map((adp) => (
                <option key={adp.id} value={adp.id}>
                  {adp.partNumber} — {adp.description} ({adp.maxWorkingPressurePsi} PSI)
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <button
          type="button"
          onClick={() => {
            if (!selectedAddId) return;
            onChangeAdapters([...effectiveAdapterIds, selectedAddId]);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Insert Adapter
        </button>
        {effectiveAdapterIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeAdapters([])}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#181E2B] hover:bg-[#232C3F] text-slate-300 border border-[#2C374C] rounded cursor-pointer whitespace-nowrap"
          >
            Auto-Reset
          </button>
        )}
      </div>
    </div>
  );
}

export const ChainBuilderPanel: React.FC<ChainBuilderPanelProps> = ({
  design,
  endAAdapterIds,
  endBAdapterIds,
  onChangeEndAAdapters,
  onChangeEndBAdapters,
  onConfirmPortStandard,
  onOpenThreadGauge,
}) => {
  const endAAdaptersCount = design.endAChain.filter(
    (n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING'
  ).length;
  const endBAdaptersCount = design.endBChain.filter(
    (n) => n.kind !== 'MACHINE_PORT' && n.kind !== 'HOSE_FITTING'
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-blue-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">
            Connection Chain &amp; Adapter Verifier
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Total Adapters: {endAAdaptersCount + endBAdaptersCount}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onOpenThreadGauge && (
            <button
              type="button"
              onClick={onOpenThreadGauge}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#161D2B] hover:bg-[#1E273A] text-slate-200 border border-[#2A354A] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Ruler className="w-3.5 h-3.5 text-amber-400" />
              Thread Caliper Sheet
            </button>
          )}
          <div className="text-xs font-mono tabular-nums text-slate-300">
            Assembly Max WP:{' '}
            <span className="text-white font-semibold">
              {design.validation.effectiveAssemblyMaxPsi} PSI
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SingleEndChainColumn
          end="A"
          chain={design.endAChain}
          adapterIds={endAAdapterIds}
          onChangeAdapters={onChangeEndAAdapters}
          onConfirmPortStandard={onConfirmPortStandard}
        />
        <SingleEndChainColumn
          end="B"
          chain={design.endBChain}
          adapterIds={endBAdapterIds}
          onChangeAdapters={onChangeEndBAdapters}
          onConfirmPortStandard={onConfirmPortStandard}
        />
      </div>
    </div>
  );
};

