import type { GoogleIdentity } from '@travel/core';
import { sessions, users, type Database, type DbExecutor } from '@travel/db';
import type { UserRole } from '@travel/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { onlyRow } from './drizzle-rows';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';
import type { UserRecord, UserRepository } from './user.repository.interface';

const googleProfile = (identity: GoogleIdentity) => ({
  googleSub: identity.sub,
  email: identity.email,
  displayName: identity.name,
  avatarUrl: identity.picture,
});

/** Links `identity` to user `id` with `db` (the database or a transaction). */
const setGoogleProfile = async (
  db: DbExecutor,
  id: string,
  identity: GoogleIdentity,
  now: Date,
): Promise<UserRecord> =>
  onlyRow(
    await db
      .update(users)
      .set({
        // An admin stays admin; a guest (or user) becomes `user`.
        role: sql<UserRole>`case when ${users.role} = 'admin' then ${users.role} else 'user' end`,
        ...googleProfile(identity),
        updatedAt: now,
      })
      .where(eq(users.id, id))
      .returning(),
  );

/** UserRepository on PostgreSQL (`users` table of @travel/db). */
export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  async createGuest(now: Date): Promise<UserRecord> {
    return onlyRow(
      await this.db
        .insert(users)
        .values({ role: 'guest', createdAt: now, updatedAt: now })
        .returning(),
    );
  }

  async createFromGoogle(
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    return onlyRow(
      await this.db
        .insert(users)
        .values({
          role: 'user',
          ...googleProfile(identity),
          createdAt: now,
          updatedAt: now,
        })
        .returning(),
    );
  }

  async findById(id: string): Promise<UserRecord | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row ?? null;
  }

  async findByGoogleSub(sub: string): Promise<UserRecord | null> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.googleSub, sub));
    return row ?? null;
  }

  linkGoogleProfile(
    id: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    return setGoogleProfile(this.db, id, identity, now);
  }

  upgradeGuest(
    guestId: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    return this.db.transaction(async (tx) => {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(and(eq(sessions.userId, guestId), isNull(sessions.revokedAt)));
      return setGoogleProfile(tx, guestId, identity, now);
    });
  }

  mergeGuestInto(
    guestId: string,
    userId: string,
    transfers: readonly OwnedResourceTransfer[],
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    return this.db.transaction(async (tx) => {
      for (const transfer of transfers) {
        await transfer.transfer(guestId, userId, tx);
      }
      // Its sessions go with it (`on delete cascade`).
      await tx.delete(users).where(eq(users.id, guestId));
      return setGoogleProfile(tx, userId, identity, now);
    });
  }
}
