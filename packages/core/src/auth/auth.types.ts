import type { UserRole } from '@travel/shared';

/** Who is calling: taken from a verified access token. */
export interface Principal {
  userId: string;
  role: UserRole;
}

/** What a verified Google ID token says about the person signing in. */
export interface GoogleIdentity {
  /** Google account ID (`sub`), stable even when the email changes. */
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

/** The parts of a stored session that decide whether a refresh is allowed. */
export interface SessionState {
  /** sha256 of the latest refresh secret of the session. */
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

/** A refresh token is `<sessionId>.<secret>`; only a hash of the secret is stored. */
export interface ParsedRefreshToken {
  sessionId: string;
  secret: string;
}

/**
 * Outcome of presenting a refresh token:
 * - `rotate`: valid, issue a new pair and replace the stored hash;
 * - `reuse`: an older, already rotated secret was presented, so end the session;
 * - `reject`: unknown, ended or expired session.
 */
export type RefreshDecision =
  | { kind: 'rotate' }
  | { kind: 'reuse' }
  | { kind: 'reject'; reason: 'not_found' | 'revoked' | 'expired' };

/**
 * What `POST /auth/google` does with the caller's guest data:
 * - `none`: the caller is not a guest (no token, or a signed-in user);
 * - `upgrade`: no user is linked to the Google account, so the guest row becomes that user;
 * - `transfer`: the Google account already has user `userId`, so the guest's data moves there.
 */
export type GuestMergePlan =
  | { kind: 'none' }
  | { kind: 'upgrade'; guestId: string }
  | { kind: 'transfer'; guestId: string; userId: string };

export type IdentityCheck =
  { ok: true } | { ok: false; code: 'GOOGLE_EMAIL_NOT_VERIFIED' };

export type OwnershipCheck =
  { ok: true } | { ok: false; code: 'RESOURCE_NOT_FOUND' };
