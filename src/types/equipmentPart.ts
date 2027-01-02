export type EquipmentSystemGroup =
  | 'Filters & Service Kits'
  | 'Engine & Exhaust'
  | 'Hydraulics & Steering'
  | 'Transmission & Driveline'
  | 'Brakes, Axles & Final Drive'
  | 'Bucket, Lip & G.E.T.'
  | 'Cab, HVAC & Electrical'
  | 'Tyres & Wheel Handler'
  | 'Chassis, Guards & Fasteners';

export interface EquipmentPartRecord {
  id: string;
  itemCode: string;
  partNumber: string;
  alternatePartNumbers: string[];
  description: string;
  fullDescription: string;
  equipmentMake: string;
  equipmentModel: string;
  machineSeries: string;
  systemGroup: string;
  stockGroup: string;
  procurementType: string;
  brand: string;
  abcClass: string;
  cyclicCode: string;
  movementType: string;
  erpItemType: string;
  erpClass: string;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type EquipmentPartInput = Omit<
  EquipmentPartRecord,
  'id' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export type EquipmentLookupMatchKind =
  | 'EXACT_PART_NUMBER'
  | 'EXACT_ALTERNATE_PN'
  | 'EXACT_ITEM_CODE'
  | 'AFTERMARKET_CROSS_REF'
  | 'NORMALIZED_CODE'
  | 'PARTIAL';

export interface EquipmentPartLookupMatch {
  part: EquipmentPartRecord;
  matchKind: EquipmentLookupMatchKind;
  matchedValue: string;
  score: number;
}
