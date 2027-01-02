import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, withFirestoreRetry } from '../firebase';
import {
  EquipmentPartInput,
  EquipmentPartRecord,
} from '../../types/equipmentPart';
import { KOMATSU_WA500_PARTS } from '../../data/komatsuWa500Parts';
import {
  cleanStr,
  isValidFirestoreDocId,
  shortHash,
} from './catalogueCore';
import {
  patchCachedEquipmentPart,
  removeCachedEquipmentPart,
} from '../localCache';

export const EQUIPMENT_PART_LIMITS = {
  id: 128,
  itemCode: 80,
  partNumber: 80,
  alternatePartNumbersMax: 10,
  description: 400,
  fullDescription: 500,
  equipmentMake: 80,
  equipmentModel: 80,
  machineSeries: 80,
  systemGroup: 80,
  stockGroup: 80,
  procurementType: 80,
  brand: 80,
  abcClass: 80,
  cyclicCode: 80,
  movementType: 40,
  erpItemType: 20,
  erpClass: 40,
  notes: 500,
} as const;

export function makeDeterministicEquipmentPartId(
  input: Pick<EquipmentPartInput, 'equipmentMake' | 'equipmentModel' | 'itemCode' | 'partNumber'>,
): string {
  const make = cleanStr(input.equipmentMake || 'EQUIP', 24)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const model = cleanStr(input.equipmentModel || 'GEN', 24)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const rawKey = cleanStr(input.itemCode || input.partNumber || 'PART', 40);
  const slug = rawKey
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const hash = shortHash(`${make}|${model}|${input.itemCode}|${input.partNumber}`);
  return `eqp_${make || 'EQ'}_${model || 'GEN'}_${slug || 'ITEM'}_${hash}`.slice(
    0,
    EQUIPMENT_PART_LIMITS.id,
  );
}

export function sanitizeEquipmentPartInput(
  input: EquipmentPartInput,
): EquipmentPartInput {
  const itemCode = cleanStr(input.itemCode, EQUIPMENT_PART_LIMITS.itemCode);
  const partNumber = cleanStr(input.partNumber, EQUIPMENT_PART_LIMITS.partNumber);
  if (!itemCode && !partNumber) {
    throw new Error('At least an Item Code or OEM Part Number is required.');
  }

  const alternatePartNumbers = Array.isArray(input.alternatePartNumbers)
    ? Array.from(
        new Set(
          input.alternatePartNumbers
            .map((v) => cleanStr(v, EQUIPMENT_PART_LIMITS.partNumber))
            .filter((v) => v && v.toUpperCase() !== partNumber.toUpperCase()),
        ),
      ).slice(0, EQUIPMENT_PART_LIMITS.alternatePartNumbersMax)
    : [];

  const fullDescription =
    cleanStr(input.fullDescription, EQUIPMENT_PART_LIMITS.fullDescription) ||
    cleanStr(input.description, EQUIPMENT_PART_LIMITS.fullDescription) ||
    itemCode ||
    partNumber;

  const description =
    cleanStr(input.description, EQUIPMENT_PART_LIMITS.description) ||
    fullDescription.slice(0, EQUIPMENT_PART_LIMITS.description);

  const equipmentMake =
    cleanStr(input.equipmentMake, EQUIPMENT_PART_LIMITS.equipmentMake).toUpperCase() ||
    'KOMATSU';
  const equipmentModel =
    cleanStr(input.equipmentModel, EQUIPMENT_PART_LIMITS.equipmentModel).toUpperCase() ||
    'WA500';
  const machineSeries =
    cleanStr(input.machineSeries, EQUIPMENT_PART_LIMITS.machineSeries) ||
    equipmentModel;

  return {
    itemCode,
    partNumber,
    alternatePartNumbers,
    description,
    fullDescription,
    equipmentMake,
    equipmentModel,
    machineSeries,
    systemGroup: cleanStr(input.systemGroup, EQUIPMENT_PART_LIMITS.systemGroup) || 'Chassis, Guards & Fasteners',
    stockGroup: cleanStr(input.stockGroup, EQUIPMENT_PART_LIMITS.stockGroup) || 'MOBILE- OTHER SPARES',
    procurementType: cleanStr(input.procurementType, EQUIPMENT_PART_LIMITS.procurementType) || 'Unspecified',
    brand: cleanStr(input.brand, EQUIPMENT_PART_LIMITS.brand) || 'Unspecified',
    abcClass: cleanStr(input.abcClass, EQUIPMENT_PART_LIMITS.abcClass),
    cyclicCode: cleanStr(input.cyclicCode, EQUIPMENT_PART_LIMITS.cyclicCode) || 'Unspecified',
    movementType: cleanStr(input.movementType, EQUIPMENT_PART_LIMITS.movementType) || 'Unspecified',
    erpItemType: cleanStr(input.erpItemType, EQUIPMENT_PART_LIMITS.erpItemType),
    erpClass: cleanStr(input.erpClass, EQUIPMENT_PART_LIMITS.erpClass),
    notes: cleanStr(input.notes, EQUIPMENT_PART_LIMITS.notes),
  };
}

export function buildLocalKomatsuWa500Records(): EquipmentPartRecord[] {
  return KOMATSU_WA500_PARTS.map((item) => {
    const sanitized = sanitizeEquipmentPartInput(item);
    return {
      id: makeDeterministicEquipmentPartId(sanitized),
      ...sanitized,
      createdBy: 'local-seed',
    };
  });
}

export async function fetchEquipmentPartsCount(): Promise<number> {
  try {
    const snap = await withFirestoreRetry(() =>
      getCountFromServer(collection(db, 'equipmentParts')),
    );
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'equipmentParts');
  }
}

export async function fetchEquipmentPartsIndex(): Promise<EquipmentPartRecord[]> {
  try {
    const q = query(collection(db, 'equipmentParts'), orderBy('itemCode', 'asc'));
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<EquipmentPartRecord, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'equipmentParts');
  }
}

export async function createEquipmentPart(
  input: EquipmentPartInput,
): Promise<EquipmentPartRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const sanitized = sanitizeEquipmentPartInput(input);
  const id = makeDeterministicEquipmentPartId(sanitized);
  if (!isValidFirestoreDocId(id)) {
    throw new Error('Generated equipment part document ID is invalid.');
  }

  const ref = doc(db, 'equipmentParts', id);
  const path = `equipmentParts/${id}`;

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        ...sanitized,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    const saved: EquipmentPartRecord = {
      ...(fresh.data() as Omit<EquipmentPartRecord, 'id'>),
      id,
    };
    void patchCachedEquipmentPart(saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateEquipmentPart(
  id: string,
  input: EquipmentPartInput,
): Promise<EquipmentPartRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  if (!isValidFirestoreDocId(id)) {
    throw new Error('Invalid equipment part ID.');
  }

  const sanitized = sanitizeEquipmentPartInput(input);
  const ref = doc(db, 'equipmentParts', id);
  const path = `equipmentParts/${id}`;

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        ...sanitized,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    const saved: EquipmentPartRecord = {
      ...(fresh.data() as Omit<EquipmentPartRecord, 'id'>),
      id,
    };
    void patchCachedEquipmentPart(saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEquipmentPart(id: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  const path = `equipmentParts/${id}`;
  try {
    await deleteDoc(doc(db, 'equipmentParts', id));
    void removeCachedEquipmentPart(id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkImportEquipmentParts(
  inputs: EquipmentPartInput[],
  existingParts: EquipmentPartRecord[] = [],
  onProgress?: (stage: string, processed: number, total: number) => void,
): Promise<{ inserted: number; updated: number; skipped: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const existingById = new Map<string, EquipmentPartRecord>();
  const existingByKey = new Map<string, EquipmentPartRecord>();
  for (const p of existingParts) {
    existingById.set(p.id, p);
    const key = `${p.equipmentMake.toUpperCase()}|${p.equipmentModel.toUpperCase()}|${p.itemCode.toUpperCase()}`;
    if (p.itemCode) existingByKey.set(key, p);
  }

  const deduped = new Map<
    string,
    { id: string; payload: EquipmentPartInput; existing?: EquipmentPartRecord }
  >();
  let skipped = 0;

  for (const raw of inputs) {
    try {
      const sanitized = sanitizeEquipmentPartInput(raw);
      const key = `${sanitized.equipmentMake.toUpperCase()}|${sanitized.equipmentModel.toUpperCase()}|${sanitized.itemCode.toUpperCase()}`;
      const existing =
        (sanitized.itemCode ? existingByKey.get(key) : undefined) ||
        existingById.get(makeDeterministicEquipmentPartId(sanitized));
      const docId = existing?.id || makeDeterministicEquipmentPartId(sanitized);
      if (!isValidFirestoreDocId(docId)) {
        skipped++;
        continue;
      }
      deduped.set(docId, { id: docId, payload: sanitized, existing });
    } catch {
      skipped++;
    }
  }

  const entries = Array.from(deduped.values());
  let inserted = 0;
  let updated = 0;
  const CHUNK_SIZE = 320;

  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    let chunkOps = 0;

    for (const item of chunk) {
      const ref = doc(db, 'equipmentParts', item.id);
      if (item.existing) {
        const unchanged =
          item.existing.itemCode === item.payload.itemCode &&
          item.existing.partNumber === item.payload.partNumber &&
          item.existing.description === item.payload.description &&
          item.existing.fullDescription === item.payload.fullDescription &&
          item.existing.equipmentMake === item.payload.equipmentMake &&
          item.existing.equipmentModel === item.payload.equipmentModel &&
          item.existing.machineSeries === item.payload.machineSeries &&
          item.existing.systemGroup === item.payload.systemGroup &&
          item.existing.procurementType === item.payload.procurementType &&
          item.existing.brand === item.payload.brand &&
          JSON.stringify(item.existing.alternatePartNumbers || []) ===
            JSON.stringify(item.payload.alternatePartNumbers);
        if (unchanged) {
          skipped++;
          continue;
        }
        batch.update(ref, {
          ...item.payload,
          updatedAt: serverTimestamp(),
        });
        updated++;
        chunkOps++;
      } else {
        batch.set(ref, {
          id: item.id,
          ...item.payload,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        inserted++;
        chunkOps++;
      }
    }

    if (chunkOps > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'equipmentParts');
      }
    }
    onProgress?.(
      'Syncing Equipment Maintenance & Service Parts to Firestore...',
      Math.min(i + chunk.length, entries.length),
      entries.length,
    );
  }

  return { inserted, updated, skipped };
}

export async function syncDefaultKomatsuWa500Catalogue(
  existingParts: EquipmentPartRecord[] = [],
  onProgress?: (stage: string, processed: number, total: number) => void,
): Promise<{ inserted: number; updated: number; skipped: number }> {
  return bulkImportEquipmentParts(KOMATSU_WA500_PARTS, existingParts, onProgress);
}
