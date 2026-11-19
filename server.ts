import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GenerateContentParameters, GenerateContentResponse, GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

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

function extractUpstreamError(err: unknown): { status: number; message: string; isTransient: boolean } {
  const raw = err instanceof Error ? err.message : String(err || 'Upstream AI request failed.');
  let status = 500;
  let message = raw;

  // @google/genai often embeds JSON like {"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}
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
    status === 503 ||
    status === 429 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED');

  return { status, message, isTransient };
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>
): Promise<GenerateContentResponse> {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', delayMs: 0 },
    { model: 'gemini-4-hydrogen', delayMs: 900 },
    { model: 'gemini-3.1-flash-lite', delayMs: 500 },
    { model: 'gemini-3.1-flash-lite', delayMs: 1400 },
  ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      return await ai.models.generateContent({
        model: attempt.model,
        ...params,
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'hazmat-fittings-decoder' });
  });

  // OCR endpoint for PDFs, scanned order sheets, and photographs
  app.post('/api/ocr', async (req, res) => {
    try {
      const { mimeType, base64Data, fileName } = req.body as {
        mimeType?: string;
        base64Data?: string;
        fileName?: string;
      };

      if (!mimeType || !base64Data) {
        res.status(400).json({ error: 'Missing mimeType or base64Data for OCR extraction.' });
        return;
      }

      const allowedMimePrefixes = ['image/', 'application/pdf'];
      const isAllowed = allowedMimePrefixes.some((prefix) => mimeType.startsWith(prefix));
      if (!isAllowed) {
        res.status(400).json({
          error: `Unsupported file type (${mimeType}). Upload PDF, PNG, JPEG, or WEBP documents.`,
        });
        return;
      }

      const ai = getGeminiClient();

      const prompt = [
        'You are an industrial hydraulic parts order OCR extractor.',
        `Inspect the uploaded document (${fileName || 'uploaded document'}) carefully.`,
        'Extract every hydraulic fitting order line, part code, or item description verbatim—do NOT invent or normalize codes that are not printed on the document.',
        'Preserve quantities and line descriptions where present so the user can review and verify each line before decoding.',
        'Return a JSON object containing rawText (full extracted text) and orderLines (an array of clean individual lines containing fitting codes or descriptions).',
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
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rawText: {
                type: Type.STRING,
                description: 'Full verbatim OCR text extracted from the document.',
              },
              orderLines: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Individual order lines or fitting codes extracted one per entry.',
              },
            },
            required: ['rawText', 'orderLines'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        rawText: typeof parsed.rawText === 'string' ? parsed.rawText : '',
        orderLines: Array.isArray(parsed.orderLines) ? parsed.orderLines : [],
      });
    } catch (error) {
      console.error('OCR extraction failed:', error);
      const { status, message } = extractUpstreamError(error);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  // AI-assisted multi-line fitting decoding endpoint grounded on catalogue records
  app.post('/api/decode-ai', async (req, res) => {
    try {
      const { lines, catalogueReferences, hazmatStockReferences, gatesReferences } = req.body as {
        lines?: string[];
        catalogueReferences?: Array<{
          id: string;
          jachrisCode: string;
          regularCode: string;
          category: string;
          description: string;
          size: string;
          angle: string;
          hoseType: string;
          gatesCode: string;
          supplierItemCode: string;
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
      };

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
        'You are the Hazmat Hydraulic Fittings Decoding Engine.',
        'STRICT RULES (NON-NEGOTIABLE):',
        '1. The provided catalogueReferences and hazmatStockReferences JSON arrays are the PRIMARY SOURCE OF TRUTH. Always match against existing records first; use gatesReferences for official Gates fitting end abbreviations.',
        '2. supplierItemCode stores the Hazmat Stock code name (for example R2AT04, R2AT16, R1AT24, 4SP16, GST08, BSPF1212, JICF902020, FL3901616, FL6902020, ORFSF1212, METF15L08, D560000-20NS). When hazmatStockReferences contains a match, populate supplierItemCode with its exact hazmatCode (or stockCode).',
        '3. NEVER invent, fabricate, or guess missing supplierItemCode or gatesCode values. If a code is not present in catalogueReferences or hazmatStockReferences, leave supplierItemCode or gatesCode as an empty string "" unless explicitly written in the user order line.',
        '4. NEVER silently substitute incompatible thread standards (e.g., never treat JIC 37° as SAE 45°, never equate BSPP/BSPT 55° with NPT 60°, never mix DIN Light L and DIN Heavy S, never equate SAE Code 61 and Code 62).',
        '5. Set matchSource to "CATALOGUE_EXACT" only when a code matches a record in catalogueReferences or hazmatStockReferences. Use "PATTERN_BASED" when following clear hydraulic nomenclature patterns visible in the catalogue or gatesReferences (e.g. dash size + series + thread + angle). Use "AI_ASSISTED" for partial interpretations, or "NOT_FOUND" when unrecognizable.',
        '6. Set uncertain = true and explain clearly in uncertaintyReason whenever a record is not confirmed in catalogueReferences, when thread standard could be ambiguous (e.g. DIN L vs S or Code 61 vs 62), or when codes are missing.',
        '7. Assign category from: "Hose", "Adapter / plug", "Quick coupler", "Hose ferrule", "DIN", "BSP", "JIC", "ORFS", "NPT", "SAE flange (C61)", "SAE flange (C62)", "Komatsu / Japanese cone", or "Other".',
        '8. Return exactly one result object per input line in the exact order given.',
      ].join('\n');

      const userContent = JSON.stringify({
        orderLines: lines.map((line, index) => ({ lineNumber: index + 1, text: line })),
        catalogueReferences: Array.isArray(catalogueReferences) ? catalogueReferences.slice(0, 140) : [],
        hazmatStockReferences: Array.isArray(hazmatStockReferences) ? hazmatStockReferences.slice(0, 60) : [],
        gatesReferences: Array.isArray(gatesReferences) ? gatesReferences.slice(0, 80) : [],
      });

      const response = await generateContentWithRetry(ai, {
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
      });

      const results = JSON.parse((response.text ?? '[]').trim());
      res.json({ results: Array.isArray(results) ? results : [] });
    } catch (error) {
      console.error('AI decode failed:', error);
      const { status, message } = extractUpstreamError(error);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hazmat Fittings Decoder server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
