import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC is needed so Vitest emits decorator metadata for NestJS DI.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    // Tests that boot AppModule never verify real Google tokens; this also
    // wins over a developer's GOOGLE_OAUTH_CLIENT_ID in their local config.
    env: { AUTH_FAKE_GOOGLE_VERIFIER: 'true' },
  },
});
