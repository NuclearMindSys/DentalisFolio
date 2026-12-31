import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // The manifest lives in public/site.webmanifest (linked from index.html).
      manifest: false,
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'icons/*.png', 'og-image.png'],
      workbox: {
        // App shell + static assets are precached. Published cases are NOT
        // precached: they use NetworkFirst so visitors always see the latest
        // publication when online, with an offline cache as fallback.
        globPatterns: ['**/*.{js,css,html,svg,png,txt,webmanifest}'],
        // Platform-only / excluded-from-template files must not be precached:
        // doctor-site repos do not contain them, and a precache 404 aborts SW install.
        globIgnores: [
          'oauth-github.html',
          'og-image.svg',
          'template-manifest.json',
          'assets/PlatformApp-*.js',
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Doctor sites keep their whole portfolio in data/site.json: always
            // try the network first so new publications show up immediately,
            // with the cached copy as an offline fallback.
            urlPattern: ({ url }) => url.pathname.endsWith('/data/site.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'dentalisfolio-site-data',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 4 },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/functions/_shared/__tests__/*.test.ts'],
    testTimeout: 30_000,
  },
});
