import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema';

const SECRET_32 = 'x'.repeat(32);
const CLIENT_ID = 'dev-client.apps.googleusercontent.com';

describe('validateEnv', () => {
  it('fills defaults for a local run', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgres://travel:travel@localhost:5432/travel',
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
    });
  });

  it('keeps given values and coerces numbers from strings', () => {
    expect(
      validateEnv({
        NODE_ENV: 'test',
        PORT: '3011',
        CORS_ORIGIN: 'http://localhost:3010',
        DATABASE_URL: 'postgres://u:p@db:5432/travel_wt1',
        GOOGLE_MAPS_API_KEY: 'k',
        AUTH_JWT_SECRET: SECRET_32,
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
        ACCESS_TOKEN_TTL_SECONDS: '60',
        REFRESH_TOKEN_TTL_DAYS: '7',
      }),
    ).toEqual({
      NODE_ENV: 'test',
      PORT: 3011,
      CORS_ORIGIN: 'http://localhost:3010',
      DATABASE_URL: 'postgres://u:p@db:5432/travel_wt1',
      GOOGLE_MAPS_API_KEY: 'k',
      AUTH_JWT_SECRET: SECRET_32,
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      ACCESS_TOKEN_TTL_SECONDS: 60,
      REFRESH_TOKEN_TTL_DAYS: 7,
    });
  });

  it('accepts production with both auth values and the smallest valid port', () => {
    expect(
      validateEnv({
        NODE_ENV: 'production',
        PORT: '1',
        AUTH_JWT_SECRET: SECRET_32,
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      }),
    ).toMatchObject({
      NODE_ENV: 'production',
      PORT: 1,
      AUTH_JWT_SECRET: SECRET_32,
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
    });
  });

  it('accepts the smallest TTLs (1 second, 1 day)', () => {
    expect(
      validateEnv({
        ACCESS_TOKEN_TTL_SECONDS: '1',
        REFRESH_TOKEN_TTL_DAYS: '1',
      }),
    ).toMatchObject({ ACCESS_TOKEN_TTL_SECONDS: 1, REFRESH_TOKEN_TTL_DAYS: 1 });
  });

  it('accepts an AUTH_JWT_SECRET of 32 characters outside production', () => {
    expect(validateEnv({ AUTH_JWT_SECRET: SECRET_32 })).toMatchObject({
      AUTH_JWT_SECRET: SECRET_32,
    });
  });

  it.each([
    [
      'production without AUTH_JWT_SECRET',
      'AUTH_JWT_SECRET',
      {
        NODE_ENV: 'production',
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      },
    ],
    [
      'production without GOOGLE_OAUTH_CLIENT_ID',
      'GOOGLE_OAUTH_CLIENT_ID',
      {
        NODE_ENV: 'production',
        AUTH_JWT_SECRET: SECRET_32,
      },
    ],
  ])('rejects %s and names the variable', (_label, key, config) => {
    expect(() => validateEnv(config)).toThrow(
      `${key} is required in production`,
    );
  });

  it('rejects production without any auth value', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(
      /AUTH_JWT_SECRET is required in production[\s\S]*GOOGLE_OAUTH_CLIENT_ID is required in production/,
    );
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
    { AUTH_JWT_SECRET: 'x'.repeat(31) },
    { GOOGLE_OAUTH_CLIENT_ID: '' },
    { ACCESS_TOKEN_TTL_SECONDS: '0' },
    { ACCESS_TOKEN_TTL_SECONDS: '900.5' },
    { REFRESH_TOKEN_TTL_DAYS: '0' },
    { REFRESH_TOKEN_TTL_DAYS: '-30' },
    {
      NODE_ENV: 'production',
      AUTH_JWT_SECRET: 'x'.repeat(31),
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
    },
  ])('rejects %o', (config) => {
    expect(() => validateEnv(config)).toThrow(
      /^Invalid environment variables: /,
    );
  });
});
