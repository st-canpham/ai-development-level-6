// Mutation testing (L6): a score below 70% fails `pnpm test:mutation` and CI.
// Never lower `break` to pass; add or strengthen tests instead.
// auth.types.ts holds types only; index files only re-export.
import { createRequire } from 'node:module';

// pnpm keeps plugins out of core's own node_modules, so Stryker's default
// `@stryker-mutator/*` scan finds none: load them by resolved path.
const require = createRequire(import.meta.url);

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  plugins: [
    require.resolve('@stryker-mutator/vitest-runner'),
    require.resolve('@stryker-mutator/typescript-checker'),
  ],
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.mts' },
  checkers: ['typescript'],
  tsconfigFile: 'tsconfig.json',
  mutate: [
    'src/**/*.ts',
    '!src/**/*.test.ts',
    '!src/**/index.ts',
    '!src/**/*.types.ts',
  ],
  thresholds: { high: 85, low: 70, break: 70 },
  reporters: ['clear-text', 'progress', 'html'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  tempDirName: '.stryker-tmp',
};
