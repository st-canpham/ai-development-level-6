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

// With GOOGLE_OAUTH_CLIENT_ID set, Google ID tokens are verified against
// Google's JWKS (sign-in is free). Without it (local dev, tests), the fake
// verifier is used; env validation makes the client ID required in production.
@Global()
@Module({
  providers: [
    {
      provide: GOOGLE_ID_TOKEN_VERIFIER,
      inject: [ConfigService, CLOCK],
      useFactory: (
        config: ConfigService<Env, true>,
        clock: Clock,
      ): GoogleIdTokenVerifier => {
        const clientId = config.get('GOOGLE_OAUTH_CLIENT_ID', { infer: true });
        if (clientId === undefined) {
          new Logger('GoogleIdentity').warn(
            'GOOGLE_OAUTH_CLIENT_ID is not set: using the fake Google verifier',
          );
          return new FakeGoogleIdTokenVerifier();
        }
        return new JoseGoogleIdTokenVerifier(
          clientId,
          createRemoteJWKSet(new URL(GOOGLE_JWKS_URL)),
          clock,
        );
      },
    },
  ],
  exports: [GOOGLE_ID_TOKEN_VERIFIER],
})
export class GoogleIdentityModule {}
