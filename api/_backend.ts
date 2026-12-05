import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
  body?: unknown;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => unknown;
  setHeader?: (name: string, value: string | string[]) => unknown;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAPPED_MAIN_ADMIN_EMAIL = 'davidmwelwa91@gmail.com';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function resolveProjectRoot(): string {
  const candidates = [process.cwd(), path.resolve(__dirname, '..'), __dirname];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'firebase-applet-config.json'))) {
      return candidate;
    }
  }
  return process.cwd();
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const rootDir = resolveProjectRoot();
  const configPath = path.resolve(rootDir, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
  if (!parsed.projectId || !parsed.apiKey || !parsed.firestoreDatabaseId) {
    throw new Error('Invalid firebase-applet-config.json configuration.');
  }
  return {
    projectId: parsed.projectId,
    apiKey: parsed.apiKey,
    firestoreDatabaseId: parsed.firestoreDatabaseId,
  };
}

class HttpAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function parseJsonBody<T>(req: ApiRequest): T {
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    return (trimmed ? JSON.parse(trimmed) : {}) as T;
  }
  if (req.body && typeof req.body === 'object') {
    return req.body as T;
  }
  return {} as T;
}

export function assertMethod(
  req: ApiRequest,
  res: ApiResponse,
  expectedMethod: 'GET' | 'POST'
): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== expectedMethod) {
    res.setHeader?.('Allow', expectedMethod);
    res.status(405).json({ error: `Method ${method} not allowed. Use ${expectedMethod}.` });
    return false;
  }
  return true;
}

type BackendUserRole = 'main_admin' | 'admin' | 'user';

async function verifyFirebaseUserRequest(
  req: ApiRequest,
  options: { allowedRoles?: BackendUserRole[]; allowQuotaFallbackForStandardUser?: boolean } = {}
): Promise<{ uid: string; email: string; role: BackendUserRole; config: FirebaseAppletConfig }> {
  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] || '' : rawAuth || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    throw new HttpAuthError(401, 'Missing Authorization Bearer token. Please sign in again.');
  }

  const config = loadFirebaseAppletConfig();
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    throw new HttpAuthError(401, 'Invalid or expired Firebase authentication token.');
  }

  const lookupJson = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const account = lookupJson.users?.[0];
  const uid = account?.localId?.trim() || '';
  const email = account?.email?.trim() || '';
  const emailVerified = account?.emailVerified === true;

  if (!uid || !email || !emailVerified) {
    throw new HttpAuthError(401, 'Verified Google account required.');
  }

  if (email.toLowerCase() === BOOTSTRAPPED_MAIN_ADMIN_EMAIL) {
    return { uid, email, role: 'main_admin', config };
  }

  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/users/${encodeURIComponent(uid)}`;

  const docRes = await fetch(docUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!docRes.ok) {
    // During Firestore daily read quota exhaustion, allow already-verified Google users on non-admin AI routes
    if (
      docRes.status === 429 &&
      options.allowQuotaFallbackForStandardUser &&
      !options.allowedRoles
    ) {
      return { uid, email, role: 'user', config };
    }
    throw new HttpAuthError(403, 'User profile and active access status could not be verified.');
  }

  const docJson = (await docRes.json()) as {
    fields?: {
      role?: { stringValue?: string };
      status?: { stringValue?: string };
    };
  };
  const rawRole = docJson.fields?.role?.stringValue || 'user';
  const role: BackendUserRole =
    rawRole === 'main_admin' || rawRole === 'admin' ? rawRole : 'user';
  const status = docJson.fields?.status?.stringValue || '';

  if (status !== 'active') {
    throw new HttpAuthError(403, 'Forbidden: Active user account required.');
  }

  if (options.allowedRoles && !options.allowedRoles.includes(role)) {
    throw new HttpAuthError(403, 'Forbidden: Insufficient permissions for this endpoint.');
  }

  return { uid, email, role, config };
}

export async function verifyActiveUserRequest(req: ApiRequest) {
  return verifyFirebaseUserRequest(req, { allowQuotaFallbackForStandardUser: true });
}

export async function verifyAdminRequest(req: ApiRequest) {
  return verifyFirebaseUserRequest(req, { allowedRoles: ['main_admin', 'admin'] });
}

async function verifyMainAdminRequest(
  req: ApiRequest
): Promise<{ uid: string; email: string; config: FirebaseAppletConfig }> {
  return verifyFirebaseUserRequest(req, { allowedRoles: ['main_admin'] });
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseModelJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    if (firstObj >= 0 && lastObj > firstObj) {
      try {
        return JSON.parse(cleaned.slice(firstObj, lastObj + 1)) as T;
      } catch {
        // Ignore slice retry
      }
    }
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf('}');
    if (firstArr === 0 && lastArr > 0) {
      try {
        return JSON.parse(`${cleaned.slice(0, lastArr + 1)}]`) as T;
      } catch {
        // Ignore array recovery
      }
    }
    throw err;
  }
}

function extractUpstreamError(err: unknown): { status: number; message: string; isTransient: boolean } {
  const raw = err instanceof Error ? err.message : String(err || 'Upstream AI request failed.');
  let status = 500;
  let message = raw;

  try {
    const jsonStart = raw.indexOf('{');
    if (jsonStart >= 0) {
      const parsed = JSON.parse(raw.slice(jsonStart));
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') status = parsed.error.code;
        if (typeof parsed.error.message === 'string') message = parsed.error.message;
      }
    }
  } catch {
    // Keep raw message if not JSON
  }

  const errObj = err as { status?: number; code?: number } | undefined;
  if (typeof errObj?.status === 'number') status = errObj.status;
  if (typeof errObj?.code === 'number' && status === 500) status = errObj.code;

  const upper = `${status} ${raw}`.toUpperCase();
  const isTransient =
    status === 404 ||
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('TIMEOUT');

  return { status, message, isTransient };
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>,
  preferFastModel = false
): Promise<GenerateContentResponse> {
  const requestedThinking =
    (params.config?.thinkingConfig as { thinkingLevel?: ThinkingLevel } | undefined)?.thinkingLevel;

  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayMs: number }> =
    preferFastModel
      ? [
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
          { model: 'gemini-4-hydrogen', thinkingLevel: requestedThinking || ThinkingLevel.LOW, delayMs: 300 },
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 900 },
        ]
      : [
          { model: 'gemini-4-hydrogen', thinkingLevel: requestedThinking || ThinkingLevel.LOW, delayMs: 0 },
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.LOW, delayMs: 400 },
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 1100 },
        ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const nextConfig = params.config
        ? {
            ...params.config,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          }
        : undefined;
      return await ai.models.generateContent({
        model: attempt.model,
        ...params,
        ...(nextConfig ? { config: nextConfig } : {}),
      });
    } catch (err) {
      lastErr = err;
      const info = extractUpstreamError(err);
      if (!info.isTransient) {
        throw err;
      }
    }
  }

  throw lastErr;
}

export async function handleHealth(_req: ApiRequest, res: ApiResponse): Promise<void> {
  res.status(200).json({ status: 'ok', service: 'hazmat-fittings-decoder' });
}

export async function handleSystemOverview(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const authCtx = await verifyMainAdminRequest(req);
    const port = Number(process.env.PORT) || 3000;
    const runtimeLabel = process.env.VERCEL ? 'vercel-serverless' : process.env.NODE_ENV || 'development';
    res.status(200).json({
      status: 'ok',
      verifiedEmail: authCtx.email,
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        environment: runtimeLabel,
        port,
      },
      firebase: {
        projectId: authCtx.config.projectId,
        firestoreDatabaseId: authCtx.config.firestoreDatabaseId,
      },
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      registeredEndpoints: [
        { method: 'GET', path: '/api/health', access: 'Public' },
        { method: 'POST', path: '/api/ocr', access: 'Active Signed-in User (Bearer)' },
        { method: 'POST', path: '/api/decode-ai', access: 'Active Signed-in User (Bearer)' },
        { method: 'POST', path: '/api/designer-interpret', access: 'Active Signed-in User (Bearer)' },
        { method: 'POST', path: '/api/categorize-fittings', access: 'Admin / Main Admin (Bearer)' },
        { method: 'GET', path: '/api/system-overview', access: 'Main Admin (Bearer)' },
      ],
    });
  } catch (error) {
    if (error instanceof HttpAuthError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: 'Unable to load system overview.' });
  }
}

export async function handleOcr(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    await verifyActiveUserRequest(req);
    const { mimeType, base64Data, fileName } = parseJsonBody<{
      mimeType?: string;
      base64Data?: string;
      fileName?: string;
    }>(req);

    if (!mimeType || !base64Data) {
      res.status(400).json({ error: 'Missing mimeType or base64Data for OCR extraction.' });
      return;
    }

    const allowedMimePrefixes = ['image/', 'application/pdf'];
    const isAllowed = allowedMimePrefixes.some((prefix) => mimeType.startsWith(prefix));
    if (!isAllowed) {
      res.status(400).json({
        error: `Unsupported file type (${mimeType}). Upload PDF, PNG, JPEG, WEBP, or HEIC documents.`,
      });
      return;
    }

    const ai = getGeminiClient();

    const prompt = [
      'You are an industrial hydraulic parts order OCR extractor capable of reading documents in ANY orientation.',
      `Inspect the uploaded document (${fileName || 'uploaded document'}) carefully.`,
      'IMPORTANT ORIENTATION RULE: The document or individual pages/tables/labels inside it may be portrait, landscape, rotated 90° clockwise, rotated 90° counter-clockwise (270°), upside-down (180°), angled, or skewed.',
      'First determine the text orientation for each page or region, mentally orient it upright so you read every line accurately in natural left-to-right, top-to-bottom reading order—never return garbled text or skip sideways/upside-down text.',
      'Extract every hydraulic fitting order line, part code, quantity, and item description verbatim—do NOT invent or normalize codes that are not printed on the document.',
      'Return a JSON object containing detectedOrientation, orientationNote, rawText (full upright-ordered extracted text), and orderLines (an array of clean individual lines containing fitting codes or descriptions).',
    ].join(' ');

    const response = await generateContentWithRetry(ai, {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedOrientation: {
              type: Type.STRING,
              enum: ['UPRIGHT_0', 'ROTATED_90_CW', 'ROTATED_180', 'ROTATED_90_CCW', 'MIXED_OR_SKEWED'],
              description: 'Detected orientation of the primary document content.',
            },
            orientationNote: {
              type: Type.STRING,
              description: 'Brief plain-English note on document orientation (e.g., upright, rotated 90° clockwise, upside-down, or mixed landscape/portrait pages).',
            },
            rawText: {
              type: Type.STRING,
              description: 'Full verbatim OCR text extracted from the document in proper upright reading order.',
            },
            orderLines: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Individual order lines or fitting codes extracted one per entry.',
            },
          },
          required: ['detectedOrientation', 'orientationNote', 'rawText', 'orderLines'],
        },
      },
    });

    const parsed = parseModelJson<Record<string, unknown>>(response.text, {});
    res.status(200).json({
      detectedOrientation:
        typeof parsed.detectedOrientation === 'string' ? parsed.detectedOrientation : 'UPRIGHT_0',
      orientationNote: typeof parsed.orientationNote === 'string' ? parsed.orientationNote : '',
      rawText: typeof parsed.rawText === 'string' ? parsed.rawText : '',
      orderLines: Array.isArray(parsed.orderLines) ? parsed.orderLines : [],
    });
  } catch (error) {
    if (error instanceof HttpAuthError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('OCR extraction failed:', error);
    const { status, message } = extractUpstreamError(error);
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}

export async function handleDecodeAi(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    await verifyActiveUserRequest(req);
    const { lines, catalogueReferences, hazmatStockReferences, gatesReferences } = parseJsonBody<{
      lines?: string[];
      catalogueReferences?: Array<{
        id: string;
        brand?: string;
        jachrisCode: string;
        regularCode: string;
        category: string;
        description: string;
        size: string;
        angle: string;
        hoseType: string;
        gatesCode: string;
        supplierItemCode: string;
        stockItemCode?: string;
        threadType: string;
        connectionType: string;
      }>;
      hazmatStockReferences?: Array<{
        stockCode: string;
        customerStockCode: string;
        hazmatCode: string;
        itemDescription: string;
        section: string;
      }>;
      gatesReferences?: Array<{
        abbreviation: string;
        number: string;
        description: string;
      }>;
    }>(req);

    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Provide at least one order line or fitting code to decode.' });
      return;
    }

    if (lines.length > 100) {
      res.status(400).json({ error: 'Maximum 100 lines per AI decoding batch.' });
      return;
    }

    const ai = getGeminiClient();

    const systemInstruction = [
      'You are the Hazmat Multi-Brand Hydraulic Fittings & Hoses Decoding Engine.',
      'STRICT RULES (NON-NEGOTIABLE):',
      '1. Evaluate ALL brand code columns together: jachrisCode (Jachris/Customer), regularCode, gatesCode (Gates), supplierItemCode (Hazmat, Aeroquip/Danfoss, Manuli, or OEM), stockItemCode (Mining Stock), and brand. The provided catalogueReferences and hazmatStockReferences JSON arrays are the PRIMARY SOURCE OF TRUTH; use gatesReferences for official Gates abbreviations.',
      '2. Multi-brand nomenclature guides (use when an exact SKU is not in catalogueReferences):',
      '   - Manuli Hoses: H01/H02 (wire braid 1SN/2SN/2SC), H04 (suction/return), H10 (RockMaster 4SP/4SH spiral), H11 (DiamondSpir/extreme), trailing 2-3 digits = mm bore (06=-4, 10=-6, 12=-8, 16=-10, 19=-12, 25=-16, 31/32=-20, 38/40=-24, 51=-32).',
      '   - Manuli Fittings: M1/M2 (Multifit), M3/M4 (Interlock Plus), M7/M8 (Spiralfit), OPK/OPF (One-Piece Kompact/Flat), IM (Stainless Interlock), MB (Interlock Super), MS/MT (Minifit), MR/AR (RotoFit Swivel), L1/L2 (Pushlock), M001..M055/IM015..019 (Ferrules). Middle 2 digits = connection (05-08 BSP, 10-21 DIN L/S, 24/44/74 ORFS, 25/27/47 JIC 37°, 28/41 NPTF, 33/84 Code 61, 36/37/39/85 Code 62, 38/40 JIS/Komatsu), next digit = angle (0/1 Straight, 4/5 45°, 8/9 90°), suffix -XX = dash size.',
      '   - Aeroquip / Danfoss: Hoses FC300/FC350/FC500/FC619/GH195/GH493/GH506/GH781/EC215/EC525/EC850; Fittings 1AA/1BA/1CA/1SA/1UA/FCM/FBM/FCE/FCP/FBL/FCL/FF/FD (FJ=JIC 37°, FS/FR=ORFS, MB=SAE ORB, MP=NPTF, DKL/DKS=DIN L/S).',
      '   - Gates: MegaCrimp (G25/G45 or xxGxx), GlobalSpiral (xxGSxx/GSP), Hydraulic Adapters (G60/G63/G64/G65/G73).',
      '   - Hazmat / Mining Stock: R1AT, R2AT, 4SP, 4SH, 4ST, R15, GST, XC2, BSPF/M, JICF/M, ORFSF/M, METF/M (L/S), FL3 (C61), FL6/FL9 (C62), KOMF (Komatsu), D560000/D220000/D200000 (Collars/Ferrules).',
      '3. NEVER invent, fabricate, or guess missing supplierItemCode or gatesCode values. If not present in catalogueReferences, hazmatStockReferences, or explicitly in the input order line, leave unconfirmed code fields as "".',
      '4. NEVER silently substitute incompatible thread standards (e.g., JIC 37° != SAE 45°, BSPP/BSPT != NPT, DIN L != DIN S, Code 61 != Code 62).',
      '5. Set matchSource to "CATALOGUE_EXACT" only when matched in catalogueReferences or hazmatStockReferences; "PATTERN_BASED" when clearly decoded via multi-brand nomenclature; "AI_ASSISTED" for partial interpretations; "NOT_FOUND" when unrecognizable.',
      '6. Assign category from: "Hose", "Adapter / plug", "Quick coupler", "Hose ferrule", "DIN", "BSP", "JIC", "ORFS", "NPT", "SAE flange (C61)", "SAE flange (C62)", "Komatsu / Japanese cone", or "Other". Set brand when known or inferable from the code/record.',
      '7. JUMP-SIZE FITTINGS & ADAPTERS (e.g. -12 on one side to -10 on the other, 12-10, WC5205X12X10, 12GS10FJX, 1AA10FJ12, RED 12FJS10J, BSPF1210): ALWAYS preserve BOTH end sizes in `size` formatted as `-12 × -10 (3/4" × 5/8")` (or `-12 × -10`) — NEVER drop the second size. Note both ports in `connectionType` (e.g. "Jump-Size Adapter (-12 to -10)" or "Female JIC Swivel (Jump Size)"). Classify jump-size adapters/reducers/expanders/bushings as "Adapter / plug" (except pure JIC WC5015*/RED ..FJS..J in "JIC"), and jump-size hose fittings under their end thread/flange category.',
      '8. Return exactly one result object per input line in exact order.',
    ].join('\n');

    const userContent = JSON.stringify({
      orderLines: lines.map((line, index) => ({ lineNumber: index + 1, text: line })),
      catalogueReferences: Array.isArray(catalogueReferences) ? catalogueReferences.slice(0, 140) : [],
      hazmatStockReferences: Array.isArray(hazmatStockReferences) ? hazmatStockReferences.slice(0, 60) : [],
      gatesReferences: Array.isArray(gatesReferences) ? gatesReferences.slice(0, 80) : [],
    });

    const response = await generateContentWithRetry(
      ai,
      {
        contents: userContent,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lineNumber: { type: Type.INTEGER },
                originalLine: { type: Type.STRING },
                extractedCode: { type: Type.STRING },
                matchSource: {
                  type: Type.STRING,
                  enum: ['CATALOGUE_EXACT', 'PATTERN_BASED', 'AI_ASSISTED', 'NOT_FOUND'],
                },
                confidence: {
                  type: Type.STRING,
                  enum: ['HIGH', 'MEDIUM', 'LOW'],
                },
                uncertain: { type: Type.BOOLEAN },
                uncertaintyReason: { type: Type.STRING },
                fittingDescription: { type: Type.STRING },
                brand: { type: Type.STRING },
                category: { type: Type.STRING },
                jachrisCode: { type: Type.STRING },
                regularCode: { type: Type.STRING },
                supplierItemCode: { type: Type.STRING },
                gatesCode: { type: Type.STRING },
                size: { type: Type.STRING },
                angle: { type: Type.STRING },
                hoseType: { type: Type.STRING },
                threadType: { type: Type.STRING },
                connectionType: { type: Type.STRING },
                matchedFittingId: { type: Type.STRING },
                notes: { type: Type.STRING },
              },
              required: [
                'lineNumber',
                'originalLine',
                'extractedCode',
                'matchSource',
                'confidence',
                'uncertain',
                'uncertaintyReason',
                'fittingDescription',
                'brand',
                'category',
                'jachrisCode',
                'regularCode',
                'supplierItemCode',
                'gatesCode',
                'size',
                'angle',
                'hoseType',
                'threadType',
                'connectionType',
                'notes',
              ],
            },
          },
        },
      },
      true
    );

    const results = parseModelJson<unknown[]>(response.text, []);
    res.status(200).json({ results: Array.isArray(results) ? results : [] });
  } catch (error) {
    if (error instanceof HttpAuthError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('AI decode failed:', error);
    const { status, message } = extractUpstreamError(error);
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}

export async function handleCategorizeFittings(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    await verifyAdminRequest(req);
    const { items } = parseJsonBody<{
      items?: Array<{
        key: string;
        stockCode: string;
        customerStockCode?: string;
        hazmatCode?: string;
        description: string;
        section?: string;
        currentCategory?: string;
      }>;
    }>(req);

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Provide at least one fitting item to categorize.' });
      return;
    }

    if (items.length > 160) {
      res.status(400).json({ error: 'Maximum 160 items per AI categorization batch.' });
      return;
    }

    const ai = getGeminiClient();

    const systemInstruction = [
      'You are an expert Hydraulic Fittings & Industrial Hose Catalogue Classifier for Hazmat.',
      "Read each item's description, stockCode, customerStockCode, hazmatCode, and CSV section carefully to interpret what the physical component is and assign the single best canonical category.",
      'CANONICAL CATEGORIES (return EXACT string from this list):',
      '- "Hose": Hydraulic, suction, PTFE/Teflon, fuel, minimess, flame-resistant, or non-conductive hoses (e.g. R1AT, R2AT, 4SP, 4SH, 4ST+, R15, R8, R4, GST, XC2, AK04GOR, PTFESW, NWA).',
      '- "Hose ferrule": Crimp ferrules and interlock collars. CRITICAL DOMAIN RULE: Hazmat describes hose ferrules as "COLLARS" ("2 WIRE COLLARS", "4 WIRE COLLARS", "TWO WIRE COLLARS", "FOUR WIRE COLLARS", "SIX WIRE COLLARS", "TEFLON COLLARS", "SPECIAL COLLARS" e.g. LAROX, D560000-*, D220000-*, D200000-*, D660022-*, D770000-*, DIBT*, D1BT0806, D1BT1010). Exception: D1BT3232 is described as "NPT/BSP ADAPTOR", which belongs in "Adapter / plug".',
      '- "Quick coupler": Quick-release hydraulic couplings, claw couplers (CLAW 1/2", 3/4", 1" male/female), ISO couplers, and coupler dust caps/plugs.',
      '- "SAE flange (C61)": 3000 PSI SAE Code 61 4-bolt flange hose fittings/heads (FL3*, 20GS20FL, Code 61).',
      '- "SAE flange (C62)": 6000 PSI SAE Code 62 heavy 4-bolt flange hose fittings/heads (FL6*, FL9*, FLH, Code 62).',
      '- "BSP": British Standard Pipe (BSPP / BSPT) hose fittings (BSPF*, BSPM*).',
      '- "JIC": Pure JIC 37° flare hose fittings (JICF*, JICM*, FJX) and pure JIC-only unions/caps/plugs/bulkheads/elbows/tees (WC5015*, WC5129*, WC5229*, WC5325*, WTF5506*, WTF5705/5706/5707).',
      '- "ORFS": O-Ring Face Seal hose fittings (ORFSF*, ORFSM*, ORSAE*). Note: ORFS plugs like 9F-04 ("ORFSF PLUGS") belong in "Adapter / plug".',
      '- "DIN": DIN 24° cone Metric Light (L) or Heavy (S) hose fittings & metric fittings (METF*, METM*, DKOL, DKOS, Ermeto, G1210L).',
      '- "NPT": NPT / NPTF taper pipe hose fittings (e.g. NPTM20-20 — note Hazmat CSV had copy-paste "male Metric Fittings" typo on NPTM20-20; NF25xx / NM25xx NPTF hose ends if NPT). Do NOT put cross-thread NPT adapters/reducers/tees/elbows here — those go in "Adapter / plug".',
      '- "Komatsu / Japanese cone": Komatsu 30° metric flare / JIS 30° fittings (KOMF0606, KOMF0808, KOMF1212, KOMF1616, FKM, KMT). Note: KOMF0808/1212/1616 have Hazmat code "JIC/SAE REDUCER" in CSV, but stockCode KOMF* is Komatsu Female Fitting.',
      '- "Adapter / plug": Hydraulic adapters, cross-thread adapters, jump-size adapters/reducers/expanders/bushings (e.g. -12 on one side to -10 on the other, KWBB0422/0622 JIC/SAE reducer, G14S metric adaptor, D1BT3232 NPT/BSP adaptor), pipe nipples/elbows/tees (WC3069*, WC3109*, WC3309*, WC5205*, WC5305*, WC5315*, WTF3507*, WTF3708*, WTF3709*, WTF5355*, WTF5365*, WTF5405*, D1BJ*, D1B*, BF*), and plugs like 9F-04. Note: jump-size hose inserts like BSPF1210 or 12GS10FJX remain in their end thread/flange category ("BSP", "JIC", etc.).',
      '- "Other": Protection guards & sleeves ("SPRING GUARD", "Spiral Guards" including SGX/9/R816, "SLEEVE NYLON" S-B100-*), hydraulic ball valves ("Ball vales", HPBV, LPBV, BKHR), pressure gauges ("PRESSURE GAUGE" PGRE*), and Dowty/bonded seal washers ("DOUBT WASHERS" LWB 16/20/32). NEVER let a CSV section header like "METRIC FITTINGS" or "GUAGES" override the actual item description!',
      'Return one object per input item in exact order.',
    ].join('\n');

    const response = await generateContentWithRetry(ai, {
      contents: JSON.stringify({ items }),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              key: { type: Type.STRING },
              recommendedCategory: {
                type: Type.STRING,
                enum: [
                  'Adapter / plug',
                  'Quick coupler',
                  'Hose',
                  'Hose ferrule',
                  'DIN',
                  'BSP',
                  'JIC',
                  'ORFS',
                  'NPT',
                  'SAE flange (C61)',
                  'SAE flange (C62)',
                  'Komatsu / Japanese cone',
                  'Other',
                ],
              },
              interpretedDescription: { type: Type.STRING },
              threadType: { type: Type.STRING },
              confidence: {
                type: Type.STRING,
                enum: ['HIGH', 'MEDIUM', 'LOW'],
              },
              reasoning: { type: Type.STRING },
            },
            required: [
              'key',
              'recommendedCategory',
              'interpretedDescription',
              'threadType',
              'confidence',
              'reasoning',
            ],
          },
        },
      },
    });

    const results = parseModelJson<unknown[]>(response.text, []);
    res.status(200).json({ results: Array.isArray(results) ? results : [] });
  } catch (error) {
    if (error instanceof HttpAuthError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('AI categorization failed:', error);
    const { status, message } = extractUpstreamError(error);
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}

export async function handleDesignerInterpret(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    await verifyActiveUserRequest(req);
    const { description, currentRequirements } = parseJsonBody<{
      description?: string;
      currentRequirements?: Record<string, unknown>;
    }>(req);

    const trimmed = typeof description === 'string' ? description.trim() : '';
    if (!trimmed) {
      res.status(400).json({ error: 'Provide a plain-language hydraulic connection description to interpret.' });
      return;
    }
    if (trimmed.length > 3000) {
      res.status(400).json({ error: 'Description too long (max 3000 characters).' });
      return;
    }

    const ai = getGeminiClient();

    const systemInstruction = [
      'You are a senior Hydraulic Hose & Fittings Engineer in the HydraForge Workbench interpreting a client scenario and requirements description into structured engineering specifications and parts recommendations.',
      'NON-NEGOTIABLE ENGINEERING SAFETY RULES:',
      '1. NEVER invent, guess, or assume thread standards on unspecified block/manifold ports (e.g. "a hydraulic block with a -12 port"). If a port standard or sealing geometry is missing, set threadStandard to "UNSPECIFIED", portConfirmed to false, and add targeted clarificationQuestions asking whether the port is SAE ORB, JIC Male, BSPP, NPT, Metric ISO 6149, DIN 24° L/S, or SAE Code 61/62 Flange.',
      '2. NEVER treat JIC 37° as interchangeable with SAE ORFS; NEVER treat BSP (BSPP/BSPT) as interchangeable with NPT; ALWAYS distinguish BSPP (parallel G-thread) from BSPT (tapered R-thread) and DIN Light (L) from DIN Heavy (S). If user writes "BSP or NPT", set threadStandard to "UNSPECIFIED", portConfirmed to false, and ask them to verify pitch & taper.',
      '3. NEVER fabricate crimp diameters, die sizes, insertion depths, or stock quantities — deterministic engineering & crimp tables handle those.',
      '4. Allowed threadStandard values: JIC_37, SAE_ORB, SAE_ORFS, NPT, BSPP, BSPT, DIN_24_LIGHT, DIN_24_HEAVY, METRIC_STRAIGHT, SAE_FLANGE_61, SAE_FLANGE_62, KOMATSU_30, JIS_30_BSPP, BANJO_BSP, BANJO_METRIC, QUICK_COUPLING_ISO_A, QUICK_COUPLING_FLAT_FACE, UNSPECIFIED.',
      '5. Allowed standard values: JIC_37, SAE_ORB, SAE_ORFS, NPT, BSPP, BSPT, DIN_24_LIGHT, DIN_24_HEAVY, METRIC_STRAIGHT, SAE_FLANGE_61, SAE_FLANGE_62, KOMATSU_30, BANJO, QUICK_COUPLING, ADAPTER_STRAIGHT, ELBOW_45, ELBOW_90, TEE_CROSS, REDUCER_ENLARGER, BULKHEAD, UNSPECIFIED.',
      '6. Format dash sizes strictly with leading hyphen and two digits (e.g. -04, -06, -08, -10, -12, -16, -20, -24, -32). Convert fractional inches like 3/4" -> -12, 1" -> -16, 1/2" -> -08, 3/8" -> -06, 1/4" -> -04, 2" -> -32. Convert MPa to BAR (1 MPa = 10 BAR).',
      '7. Allowed geometry values: Straight, 45°, 90°, Tee, Cross, Reducer, Bulkhead, Banjo. Allowed gender: FEMALE, MALE, FLANGE_HEAD, UNSPECIFIED.',
      '8. Allowed hydraulicMedium values: HYDRAULIC_OIL, WATER_GLYCOL, SYNTHETIC_ESTER, PHOSPHATE_ESTER, DIESEL_FUEL, COMPRESSED_AIR, WATER_EMULSION.',
      '9. Allowed abrasionEnvironment values: STANDARD, HIGH_ABRASION_MINING, UNDERGROUND_MSHA, NON_CONDUCTIVE_ELECTRICAL, HIGH_HEAT_EXHAUST. Infer from client scenario (e.g., excavator/mining/rock/quarry/crusher -> HIGH_ABRASION_MINING + highImpulseDuty=true; underground/shaft/coal/tunnel -> UNDERGROUND_MSHA + highImpulseDuty=true; exhaust/turbo/furnace/kiln/hot -> HIGH_HEAT_EXHAUST + operatingTempMaxC=125; cherry picker/bucket truck/high-voltage/aerial -> NON_CONDUCTIVE_ELECTRICAL; pump intake/suction -> vacuumRequired=true).',
      '10. Identify failureSymptom if the hose burst/ruptured/rubbed/kinked/overheated/vibrated, populate missingCriticalFields (from OPERATING_PRESSURE, HOSE_LENGTH, END_A_STANDARD, END_B_STANDARD, HYDRAULIC_MEDIUM, HOSE_SIZE) ONLY when omitted by the customer (never turn an assumption into a confirmed fact), list assumptions clearly, provide scenarioCategory, 2-4 practical scenarioInsights, and recommendedAccessories (SPIRAL_GUARD, SPRING_GUARD, FIRE_SLEEVE, FLANGE_CLAMP_KIT, SEAL_OR_ORING_KIT, THREAD_SEALANT, PROTECTION_SLEEVE).',
    ].join('\n');

    const response = await generateContentWithRetry(
      ai,
      {
        contents: JSON.stringify({
          customerDescription: trimmed,
          existingContext: currentRequirements || {},
        }),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              customerName: { type: Type.STRING },
              machineModel: { type: Type.STRING },
              applicationLocation: { type: Type.STRING },
              hydraulicMedium: {
                type: Type.STRING,
                enum: [
                  'HYDRAULIC_OIL',
                  'WATER_GLYCOL',
                  'SYNTHETIC_ESTER',
                  'PHOSPHATE_ESTER',
                  'DIESEL_FUEL',
                  'COMPRESSED_AIR',
                  'WATER_EMULSION',
                ],
              },
              operatingPressure: { type: Type.NUMBER },
              pressureUnit: { type: Type.STRING, enum: ['PSI', 'BAR'] },
              maxSpikePressure: { type: Type.NUMBER },
              operatingTempMinC: { type: Type.NUMBER },
              operatingTempMaxC: { type: Type.NUMBER },
              abrasionEnvironment: {
                type: Type.STRING,
                enum: [
                  'STANDARD',
                  'HIGH_ABRASION_MINING',
                  'UNDERGROUND_MSHA',
                  'NON_CONDUCTIVE_ELECTRICAL',
                  'HIGH_HEAT_EXHAUST',
                ],
              },
              highImpulseDuty: { type: Type.BOOLEAN },
              vacuumRequired: { type: Type.BOOLEAN },
              hoseLengthValue: { type: Type.NUMBER },
              hoseLengthUnit: { type: Type.STRING, enum: ['MM', 'M', 'IN', 'FT'] },
              preferredHoseDash: { type: Type.STRING },
              routingBendNote: { type: Type.STRING },
              quantity: { type: Type.INTEGER },
              endA: {
                type: Type.OBJECT,
                properties: {
                  standard: { type: Type.STRING },
                  threadStandard: { type: Type.STRING },
                  gender: { type: Type.STRING, enum: ['FEMALE', 'MALE', 'FLANGE_HEAD', 'UNSPECIFIED'] },
                  dashSize: { type: Type.STRING },
                  geometry: { type: Type.STRING, enum: ['Straight', '45°', '90°', 'Tee', 'Cross', 'Reducer', 'Bulkhead', 'Banjo'] },
                  portOrMatingDetail: { type: Type.STRING },
                  adapterRequiredNote: { type: Type.STRING },
                  portConfirmed: { type: Type.BOOLEAN },
                },
              },
              endB: {
                type: Type.OBJECT,
                properties: {
                  standard: { type: Type.STRING },
                  threadStandard: { type: Type.STRING },
                  gender: { type: Type.STRING, enum: ['FEMALE', 'MALE', 'FLANGE_HEAD', 'UNSPECIFIED'] },
                  dashSize: { type: Type.STRING },
                  geometry: { type: Type.STRING, enum: ['Straight', '45°', '90°', 'Tee', 'Cross', 'Reducer', 'Bulkhead', 'Banjo'] },
                  portOrMatingDetail: { type: Type.STRING },
                  adapterRequiredNote: { type: Type.STRING },
                  portConfirmed: { type: Type.BOOLEAN },
                },
              },
              scenarioCategory: { type: Type.STRING },
              scenarioInsights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedAccessories: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      enum: [
                        'SPIRAL_GUARD',
                        'SPRING_GUARD',
                        'FIRE_SLEEVE',
                        'FLANGE_CLAMP_KIT',
                        'SEAL_OR_ORING_KIT',
                        'THREAD_SEALANT',
                        'QUICK_COUPLING',
                        'PROTECTION_SLEEVE',
                      ],
                    },
                    title: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    searchKeywords: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                },
              },
              failureSymptom: { type: Type.STRING },
              missingCriticalFields: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                  enum: [
                    'OPERATING_PRESSURE',
                    'HOSE_LENGTH',
                    'END_A_STANDARD',
                    'END_B_STANDARD',
                    'HYDRAULIC_MEDIUM',
                    'HOSE_SIZE',
                  ],
                },
              },
              assumptions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              clarificationQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              engineeringSummary: { type: Type.STRING },
              confidence: { type: Type.STRING, enum: ['HIGH', 'MEDIUM', 'LOW'] },
            },
            required: ['clarificationQuestions', 'engineeringSummary', 'confidence'],
          },
        },
      },
      false
    );

    const parsed = parseModelJson<Record<string, unknown>>(response.text, {
      clarificationQuestions: [],
      engineeringSummary: 'Parsed hydraulic requirements.',
      confidence: 'MEDIUM',
    });
    res.status(200).json(parsed);
  } catch (error) {
    if (error instanceof HttpAuthError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Designer AI interpret failed:', error);
    const { status, message } = extractUpstreamError(error);
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}
