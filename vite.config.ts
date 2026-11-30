import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { app, basePath } from './app.config.ts';

const base = basePath(process.env);

export default defineConfig({
  base,
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt', // the update banner (src/app/UpdateBanner.tsx); the new worker waits until the user taps Reload
      base,
      pwaAssets: { config: true }, // icons are generated at build time from public/icon.svg (pwa-assets.config.ts)
      manifest: {
        name: app.name,
        short_name: app.shortName,
        description: app.description,
        theme_color: app.themeColor,
        background_color: app.backgroundColor,
        display: 'standalone',
        // Relative to the site root, so installability holds under a /<repo>/ sub-path.
        scope: base,
        start_url: base,
        id: base,
      },
      workbox: {
        // woff2: the self-hosted fonts, so the app renders correctly offline.
        // The plugin adds manifest.webmanifest itself; globbing it too makes conflicting precache entries and breaks the worker.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    target: 'es2022', // main.tsx uses top-level await
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
