import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Browser e2e (L6): Playwright starts its own api + web on fixed ports outside
// the worktree slots (3000-3091), so it runs next to `pnpm dev`.
const WEB_PORT = 3990;
const API_PORT = 3991;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://localhost:${API_PORT}`;
const REPO_ROOT = resolve(__dirname, '../..');

// The worktree's own database (.worktree.env from `pnpm wt:setup`), else the
// main checkout's. CI sets E2E_DATABASE_URL.
const readWorktreeDb = (): string | undefined => {
  const file = resolve(REPO_ROOT, '.worktree.env');
  if (!existsSync(file)) {
    return undefined;
  }
  return /^DB_NAME=(\S+)$/m.exec(readFileSync(file, 'utf8'))?.[1];
};
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  `postgres://travel:travel@localhost:5432/${readWorktreeDb() ?? 'travel'}`;

const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    locale: 'vi-VN',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Started from the repo root so apps/api/.env is not loaded; the fake
      // Google verifier is opted into below, so Google is never called.
      // `pnpm test:e2e` builds the api first.
      command: 'node apps/api/dist/main.js',
      cwd: REPO_ROOT,
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        // As in local dev: the refresh cookie is not `Secure` over http.
        NODE_ENV: 'development',
        PORT: String(API_PORT),
        CORS_ORIGIN: WEB_URL,
        DATABASE_URL,
        AUTH_FAKE_GOOGLE_VERIFIER: 'true',
        // Never the real map provider, whatever the shell exports.
        MAP_PROVIDER: 'fake',
      },
    },
    {
      // A production build in its own folder (.next-e2e), so it does not
      // clash with a running `pnpm dev` or the regular `pnpm build`.
      command: 'pnpm exec next build && pnpm exec next start --port 3990',
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        NEXT_DIST_DIR: '.next-e2e',
        NEXT_PUBLIC_API_BASE_URL: API_URL,
        // Any value shows the Google button; the tests replace the GIS script.
        NEXT_PUBLIC_GOOGLE_CLIENT_ID: 'e2e-fake-client-id',
        // A fake tilemap key so the map renders; the fixtures answer the
        // VietMap style URL built from it, so VietMap is never called.
        NEXT_PUBLIC_VIETMAP_TILEMAP_KEY: 'e2e-tilemap-key',
      },
    },
  ],
});
