import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC is needed so Vitest emits decorator metadata for NestJS DI.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    passWithNoTests: true,
  },
});
