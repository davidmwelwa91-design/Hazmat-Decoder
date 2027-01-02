import React, { useEffect, useState } from 'react';
import { Loader2, Save, X } from 'lucide-react';
import { EquipmentPartInput, EquipmentPartRecord } from '../types/equipmentPart';
import { EQUIPMENT_SYSTEM_GROUPS } from '../lib/equipmentPartExtractor';

interface EquipmentPartFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialRecord?: EquipmentPartRecord | null;
  defaultMake?: string;
  defaultModel?: string;
  onClose: () => void;
  onSubmit: (input: EquipmentPartInput, editId?: string) => Promise<void>;
}

export const EquipmentPartFormModal: React.FC<EquipmentPartFormModalProps> = ({
  isOpen,
  mode,
  initialRecord,
  defaultMake = 'KOMATSU',
  defaultModel = 'WA500',
  onClose,
  onSubmit,
}) => {
  const [equipmentMake, setEquipmentMake] = useState(defaultMake);
  const [equipmentModel, setEquipmentModel] = useState(defaultModel);
  const [machineSeries, setMachineSeries] = useState(defaultModel);
  const [itemCode, setItemCode] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [alternatePartNumbersText, setAlternatePartNumbersText] = useState('');
  const [description, setDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [systemGroup, setSystemGroup] = useState<string>(EQUIPMENT_SYSTEM_GROUPS[0]);
  const [stockGroup, setStockGroup] = useState('MOBILE- OTHER SPARES');
  const [procurementType, setProcurementType] = useState('Stocked (Normal)');
  const [brand, setBrand] = useState('KOMATSU');
  const [abcClass, setAbcClass] = useState('C');
  const [movementType, setMovementType] = useState('Slow');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (mode === 'edit' && initialRecord) {
      setEquipmentMake(initialRecord.equipmentMake);
      setEquipmentModel(initialRecord.equipmentModel);
      setMachineSeries(initialRecord.machineSeries || initialRecord.equipmentModel);
      setItemCode(initialRecord.itemCode);
      setPartNumber(initialRecord.partNumber);
      setAlternatePartNumbersText((initialRecord.alternatePartNumbers || []).join(', '));
      setDescription(initialRecord.description);
      setFullDescription(initialRecord.fullDescription);
      setSystemGroup(initialRecord.systemGroup || EQUIPMENT_SYSTEM_GROUPS[0]);
      setStockGroup(initialRecord.stockGroup || 'MOBILE- OTHER SPARES');
      setProcurementType(initialRecord.procurementType || 'Stocked (Normal)');
      setBrand(initialRecord.brand || 'KOMATSU');
      setAbcClass(initialRecord.abcClass || 'C');
      setMovementType(initialRecord.movementType || 'Slow');
      setNotes(initialRecord.notes || '');
    } else {
      setEquipmentMake(defaultMake);
      setEquipmentModel(defaultModel);
      setMachineSeries(defaultModel);
      setItemCode('');
      setPartNumber('');
      setAlternatePartNumbersText('');
      setDescription('');
      setFullDescription('');
      setSystemGroup(EQUIPMENT_SYSTEM_GROUPS[0]);
      setStockGroup('MOBILE- OTHER SPARES');
      setProcurementType('Stocked (Normal)');
      setBrand(defaultMake);
      setAbcClass('C');
      setMovementType('Slow');
      setNotes('');
    }
  }, [isOpen, mode, initialRecord, defaultMake, defaultModel]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!itemCode.trim() && !partNumber.trim()) {
      setError('Enter at least an Item Code or an OEM Part Number.');
      return;
    }
    if (!description.trim() && !fullDescription.trim()) {
      setError('Enter a part description.');
      return;
    }

    const alternatePartNumbers = alternatePartNumbersText
      .split(/[,\n;|]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await onSubmit(
        {
          itemCode: itemCode.trim(),
          partNumber: partNumber.trim(),
          alternatePartNumbers,
          description: (description.trim() || fullDescription.trim()).slice(0, 400),
          fullDescription: (fullDescription.trim() || description.trim()).slice(0, 500),
          equipmentMake: equipmentMake.trim().toUpperCase() || 'KOMATSU',
          equipmentModel: equipmentModel.trim().toUpperCase() || 'WA500',
          machineSeries: machineSeries.trim() || equipmentModel.trim().toUpperCase(),
          systemGroup: systemGroup.trim() || 'Chassis, Guards & Fasteners',
          stockGroup: stockGroup.trim() || 'MOBILE- OTHER SPARES',
          procurementType: procurementType.trim() || 'Unspecified',
          brand: brand.trim() || 'Unspecified',
          abcClass: abcClass.trim(),
          cyclicCode: initialRecord?.cyclicCode || 'Unspecified',
          movementType: movementType.trim() || 'Unspecified',
          erpItemType: initialRecord?.erpItemType || '',
          erpClass: initialRecord?.erpClass || '',
          notes: notes.trim(),
        },
        mode === 'edit' ? initialRecord?.id : undefined,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save equipment part.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="eqp-form-title"
      className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-surface-1 border border-line rounded-lg overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-4">
          <h2 id="eqp-form-title" className="text-lg font-display font-semibold text-text">
            {mode === 'edit' ? 'Edit Equipment Part Record' : 'Add Equipment Maintenance / Service Part'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-text-muted hover:text-text hover:bg-surface-2 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Equipment Make *
              </label>
              <input
                type="text"
                value={equipmentMake}
                onChange={(e) => setEquipmentMake(e.target.value)}
                placeholder="e.g. KOMATSU"
                maxLength={80}
                required
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Equipment Model *
              </label>
              <input
                type="text"
                value={equipmentModel}
                onChange={(e) => setEquipmentModel(e.target.value)}
                placeholder="e.g. WA500"
                maxLength={80}
                required
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Series / Sub-Model
              </label>
              <input
                type="text"
                value={machineSeries}
                onChange={(e) => setMachineSeries(e.target.value)}
                placeholder="e.g. WA500-6"
                maxLength={80}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                ERP Item Code
              </label>
              <input
                type="text"
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                placeholder="e.g. F69558 or WA500250+"
                maxLength={80}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Exact OEM / Reference Part Number
              </label>
              <input
                type="text"
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
                placeholder="e.g. 721-32-15131"
                maxLength={80}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">
              Alternate / Supersession Part Numbers (comma-separated)
            </label>
            <input
              type="text"
              value={alternatePartNumbersText}
              onChange={(e) => setAlternatePartNumbersText(e.target.value)}
              placeholder="e.g. 425-06-33670"
              className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">
              Part Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. ACCUMULATOR; HYD; UNDER CAB; KOMATSU"
              maxLength={400}
              required
              className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">
              Full Technical / ERP Description
            </label>
            <textarea
              value={fullDescription}
              onChange={(e) => setFullDescription(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Exact full specification string used for RFQs and supplier ordering"
              className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm font-mono text-text focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                System Group
              </label>
              <select
                value={systemGroup}
                onChange={(e) => setSystemGroup(e.target.value)}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              >
                {EQUIPMENT_SYSTEM_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Brand / OEM
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                maxLength={80}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Procurement Type
              </label>
              <select
                value={procurementType}
                onChange={(e) => setProcurementType(e.target.value)}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              >
                <option value="Stocked (Normal)">Stocked (Normal)</option>
                <option value="Indent Item">Indent Item</option>
                <option value="Cross Reference">Cross Reference</option>
                <option value="Service Kit">Service Kit</option>
                <option value="Unspecified">Unspecified</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Stock Group
              </label>
              <input
                type="text"
                value={stockGroup}
                onChange={(e) => setStockGroup(e.target.value)}
                maxLength={80}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                ABC Class
              </label>
              <input
                type="text"
                value={abcClass}
                onChange={(e) => setAbcClass(e.target.value)}
                maxLength={80}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-muted mb-1">
                Movement Type
              </label>
              <input
                type="text"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value)}
                maxLength={40}
                className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-muted mb-1">
              Notes / Fleet Cross-References
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              placeholder="Optional cross-references, machine serial constraints, or kit notes"
              className="w-full px-3 py-2 bg-surface-0 border border-line rounded-md text-sm text-text focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="pt-3 border-t border-line flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-text-muted hover:text-text bg-surface-2 hover:bg-line border border-line rounded-md cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md cursor-pointer transition-colors disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{mode === 'edit' ? 'Save Changes' : 'Add Part'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
