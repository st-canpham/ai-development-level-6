export interface SessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  lastUsedAt: Date;
}

export interface NewSession {
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  now: Date;
}

export interface SessionRepository {
  /** Stores a session; its generated `id` is the first part of the refresh token. */
  create(session: NewSession): Promise<SessionRecord>;
  findById(id: string): Promise<SessionRecord | null>;
  /**
   * Replaces the stored hash and expiry after a refresh, only while the
   * session is active and still holds `expectedHash` (compare-and-set).
   * Answers whether the session was rotated.
   */
  rotate(
    id: string,
    refreshTokenHash: string,
    expiresAt: Date,
    now: Date,
    expectedHash: string,
  ): Promise<boolean>;
  /** Ends one session; no effect when it is unknown or already ended. */
  revoke(id: string, now: Date): Promise<void>;
  /** Ends every active session of a user. */
  revokeAllForUser(userId: string, now: Date): Promise<void>;
}

export const SESSION_REPOSITORY = Symbol('SESSION_REPOSITORY');
