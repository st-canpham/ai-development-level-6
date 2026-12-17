import { Inject, Injectable } from '@nestjs/common';
import type { UserProfile } from '@travel/shared';
import { notImplemented } from '../../common/not-implemented';
import { CLOCK, type Clock } from '../../providers/clock/clock.interface';
import {
  GOOGLE_ID_TOKEN_VERIFIER,
  type GoogleIdTokenVerifier,
} from '../../providers/google-identity/google-id-token-verifier.interface';
import {
  AUTH_CONFIG,
  type AuthConfig,
  type AuthPrincipal,
  type IssuedTokens,
} from './auth.interface';
import {
  OWNED_RESOURCE_TRANSFERS,
  type OwnedResourceTransfer,
} from './repositories/owned-resource-transfer.interface';
import {
  SESSION_REPOSITORY,
  type SessionRepository,
} from './repositories/session.repository.interface';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './repositories/user.repository.interface';
import { TokenService } from './token.service';

/**
 * Auth use cases (OpenSpec change add-guest-and-google-sign-in). Domain rules
 * come from @travel/core; failures are thrown as `authError(code)`.
 */
@Injectable()
export class AuthService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(SESSION_REPOSITORY) private readonly sessions: SessionRepository,
    @Inject(OWNED_RESOURCE_TRANSFERS)
    private readonly transfers: readonly OwnedResourceTransfer[],
    @Inject(GOOGLE_ID_TOKEN_VERIFIER)
    private readonly google: GoogleIdTokenVerifier,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tokens: TokenService,
  ) {}

  /** PBI-1: a guest user and a new session. */
  startGuest(): Promise<IssuedTokens> {
    return Promise.resolve(
      notImplemented(this.users, this.sessions, this.config, this.clock),
    );
  }

  /**
   * PBI-2, PBI-3: verifies the Google ID token, creates, reuses or upgrades the
   * user, moves a guest caller's data (planGuestMerge), ends the guest's
   * sessions and opens a new session. `caller` comes from an optional Bearer
   * access token.
   */
  signInWithGoogle(
    idToken: string,
    caller: AuthPrincipal | null,
  ): Promise<IssuedTokens> {
    return Promise.resolve(
      notImplemented(idToken, caller, this.google, this.transfers, this.tokens),
    );
  }

  /** PBI-5: rotates the refresh token (evaluateRefresh) or throws REFRESH_TOKEN_INVALID. */
  refresh(refreshToken: string | undefined): Promise<IssuedTokens> {
    return Promise.resolve(notImplemented(refreshToken));
  }

  /** PBI-6: ends the token's session; never fails, also for unknown tokens. */
  logout(refreshToken: string | undefined): Promise<void> {
    return Promise.resolve(notImplemented(refreshToken));
  }

  /** PBI-4: the caller's profile; AUTH_TOKEN_INVALID when the user no longer exists. */
  getProfile(principal: AuthPrincipal): Promise<UserProfile> {
    return Promise.resolve(notImplemented(principal));
  }
}
