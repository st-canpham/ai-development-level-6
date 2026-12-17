import type { GoogleIdentity } from '@travel/core';
import type { JWTVerifyGetKey } from 'jose';
import { notImplemented } from '../../common/not-implemented';
import type { Clock } from '../clock/clock.interface';
import type { GoogleIdTokenVerifier } from './google-id-token-verifier.interface';

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS = [
  'accounts.google.com',
  'https://accounts.google.com',
];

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

  verify(idToken: string): Promise<GoogleIdentity | null> {
    return Promise.resolve(
      notImplemented(idToken, this.clientId, this.keys, this.clock),
    );
  }
}
