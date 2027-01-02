import { EquipmentPartRecord } from '../types/equipmentPart';
import { normalizeLookupCode } from '../lib/equipmentPartExtractor';

export type ServiceIntervalHours = 250 | 500 | 1000 | 2000;

export type ServiceKitCategory =
  | 'Engine & Fuel'
  | 'Cooling System'
  | 'Air & Cab Filtration'
  | 'Hydraulics & Breathers'
  | 'Transmission & Axle'
  | 'Lubrication';

export interface ServiceKitLineItem {
  id: string;
  category: ServiceKitCategory;
  name: string;
  partNumber: string;
  alternatePartNumbers?: string[];
  qty: number;
  unit?: string;
  notes?: string;
}

export interface EquipmentServiceKitSpec {
  id: string;
  equipmentMake: string;
  equipmentModel: string;
  series: string;
  seriesLabel: string;
  intervalHours: ServiceIntervalHours;
  kitItemCode: string;
  title: string;
  summary: string;
  items: ServiceKitLineItem[];
}

export interface ResolvedServiceKitItem extends ServiceKitLineItem {
  matchedPart: EquipmentPartRecord | null;
}

export const SERVICE_KIT_CATEGORY_ORDER: ServiceKitCategory[] = [
  'Engine & Fuel',
  'Cooling System',
  'Air & Cab Filtration',
  'Hydraulics & Breathers',
  'Transmission & Axle',
  'Lubrication',
];

const WA500_3_250HR_ITEMS: ServiceKitLineItem[] = [
  {
    id: 'w3-250-eng-oil',
    category: 'Engine & Fuel',
    name: 'Engine Oil Filter Element',
    partNumber: '600-211-1340',
    alternatePartNumbers: ['600-211-1231'],
    qty: 1,
    notes: 'SA6D140E-3 engine oil service',
  },
  {
    id: 'w3-250-fuel-pre',
    category: 'Engine & Fuel',
    name: 'Fuel Water Separator / Pre-Filter',
    partNumber: '600-319-4500',
    qty: 1,
    notes: 'Water separator & sediment bowl check/replace',
  },
  {
    id: 'w3-250-coolant',
    category: 'Cooling System',
    name: 'Coolant Corrosion Resistor Filter',
    partNumber: '600-411-1171',
    alternatePartNumbers: ['600-411-1581'],
    qty: 1,
    notes: 'Check DCA additive concentration / replace per schedule',
  },
  {
    id: 'w3-250-grease',
    category: 'Lubrication',
    name: 'Heavy-Duty Lithium Grease Cartridge',
    partNumber: 'SYG2-1000LI-A',
    qty: 2,
    unit: 'cartridge',
    notes: 'Boom, bucket, articulation & steering cylinder pins',
  },
];

const WA500_3_500HR_ITEMS: ServiceKitLineItem[] = [
  {
    id: 'w3-500-eng-oil',
    category: 'Engine & Fuel',
    name: 'Engine Oil Filter Element',
    partNumber: '600-211-1340',
    alternatePartNumbers: ['600-211-1231'],
    qty: 1,
    notes: 'Replace with engine oil change',
  },
  {
    id: 'w3-500-fuel-main',
    category: 'Engine & Fuel',
    name: 'Main Fuel Filter Cartridge',
    partNumber: '600-311-3510',
    qty: 1,
    notes: 'High-efficiency fuel injection protection',
  },
  {
    id: 'w3-500-fuel-pre',
    category: 'Engine & Fuel',
    name: 'Fuel Pre-Filter / Water Separator',
    partNumber: '600-319-4500',
    qty: 1,
  },
  {
    id: 'w3-500-coolant',
    category: 'Cooling System',
    name: 'Coolant Corrosion Resistor Filter',
    partNumber: '600-411-1171',
    alternatePartNumbers: ['600-411-1581'],
    qty: 1,
    notes: 'Protects cylinder liners against cavitation & scale',
  },
  {
    id: 'w3-500-hyd-servo',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Pilot / Servo Filter Element',
    partNumber: '712-85-11731',
    qty: 1,
  },
  {
    id: 'w3-500-grease',
    category: 'Lubrication',
    name: 'Heavy-Duty Lithium Grease Cartridge',
    partNumber: 'SYG2-1000LI-A',
    qty: 2,
    unit: 'cartridge',
  },
];

const WA500_3_1000HR_ITEMS: ServiceKitLineItem[] = [
  ...WA500_3_500HR_ITEMS,
  {
    id: 'w3-1000-air-outer',
    category: 'Air & Cab Filtration',
    name: 'Primary (Outer) Air Filter Element',
    partNumber: '600-185-6110',
    alternatePartNumbers: ['600-185-4110'],
    qty: 1,
  },
  {
    id: 'w3-1000-air-inner',
    category: 'Air & Cab Filtration',
    name: 'Safety (Inner) Air Filter Element',
    partNumber: '600-185-6120',
    alternatePartNumbers: ['600-185-4120'],
    qty: 1,
  },
  {
    id: 'w3-1000-cab-fresh',
    category: 'Air & Cab Filtration',
    name: 'Cab Aircon Filter Element (Fresh)',
    partNumber: '421-07-12312',
    qty: 1,
  },
  {
    id: 'w3-1000-cab-recirc',
    category: 'Air & Cab Filtration',
    name: 'Cab A/C Recirculation Filter Element',
    partNumber: '77Z-97-00010',
    alternatePartNumbers: ['77Z-97-00020'],
    qty: 1,
  },
  {
    id: 'w3-1000-trans-filter',
    category: 'Transmission & Axle',
    name: 'Transmission Oil Filter Element',
    partNumber: '421-43-27920',
    qty: 1,
    notes: 'Verify transmission housing cover qty by serial number',
  },
  {
    id: 'w3-1000-breather-hyd',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Tank / Axle Breather Element',
    partNumber: '07030-01030',
    qty: 1,
  },
];

const WA500_3_2000HR_ITEMS: ServiceKitLineItem[] = [
  ...WA500_3_1000HR_ITEMS,
  {
    id: 'w3-2000-hyd-return',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Tank Return Filter Element',
    partNumber: '07063-01383',
    qty: 1,
    notes: 'Replace with full hydraulic oil change',
  },
  {
    id: 'w3-2000-hyd-spin',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic / Brake Control Cartridge Filter',
    partNumber: '425-S05-2760',
    qty: 1,
  },
  {
    id: 'w3-2000-breather-trans',
    category: 'Transmission & Axle',
    name: 'Transmission / Powertrain Breather Assembly',
    partNumber: '419-60-15231',
    qty: 1,
  },
  {
    id: 'w3-2000-strainer-trans',
    category: 'Transmission & Axle',
    name: 'Transmission Oil Strainer',
    partNumber: '426-15-41711',
    qty: 1,
    notes: 'Clean/replace during transmission oil drop',
  },
  {
    id: 'w3-2000-strainer-hyd',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Suction Strainer',
    partNumber: '56B-60-11270',
    qty: 1,
  },
];

const WA500_6_250HR_ITEMS: ServiceKitLineItem[] = [
  {
    id: 'w6-250-eng-oil',
    category: 'Engine & Fuel',
    name: 'Engine Oil Filter (Full-Flow)',
    partNumber: '600-211-1340',
    alternatePartNumbers: ['600-211-1341'],
    qty: 1,
    notes: 'SAA6D140E-5 initial oil filter check / replacement',
  },
  {
    id: 'w6-250-fuel-sep',
    category: 'Engine & Fuel',
    name: 'Fuel Pre-Filter / Water Separator',
    partNumber: '600-319-5410',
    alternatePartNumbers: ['600-319-4500'],
    qty: 1,
  },
  {
    id: 'w6-250-grease',
    category: 'Lubrication',
    name: 'Heavy-Duty Lithium Grease Cartridge',
    partNumber: 'SYG2-1000LI-A',
    qty: 2,
    unit: 'cartridge',
  },
];

const WA500_6_500HR_ITEMS: ServiceKitLineItem[] = [
  {
    id: 'w6-500-eng-oil',
    category: 'Engine & Fuel',
    name: 'Engine Oil Filter (Full-Flow)',
    partNumber: '600-211-1340',
    alternatePartNumbers: ['600-211-1341'],
    qty: 1,
    notes: 'Replace at every 500-hour engine oil service',
  },
  {
    id: 'w6-500-fuel-main',
    category: 'Engine & Fuel',
    name: 'Main High-Pressure Fuel Filter',
    partNumber: '600-311-3841',
    alternatePartNumbers: ['600-311-3510'],
    qty: 1,
    notes: 'Common-rail injector protection (also ERP 45910 on WA500-6R)',
  },
  {
    id: 'w6-500-fuel-pre',
    category: 'Engine & Fuel',
    name: 'Fuel Pre-Filter / Water Separator',
    partNumber: '600-319-5410',
    alternatePartNumbers: ['600-319-4500'],
    qty: 1,
  },
  {
    id: 'w6-500-coolant',
    category: 'Cooling System',
    name: 'Coolant Corrosion Resistor Filter',
    partNumber: '600-411-1171',
    qty: 1,
  },
  {
    id: 'w6-500-hyd-servo',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Pilot / Servo Filter Element',
    partNumber: '712-85-11731',
    qty: 1,
  },
  {
    id: 'w6-500-grease',
    category: 'Lubrication',
    name: 'Heavy-Duty Lithium Grease Cartridge',
    partNumber: 'SYG2-1000LI-A',
    qty: 2,
    unit: 'cartridge',
  },
];

const WA500_6_1000HR_ITEMS: ServiceKitLineItem[] = [
  ...WA500_6_500HR_ITEMS,
  {
    id: 'w6-1000-air-outer',
    category: 'Air & Cab Filtration',
    name: 'Primary (Outer) Air Cleaner Element',
    partNumber: '600-185-6110',
    alternatePartNumbers: ['600-185-4110'],
    qty: 1,
  },
  {
    id: 'w6-1000-air-inner',
    category: 'Air & Cab Filtration',
    name: 'Safety (Inner) Air Cleaner Element',
    partNumber: '600-185-6120',
    alternatePartNumbers: ['600-185-4120'],
    qty: 1,
  },
  {
    id: 'w6-1000-cab-fresh',
    category: 'Air & Cab Filtration',
    name: 'Cab Air Filter (Fresh Air)',
    partNumber: '427-07-22120',
    alternatePartNumbers: ['421-07-12312'],
    qty: 1,
  },
  {
    id: 'w6-1000-cab-recirc',
    category: 'Air & Cab Filtration',
    name: 'Cab A/C Recirculation Filter Element',
    partNumber: '77Z-97-00010',
    alternatePartNumbers: ['77Z-97-00020'],
    qty: 1,
  },
  {
    id: 'w6-1000-trans-filter',
    category: 'Transmission & Axle',
    name: 'Transmission / Steering Filter Element',
    partNumber: '424-16-11140',
    alternatePartNumbers: ['421-43-27920'],
    qty: 1,
  },
  {
    id: 'w6-1000-breather-hyd',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Tank Breather Filter',
    partNumber: '07030-01030',
    qty: 1,
  },
];

const WA500_6_2000HR_ITEMS: ServiceKitLineItem[] = [
  ...WA500_6_1000HR_ITEMS,
  {
    id: 'w6-2000-hyd-return',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Tank Return Filter Element',
    partNumber: '209-60-77530',
    alternatePartNumbers: ['07063-01383', '426-60-65230'],
    qty: 1,
    notes: 'Full hydraulic system return element (also ERP 45914 on WA500-6R)',
  },
  {
    id: 'w6-2000-hyd-brake',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic / Brake Control Cartridge',
    partNumber: '425-S05-2760',
    qty: 1,
  },
  {
    id: 'w6-2000-breather-trans',
    category: 'Transmission & Axle',
    name: 'Transmission / Axle Breather Assembly',
    partNumber: '419-60-15231',
    qty: 1,
  },
  {
    id: 'w6-2000-strainer-trans',
    category: 'Transmission & Axle',
    name: 'Transmission Oil Strainer',
    partNumber: '426-15-41711',
    qty: 1,
  },
  {
    id: 'w6-2000-strainer-hyd',
    category: 'Hydraulics & Breathers',
    name: 'Hydraulic Tank Suction Strainer',
    partNumber: '56B-60-11270',
    qty: 1,
  },
];

export const EQUIPMENT_SERVICE_KITS: EquipmentServiceKitSpec[] = [
  {
    id: 'komatsu-wa500-3-250',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-3',
    seriesLabel: 'Komatsu WA500-3 (SA6D140E-3)',
    intervalHours: 250,
    kitItemCode: 'WA500250+',
    title: 'WA500-3 250 Hour Service Kit',
    summary: 'Minor lubrication, engine oil filter, water separator, and coolant check.',
    items: WA500_3_250HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-3-500',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-3',
    seriesLabel: 'Komatsu WA500-3 (SA6D140E-3)',
    intervalHours: 500,
    kitItemCode: 'WA500500+',
    title: 'WA500-3 500 Hour Service Kit',
    summary: 'Standard engine oil, primary & main fuel filters, coolant filter, and servo element.',
    items: WA500_3_500HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-3-1000',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-3',
    seriesLabel: 'Komatsu WA500-3 (SA6D140E-3)',
    intervalHours: 1000,
    kitItemCode: 'WA5001000+',
    title: 'WA500-3 1000 Hour Service Kit',
    summary: 'Includes all 500 HR items plus outer/inner air filters, cab filters, transmission filter, and breather.',
    items: WA500_3_1000HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-3-2000',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-3',
    seriesLabel: 'Komatsu WA500-3 (SA6D140E-3)',
    intervalHours: 2000,
    kitItemCode: 'WA5002000+',
    title: 'WA500-3 2000 Hour Service Kit',
    summary: 'Full major service: all 1000 HR items plus hydraulic return, brake control cartridge, breathers, and strainers.',
    items: WA500_3_2000HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-6-250',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-6',
    seriesLabel: 'Komatsu WA500-6 / WA500-6R (SAA6D140E-5)',
    intervalHours: 250,
    kitItemCode: 'WA500250A+',
    title: 'WA500-6 250 Hour Service Kit',
    summary: 'Minor engine oil filter, water separator check/service, and pin greasing.',
    items: WA500_6_250HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-6-500',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-6',
    seriesLabel: 'Komatsu WA500-6 / WA500-6R (SAA6D140E-5)',
    intervalHours: 500,
    kitItemCode: 'WA500500A+',
    title: 'WA500-6 500 Hour Service Kit',
    summary: 'Standard engine oil, high-pressure & suction fuel filters, coolant filter, and servo element.',
    items: WA500_6_500HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-6-1000',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-6',
    seriesLabel: 'Komatsu WA500-6 / WA500-6R (SAA6D140E-5)',
    intervalHours: 1000,
    kitItemCode: 'WA5001000A+',
    title: 'WA500-6 1000 Hour Service Kit',
    summary: 'Includes all 500 HR items plus outer/inner air filters, cab filters, transmission filter, and tank breather.',
    items: WA500_6_1000HR_ITEMS,
  },
  {
    id: 'komatsu-wa500-6-2000',
    equipmentMake: 'KOMATSU',
    equipmentModel: 'WA500',
    series: 'WA500-6',
    seriesLabel: 'Komatsu WA500-6 / WA500-6R (SAA6D140E-5)',
    intervalHours: 2000,
    kitItemCode: 'WA5002000A+',
    title: 'WA500-6 2000 Hour Service Kit',
    summary: 'Full major service: all 1000 HR items plus hydraulic return filter, brake cartridge, breathers, and strainers.',
    items: WA500_6_2000HR_ITEMS,
  },
  // CATERPILLAR 980H / 980K
  {
    id: 'cat-980-500',
    equipmentMake: 'CATERPILLAR',
    equipmentModel: '980',
    series: '980H / 980K',
    seriesLabel: 'Caterpillar 980H / 980K Wheel Loader (C15 / C13)',
    intervalHours: 500,
    kitItemCode: 'CAT980500+',
    title: 'CAT 980H / 980K 500 Hour Service Kit',
    summary: 'Engine oil, secondary fuel, water separator, and hydraulic return filter kit.',
    items: [
      { id: 'c980-500-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter Spin-On', partNumber: '1R-1808', alternatePartNumbers: ['1R-0716'], qty: 1 },
      { id: 'c980-500-fuel2', category: 'Engine & Fuel', name: 'Secondary Fuel Filter (2-Micron)', partNumber: '1R-0749', alternatePartNumbers: ['1R-0751'], qty: 1 },
      { id: 'c980-500-sep', category: 'Engine & Fuel', name: 'Fuel Water Separator', partNumber: '326-1644', qty: 1 },
      { id: 'c980-500-hyd', category: 'Hydraulics & Breathers', name: 'Hydraulic Return Filter', partNumber: '1R-0777', qty: 1 },
    ],
  },
  {
    id: 'cat-980-1000',
    equipmentMake: 'CATERPILLAR',
    equipmentModel: '980',
    series: '980H / 980K',
    seriesLabel: 'Caterpillar 980H / 980K Wheel Loader (C15 / C13)',
    intervalHours: 1000,
    kitItemCode: 'CAT9801000+',
    title: 'CAT 980H / 980K 1000 Hour Service Kit',
    summary: 'Full filtration kit including 500 HR filters plus outer/inner air and cab filters.',
    items: [
      { id: 'c980-1000-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter Spin-On', partNumber: '1R-1808', alternatePartNumbers: ['1R-0716'], qty: 1 },
      { id: 'c980-1000-fuel2', category: 'Engine & Fuel', name: 'Secondary Fuel Filter (2-Micron)', partNumber: '1R-0749', alternatePartNumbers: ['1R-0751'], qty: 1 },
      { id: 'c980-1000-sep', category: 'Engine & Fuel', name: 'Fuel Water Separator', partNumber: '326-1644', qty: 1 },
      { id: 'c980-1000-hyd', category: 'Hydraulics & Breathers', name: 'Hydraulic Return Filter', partNumber: '1R-0777', qty: 1 },
      { id: 'c980-1000-airo', category: 'Air & Cab Filtration', name: 'Primary Air Filter Element', partNumber: '131-8822', qty: 1 },
      { id: 'c980-1000-airi', category: 'Air & Cab Filtration', name: 'Safety Air Filter Element', partNumber: '131-8821', qty: 1 },
      { id: 'c980-1000-cab', category: 'Air & Cab Filtration', name: 'Cab Air Filter', partNumber: '245-7823', qty: 1 },
    ],
  },
  // CATERPILLAR 336D / 336E
  {
    id: 'cat-336-500',
    equipmentMake: 'CATERPILLAR',
    equipmentModel: '336',
    series: '336D / 336E',
    seriesLabel: 'Caterpillar 336D / 336E Excavator (C9)',
    intervalHours: 500,
    kitItemCode: 'CAT336500+',
    title: 'CAT 336D / 336E 500 Hour Service Kit',
    summary: 'Engine oil, fuel, water separator, and hydraulic filtration kit.',
    items: [
      { id: 'c336-500-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter Spin-On', partNumber: '1R-1808', qty: 1 },
      { id: 'c336-500-fuel', category: 'Engine & Fuel', name: 'Secondary Fuel Filter', partNumber: '1R-0749', qty: 1 },
      { id: 'c336-500-sep', category: 'Engine & Fuel', name: 'Fuel Water Separator', partNumber: '326-1644', qty: 1 },
      { id: 'c336-500-hyd', category: 'Hydraulics & Breathers', name: 'Hydraulic Return Filter', partNumber: '1R-0777', qty: 1 },
    ],
  },
  {
    id: 'cat-336-1000',
    equipmentMake: 'CATERPILLAR',
    equipmentModel: '336',
    series: '336D / 336E',
    seriesLabel: 'Caterpillar 336D / 336E Excavator (C9)',
    intervalHours: 1000,
    kitItemCode: 'CAT3361000+',
    title: 'CAT 336D / 336E 1000 Hour Service Kit',
    summary: 'Full 1000 HR filtration kit including air & cab elements.',
    items: [
      { id: 'c336-1000-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter Spin-On', partNumber: '1R-1808', qty: 1 },
      { id: 'c336-1000-fuel', category: 'Engine & Fuel', name: 'Secondary Fuel Filter', partNumber: '1R-0749', qty: 1 },
      { id: 'c336-1000-sep', category: 'Engine & Fuel', name: 'Fuel Water Separator', partNumber: '326-1644', qty: 1 },
      { id: 'c336-1000-hyd', category: 'Hydraulics & Breathers', name: 'Hydraulic Return Filter', partNumber: '1R-0777', qty: 1 },
      { id: 'c336-1000-airo', category: 'Air & Cab Filtration', name: 'Primary Air Filter Element', partNumber: '131-8822', qty: 1 },
      { id: 'c336-1000-airi', category: 'Air & Cab Filtration', name: 'Safety Air Filter Element', partNumber: '131-8821', qty: 1 },
      { id: 'c336-1000-cab', category: 'Air & Cab Filtration', name: 'Cab Air Filter', partNumber: '245-7823', qty: 1 },
    ],
  },
  // HITACHI ZX470-5G
  {
    id: 'hitachi-zx470-500',
    equipmentMake: 'HITACHI',
    equipmentModel: 'ZX470',
    series: 'ZX470-5G',
    seriesLabel: 'Hitachi ZX470-5G Excavator (Isuzu 6WG1)',
    intervalHours: 500,
    kitItemCode: 'ZX470500+',
    title: 'Hitachi ZX470-5G 500 Hour Service Kit',
    summary: 'Engine oil, fuel, and hydraulic pilot filter kit.',
    items: [
      { id: 'zx470-500-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter Element', partNumber: '4658521', qty: 1 },
      { id: 'zx470-500-fuel', category: 'Engine & Fuel', name: 'Main Fuel Filter Element', partNumber: '4649267', qty: 1 },
      { id: 'zx470-500-sep', category: 'Engine & Fuel', name: 'Fuel Pre-Filter / Separator', partNumber: '4679981', qty: 1 },
      { id: 'zx470-500-pilot', category: 'Hydraulics & Breathers', name: 'Hydraulic Pilot Filter Element', partNumber: '4448402', qty: 1 },
    ],
  },
  {
    id: 'hitachi-zx470-1000',
    equipmentMake: 'HITACHI',
    equipmentModel: 'ZX470',
    series: 'ZX470-5G',
    seriesLabel: 'Hitachi ZX470-5G Excavator (Isuzu 6WG1)',
    intervalHours: 1000,
    kitItemCode: 'ZX4701000+',
    title: 'Hitachi ZX470-5G 1000 Hour Service Kit',
    summary: '500 HR kit plus hydraulic return filter element.',
    items: [
      { id: 'zx470-1000-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter Element', partNumber: '4658521', qty: 1 },
      { id: 'zx470-1000-fuel', category: 'Engine & Fuel', name: 'Main Fuel Filter Element', partNumber: '4649267', qty: 1 },
      { id: 'zx470-1000-sep', category: 'Engine & Fuel', name: 'Fuel Pre-Filter / Separator', partNumber: '4679981', qty: 1 },
      { id: 'zx470-1000-pilot', category: 'Hydraulics & Breathers', name: 'Hydraulic Pilot Filter Element', partNumber: '4448402', qty: 1 },
      { id: 'zx470-1000-ret', category: 'Hydraulics & Breathers', name: 'Hydraulic Return Filter Element', partNumber: '4661289', qty: 1 },
    ],
  },
  // VOLVO L220G / L220H
  {
    id: 'volvo-l220-500',
    equipmentMake: 'VOLVO',
    equipmentModel: 'L220',
    series: 'L220G / L220H',
    seriesLabel: 'Volvo L220G / L220H Wheel Loader (D13)',
    intervalHours: 500,
    kitItemCode: 'VL220500+',
    title: 'Volvo L220G / L220H 500 Hour Service Kit',
    summary: 'Engine oil, fuel, and water separator kit for Volvo D13 engines.',
    items: [
      { id: 'vl220-500-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter (Long-Life)', partNumber: '21707132', qty: 2 },
      { id: 'vl220-500-fuel', category: 'Engine & Fuel', name: 'Main Fuel Filter Spin-On', partNumber: '20430751', qty: 1 },
      { id: 'vl220-500-sep', category: 'Engine & Fuel', name: 'Fuel Water Separator', partNumber: '20976003', qty: 1 },
    ],
  },
  {
    id: 'volvo-l220-1000',
    equipmentMake: 'VOLVO',
    equipmentModel: 'L220',
    series: 'L220G / L220H',
    seriesLabel: 'Volvo L220G / L220H Wheel Loader (D13)',
    intervalHours: 1000,
    kitItemCode: 'VL2201000+',
    title: 'Volvo L220G / L220H 1000 Hour Service Kit',
    summary: '500 HR kit plus air filter element and hydraulic return filter.',
    items: [
      { id: 'vl220-1000-oil', category: 'Engine & Fuel', name: 'Engine Oil Filter (Long-Life)', partNumber: '21707132', qty: 2 },
      { id: 'vl220-1000-fuel', category: 'Engine & Fuel', name: 'Main Fuel Filter Spin-On', partNumber: '20430751', qty: 1 },
      { id: 'vl220-1000-sep', category: 'Engine & Fuel', name: 'Fuel Water Separator', partNumber: '20976003', qty: 1 },
      { id: 'vl220-1000-air', category: 'Air & Cab Filtration', name: 'Primary Air Filter Element', partNumber: '11110683', qty: 1 },
      { id: 'vl220-1000-hyd', category: 'Hydraulics & Breathers', name: 'Hydraulic Return Filter Element', partNumber: '14530989', qty: 1 },
    ],
  },
];

export function findServiceKitSpecForPart(
  part: Pick<EquipmentPartRecord, 'itemCode' | 'description' | 'machineSeries'>,
): EquipmentServiceKitSpec | null {
  const code = (part.itemCode || '').trim().toUpperCase();
  if (code) {
    const byCode = EQUIPMENT_SERVICE_KITS.find((k) => k.kitItemCode.toUpperCase() === code);
    if (byCode) return byCode;
  }
  const desc = (part.description || '').toUpperCase();
  const intervalMatch = desc.match(/\b(250|500|1000|2000)\s*HR\b/);
  if (!intervalMatch) return null;
  const interval = Number(intervalMatch[1]) as ServiceIntervalHours;
  const series = /WA500-6/i.test(desc) || /WA500-6/i.test(part.machineSeries || '')
    ? 'WA500-6'
    : 'WA500-3';
  return EQUIPMENT_SERVICE_KITS.find((k) => k.series === series && k.intervalHours === interval) ?? null;
}

export function resolveServiceKitItems(
  kit: EquipmentServiceKitSpec,
  catalogueParts: EquipmentPartRecord[],
): ResolvedServiceKitItem[] {
  const byNormPn = new Map<string, EquipmentPartRecord>();
  for (const p of catalogueParts) {
    if (p.partNumber) {
      const n = normalizeLookupCode(p.partNumber);
      if (n && !byNormPn.has(n)) byNormPn.set(n, p);
    }
    for (const alt of p.alternatePartNumbers || []) {
      const n = normalizeLookupCode(alt);
      if (n && !byNormPn.has(n)) byNormPn.set(n, p);
    }
  }

  return kit.items.map((item) => {
    const candidates = [item.partNumber, ...(item.alternatePartNumbers || [])];
    let matchedPart: EquipmentPartRecord | null = null;
    for (const pn of candidates) {
      const hit = byNormPn.get(normalizeLookupCode(pn));
      if (hit) {
        matchedPart = hit;
        break;
      }
    }
    return {
      ...item,
      matchedPart,
    };
  });
}
