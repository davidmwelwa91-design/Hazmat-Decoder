import firebaseConfig from '../firebase-applet-config.json';

export interface EdgeEnv {
  GEMINI_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  FIRESTORE_DATABASE_ID?: string;
}

export interface EdgeContext {
  request: Request;
  env: EdgeEnv;
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const BOOTSTRAPPED_MAIN_ADMIN_EMAIL = 'davidmwelwa91@gmail.com';

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function assertMethod(request: Request, expectedMethod: 'GET' | 'POST'): Response | null {
  const method = (request.method || 'GET').toUpperCase();
  if (method !== expectedMethod) {
    return jsonResponse(
      { error: `Method ${method} not allowed. Use ${expectedMethod}.` },
      405,
      { Allow: expectedMethod }
    );
  }
  return null;
}

async function parseJsonBody<T>(request: Request): Promise<T> {
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object') {
      return parsed as T;
    }
    return {} as T;
  } catch {
    throw new HttpError(400, 'Invalid JSON request body.');
  }
}

function getSecret(env: EdgeEnv, key: keyof EdgeEnv): string | undefined {
  const fromEnv = env?.[key];
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    return fromEnv.trim();
  }
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  const fromProcess = proc?.env?.[key];
  if (typeof fromProcess === 'string' && fromProcess.trim()) {
    return fromProcess.trim();
  }
  return undefined;
}

function loadFirebaseConfig(env: EdgeEnv): FirebaseAppletConfig {
  const projectId = getSecret(env, 'FIREBASE_PROJECT_ID') || firebaseConfig.projectId;
  const apiKey = getSecret(env, 'FIREBASE_API_KEY') || firebaseConfig.apiKey;
  const firestoreDatabaseId =
    getSecret(env, 'FIRESTORE_DATABASE_ID') || firebaseConfig.firestoreDatabaseId;

  if (!projectId || !apiKey || !firestoreDatabaseId) {
    throw new HttpError(500, 'Invalid Firebase configuration.');
  }

  return { projectId, apiKey, firestoreDatabaseId };
}

type EdgeUserRole = 'main_admin' | 'admin' | 'user';

async function verifyFirebaseUserRequest(
  request: Request,
  env: EdgeEnv,
  options: { allowedRoles?: EdgeUserRole[]; allowQuotaFallbackForStandardUser?: boolean } = {}
): Promise<{ uid: string; email: string; role: EdgeUserRole; config: FirebaseAppletConfig }> {
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    throw new HttpError(401, 'Missing Authorization Bearer token. Please sign in again.');
  }

  const config = loadFirebaseConfig(env);
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    throw new HttpError(401, 'Invalid or expired Firebase authentication token.');
  }

  const lookupJson = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const account = lookupJson.users?.[0];
  const uid = account?.localId?.trim() || '';
  const email = account?.email?.trim() || '';
  const emailVerified = account?.emailVerified === true;

  if (!uid || !email || !emailVerified) {
    throw new HttpError(401, 'Verified Google account required.');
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
    if (
      docRes.status === 429 &&
      options.allowQuotaFallbackForStandardUser &&
      !options.allowedRoles
    ) {
      return { uid, email, role: 'user', config };
    }
    throw new HttpError(403, 'User profile and active access status could not be verified.');
  }

  const docJson = (await docRes.json()) as {
    fields?: {
      role?: { stringValue?: string };
      status?: { stringValue?: string };
    };
  };
  const rawRole = docJson.fields?.role?.stringValue || 'user';
  const role: EdgeUserRole =
    rawRole === 'main_admin' || rawRole === 'admin' ? rawRole : 'user';
  const status = docJson.fields?.status?.stringValue || '';

  if (status !== 'active') {
    throw new HttpError(403, 'Forbidden: Active user account required.');
  }

  if (options.allowedRoles && !options.allowedRoles.includes(role)) {
    throw new HttpError(403, 'Forbidden: Insufficient permissions for this endpoint.');
  }

  return { uid, email, role, config };
}

async function verifyActiveUserRequest(request: Request, env: EdgeEnv) {
  return verifyFirebaseUserRequest(request, env, { allowQuotaFallbackForStandardUser: true });
}

async function verifyAdminRequest(request: Request, env: EdgeEnv) {
  return verifyFirebaseUserRequest(request, env, { allowedRoles: ['main_admin', 'admin'] });
}

async function verifyMainAdminRequest(
  request: Request,
  env: EdgeEnv
): Promise<{ uid: string; email: string; config: FirebaseAppletConfig }> {
  return verifyFirebaseUserRequest(request, env, { allowedRoles: ['main_admin'] });
}

function sleep(ms: number): Promise<void> {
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
    // Attempt recovery if a dense document hit output limits near the end of an object/array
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
  if (err instanceof HttpError) {
    const transientStatuses = new Set([404, 408, 429, 500, 502, 503, 504]);
    return {
      status: err.status,
      message: err.message,
      isTransient: transientStatuses.has(err.status),
    };
  }

  const errName = err instanceof Error ? err.name : '';
  const raw = err instanceof Error ? err.message : String(err || 'Upstream AI request failed.');
  let status = errName === 'AbortError' ? 504 : 500;
  let message =
    errName === 'AbortError'
      ? 'Upstream AI model timed out while processing this document.'
      : raw;

  try {
    const jsonStart = raw.indexOf('{');
    if (jsonStart >= 0) {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        error?: { code?: number; message?: string };
      };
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
    errName === 'AbortError' ||
    errName === 'TypeError' ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('TIMEOUT') ||
    upper.includes('NETWORK');

  return { status, message, isTransient };
}

interface GeminiRestPayload {
  contents: Array<{
    role?: string;
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  }>;
  systemInstruction?: {
    parts: Array<{ text: string }>;
  };
  generationConfig: {
    thinkingConfig?: { thinkingLevel: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' };
    maxOutputTokens?: number;
    responseMimeType: 'application/json';
    responseSchema: Record<string, unknown>;
  };
}

interface GeminiRestResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        thought?: boolean;
      }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function extractCandidateText(payload: GeminiRestResponse): string | undefined {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return undefined;
  let text = '';
  let found = false;
  for (const part of parts) {
    if (typeof part.text === 'string') {
      if (part.thought === true) continue;
      found = true;
      text += part.text;
    }
  }
  return found ? text : undefined;
}

async function generateGeminiContentWithRetry(
  env: EdgeEnv,
  payload: GeminiRestPayload,
  preferFastModel = false
): Promise<string | undefined> {
  const apiKey = getSecret(env, 'GEMINI_API_KEY');
  if (!apiKey) {
    throw new HttpError(500, 'GEMINI_API_KEY is not configured in server environment secrets.');
  }

  const attempts: Array<{
    model: string;
    thinkingLevel: 'MINIMAL' | 'LOW';
    delayMs: number;
    timeoutMs: number;
  }> = preferFastModel
    ? [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL', delayMs: 0, timeoutMs: 22000 },
        { model: 'gemini-4-hydrogen', thinkingLevel: 'LOW', delayMs: 300, timeoutMs: 26000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL', delayMs: 900, timeoutMs: 22000 },
      ]
    : [
        { model: 'gemini-4-hydrogen', thinkingLevel: 'LOW', delayMs: 0, timeoutMs: 26000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL', delayMs: 400, timeoutMs: 24000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL', delayMs: 1100, timeoutMs: 24000 },
      ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }

    const payloadWithLimit: GeminiRestPayload = {
      ...payload,
      generationConfig: {
        maxOutputTokens: 8192,
        ...payload.generationConfig,
        thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attempt.timeoutMs);

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        attempt.model
      )}:generateContent`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify(payloadWithLimit),
        signal: controller.signal,
      });

      const rawText = await res.text();
      if (!res.ok) {
        let message = rawText || `Gemini API request failed (HTTP ${res.status}).`;
        try {
          const parsedErr = JSON.parse(rawText) as GeminiRestResponse;
          if (parsedErr.error?.message) {
            message = parsedErr.error.message;
          }
        } catch {
          // Keep raw error string
        }
        throw new HttpError(res.status, message);
      }

      const data = (rawText ? JSON.parse(rawText) : {}) as GeminiRestResponse;
      return extractCandidateText(data);
    } catch (err) {
      lastErr = err;
      const info = extractUpstreamError(err);
      if (!info.isTransient) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastErr;
}

export async function handleEdgeHealth(request: Request): Promise<Response> {
  const methodErr = assertMethod(request, 'GET');
  if (methodErr) return methodErr;
  return jsonResponse({ status: 'ok', service: 'hazmat-fittings-decoder' }, 200);
}

export async function handleEdgeSystemOverview(
  request: Request,
  env: EdgeEnv,
  runtimeEnvironment = 'cloudflare-edge'
): Promise<Response> {
  const methodErr = assertMethod(request, 'GET');
  if (methodErr) return methodErr;

  try {
    const authCtx = await verifyMainAdminRequest(request, env);
    return jsonResponse(
      {
        status: 'ok',
        verifiedEmail: authCtx.email,
        runtime: {
          nodeVersion: 'cloudflare-v8-isolate',
          platform: 'cloudflare-edge',
          environment: runtimeEnvironment,
          port: 443,
        },
        firebase: {
          projectId: authCtx.config.projectId,
          firestoreDatabaseId: authCtx.config.firestoreDatabaseId,
        },
        geminiConfigured: Boolean(getSecret(env, 'GEMINI_API_KEY')),
        registeredEndpoints: [
          { method: 'GET', path: '/api/health', access: 'Public' },
          { method: 'POST', path: '/api/ocr', access: 'Active Signed-in User (Bearer)' },
          { method: 'POST', path: '/api/decode-ai', access: 'Active Signed-in User (Bearer)' },
          { method: 'POST', path: '/api/designer-interpret', access: 'Active Signed-in User (Bearer)' },
          { method: 'POST', path: '/api/categorize-fittings', access: 'Admin / Main Admin (Bearer)' },
          { method: 'GET', path: '/api/system-overview', access: 'Main Admin (Bearer)' },
        ],
      },
      200
    );
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonResponse({ error: error.message }, error.status);
    }
    return jsonResponse({ error: 'Unable to load system overview.' }, 500);
  }
}

export async function handleEdgeOcr(request: Request, env: EdgeEnv): Promise<Response> {
  const methodErr = assertMethod(request, 'POST');
  if (methodErr) return methodErr;

  try {
    await verifyActiveUserRequest(request, env);
    const { mimeType, base64Data, fileName } = await parseJsonBody<{
      mimeType?: string;
      base64Data?: string;
      fileName?: string;
    }>(request);

    if (!mimeType || !base64Data) {
      return jsonResponse(
        { error: 'Missing mimeType or base64Data for OCR extraction.' },
        400
      );
    }

    const allowedMimePrefixes = ['image/', 'application/pdf'];
    const isAllowed = allowedMimePrefixes.some((prefix) => mimeType.startsWith(prefix));
    if (!isAllowed) {
      return jsonResponse(
        {
          error: `Unsupported file type (${mimeType}). Upload PDF, PNG, JPEG, WEBP, or HEIC documents.`,
        },
        400
      );
    }

    const prompt = [
      'You are an industrial hydraulic parts order OCR extractor capable of reading documents in ANY orientation.',
      `Inspect the uploaded document (${fileName || 'uploaded document'}) carefully.`,
      'IMPORTANT ORIENTATION RULE: The document or individual pages/tables/labels inside it may be portrait, landscape, rotated 90° clockwise, rotated 90° counter-clockwise (270°), upside-down (180°), angled, or skewed.',
      'First determine the text orientation for each page or region, mentally orient it upright so you read every line accurately in natural left-to-right, top-to-bottom reading order—never return garbled text or skip sideways/upside-down text.',
      'Extract every hydraulic fitting order line, part code, quantity, and item description verbatim—do NOT invent or normalize codes that are not printed on the document.',
      'Return a JSON object containing detectedOrientation, orientationNote, rawText (full upright-ordered extracted text), and orderLines (an array of clean individual lines containing fitting codes or descriptions).',
    ].join(' ');

    const responseText = await generateGeminiContentWithRetry(env, {
      contents: [
        {
          role: 'user',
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
      ],
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'LOW' },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            detectedOrientation: {
              type: 'STRING',
              enum: ['UPRIGHT_0', 'ROTATED_90_CW', 'ROTATED_180', 'ROTATED_90_CCW', 'MIXED_OR_SKEWED'],
              description: 'Detected orientation of the primary document content.',
            },
            orientationNote: {
              type: 'STRING',
              description:
                'Brief plain-English note on document orientation (e.g., upright, rotated 90° clockwise, upside-down, or mixed landscape/portrait pages).',
            },
            rawText: {
              type: 'STRING',
              description:
                'Full verbatim OCR text extracted from the document in proper upright reading order.',
            },
            orderLines: {
              type: 'ARRAY',
              items: { type: 'STRING' },
              description: 'Individual order lines or fitting codes extracted one per entry.',
            },
          },
          required: ['detectedOrientation', 'orientationNote', 'rawText', 'orderLines'],
        },
      },
    });

    const parsed = parseModelJson<Record<string, unknown>>(responseText, {});
    return jsonResponse(
      {
        detectedOrientation:
          typeof parsed.detectedOrientation === 'string'
            ? parsed.detectedOrientation
            : 'UPRIGHT_0',
        orientationNote: typeof parsed.orientationNote === 'string' ? parsed.orientationNote : '',
        rawText: typeof parsed.rawText === 'string' ? parsed.rawText : '',
        orderLines: Array.isArray(parsed.orderLines) ? parsed.orderLines : [],
      },
      200
    );
  } catch (error) {
    console.error('OCR extraction failed:', error);
    const { status, message } = extractUpstreamError(error);
    return jsonResponse({ error: message }, status >= 400 && status < 600 ? status : 500);
  }
}

export async function handleEdgeDecodeAi(request: Request, env: EdgeEnv): Promise<Response> {
  const methodErr = assertMethod(request, 'POST');
  if (methodErr) return methodErr;

  try {
    await verifyActiveUserRequest(request, env);
    const { lines, catalogueReferences, hazmatStockReferences, gatesReferences } =
      await parseJsonBody<{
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
      }>(request);

    if (!Array.isArray(lines) || lines.length === 0) {
      return jsonResponse(
        { error: 'Provide at least one order line or fitting code to decode.' },
        400
      );
    }

    if (lines.length > 100) {
      return jsonResponse({ error: 'Maximum 100 lines per AI decoding batch.' }, 400);
    }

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
      hazmatStockReferences: Array.isArray(hazmatStockReferences)
        ? hazmatStockReferences.slice(0, 60)
        : [],
      gatesReferences: Array.isArray(gatesReferences) ? gatesReferences.slice(0, 80) : [],
    });

    const responseText = await generateGeminiContentWithRetry(
      env,
      {
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                lineNumber: { type: 'INTEGER' },
                originalLine: { type: 'STRING' },
                extractedCode: { type: 'STRING' },
                matchSource: {
                  type: 'STRING',
                  enum: ['CATALOGUE_EXACT', 'PATTERN_BASED', 'AI_ASSISTED', 'NOT_FOUND'],
                },
                confidence: {
                  type: 'STRING',
                  enum: ['HIGH', 'MEDIUM', 'LOW'],
                },
                uncertain: { type: 'BOOLEAN' },
                uncertaintyReason: { type: 'STRING' },
                fittingDescription: { type: 'STRING' },
                brand: { type: 'STRING' },
                category: { type: 'STRING' },
                jachrisCode: { type: 'STRING' },
                regularCode: { type: 'STRING' },
                supplierItemCode: { type: 'STRING' },
                gatesCode: { type: 'STRING' },
                size: { type: 'STRING' },
                angle: { type: 'STRING' },
                hoseType: { type: 'STRING' },
                threadType: { type: 'STRING' },
                connectionType: { type: 'STRING' },
                matchedFittingId: { type: 'STRING' },
                notes: { type: 'STRING' },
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

    const results = parseModelJson<unknown[]>(responseText, []);
    return jsonResponse({ results: Array.isArray(results) ? results : [] }, 200);
  } catch (error) {
    console.error('AI decode failed:', error);
    const { status, message } = extractUpstreamError(error);
    return jsonResponse({ error: message }, status >= 400 && status < 600 ? status : 500);
  }
}

export async function handleEdgeCategorizeFittings(
  request: Request,
  env: EdgeEnv
): Promise<Response> {
  const methodErr = assertMethod(request, 'POST');
  if (methodErr) return methodErr;

  try {
    await verifyAdminRequest(request, env);
    const { items } = await parseJsonBody<{
      items?: Array<{
        key: string;
        stockCode: string;
        customerStockCode?: string;
        hazmatCode?: string;
        description: string;
        section?: string;
        currentCategory?: string;
      }>;
    }>(request);

    if (!Array.isArray(items) || items.length === 0) {
      return jsonResponse({ error: 'Provide at least one fitting item to categorize.' }, 400);
    }

    if (items.length > 160) {
      return jsonResponse({ error: 'Maximum 160 items per AI categorization batch.' }, 400);
    }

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

    const responseText = await generateGeminiContentWithRetry(env, {
      contents: [{ role: 'user', parts: [{ text: JSON.stringify({ items }) }] }],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'LOW' },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              key: { type: 'STRING' },
              recommendedCategory: {
                type: 'STRING',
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
              interpretedDescription: { type: 'STRING' },
              threadType: { type: 'STRING' },
              confidence: {
                type: 'STRING',
                enum: ['HIGH', 'MEDIUM', 'LOW'],
              },
              reasoning: { type: 'STRING' },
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

    const results = parseModelJson<unknown[]>(responseText, []);
    return jsonResponse({ results: Array.isArray(results) ? results : [] }, 200);
  } catch (error) {
    console.error('AI categorization failed:', error);
    const { status, message } = extractUpstreamError(error);
    return jsonResponse({ error: message }, status >= 400 && status < 600 ? status : 500);
  }
}

export async function handleEdgeDesignerInterpret(
  request: Request,
  env: EdgeEnv
): Promise<Response> {
  const methodErr = assertMethod(request, 'POST');
  if (methodErr) return methodErr;

  try {
    await verifyActiveUserRequest(request, env);
    const { description, currentRequirements } = await parseJsonBody<{
      description?: string;
      currentRequirements?: Record<string, unknown>;
    }>(request);

    const trimmed = typeof description === 'string' ? description.trim() : '';
    if (!trimmed) {
      return jsonResponse(
        { error: 'Provide a plain-language hydraulic connection description to interpret.' },
        400
      );
    }
    if (trimmed.length > 3000) {
      return jsonResponse({ error: 'Description too long (max 3000 characters).' }, 400);
    }

    const systemInstruction = [
      'You are a senior Hydraulic Hose & Fittings Engineer interpreting customer workshop descriptions into structured engineering requirements.',
      'NON-NEGOTIABLE ENGINEERING SAFETY RULES:',
      '1. NEVER invent, guess, or assume thread standards on unspecified block/manifold ports (e.g. "a hydraulic block with a -12 port"). If a port standard or sealing geometry is missing, set threadStandard to "UNSPECIFIED", portConfirmed to false, and add targeted clarificationQuestions asking whether the port is SAE ORB, JIC Male, BSPP, NPT, Metric ISO 6149, DIN 24° L/S, or SAE Code 61/62 Flange.',
      '2. NEVER treat JIC 37° as interchangeable with SAE ORFS; NEVER treat BSP (BSPP/BSPT) as interchangeable with NPT; ALWAYS distinguish BSPP (parallel G-thread) from BSPT (tapered R-thread) and DIN Light (L) from DIN Heavy (S). If user writes "BSP or NPT", set threadStandard to "UNSPECIFIED", portConfirmed to false, and ask them to verify pitch & taper.',
      '3. NEVER fabricate crimp diameters, die sizes, insertion depths, or Hazmat stock quantities — deterministic engineering & crimp tables handle those.',
      '4. Allowed threadStandard values: JIC_37, SAE_ORB, SAE_ORFS, NPT, BSPP, BSPT, DIN_24_LIGHT, DIN_24_HEAVY, METRIC_STRAIGHT, SAE_FLANGE_61, SAE_FLANGE_62, KOMATSU_30, JIS_30_BSPP, BANJO_BSP, BANJO_METRIC, QUICK_COUPLING_ISO_A, QUICK_COUPLING_FLAT_FACE, UNSPECIFIED.',
      '5. Allowed standard values: JIC_37, SAE_ORB, SAE_ORFS, NPT, BSPP, BSPT, DIN_24_LIGHT, DIN_24_HEAVY, METRIC_STRAIGHT, SAE_FLANGE_61, SAE_FLANGE_62, KOMATSU_30, BANJO, QUICK_COUPLING, ADAPTER_STRAIGHT, ELBOW_45, ELBOW_90, TEE_CROSS, REDUCER_ENLARGER, BULKHEAD, UNSPECIFIED.',
      '6. Format dash sizes strictly with leading hyphen and two digits (e.g. -04, -06, -08, -10, -12, -16, -20, -24).',
      '7. Allowed geometry values: Straight, 45°, 90°, Tee, Cross, Reducer, Bulkhead, Banjo. Allowed gender: FEMALE, MALE, FLANGE_HEAD, UNSPECIFIED.',
      '8. Allowed hydraulicMedium values: HYDRAULIC_OIL, WATER_GLYCOL, SYNTHETIC_ESTER, PHOSPHATE_ESTER, DIESEL_FUEL, COMPRESSED_AIR, WATER_EMULSION.',
    ].join('\n');

    const responseText = await generateGeminiContentWithRetry(env, {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: JSON.stringify({
                customerDescription: trimmed,
                existingContext: currentRequirements || {},
              }),
            },
          ],
        },
      ],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            customerName: { type: 'STRING' },
            machineModel: { type: 'STRING' },
            applicationLocation: { type: 'STRING' },
            hydraulicMedium: {
              type: 'STRING',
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
            operatingPressure: { type: 'NUMBER' },
            pressureUnit: { type: 'STRING', enum: ['PSI', 'BAR'] },
            maxSpikePressure: { type: 'NUMBER' },
            hoseLengthValue: { type: 'NUMBER' },
            hoseLengthUnit: { type: 'STRING', enum: ['MM', 'M', 'IN', 'FT'] },
            preferredHoseDash: { type: 'STRING' },
            routingBendNote: { type: 'STRING' },
            quantity: { type: 'INTEGER' },
            endA: {
              type: 'OBJECT',
              properties: {
                standard: { type: 'STRING' },
                threadStandard: { type: 'STRING' },
                gender: { type: 'STRING', enum: ['FEMALE', 'MALE', 'FLANGE_HEAD', 'UNSPECIFIED'] },
                dashSize: { type: 'STRING' },
                geometry: { type: 'STRING', enum: ['Straight', '45°', '90°', 'Tee', 'Cross', 'Reducer', 'Bulkhead', 'Banjo'] },
                portOrMatingDetail: { type: 'STRING' },
                adapterRequiredNote: { type: 'STRING' },
                portConfirmed: { type: 'BOOLEAN' },
              },
            },
            endB: {
              type: 'OBJECT',
              properties: {
                standard: { type: 'STRING' },
                threadStandard: { type: 'STRING' },
                gender: { type: 'STRING', enum: ['FEMALE', 'MALE', 'FLANGE_HEAD', 'UNSPECIFIED'] },
                dashSize: { type: 'STRING' },
                geometry: { type: 'STRING', enum: ['Straight', '45°', '90°', 'Tee', 'Cross', 'Reducer', 'Bulkhead', 'Banjo'] },
                portOrMatingDetail: { type: 'STRING' },
                adapterRequiredNote: { type: 'STRING' },
                portConfirmed: { type: 'BOOLEAN' },
              },
            },
            clarificationQuestions: {
              type: 'ARRAY',
              items: { type: 'STRING' },
            },
            engineeringSummary: { type: 'STRING' },
            confidence: { type: 'STRING', enum: ['HIGH', 'MEDIUM', 'LOW'] },
          },
          required: ['clarificationQuestions', 'engineeringSummary', 'confidence'],
        },
      },
    });

    const parsed = parseModelJson<Record<string, unknown>>(responseText, {
      clarificationQuestions: [],
      engineeringSummary: 'Parsed hydraulic requirements.',
      confidence: 'MEDIUM',
    });
    return jsonResponse(parsed, 200);
  } catch (error) {
    console.error('Designer AI interpret failed:', error);
    const { status, message } = extractUpstreamError(error);
    return jsonResponse({ error: message }, status >= 400 && status < 600 ? status : 500);
  }
}

export async function handleEdgeApiRouter(
  request: Request,
  env: EdgeEnv,
  runtimeEnvironment = 'cloudflare-workers'
): Promise<Response> {
  const pathname = new URL(request.url).pathname.replace(/\/+$/, '');
  switch (pathname) {
    case '/api/health':
      return handleEdgeHealth(request);
    case '/api/ocr':
      return handleEdgeOcr(request, env);
    case '/api/decode-ai':
      return handleEdgeDecodeAi(request, env);
    case '/api/designer-interpret':
      return handleEdgeDesignerInterpret(request, env);
    case '/api/categorize-fittings':
      return handleEdgeCategorizeFittings(request, env);
    case '/api/system-overview':
      return handleEdgeSystemOverview(request, env, runtimeEnvironment);
    default:
      return jsonResponse({ error: `API route not found: ${pathname}` }, 404);
  }
}
