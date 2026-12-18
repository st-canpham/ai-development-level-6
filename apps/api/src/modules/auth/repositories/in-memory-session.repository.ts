import { randomUUID } from 'node:crypto';
import type {
  NewSession,
  SessionRecord,
  SessionRepository,
} from './session.repository.interface';

/** SessionRepository kept in memory, for service and e2e tests. */
export class InMemorySessionRepository implements SessionRepository {
  readonly sessions = new Map<string, SessionRecord>();

  create({
    userId,
    refreshTokenHash,
    expiresAt,
    now,
  }: NewSession): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: randomUUID(),
      userId,
      refreshTokenHash,
      expiresAt,
      revokedAt: null,
      createdAt: now,
      lastUsedAt: now,
    };
    this.sessions.set(session.id, session);
    return Promise.resolve(session);
  }

  findById(id: string): Promise<SessionRecord | null> {
    return Promise.resolve(this.sessions.get(id) ?? null);
  }

  rotate(
    id: string,
    refreshTokenHash: string,
    expiresAt: Date,
    now: Date,
    expectedHash: string,
  ): Promise<boolean> {
    const session = this.sessions.get(id);
    if (
      session === undefined ||
      session.revokedAt !== null ||
      session.refreshTokenHash !== expectedHash
    ) {
      return Promise.resolve(false);
    }
    this.sessions.set(id, {
      ...session,
      refreshTokenHash,
      expiresAt,
      lastUsedAt: now,
    });
    return Promise.resolve(true);
  }

  revoke(id: string, now: Date): Promise<void> {
    this.revokeWhere((session) => session.id === id, now);
    return Promise.resolve();
  }

  revokeAllForUser(userId: string, now: Date): Promise<void> {
    this.revokeWhere((session) => session.userId === userId, now);
    return Promise.resolve();
  }

  /** Drops every session of a deleted user (the FK cascade of the real table). */
  deleteAllForUser(userId: string): void {
    for (const session of [...this.sessions.values()]) {
      if (session.userId === userId) {
        this.sessions.delete(session.id);
      }
    }
  }

  private revokeWhere(
    matches: (session: SessionRecord) => boolean,
    now: Date,
  ): void {
    for (const session of this.sessions.values()) {
      if (matches(session) && session.revokedAt === null) {
        this.sessions.set(session.id, { ...session, revokedAt: now });
      }
    }
  }
}
