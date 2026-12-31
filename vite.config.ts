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
        // index.html is intentionally NOT precached: GitHub Pages serves it with
        // max-age=600, so a stale cached HTML would reference chunk hashes that
        // no longer exist after a deployment (dynamic import failures). Instead
        // navigations are NetworkFirst with HTTP cache bypassed → always fresh HTML.
        globIgnores: [
          'oauth-github.html',
          'og-image.svg',
          'template-manifest.json',
          'assets/PlatformApp-*.js',
          'index.html',
        ],
        // No precache-based navigation fallback (index.html is not precached);
        // the NetworkFirst navigation route below handles page loads instead.
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Always fetch the HTML shell from the network (bypassing both the
            // SW cache and the browser HTTP cache) so the page always references
            // the current deployment's hashed assets. Offline falls back to the
            // last successfully visited HTML.
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'dentalisfolio-pages',
              networkTimeoutSeconds: 4,
              fetchOptions: { cache: 'no-store' },
              expiration: { maxEntries: 4 },
            },
          },
          {
            // Doctor sites keep their whole portfolio in data/site.json: always
            // try the network first so new publications show up immediately,
            // with the cached copy as an offline fallback.
            urlPattern: ({ url }) => url.pathname.endsWith('/data/site.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'dentalisfolio-site-data',
              networkTimeoutSeconds: 4,
              fetchOptions: { cache: 'no-store' },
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
