import type { GoogleIdentity } from '@travel/core';

/**
 * Port that checks a Google ID token (signature, issuer, audience = our OAuth
 * client ID, expiry) and returns what it says, or null when it is not valid.
 * Tests and local dev without a client ID use FakeGoogleIdTokenVerifier, so they
 * never call Google.
 */
export interface GoogleIdTokenVerifier {
  verify(idToken: string): Promise<GoogleIdentity | null>;
}

export const GOOGLE_ID_TOKEN_VERIFIER = Symbol('GOOGLE_ID_TOKEN_VERIFIER');
