import { notImplemented } from '../../../common/not-implemented';
import type {
  NewSession,
  SessionRecord,
  SessionRepository,
} from './session.repository.interface';

/** SessionRepository kept in memory, for service and e2e tests. */
export class InMemorySessionRepository implements SessionRepository {
  readonly sessions = new Map<string, SessionRecord>();

  create(session: NewSession): Promise<SessionRecord> {
    return Promise.resolve(notImplemented(session));
  }

  findById(id: string): Promise<SessionRecord | null> {
    return Promise.resolve(notImplemented(id));
  }

  rotate(
    id: string,
    refreshTokenHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<void> {
    return Promise.resolve(
      notImplemented(id, refreshTokenHash, expiresAt, now),
    );
  }

  revoke(id: string, now: Date): Promise<void> {
    return Promise.resolve(notImplemented(id, now));
  }

  revokeAllForUser(userId: string, now: Date): Promise<void> {
    return Promise.resolve(notImplemented(userId, now));
  }

  /** Drops every session of a deleted user (the FK cascade of the real table). */
  deleteAllForUser(userId: string): void {
    notImplemented(userId);
  }
}
