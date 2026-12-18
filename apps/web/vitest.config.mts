import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Same aliases as `paths` in tsconfig.json, so unit tests import app code the
// way the app does.
const src = (dir: string): string =>
  fileURLToPath(new URL(`./src/${dir}`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@app': src('app'),
      '@core': src('core'),
      '@shared': src('shared'),
      '@config': src('config'),
      '@i18n': src('i18n'),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
