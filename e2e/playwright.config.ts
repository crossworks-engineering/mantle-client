import { defineConfig } from '@playwright/test';
import { CLIENT_URL, SERVER_URL } from './lib/env';

/**
 * Two projects, one spec set:
 *
 *   same-origin — CLIENT_URL === SERVER_URL (the monolith / the server app's
 *                 own surfaces). This project runs in CI on every PR.
 *   split       — CLIENT_URL is a separate origin (the client/web app). This
 *                 project is the gate for the Phase 4+ topology and is skipped
 *                 automatically while the two URLs are identical.
 *
 * The suite drives an EXTERNAL stack (no webServer here). `pnpm e2e` puts this
 * checkout's owner UI on :3901 in front of a brain you name in E2E_SERVER_URL —
 * which is the split topology, so that is the project it runs. Point
 * E2E_SERVER_URL/E2E_CLIENT_URL at a deployed box for anything else.
 */
const isSplitConfigured = CLIENT_URL !== SERVER_URL;

export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.ts',
  fullyParallel: false, // small suite; keeps SSE/asset specs from racing bootstrap
  workers: 1, // both projects share ONE brain — serialize so cross-project
  // concurrency can't race server-side create-if-missing paths
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  timeout: 60_000,
  // The owner UI is `next dev`, and a slow GitHub runner is several times
  // slower than a fast one. An old link that moves twice (`?selected=` to
  // `?id=` to `/apps/<id>`) then needs more than expect's 5 s default. The
  // same limit as playwright.workspace.config.ts.
  expect: { timeout: 15_000 },
  use: {
    baseURL: CLIENT_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'same-origin' }, ...(isSplitConfigured ? [{ name: 'split' }] : [])],
});
