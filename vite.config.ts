import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Files of the on-phone text reader, served from the app's own address and fetched only when a screenshot is read. */
const READER = ['tesseract.js/dist/worker.min.js', 'tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'];
/** The PDF reader, fetched only when a PDF is opened. */
const PDF = 'node_modules/pdfjs-dist';
const copyAll = (from: string, to: string, only: RegExp) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) if (only.test(f)) copyFileSync(`${from}/${f}`, `${to}/${f}`); };
const reader = { name: 'text-reader', closeBundle() { mkdirSync('dist/ocr', { recursive: true }); for (const f of READER) copyFileSync(`node_modules/${f}`, `dist/ocr/${f.split('/').at(-1)}`); copyAll(`${PDF}/legacy/build`, 'dist/pdf', /^pdf\.worker\.min\.mjs$/); copyAll(`${PDF}/standard_fonts`, 'dist/pdf/standard_fonts', /./); copyAll(`${PDF}/wasm`, 'dist/pdf/wasm', /./); } };

// `--mode preview` makes one self-contained HTML file, without the installable parts.
export default defineConfig(({ mode }) => ({
  base: './',
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
  plugins: [
    react(),
    ...(mode === 'preview' ? [] : [reader]),
    mode === 'preview'
      ? viteSingleFile()
      : VitePWA({
          registerType: 'autoUpdate',
          workbox: {
            globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['ocr/**', 'pdf/**', 'assets/pdf-*'], importScripts: ['share-target.js'],
            runtimeCaching: [{ urlPattern: /\/(ocr|pdf)\/|\/assets\/pdf-/, handler: 'CacheFirst', options: { cacheName: 'text-reader' } }],
          },
          manifest: {
            id: './', name: 'Gym App', short_name: 'Gym App', description: 'Strength, running and cycling training for two.',
            start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
            background_color: '#161618', theme_color: '#161618',
            // Shows Gym App in Android's share menu for screenshots, GPX files and training programs.
            share_target: { action: './share-target', method: 'POST', enctype: 'multipart/form-data', params: { files: [{ name: 'shot', accept: ['image/*', 'application/gpx+xml', 'application/xml', 'text/xml', '.gpx', 'application/pdf', '.pdf', 'application/json', '.json'] }] } },
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
        }),
  ],
}));
