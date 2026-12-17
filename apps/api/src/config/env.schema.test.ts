import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  it('fills defaults for a local run', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgres://travel:travel@localhost:5432/travel',
    });
  });

  it('keeps given values and coerces PORT from a string', () => {
    expect(
      validateEnv({
        NODE_ENV: 'test',
        PORT: '3011',
        CORS_ORIGIN: 'http://localhost:3010',
        DATABASE_URL: 'postgres://u:p@db:5432/travel_wt1',
        GOOGLE_MAPS_API_KEY: 'k',
      }),
    ).toEqual({
      NODE_ENV: 'test',
      PORT: 3011,
      CORS_ORIGIN: 'http://localhost:3010',
      DATABASE_URL: 'postgres://u:p@db:5432/travel_wt1',
      GOOGLE_MAPS_API_KEY: 'k',
    });
  });

  it('accepts production and the smallest valid port', () => {
    expect(validateEnv({ NODE_ENV: 'production', PORT: '1' })).toMatchObject({
      NODE_ENV: 'production',
      PORT: 1,
    });
  });

  it.each([
    { NODE_ENV: 'staging' },
    { PORT: '0' },
    { PORT: '-1' },
    { PORT: '3001.5' },
    { PORT: 'abc' },
    { DATABASE_URL: 'not a url' },
    { CORS_ORIGIN: 3000 },
    { GOOGLE_MAPS_API_KEY: 123 },
  ])('rejects %o', (config) => {
    expect(() => validateEnv(config)).toThrow(
      /^Invalid environment variables: /,
    );
  });
});
