import { base } from '@travel/config/eslint/base';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const scope = (files, configs) =>
  configs.map((config) => ({ ...config, files }));

export default [
  // L4 worktrees are separate checkouts with their own lint run
  {
    ignores: [
      '.claude/worktrees/**',
      '**/.stryker-tmp/**',
      '{apps,packages}/*/reports/mutation/**',
      // Playwright e2e build and reports (apps/web/playwright.config.ts)
      '**/.next-e2e/**',
      'apps/web/test-results/**',
      'apps/web/playwright-report/**',
    ],
  },
  ...base,
  // apps/web: Next.js + React rules on top of the team base
  ...scope(['apps/web/**/*.{ts,tsx}'], [...nextVitals, ...nextTs]),
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    settings: { next: { rootDir: 'apps/web' } },
  },
  // Re-apply team base rules so Next presets cannot override them
  { files: ['**/*.{ts,tsx,mjs,mts}'], rules: base.at(-1).rules },
  // L5: comments in source files can't switch rules off or reconfigure them:
  // ESLint ignores them and reports each one, so `--max-warnings 0` fails.
  { linterOptions: { noInlineConfig: true } },
  // TypeScript directive comments switch type checking off: ban all of them,
  // even @ts-expect-error with a description (the rule allows that by default).
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
    },
  },
];
