import { z } from 'zod';

/** Values of `MAP_PROVIDER`. */
export const MAP_PROVIDERS = ['fake', 'vietmap'] as const;

export const EnvSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    CORS_ORIGIN: z.string().default('http://localhost:3000'),
    DATABASE_URL: z
      .string()
      .url()
      .default('postgres://travel:travel@localhost:5432/travel'),
    /**
     * Map provider behind the MAP_PROVIDER port: `fake` (seed places, no
     * network) or `vietmap` (needs VIETMAP_API_KEY). Default `fake`, which
     * production refuses.
     */
    MAP_PROVIDER: z.enum(MAP_PROVIDERS).default('fake'),
    /** VietMap services key: server side only, read when MAP_PROVIDER=vietmap. */
    VIETMAP_API_KEY: z.string().optional(),
    /**
     * HS256 key for access tokens. Required in production; elsewhere a random
     * key is made at boot (access tokens then stop working after a restart).
     */
    AUTH_JWT_SECRET: z.string().min(32).optional(),
    /**
     * OAuth client ID (Web application) whose Google ID tokens are accepted.
     * Required in every NODE_ENV unless AUTH_FAKE_GOOGLE_VERIFIER=true.
     */
    GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
    /**
     * Explicit opt-in to the fake Google ID token verifier (local dev, tests,
     * browser e2e): `true` or `false`, default `false`. It wins over
     * GOOGLE_OAUTH_CLIENT_ID and is rejected in production.
     */
    AUTH_FAKE_GOOGLE_VERIFIER: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  })
  .superRefine((env, ctx) => {
    if (
      !env.AUTH_FAKE_GOOGLE_VERIFIER &&
      env.GOOGLE_OAUTH_CLIENT_ID === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_OAUTH_CLIENT_ID'],
        message:
          'GOOGLE_OAUTH_CLIENT_ID is required unless AUTH_FAKE_GOOGLE_VERIFIER=true',
      });
    }
    if (
      env.MAP_PROVIDER === 'vietmap' &&
      (env.VIETMAP_API_KEY === undefined || env.VIETMAP_API_KEY.trim() === '')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['VIETMAP_API_KEY'],
        message: 'VIETMAP_API_KEY is required when MAP_PROVIDER=vietmap',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    if (env.MAP_PROVIDER === 'fake') {
      ctx.addIssue({
        code: 'custom',
        path: ['MAP_PROVIDER'],
        message: 'MAP_PROVIDER=fake is not allowed in production',
      });
    }
    if (env.AUTH_FAKE_GOOGLE_VERIFIER) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_FAKE_GOOGLE_VERIFIER'],
        message: 'AUTH_FAKE_GOOGLE_VERIFIER=true is not allowed in production',
      });
    }
    if (env.AUTH_JWT_SECRET === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_JWT_SECRET'],
        message: 'AUTH_JWT_SECRET is required in production',
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export const validateEnv = (config: Record<string, unknown>): Env => {
  const result = EnvSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Invalid environment variables: ${result.error.message}`);
  }
  return result.data;
};
