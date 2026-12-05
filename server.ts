import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  handleCategorizeFittings,
  handleDecodeAi,
  handleDesignerInterpret,
  handleHealth,
  handleOcr,
  handleSystemOverview,
} from './api/_backend.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', async (req, res) => {
    await handleHealth(req, res);
  });

  app.get('/api/system-overview', async (req, res) => {
    await handleSystemOverview(req, res);
  });

  app.post('/api/ocr', async (req, res) => {
    await handleOcr(req, res);
  });

  app.post('/api/decode-ai', async (req, res) => {
    await handleDecodeAi(req, res);
  });

  app.post('/api/categorize-fittings', async (req, res) => {
    await handleCategorizeFittings(req, res);
  });

  app.post('/api/designer-interpret', async (req, res) => {
    await handleDesignerInterpret(req, res);
  });

  // Never allow unmatched /api/* routes or Express JSON body errors to fall through to HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const errObj = err as { status?: number; statusCode?: number; type?: string; message?: string } | undefined;
    const status =
      typeof errObj?.status === 'number'
        ? errObj.status
        : typeof errObj?.statusCode === 'number'
          ? errObj.statusCode
          : 500;
    const message =
      errObj?.type === 'entity.too.large'
        ? 'Uploaded payload is too large (max 25 MB). Please compress or split the document.'
        : err instanceof Error
          ? err.message
          : 'Server API error.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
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
