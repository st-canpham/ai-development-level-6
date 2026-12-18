import { Inject, Injectable } from '@nestjs/common';
import {
  checkGoogleIdentity,
  evaluateRefresh,
  formatRefreshToken,
  parseRefreshToken,
  planGuestMerge,
  refreshTokenExpiry,
  type GoogleIdentity,
  type GuestMergePlan,
  type ParsedRefreshToken,
} from '@travel/core';
import type { AuthErrorCode, UserProfile } from '@travel/shared';
import { CLOCK, type Clock } from '../../providers/clock/clock.interface';
import {
  GOOGLE_ID_TOKEN_VERIFIER,
  type GoogleIdTokenVerifier,
} from '../../providers/google-identity/google-id-token-verifier.interface';
import { authError } from './auth-errors';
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
  type UserRecord,
  type UserRepository,
} from './repositories/user.repository.interface';
import { TokenService } from './token.service';

const toProfile = (user: UserRecord): UserProfile => ({
  id: user.id,
  role: user.role,
  email: user.email,
  displayName: user.displayName,
  avatarUrl: user.avatarUrl,
});

const parseToken = (token: string | undefined): ParsedRefreshToken | null =>
  token === undefined ? null : parseRefreshToken(token);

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

  /** REQ-13-1: a guest user and a new session. */
  async startGuest(): Promise<IssuedTokens> {
    const now = this.clock();
    return this.openSession(await this.users.createGuest(now), now);
  }

  /**
   * REQ-13-2, REQ-13-3: verifies the Google ID token, creates, reuses or upgrades the
   * user, moves a guest caller's data (planGuestMerge), ends the guest's
   * sessions and opens a new session. `caller` comes from an optional Bearer
   * access token.
   */
  async signInWithGoogle(
    idToken: string,
    caller: AuthPrincipal | null,
  ): Promise<IssuedTokens> {
    const identity = await this.google.verify(idToken);
    if (identity === null) {
      throw authError('GOOGLE_TOKEN_INVALID');
    }
    const check = checkGoogleIdentity(identity);
    if (!check.ok) {
      throw authError(check.code);
    }
    // The role comes from the database, not the token: a guest upgraded a
    // moment ago may still hold an access token that says `guest`.
    const callerUser =
      caller === null
        ? null
        : await this.requireUser(caller.userId, 'AUTH_TOKEN_INVALID');
    const now = this.clock();
    const linked = await this.users.findByGoogleSub(identity.sub);
    const plan = planGuestMerge(
      callerUser === null
        ? null
        : { userId: callerUser.id, role: callerUser.role },
      linked?.id ?? null,
    );
    const user = await this.applyMerge(plan, linked, identity, now);
    return this.openSession(user, now);
  }

  /** REQ-13-5: rotates the refresh token (evaluateRefresh) or throws REFRESH_TOKEN_INVALID. */
  async refresh(refreshToken: string | undefined): Promise<IssuedTokens> {
    const parsed = parseToken(refreshToken);
    if (parsed === null) {
      throw authError('REFRESH_TOKEN_INVALID');
    }
    const now = this.clock();
    const session = await this.sessions.findById(parsed.sessionId);
    const decision = evaluateRefresh(
      session ?? undefined,
      this.tokens.hashRefreshSecret(parsed.secret),
      now,
    );
    if (decision.kind === 'reuse') {
      await this.sessions.revoke(parsed.sessionId, now);
    }
    if (decision.kind !== 'rotate' || session === null) {
      throw authError('REFRESH_TOKEN_INVALID');
    }
    const user = await this.requireUser(
      session.userId,
      'REFRESH_TOKEN_INVALID',
    );
    const secret = this.tokens.newRefreshSecret();
    const expiresAt = refreshTokenExpiry(now, this.config.refreshTokenTtlDays);
    const rotated = await this.sessions.rotate(
      session.id,
      this.tokens.hashRefreshSecret(secret),
      expiresAt,
      now,
      session.refreshTokenHash,
    );
    if (!rotated) {
      // Another refresh with the same token won the compare-and-set: reuse.
      await this.sessions.revoke(session.id, now);
      throw authError('REFRESH_TOKEN_INVALID');
    }
    return this.issue(user, session.id, secret, expiresAt);
  }

  /** REQ-13-6: ends the token's session; never fails, also for unknown tokens. */
  async logout(refreshToken: string | undefined): Promise<void> {
    const parsed = parseToken(refreshToken);
    if (parsed !== null) {
      await this.sessions.revoke(parsed.sessionId, this.clock());
    }
  }

  /** REQ-13-4: the caller's profile; AUTH_TOKEN_INVALID when the user no longer exists. */
  async getProfile(principal: AuthPrincipal): Promise<UserProfile> {
    return toProfile(
      await this.requireUser(principal.userId, 'AUTH_TOKEN_INVALID'),
    );
  }

  /** REQ-13-2, REQ-13-3: carries out the merge plan and returns the signed-in user. */
  private async applyMerge(
    plan: GuestMergePlan,
    linked: UserRecord | null,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    switch (plan.kind) {
      // Each merge is one transaction in the repository: if it fails, the
      // guest keeps its data and its sessions.
      case 'upgrade':
        return this.users.upgradeGuest(plan.guestId, identity, now);
      case 'transfer':
        return this.users.mergeGuestInto(
          plan.guestId,
          plan.userId,
          this.transfers,
          identity,
          now,
        );
      default:
        return linked === null
          ? this.users.createFromGoogle(identity, now)
          : this.users.linkGoogleProfile(linked.id, identity, now);
    }
  }

  private async requireUser(
    id: string,
    code: AuthErrorCode,
  ): Promise<UserRecord> {
    const user = await this.users.findById(id);
    if (user === null) {
      throw authError(code);
    }
    return user;
  }

  private async openSession(
    user: UserRecord,
    now: Date,
  ): Promise<IssuedTokens> {
    const secret = this.tokens.newRefreshSecret();
    const expiresAt = refreshTokenExpiry(now, this.config.refreshTokenTtlDays);
    const session = await this.sessions.create({
      userId: user.id,
      refreshTokenHash: this.tokens.hashRefreshSecret(secret),
      expiresAt,
      now,
    });
    return this.issue(user, session.id, secret, expiresAt);
  }

  private async issue(
    user: UserRecord,
    sessionId: string,
    secret: string,
    expiresAt: Date,
  ): Promise<IssuedTokens> {
    return {
      accessToken: await this.tokens.signAccessToken({
        userId: user.id,
        role: user.role,
        sessionId,
      }),
      accessTokenExpiresIn: this.config.accessTokenTtlSeconds,
      refreshToken: formatRefreshToken(sessionId, secret),
      refreshTokenExpiresAt: expiresAt,
      user: toProfile(user),
    };
  }
}
