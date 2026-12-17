import type { GoogleIdentity } from '@travel/core';
import { z } from 'zod';
import type { GoogleIdTokenVerifier } from './google-id-token-verifier.interface';

const PREFIX = 'fake.';

const GoogleIdentitySchema = z.object({
  sub: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  name: z.string().nullable(),
  picture: z.string().nullable(),
}) satisfies z.ZodType<GoogleIdentity>;

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * Builds a token that FakeGoogleIdTokenVerifier accepts: `fake.` followed by
 * the base64url JSON of the identity. For tests and local dev only.
 */
export const fakeGoogleIdToken = (identity: GoogleIdentity): string =>
  `${PREFIX}${Buffer.from(JSON.stringify(identity)).toString('base64url')}`;

/**
 * Accepts only tokens made by `fakeGoogleIdToken` whose JSON has every
 * GoogleIdentity field with the right type; returns null for anything else.
 */
export class FakeGoogleIdTokenVerifier implements GoogleIdTokenVerifier {
  verify(idToken: string): Promise<GoogleIdentity | null> {
    if (!idToken.startsWith(PREFIX)) {
      return Promise.resolve(null);
    }
    const json = Buffer.from(idToken.slice(PREFIX.length), 'base64url');
    const result = GoogleIdentitySchema.safeParse(
      parseJson(json.toString('utf8')),
    );
    return Promise.resolve(result.success ? result.data : null);
  }
}
