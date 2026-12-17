import type { GoogleIdentity } from '@travel/core';
import { notImplemented } from '../../common/not-implemented';
import type { GoogleIdTokenVerifier } from './google-id-token-verifier.interface';

/**
 * Builds a token that FakeGoogleIdTokenVerifier accepts: `fake.` followed by
 * the base64url JSON of the identity. For tests and local dev only.
 */
export const fakeGoogleIdToken = (identity: GoogleIdentity): string =>
  notImplemented(identity);

/**
 * Accepts only tokens made by `fakeGoogleIdToken` whose JSON has every
 * GoogleIdentity field with the right type; returns null for anything else.
 */
export class FakeGoogleIdTokenVerifier implements GoogleIdTokenVerifier {
  verify(idToken: string): Promise<GoogleIdentity | null> {
    return Promise.resolve(notImplemented(idToken));
  }
}
