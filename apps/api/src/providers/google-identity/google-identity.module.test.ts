import { describe, expect, it } from 'vitest';
import type { Clock } from '../clock/clock.interface';
import { FakeGoogleIdTokenVerifier } from './fake-google-id-token-verifier';
import { createGoogleIdTokenVerifier } from './google-identity.module';
import { JoseGoogleIdTokenVerifier } from './jose-google-id-token-verifier';

const CLIENT_ID = 'dev-client.apps.googleusercontent.com';
const NOW = new Date('2026-01-01T10:00:00Z');
const clock: Clock = () => NOW;

describe('REQ-13-2 Google ID token verifier choice', () => {
  it('REQ-13-2: uses the fake verifier on the explicit opt-in without a client ID', () => {
    const verifier = createGoogleIdTokenVerifier(
      { useFakeVerifier: true, clientId: undefined },
      clock,
    );

    expect(verifier).toBeInstanceOf(FakeGoogleIdTokenVerifier);
    expect(verifier).not.toBeInstanceOf(JoseGoogleIdTokenVerifier);
  });

  it('REQ-13-2: uses the fake verifier on the explicit opt-in even with a client ID', () => {
    const verifier = createGoogleIdTokenVerifier(
      { useFakeVerifier: true, clientId: CLIENT_ID },
      clock,
    );

    expect(verifier).toBeInstanceOf(FakeGoogleIdTokenVerifier);
    expect(verifier).not.toBeInstanceOf(JoseGoogleIdTokenVerifier);
  });

  it("REQ-13-2: uses Google's JWKS verifier for the client ID without the opt-in", () => {
    const verifier = createGoogleIdTokenVerifier(
      { useFakeVerifier: false, clientId: CLIENT_ID },
      clock,
    );

    expect(verifier).toBeInstanceOf(JoseGoogleIdTokenVerifier);
    expect(verifier).not.toBeInstanceOf(FakeGoogleIdTokenVerifier);
    // The audience and clock it checks tokens with (constructor parameters).
    expect(verifier).toMatchObject({ clientId: CLIENT_ID, clock });
  });

  it('REQ-13-2: throws without the opt-in and without a client ID', () => {
    expect(() =>
      createGoogleIdTokenVerifier(
        { useFakeVerifier: false, clientId: undefined },
        clock,
      ),
    ).toThrow(
      new Error('GOOGLE_OAUTH_CLIENT_ID is required for the Google verifier'),
    );
  });
});
