import { randomUUID } from 'node:crypto';
import type { GoogleIdentity } from '@travel/core';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';
import type { UserRecord, UserRepository } from './user.repository.interface';

const googleProfile = (identity: GoogleIdentity) => ({
  googleSub: identity.sub,
  email: identity.email,
  displayName: identity.name,
  avatarUrl: identity.picture,
});

/**
 * UserRepository kept in memory, for service and e2e tests (CI has no
 * database). `onDelete` lets the session store drop a deleted user's sessions,
 * like the `on delete cascade` foreign key; `revokeSessions` revokes a user's
 * sessions inside `upgradeGuest`, which the real repository does in its
 * transaction.
 */
export class InMemoryUserRepository implements UserRepository {
  readonly users = new Map<string, UserRecord>();

  constructor(
    private readonly onDelete: (userId: string) => void,
    private readonly revokeSessions: (userId: string, now: Date) => void,
  ) {}

  createGuest(now: Date): Promise<UserRecord> {
    return this.insert({
      role: 'guest',
      googleSub: null,
      email: null,
      displayName: null,
      avatarUrl: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  createFromGoogle(identity: GoogleIdentity, now: Date): Promise<UserRecord> {
    return this.insert({
      role: 'user',
      ...googleProfile(identity),
      createdAt: now,
      updatedAt: now,
    });
  }

  findById(id: string): Promise<UserRecord | null> {
    return Promise.resolve(this.users.get(id) ?? null);
  }

  findByGoogleSub(sub: string): Promise<UserRecord | null> {
    const found = [...this.users.values()].find(
      (user) => user.googleSub === sub,
    );
    return Promise.resolve(found ?? null);
  }

  async linkGoogleProfile(
    id: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    const user = this.users.get(id);
    if (user === undefined) {
      throw new Error(`user ${id} not found`);
    }
    const updated: UserRecord = {
      ...user,
      role: user.role === 'admin' ? 'admin' : 'user',
      ...googleProfile(identity),
      updatedAt: now,
    };
    this.users.set(id, updated);
    return updated;
  }

  upgradeGuest(
    guestId: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord> {
    void guestId;
    void identity;
    void now;
    void this.revokeSessions;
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
    void this.onDelete;
    throw new Error('not implemented');
  }

  private insert(fields: Omit<UserRecord, 'id'>): Promise<UserRecord> {
    const user: UserRecord = { id: randomUUID(), ...fields };
    this.users.set(user.id, user);
    return Promise.resolve(user);
  }
}
