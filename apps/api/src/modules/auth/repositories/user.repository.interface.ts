import type { GoogleIdentity } from '@travel/core';
import type { UserRole } from '@travel/shared';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';

export interface UserRecord {
  id: string;
  role: UserRole;
  googleSub: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRepository {
  /** A new user with role `guest` and no Google account. */
  createGuest(now: Date): Promise<UserRecord>;
  /** A new user with role `user` linked to `identity.sub`. */
  createFromGoogle(identity: GoogleIdentity, now: Date): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
  findByGoogleSub(sub: string): Promise<UserRecord | null>;
  /**
   * Links `identity` to user `id` (Google ID, email, name, avatar), sets role
   * `user` unless it is `admin`, and returns the updated user. Used on every
   * sign-in (profile refresh) and to upgrade a guest.
   */
  linkGoogleProfile(
    id: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord>;
  /**
   * REQ-13-3 upgrade, in one transaction: links `identity` to the guest (role
   * `user`) and revokes every session of the guest. If a step fails (for
   * example `identity.sub` is already linked to another user), nothing changes.
   */
  upgradeGuest(
    guestId: string,
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord>;
  /**
   * REQ-13-3 transfer, in one transaction: runs every transfer from `guestId` to
   * `userId`, deletes the guest (its sessions go with it) and links `identity`
   * to `userId`. If a step fails, nothing changes.
   */
  mergeGuestInto(
    guestId: string,
    userId: string,
    transfers: readonly OwnedResourceTransfer[],
    identity: GoogleIdentity,
    now: Date,
  ): Promise<UserRecord>;
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
