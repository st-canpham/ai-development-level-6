import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema';

const SECRET_32 = 'x'.repeat(32);
const CLIENT_ID = 'dev-client.apps.googleusercontent.com';
const CLIENT_ID_REQUIRED =
  'GOOGLE_OAUTH_CLIENT_ID is required unless AUTH_FAKE_GOOGLE_VERIFIER=true';
const FAKE_NOT_IN_PRODUCTION =
  'AUTH_FAKE_GOOGLE_VERIFIER=true is not allowed in production';
const SECRET_REQUIRED = 'AUTH_JWT_SECRET is required in production';
/** A local run with the explicit opt-in to the fake Google verifier. */
const LOCAL = { AUTH_FAKE_GOOGLE_VERIFIER: 'true' };
/** The real map provider with its services key (REQ-11-6). */
const VIETMAP = {
  MAP_PROVIDER: 'vietmap',
  VIETMAP_API_KEY: 'test-services-key',
};
/** A production run that starts: both auth values and the VietMap provider. */
const PRODUCTION = {
  NODE_ENV: 'production',
  AUTH_JWT_SECRET: SECRET_32,
  GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
  ...VIETMAP,
};

const errorMessageOf = (config: Record<string, unknown>): string => {
  try {
    validateEnv(config);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return 'no error';
};

describe('validateEnv', () => {
  it('fills defaults for a local run with the fake Google verifier', () => {
    expect(validateEnv(LOCAL)).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgres://travel:travel@localhost:5432/travel',
      MAP_PROVIDER: 'fake',
      AUTH_FAKE_GOOGLE_VERIFIER: true,
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
    });
  });

  it('fills defaults for a local run with a Google client ID', () => {
    expect(validateEnv({ GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID })).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgres://travel:travel@localhost:5432/travel',
      MAP_PROVIDER: 'fake',
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      AUTH_FAKE_GOOGLE_VERIFIER: false,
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
        VIETMAP_API_KEY: 'k',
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
      MAP_PROVIDER: 'fake',
      VIETMAP_API_KEY: 'k',
      AUTH_JWT_SECRET: SECRET_32,
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      AUTH_FAKE_GOOGLE_VERIFIER: false,
      ACCESS_TOKEN_TTL_SECONDS: 60,
      REFRESH_TOKEN_TTL_DAYS: 7,
    });
  });

  it('accepts production with both auth values, the VietMap provider and the smallest valid port', () => {
    expect(
      validateEnv({
        NODE_ENV: 'production',
        PORT: '1',
        ...VIETMAP,
        AUTH_JWT_SECRET: SECRET_32,
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 1,
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgres://travel:travel@localhost:5432/travel',
      MAP_PROVIDER: 'vietmap',
      VIETMAP_API_KEY: 'test-services-key',
      AUTH_JWT_SECRET: SECRET_32,
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      AUTH_FAKE_GOOGLE_VERIFIER: false,
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
    });
  });

  it("accepts production with AUTH_FAKE_GOOGLE_VERIFIER: 'false'", () => {
    expect(
      validateEnv({
        NODE_ENV: 'production',
        ...VIETMAP,
        AUTH_JWT_SECRET: SECRET_32,
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
        AUTH_FAKE_GOOGLE_VERIFIER: 'false',
      }),
    ).toMatchObject({
      NODE_ENV: 'production',
      GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      AUTH_FAKE_GOOGLE_VERIFIER: false,
    });
  });

  it('accepts the smallest TTLs (1 second, 1 day)', () => {
    expect(
      validateEnv({
        ...LOCAL,
        ACCESS_TOKEN_TTL_SECONDS: '1',
        REFRESH_TOKEN_TTL_DAYS: '1',
      }),
    ).toMatchObject({ ACCESS_TOKEN_TTL_SECONDS: 1, REFRESH_TOKEN_TTL_DAYS: 1 });
  });

  it('accepts an AUTH_JWT_SECRET of 32 characters outside production', () => {
    expect(validateEnv({ ...LOCAL, AUTH_JWT_SECRET: SECRET_32 })).toMatchObject(
      { AUTH_JWT_SECRET: SECRET_32 },
    );
  });

  it('rejects production without AUTH_JWT_SECRET and names the variable', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
      }),
    ).toThrow(SECRET_REQUIRED);
  });

  it('rejects production without GOOGLE_OAUTH_CLIENT_ID and names the variable', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        AUTH_JWT_SECRET: SECRET_32,
      }),
    ).toThrow(CLIENT_ID_REQUIRED);
  });

  it('rejects production without any auth value and names both variables', () => {
    const message = errorMessageOf({ NODE_ENV: 'production' });

    expect(message).toContain(SECRET_REQUIRED);
    expect(message).toContain(CLIENT_ID_REQUIRED);
  });

  it.each([
    { NODE_ENV: 'staging' },
    { PORT: '0' },
    { PORT: '-1' },
    { PORT: '3001.5' },
    { PORT: 'abc' },
    { DATABASE_URL: 'not a url' },
    { CORS_ORIGIN: 3000 },
    { VIETMAP_API_KEY: 123 },
    { AUTH_JWT_SECRET: 'x'.repeat(31) },
    { ACCESS_TOKEN_TTL_SECONDS: '0' },
    { ACCESS_TOKEN_TTL_SECONDS: '900.5' },
    { REFRESH_TOKEN_TTL_DAYS: '0' },
    { REFRESH_TOKEN_TTL_DAYS: '-30' },
  ])('rejects %o on a local run with the fake verifier', (config) => {
    expect(() => validateEnv({ ...LOCAL, ...config })).toThrow(
      /^Invalid environment variables: /,
    );
  });

  it.each([
    { GOOGLE_OAUTH_CLIENT_ID: '' },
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

  describe('REQ-13-2 fake Google verifier only on explicit opt-in', () => {
    it.each(['1', 'yes', 'TRUE', ''])(
      'REQ-13-2: rejects AUTH_FAKE_GOOGLE_VERIFIER=%j',
      (value) => {
        const message = errorMessageOf({
          GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
          AUTH_FAKE_GOOGLE_VERIFIER: value,
        });

        expect(message).toMatch(/^Invalid environment variables: /);
        expect(message).toContain('AUTH_FAKE_GOOGLE_VERIFIER');
      },
    );

    it("REQ-13-2: parses AUTH_FAKE_GOOGLE_VERIFIER 'false' to false", () => {
      expect(
        validateEnv({
          GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
          AUTH_FAKE_GOOGLE_VERIFIER: 'false',
        }),
      ).toMatchObject({ AUTH_FAKE_GOOGLE_VERIFIER: false });
    });

    it.each([
      ['development', { NODE_ENV: 'development' }],
      ['test', { NODE_ENV: 'test' }],
      ['production', { NODE_ENV: 'production', AUTH_JWT_SECRET: SECRET_32 }],
      ['unset NODE_ENV', {}],
    ])(
      'REQ-13-2: rejects %s without the opt-in and without GOOGLE_OAUTH_CLIENT_ID',
      (_label, config) => {
        expect(() => validateEnv(config)).toThrow(CLIENT_ID_REQUIRED);
      },
    );

    it.each([
      ['development', { NODE_ENV: 'development' }],
      ['test', { NODE_ENV: 'test' }],
      ['production', { NODE_ENV: 'production', AUTH_JWT_SECRET: SECRET_32 }],
      ['unset NODE_ENV', {}],
    ])(
      "REQ-13-2: rejects %s with AUTH_FAKE_GOOGLE_VERIFIER 'false' and without GOOGLE_OAUTH_CLIENT_ID",
      (_label, config) => {
        expect(() =>
          validateEnv({ ...config, AUTH_FAKE_GOOGLE_VERIFIER: 'false' }),
        ).toThrow(CLIENT_ID_REQUIRED);
      },
    );

    it.each([
      ['development', 'development', { NODE_ENV: 'development' }],
      ['test', 'test', { NODE_ENV: 'test' }],
      ['unset NODE_ENV', 'development', {}],
    ])(
      'REQ-13-2: accepts %s with the opt-in and without GOOGLE_OAUTH_CLIENT_ID',
      (_label, nodeEnv, config) => {
        const env = validateEnv({ ...config, ...LOCAL });

        expect(env.NODE_ENV).toBe(nodeEnv);
        expect(env.AUTH_FAKE_GOOGLE_VERIFIER).toBe(true);
        expect(env.GOOGLE_OAUTH_CLIENT_ID).toBeUndefined();
      },
    );

    it('REQ-13-2: accepts the opt-in together with a client ID in development', () => {
      expect(
        validateEnv({
          NODE_ENV: 'development',
          GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
          ...LOCAL,
        }),
      ).toMatchObject({
        NODE_ENV: 'development',
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
        AUTH_FAKE_GOOGLE_VERIFIER: true,
      });
    });

    it('REQ-13-2: rejects the opt-in in production with the secret and client ID', () => {
      const message = errorMessageOf({
        NODE_ENV: 'production',
        AUTH_JWT_SECRET: SECRET_32,
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
        ...LOCAL,
      });

      expect(message).toMatch(/^Invalid environment variables: /);
      expect(message).toContain(FAKE_NOT_IN_PRODUCTION);
      expect(message).not.toContain(SECRET_REQUIRED);
      expect(message).not.toContain(CLIENT_ID_REQUIRED);
    });

    it('REQ-13-2: rejects the opt-in in production without the client ID', () => {
      const message = errorMessageOf({
        NODE_ENV: 'production',
        AUTH_JWT_SECRET: SECRET_32,
        ...LOCAL,
      });

      expect(message).toContain(FAKE_NOT_IN_PRODUCTION);
      expect(message).not.toContain(SECRET_REQUIRED);
    });

    it('REQ-13-2: still requires AUTH_JWT_SECRET in production next to the opt-in error', () => {
      const message = errorMessageOf({
        NODE_ENV: 'production',
        GOOGLE_OAUTH_CLIENT_ID: CLIENT_ID,
        ...LOCAL,
      });

      expect(message).toContain(FAKE_NOT_IN_PRODUCTION);
      expect(message).toContain(SECRET_REQUIRED);
    });

    it.each([
      ['development', { NODE_ENV: 'development' }],
      ['test', { NODE_ENV: 'test' }],
    ])(
      'REQ-13-2: does not report the production-only errors in %s',
      (_label, config) => {
        const message = errorMessageOf({ ...config, PORT: '0', ...LOCAL });

        expect(message).toMatch(/^Invalid environment variables: /);
        expect(message).not.toContain(FAKE_NOT_IN_PRODUCTION);
        expect(message).not.toContain(SECRET_REQUIRED);
        expect(message).not.toContain(CLIENT_ID_REQUIRED);
      },
    );
  });

  describe('REQ-41-4 VietMap services key of the api', () => {
    /** What `validateEnv(LOCAL)` gives: no map key of any vendor. */
    const LOCAL_DEFAULTS = {
      NODE_ENV: 'development',
      PORT: 3001,
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgres://travel:travel@localhost:5432/travel',
      MAP_PROVIDER: 'fake',
      AUTH_FAKE_GOOGLE_VERIFIER: true,
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
    };

    it('REQ-41-4: holds VIETMAP_API_KEY `k` when it is set to `k`', () => {
      expect(validateEnv({ ...LOCAL, VIETMAP_API_KEY: 'k' })).toEqual({
        ...LOCAL_DEFAULTS,
        VIETMAP_API_KEY: 'k',
      });
    });

    it('REQ-41-4: starts without VIETMAP_API_KEY, a key the schema knows but does not default', () => {
      const withKey = validateEnv({ ...LOCAL, VIETMAP_API_KEY: 'k' });
      const withoutKey = validateEnv(LOCAL);

      expect(Object.keys(withKey)).toContain('VIETMAP_API_KEY');
      expect(Object.keys(withoutKey)).not.toContain('VIETMAP_API_KEY');
      expect(withoutKey).toEqual(LOCAL_DEFAULTS);
    });

    it('REQ-41-4: rejects VIETMAP_API_KEY set to the number 123 and names the variable', () => {
      const message = errorMessageOf({ ...LOCAL, VIETMAP_API_KEY: 123 });

      expect(message).toMatch(/^Invalid environment variables: /);
      expect(message).toContain('VIETMAP_API_KEY');
    });

    it('REQ-41-4: ignores the old GOOGLE_MAPS_API_KEY `k`: neither name is in the configuration', () => {
      const env = validateEnv({ ...LOCAL, GOOGLE_MAPS_API_KEY: 'k' });

      expect(Object.keys(env)).not.toContain('GOOGLE_MAPS_API_KEY');
      expect(Object.keys(env)).not.toContain('VIETMAP_API_KEY');
      expect(env).toEqual(LOCAL_DEFAULTS);
    });

    it('REQ-41-4: does not validate the old GOOGLE_MAPS_API_KEY (the number 123 is ignored too)', () => {
      const config = { ...LOCAL, GOOGLE_MAPS_API_KEY: 123 };

      expect(errorMessageOf(config)).toBe('no error');
      expect(validateEnv(config)).toEqual(LOCAL_DEFAULTS);
    });

    it('REQ-41-4: reads the key only from VIETMAP_API_KEY when both names are set', () => {
      expect(
        validateEnv({
          ...LOCAL,
          GOOGLE_MAPS_API_KEY: 'old',
          VIETMAP_API_KEY: 'k',
        }),
      ).toEqual({ ...LOCAL_DEFAULTS, VIETMAP_API_KEY: 'k' });
    });
  });

  describe('REQ-11-6 map provider selection', () => {
    it('REQ-11-6: MAP_PROVIDER is `fake` when unset, also with VIETMAP_API_KEY set', () => {
      expect(validateEnv(LOCAL).MAP_PROVIDER).toBe('fake');
      expect(
        validateEnv({ ...LOCAL, VIETMAP_API_KEY: 'test-services-key' }),
      ).toMatchObject({
        MAP_PROVIDER: 'fake',
        VIETMAP_API_KEY: 'test-services-key',
      });
    });

    it.each(['development', 'test'])(
      'REQ-11-6: accepts MAP_PROVIDER=fake in %s',
      (nodeEnv) => {
        expect(
          validateEnv({ ...LOCAL, NODE_ENV: nodeEnv, MAP_PROVIDER: 'fake' }),
        ).toMatchObject({ NODE_ENV: nodeEnv, MAP_PROVIDER: 'fake' });
      },
    );

    it.each(['development', 'test'])(
      'REQ-11-6: accepts MAP_PROVIDER=vietmap with VIETMAP_API_KEY in %s',
      (nodeEnv) => {
        expect(
          validateEnv({ ...LOCAL, NODE_ENV: nodeEnv, ...VIETMAP }),
        ).toMatchObject({
          NODE_ENV: nodeEnv,
          MAP_PROVIDER: 'vietmap',
          VIETMAP_API_KEY: 'test-services-key',
        });
      },
    );

    it('REQ-11-6: accepts production with MAP_PROVIDER=vietmap and VIETMAP_API_KEY', () => {
      expect(errorMessageOf(PRODUCTION)).toBe('no error');
      expect(validateEnv(PRODUCTION)).toMatchObject({
        NODE_ENV: 'production',
        MAP_PROVIDER: 'vietmap',
        VIETMAP_API_KEY: 'test-services-key',
      });
    });

    it.each([
      ['unset', {}],
      ['""', { VIETMAP_API_KEY: '' }],
      ['"   " (3 spaces)', { VIETMAP_API_KEY: '   ' }],
      ['" " (1 space)', { VIETMAP_API_KEY: ' ' }],
    ])(
      'REQ-11-6: refuses MAP_PROVIDER=vietmap with VIETMAP_API_KEY %s and names VIETMAP_API_KEY',
      (_label, key) => {
        const message = errorMessageOf({
          ...LOCAL,
          MAP_PROVIDER: 'vietmap',
          ...key,
        });

        expect(message).toMatch(/^Invalid environment variables: /);
        expect(message).toContain('VIETMAP_API_KEY');
      },
    );

    it('REQ-11-6: refuses MAP_PROVIDER=vietmap without VIETMAP_API_KEY in production too', () => {
      const message = errorMessageOf({
        ...PRODUCTION,
        VIETMAP_API_KEY: undefined,
      });

      expect(message).toMatch(/^Invalid environment variables: /);
      expect(message).toContain('VIETMAP_API_KEY');
    });

    it.each([
      ['MAP_PROVIDER unset', { MAP_PROVIDER: undefined }],
      ['MAP_PROVIDER=fake', { MAP_PROVIDER: 'fake' }],
    ])(
      'REQ-11-6: refuses production with %s and names MAP_PROVIDER',
      (_label, provider) => {
        const message = errorMessageOf({ ...PRODUCTION, ...provider });

        expect(message).toMatch(/^Invalid environment variables: /);
        expect(message).toContain('MAP_PROVIDER');
        // The auth values are given: the map provider is the only problem.
        expect(message).not.toContain(SECRET_REQUIRED);
        expect(message).not.toContain(CLIENT_ID_REQUIRED);
      },
    );

    it('REQ-11-6: the production error about the fake provider is not reported in development', () => {
      const message = errorMessageOf({ ...LOCAL, PORT: '0' });

      expect(message).toMatch(/^Invalid environment variables: /);
      expect(message).not.toContain('MAP_PROVIDER');
      expect(message).not.toContain('VIETMAP_API_KEY');
    });

    it.each(['google', 'VIETMAP', 'Fake', 'vietmap ', ''])(
      'REQ-11-6: refuses MAP_PROVIDER=%j and names MAP_PROVIDER',
      (value) => {
        const message = errorMessageOf({
          ...LOCAL,
          VIETMAP_API_KEY: 'test-services-key',
          MAP_PROVIDER: value,
        });

        expect(message).toMatch(/^Invalid environment variables: /);
        expect(message).toContain('MAP_PROVIDER');
      },
    );
  });
});
