import type { GoogleIdentity } from '@travel/core';
import { notImplemented } from '../../../common/not-implemented';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';
import type { UserRecord, UserRepository } from './user.repository.interface';

/**
 * UserRepository kept in memory, for service and e2e tests (CI has no
 * database). `onDelete` lets the session store drop a deleted user's sessions,
 * like the `on delete cascade` foreign key.
 */
export class InMemoryUserRepository implements UserRepository {
  readonly users = new Map<string, UserRecord>();

  constructor(
    private readonly onDelete: (userId: string) => void = () => undefined,
  ) {}

  createGuest(now: Date): Promise<UserRecord> {
    return Promise.resolve(notImplemented(now, this.onDelete));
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
