import { sessions, type Database } from '@travel/db';
import { and, eq, isNull } from 'drizzle-orm';
import { onlyRow } from './drizzle-rows';
import type {
  NewSession,
  SessionRecord,
  SessionRepository,
} from './session.repository.interface';

/** SessionRepository on PostgreSQL (`sessions` table of @travel/db). */
export class DrizzleSessionRepository implements SessionRepository {
  constructor(private readonly db: Database) {}

  async create({
    userId,
    refreshTokenHash,
    expiresAt,
    now,
  }: NewSession): Promise<SessionRecord> {
    return onlyRow(
      await this.db
        .insert(sessions)
        .values({
          userId,
          refreshTokenHash,
          expiresAt,
          createdAt: now,
          lastUsedAt: now,
        })
        .returning(),
    );
  }

  async findById(id: string): Promise<SessionRecord | null> {
    const [row] = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.id, id));
    return row ?? null;
  }

  async rotate(
    id: string,
    refreshTokenHash: string,
    expiresAt: Date,
    now: Date,
    expectedHash: string,
  ): Promise<boolean> {
    const rotated = await this.db
      .update(sessions)
      .set({ refreshTokenHash, expiresAt, lastUsedAt: now })
      .where(
        and(
          eq(sessions.id, id),
          eq(sessions.refreshTokenHash, expectedHash),
          isNull(sessions.revokedAt),
        ),
      )
      .returning({ id: sessions.id });
    return rotated.length > 0;
  }

  async revoke(id: string, now: Date): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.id, id), isNull(sessions.revokedAt)));
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }
}
