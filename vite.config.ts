/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the site from https://<user>.github.io/<repo>/ so every
// asset URL must be prefixed with "/<repo>/". The deploy workflow sets
// BASE_PATH from the repository name; locally we default to "/".
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    // Offline support: a service worker keeps every file of the app on the device,
    // so it opens with no internet (e.g. on a plane). Market-data snapshot files are
    // cached as they are downloaded ("Save for offline" downloads them all).
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Terminal — markets made simple',
        short_name: 'Terminal',
        description: 'A learning-first market dashboard that also works offline.',
        theme_color: '#070a10',
        background_color: '#070a10',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        globIgnores: ['snapshot/**', '404.html'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/snapshot\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Saved market data: use the network when it answers quickly, otherwise the saved copy.
            urlPattern: ({ url }) => url.pathname.includes('/snapshot/'),
            handler: 'NetworkFirst',
            options: { cacheName: 'market-snapshot', networkTimeoutSeconds: 5, expiration: { maxEntries: 1000 } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          charts: ['lightweight-charts'],
          recharts: ['recharts'],
          grid: ['react-grid-layout'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
