import { ThreadStandard } from '../types/fitting';

export const THREAD_GUIDES: ThreadStandard[] = [
  {
    id: 'jic-37',
    standardName: 'JIC 37° Flare',
    shortCode: 'JIC / 37°',
    family: 'Flare & Face Seal',
    governingNorms: 'SAE J514 · ISO 8434-2',
    threadAngle: '37° flare seat (74° included cone) · 60° UN/UNF straight',
    sealingMethod:
      'Metal-to-metal line contact between the 37° male nose cone and the 37° female flared swivel seat or tube sleeve.',
    identification:
      'Parallel UN/UNF straight threads with a sharp 37° external chamfer on the male fitting or an internal 37° conical seat inside a swivel nut. Use a 37°/45° seat gauge to separate JIC from SAE 45° flare on overlapping sizes (-04, -05, -08, -10).',
    measurementGuidance:
      'Measure male thread outer diameter (OD) and female thread inner diameter (ID) with calipers, then verify threads per inch (TPI) using a 60° UN pitch gauge across -02 through -32.',
    applicableFittings:
      'FJX / JICF (Female JIC Swivel), MJ / JICM (Male JIC), D1BJ / WC5205 / WC5305 adapters, Bulkhead JIC unions, 45° and 90° swept or block elbows.',
    compatibilityWarning:
      'Do NOT interchange with SAE 45° flare, Komatsu 30° metric, or JIS 30° BSPP. Sizes -04 (7/16-20), -08 (3/4-16), and -10 (7/8-14) share identical threads with SAE 45°—mating 37° to 45° causes line-edge crushing and high-pressure leaks.',
    calloutSpecs: {
      maleFeature: 'External 37° chamfered nose cone (74° included)',
      femaleFeature: 'Free-spinning nut over 37° flared tube seat',
      sealMechanism: 'Metal-to-metal cone interference (no O-ring)',
      threadPitchForm: '60° UN/UNF straight parallel (12–24 TPI)',
    },
    commonDashTable: [
      { dash: '-04', nominalInchOrMm: '1/4"', threadSpec: '7/16-20 UNF', pitchOrTpi: '20 TPI', maleOdMm: '11.1 mm', femaleIdMm: '9.8 mm', extraSpec: '9/16" Hex' },
      { dash: '-05', nominalInchOrMm: '5/16"', threadSpec: '1/2-20 UNF', pitchOrTpi: '20 TPI', maleOdMm: '12.7 mm', femaleIdMm: '11.4 mm', extraSpec: '5/8" Hex' },
      { dash: '-06', nominalInchOrMm: '3/8"', threadSpec: '9/16-18 UNF', pitchOrTpi: '18 TPI', maleOdMm: '14.3 mm', femaleIdMm: '12.9 mm', extraSpec: '11/16" Hex' },
      { dash: '-08', nominalInchOrMm: '1/2"', threadSpec: '3/4-16 UNF', pitchOrTpi: '16 TPI', maleOdMm: '19.1 mm', femaleIdMm: '17.5 mm', extraSpec: '7/8" Hex' },
      { dash: '-10', nominalInchOrMm: '5/8"', threadSpec: '7/8-14 UNF', pitchOrTpi: '14 TPI', maleOdMm: '22.2 mm', femaleIdMm: '20.5 mm', extraSpec: '1" Hex' },
      { dash: '-12', nominalInchOrMm: '3/4"', threadSpec: '1-1/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '27.0 mm', femaleIdMm: '24.9 mm', extraSpec: '1-1/4" Hex' },
      { dash: '-16', nominalInchOrMm: '1"', threadSpec: '1-5/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '33.3 mm', femaleIdMm: '31.3 mm', extraSpec: '1-1/2" Hex' },
      { dash: '-20', nominalInchOrMm: '1-1/4"', threadSpec: '1-5/8-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '41.3 mm', femaleIdMm: '39.2 mm', extraSpec: '2" Hex' },
      { dash: '-24', nominalInchOrMm: '1-1/2"', threadSpec: '1-7/8-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '47.6 mm', femaleIdMm: '45.6 mm', extraSpec: '2-1/4" Hex' },
      { dash: '-32', nominalInchOrMm: '2"', threadSpec: '2-1/2-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '63.5 mm', femaleIdMm: '61.5 mm', extraSpec: '2-7/8" Hex' },
    ],
    diagramType: 'jic37',
  },
  {
    id: 'orfs',
    standardName: 'ORFS (O-Ring Face Seal)',
    shortCode: 'ORFS',
    family: 'Flare & Face Seal',
    governingNorms: 'SAE J1453 · ISO 8434-3',
    threadAngle: 'Flat face (0° cone) · 60° UN/UNF straight thread',
    sealingMethod:
      'Elastomeric O-ring recessed in the male flat face groove compresses directly against the precision-machined flat face of the female swivel sleeve.',
    identification:
      'Unmistakable flat face (no conical nose) with a circular O-ring groove machined around the bore on the male end. Female swivel has a flat sealing sleeve retained behind a captive hex nut for zero-clearance drop-in installation.',
    measurementGuidance:
      'Measure male thread OD and verify TPI with a pitch gauge. Note how ORFS shifts one dash step vs JIC on small sizes (-04 ORFS uses 9/16-18, matching -06 JIC) and uses 16-pitch or 14-pitch threads on -06 to -10.',
    applicableFittings:
      'FORFS / ORFS (Female ORFS Swivel), MORFS (Male ORFS), high-vibration earthmoving boom lines, zero-clearance drop-in hydraulic assemblies.',
    compatibilityWarning:
      'Never mate ORFS to JIC 37° or SAE 45°. Even when threads appear to engage (-04 ORFS 9/16-18 vs -06 JIC), the flat face cannot seal on a 37° cone and will blow out under pressure.',
    calloutSpecs: {
      maleFeature: 'Flat 0° nose with circular face O-ring groove',
      femaleFeature: 'Flat sealing sleeve + captive swivel hex nut',
      sealMechanism: 'Face-compressed Buna-N / Viton AS568 O-ring',
      threadPitchForm: '60° UN/UNF parallel (12–18 TPI)',
    },
    commonDashTable: [
      { dash: '-04', nominalInchOrMm: '1/4"', threadSpec: '9/16-18 UNF', pitchOrTpi: '18 TPI', maleOdMm: '14.3 mm', femaleIdMm: '12.9 mm', extraSpec: 'AS568-011 O-Ring' },
      { dash: '-06', nominalInchOrMm: '3/8"', threadSpec: '11/16-16 UN', pitchOrTpi: '16 TPI', maleOdMm: '17.5 mm', femaleIdMm: '15.9 mm', extraSpec: 'AS568-012 O-Ring' },
      { dash: '-08', nominalInchOrMm: '1/2"', threadSpec: '13/16-16 UN', pitchOrTpi: '16 TPI', maleOdMm: '20.6 mm', femaleIdMm: '19.1 mm', extraSpec: 'AS568-014 O-Ring' },
      { dash: '-10', nominalInchOrMm: '5/8"', threadSpec: '1-14 UNS', pitchOrTpi: '14 TPI', maleOdMm: '25.4 mm', femaleIdMm: '23.6 mm', extraSpec: 'AS568-016 O-Ring' },
      { dash: '-12', nominalInchOrMm: '3/4"', threadSpec: '1-3/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '30.2 mm', femaleIdMm: '28.1 mm', extraSpec: 'AS568-018 O-Ring' },
      { dash: '-16', nominalInchOrMm: '1"', threadSpec: '1-7/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '36.5 mm', femaleIdMm: '34.4 mm', extraSpec: 'AS568-021 O-Ring' },
      { dash: '-20', nominalInchOrMm: '1-1/4"', threadSpec: '1-11/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '42.9 mm', femaleIdMm: '40.8 mm', extraSpec: 'AS568-025 O-Ring' },
      { dash: '-24', nominalInchOrMm: '1-1/2"', threadSpec: '2-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '50.8 mm', femaleIdMm: '48.7 mm', extraSpec: 'AS568-029 O-Ring' },
    ],
    diagramType: 'orfs',
  },
  {
    id: 'sae-orb',
    standardName: 'SAE ORB (O-Ring Boss / UN Straight)',
    shortCode: 'SAE ORB / UNO',
    family: 'Flare & Face Seal',
    governingNorms: 'SAE J1926 · ISO 11926-1',
    threadAngle: 'Chamfered boss seat · 60° UN/UNF straight thread',
    sealingMethod:
      'AS568 900-series O-ring fitted behind the male hex shoulder compresses into a machined 12°–15° chamfered recess at the mouth of the female port.',
    identification:
      'Parallel UN/UNF male stud with a flat nose (no 37° cone) and an undercut groove holding a thick 900-series O-ring against the hex or adjustable locknut washer.',
    measurementGuidance:
      'Measure male thread OD and TPI (identical thread chart to JIC 37°). Identify the AS568-9xx boss O-ring size by dash number (-04 = -904, -08 = -908, -12 = -912, etc.).',
    applicableFittings:
      'ORB / UNO male port studs, adjustable 45°/90° locknut port elbows (JIC/ORFS/BSP to ORB), pump/valve block plugs and test adapters.',
    compatibilityWarning:
      'ORB is a port connection only—never thread a JIC 37° female swivel nut onto an ORB male stud or insert a tapered NPT fitting into an ORB port; doing so destroys the O-ring boss chamfer.',
    calloutSpecs: {
      maleFeature: 'Flat stud end + undercut shoulder with AS568-9xx O-ring',
      femaleFeature: 'Tapped UN/UNF port with 12°–15° sealing chamfer',
      sealMechanism: '90-durometer nitrile/Viton boss O-ring compression',
      threadPitchForm: '60° UN/UNF straight parallel (12–24 TPI)',
    },
    commonDashTable: [
      { dash: '-04', nominalInchOrMm: '1/4" Tube', threadSpec: '7/16-20 UNF', pitchOrTpi: '20 TPI', maleOdMm: '11.1 mm', femaleIdMm: '9.8 mm', extraSpec: 'O-Ring AS568-904' },
      { dash: '-05', nominalInchOrMm: '5/16" Tube', threadSpec: '1/2-20 UNF', pitchOrTpi: '20 TPI', maleOdMm: '12.7 mm', femaleIdMm: '11.4 mm', extraSpec: 'O-Ring AS568-905' },
      { dash: '-06', nominalInchOrMm: '3/8" Tube', threadSpec: '9/16-18 UNF', pitchOrTpi: '18 TPI', maleOdMm: '14.3 mm', femaleIdMm: '12.9 mm', extraSpec: 'O-Ring AS568-906' },
      { dash: '-08', nominalInchOrMm: '1/2" Tube', threadSpec: '3/4-16 UNF', pitchOrTpi: '16 TPI', maleOdMm: '19.1 mm', femaleIdMm: '17.5 mm', extraSpec: 'O-Ring AS568-908' },
      { dash: '-10', nominalInchOrMm: '5/8" Tube', threadSpec: '7/8-14 UNF', pitchOrTpi: '14 TPI', maleOdMm: '22.2 mm', femaleIdMm: '20.5 mm', extraSpec: 'O-Ring AS568-910' },
      { dash: '-12', nominalInchOrMm: '3/4" Tube', threadSpec: '1-1/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '27.0 mm', femaleIdMm: '24.9 mm', extraSpec: 'O-Ring AS568-912' },
      { dash: '-16', nominalInchOrMm: '1" Tube', threadSpec: '1-5/16-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '33.3 mm', femaleIdMm: '31.3 mm', extraSpec: 'O-Ring AS568-916' },
      { dash: '-20', nominalInchOrMm: '1-1/4" Tube', threadSpec: '1-5/8-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '41.3 mm', femaleIdMm: '39.2 mm', extraSpec: 'O-Ring AS568-920' },
      { dash: '-24', nominalInchOrMm: '1-1/2" Tube', threadSpec: '1-7/8-12 UN', pitchOrTpi: '12 TPI', maleOdMm: '47.6 mm', femaleIdMm: '45.6 mm', extraSpec: 'O-Ring AS568-924' },
    ],
    diagramType: 'orb',
  },
  {
    id: 'sae-45',
    standardName: 'SAE 45° Flare',
    shortCode: 'SAE 45°',
    family: 'Flare & Face Seal',
    governingNorms: 'SAE J512 · SAE J513 (Refrigeration)',
    threadAngle: '45° flare seat (90° included cone) · 60° UN/UNF straight',
    sealingMethod:
      'Metal-to-metal contact between the 45° male nose chamfer and the 45° flared copper/brass/steel tubing or female swivel seat.',
    identification:
      'Visually very similar to JIC 37°, frequently manufactured in brass for fuel, air brake, lube, and refrigeration lines. Verify the steeper 45° nose angle with a seat angle gauge; note -06 uses 5/8-18 UNF (unlike JIC 9/16-18) and -12 uses 1-1/16-14 (unlike JIC 1-1/16-12).',
    measurementGuidance:
      'Measure male thread OD, check TPI with a pitch gauge, and ALWAYS verify cone angle (45° vs 37°) because -04, -05, -08, and -10 share identical threads with JIC 37°.',
    applicableFittings:
      'Brass 45° flare tube fittings, automotive/diesel fuel lines, compressor discharge lines, dual-seat JIC/SAE female swivels (low pressure only).',
    compatibilityWarning:
      'High confusion risk with JIC 37°! Sizes -04, -05, -08, and -10 have identical OD and TPI to JIC. Never install brass SAE 45° fittings on high-pressure hydraulic circuits.',
    calloutSpecs: {
      maleFeature: 'Steep external 45° chamfered nose cone (90° included)',
      femaleFeature: '45° flared nut or female 45° seat (often brass)',
      sealMechanism: 'Metal-to-metal 45° cone contact',
      threadPitchForm: '60° UN/UNF (-06 is 5/8-18; -12 is 1-1/16-14)',
    },
    commonDashTable: [
      { dash: '-04', nominalInchOrMm: '1/4"', threadSpec: '7/16-20 UNF', pitchOrTpi: '20 TPI', maleOdMm: '11.1 mm', femaleIdMm: '9.8 mm', extraSpec: 'Same thread as JIC -04' },
      { dash: '-05', nominalInchOrMm: '5/16"', threadSpec: '1/2-20 UNF', pitchOrTpi: '20 TPI', maleOdMm: '12.7 mm', femaleIdMm: '11.4 mm', extraSpec: 'Same thread as JIC -05' },
      { dash: '-06', nominalInchOrMm: '3/8"', threadSpec: '5/8-18 UNF', pitchOrTpi: '18 TPI', maleOdMm: '15.9 mm', femaleIdMm: '14.5 mm', extraSpec: 'Differs from JIC -06!' },
      { dash: '-08', nominalInchOrMm: '1/2"', threadSpec: '3/4-16 UNF', pitchOrTpi: '16 TPI', maleOdMm: '19.1 mm', femaleIdMm: '17.5 mm', extraSpec: 'Same thread as JIC -08' },
      { dash: '-10', nominalInchOrMm: '5/8"', threadSpec: '7/8-14 UNF', pitchOrTpi: '14 TPI', maleOdMm: '22.2 mm', femaleIdMm: '20.5 mm', extraSpec: 'Same thread as JIC -10' },
      { dash: '-12', nominalInchOrMm: '3/4"', threadSpec: '1-1/16-14 UNS', pitchOrTpi: '14 TPI', maleOdMm: '27.0 mm', femaleIdMm: '25.2 mm', extraSpec: '14 TPI (JIC is 12 TPI)' },
    ],
    diagramType: 'sae45',
  },
  {
    id: 'komatsu-30',
    standardName: 'Komatsu Metric 30° Flare',
    shortCode: 'Komatsu 30°',
    family: 'Flare & Face Seal',
    governingNorms: 'JIS B 8363 (Metric) · Komatsu KES',
    threadAngle: '30° flare seat (60° included cone) · 60° Metric fine 1.5 mm',
    sealingMethod:
      'Metal-to-metal contact between the male 30° inverted chamfered cone and the 30° spherical/conical nose of the female Komatsu swivel.',
    identification:
      'Parallel metric fine threads maintaining a constant 1.5 mm pitch even on large sizes like M30×1.5 and M33×1.5, paired with a 30° internal cone in the male body (looks inverted compared to JIC).',
    measurementGuidance:
      'Measure male thread OD in millimeters and check with a 1.5 mm metric pitch gauge. Note that Komatsu -12 is M30×1.5 and -16 is M33×1.5, whereas DIN 22L/25S use 2.0 mm pitch.',
    applicableFittings:
      'FKM / KMT (Komatsu Female 30° Swivel), MKM (Male Komatsu), Komatsu excavators, haul trucks, and Japanese mining plant.',
    compatibilityWarning:
      'Do NOT confuse Komatsu Metric 30° (metric threads, 30° cone) with JIS B 8363 BSPP 30° (Whitworth 55° inch threads, 30° cone) or DIN 24° (metric threads with O-ring nose).',
    calloutSpecs: {
      maleFeature: 'Internal 30° flare chamfer (60° included) + metric thread',
      femaleFeature: 'Swivel nut over 30° protruding nose (no O-ring)',
      sealMechanism: 'Metal-to-metal 30° cone contact',
      threadPitchForm: '60° ISO Metric fine (all sizes 1.5 mm pitch)',
    },
    commonDashTable: [
      { dash: '-04', nominalInchOrMm: '1/4" Hose', threadSpec: 'M14 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '14.0 mm', femaleIdMm: '12.5 mm', extraSpec: 'Komatsu #2' },
      { dash: '-06', nominalInchOrMm: '3/8" Hose', threadSpec: 'M18 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '18.0 mm', femaleIdMm: '16.5 mm', extraSpec: 'Komatsu #3' },
      { dash: '-08', nominalInchOrMm: '1/2" Hose', threadSpec: 'M22 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '22.0 mm', femaleIdMm: '20.5 mm', extraSpec: 'Komatsu #4' },
      { dash: '-10', nominalInchOrMm: '5/8" Hose', threadSpec: 'M24 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '24.0 mm', femaleIdMm: '22.5 mm', extraSpec: 'Komatsu #5' },
      { dash: '-12', nominalInchOrMm: '3/4" Hose', threadSpec: 'M30 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '30.0 mm', femaleIdMm: '28.5 mm', extraSpec: 'Komatsu #6' },
      { dash: '-16', nominalInchOrMm: '1" Hose', threadSpec: 'M33 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '33.0 mm', femaleIdMm: '31.5 mm', extraSpec: 'Komatsu #8' },
      { dash: '-20', nominalInchOrMm: '1-1/4" Hose', threadSpec: 'M36 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '36.0 mm', femaleIdMm: '34.5 mm', extraSpec: 'Komatsu #10' },
    ],
    diagramType: 'komatsu30',
  },
  {
    id: 'jis-bspp-30',
    standardName: 'JIS 30° BSPP Flare (Japanese Industrial)',
    shortCode: 'JIS 30° BSPP',
    family: 'Flare & Face Seal',
    governingNorms: 'JIS B 8363 · JIS B 0202 (G-Thread)',
    threadAngle: '30° flare seat (60° included cone) · 55° Whitworth BSPP',
    sealingMethod:
      'Metal-to-metal sealing between a 30° external male flare nose (pointing outward like JIC) and a 30° female swivel seat on parallel BSPP threads.',
    identification:
      'Uses parallel BSPP (G) Whitworth threads just like British BSPP, EXCEPT the male has an external 30° flared nose (opposite direction to British BSPP 60° internal chamfer) and the female has an internal 30° recessed seat.',
    measurementGuidance:
      'Measure male thread OD in mm and TPI using a 55° Whitworth pitch gauge (identical OD/TPI to BSPP). Confirm the cone direction and 30° angle with a seat gauge.',
    applicableFittings:
      'Toyota, Kobelco, Hitachi, and Kubota OEM hose ends (JIS Female 30° Swivel / Male JIS 30° BSPP adapters).',
    compatibilityWarning:
      'Do NOT confuse JIS 30° BSPP with British BSPP 60°! Even though threads screw together freely, the male nose faces outward (30° flare) on JIS vs inward (60° seat) on British BSPP, preventing sealing.',
    calloutSpecs: {
      maleFeature: 'External 30° nose cone pointing outward (like JIC)',
      femaleFeature: 'Internal 30° recessed flare seat inside swivel nut',
      sealMechanism: 'Metal-to-metal 30° flare contact (no O-ring)',
      threadPitchForm: '55° Whitworth BSPP parallel (11–19 TPI)',
    },
    commonDashTable: [
      { dash: '-04', nominalInchOrMm: '1/4" BSPP', threadSpec: 'G 1/4" (PF 1/4)', pitchOrTpi: '19 TPI', maleOdMm: '13.2 mm', femaleIdMm: '11.4 mm', extraSpec: '30° Ext. Flare' },
      { dash: '-06', nominalInchOrMm: '3/8" BSPP', threadSpec: 'G 3/8" (PF 3/8)', pitchOrTpi: '19 TPI', maleOdMm: '16.7 mm', femaleIdMm: '15.0 mm', extraSpec: '30° Ext. Flare' },
      { dash: '-08', nominalInchOrMm: '1/2" BSPP', threadSpec: 'G 1/2" (PF 1/2)', pitchOrTpi: '14 TPI', maleOdMm: '21.0 mm', femaleIdMm: '18.6 mm', extraSpec: '30° Ext. Flare' },
      { dash: '-10', nominalInchOrMm: '5/8" BSPP', threadSpec: 'G 5/8" (PF 5/8)', pitchOrTpi: '14 TPI', maleOdMm: '22.9 mm', femaleIdMm: '20.6 mm', extraSpec: '30° Ext. Flare' },
      { dash: '-12', nominalInchOrMm: '3/4" BSPP', threadSpec: 'G 3/4" (PF 3/4)', pitchOrTpi: '14 TPI', maleOdMm: '26.4 mm', femaleIdMm: '24.1 mm', extraSpec: '30° Ext. Flare' },
      { dash: '-16', nominalInchOrMm: '1" BSPP', threadSpec: 'G 1" (PF 1)', pitchOrTpi: '11 TPI', maleOdMm: '33.2 mm', femaleIdMm: '30.3 mm', extraSpec: '30° Ext. Flare' },
    ],
    diagramType: 'jis30_bspp',
  },
  {
    id: 'bspp',
    standardName: 'BSPP (British Standard Pipe Parallel)',
    shortCode: 'BSPP / G',
    family: 'Pipe & Tapered',
    governingNorms: 'ISO 228-1 · BS 2779 · DIN 3852-2',
    threadAngle: '55° Whitworth form · 60° internal swivel cone (30°/side)',
    sealingMethod:
      'Female swivel seals via a 60° conical nose inside the female coupling seating into the male 60° internal chamfer. Port studs seal via a bonded Dowty washer or ED elastomer ring.',
    identification:
      'Parallel (constant-diameter) 55° Whitworth threads with rounded crests/roots. Male hose fittings have a 60° internal chamfer; port studs feature an undercut shoulder for a bonded seal or ED ring.',
    measurementGuidance:
      'Measure male thread OD with calipers—remember nominal pipe size is roughly 1/4" smaller than true thread OD (e.g. G 1/4" measures 13.16 mm). Confirm 55° thread form with a Whitworth pitch gauge.',
    applicableFittings:
      'BSPF / FBSP (Female BSPP 60° Cone Swivel), MBSP / D1BJ (Male BSPP), BSPP Bonded Seal & ED-ring port adapters, European & Zambian mining plant.',
    compatibilityWarning:
      'Do NOT mix with NPT (60° tapered) or JIS 30° BSPP. 1/2" and 3/4" BSPP share 14 TPI with NPT, but BSPP uses 55° parallel Whitworth threads and relies on a 60° cone or bonded washer rather than thread interference.',
    calloutSpecs: {
      maleFeature: 'Parallel G-thread with 60° internal chamfer or Dowty shoulder',
      femaleFeature: 'Protruding 60° nose cone (or flat port + bonded seal)',
      sealMechanism: '60° metal cone (hose) or Dowty / ED seal (ports)',
      threadPitchForm: '55° Whitworth parallel (11–28 TPI)',
    },
    commonDashTable: [
      { dash: '-02', nominalInchOrMm: '1/8" BSPP', threadSpec: 'G 1/8"', pitchOrTpi: '28 TPI', maleOdMm: '9.73 mm', femaleIdMm: '8.57 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-04', nominalInchOrMm: '1/4" BSPP', threadSpec: 'G 1/4"', pitchOrTpi: '19 TPI', maleOdMm: '13.16 mm', femaleIdMm: '11.45 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-06', nominalInchOrMm: '3/8" BSPP', threadSpec: 'G 3/8"', pitchOrTpi: '19 TPI', maleOdMm: '16.66 mm', femaleIdMm: '14.95 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-08', nominalInchOrMm: '1/2" BSPP', threadSpec: 'G 1/2"', pitchOrTpi: '14 TPI', maleOdMm: '20.96 mm', femaleIdMm: '18.63 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-10', nominalInchOrMm: '5/8" BSPP', threadSpec: 'G 5/8"', pitchOrTpi: '14 TPI', maleOdMm: '22.91 mm', femaleIdMm: '20.59 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-12', nominalInchOrMm: '3/4" BSPP', threadSpec: 'G 3/4"', pitchOrTpi: '14 TPI', maleOdMm: '26.44 mm', femaleIdMm: '24.12 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-16', nominalInchOrMm: '1" BSPP', threadSpec: 'G 1"', pitchOrTpi: '11 TPI', maleOdMm: '33.25 mm', femaleIdMm: '30.29 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-20', nominalInchOrMm: '1-1/4" BSPP', threadSpec: 'G 1-1/4"', pitchOrTpi: '11 TPI', maleOdMm: '41.91 mm', femaleIdMm: '38.95 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-24', nominalInchOrMm: '1-1/2" BSPP', threadSpec: 'G 1-1/2"', pitchOrTpi: '11 TPI', maleOdMm: '47.80 mm', femaleIdMm: '44.85 mm', extraSpec: '60° Cone / Dowty' },
      { dash: '-32', nominalInchOrMm: '2" BSPP', threadSpec: 'G 2"', pitchOrTpi: '11 TPI', maleOdMm: '59.61 mm', femaleIdMm: '56.66 mm', extraSpec: '60° Cone / Dowty' },
    ],
    diagramType: 'bspp',
  },
  {
    id: 'bspt',
    standardName: 'BSPT (British Standard Pipe Taper)',
    shortCode: 'BSPT / R',
    family: 'Pipe & Tapered',
    governingNorms: 'ISO 7-1 · BS 21 · DIN 2999',
    threadAngle: '55° Whitworth form · 1:16 taper (1°47\' half angle)',
    sealingMethod:
      'Metal-to-metal flank interference along the 1:16 conical taper, backed up with PTFE tape or liquid hydraulic thread sealant.',
    identification:
      'Thread OD decreases steadily toward the nose (1:16 taper across 16 mm length drops 1 mm in diameter). Uses 55° rounded Whitworth threads and has no O-ring or nose chamfer.',
    measurementGuidance:
      'Place calipers across the 4th–5th full thread from the end and verify TPI with a 55° Whitworth gauge (19 TPI on 1/4" & 3/8", 11 TPI on 1"+). Confirm taper by resting a straightedge along the crests.',
    applicableFittings:
      'Male tapered pipe nipples (R), manifold port adapters (R male into Rp parallel or Rc tapered female), European/Asian pneumatic and water ports.',
    compatibilityWarning:
      'BSPT male (55° Whitworth) is NOT interchangeable with NPT (60° Sellers). Although BSPT 1/2" and 3/4" share 14 TPI with NPT, thread flank angles differ and will cross-thread or leak under pressure.',
    calloutSpecs: {
      maleFeature: '1:16 tapered barrel (diameter shrinks toward nose)',
      femaleFeature: 'Tapered Rc or parallel Rp internal pipe port',
      sealMechanism: 'Thread flank interference + PTFE / anaerobic sealant',
      threadPitchForm: '55° Whitworth tapered 1:16 (11–28 TPI)',
    },
    commonDashTable: [
      { dash: '-02', nominalInchOrMm: '1/8" BSPT', threadSpec: 'R 1/8"', pitchOrTpi: '28 TPI', maleOdMm: '9.73 mm (gauge)', femaleIdMm: '8.57 mm', extraSpec: '1:16 Taper' },
      { dash: '-04', nominalInchOrMm: '1/4" BSPT', threadSpec: 'R 1/4"', pitchOrTpi: '19 TPI', maleOdMm: '13.16 mm (gauge)', femaleIdMm: '11.45 mm', extraSpec: '1:16 Taper' },
      { dash: '-06', nominalInchOrMm: '3/8" BSPT', threadSpec: 'R 3/8"', pitchOrTpi: '19 TPI', maleOdMm: '16.66 mm (gauge)', femaleIdMm: '14.95 mm', extraSpec: '1:16 Taper' },
      { dash: '-08', nominalInchOrMm: '1/2" BSPT', threadSpec: 'R 1/2"', pitchOrTpi: '14 TPI', maleOdMm: '20.96 mm (gauge)', femaleIdMm: '18.63 mm', extraSpec: '1:16 Taper' },
      { dash: '-12', nominalInchOrMm: '3/4" BSPT', threadSpec: 'R 3/4"', pitchOrTpi: '14 TPI', maleOdMm: '26.44 mm (gauge)', femaleIdMm: '24.12 mm', extraSpec: '1:16 Taper' },
      { dash: '-16', nominalInchOrMm: '1" BSPT', threadSpec: 'R 1"', pitchOrTpi: '11 TPI', maleOdMm: '33.25 mm (gauge)', femaleIdMm: '30.29 mm', extraSpec: '1:16 Taper' },
      { dash: '-20', nominalInchOrMm: '1-1/4" BSPT', threadSpec: 'R 1-1/4"', pitchOrTpi: '11 TPI', maleOdMm: '41.91 mm (gauge)', femaleIdMm: '38.95 mm', extraSpec: '1:16 Taper' },
      { dash: '-24', nominalInchOrMm: '1-1/2" BSPT', threadSpec: 'R 1-1/2"', pitchOrTpi: '11 TPI', maleOdMm: '47.80 mm (gauge)', femaleIdMm: '44.85 mm', extraSpec: '1:16 Taper' },
    ],
    diagramType: 'bspt',
  },
  {
    id: 'npt',
    standardName: 'NPT / NPTF (National Pipe Taper)',
    shortCode: 'NPT / NPTF',
    family: 'Pipe & Tapered',
    governingNorms: 'ANSI/ASME B1.20.1 · SAE J476',
    threadAngle: '60° Sellers form · 1:16 taper (1°47\' half angle)',
    sealingMethod:
      'NPT seals via thread interference plus PTFE tape/sealant; NPTF (Dryseal) crushes root and crest peaks slightly during wrenching for dry metal-to-metal sealing.',
    identification:
      'Tapered 60° V-threads with flattened crests and roots. Note: Male NPTF fittings often include an internal 30° seat chamfer so they can mate with NPSM 30° female swivels as well as female NPT ports.',
    measurementGuidance:
      'Measure male thread OD roughly 4–5 threads back from the nose and check TPI with a 60° pitch gauge (1/4" & 3/8" = 18 TPI; 1/2" & 3/4" = 14 TPI; 1" to 2" = 11.5 TPI).',
    applicableFittings:
      'MP / FP (Male/Female Pipe), WC5205 JIC/NPT adaptors, WC3109 NPT reducers, gauge ports, North American pumps and air compressors.',
    compatibilityWarning:
      'Never interchange NPT (18 TPI on 1/4"-3/8", 11.5 TPI on 1"-2", 60° Sellers) with BSPT (19 TPI / 11 TPI, 55° Whitworth). Over-tightening tapered pipe threads in aluminum or cast valve blocks can crack the port housing.',
    calloutSpecs: {
      maleFeature: '1:16 tapered barrel (optional 30° internal NPSM chamfer)',
      femaleFeature: 'Tapered NPT port (or parallel NPSM 30° swivel)',
      sealMechanism: 'Flank/crest interference + sealant (Dryseal for NPTF)',
      threadPitchForm: '60° Sellers tapered 1:16 (11.5–27 TPI)',
    },
    commonDashTable: [
      { dash: '-02', nominalInchOrMm: '1/8" NPT', threadSpec: '1/8-27 NPTF', pitchOrTpi: '27 TPI', maleOdMm: '10.29 mm (gauge)', femaleIdMm: '8.73 mm', extraSpec: '1:16 Taper' },
      { dash: '-04', nominalInchOrMm: '1/4" NPT', threadSpec: '1/4-18 NPTF', pitchOrTpi: '18 TPI', maleOdMm: '13.72 mm (gauge)', femaleIdMm: '11.90 mm', extraSpec: '1:16 Taper' },
      { dash: '-06', nominalInchOrMm: '3/8" NPT', threadSpec: '3/8-18 NPTF', pitchOrTpi: '18 TPI', maleOdMm: '17.15 mm (gauge)', femaleIdMm: '15.24 mm', extraSpec: '1:16 Taper' },
      { dash: '-08', nominalInchOrMm: '1/2" NPT', threadSpec: '1/2-14 NPTF', pitchOrTpi: '14 TPI', maleOdMm: '21.34 mm (gauge)', femaleIdMm: '18.92 mm', extraSpec: '1:16 Taper' },
      { dash: '-12', nominalInchOrMm: '3/4" NPT', threadSpec: '3/4-14 NPTF', pitchOrTpi: '14 TPI', maleOdMm: '26.67 mm (gauge)', femaleIdMm: '24.26 mm', extraSpec: '1:16 Taper' },
      { dash: '-16', nominalInchOrMm: '1" NPT', threadSpec: '1-11.5 NPTF', pitchOrTpi: '11.5 TPI', maleOdMm: '33.40 mm (gauge)', femaleIdMm: '30.43 mm', extraSpec: '1:16 Taper' },
      { dash: '-20', nominalInchOrMm: '1-1/4" NPT', threadSpec: '1-1/4-11.5 NPTF', pitchOrTpi: '11.5 TPI', maleOdMm: '42.16 mm (gauge)', femaleIdMm: '39.19 mm', extraSpec: '1:16 Taper' },
      { dash: '-24', nominalInchOrMm: '1-1/2" NPT', threadSpec: '1-1/2-11.5 NPTF', pitchOrTpi: '11.5 TPI', maleOdMm: '48.26 mm (gauge)', femaleIdMm: '45.29 mm', extraSpec: '1:16 Taper' },
      { dash: '-32', nominalInchOrMm: '2" NPT', threadSpec: '2-11.5 NPTF', pitchOrTpi: '11.5 TPI', maleOdMm: '60.33 mm (gauge)', femaleIdMm: '57.35 mm', extraSpec: '1:16 Taper' },
    ],
    diagramType: 'npt',
  },
  {
    id: 'din-l',
    standardName: 'DIN 24° Cone — Light Series (L)',
    shortCode: 'DIN L (DKOL)',
    family: 'Metric & DIN',
    governingNorms: 'ISO 8434-1 · DIN 2353 · DIN 3861',
    threadAngle: '24° internal cone · 60° Metric fine straight thread',
    sealingMethod:
      'Female DKOL swivel nose (24° cone with captive O-ring) seals against the 24° internal cone of the male DIN L stud, or via a progressive cutting-ring ferrule on seamless metric steel tube.',
    identification:
      'Male end features an internal 24° tapered bore and parallel metric threads. Light series (L) has thinner walls and smaller threads for a given tube OD than Heavy series (S) (e.g., 15L = M22×1.5 for 15 mm tube).',
    measurementGuidance:
      'Measure male thread OD in mm and metric pitch (1.5 or 2.0 mm), PLUS measure the inner tube bore / 24° seat ID inside the male body (06L to 42L) to separate L from S.',
    applicableFittings:
      'DKOL / METF (Female DIN Light Swivel O-Ring), CEL (Male DIN Light Stud), DIN 2353 tube couplings, European & Chinese mining machinery.',
    compatibilityWarning:
      'Do NOT mix DIN Light (L) and DIN Heavy (S)! While both use a 24° cone angle, M18×1.5 fits BOTH 12L (12 mm tube) and 10S (10 mm tube), and M22×1.5 fits BOTH 15L and 14S.',
    calloutSpecs: {
      maleFeature: '24° internal tapered bore + parallel ISO metric thread',
      femaleFeature: 'DKOL protruding 24° nose with elastomer O-ring',
      sealMechanism: '24° metal cone + captive O-ring radial compression',
      threadPitchForm: '60° ISO Metric fine (1.5 mm up to 18L; 2.0 mm 22L–42L)',
    },
    commonDashTable: [
      { dash: '06L', nominalInchOrMm: '6 mm Tube', threadSpec: 'M12 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '12.0 mm', femaleIdMm: '10.5 mm', extraSpec: '315–500 bar' },
      { dash: '08L', nominalInchOrMm: '8 mm Tube', threadSpec: 'M14 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '14.0 mm', femaleIdMm: '12.5 mm', extraSpec: '315–500 bar' },
      { dash: '10L', nominalInchOrMm: '10 mm Tube', threadSpec: 'M16 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '16.0 mm', femaleIdMm: '14.5 mm', extraSpec: '315–500 bar' },
      { dash: '12L', nominalInchOrMm: '12 mm Tube', threadSpec: 'M18 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '18.0 mm', femaleIdMm: '16.5 mm', extraSpec: '315–400 bar' },
      { dash: '15L', nominalInchOrMm: '15 mm Tube', threadSpec: 'M22 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '22.0 mm', femaleIdMm: '20.5 mm', extraSpec: '250–400 bar' },
      { dash: '18L', nominalInchOrMm: '18 mm Tube', threadSpec: 'M26 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '26.0 mm', femaleIdMm: '24.5 mm', extraSpec: '250–315 bar' },
      { dash: '22L', nominalInchOrMm: '22 mm Tube', threadSpec: 'M30 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '30.0 mm', femaleIdMm: '28.0 mm', extraSpec: '160–250 bar' },
      { dash: '28L', nominalInchOrMm: '28 mm Tube', threadSpec: 'M36 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '36.0 mm', femaleIdMm: '34.0 mm', extraSpec: '160–250 bar' },
      { dash: '35L', nominalInchOrMm: '35 mm Tube', threadSpec: 'M45 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '45.0 mm', femaleIdMm: '43.0 mm', extraSpec: '160 bar' },
      { dash: '42L', nominalInchOrMm: '42 mm Tube', threadSpec: 'M52 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '52.0 mm', femaleIdMm: '50.0 mm', extraSpec: '160 bar' },
    ],
    diagramType: 'din_l',
  },
  {
    id: 'din-s',
    standardName: 'DIN 24° Cone — Heavy Series (S)',
    shortCode: 'DIN S (DKOS)',
    family: 'Metric & DIN',
    governingNorms: 'ISO 8434-1 · DIN 2353 · DIN 3865',
    threadAngle: '24° internal cone · 60° Metric fine straight thread',
    sealingMethod:
      'Female DKOS swivel nose (24° cone with captive O-ring) seals firmly into the thick-walled 24° internal chamfer of the male DIN S body (rated up to 630–800 bar on small sizes).',
    identification:
      'Heavy series (S) carries noticeably thicker shoulder walls and larger metric thread/hex sizes per tube OD than DIN L. Often stamped with "S" on the hex flat; verify both thread size and tube bore.',
    measurementGuidance:
      'Measure male thread OD in mm, verify pitch (1.5 or 2.0 mm), AND measure the internal 24° tube seat ID (e.g., 12S = M20×1.5 for 12 mm tube; 20S = M30×2.0 for 20 mm tube).',
    applicableFittings:
      'DKOS (Female DIN Heavy Swivel O-Ring), CES (Male DIN Heavy), 4SP / 4SH high-pressure mining hoses, European hydrostatic drives.',
    compatibilityWarning:
      'Critical overlap warning: M18×1.5 occurs in BOTH 12L and 10S; M22×1.5 in BOTH 15L and 14S; M30×2.0 in BOTH 22L and 20S; M36×2.0 in BOTH 28L and 25S; M52×2.0 in BOTH 42L and 38S. Always measure tube seat bore!',
    calloutSpecs: {
      maleFeature: 'Heavy-wall 24° internal cone + larger metric thread',
      femaleFeature: 'DKOS thick-shoulder 24° O-ring swivel nose',
      sealMechanism: '24° metal cone + captive O-ring (up to 630 bar)',
      threadPitchForm: '60° ISO Metric fine (1.5 mm 06S–16S; 2.0 mm 20S–38S)',
    },
    commonDashTable: [
      { dash: '06S', nominalInchOrMm: '6 mm Tube', threadSpec: 'M14 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '14.0 mm', femaleIdMm: '12.5 mm', extraSpec: '630–800 bar' },
      { dash: '08S', nominalInchOrMm: '8 mm Tube', threadSpec: 'M16 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '16.0 mm', femaleIdMm: '14.5 mm', extraSpec: '630–800 bar' },
      { dash: '10S', nominalInchOrMm: '10 mm Tube', threadSpec: 'M18 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '18.0 mm', femaleIdMm: '16.5 mm', extraSpec: '630 bar' },
      { dash: '12S', nominalInchOrMm: '12 mm Tube', threadSpec: 'M20 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '20.0 mm', femaleIdMm: '18.5 mm', extraSpec: '630 bar' },
      { dash: '14S', nominalInchOrMm: '14 mm Tube', threadSpec: 'M22 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '22.0 mm', femaleIdMm: '20.5 mm', extraSpec: '630 bar' },
      { dash: '16S', nominalInchOrMm: '16 mm Tube', threadSpec: 'M24 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '24.0 mm', femaleIdMm: '22.5 mm', extraSpec: '400–630 bar' },
      { dash: '20S', nominalInchOrMm: '20 mm Tube', threadSpec: 'M30 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '30.0 mm', femaleIdMm: '28.0 mm', extraSpec: '400–420 bar' },
      { dash: '25S', nominalInchOrMm: '25 mm Tube', threadSpec: 'M36 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '36.0 mm', femaleIdMm: '34.0 mm', extraSpec: '400–420 bar' },
      { dash: '30S', nominalInchOrMm: '30 mm Tube', threadSpec: 'M42 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '42.0 mm', femaleIdMm: '40.0 mm', extraSpec: '400–420 bar' },
      { dash: '38S', nominalInchOrMm: '38 mm Tube', threadSpec: 'M52 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '52.0 mm', femaleIdMm: '50.0 mm', extraSpec: '315–420 bar' },
    ],
    diagramType: 'din_s',
  },
  {
    id: 'metric-threads',
    standardName: 'Metric Parallel Boss (ISO 6149 / DIN 3852-1)',
    shortCode: 'ISO 6149 / Metric',
    family: 'Metric & DIN',
    governingNorms: 'ISO 6149-1 · DIN 3852-1 · ISO 261',
    threadAngle: '60° ISO Metric straight parallel profile',
    sealingMethod:
      'Port connections seal via an O-ring seated in a 12°–15° chamfered boss (ISO 6149), an elastomer ED profile ring, or a metal/bonded washer at the hex shoulder (DIN 3852-1).',
    identification:
      'Straight metric threads in millimeter steps (M12×1.5, M14×1.5, M18×1.5, M22×1.5, M27×2.0). ISO 6149 studs often carry a recessed ID groove on the hex face to differentiate them from unchamfered DIN 3852-1 studs.',
    measurementGuidance:
      'Measure male major OD in mm with calipers and check pitch in mm with a metric gauge (1.0, 1.5, or 2.0 mm). Confirm sealing shoulder type: boss O-ring vs ED ring vs 24° DIN cone.',
    applicableFittings:
      'ISO 6149 O-ring boss port studs and plugs, DIN 3852-1 ED-seal adapters, banjo bolts, test points, European & modern Tier-4 valve blocks.',
    compatibilityWarning:
      'Never install an unchamfered flat-shoulder DIN 3852 fitting into an ISO 6149 O-ring boss port without an O-ring—or mix M14/M18/M22 port studs with DIN 24° or Komatsu 30° hose swivels.',
    calloutSpecs: {
      maleFeature: 'Flat stud nose + O-ring boss undercut (ISO 6149) or ED ring',
      femaleFeature: 'Metric female port with chamfered O-ring mouth or flat spotface',
      sealMechanism: 'Boss O-ring (ISO 6149) or captured ED elastomer ring',
      threadPitchForm: '60° ISO Metric parallel (1.5 mm or 2.0 mm pitch)',
    },
    commonDashTable: [
      { dash: 'M12', nominalInchOrMm: '12 mm Port', threadSpec: 'M12 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '12.0 mm', femaleIdMm: '10.5 mm', extraSpec: 'ISO 6149 O-Ring 9.3×2.2' },
      { dash: 'M14', nominalInchOrMm: '14 mm Port', threadSpec: 'M14 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '14.0 mm', femaleIdMm: '12.5 mm', extraSpec: 'ISO 6149 O-Ring 11.3×2.2' },
      { dash: 'M16', nominalInchOrMm: '16 mm Port', threadSpec: 'M16 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '16.0 mm', femaleIdMm: '14.5 mm', extraSpec: 'ISO 6149 O-Ring 13.3×2.2' },
      { dash: 'M18', nominalInchOrMm: '18 mm Port', threadSpec: 'M18 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '18.0 mm', femaleIdMm: '16.5 mm', extraSpec: 'ISO 6149 O-Ring 15.3×2.2' },
      { dash: 'M22', nominalInchOrMm: '22 mm Port', threadSpec: 'M22 × 1.5', pitchOrTpi: '1.5 mm', maleOdMm: '22.0 mm', femaleIdMm: '20.5 mm', extraSpec: 'ISO 6149 O-Ring 19.3×2.2' },
      { dash: 'M27', nominalInchOrMm: '27 mm Port', threadSpec: 'M27 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '27.0 mm', femaleIdMm: '25.0 mm', extraSpec: 'ISO 6149 O-Ring 23.6×2.9' },
      { dash: 'M33', nominalInchOrMm: '33 mm Port', threadSpec: 'M33 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '33.0 mm', femaleIdMm: '31.0 mm', extraSpec: 'ISO 6149 O-Ring 29.6×2.9' },
      { dash: 'M42', nominalInchOrMm: '42 mm Port', threadSpec: 'M42 × 2.0', pitchOrTpi: '2.0 mm', maleOdMm: '42.0 mm', femaleIdMm: '40.0 mm', extraSpec: 'ISO 6149 O-Ring 38.6×2.9' },
    ],
    diagramType: 'metric',
  },
  {
    id: 'sae-61',
    standardName: 'SAE Code 61 (Standard 4-Bolt Flange)',
    shortCode: 'Code 61 / FL',
    family: 'Flange',
    governingNorms: 'SAE J518 Code 61 · ISO 6162-1',
    threadAngle: 'Threadless flange head · 4-bolt clamp (UNC or Metric)',
    sealingMethod:
      'Elastomeric O-ring recessed in the flange head face compresses flush against the smooth machined port pad under 4-bolt clamp preload.',
    identification:
      'Unthreaded circular shoulder with O-ring groove on the mating face, retained by split or captive 4-bolt clamps. Noticeably thinner head thickness (6.7–9.5 mm) and tighter bolt centers than Code 62.',
    measurementGuidance:
      'Measure flange head OD, flange head thickness (C), and center-to-center bolt hole spacing (width × height) with calipers. Compare directly against Code 62 before ordering.',
    applicableFittings:
      'FL / FL3 / FL90 / FL45 (Code 61 Straight, 45°, 90° flange heads), pump suction & return manifolds, medium/high-pressure 4-spiral lines (-08 to -32).',
    compatibilityWarning:
      'Code 61 (max 3,000–5,000 PSI depending on size) is NOT interchangeable with Code 62 (6,000 PSI). Bolt patterns, head ODs, and head thicknesses differ across every dash size.',
    calloutSpecs: {
      maleFeature: 'Smooth flanged shoulder with face O-ring groove (6.7–9.5 mm thick)',
      femaleFeature: 'Flat port pad + 4 tapped bolt holes (UNC or Metric)',
      sealMechanism: 'Face O-ring compression retained by split/captive clamp halves',
      threadPitchForm: 'No thread on head; 4-bolt UNC or ISO Metric clamp bolts',
    },
    commonDashTable: [
      { dash: '-08', nominalInchOrMm: '1/2"', threadSpec: 'Head OD 30.2 mm', pitchOrTpi: 'Bolts 38.1 × 17.5 mm', maleOdMm: 'Thick 6.7 mm', femaleIdMm: '5/16-18 / M8', extraSpec: 'AS568-210 · 5,000 PSI' },
      { dash: '-12', nominalInchOrMm: '3/4"', threadSpec: 'Head OD 38.1 mm', pitchOrTpi: 'Bolts 47.6 × 22.2 mm', maleOdMm: 'Thick 6.7 mm', femaleIdMm: '3/8-16 / M10', extraSpec: 'AS568-214 · 5,000 PSI' },
      { dash: '-16', nominalInchOrMm: '1"', threadSpec: 'Head OD 44.5 mm', pitchOrTpi: 'Bolts 52.4 × 26.2 mm', maleOdMm: 'Thick 8.0 mm', femaleIdMm: '3/8-16 / M10', extraSpec: 'AS568-219 · 5,000 PSI' },
      { dash: '-20', nominalInchOrMm: '1-1/4"', threadSpec: 'Head OD 50.8 mm', pitchOrTpi: 'Bolts 58.7 × 30.2 mm', maleOdMm: 'Thick 8.0 mm', femaleIdMm: '7/16-14 / M10', extraSpec: 'AS568-222 · 4,000 PSI' },
      { dash: '-24', nominalInchOrMm: '1-1/2"', threadSpec: 'Head OD 60.3 mm', pitchOrTpi: 'Bolts 69.9 × 35.7 mm', maleOdMm: 'Thick 8.0 mm', femaleIdMm: '1/2-13 / M12', extraSpec: 'AS568-225 · 3,000 PSI' },
      { dash: '-32', nominalInchOrMm: '2"', threadSpec: 'Head OD 71.4 mm', pitchOrTpi: 'Bolts 77.8 × 42.9 mm', maleOdMm: 'Thick 9.5 mm', femaleIdMm: '1/2-13 / M12', extraSpec: 'AS568-228 · 3,000 PSI' },
    ],
    diagramType: 'sae61',
  },
  {
    id: 'sae-62',
    standardName: 'SAE Code 62 & CAT (Heavy 6000 PSI Flange)',
    shortCode: 'Code 62 / CAT',
    family: 'Flange',
    governingNorms: 'SAE J518 Code 62 · ISO 6162-2 · CAT',
    threadAngle: 'Threadless heavy flange head · 4-bolt clamp (6,000 PSI)',
    sealingMethod:
      'High-durometer O-ring (or CAT D-ring) seated in the flange face groove compresses against the port face under heavy 4-bolt clamp preload (420 bar / 6,000 PSI across all sizes).',
    identification:
      'Larger head OD, wider bolt centers, and thicker flange shoulder (7.8–12.6 mm) than Code 61. Note: Caterpillar (CAT) heavy flanges match Code 62 OD and bolt spacing, but have a constant 14.2 mm thick head across all sizes!',
    measurementGuidance:
      'Measure flange head OD, head thickness (C), and bolt pattern centers. If thickness measures 14.2 mm (0.560") with Code 62 OD, specify CAT thick split-flange halves.',
    applicableFittings:
      'FLH / FL6 / FLH45 / FLH90 (6000 PSI Straight, 45°, 90° flanges), CAT heavy-duty flanges, 4SH / R13 / R15 hydrostatic mining drives.',
    compatibilityWarning:
      'Do NOT mix Code 61 with Code 62. Additionally, standard Code 62 clamps will NOT fit over a 14.2 mm thick CAT flange head—always verify head thickness before pairing flange halves!',
    calloutSpecs: {
      maleFeature: 'Heavy shoulder (Code 62: 7.8–12.6 mm; CAT: 14.2 mm thick)',
      femaleFeature: 'High-pressure port pad with wider 4-bolt hole centers',
      sealMechanism: 'High-durometer O-ring (or CAT D-ring) face seal',
      threadPitchForm: 'No thread on head; heavy UNC or ISO Metric clamp bolts',
    },
    commonDashTable: [
      { dash: '-08', nominalInchOrMm: '1/2"', threadSpec: 'Head OD 31.8 mm', pitchOrTpi: 'Bolts 40.5 × 18.2 mm', maleOdMm: '62: 7.8 / CAT: 14.2 mm', femaleIdMm: '5/16-18 / M8', extraSpec: 'AS568-210 · 6,000 PSI' },
      { dash: '-12', nominalInchOrMm: '3/4"', threadSpec: 'Head OD 41.3 mm', pitchOrTpi: 'Bolts 50.8 × 23.8 mm', maleOdMm: '62: 8.8 / CAT: 14.2 mm', femaleIdMm: '3/8-16 / M10', extraSpec: 'AS568-214 · 6,000 PSI' },
      { dash: '-16', nominalInchOrMm: '1"', threadSpec: 'Head OD 47.6 mm', pitchOrTpi: 'Bolts 57.2 × 27.8 mm', maleOdMm: '62: 9.5 / CAT: 14.2 mm', femaleIdMm: '7/16-14 / M12', extraSpec: 'AS568-219 · 6,000 PSI' },
      { dash: '-20', nominalInchOrMm: '1-1/4"', threadSpec: 'Head OD 54.0 mm', pitchOrTpi: 'Bolts 66.7 × 31.8 mm', maleOdMm: '62: 10.3 / CAT: 14.2 mm', femaleIdMm: '1/2-13 / M14', extraSpec: 'AS568-222 · 6,000 PSI' },
      { dash: '-24', nominalInchOrMm: '1-1/2"', threadSpec: 'Head OD 63.5 mm', pitchOrTpi: 'Bolts 79.4 × 36.5 mm', maleOdMm: '62: 12.6 / CAT: 14.2 mm', femaleIdMm: '5/8-11 / M16', extraSpec: 'AS568-225 · 6,000 PSI' },
      { dash: '-32', nominalInchOrMm: '2"', threadSpec: 'Head OD 79.4 mm', pitchOrTpi: 'Bolts 96.8 × 44.5 mm', maleOdMm: '62: 12.6 / CAT: 14.2 mm', femaleIdMm: '3/4-10 / M20', extraSpec: 'AS568-228 · 6,000 PSI' },
    ],
    diagramType: 'sae62',
  },
];
