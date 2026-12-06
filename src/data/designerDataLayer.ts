import {
  ApprovedCombo,
  CaliperMeasurementInput,
  CrimpSpec,
  DataLayerFitting,
  DataLayerHose,
  DataRecordMeta,
  SealMethod,
  ThreadCandidateMatch,
  VersionedDataLayer,
} from '../types/designer';

export const DATA_LAYER_STORAGE_KEY = 'hydraforge_versioned_data_layer_v1';

const SAMPLE_META: DataRecordMeta = {
  source: 'PLACEHOLDER',
  sourceDoc: 'SAMPLE_DATA_PLACEHOLDER_REV_2026 (Load verified manufacturer tables before production)',
  effectiveDate: '2026-01-01',
  dataVersion: '1.0.0-sample',
};

export const SAMPLE_HOSES: DataLayerHose[] = [
  {
    ...SAMPLE_META,
    id: 'hose-r1-08',
    manufacturer: 'Sample Placeholder Mfg',
    series: 'SAMPLE-1SC',
    partNumber: 'SMP-1SC-08',
    standard: 'SAE 100R1',
    dashSize: 8,
    idMm: 12.7,
    odMm: 19.8,
    workingPressureBar: 160,
    burstPressureBar: 640,
    tempMinC: -40,
    tempMaxC: 100,
    minBendRadiusMm: 180,
    fluidCompat: ['hydraulic_oil', 'mineral_oil'],
    impulseRated: false,
    pressureDeratingByTemp: [
      { tempC: 80, factor: 1.0 },
      { tempC: 100, factor: 0.9 },
    ],
    lengthChangePctAtMaxWp: 2,
    abrasionCover: 'Standard synthetic rubber cover (placeholder)',
  },
  {
    ...SAMPLE_META,
    id: 'hose-2sc-08',
    manufacturer: 'Sample Placeholder Mfg',
    series: 'SAMPLE-2SC',
    partNumber: 'SMP-2SC-08',
    standard: 'EN 857 2SC',
    dashSize: 8,
    idMm: 12.7,
    odMm: 20.6,
    workingPressureBar: 275,
    burstPressureBar: 1100,
    tempMinC: -40,
    tempMaxC: 100,
    minBendRadiusMm: 180,
    fluidCompat: ['hydraulic_oil', 'mineral_oil', 'water_glycol'],
    impulseRated: true,
    pressureDeratingByTemp: [
      { tempC: 80, factor: 1.0 },
      { tempC: 100, factor: 0.92 },
    ],
    lengthChangePctAtMaxWp: 1.5,
    abrasionCover: 'Abrasion-resistant cover (placeholder)',
  },
  {
    ...SAMPLE_META,
    id: 'hose-4sp-12',
    manufacturer: 'Sample Placeholder Mfg',
    series: 'SAMPLE-4SP',
    partNumber: 'SMP-4SP-12',
    standard: 'EN 856 4SP',
    dashSize: 12,
    idMm: 19.0,
    odMm: 32.0,
    workingPressureBar: 350,
    burstPressureBar: 1400,
    tempMinC: -40,
    tempMaxC: 100,
    minBendRadiusMm: 280,
    fluidCompat: ['hydraulic_oil', 'mineral_oil', 'synthetic_ester'],
    impulseRated: true,
    pressureDeratingByTemp: [
      { tempC: 80, factor: 1.0 },
      { tempC: 100, factor: 0.92 },
    ],
    lengthChangePctAtMaxWp: 1.5,
    abrasionCover: 'Heavy abrasion spiral cover (placeholder)',
  },
  {
    ...SAMPLE_META,
    id: 'hose-4sh-12',
    manufacturer: 'Sample Placeholder Mfg',
    series: 'SAMPLE-4SH',
    partNumber: 'SMP-4SH-12',
    standard: 'EN 856 4SH',
    dashSize: 12,
    idMm: 19.0,
    odMm: 32.2,
    workingPressureBar: 420,
    burstPressureBar: 1680,
    tempMinC: -40,
    tempMaxC: 100,
    minBendRadiusMm: 280,
    fluidCompat: ['hydraulic_oil', 'mineral_oil', 'water_glycol', 'synthetic_ester'],
    impulseRated: true,
    pressureDeratingByTemp: [
      { tempC: 80, factor: 1.0 },
      { tempC: 100, factor: 0.92 },
    ],
    lengthChangePctAtMaxWp: 1.5,
    abrasionCover: 'Mining abrasion cover (placeholder)',
  },
  {
    ...SAMPLE_META,
    id: 'hose-4sh-16',
    manufacturer: 'Sample Placeholder Mfg',
    series: 'SAMPLE-4SH',
    partNumber: 'SMP-4SH-16',
    standard: 'EN 856 4SH',
    dashSize: 16,
    idMm: 25.4,
    odMm: 38.7,
    workingPressureBar: 380,
    burstPressureBar: 1520,
    tempMinC: -40,
    tempMaxC: 100,
    minBendRadiusMm: 340,
    fluidCompat: ['hydraulic_oil', 'mineral_oil', 'synthetic_ester'],
    impulseRated: true,
    pressureDeratingByTemp: [
      { tempC: 80, factor: 1.0 },
      { tempC: 100, factor: 0.9 },
    ],
    lengthChangePctAtMaxWp: 1.5,
    abrasionCover: 'Mining abrasion cover (placeholder)',
  },
  {
    ...SAMPLE_META,
    id: 'hose-r15-16',
    manufacturer: 'Sample Placeholder Mfg',
    series: 'SAMPLE-R15',
    partNumber: 'SMP-R15-16',
    standard: 'SAE 100R15',
    dashSize: 16,
    idMm: 25.4,
    odMm: 38.9,
    workingPressureBar: 420,
    burstPressureBar: 1680,
    tempMinC: -40,
    tempMaxC: 121,
    minBendRadiusMm: 330,
    fluidCompat: ['hydraulic_oil', 'mineral_oil', 'water_glycol', 'synthetic_ester'],
    impulseRated: true,
    pressureDeratingByTemp: [
      { tempC: 80, factor: 1.0 },
      { tempC: 100, factor: 0.95 },
      { tempC: 121, factor: 0.88 },
    ],
    lengthChangePctAtMaxWp: 1.0,
    abrasionCover: 'High-heat & impulse 6-wire cover (placeholder)',
  },
];

export const SAMPLE_FITTINGS: DataLayerFitting[] = [
  // -08 Hose-End Fittings
  {
    ...SAMPLE_META,
    id: 'fit-jicf-08-str',
    manufacturerCode: 'SMP-JICF-08-STR',
    description: 'Sample JIC 37° Female Swivel Straight (-08)',
    hoseDash: 8,
    role: 'hose_end',
    connection: {
      standard: 'JIC',
      threadSize: '3/4-16 UNF',
      pitchOrTpi: '16 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 8,
    },
    angleDeg: 0,
    stemType: '2SC-BITE',
    ratedPressureBar: 345,
    deductionMm: 32,
    straightLengthBehindMm: 45,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-jicf-08-90',
    manufacturerCode: 'SMP-JICF-08-90',
    description: 'Sample JIC 37° Female Swivel 90° Elbow (-08)',
    hoseDash: 8,
    role: 'hose_end',
    connection: {
      standard: 'JIC',
      threadSize: '3/4-16 UNF',
      pitchOrTpi: '16 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 8,
    },
    angleDeg: 90,
    stemType: '2SC-BITE',
    ratedPressureBar: 345,
    deductionMm: 52,
    straightLengthBehindMm: 45,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-bsppf-08-str',
    manufacturerCode: 'SMP-BSPPF-08-STR',
    description: 'Sample BSPP 60° Cone Female Swivel Straight (-08)',
    hoseDash: 8,
    role: 'hose_end',
    connection: {
      standard: 'BSPP',
      threadSize: 'G 1/2',
      pitchOrTpi: '14 TPI',
      gender: 'female',
      seatAngleDeg: 60,
      sealMethod: 'flare',
      dashSize: 8,
    },
    angleDeg: 0,
    stemType: '2SC-BITE',
    ratedPressureBar: 345,
    deductionMm: 31,
    straightLengthBehindMm: 45,
    sealMaterial: 'Carbon Steel / NBR O-Ring',
    sealTempMinC: -35,
    sealTempMaxC: 105,
  },
  {
    ...SAMPLE_META,
    id: 'fit-sae45f-08-str',
    manufacturerCode: 'SMP-SAE45F-08-STR',
    description: 'Sample SAE 45° Flare Female Swivel Straight (-08)',
    hoseDash: 8,
    role: 'hose_end',
    connection: {
      standard: 'SAE45',
      threadSize: '3/4-16 UNF',
      pitchOrTpi: '16 TPI',
      gender: 'female',
      seatAngleDeg: 45,
      sealMethod: 'flare',
      dashSize: 8,
    },
    angleDeg: 0,
    stemType: '2SC-BITE',
    ratedPressureBar: 210,
    deductionMm: 33,
    straightLengthBehindMm: 45,
    sealMaterial: 'Brass / Carbon Steel 45° Flare',
    sealTempMinC: -40,
    sealTempMaxC: 120,
  },
  // -12 Hose-End Fittings
  {
    ...SAMPLE_META,
    id: 'fit-jicf-12-str',
    manufacturerCode: 'SMP-JICF-12-STR',
    description: 'Sample JIC 37° Female Swivel Straight (-12)',
    hoseDash: 12,
    role: 'hose_end',
    connection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: '4SH-INTERLOCK',
    ratedPressureBar: 420,
    deductionMm: 42,
    straightLengthBehindMm: 60,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-jicf-12-90',
    manufacturerCode: 'SMP-JICF-12-90',
    description: 'Sample JIC 37° Female Swivel 90° Swept Elbow (-12)',
    hoseDash: 12,
    role: 'hose_end',
    connection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 90,
    stemType: '4SH-INTERLOCK',
    ratedPressureBar: 420,
    deductionMm: 68,
    straightLengthBehindMm: 60,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-orfsf-12-str',
    manufacturerCode: 'SMP-ORFSF-12-STR',
    description: 'Sample SAE ORFS Female Swivel Straight (-12) — Not in 4SH ApprovedCombo',
    hoseDash: 12,
    role: 'hose_end',
    connection: {
      standard: 'ORFS',
      threadSize: '1-3/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'female',
      seatAngleDeg: 0,
      sealMethod: 'oring-face',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: '4SH-INTERLOCK',
    ratedPressureBar: 420,
    deductionMm: 44,
    straightLengthBehindMm: 60,
    sealMaterial: 'Carbon Steel / NBR Face O-Ring',
    sealTempMinC: -35,
    sealTempMaxC: 105,
  },
  {
    ...SAMPLE_META,
    id: 'fit-nptm-12-str',
    manufacturerCode: 'SMP-NPTM-12-STR',
    description: 'Sample NPT Male Rigid Taper Straight (-12, Lower Pressure Rating)',
    hoseDash: 12,
    role: 'hose_end',
    connection: {
      standard: 'NPT',
      threadSize: '3/4 NPT',
      pitchOrTpi: '14 TPI',
      gender: 'male',
      seatAngleDeg: null,
      sealMethod: 'taper-thread',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: '4SH-INTERLOCK',
    ratedPressureBar: 240,
    deductionMm: 38,
    straightLengthBehindMm: 60,
    sealMaterial: 'Carbon Steel Taper Pipe',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-bsppf-12-str',
    manufacturerCode: 'SMP-BSPPF-12-STR',
    description: 'Sample BSPP 60° Cone Female Swivel Straight (-12)',
    hoseDash: 12,
    role: 'hose_end',
    connection: {
      standard: 'BSPP',
      threadSize: 'G 3/4',
      pitchOrTpi: '14 TPI',
      gender: 'female',
      seatAngleDeg: 60,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: '4SH-INTERLOCK',
    ratedPressureBar: 380,
    deductionMm: 41,
    straightLengthBehindMm: 60,
    sealMaterial: 'Carbon Steel 60° Cone',
    sealTempMinC: -40,
    sealTempMaxC: 120,
  },
  // -16 Hose-End Fittings
  {
    ...SAMPLE_META,
    id: 'fit-jicf-16-str',
    manufacturerCode: 'SMP-JICF-16-STR',
    description: 'Sample JIC 37° Female Swivel Straight (-16)',
    hoseDash: 16,
    role: 'hose_end',
    connection: {
      standard: 'JIC',
      threadSize: '1-5/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 16,
    },
    angleDeg: 0,
    stemType: '4SH-INTERLOCK',
    ratedPressureBar: 380,
    deductionMm: 48,
    straightLengthBehindMm: 75,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  // Adapters, Reducers & Elbows
  {
    ...SAMPLE_META,
    id: 'fit-adp-bsppm-jicm-08',
    manufacturerCode: 'SMP-ADP-BSPPM-JICM-08',
    description: 'Sample Adapter G 1/2 BSPP Male (Bonded Seal) to -08 JIC 37° Male',
    hoseDash: 0,
    role: 'adapter',
    connection: {
      standard: 'BSPP',
      threadSize: 'G 1/2',
      pitchOrTpi: '14 TPI',
      gender: 'male',
      seatAngleDeg: 60,
      sealMethod: 'bonded-seal',
      dashSize: 8,
    },
    secondaryConnection: {
      standard: 'JIC',
      threadSize: '3/4-16 UNF',
      pitchOrTpi: '16 TPI',
      gender: 'male',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 8,
    },
    angleDeg: 0,
    stemType: 'ADAPTER',
    ratedPressureBar: 345,
    deductionMm: 0,
    straightLengthBehindMm: 0,
    sealMaterial: 'Carbon Steel / Bonded Dowty NBR',
    sealTempMinC: -30,
    sealTempMaxC: 105,
  },
  {
    ...SAMPLE_META,
    id: 'fit-adp-bsppm-jicm-12',
    manufacturerCode: 'SMP-ADP-BSPPM-JICM-12',
    description: 'Sample Adapter G 3/4 BSPP Male (Bonded Seal) to -12 JIC 37° Male',
    hoseDash: 0,
    role: 'adapter',
    connection: {
      standard: 'BSPP',
      threadSize: 'G 3/4',
      pitchOrTpi: '14 TPI',
      gender: 'male',
      seatAngleDeg: 60,
      sealMethod: 'bonded-seal',
      dashSize: 12,
    },
    secondaryConnection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'male',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: 'ADAPTER',
    ratedPressureBar: 420,
    deductionMm: 0,
    straightLengthBehindMm: 0,
    sealMaterial: 'Carbon Steel / Bonded Dowty NBR',
    sealTempMinC: -30,
    sealTempMaxC: 105,
  },
  {
    ...SAMPLE_META,
    id: 'fit-adp-orbm-jicm-12',
    manufacturerCode: 'SMP-ADP-ORBM-JICM-12',
    description: 'Sample Adapter SAE J1926 ORB -12 Male to -12 JIC 37° Male',
    hoseDash: 0,
    role: 'adapter',
    connection: {
      standard: 'SAE_J1926',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'male',
      seatAngleDeg: null,
      sealMethod: 'oring-boss',
      dashSize: 12,
    },
    secondaryConnection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'male',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: 'ADAPTER',
    ratedPressureBar: 420,
    deductionMm: 0,
    straightLengthBehindMm: 0,
    sealMaterial: 'Carbon Steel / FKM Boss O-Ring',
    sealTempMinC: -25,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-elb-jic-12-90',
    manufacturerCode: 'SMP-ELB-JIC-12-90',
    description: 'Sample Adapter Elbow 90° -12 JIC Male to -12 JIC Female Swivel',
    hoseDash: 0,
    role: 'elbow',
    connection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    secondaryConnection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'male',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 90,
    stemType: 'ADAPTER',
    ratedPressureBar: 350,
    deductionMm: 0,
    straightLengthBehindMm: 0,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
  {
    ...SAMPLE_META,
    id: 'fit-red-jic-16-12',
    manufacturerCode: 'SMP-RED-JIC-16-12',
    description: 'Sample Reducer -16 JIC Female Swivel to -12 JIC Male',
    hoseDash: 0,
    role: 'reducer',
    connection: {
      standard: 'JIC',
      threadSize: '1-5/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'female',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 16,
    },
    secondaryConnection: {
      standard: 'JIC',
      threadSize: '1-1/16-12 UN',
      pitchOrTpi: '12 TPI',
      gender: 'male',
      seatAngleDeg: 37,
      sealMethod: 'flare',
      dashSize: 12,
    },
    angleDeg: 0,
    stemType: 'REDUCER',
    ratedPressureBar: 345,
    deductionMm: 0,
    straightLengthBehindMm: 0,
    sealMaterial: 'Carbon Steel Metal-to-Metal Flare',
    sealTempMinC: -40,
    sealTempMaxC: 125,
  },
];

export const SAMPLE_APPROVED_COMBOS: ApprovedCombo[] = [
  {
    ...SAMPLE_META,
    id: 'combo-r108-jicf08',
    hoseId: 'hose-r1-08',
    fittingId: 'fit-jicf-08-str',
    ferruleId: 'fer-1sc-08',
    assemblyRatedPressureBar: 160,
    notes: 'Placeholder 1-wire combo (no impulse rating stated on standard)',
  },
  {
    ...SAMPLE_META,
    id: 'combo-2sc08-jicf08',
    hoseId: 'hose-2sc-08',
    fittingId: 'fit-jicf-08-str',
    ferruleId: 'fer-2sc-08',
    assemblyRatedPressureBar: 275,
  },
  {
    ...SAMPLE_META,
    id: 'combo-2sc08-jicf08-90',
    hoseId: 'hose-2sc-08',
    fittingId: 'fit-jicf-08-90',
    ferruleId: 'fer-2sc-08',
    assemblyRatedPressureBar: 275,
  },
  {
    ...SAMPLE_META,
    id: 'combo-2sc08-bsppf08',
    hoseId: 'hose-2sc-08',
    fittingId: 'fit-bsppf-08-str',
    ferruleId: 'fer-2sc-08',
    assemblyRatedPressureBar: 275,
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sh12-jicf12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-jicf-12-str',
    ferruleId: 'fer-4sh-12',
    assemblyRatedPressureBar: 420,
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sh12-jicf12-90',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-jicf-12-90',
    ferruleId: 'fer-4sh-12',
    assemblyRatedPressureBar: 420,
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sh12-bsppf12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-bsppf-12-str',
    ferruleId: 'fer-4sh-12',
    assemblyRatedPressureBar: 380,
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sh12-nptm12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-nptm-12-str',
    ferruleId: 'fer-4sh-12',
    assemblyRatedPressureBar: 240,
    notes: 'Placeholder NPT end limits assembly pressure to 240 bar',
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sp12-jicf12',
    hoseId: 'hose-4sp-12',
    fittingId: 'fit-jicf-12-str',
    ferruleId: 'fer-4sp-12',
    assemblyRatedPressureBar: 350,
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sp12-jicf12-90',
    hoseId: 'hose-4sp-12',
    fittingId: 'fit-jicf-12-90',
    ferruleId: 'fer-4sp-12',
    assemblyRatedPressureBar: 350,
    notes: 'Intentionally has NO CrimpSpec placeholder to demonstrate crimp-spec hold',
  },
  {
    ...SAMPLE_META,
    id: 'combo-4sh16-jicf16',
    hoseId: 'hose-4sh-16',
    fittingId: 'fit-jicf-16-str',
    ferruleId: 'fer-4sh-16',
    assemblyRatedPressureBar: 380,
  },
];

export const SAMPLE_CRIMP_SPECS: CrimpSpec[] = [
  {
    ...SAMPLE_META,
    id: 'crp-r108-jicf08',
    hoseId: 'hose-r1-08',
    fittingId: 'fit-jicf-08-str',
    ferruleId: 'fer-1sc-08',
    dieSet: 'DIE-SMP-20',
    machine: 'BenchCrimper-P20',
    crimpDiameterMm: 22.1,
    tolMm: 0.2,
    insertionDepthMm: 27.0,
    skiveRequirement: 'NO-SKIVE (placeholder)',
    assemblySteps: [
      'Clean hose bore and verify square cut.',
      'Mark insertion depth and seat ferrule + stem fully.',
      'Verify die set DIE-SMP-20 on BenchCrimper-P20 and crimp.',
    ],
    inspectionSteps: [
      'Measure crimp OD across 2 planes (placeholder range 21.90-22.30 mm).',
      'Plug/cap ends immediately after inspection.',
    ],
  },
  {
    ...SAMPLE_META,
    id: 'crp-2sc08-jicf08',
    hoseId: 'hose-2sc-08',
    fittingId: 'fit-jicf-08-str',
    ferruleId: 'fer-2sc-08',
    dieSet: 'DIE-SMP-22',
    machine: 'BenchCrimper-P20',
    crimpDiameterMm: 23.4,
    tolMm: 0.2,
    insertionDepthMm: 29.0,
    skiveRequirement: 'NO-SKIVE (placeholder)',
    assemblySteps: [
      'Flush hose bore before assembly.',
      'Seat SMP-JICF-08-STR with fer-2sc-08 to insertion mark.',
      'Crimp using DIE-SMP-22 on BenchCrimper-P20.',
    ],
    inspectionSteps: ['Measure crimp OD across 2 planes (placeholder 23.20-23.60 mm).'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-2sc08-jicf08-90',
    hoseId: 'hose-2sc-08',
    fittingId: 'fit-jicf-08-90',
    ferruleId: 'fer-2sc-08',
    dieSet: 'DIE-SMP-22',
    machine: 'BenchCrimper-P20',
    crimpDiameterMm: 23.4,
    tolMm: 0.2,
    insertionDepthMm: 29.0,
    skiveRequirement: 'NO-SKIVE (placeholder)',
    assemblySteps: ['Set elbow orientation angle prior to crimping with DIE-SMP-22.'],
    inspectionSteps: ['Verify crimp OD and elbow clocking angle.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-2sc08-bsppf08',
    hoseId: 'hose-2sc-08',
    fittingId: 'fit-bsppf-08-str',
    ferruleId: 'fer-2sc-08',
    dieSet: 'DIE-SMP-22',
    machine: 'BenchCrimper-P20',
    crimpDiameterMm: 23.4,
    tolMm: 0.2,
    insertionDepthMm: 29.0,
    skiveRequirement: 'NO-SKIVE (placeholder)',
    assemblySteps: ['Seat BSPP swivel insert with fer-2sc-08 and crimp with DIE-SMP-22.'],
    inspectionSteps: ['Measure crimp OD across 2 planes.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sh12-jicf12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-jicf-12-str',
    ferruleId: 'fer-4sh-12',
    dieSet: 'DIE-SMP-34',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 35.8,
    tolMm: 0.25,
    insertionDepthMm: 43.0,
    skiveRequirement: 'INTERNAL & EXTERNAL SKIVE (placeholder)',
    assemblySteps: [
      'External & internal skive to manufacturer mark before inserting stem.',
      'Seat interlock collar fer-4sh-12 cleanly over wire reinforcement.',
      'Crimp using DIE-SMP-34 on InterlockCrimper-P32.',
    ],
    inspectionSteps: [
      'Measure crimp OD across 2 planes (placeholder 35.55-36.05 mm).',
      'Inspect skive shoulder retention.',
    ],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sh12-jicf12-90',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-jicf-12-90',
    ferruleId: 'fer-4sh-12',
    dieSet: 'DIE-SMP-34',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 35.8,
    tolMm: 0.25,
    insertionDepthMm: 43.0,
    skiveRequirement: 'INTERNAL & EXTERNAL SKIVE (placeholder)',
    assemblySteps: ['Skive and align 90° elbow orientation before crimping with DIE-SMP-34.'],
    inspectionSteps: ['Verify crimp OD across 2 planes and elbow orientation.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sh12-bsppf12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-bsppf-12-str',
    ferruleId: 'fer-4sh-12',
    dieSet: 'DIE-SMP-34',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 35.8,
    tolMm: 0.25,
    insertionDepthMm: 43.0,
    skiveRequirement: 'INTERNAL & EXTERNAL SKIVE (placeholder)',
    assemblySteps: ['Skive and crimp using DIE-SMP-34 on InterlockCrimper-P32.'],
    inspectionSteps: ['Measure crimp OD across 2 planes.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sh12-nptm12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-nptm-12-str',
    ferruleId: 'fer-4sh-12',
    dieSet: 'DIE-SMP-34',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 35.8,
    tolMm: 0.25,
    insertionDepthMm: 43.0,
    skiveRequirement: 'INTERNAL & EXTERNAL SKIVE (placeholder)',
    assemblySteps: ['Skive and crimp using DIE-SMP-34 on InterlockCrimper-P32.'],
    inspectionSteps: ['Measure crimp OD across 2 planes.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sp12-jicf12',
    hoseId: 'hose-4sp-12',
    fittingId: 'fit-jicf-12-str',
    ferruleId: 'fer-4sp-12',
    dieSet: 'DIE-SMP-34',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 35.5,
    tolMm: 0.25,
    insertionDepthMm: 42.0,
    skiveRequirement: 'EXTERNAL SKIVE (placeholder)',
    assemblySteps: ['External skive and crimp with DIE-SMP-34 on InterlockCrimper-P32.'],
    inspectionSteps: ['Measure crimp OD across 2 planes.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sh12-orfsf12',
    hoseId: 'hose-4sh-12',
    fittingId: 'fit-orfsf-12-str',
    ferruleId: 'fer-4sh-12',
    dieSet: 'DIE-SMP-34',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 35.8,
    tolMm: 0.25,
    insertionDepthMm: 43.0,
    skiveRequirement: 'INTERNAL & EXTERNAL SKIVE (placeholder)',
    assemblySteps: ['Skive and crimp using DIE-SMP-34 on InterlockCrimper-P32 (subject to ApprovedCombo/Override policy).'],
    inspectionSteps: ['Measure crimp OD across 2 planes & proof test.'],
  },
  {
    ...SAMPLE_META,
    id: 'crp-4sh16-jicf16',
    hoseId: 'hose-4sh-16',
    fittingId: 'fit-jicf-16-str',
    ferruleId: 'fer-4sh-16',
    dieSet: 'DIE-SMP-42',
    machine: 'InterlockCrimper-P32',
    crimpDiameterMm: 44.2,
    tolMm: 0.3,
    insertionDepthMm: 50.0,
    skiveRequirement: 'INTERNAL & EXTERNAL SKIVE (placeholder)',
    assemblySteps: ['Skive and crimp with DIE-SMP-42 on InterlockCrimper-P32.'],
    inspectionSteps: ['Measure crimp OD across 2 planes.'],
  },
];

export const SAMPLE_DATA_LAYER: VersionedDataLayer = {
  version: '1.0.0-sample',
  updatedAt: '2026-01-01T00:00:00.000Z',
  isSampleData: true,
  hoses: SAMPLE_HOSES,
  fittings: SAMPLE_FITTINGS,
  approvedCombos: SAMPLE_APPROVED_COMBOS,
  crimpSpecs: SAMPLE_CRIMP_SPECS,
};

export function createSampleDataLayer(): VersionedDataLayer {
  return structuredClone(SAMPLE_DATA_LAYER);
}

export function isUsingSampleData(layer: VersionedDataLayer): boolean {
  if (layer.isSampleData) return true;
  const activeRecords = [
    ...layer.hoses.filter((r) => !r.retired),
    ...layer.fittings.filter((r) => !r.retired),
    ...layer.approvedCombos.filter((r) => !r.retired),
    ...layer.crimpSpecs.filter((r) => !r.retired),
  ];
  return activeRecords.some((r) => r.source.toUpperCase() === 'PLACEHOLDER');
}

export function loadDataLayerFromStorage(): VersionedDataLayer {
  if (typeof window === 'undefined') return createSampleDataLayer();
  try {
    const raw = window.localStorage.getItem(DATA_LAYER_STORAGE_KEY);
    if (!raw) return createSampleDataLayer();
    const parsed = JSON.parse(raw) as VersionedDataLayer;
    if (!parsed || !Array.isArray(parsed.hoses) || !Array.isArray(parsed.fittings)) {
      return createSampleDataLayer();
    }
    return parsed;
  } catch {
    return createSampleDataLayer();
  }
}

export function saveDataLayerToStorage(layer: VersionedDataLayer): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DATA_LAYER_STORAGE_KEY, JSON.stringify(layer));
  } catch {
    // ignore quota error
  }
}

export function bumpDataLayerVersion(current: string): string {
  const parts = current.replace(/-sample$/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
}

export function exportDataLayerJson(layer: VersionedDataLayer): string {
  return JSON.stringify(layer, null, 2);
}

export function importDataLayerJson(rawJson: string): VersionedDataLayer {
  const parsed = JSON.parse(rawJson) as Partial<VersionedDataLayer>;
  if (!parsed || !Array.isArray(parsed.hoses) || !Array.isArray(parsed.fittings) || !Array.isArray(parsed.approvedCombos) || !Array.isArray(parsed.crimpSpecs)) {
    throw new Error('Invalid Data Layer JSON: expected hoses, fittings, approvedCombos, and crimpSpecs arrays.');
  }
  const hasPlaceholder = [
    ...parsed.hoses,
    ...parsed.fittings,
    ...parsed.approvedCombos,
    ...parsed.crimpSpecs,
  ].some((r) => !r.retired && String(r.source || '').toUpperCase() === 'PLACEHOLDER');

  return {
    version: parsed.version || '1.0.0',
    updatedAt: new Date().toISOString(),
    isSampleData: hasPlaceholder,
    hoses: parsed.hoses,
    fittings: parsed.fittings,
    approvedCombos: parsed.approvedCombos,
    crimpSpecs: parsed.crimpSpecs,
  };
}

// ============================================================================
// PHASE 2: INLINE CALIPER & THREAD GAUGE CANDIDATE LOOKUP (NEVER AUTO-CONFIRM)
// ============================================================================

interface ThreadCandidateReference {
  standard: string;
  threadSize: string;
  pitchOrTpi: string;
  dashSize: number;
  seatAngleDeg: number | null;
  sealMethod: SealMethod;
  nominalMaleOdMm: number;
  lookalikeWarning?: string;
}

export const THREAD_CALIPER_CATALOG: ThreadCandidateReference[] = [
  {
    standard: 'JIC',
    threadSize: '7/16-20 UNF',
    pitchOrTpi: '20 TPI',
    dashSize: 4,
    seatAngleDeg: 37,
    sealMethod: 'flare',
    nominalMaleOdMm: 11.1,
    lookalikeWarning: 'Check seat angle: 7/16-20 shares diameter/pitch with SAE 45° (-04) and SAE J1926 ORB (-04).',
  },
  {
    standard: 'JIC',
    threadSize: '9/16-18 UNF',
    pitchOrTpi: '18 TPI',
    dashSize: 6,
    seatAngleDeg: 37,
    sealMethod: 'flare',
    nominalMaleOdMm: 14.3,
    lookalikeWarning: 'Shares 9/16-18 thread with ORFS -04 (flat O-ring face) and SAE J1926 ORB -06.',
  },
  {
    standard: 'ORFS',
    threadSize: '9/16-18 UNF',
    pitchOrTpi: '18 TPI',
    dashSize: 4,
    seatAngleDeg: 0,
    sealMethod: 'oring-face',
    nominalMaleOdMm: 14.3,
    lookalikeWarning: 'Shares 9/16-18 thread with JIC -06. Confirm flat O-ring face groove vs 37° cone.',
  },
  {
    standard: 'JIC',
    threadSize: '3/4-16 UNF',
    pitchOrTpi: '16 TPI',
    dashSize: 8,
    seatAngleDeg: 37,
    sealMethod: 'flare',
    nominalMaleOdMm: 19.0,
    lookalikeWarning: 'Shares 3/4-16 UNF with SAE 45° flare (-08) and SAE J1926 ORB (-08). Verify 37° vs 45° with angle gauge.',
  },
  {
    standard: 'SAE45',
    threadSize: '3/4-16 UNF',
    pitchOrTpi: '16 TPI',
    dashSize: 8,
    seatAngleDeg: 45,
    sealMethod: 'flare',
    nominalMaleOdMm: 19.0,
    lookalikeWarning: 'Shares 3/4-16 UNF with JIC 37° (-08). 37° and 45° flares leak if mated!',
  },
  {
    standard: 'SAE_J1926',
    threadSize: '3/4-16 UNF',
    pitchOrTpi: '16 TPI',
    dashSize: 8,
    seatAngleDeg: null,
    sealMethod: 'oring-boss',
    nominalMaleOdMm: 19.0,
    lookalikeWarning: 'ORB port has chamfered O-ring boss cavity; do not thread JIC swivel onto ORB without adapter.',
  },
  {
    standard: 'JIC',
    threadSize: '1-1/16-12 UN',
    pitchOrTpi: '12 TPI',
    dashSize: 12,
    seatAngleDeg: 37,
    sealMethod: 'flare',
    nominalMaleOdMm: 27.0,
    lookalikeWarning: 'Near M27x2 ISO 6149 (27.0 mm) & SAE J1926 -12 (1-1/16-12 UN). Measure pitch (12 TPI vs 2.0 mm).',
  },
  {
    standard: 'SAE_J1926',
    threadSize: '1-1/16-12 UN',
    pitchOrTpi: '12 TPI',
    dashSize: 12,
    seatAngleDeg: null,
    sealMethod: 'oring-boss',
    nominalMaleOdMm: 27.0,
    lookalikeWarning: 'Check ISO 6149 M27x2 vs SAE J1926 1-1/16-12 UN using thread pitch gauge.',
  },
  {
    standard: 'ISO6149',
    threadSize: 'M27x2',
    pitchOrTpi: '2.0 mm',
    dashSize: 12,
    seatAngleDeg: null,
    sealMethod: 'oring-boss',
    nominalMaleOdMm: 27.0,
    lookalikeWarning: 'ISO 6149 M27x2 overlaps 1-1/16-12 SAE J1926 in OD (~27 mm). Verify metric pitch 2.0 mm vs 12 TPI.',
  },
  {
    standard: 'ORFS',
    threadSize: '1-3/16-12 UN',
    pitchOrTpi: '12 TPI',
    dashSize: 12,
    seatAngleDeg: 0,
    sealMethod: 'oring-face',
    nominalMaleOdMm: 30.2,
  },
  {
    standard: 'BSPP',
    threadSize: 'G 1/2',
    pitchOrTpi: '14 TPI',
    dashSize: 8,
    seatAngleDeg: 60,
    sealMethod: 'flare',
    nominalMaleOdMm: 20.95,
    lookalikeWarning: '14 TPI overlaps 1/2 NPT (21.3 mm) & BSPT (20.95 mm). Check parallel vs taper & 60°/55° form.',
  },
  {
    standard: 'BSPT',
    threadSize: 'R 1/2',
    pitchOrTpi: '14 TPI',
    dashSize: 8,
    seatAngleDeg: null,
    sealMethod: 'taper-thread',
    nominalMaleOdMm: 20.95,
    lookalikeWarning: 'Tapered 1:16 BSPT (55° Whitworth) — never mate directly with NPT (60°) or BSPP parallel swivel.',
  },
  {
    standard: 'NPT',
    threadSize: '1/2 NPT',
    pitchOrTpi: '14 TPI',
    dashSize: 8,
    seatAngleDeg: null,
    sealMethod: 'taper-thread',
    nominalMaleOdMm: 21.34,
    lookalikeWarning: '14 TPI overlaps G 1/2 BSPP and R 1/2 BSPT. Verify taper and 60° NPT thread profile.',
  },
  {
    standard: 'BSPP',
    threadSize: 'G 3/4',
    pitchOrTpi: '14 TPI',
    dashSize: 12,
    seatAngleDeg: 60,
    sealMethod: 'flare',
    nominalMaleOdMm: 26.44,
    lookalikeWarning: '14 TPI overlaps 3/4 NPT (26.67 mm) & R 3/4 BSPT. Verify parallel OD along length.',
  },
  {
    standard: 'NPT',
    threadSize: '3/4 NPT',
    pitchOrTpi: '14 TPI',
    dashSize: 12,
    seatAngleDeg: null,
    sealMethod: 'taper-thread',
    nominalMaleOdMm: 26.67,
    lookalikeWarning: 'Overlaps G 3/4 BSPP and R 3/4 BSPT (14 TPI). Never interchange BSP and NPT.',
  },
  {
    standard: 'DIN24L',
    threadSize: 'M22x1.5',
    pitchOrTpi: '1.5 mm',
    dashSize: 8,
    seatAngleDeg: 24,
    sealMethod: 'cone24',
    nominalMaleOdMm: 22.0,
    lookalikeWarning: 'M22x1.5 overlaps DIN 24° 15L, ISO 6149 M22x1.5 port, and Komatsu M22x1.5 (30° flare). Confirm 24° cone vs O-ring boss vs 30° flare.',
  },
  {
    standard: 'DIN24S',
    threadSize: 'M30x2',
    pitchOrTpi: '2.0 mm',
    dashSize: 12,
    seatAngleDeg: 24,
    sealMethod: 'cone24',
    nominalMaleOdMm: 30.0,
    lookalikeWarning: '30 mm OD overlaps ORFS -12 (30.2 mm). Measure pitch (2.0 mm vs 12 TPI) and check 24° cone vs flat face.',
  },
];

function normalizePitchToken(p: string): string {
  return p.trim().toLowerCase().replace(/\s+/g, '');
}

export function findThreadCandidatesFromMeasurement(
  input: CaliperMeasurementInput
): ThreadCandidateMatch[] {
  const hasOd = typeof input.measuredOdMm === 'number' && input.measuredOdMm > 0;
  const hasPitch = Boolean(input.pitchOrTpi && input.pitchOrTpi.trim());

  if (!hasOd && !hasPitch && input.seatAngleDeg === null && input.sealHint === 'unknown') {
    return [];
  }

  const scored: ThreadCandidateMatch[] = [];
  const normInputPitch = normalizePitchToken(input.pitchOrTpi || '');

  for (const ref of THREAD_CALIPER_CATALOG) {
    let score = 0;
    const notes: string[] = [];

    if (hasOd && input.measuredOdMm !== null) {
      const diff = Math.abs(input.measuredOdMm - ref.nominalMaleOdMm);
      if (diff <= 0.4) {
        score += 48;
        notes.push(`OD ${input.measuredOdMm.toFixed(1)}mm matches ${ref.nominalMaleOdMm.toFixed(1)}mm`);
      } else if (diff <= 1.1) {
        score += 28;
        notes.push(`OD ${input.measuredOdMm.toFixed(1)}mm near ${ref.nominalMaleOdMm.toFixed(1)}mm`);
      } else {
        continue;
      }
    } else {
      score += 15;
    }

    if (hasPitch) {
      const normRefPitch = normalizePitchToken(ref.pitchOrTpi);
      if (normRefPitch === normInputPitch || normRefPitch.includes(normInputPitch) || normInputPitch.includes(normRefPitch.replace(/tpi|mm/g, ''))) {
        score += 28;
        notes.push(`Pitch ${ref.pitchOrTpi} match`);
      } else {
        score -= 22;
      }
    }

    if (input.seatAngleDeg !== null && ref.seatAngleDeg !== null) {
      if (input.seatAngleDeg === ref.seatAngleDeg) {
        score += 18;
        notes.push(`${ref.seatAngleDeg}° seat angle match`);
      } else {
        score -= 25;
      }
    }

    if (input.sealHint !== 'unknown') {
      if (input.sealHint === ref.sealMethod) {
        score += 14;
        notes.push(`Seal ${ref.sealMethod} match`);
      } else {
        score -= 18;
      }
    }

    if (score >= 30) {
      scored.push({
        standard: ref.standard,
        threadSize: ref.threadSize,
        pitchOrTpi: ref.pitchOrTpi,
        dashSize: ref.dashSize,
        seatAngleDeg: ref.seatAngleDeg,
        sealMethod: ref.sealMethod,
        nominalMaleOdMm: ref.nominalMaleOdMm,
        confidence: Math.min(96, Math.max(25, score)),
        matchNotes: notes.join(' · ') || 'Partial geometry match',
        lookalikeWarning: ref.lookalikeWarning,
      });
    }
  }

  return scored.sort((a, b) => b.confidence - a.confidence).slice(0, 6);
}
