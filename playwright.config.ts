import { defineConfig, devices } from '@playwright/test';

// End-to-end runs against a production build served under the GitHub Pages sub-path, because the
// service worker only exists in a build and deep links must work below /<repo>/.
const BASE_PATH = '/DroneDesktop/';
const PORT = 4183;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    ...devices['iPhone 13'],
    browserName: 'chromium',
    viewport: { width: 375, height: 812 },
    // sheets and screens animate (spec motion-polish); suites run without movement. e2e/motion.spec.ts turns it on.
    reducedMotion: 'reduce',
    // no test may reach a real service (the sync provider is a live Firebase project): only localhost resolves
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] },
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    env: { BASE_PATH },
    url: `http://localhost:${PORT}${BASE_PATH}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
