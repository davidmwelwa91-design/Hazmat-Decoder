import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ and emits Cloudflare Pages (_worker.js, _routes.json)
      // + Workers (.assetsignore) routing artifacts.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            const workerEntry = path.resolve(import.meta.dirname, 'cloudflare-worker.ts');
            if (fs.existsSync(workerEntry)) {
              await esbuild.build({
                entryPoints: [workerEntry],
                outfile: path.resolve(distDir, '_worker.js'),
                bundle: true,
                platform: 'browser',
                format: 'esm',
                target: 'es2022',
                minify: false,
                logLevel: 'silent',
              });
            }
            // Ensure Cloudflare Pages always invokes _worker.js / Functions for /api/*
            fs.writeFileSync(
              path.resolve(distDir, '_routes.json'),
              JSON.stringify({version: 1, include: ['/api/*'], exclude: []}, null, 2) + '\n',
              'utf-8'
            );
            // Ensure Cloudflare Workers Static Assets does not publish Pages routing files
            fs.writeFileSync(
              path.resolve(distDir, '.assetsignore'),
              '_worker.js\n_routes.json\n_redirects\n_headers\n',
              'utf-8'
            );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
