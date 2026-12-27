import { copyFileSync, mkdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Files of the on-phone text reader, served from the app's own address and fetched only when a screenshot is read. */
const READER = ['tesseract.js/dist/worker.min.js', 'tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'];
const reader = { name: 'text-reader', closeBundle() { mkdirSync('dist/ocr', { recursive: true }); for (const f of READER) copyFileSync(`node_modules/${f}`, `dist/ocr/${f.split('/').at(-1)}`); } };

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
            globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['ocr/**'], importScripts: ['share-target.js'],
            runtimeCaching: [{ urlPattern: /\/ocr\//, handler: 'CacheFirst', options: { cacheName: 'text-reader' } }],
          },
          manifest: {
            id: './', name: 'Gym App', short_name: 'Gym App', description: 'Strength, running and cycling training for two.',
            start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
            background_color: '#161618', theme_color: '#161618',
            // Shows Gym App in Android's share menu for screenshots and GPX files.
            share_target: { action: './share-target', method: 'POST', enctype: 'multipart/form-data', params: { files: [{ name: 'shot', accept: ['image/*', 'application/gpx+xml', 'application/xml', 'text/xml', '.gpx'] }] } },
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
        }),
  ],
}));
