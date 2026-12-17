import type { Database } from '@travel/db';
import { notImplemented } from '../../../common/not-implemented';
import type {
  NewSession,
  SessionRecord,
  SessionRepository,
} from './session.repository.interface';

/** SessionRepository on PostgreSQL (`sessions` table of @travel/db). */
export class DrizzleSessionRepository implements SessionRepository {
  constructor(private readonly db: Database) {}

  create(session: NewSession): Promise<SessionRecord> {
    return Promise.resolve(notImplemented(session, this.db));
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
}
