import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode preview` makes one self-contained HTML file, without the installable parts.
export default defineConfig(({ mode }) => ({
  base: './',
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
  plugins: [
    react(),
    mode === 'preview'
      ? viteSingleFile()
      : VitePWA({
          registerType: 'autoUpdate',
          workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
          manifest: {
            id: './', name: 'Gym App', short_name: 'Gym App', description: 'Strength, running and cycling training for two.',
            start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
            background_color: '#161618', theme_color: '#161618',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
        }),
  ],
}));
