// Base ESLint rules shared by every workspace.
// Ported 1:1 from the team boilerplate st-fe-rd/b-react-vite-ts (eslint.config.mjs).
// Do not loosen a rule here without team approval.
import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export const baseRules = {
  // possible-errors
  'no-console': [1],

  // best-practices
  curly: [2],
  'default-case': [1],
  'default-case-last': [1],
  eqeqeq: [1, 'always'],
  'no-multi-spaces': [1],
  'no-alert': [1],

  // variables
  'no-undef-init': [2],

  // stylistic-issues
  'array-bracket-newline': [1, 'consistent'],
  'brace-style': [2],
  camelcase: [2, { properties: 'always' }],
  'comma-spacing': [1, { before: false, after: true }],
  'eol-last': [2, 'always'],
  'object-curly-newline': [1, { consistent: true }],
  'object-curly-spacing': [1, 'always'],
  quotes: [1, 'single'],
  semi: [1, 'always'],
  'semi-style': [2, 'last'],
  'no-nested-ternary': [1],
  'no-unneeded-ternary': [2],
  'no-whitespace-before-property': [2],
  'no-trailing-spaces': [1, { skipBlankLines: true }],
  'no-multiple-empty-lines': [2, { max: 1, maxEOF: 0, maxBOF: 0 }],

  // es 6
  'arrow-spacing': [1, { before: true, after: true }],
  'no-duplicate-imports': [1],

  // prettier rules (same order as boilerplate: prettier wins on formatting)
  ...prettierConfig.rules,
  'prettier/prettier': 'warn',
};

export const base = tseslint.config(
  {
    ignores: [
      '**/build',
      '**/dist',
      '**/.next',
      '**/.turbo',
      '**/coverage',
      '**/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettierRecommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    rules: baseRules,
  },
);

export default base;
