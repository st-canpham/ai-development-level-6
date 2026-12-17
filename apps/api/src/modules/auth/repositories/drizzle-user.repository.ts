import type { GoogleIdentity } from '@travel/core';
import { users, type Database } from '@travel/db';
import type { UserRole } from '@travel/shared';
import { eq, sql } from 'drizzle-orm';
import { onlyRow } from './drizzle-rows';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';
import type { UserRecord, UserRepository } from './user.repository.interface';

const googleProfile = (identity: GoogleIdentity) => ({
  googleSub: identity.sub,
  email: identity.email,
  displayName: identity.name,
  avatarUrl: identity.picture,
});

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

  async linkGoogleProfile(
    id: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    return onlyRow(
      await this.db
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
  }

  upgradeGuest(
    guestId: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    void guestId;
    void identity;
    void now;
    throw new Error('not implemented');
  }

  mergeGuestInto(
    guestId: string,
    userId: string,
    transfers: readonly OwnedResourceTransfer[],
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    void guestId;
    void userId;
    void transfers;
    void identity;
    void now;
    throw new Error('not implemented');
  }
}
