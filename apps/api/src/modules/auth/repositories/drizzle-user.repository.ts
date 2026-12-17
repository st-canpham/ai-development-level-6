import type { GoogleIdentity } from '@travel/core';
import type { Database } from '@travel/db';
import { notImplemented } from '../../../common/not-implemented';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';
import type { UserRecord, UserRepository } from './user.repository.interface';

/** UserRepository on PostgreSQL (`users` table of @travel/db). */
export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  createGuest(now: Date): Promise<UserRecord> {
    return Promise.resolve(notImplemented(now, this.db));
  }

  createFromGoogle(identity: GoogleIdentity, now: Date): Promise<UserRecord> {
    return Promise.resolve(notImplemented(identity, now));
  }

  findById(id: string): Promise<UserRecord | null> {
    return Promise.resolve(notImplemented(id));
  }

  findByGoogleSub(sub: string): Promise<UserRecord | null> {
    return Promise.resolve(notImplemented(sub));
  }

  linkGoogleProfile(
    id: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    return Promise.resolve(notImplemented(id, identity, now));
  }

  mergeGuestInto(
    guestId: string,
    userId: string,
    transfers: readonly OwnedResourceTransfer[],
  ): Promise<void> {
    return Promise.resolve(notImplemented(guestId, userId, transfers));
  }
}
