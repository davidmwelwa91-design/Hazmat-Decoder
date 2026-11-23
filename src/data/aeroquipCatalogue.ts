import { FittingInput, StockMainCategory } from '../types/fitting';

interface AeroquipFamilySpec {
  id: string;
  fittingName: string;
  category: string;
  mainCategory: StockMainCategory;
  subcategory: string;
  /** Concise one-line engineering description base */
  descriptionBase: string;
  /** Default angle if applicable */
  angle: string;
  /** Compatible hose family / series */
  hoseType: string;
  /** Thread / sealing standard */
  threadType: string;
  /** Connection style */
  connectionType: string;
  /** Fixed size only when explicitly stated in the source summary */
  fixedSize?: string;
  /** Source catalogue page(s) */
  sourcePage: string;
  /** Compatibility / application note retained from the Danfoss summary */
  technicalNote?: string;
  /**
   * Code segments in priority order:
   * - `explicit`: single SKUs or exact small contiguous dash-size ranges
   * - `wide`: large tabular min-max spans (`(listed variants)`); only endpoints are emitted
   *   unless exact intermediate SKUs are verified, preventing collision across families.
   */
  segments: Array<{
    codes: string[];
    finishOrPackagingNote?: string;
    descriptionSuffix?: string;
    angleOverride?: string;
    connectionOverride?: string;
    isWideBounds?: boolean;
  }>;
}

function inferFinishNoteFromCode(code: string): string {
  const upper = code.trim().toUpperCase();
  if (upper.startsWith('FBL')) return 'Bulk-packaged (FB), Socketless';
  if (upper.startsWith('FCL')) return 'Carded/retail-packaged (FC), Socketless';
  if (upper.startsWith('FBM')) return 'Bulk-packaged (FB)';
  if (upper.startsWith('FCE')) return 'Nickel-plated / Steel variant';
  if (upper.startsWith('FCP')) return 'Preassembled kit / hose assembly';
  if (upper.startsWith('FCR')) return 'Carded/retail-packaged (FC)';
  if (/^FCM5\d{3}/.test(upper)) return 'Black anodized / black finish';
  return 'Standard finish';
}

function parseCodeExpression(expr: string): { codes: string[]; span: number } {
  const cleaned = expr.trim().toUpperCase();
  if (!cleaned) return { codes: [], span: 0 };

  if (!cleaned.includes('-')) {
    return { codes: [cleaned], span: 1 };
  }

  const [rawStart, rawEnd] = cleaned.split('-').map((s) => s.trim());
  const m1 = rawStart.match(/^([A-Z]+)(\d+)$/);
  const m2 = rawEnd.match(/^([A-Z]+)(\d+)$/);
  if (!m1 || !m2 || m1[1] !== m2[1]) {
    return { codes: [rawStart, rawEnd].filter(Boolean), span: 2 };
  }

  const prefix = m1[1];
  const n1 = parseInt(m1[2], 10);
  const n2 = parseInt(m2[2], 10);
  const padLen = m1[2].length;
  const span = Math.abs(n2 - n1) + 1;
  const step = n1 <= n2 ? 1 : -1;
  const codes: string[] = [];
  for (let i = n1; step > 0 ? i <= n2 : i >= n2; i += step) {
    codes.push(`${prefix}${String(i).padStart(padLen, '0')}`);
  }
  return { codes, span };
}

const AEROQUIP_COMPATIBILITY_NOTE =
  'Danfoss Aeroquip tolerances match Aeroquip hose; verify exact hose family, dash size & seat before assembly.';

export const AEROQUIP_FAMILIES: AeroquipFamilySpec[] = [
  // =========================================================================
  // 2. Racing / AQP & StartLite fittings (Cat. pp. 8-11)
  // =========================================================================
  {
    id: 'racing-straight-jic',
    fittingName: 'Straight JIC/AN swivel fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip straight JIC/AN 37° swivel hose-end fitting for Racing/AQP & StartLite hose',
    angle: 'Straight',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Swivel',
    sourcePage: 'Catalogue p. 8',
    segments: [
      {
        codes: ['FCM1011', 'FCM4412-FCM4416', 'FCM1012-FCM1017', 'FCM1075-FCM1076'],
        finishOrPackagingNote: 'Reusable anodized aluminium / lightweight crimp',
      },
      {
        codes: ['FCE1012-FCE1015'],
        finishOrPackagingNote: 'Nickel-plated aluminium / steel variant',
        descriptionSuffix: ' (Nickel-plated)',
      },
      {
        codes: ['FBM4211-FBM4217'],
        finishOrPackagingNote: 'Bulk-packaged (FB), lightweight crimp / reusable steel',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-30-jic',
    fittingName: '30° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 30° elbow JIC/AN 37° swivel hose-end fitting for angled hose routing',
    angle: '30°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Swivel Elbow',
    sourcePage: 'Catalogue p. 8',
    segments: [
      {
        codes: ['FCM4472-FCM4476', 'FCM4072-FCM4076', 'FCM1147'],
      },
      {
        codes: ['FBM4272-FBM4275', 'FBM4174-FBM4175'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-45-jic',
    fittingName: '45° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 45° elbow JIC/AN 37° hose-end fitting for moderate directional hose offset',
    angle: '45°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Elbow',
    sourcePage: 'Catalogue p. 9',
    segments: [
      {
        codes: ['FCM4422-FCM4426', 'FCM4022-FCM4026', 'FCM1021-FCM1027', 'FCM1079-FCM1080'],
      },
      {
        codes: ['FCE4022-FCE4025'],
        descriptionSuffix: ' (Nickel-plated)',
      },
      {
        codes: ['FBM4222-FBM4226', 'FBM4121', 'FBM4124-FBM4127'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-60-jic',
    fittingName: '60° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 60° elbow JIC/AN 37° swivel hose-end fitting for clearance routing',
    angle: '60°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Swivel Elbow',
    sourcePage: 'Catalogue p. 9',
    segments: [
      {
        codes: ['FCM4482-FCM4486', 'FCM4082-FCM4086', 'FCM1148'],
      },
      {
        codes: ['FBM4282-FBM4285', 'FBM4184-FBM4185'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-90-jic',
    fittingName: '90° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 90° elbow JIC/AN 37° hose-end fitting for tight right-angle routing',
    angle: '90°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Elbow',
    sourcePage: 'Catalogue p. 10',
    segments: [
      {
        codes: ['FCM4432-FCM4436', 'FCM4032-FCM4036', 'FCM1031-FCM1037', 'FCM1083-FCM1084'],
      },
      {
        codes: ['FCE4032-FCE4035'],
        descriptionSuffix: ' (Nickel-plated)',
      },
      {
        codes: ['FBM4232-FBM4236', 'FBM4131', 'FBM4134-FBM4137'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-120-jic',
    fittingName: '120° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 120° long-sweep elbow JIC/AN 37° hose-end fitting for reverse offset routing',
    angle: '120°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Elbow',
    sourcePage: 'Catalogue p. 10',
    segments: [
      {
        codes: ['FCM4442-FCM4446', 'FCM4042-FCM4046', 'FCM1042-FCM1047'],
      },
      {
        codes: ['FBM4242-FBM4246', 'FBM4141', 'FBM4144-FBM4145'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-150-jic',
    fittingName: '150° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 150° high-angle elbow JIC/AN 37° hose-end fitting for obstruction routing',
    angle: '150°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Elbow',
    sourcePage: 'Catalogue p. 11',
    segments: [
      {
        codes: ['FCM4452-FCM4456', 'FCM4052-FCM4056', 'FCM1052-FCM1056'],
      },
      {
        codes: ['FBM4151', 'FBM4252-FBM4256'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-180-jic',
    fittingName: '180° elbow JIC/AN fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 180° U-return elbow JIC/AN 37° swivel hose-end fitting',
    angle: '180°',
    hoseType: 'AQP / StartLite Racing Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female 37° JIC/AN Return Elbow',
    sourcePage: 'Catalogue p. 11',
    segments: [
      {
        codes: ['FCM4462-FCM4466', 'FCM4062-FCM4066', 'FCM1062-FCM1065', 'FCM1028'],
      },
      {
        codes: ['FBM4263-FBM4266'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'racing-45-orb',
    fittingName: '45° ORB direct-port fitting',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '45-degree fittings',
    descriptionBase: 'Aeroquip 45° reusable aluminium swivel elbow hose fitting with SAE ORB direct-port end',
    angle: '45°',
    hoseType: 'AQP Racing Hose',
    threadType: 'SAE ORB',
    connectionType: 'Male ORB Swivel Elbow',
    sourcePage: 'Catalogue p. 9',
    segments: [
      {
        codes: ['FBM1348-FBM1353'],
        finishOrPackagingNote: 'Reusable aluminium, bulk-packaged (FB)',
      },
    ],
  },
  {
    id: 'racing-90-pipe',
    fittingName: '90° male pipe direct-port fitting',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip 90° reusable aluminium swivel elbow hose fitting with male NPTF direct-port thread',
    angle: '90°',
    hoseType: 'AQP Racing Hose',
    threadType: 'NPTF',
    connectionType: 'Male NPTF Swivel Elbow',
    sourcePage: 'Catalogue p. 10',
    segments: [
      {
        codes: ['FCM1343-FCM1345'],
        finishOrPackagingNote: 'Reusable aluminium swivel',
      },
    ],
  },
  {
    id: 'racing-90-orb',
    fittingName: '90° ORB direct-port fitting',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip 90° reusable aluminium swivel elbow hose fitting with sealed SAE ORB direct-port end',
    angle: '90°',
    hoseType: 'AQP Racing Hose',
    threadType: 'SAE ORB',
    connectionType: 'Male ORB Swivel Elbow',
    sourcePage: 'Catalogue p. 10',
    segments: [
      {
        codes: ['FBM1355-FBM1360'],
        finishOrPackagingNote: 'Reusable aluminium, bulk-packaged (FB)',
      },
    ],
  },

  // =========================================================================
  // 3. Socketless hose fittings (Cat. pp. 12-13)
  // =========================================================================
  {
    id: 'socketless-straight-brass-pipe',
    fittingName: 'Socketless brass male pipe fitting',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip Socketless brass straight push-on hose fitting with male NPTF pipe thread',
    angle: 'Straight',
    hoseType: 'AQP Socketless Hose',
    threadType: 'NPTF',
    connectionType: 'Push-On Socketless / Male Pipe',
    sourcePage: 'Catalogue pp. 12–13',
    segments: [
      {
        codes: ['FBM1200-FBM1207'],
        finishOrPackagingNote: 'Brass, bulk-packaged (FB)',
      },
    ],
  },
  {
    id: 'socketless-straight-brass-flare',
    fittingName: 'Socketless brass flare / swivel fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip Socketless brass straight push-on hose fitting for 37° flare, swivel flare & inverted flare',
    angle: 'Straight',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / Inverted Flare',
    connectionType: 'Push-On Socketless Brass Flare',
    sourcePage: 'Catalogue pp. 12–13',
    segments: [
      {
        codes: ['FBM1444-FBM1445', 'FBM1222', 'FBM1231', 'FBM1211-FBM1215', 'FBM1232'],
        finishOrPackagingNote: 'Brass, bulk-packaged (FB)',
      },
    ],
  },
  {
    id: 'socketless-straight',
    fittingName: 'Straight socketless fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip straight push-on Socketless hose-end fitting for quick clamp-free assembly',
    angle: 'Straight',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / SAE',
    connectionType: 'Push-On Socketless Swivel',
    sourcePage: 'Catalogue p. 12',
    segments: [
      {
        codes: ['FBL1512-FBL1515'],
        descriptionSuffix: ' (Bulk)',
      },
      {
        codes: ['FCL1512-FCL1515'],
        descriptionSuffix: ' (Carded)',
      },
      {
        codes: ['FCM1512-FCM1515'],
      },
      {
        codes: ['FCE1512-FCE1515'],
        descriptionSuffix: ' (Nickel-plated)',
      },
    ],
  },
  {
    id: 'socketless-45',
    fittingName: '45° socketless elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '45-degree fittings',
    descriptionBase: 'Aeroquip 45° elbow push-on Socketless hose-end fitting for angled hose routing',
    angle: '45°',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / SAE',
    connectionType: 'Push-On Socketless Elbow',
    sourcePage: 'Catalogue p. 13',
    segments: [
      { codes: ['FBL1522-FBL1525'], descriptionSuffix: ' (Bulk)' },
      { codes: ['FCL1522-FCL1525'], descriptionSuffix: ' (Carded)' },
      { codes: ['FCM1522-FCM1525'] },
      { codes: ['FCE1522-FCE1525'], descriptionSuffix: ' (Nickel-plated)' },
      { codes: ['FBM1438-FBM1440'], descriptionSuffix: ' (Brass, Bulk)' },
    ],
  },
  {
    id: 'socketless-90',
    fittingName: '90° socketless elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip 90° elbow push-on Socketless hose-end fitting for right-angle routing',
    angle: '90°',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / SAE',
    connectionType: 'Push-On Socketless Elbow',
    sourcePage: 'Catalogue p. 13',
    segments: [
      { codes: ['FBL1532-FBL1535'], descriptionSuffix: ' (Bulk)' },
      { codes: ['FCL1532-FCL1535'], descriptionSuffix: ' (Carded)' },
      { codes: ['FCM1532-FCM1535'] },
      { codes: ['FCE1532-FCE1535'], descriptionSuffix: ' (Nickel-plated)' },
      { codes: ['FBM1441-FBM1443'], descriptionSuffix: ' (Brass, Bulk)' },
    ],
  },
  {
    id: 'socketless-120',
    fittingName: '120° socketless elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 120° elbow push-on Socketless hose-end fitting for 120° directional change',
    angle: '120°',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / SAE',
    connectionType: 'Push-On Socketless Elbow',
    sourcePage: 'Catalogue p. 13',
    segments: [
      { codes: ['FBL1542-FBL1545'], descriptionSuffix: ' (Bulk)' },
      { codes: ['FCL1542-FCL1545'], descriptionSuffix: ' (Carded)' },
      { codes: ['FCM1542-FCM1545'] },
    ],
  },
  {
    id: 'socketless-150',
    fittingName: '150° socketless elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 150° high-angle elbow push-on Socketless hose-end fitting',
    angle: '150°',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / SAE',
    connectionType: 'Push-On Socketless Elbow',
    sourcePage: 'Catalogue p. 13',
    segments: [
      { codes: ['FBL1552-FBL1555'], descriptionSuffix: ' (Bulk)' },
      { codes: ['FCL1552-FCL1555'], descriptionSuffix: ' (Carded)' },
      { codes: ['FCM1552-FCM1555'] },
    ],
  },
  {
    id: 'socketless-180',
    fittingName: '180° socketless elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 180° U-return push-on Socketless hose-end fitting',
    angle: '180°',
    hoseType: 'AQP Socketless Hose',
    threadType: 'JIC 37° / SAE',
    connectionType: 'Push-On Socketless Return Elbow',
    sourcePage: 'Catalogue p. 13',
    segments: [
      { codes: ['FBL1562-FBL1565'], descriptionSuffix: ' (Bulk)' },
      { codes: ['FCL1562-FCL1565'], descriptionSuffix: ' (Carded)' },
      { codes: ['FCM1562-FCM1565'] },
    ],
  },

  // =========================================================================
  // 4. A/C hose fittings and service parts (Cat. p. 15)
  // =========================================================================
  {
    id: 'ac-straight-pilot',
    fittingName: 'Straight female O-ring pilot fitting',
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip straight nickel-plated steel A/C hose fitting with female O-ring pilot end',
    angle: 'Straight',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'A/C Female O-Ring Pilot',
    connectionType: 'Female O-Ring Pilot',
    sourcePage: 'Catalogue p. 15',
    segments: [{ codes: ['FCE1712-FCE1714'], finishOrPackagingNote: 'Nickel-plated steel' }],
  },
  {
    id: 'ac-straight-charge',
    fittingName: 'Straight A/C fitting with charge port',
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip straight reusable A/C hose fitting with integrated refrigerant service charge port',
    angle: 'Straight',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'A/C Female O-Ring Pilot',
    connectionType: 'Female O-Ring Pilot w/ Charge Port',
    sourcePage: 'Catalogue p. 15',
    segments: [{ codes: ['FCE1812-FCE1814'], finishOrPackagingNote: 'Nickel-plated steel, high/low side charge port' }],
  },
  {
    id: 'ac-hose-to-hose-charge',
    fittingName: 'Straight hose-to-hose A/C fitting with charge port',
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip straight reusable A/C hose-to-hose connector with integrated refrigerant charge port',
    angle: 'Straight',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'A/C Service / Refrigerant',
    connectionType: 'Hose-to-Hose Connector w/ Charge Port',
    sourcePage: 'Catalogue p. 15',
    segments: [{ codes: ['FCE1912-FCE1914'], finishOrPackagingNote: 'Nickel-plated steel' }],
  },
  {
    id: 'ac-45',
    fittingName: '45° A/C fitting',
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '45-degree fittings',
    descriptionBase: 'Aeroquip 45° elbow nickel-plated steel A/C hose fitting with female O-ring pilot end',
    angle: '45°',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'A/C Female O-Ring Pilot',
    connectionType: 'Female O-Ring Pilot Elbow',
    sourcePage: 'Catalogue p. 15',
    segments: [{ codes: ['FCE1722-FCE1724'], finishOrPackagingNote: 'Nickel-plated steel' }],
  },
  {
    id: 'ac-90',
    fittingName: '90° A/C fitting',
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip 90° elbow nickel-plated steel A/C hose fitting with female O-ring pilot end',
    angle: '90°',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'A/C Female O-Ring Pilot',
    connectionType: 'Female O-Ring Pilot Elbow',
    sourcePage: 'Catalogue p. 15',
    segments: [
      { codes: ['FCE1732-FCE1734'], finishOrPackagingNote: 'Nickel-plated steel' },
      {
        codes: ['FCE1832-FCE1834'],
        finishOrPackagingNote: 'Nickel-plated steel w/ charge port',
        descriptionSuffix: ' (w/ charge port)',
      },
    ],
  },
  {
    id: 'ac-135',
    fittingName: '135° A/C fitting',
    category: 'Other',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Swivel fittings',
    descriptionBase: 'Aeroquip 135° elbow nickel-plated steel A/C hose fitting with female O-ring pilot end',
    angle: '135°',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'A/C Female O-Ring Pilot',
    connectionType: 'Female O-Ring Pilot Elbow',
    sourcePage: 'Catalogue p. 15',
    segments: [
      { codes: ['FCE1793-FCE1794'], finishOrPackagingNote: 'Nickel-plated steel' },
      {
        codes: ['FCE1893-FCE1894'],
        finishOrPackagingNote: 'Nickel-plated steel w/ charge port',
        descriptionSuffix: ' (w/ charge port)',
      },
    ],
  },
  {
    id: 'ac-brass-sleeves',
    fittingName: 'A/C replacement brass sleeves',
    category: 'Hose ferrule',
    mainCategory: 'Hydraulic accessories',
    subcategory: 'Hose sleeves',
    descriptionBase: 'Aeroquip replacement brass compression sleeve with internal HNBR O-ring for A/C hose fittings',
    angle: 'Straight',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'Compression Sleeve',
    connectionType: 'A/C Replacement Sleeve',
    sourcePage: 'Catalogue p. 15',
    segments: [{ codes: ['FCM2430-FCM2432'], finishOrPackagingNote: 'Brass sleeve w/ HNBR O-ring' }],
  },
  {
    id: 'ac-hnbr-orings',
    fittingName: 'A/C replacement HNBR O-rings',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
    subcategory: 'O-rings',
    descriptionBase: 'Aeroquip replacement HNBR refrigerant sealing O-ring for A/C hose fittings',
    angle: '',
    hoseType: 'A/C Refrigerant Hose',
    threadType: 'HNBR O-Ring Seal',
    connectionType: 'Replacement Seal',
    sourcePage: 'Catalogue p. 15',
    segments: [{ codes: ['FCM3416-FCM3418'], finishOrPackagingNote: 'HNBR elastomer seal' }],
  },

  // =========================================================================
  // 5. PTFE racing hose fittings (Cat. p. 17)
  // =========================================================================
  {
    id: 'ptfe-90-explicit',
    fittingName: '90° PTFE elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip 90° reusable steel PTFE racing hose-end elbow (JIC/AN, SAE 45° or stainless swivel)',
    angle: '90°',
    hoseType: 'PTFE Racing Hose',
    threadType: 'JIC 37° / SAE 45°',
    connectionType: 'Reusable PTFE Swivel Elbow',
    sourcePage: 'Catalogue p. 17',
    segments: [
      {
        codes: ['FCM1120-FCM1123', 'FCM1136', 'FCM1143-FCM1145', 'FCM1150-FCM1151'],
        finishOrPackagingNote: 'Steel / Stainless swivel & crimp variants',
      },
      {
        codes: ['FBM1128-FBM1129'],
        finishOrPackagingNote: 'Bulk-packaged (FB), steel / stainless',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'ptfe-straight',
    fittingName: 'Straight PTFE fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip straight reusable PTFE racing hose-end fitting (JIC/AN swivel, SAE 45°, NPTF or inverted flare)',
    angle: 'Straight',
    hoseType: 'PTFE Racing Hose',
    threadType: 'JIC 37° / SAE 45° / NPTF',
    connectionType: 'Reusable PTFE Hose End',
    sourcePage: 'Catalogue p. 17',
    segments: [
      {
        codes: ['FCM3088-FCM3089', 'FCM1100-FCM1104', 'FCM1130', 'FCM1134-FCM1139'],
        finishOrPackagingNote: 'Steel / Stainless swivel & crimp variants',
      },
      {
        codes: ['FBM1124-FBM1125'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'ptfe-banjo-straight',
    fittingName: 'Straight 10 mm banjo fitting',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip straight reusable steel 10 mm banjo hose-end fitting for PTFE racing hose',
    angle: 'Straight',
    hoseType: 'PTFE Racing Hose',
    threadType: '10 mm Banjo',
    connectionType: 'Reusable Steel Banjo',
    fixedSize: '10 mm',
    sourcePage: 'Catalogue p. 17',
    segments: [{ codes: ['FCM3091'], finishOrPackagingNote: 'Steel' }],
  },
  {
    id: 'ptfe-banjo-17',
    fittingName: '17° 10 mm banjo elbow',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Metric fittings',
    descriptionBase: 'Aeroquip 17° angled reusable steel 10 mm banjo hose-end fitting for PTFE racing hose',
    angle: '17°',
    hoseType: 'PTFE Racing Hose',
    threadType: '10 mm Banjo',
    connectionType: 'Reusable Steel Banjo Elbow',
    fixedSize: '10 mm',
    sourcePage: 'Catalogue p. 17',
    segments: [{ codes: ['FCM3092'], finishOrPackagingNote: 'Steel' }],
  },
  {
    id: 'ptfe-45',
    fittingName: '45° PTFE elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '45-degree fittings',
    descriptionBase: 'Aeroquip 45° reusable steel PTFE racing hose-end elbow (JIC/AN, SAE 45° or stainless swivel)',
    angle: '45°',
    hoseType: 'PTFE Racing Hose',
    threadType: 'JIC 37° / SAE 45°',
    connectionType: 'Reusable PTFE Swivel Elbow',
    sourcePage: 'Catalogue p. 17',
    segments: [
      {
        codes: ['FCM1110-FCM1114', 'FCM1140-FCM1142', 'FCM1146', 'FCM1155'],
        finishOrPackagingNote: 'Steel / Stainless swivel & crimp variants',
      },
      {
        codes: ['FBM1126-FBM1127'],
        finishOrPackagingNote: 'Bulk-packaged (FB)',
        descriptionSuffix: ' (Bulk)',
      },
    ],
  },
  {
    id: 'ptfe-sleeves',
    fittingName: 'PTFE replacement sleeves',
    category: 'Hose ferrule',
    mainCategory: 'Hydraulic accessories',
    subcategory: 'Hose sleeves',
    descriptionBase: 'Aeroquip replacement brass or stainless-steel compression sleeve for PTFE racing hose fittings',
    angle: 'Straight',
    hoseType: 'PTFE Racing Hose',
    threadType: 'PTFE Compression Sleeve',
    connectionType: 'Replacement Sleeve / Ferrule',
    sourcePage: 'Catalogue p. 17',
    segments: [
      {
        codes: ['FCM3720-FCM3721', 'FCM3821-FCM3824'],
        finishOrPackagingNote: 'Brass or stainless-steel sleeve',
      },
    ],
  },

  // =========================================================================
  // 6. High-pressure / power-steering fittings (Cat. p. 18)
  // =========================================================================
  {
    id: 'hp-straight-swivel',
    fittingName: 'Straight reusable steel swivel fitting',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip straight reusable steel 37° JIC/AN swivel hose end for high-pressure power-steering hose',
    angle: 'Straight',
    hoseType: 'High-Pressure Power-Steering Hose',
    threadType: 'JIC 37° / AN',
    connectionType: 'Reusable Steel Female Swivel',
    sourcePage: 'Catalogue p. 18',
    segments: [
      { codes: ['FBM1302', 'FBM1305', 'FBM1307', 'FBM1310'], finishOrPackagingNote: 'Steel, bulk-packaged (FB)' },
    ],
  },
  {
    id: 'hp-straight-inv-flare',
    fittingName: 'Straight male inverted-flare fitting',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Male fittings',
    descriptionBase: 'Aeroquip straight reusable steel male inverted-flare hose end for high-pressure power-steering hose',
    angle: 'Straight',
    hoseType: 'High-Pressure Power-Steering Hose',
    threadType: 'Inverted Flare',
    connectionType: 'Male Inverted Flare',
    sourcePage: 'Catalogue p. 18',
    segments: [{ codes: ['FBM1363', 'FBM1365'], finishOrPackagingNote: 'Steel, bulk-packaged (FB)' }],
  },
  {
    id: 'hp-45-elbow',
    fittingName: '45° high-pressure elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '45-degree fittings',
    descriptionBase: 'Aeroquip 45° reusable steel 37° JIC/AN or inverted-flare elbow for power-steering hose',
    angle: '45°',
    hoseType: 'High-Pressure Power-Steering Hose',
    threadType: 'JIC 37° / Inverted Flare',
    connectionType: 'Reusable Steel Elbow',
    sourcePage: 'Catalogue p. 18',
    segments: [
      {
        codes: ['FBM1386-FBM1384', 'FBM1382-FBM1383', 'FBM1338-FBM1339'],
        finishOrPackagingNote: 'Steel, bulk-packaged (FB)',
      },
    ],
  },
  {
    id: 'hp-90-elbow',
    fittingName: '90° high-pressure elbow',
    category: 'JIC',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip 90° reusable steel 37° JIC/AN or inverted-flare elbow for power-steering hose',
    angle: '90°',
    hoseType: 'High-Pressure Power-Steering Hose',
    threadType: 'JIC 37° / Inverted Flare',
    connectionType: 'Reusable Steel Elbow',
    sourcePage: 'Catalogue p. 18',
    segments: [
      {
        codes: ['FBM1389', 'FBM1387', 'FBM1374', 'FBM1376', 'FBM1392', 'FBM1394'],
        finishOrPackagingNote: 'Steel, bulk-packaged (FB)',
      },
    ],
  },
  {
    id: 'hp-metric-adapter',
    fittingName: 'Metric conversion adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Metric fittings',
    descriptionBase: 'Aeroquip steel metric conversion adapter for power-steering & fuel-injection port threads',
    angle: 'Straight',
    hoseType: 'High-Pressure Power-Steering Hose',
    threadType: 'Metric / JIC',
    connectionType: 'Metric Conversion Adapter',
    sourcePage: 'Catalogue p. 18',
    segments: [{ codes: ['FCM2608-FCM2609'], finishOrPackagingNote: 'Steel' }],
  },
  {
    id: 'hp-inv-flare-adapter',
    fittingName: 'Inverted-flare high-pressure adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip steel -06 high-pressure conversion adapter for specified inverted-flare ports',
    angle: 'Straight',
    hoseType: 'High-Pressure Power-Steering Hose',
    threadType: 'Inverted Flare / -06',
    connectionType: 'Conversion Adapter',
    fixedSize: '-06',
    sourcePage: 'Catalogue p. 18',
    segments: [{ codes: ['FCM2963-FCM2965'], finishOrPackagingNote: 'Steel' }],
  },

  // =========================================================================
  // 7. General adapters, tube fittings and plugs (Cat. pp. 19-29)
  // NOTE: Explicit & single-code items declared carefully before wide ranges!
  // =========================================================================
  {
    id: 'adp-an-male-pipe-an816',
    fittingName: 'AN male-to-pipe adapter (AN 816)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip AN 816 straight male AN 37° flare-to-male NPT pipe adapter',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN × NPT',
    connectionType: 'Male AN × Male NPT',
    sourcePage: 'Catalogue p. 19',
    segments: [
      { codes: ['FCM2185'], descriptionSuffix: ' (AN 816 / Fuel-pump crossover)' },
      { codes: ['FCM2000-FCM2015', 'FCM2371-FCM2372'], finishOrPackagingNote: 'Blue anodized aluminium' },
      {
        codes: ['FCM5000-FCM5015', 'FCM5185'],
        finishOrPackagingNote: 'Black anodized aluminium',
        descriptionSuffix: ' (Black anodized)',
      },
      {
        codes: ['FCE2000-FCE2015'],
        finishOrPackagingNote: 'Nickel-plated',
        descriptionSuffix: ' (Nickel-plated)',
      },
      {
        codes: ['FCM2511-FCM2547'],
        finishOrPackagingNote: 'Steel',
        descriptionSuffix: ' (Steel)',
      },
    ],
  },
  {
    id: 'adp-pressure-gauge',
    fittingName: 'AN pressure-gauge adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip AN-to-pipe adapter with integrated gauge take-off port for line pressure monitoring',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN × NPT',
    connectionType: 'AN Adapter w/ Gauge Port',
    sourcePage: 'Catalogue p. 19',
    segments: [{ codes: ['FCM2276-FCM2279'] }],
  },
  {
    id: 'adp-45-an-pipe-an823',
    fittingName: '45° male AN-to-pipe adapter (AN 823)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '45-degree fittings',
    descriptionBase: 'Aeroquip AN 823 45° elbow adapter connecting male AN 37° flare to male NPT pipe thread',
    angle: '45°',
    hoseType: '',
    threadType: 'JIC 37° / AN × NPT',
    connectionType: '45° Male AN × Male NPT',
    sourcePage: 'Catalogue p. 20',
    segments: [
      { codes: ['FCM2020-FCM2026', 'FCM2440-FCM2451'], finishOrPackagingNote: 'Standard / Aluminium' },
      { codes: ['FCM5020-FCM5025'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2020-FCE2025'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
      { codes: ['FCM2581-FCM2603'], finishOrPackagingNote: 'Steel', descriptionSuffix: ' (Steel)' },
    ],
  },
  {
    id: 'adp-90-an-pipe-an822',
    fittingName: '90° male AN-to-pipe adapter (AN 822)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip AN 822 90° elbow adapter connecting male AN 37° flare to male NPT pipe thread',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN × NPT',
    connectionType: '90° Male AN × Male NPT',
    sourcePage: 'Catalogue p. 20',
    segments: [
      { codes: ['FCM2030-FCM2041', 'FCM2290-FCM2294'], finishOrPackagingNote: 'Standard / Aluminium' },
      { codes: ['FCM5030-FCM5040'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2030-FCE2040'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
      { codes: ['FCM2610-FCM2639'], finishOrPackagingNote: 'Steel', descriptionSuffix: ' (Steel)' },
    ],
  },
  {
    id: 'adp-fem-pipe-male-an',
    fittingName: 'Female pipe-to-male AN adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip hydraulic adapter with female NPT pipe thread and male AN 37° flare end',
    angle: 'Straight',
    hoseType: '',
    threadType: 'NPT × JIC 37° / AN',
    connectionType: 'Female NPT × Male AN',
    sourcePage: 'Catalogue p. 20',
    segments: [{ codes: ['FCM2719-FCM2737'] }],
  },
  {
    id: 'adp-an-unions-an815',
    fittingName: 'AN flare union (AN 815)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 815 straight flare union joining two matching AN 37° flare connections',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Male AN × Male AN Union',
    sourcePage: 'Catalogue p. 21',
    segments: [
      { codes: ['FCM2050-FCM2056'] },
      { codes: ['FCM5050-FCM5056'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2050-FCE2056'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
      {
        codes: ['FCM2750-FCM2766'],
        finishOrPackagingNote: 'Steel AN 815 / AN 919 union & reducer series',
        descriptionSuffix: ' (Steel)',
      },
    ],
  },
  {
    id: 'adp-an-union-reducers-an919',
    fittingName: 'AN union reducer (AN 919)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 919 straight reducer union transitioning between two different AN 37° flare sizes',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Male AN × Male AN Reducer',
    sourcePage: 'Catalogue p. 21',
    technicalNote: 'Catalogue lists scattered size variants across this table range; confirm exact dash combination before ordering.',
    segments: [
      { codes: ['FCM2749-FCM2764'], finishOrPackagingNote: 'Steel AN 919 reducer' },
      { codes: ['FCM2048-FCM2170'], isWideBounds: true, finishOrPackagingNote: 'Table range bounds (listed variants)' },
      {
        codes: ['FCM5048-FCM5170'],
        isWideBounds: true,
        finishOrPackagingNote: 'Black anodized table range bounds (listed variants)',
        descriptionSuffix: ' (Black anodized)',
      },
      {
        codes: ['FCE2048-FCE2170'],
        isWideBounds: true,
        finishOrPackagingNote: 'Nickel-plated table range bounds (listed variants)',
        descriptionSuffix: ' (Nickel-plated)',
      },
    ],
  },
  {
    id: 'adp-reducer-swivel',
    fittingName: 'Reducer AN flare swivel / AN flare',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Swivel fittings',
    descriptionBase: 'Aeroquip steel AN flare reducer adapter with swivel/flare ends for step-down dash sizes',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'AN Reducer / Swivel',
    sourcePage: 'Catalogue p. 21',
    segments: [{ codes: ['FCM2408-FCM2416', 'FCM2421-FCM2422'], finishOrPackagingNote: 'Steel' }],
  },
  {
    id: 'adp-90-elbow-union-an821',
    fittingName: '90° elbow union (AN 821)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip AN 821 90° elbow union joining two AN 37° flare lines at a right angle',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: '90° Male AN × Male AN Union',
    sourcePage: 'Catalogue p. 22',
    segments: [
      { codes: ['FCM2186', 'FCM2119-FCM2120', 'FCM2190-FCM2191'] },
      { codes: ['FCM5119-FCM5120'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2186', 'FCE2120', 'FCE2190'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-swivel-female-flare',
    fittingName: 'AN swivel adapter – female flare',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Swivel fittings',
    descriptionBase: 'Aeroquip swivel adapter joining a female AN 37° flare hose end to a matching male flare',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female Swivel × Male Flare',
    sourcePage: 'Catalogue p. 22',
    segments: [{ codes: ['FCM2914-FCM2919'] }],
  },
  {
    id: 'adp-45-90-swivel-flare',
    fittingName: '45° / 90° male-to-female swivel flare adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Swivel fittings',
    descriptionBase: 'Aeroquip angled swivel elbow adapter connecting male AN 37° flare to female swivel flare',
    angle: '45° / 90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Male AN × Female Swivel Elbow',
    sourcePage: 'Catalogue p. 22',
    segments: [
      {
        codes: ['FCM3148-FCM3151'],
        angleOverride: '45°',
        descriptionSuffix: ' (45° Swivel)',
      },
      {
        codes: ['FCM3155-FCM3158'],
        angleOverride: '90°',
        descriptionSuffix: ' (90° Swivel)',
      },
    ],
  },
  {
    id: 'adp-male-pipe-nipples-an911',
    fittingName: 'Male pipe nipple (AN 911)',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip AN 911 straight male-to-male NPT pipe nipple for joining threaded pipe ports',
    angle: 'Straight',
    hoseType: '',
    threadType: 'NPT / NPTF',
    connectionType: 'Male NPT × Male NPT Nipple',
    sourcePage: 'Catalogue p. 23',
    segments: [
      { codes: ['FCM2132-FCM2135'] },
      { codes: ['FCM5132-FCM5135'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2132-FCE2135'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-pipe-couplings-an910',
    fittingName: 'Pipe coupling (AN 910)',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip AN 910 straight female-to-female NPT pipe coupling joining male pipe threads',
    angle: 'Straight',
    hoseType: '',
    threadType: 'NPT / NPTF',
    connectionType: 'Female NPT × Female NPT Coupling',
    sourcePage: 'Catalogue p. 23',
    segments: [
      { codes: ['FCM2129-FCM2131'] },
      { codes: ['FCM5129-FCM5131'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2129-FCE2130'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-pipe-bushings-an912',
    fittingName: 'Pipe reducing bushing (AN 912)',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip AN 912 threaded male-to-female NPT pipe reducing bushing for port size adaptation',
    angle: 'Straight',
    hoseType: '',
    threadType: 'NPT / NPTF',
    connectionType: 'Male NPT × Female NPT Bushing',
    sourcePage: 'Catalogue p. 23',
    segments: [
      { codes: ['FCM2136-FCM2146'] },
      { codes: ['FCM5136-FCM5142'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2136-FCE2142'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-90-fem-male-pipe-an914',
    fittingName: '90° female-to-male pipe elbow (AN 914)',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip AN 914 90° threaded NPT pipe elbow connecting female and male pipe ports',
    angle: '90°',
    hoseType: '',
    threadType: 'NPT / NPTF',
    connectionType: 'Female NPT × Male NPT 90° Elbow',
    sourcePage: 'Catalogue p. 23',
    segments: [
      { codes: ['FCM2147-FCM2149'] },
      { codes: ['FCM5147-FCM5149'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2147'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-versil-flare-nuts-ferrules',
    fittingName: 'Versil-Flare flareless tube nut and ferrule',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip Versil-Flare flareless tube-fitting compression nut/ferrule (use nut & ferrule together)',
    angle: 'Straight',
    hoseType: '',
    threadType: 'Versil-Flare Flareless',
    connectionType: 'Flareless Tube Nut / Ferrule',
    sourcePage: 'Catalogue p. 23',
    technicalNote: 'Catalogue states Versil-Flare nut and ferrule must be used together.',
    segments: [
      { codes: ['FCM2496-FCM2500'], descriptionSuffix: ' (Tube Nut)', connectionOverride: 'Flareless Tube Nut' },
      { codes: ['FCM2491-FCM2495'], descriptionSuffix: ' (Ferrule)', connectionOverride: 'Flareless Tube Ferrule' },
    ],
  },
  {
    id: 'adp-caps-an929',
    fittingName: 'AN flare cap (AN 929)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 929 threaded protective flare cap to close and seal an unused AN 37° port',
    angle: '',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female Threaded Flare Cap',
    sourcePage: 'Catalogue p. 24',
    segments: [
      { codes: ['FCM3751-FCM3752', 'FCM3740-FCM3744', 'FCM3567'] },
      {
        codes: ['FCM5751-FCM5752', 'FCM5740-FCM5744', 'FCM5567'],
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Black anodized)',
      },
      {
        codes: ['FCM3479-FCM3605'],
        isWideBounds: true,
        finishOrPackagingNote: 'Steel AN 929 cap table range bounds',
        descriptionSuffix: ' (Steel)',
      },
    ],
  },
  {
    id: 'adp-allen-pipe-plugs-an932',
    fittingName: 'Allen-head pipe plug (AN 932)',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip AN 932 internal-hex Allen-head NPT pipe plug for sealing unused pipe ports',
    angle: '',
    hoseType: '',
    threadType: 'NPT / NPTF',
    connectionType: 'Internal-Hex Pipe Plug',
    sourcePage: 'Catalogue p. 24',
    segments: [
      { codes: ['FCM3684-FCM3687', 'FCM3749-FCM3750'] },
      {
        codes: ['FCM5684-FCM5687', 'FCM5749-FCM5750'],
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Black anodized)',
      },
    ],
  },
  {
    id: 'adp-orb-plugs-an814',
    fittingName: 'O-ring boss plug (AN 814)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip AN 814 threaded SAE ORB plug with O-ring seal for closing unused boss ports',
    angle: '',
    hoseType: '',
    threadType: 'SAE ORB',
    connectionType: 'Male ORB Plug',
    sourcePage: 'Catalogue p. 24',
    segments: [
      { codes: ['FCM3722-FCM3727', 'FCM3827-FCM3828'] },
      {
        codes: ['FCM5722-FCM5727', 'FCM5827-FCM5828'],
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Black anodized)',
      },
    ],
  },
  {
    id: 'adp-male-run-tee-an826',
    fittingName: 'Male run tee (AN 826)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Male fittings',
    descriptionBase: 'Aeroquip AN 826 run tee with two AN 37° flare ends and a male NPT pipe branch port',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN × NPT',
    connectionType: 'AN Male Run Tee w/ Male NPT',
    sourcePage: 'Catalogue p. 28',
    segments: [
      { codes: ['FCM5714'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCM2714', 'FCM2124-FCM2126', 'FCM2298-FCM2299'] },
      { codes: ['FCM5124-FCM5126'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCM2700-FCM2712'], finishOrPackagingNote: 'Steel', descriptionSuffix: ' (Steel)' },
    ],
  },
  {
    id: 'adp-flare-plugs-an806',
    fittingName: 'Flare plug (AN 806)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 806 37° flare-seat threaded plug for sealing unused AN flare connections',
    angle: '',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Male Flare-Seat Plug',
    sourcePage: 'Catalogue p. 24',
    segments: [
      { codes: ['FCM3712-FCM3719', 'FCM3701-FCM3708'] },
      { codes: ['FCM5712-FCM5719'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
    ],
  },
  {
    id: 'adp-bulkhead-locknuts-an924',
    fittingName: 'Bulkhead locknut (AN 924)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 924 retaining locknut for securing bulkhead adapters through mounting panels',
    angle: '',
    hoseType: '',
    threadType: 'JIC 37° / AN Bulkhead',
    connectionType: 'Bulkhead Retaining Locknut',
    sourcePage: 'Catalogue p. 27',
    segments: [
      { codes: ['FCM3556', 'FCM2099-FCM2106', 'FCM3833'] },
      {
        codes: ['FCM5556', 'FCM5099-FCM5106'],
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Black anodized)',
      },
      {
        codes: ['FCE3556', 'FCE2099-FCE2106'],
        finishOrPackagingNote: 'Nickel-plated',
        descriptionSuffix: ' (Nickel-plated)',
      },
      {
        codes: ['FCM2095-FCM2098', 'FCM3584-FCM3588'],
        finishOrPackagingNote: 'Steel',
        descriptionSuffix: ' (Steel)',
      },
    ],
  },
  {
    id: 'adp-tube-nuts-sleeves-an818-an819',
    fittingName: 'Tube nuts (AN 818) and tube sleeves (AN 819)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 818/AN 819 37° flared tube compression nut or sealing sleeve',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN Tube',
    connectionType: 'Tube Compression Hardware',
    sourcePage: 'Catalogue pp. 24–25',
    segments: [
      {
        codes: ['FCM3591-FCM3578'],
        descriptionSuffix: ' (Tube Nut AN 818)',
        connectionOverride: 'AN 818 Tube Nut',
      },
      {
        codes: ['FCM3554-FCM3830'],
        isWideBounds: true,
        descriptionSuffix: ' (Tube Nut AN 818)',
        connectionOverride: 'AN 818 Tube Nut',
      },
      {
        codes: ['FCM5554-FCM5830'],
        isWideBounds: true,
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Tube Nut AN 818, Black anodized)',
        connectionOverride: 'AN 818 Tube Nut',
      },
      {
        codes: ['FCM3667-FCM3832'],
        isWideBounds: true,
        descriptionSuffix: ' (Tube Sleeve AN 819)',
        connectionOverride: 'AN 819 Tube Sleeve',
      },
      {
        codes: ['FCM5669-FCM5832'],
        isWideBounds: true,
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Tube Sleeve AN 819, Black anodized)',
        connectionOverride: 'AN 819 Tube Sleeve',
      },
    ],
  },
  {
    id: 'adp-orb-to-male-37an',
    fittingName: 'O-ring boss to male 37° AN adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip straight adapter converting SAE O-ring boss port to male 37° AN flare connection',
    angle: 'Straight',
    hoseType: '',
    threadType: 'SAE ORB × JIC 37° / AN',
    connectionType: 'Male ORB × Male AN',
    sourcePage: 'Catalogue p. 25',
    technicalNote: 'Some listed variants are supplied with Viton O-rings.',
    segments: [
      { codes: ['FCM2992-FCM3003', 'FCM2957-FCM2960'] },
      { codes: ['FCM5992-FCM6003'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2953-FCE2956'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-low-profile-90-orb',
    fittingName: 'Low-profile 90° ORB-to-male 37° adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: '90-degree fittings',
    descriptionBase: 'Aeroquip compact low-profile 90° adapter from SAE O-ring boss port to male 37° AN flare',
    angle: '90°',
    hoseType: '',
    threadType: 'SAE ORB × JIC 37° / AN',
    connectionType: '90° Male ORB × Male AN',
    sourcePage: 'Catalogue p. 25',
    segments: [
      { codes: ['FCM2263'] },
      { codes: ['FCM5263'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2263'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-an-to-metric',
    fittingName: 'AN flare-to-metric adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Metric fittings',
    descriptionBase: 'Aeroquip straight adapter converting 37° AN flare to metric threaded port connection',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN × Metric',
    connectionType: 'Male AN × Metric Thread',
    sourcePage: 'Catalogue p. 25',
    segments: [
      { codes: ['FCM2239-FCM2245'] },
      { codes: ['FCM5240-FCM5246'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2240', 'FCE2243', 'FCE2246'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-tank-welding-bungs-an871',
    fittingName: 'Aluminum tank welding bung (AN 871)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Male fittings',
    descriptionBase: 'Aeroquip AN 871 weld-in aluminium tank fitting accepting male AN flare & O-ring sealing',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Weld-In Tank Bung',
    sourcePage: 'Catalogue p. 26',
    segments: [{ codes: ['FCM2403-FCM2407'], finishOrPackagingNote: 'Aluminium weld-in bung' }],
  },
  {
    id: 'adp-flare-to-braze',
    fittingName: 'Flare-to-braze adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip unplated steel adapter joining a 37° AN flare connection to braze-prepared tubing',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN × Tube Braze',
    connectionType: 'Male AN × Braze Socket',
    sourcePage: 'Catalogue p. 26',
    segments: [{ codes: ['FCM2871-FCM2880'], finishOrPackagingNote: 'Unplated steel' }],
  },
  {
    id: 'adp-bulkhead-unions-an832',
    fittingName: 'Bulkhead union (AN 832)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 832 straight through-panel bulkhead union joining AN 37° flare lines',
    angle: 'Straight',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Male AN × Male AN Bulkhead',
    sourcePage: 'Catalogue p. 26',
    segments: [
      { codes: ['FCM2769', 'FCM2071-FCM2077', 'FCM2770-FCM2779'] },
      { codes: ['FCE2769', 'FCE2071-FCE2077'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-45-90-bulkhead-unions',
    fittingName: '45° / 90° elbow bulkhead union (AN 837 / AN 833)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 837 / AN 833 angled through-panel bulkhead union for routing flare lines through panels',
    angle: '45° / 90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Angled Bulkhead Union',
    sourcePage: 'Catalogue p. 26',
    segments: [
      {
        codes: ['FCM2893', 'FCM2127-FCM2128', 'FCM2425-FCM2426', 'FCM2781-FCM2788'],
        angleOverride: '45°',
        descriptionSuffix: ' (45° AN 837)',
      },
      {
        codes: ['FCM2799', 'FCM2081-FCM2086', 'FCM2790-FCM2798'],
        angleOverride: '90°',
        descriptionSuffix: ' (90° AN 833)',
      },
      {
        codes: ['FCE2799', 'FCE2081-FCE2084'],
        angleOverride: '90°',
        finishOrPackagingNote: 'Nickel-plated',
        descriptionSuffix: ' (90° AN 833, Nickel-plated)',
      },
    ],
  },
  {
    id: 'adp-bulkhead-tees-an834-an804',
    fittingName: 'Bulkhead tee (AN 834 / AN 804)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 834 / AN 804 through-panel bulkhead tee creating a branch or run port on a panel line',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Through-Panel Bulkhead Tee',
    sourcePage: 'Catalogue p. 27',
    segments: [
      { codes: ['FCM2808', 'FCM2091-FCM2093', 'FCM2899', 'FCM2800-FCM2807'], descriptionSuffix: ' (Branch Tee)' },
      { codes: ['FCM2815-FCM2816', 'FCM2809-FCM2814'], descriptionSuffix: ' (Run Tee)' },
      { codes: ['FCE2815'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Run Tee, Nickel-plated)' },
      {
        codes: ['FCM2117-FCM2180'],
        isWideBounds: true,
        finishOrPackagingNote: 'Bulkhead run tee table bounds (listed variants)',
        descriptionSuffix: ' (Run Tee)',
      },
    ],
  },
  {
    id: 'adp-bulkhead-male-female-conn',
    fittingName: 'Bulkhead male / female pipe connector',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip threaded through-panel bulkhead connector for passing NPT pipe lines across a panel',
    angle: 'Straight',
    hoseType: '',
    threadType: 'NPT / JIC',
    connectionType: 'Bulkhead Pipe Connector',
    sourcePage: 'Catalogue p. 27',
    segments: [
      { codes: ['FCM2831-FCM2835'], descriptionSuffix: ' (Male)', connectionOverride: 'Male Bulkhead Connector' },
      { codes: ['FCM2821-FCM2825'], descriptionSuffix: ' (Female)', connectionOverride: 'Female Bulkhead Connector' },
    ],
  },
  {
    id: 'adp-union-tee-an824',
    fittingName: 'Union tee (AN 824)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'JIC fittings',
    descriptionBase: 'Aeroquip AN 824 three-way union tee connecting three matching AN 37° flare lines',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: '3-Way AN Flare Union Tee',
    sourcePage: 'Catalogue p. 28',
    segments: [
      { codes: ['FCM2060-FCM2066'] },
      { codes: ['FCM5060-FCM5065'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2060-FCE2064'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-male-branch-tee-an825',
    fittingName: 'Male branch tee (AN 825)',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Male fittings',
    descriptionBase: 'Aeroquip AN 825 branch tee with two AN 37° flare run ends and a male NPT pipe branch port',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN × NPT',
    connectionType: 'AN Male Branch Tee w/ Male NPT',
    sourcePage: 'Catalogue p. 28',
    segments: [
      { codes: ['FCM2187', 'FCM2121-FCM2123', 'FCM2251-FCM2252'] },
      {
        codes: ['FCM5187', 'FCM5121-FCM5123'],
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Black anodized)',
      },
      {
        codes: ['FCE2187', 'FCE2121-FCE2122'],
        finishOrPackagingNote: 'Nickel-plated',
        descriptionSuffix: ' (Nickel-plated)',
      },
    ],
  },
  {
    id: 'adp-female-pipe-flare-tees',
    fittingName: 'Female pipe flare tee',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Female fittings',
    descriptionBase: 'Aeroquip female-threaded NPT pipe and AN flare tee for hydraulic branch connections',
    angle: '90°',
    hoseType: '',
    threadType: 'NPT × JIC 37° / AN',
    connectionType: 'Female Pipe Flare Tee',
    sourcePage: 'Catalogue p. 28',
    segments: [{ codes: ['FCM2881-FCM2885', 'FCM2817-FCM2819'] }],
  },
  {
    id: 'adp-female-flare-tee',
    fittingName: 'Female flare tee / tee with female bottom',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Female fittings',
    descriptionBase: 'Aeroquip female AN flare branch tee including bottom-entry female configuration',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female Flare Branch Tee',
    sourcePage: 'Catalogue p. 29',
    segments: [{ codes: ['FCM2173-FCM2177', 'FCM2281-FCM2286'] }],
  },
  {
    id: 'adp-female-pipe-tee-an917',
    fittingName: 'Female pipe tee (AN 917)',
    category: 'NPT',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'NPT fittings',
    descriptionBase: 'Aeroquip AN 917 three-way female NPT pipe-thread tee for branching pipe lines',
    angle: '90°',
    hoseType: '',
    threadType: 'NPT / NPTF',
    connectionType: 'Female NPT × Female NPT Tee',
    sourcePage: 'Catalogue p. 29',
    segments: [
      { codes: ['FCM2150-FCM2152'] },
      { codes: ['FCM5150-FCM5152'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2150'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'adp-female-on-run-tee',
    fittingName: 'Female-on-run tee',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Female fittings',
    descriptionBase: 'Aeroquip tee adapter featuring a female threaded port on the run/branch leg',
    angle: '90°',
    hoseType: '',
    threadType: 'JIC 37° / AN',
    connectionType: 'Female-on-Run Tee',
    sourcePage: 'Catalogue p. 29',
    segments: [
      { codes: ['FCM2254-FCM2259'] },
      { codes: ['FCM5254-FCM5256'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
    ],
  },

  // =========================================================================
  // 8. Brake, fuel-system and carburetor fittings (Cat. pp. 29-35)
  // =========================================================================
  {
    id: 'brake-flare-to-inv-flare',
    fittingName: 'Brake flare-to-inverted-flare adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip steel brake adapter connecting SAE 37° hose flare to inverted-flare brake threads',
    angle: 'Straight',
    hoseType: 'Brake Hose',
    threadType: 'SAE 37° × Inverted Flare',
    connectionType: 'Brake Flare Adapter',
    sourcePage: 'Catalogue pp. 29–30',
    technicalNote: 'Keep exact vehicle/brake thread pattern verified before installation.',
    segments: [{ codes: ['FCM2926-FCM2935', 'FCM2950', 'FCM2925', 'FCM2936-FCM2937'], finishOrPackagingNote: 'Steel' }],
  },
  {
    id: 'brake-sae-banjo',
    fittingName: 'SAE banjo brake adapters and bolts',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip SAE banjo brake-line connection adapter or matching banjo bolt',
    angle: 'Straight',
    hoseType: 'Brake Hose',
    threadType: 'SAE Banjo',
    connectionType: 'Banjo Brake Adapter / Bolt',
    sourcePage: 'Catalogue p. 30',
    technicalNote: 'Crushwashers (FCM3642, FCM3513) are specified separately.',
    segments: [
      { codes: ['FCM2938-FCM2940'], descriptionSuffix: ' (Banjo Adapter)', connectionOverride: 'SAE Banjo Adapter' },
      { codes: ['FCM2921-FCM2922'], descriptionSuffix: ' (Banjo Bolt)', connectionOverride: 'SAE Banjo Bolt' },
    ],
  },
  {
    id: 'brake-banjo-crushwashers',
    fittingName: 'Banjo brake crushwasher',
    category: 'Other',
    mainCategory: 'Hydraulic accessories',
    subcategory: 'Hydraulic seals',
    descriptionBase: 'Aeroquip sealing crushwasher for SAE and metric banjo brake-line fittings',
    angle: '',
    hoseType: 'Brake Hose',
    threadType: 'Banjo Seal',
    connectionType: 'Crushwasher Seal',
    sourcePage: 'Catalogue p. 30',
    segments: [
      { codes: ['FCM3642'], descriptionSuffix: ' (SAE & Metric Banjo)' },
      { codes: ['FCM3513'], descriptionSuffix: ' (SAE Banjo)' },
    ],
  },
  {
    id: 'brake-metric-adapters',
    fittingName: 'Metric brake adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Metric fittings',
    descriptionBase: 'Aeroquip steel brake adapter converting SAE 37° male flare to metric brake-thread port',
    angle: 'Straight',
    hoseType: 'Brake Hose',
    threadType: 'SAE 37° × Metric Brake',
    connectionType: 'Metric Brake Adapter',
    sourcePage: 'Catalogue p. 30',
    segments: [{ codes: ['FCM2941-FCM2944', 'FCM2966-FCM2967'], finishOrPackagingNote: 'Steel' }],
  },
  {
    id: 'brake-sae-to-metric-flare',
    fittingName: 'SAE flare-to-metric flare adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Metric fittings',
    descriptionBase: 'Aeroquip brake adapter joining SAE 37° hose fittings to metric flare brake connections',
    angle: 'Straight',
    hoseType: 'Brake Hose',
    threadType: 'SAE 37° × Metric Flare',
    connectionType: 'Flare-to-Metric Flare Adapter',
    sourcePage: 'Catalogue p. 30',
    segments: [{ codes: ['FCM2945-FCM2946'] }],
  },
  {
    id: 'brake-metric-banjo',
    fittingName: 'Metric banjo brake adapters and bolts',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Metric fittings',
    descriptionBase: 'Aeroquip metric banjo brake-line connection fitting or matching metric banjo bolt',
    angle: 'Straight',
    hoseType: 'Brake Hose',
    threadType: 'Metric Banjo',
    connectionType: 'Metric Banjo Adapter / Bolt',
    sourcePage: 'Catalogue p. 30',
    segments: [
      { codes: ['FCM2947-FCM2948'], descriptionSuffix: ' (Metric Banjo Adapter)', connectionOverride: 'Metric Banjo Adapter' },
      { codes: ['FCM2923', 'FCM2968'], descriptionSuffix: ' (Metric Banjo Bolt)', connectionOverride: 'Metric Banjo Bolt' },
    ],
  },
  {
    id: 'fuel-aluminum-banjo',
    fittingName: 'Aluminum banjo fitting',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Swivel fittings',
    descriptionBase: 'Aeroquip aluminium banjo fuel hose fitting for Holley and Weber carburetor systems',
    angle: '90°',
    hoseType: 'Fuel System Hose',
    threadType: 'Banjo (Holley / Weber)',
    connectionType: 'Aluminium Fuel Banjo',
    sourcePage: 'Catalogue p. 31',
    segments: [{ codes: ['FCM1066-FCM1070'], finishOrPackagingNote: 'Aluminium' }],
  },
  {
    id: 'fuel-pump-adapters',
    fittingName: 'Fuel pump adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip threaded fuel-pump adapter for inverted-flare, pipe-to-flare & specific pump ports',
    angle: 'Straight',
    hoseType: 'Fuel System Hose',
    threadType: 'Inverted Flare / NPT × AN',
    connectionType: 'Fuel Pump Adapter',
    sourcePage: 'Catalogue p. 31',
    segments: [
      { codes: ['FCM2108', 'FCM2111'] },
      { codes: ['FCE2185'], finishOrPackagingNote: 'Steel / Nickel-plated', descriptionSuffix: ' (Steel / Nickel)' },
    ],
  },
  {
    id: 'fuel-aluminum-blocks',
    fittingName: 'Aluminum fuel block',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip multi-port aluminium fuel distribution block with pipe ports for fuel-line routing',
    angle: 'Straight',
    hoseType: 'Fuel System Hose',
    threadType: 'NPT Multi-Port',
    connectionType: 'Fuel Distribution Manifold Block',
    sourcePage: 'Catalogue p. 32',
    segments: [
      { codes: ['FCM2178', 'FCM2179'], finishOrPackagingNote: 'Aluminium' },
      { codes: ['FCM5179'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2179'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'fuel-inline-pressure',
    fittingName: 'In-line fuel pressure adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip multi-port in-line fuel pressure adapter for fuel feed and pressure-gauge take-off',
    angle: 'Straight',
    hoseType: 'Fuel System Hose',
    threadType: 'AN / NPT Gauge Port',
    connectionType: 'In-Line Fuel Pressure Block',
    sourcePage: 'Catalogue p. 32',
    segments: [
      { codes: ['FCM2183-FCM2184'] },
      { codes: ['FCM5183-FCM5184'], finishOrPackagingNote: 'Black anodized', descriptionSuffix: ' (Black anodized)' },
      { codes: ['FCE2183-FCE2184'], finishOrPackagingNote: 'Nickel-plated', descriptionSuffix: ' (Nickel-plated)' },
    ],
  },
  {
    id: 'fuel-carburetor-adapters',
    fittingName: 'Carburetor adapter',
    category: 'Adapter / plug',
    mainCategory: 'Hydraulic fittings and adapters',
    subcategory: 'Straight adapters',
    descriptionBase: 'Aeroquip carburetor fuel-inlet adapter for Holley, Quadrajet, Carter, Weber or Demon patterns',
    angle: 'Straight',
    hoseType: 'Fuel System Hose',
    threadType: 'Carburetor Spec Thread × AN',
    connectionType: 'Carburetor Fuel Adapter',
    sourcePage: 'Catalogue pp. 33–34',
    technicalNote: 'Specific vehicle/carburetor thread patterns apply; verify thread spec before fitting.',
    segments: [
      {
        codes: [
          'FCM2113',
          'FCM2114',
          'FCM2961',
          'FCM2110',
          'FCM2193',
          'FCM2192',
          'FCM2107',
          'FCM2112',
          'FCM2116',
          'FCM2247-FCM2249',
        ],
      },
      {
        codes: ['FCM5110-FCM5116', 'FCM5192-FCM5193', 'FCM5107', 'FCM5247-FCM5248'],
        finishOrPackagingNote: 'Black anodized',
        descriptionSuffix: ' (Black anodized)',
      },
      {
        codes: ['FCE2110-FCE2116', 'FCE2192', 'FCE2107', 'FCE2247'],
        finishOrPackagingNote: 'Nickel-plated',
        descriptionSuffix: ' (Nickel-plated)',
      },
      {
        codes: ['FCR2248'],
        finishOrPackagingNote: 'Carded/retail (FC)',
        descriptionSuffix: ' (Carded)',
      },
    ],
  },
  {
    id: 'hose-fuel-pump-to-carb-kits',
    fittingName: 'Fuel pump-to-carburetor hose kit',
    category: 'Hose',
    mainCategory: 'Hydraulic hoses',
    subcategory: 'Special application hoses',
    descriptionBase: 'Aeroquip preassembled fuel pump-to-carburetor hose & fitting kit for Holley / GM / Ford',
    angle: 'Not applicable',
    hoseType: 'Preassembled Fuel Hose Kit',
    threadType: 'AN / Carburetor Spec',
    connectionType: 'Preassembled Fuel Hose Assembly',
    sourcePage: 'Catalogue p. 32',
    segments: [{ codes: ['FCP0138-FCP0140'], finishOrPackagingNote: 'Preassembled hose & fitting kit' }],
  },
  {
    id: 'hose-dual-feed-carb-assemblies',
    fittingName: 'Dual-feed carburetor hose assembly',
    category: 'Hose',
    mainCategory: 'Hydraulic hoses',
    subcategory: 'Special application hoses',
    descriptionBase: 'Aeroquip ready-to-install dual-feed carburetor braided hose assembly for Holley carburetors',
    angle: 'Not applicable',
    hoseType: 'Dual-Feed Fuel Hose Assembly',
    threadType: 'AN / Holley Dual-Feed',
    connectionType: 'Preassembled Dual-Feed Hose Assembly',
    sourcePage: 'Catalogue p. 35',
    segments: [
      {
        codes: ['FCP0129', 'FCP0101-FCP0102', 'FCP0134'],
        finishOrPackagingNote: 'Ready-to-install dual-feed assembly',
      },
    ],
  },

  // =========================================================================
  // 9. Quick-disconnect couplings (Cat. p. 35)
  // =========================================================================
  {
    id: 'qd-radiator-male-al',
    fittingName: 'Radiator / cooling refill quick-disconnect – male aluminium',
    category: 'Quick coupler',
    mainCategory: 'Hydraulic couplings',
    subcategory: 'Male couplers',
    descriptionBase: 'Aeroquip lightweight male aluminium radiator/cooling refill quick-disconnect half (1/2" Viton)',
    angle: 'Straight',
    hoseType: '',
    threadType: '1/2" Thread',
    connectionType: 'Male Quick-Disconnect Coupling',
    fixedSize: '1/2"',
    sourcePage: 'Catalogue p. 35',
    technicalNote: 'Rated 250 psi, -15°F to +300°F with Viton seals.',
    segments: [{ codes: ['FBM1153'], finishOrPackagingNote: 'Aluminium, Viton seals, bulk (FB)' }],
  },
  {
    id: 'qd-radiator-female-steel',
    fittingName: 'Radiator / cooling refill quick-disconnect – female steel',
    category: 'Quick coupler',
    mainCategory: 'Hydraulic couplings',
    subcategory: 'Female couplers',
    descriptionBase: 'Aeroquip female steel radiator/cooling refill quick-disconnect coupling half (Viton seals)',
    angle: 'Straight',
    hoseType: '',
    threadType: 'Quick-Disconnect',
    connectionType: 'Female Quick-Disconnect Coupling',
    sourcePage: 'Catalogue p. 35',
    technicalNote: 'Rated 250 psi, -15°F to +300°F with Viton seals.',
    segments: [{ codes: ['FBM3113'], finishOrPackagingNote: 'Steel, Viton seals, bulk (FB)' }],
  },
  {
    id: 'qd-radiator-female-al',
    fittingName: 'Radiator / cooling refill quick-disconnect – female aluminium',
    category: 'Quick coupler',
    mainCategory: 'Hydraulic couplings',
    subcategory: 'Female couplers',
    descriptionBase: 'Aeroquip female aluminium radiator/cooling refill quick-disconnect coupling half (Viton seals)',
    angle: 'Straight',
    hoseType: '',
    threadType: 'Quick-Disconnect',
    connectionType: 'Female Quick-Disconnect Coupling',
    sourcePage: 'Catalogue p. 35',
    technicalNote: 'Rated 250 psi, -15°F to +300°F with Viton seals.',
    segments: [{ codes: ['FBM3114'], finishOrPackagingNote: 'Aluminium, Viton seals, bulk (FB)' }],
  },
  {
    id: 'qd-pressure-sensing-and-fuel-check',
    fittingName: 'Pressure-sensing & fuel-check quick-disconnect coupling',
    category: 'Quick coupler',
    mainCategory: 'Hydraulic couplings',
    subcategory: 'Quick couplers',
    descriptionBase: 'Aeroquip self-sealing diagnostic quick-disconnect coupling half (up to 7,000 psi, not for brake fluid)',
    angle: 'Straight',
    hoseType: '',
    threadType: 'Diagnostic Quick-Disconnect',
    connectionType: 'Self-Sealing Quick-Disconnect',
    sourcePage: 'Catalogue p. 35',
    technicalNote: 'Listed at up to 7,000 psi; explicitly marked NOT for brake fluid. FCM3081 & FCM3083 also serve fuel-check lines.',
    segments: [
      {
        codes: ['FCM3081', 'FCM3083'],
        descriptionSuffix: ' (Pressure-sensing & fuel-check)',
      },
      { codes: ['FCM3082', 'FCM3084-FCM3086'] },
      {
        codes: ['FCM3087'],
        descriptionSuffix: ' (Dust Cap)',
        connectionOverride: 'Quick-Disconnect Dust Cap',
      },
    ],
  },
  {
    id: 'qd-push-pull-hydraulic',
    fittingName: 'PUSH-PULL hydraulic coupling',
    category: 'Quick coupler',
    mainCategory: 'Hydraulic couplings',
    subcategory: 'Quick couplers',
    descriptionBase: 'Aeroquip PUSH-PULL self-sealing plated-steel hydraulic quick-disconnect coupling (Buna-N seals)',
    angle: 'Straight',
    hoseType: '',
    threadType: 'PUSH-PULL Hydraulic',
    connectionType: 'Self-Sealing Hydraulic Coupling',
    sourcePage: 'Catalogue p. 35',
    technicalNote: 'Working pressure 4,000–5,000 psi by size; Buna-N seals; NOT recommended for brake systems.',
    segments: [
      {
        codes: ['FBM3011-FBM3013', 'FBM3015-FBM3016'],
        finishOrPackagingNote: 'Plated steel, Buna-N seals, bulk (FB)',
      },
    ],
  },
];

/**
 * Expands all verified Aeroquip Performance Products (by Danfoss) catalogue entries
 * into deduplicated FittingInput records with `brand: 'Aeroquip'`, canonical categories,
 * and concise one-line descriptions.
 */
export function buildAeroquipCatalogueInputs(): FittingInput[] {
  const byCode = new Map<string, FittingInput>();
  const priorityClaimed = new Set<string>();

  interface PendingCandidate {
    code: string;
    priority: number; // 1 = explicit single, 2 = small consecutive range (<=40), 3 = wide table bounds
    spec: AeroquipFamilySpec;
    seg: AeroquipFamilySpec['segments'][number];
    rangeExpr: string;
  }

  const candidates: PendingCandidate[] = [];

  for (const spec of AEROQUIP_FAMILIES) {
    for (const seg of spec.segments) {
      for (const expr of seg.codes) {
        const parsed = parseCodeExpression(expr);
        if (parsed.codes.length === 0) continue;

        if (seg.isWideBounds || parsed.span > 40) {
          // Wide table min-max bounds: add only explicit start and end boundaries
          const endpoints = Array.from(new Set([parsed.codes[0], parsed.codes[parsed.codes.length - 1]]));
          for (const code of endpoints) {
            candidates.push({ code, priority: 3, spec, seg, rangeExpr: expr });
          }
        } else {
          const priority = parsed.span === 1 ? 1 : 2;
          for (const code of parsed.codes) {
            candidates.push({ code, priority, spec, seg, rangeExpr: expr });
          }
        }
      }
    }
  }

  // Sort strictly so explicit single codes (1) win over narrow ranges (2), which win over wide bounds (3)
  candidates.sort((a, b) => a.priority - b.priority);

  for (const item of candidates) {
    const code = item.code.trim().toUpperCase();
    if (!code || priorityClaimed.has(code)) continue;
    priorityClaimed.add(code);

    const { spec, seg } = item;
    const finishNote = seg.finishOrPackagingNote || inferFinishNoteFromCode(code);
    const descSuffix = seg.descriptionSuffix || '';
    const description = `${spec.descriptionBase}${descSuffix}`.replace(/\s+/g, ' ').trim().slice(0, 500);

    const notesParts = [
      `Brand: Aeroquip (Danfoss) · Family: ${spec.fittingName}`,
      `Part Code: ${code}${item.rangeExpr.includes('-') ? ` (series ${item.rangeExpr})` : ''}`,
      finishNote ? `Finish/Pkg: ${finishNote}` : '',
      spec.technicalNote || '',
      `Source: Aeroquip ${spec.sourcePage}`,
      AEROQUIP_COMPATIBILITY_NOTE,
    ].filter(Boolean);

    byCode.set(code, {
      jachrisCode: '',
      regularCode: code,
      category: spec.category,
      description,
      size: (spec.fixedSize || '').slice(0, 60),
      angle: (seg.angleOverride ?? spec.angle).slice(0, 40),
      hoseType: spec.hoseType.slice(0, 80),
      gatesCode: '',
      supplierItemCode: code.slice(0, 80),
      threadType: spec.threadType.slice(0, 80),
      connectionType: (seg.connectionOverride ?? spec.connectionType).slice(0, 80),
      technicalNotes: notesParts.join(' · ').slice(0, 1500),
      isSample: false,
      brand: 'Aeroquip',
      mainCategory: spec.mainCategory,
      subcategory: spec.subcategory.slice(0, 100),
    });
  }

  return Array.from(byCode.values()).sort((a, b) =>
    a.supplierItemCode.localeCompare(b.supplierItemCode)
  );
}
