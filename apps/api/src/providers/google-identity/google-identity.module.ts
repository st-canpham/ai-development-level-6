import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { CLOCK, type Clock } from '../clock/clock.interface';
import {
  GOOGLE_ID_TOKEN_VERIFIER,
  type GoogleIdTokenVerifier,
} from './google-id-token-verifier.interface';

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
  void settings;
  void clock;
  throw new Error('not implemented');
};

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
