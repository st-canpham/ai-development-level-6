import { base } from '@travel/config/eslint/base';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const scope = (files, configs) =>
  configs.map((config) => ({ ...config, files }));

export default [
  // L4 worktrees are separate checkouts with their own lint run
  { ignores: ['.claude/worktrees/**'] },
  ...base,
  // apps/web: Next.js + React rules on top of the team base
  ...scope(['apps/web/**/*.{ts,tsx}'], [...nextVitals, ...nextTs]),
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    settings: { next: { rootDir: 'apps/web' } },
  },
  // Re-apply team base rules so Next presets cannot override them
  { files: ['**/*.{ts,tsx,mjs,mts}'], rules: base.at(-1).rules },
];
