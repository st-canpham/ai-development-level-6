import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet } from 'jose';
import type { Env } from '../../config/env.schema';
import { CLOCK, type Clock } from '../clock/clock.interface';
import { FakeGoogleIdTokenVerifier } from './fake-google-id-token-verifier';
import {
  GOOGLE_ID_TOKEN_VERIFIER,
  type GoogleIdTokenVerifier,
} from './google-id-token-verifier.interface';
import {
  GOOGLE_JWKS_URL,
  JoseGoogleIdTokenVerifier,
} from './jose-google-id-token-verifier';

/** The two env values that pick the Google ID token verifier. */
export interface GoogleVerifierSettings {
  /** `AUTH_FAKE_GOOGLE_VERIFIER`: explicit opt-in to the fake verifier. */
  useFakeVerifier: boolean;
  /** `GOOGLE_OAUTH_CLIENT_ID`. */
  clientId: string | undefined;
}

/**
 * Picks the verifier: the fake one only on the explicit opt-in, otherwise
 * Google's JWKS with the client ID.
 */
export const createGoogleIdTokenVerifier = (
  settings: GoogleVerifierSettings,
  clock: Clock,
): GoogleIdTokenVerifier => {
  if (settings.useFakeVerifier) {
    new Logger('GoogleIdentity').warn(
      'AUTH_FAKE_GOOGLE_VERIFIER=true: using the fake Google verifier',
    );
    return new FakeGoogleIdTokenVerifier();
  }
  if (settings.clientId === undefined) {
    throw new Error(
      'GOOGLE_OAUTH_CLIENT_ID is required for the Google verifier',
    );
  }
  return new JoseGoogleIdTokenVerifier(
    settings.clientId,
    createRemoteJWKSet(new URL(GOOGLE_JWKS_URL)),
    clock,
  );
};

// Google ID tokens are verified against Google's JWKS for
// GOOGLE_OAUTH_CLIENT_ID (sign-in is free). AUTH_FAKE_GOOGLE_VERIFIER=true
// (local dev, tests, browser e2e) opts into the fake verifier instead; env
// validation requires one of the two and rejects the opt-in in production.
@Global()
@Module({
  providers: [
    {
      provide: GOOGLE_ID_TOKEN_VERIFIER,
      inject: [ConfigService, CLOCK],
      useFactory: (
        config: ConfigService<Env, true>,
        clock: Clock,
      ): GoogleIdTokenVerifier =>
        createGoogleIdTokenVerifier(
          {
            useFakeVerifier: config.get('AUTH_FAKE_GOOGLE_VERIFIER', {
              infer: true,
            }),
            clientId: config.get('GOOGLE_OAUTH_CLIENT_ID', { infer: true }),
          },
          clock,
        ),
    },
  ],
  exports: [GOOGLE_ID_TOKEN_VERIFIER],
})
export class GoogleIdentityModule {}
