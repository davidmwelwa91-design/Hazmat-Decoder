import React, { useState } from 'react';
import { Check, Copy, Edit2, Trash2, X } from 'lucide-react';
import { FittingRecord } from '../types/fitting';

interface FittingDetailModalProps {
  record: FittingRecord | null;
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (record: FittingRecord) => void;
  onDelete: (record: FittingRecord) => Promise<void>;
}

export const FittingDetailModal: React.FC<FittingDetailModalProps> = ({
  record,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!record) return null;

  const handleCopy = (label: string, value: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const fields: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Jachris code', value: record.jachrisCode, mono: true },
    { label: 'Regular code', value: record.regularCode, mono: true },
    { label: 'Gates code', value: record.gatesCode, mono: true },
    { label: 'Hazmat / Supplier code', value: record.supplierItemCode, mono: true },
    { label: 'Category', value: record.category },
    { label: 'Size', value: record.size, mono: true },
    { label: 'Angle', value: record.angle },
    { label: 'Hose type', value: record.hoseType },
    { label: 'Thread type', value: record.threadType },
    { label: 'Connection type', value: record.connectionType },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      <div className="w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden bg-[#12161F] border border-[#252C3A] rounded-lg shadow-2xl">
        <div className="shrink-0 flex items-start justify-between gap-4 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222834]">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Fitting record</span>
              {record.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-medium">Sample starter record</span>
                </>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-semibold font-mono text-white mt-0.5 break-words">
              {record.jachrisCode || record.regularCode || record.gatesCode || record.supplierItemCode}
            </h2>
            <p className="text-sm text-slate-300 mt-1 max-h-20 overflow-y-auto break-words">
              {record.description || 'No description recorded'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-md hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            aria-label="Close detail"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fields.map((field) => (
              <div
                key={field.label}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#090B0F] border border-[#222834] rounded-md min-w-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-500">{field.label}</div>
                  <div
                    className={`text-sm mt-0.5 overflow-x-auto break-words ${
                      field.value
                        ? field.mono
                          ? 'font-mono text-slate-100'
                          : 'text-slate-100'
                        : 'text-slate-600 italic'
                    }`}
                  >
                    {field.value || 'Missing'}
                  </div>
                </div>
                {field.value && (
                  <button
                    type="button"
                    onClick={() => handleCopy(field.label, field.value)}
                    className="p-1.5 text-slate-400 hover:text-blue-400 rounded transition-colors cursor-pointer shrink-0"
                    title={`Copy ${field.label}`}
                  >
                    {copiedKey === field.label ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="px-3.5 py-3 bg-[#090B0F] border border-[#222834] rounded-md">
            <div className="text-xs text-slate-500 mb-1">Technical notes</div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
              {record.technicalNotes || 'No technical notes recorded.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-t border-[#222834] bg-[#12161F]">
          <div>
            {isAdmin && (
              confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-red-300">Delete permanently?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      await onDelete(record);
                      setDeleting(false);
                      onClose();
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded cursor-pointer"
                  >
                    {deleting ? 'Deleting...' : 'Confirm delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-950/40 border border-red-900/40 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete record
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white bg-[#181D28] border border-[#2A3242] rounded-md transition-colors cursor-pointer"
            >
              Close
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(record);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
              >
                <Edit2 className="w-4 h-4" />
                Edit fitting
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
