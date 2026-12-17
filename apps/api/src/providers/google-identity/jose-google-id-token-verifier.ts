import type { GoogleIdentity } from '@travel/core';
import { jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Clock } from '../clock/clock.interface';
import type { GoogleIdTokenVerifier } from './google-id-token-verifier.interface';

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS = [
  'accounts.google.com',
  'https://accounts.google.com',
];

const stringOrNull = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;

/**
 * Verifies Google ID tokens with `jose`: signature against `keys` (Google's
 * JWKS in production, a local key set in tests), issuer in GOOGLE_ISSUERS,
 * audience = `clientId`, expiry checked at `clock()`. Returns null when any
 * check fails or a claim (`sub`, `email`) is missing.
 */
export class JoseGoogleIdTokenVerifier implements GoogleIdTokenVerifier {
  constructor(
    private readonly clientId: string,
    private readonly keys: JWTVerifyGetKey,
    private readonly clock: Clock,
  ) {}

  async verify(idToken: string): Promise<GoogleIdentity | null> {
    try {
      const { payload } = await jwtVerify(idToken, this.keys, {
        issuer: GOOGLE_ISSUERS,
        audience: this.clientId,
        currentDate: this.clock(),
      });
      const email = payload['email'];
      if (payload.sub === undefined || typeof email !== 'string') {
        return null;
      }
      return {
        sub: payload.sub,
        email,
        emailVerified: payload['email_verified'] === true,
        name: stringOrNull(payload['name']),
        picture: stringOrNull(payload['picture']),
      };
    } catch {
      return null;
    }
  }
}
