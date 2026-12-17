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
   * In one transaction: runs every transfer from `guestId` to `userId`, then
   * deletes the guest (its sessions go with it).
   */
  mergeGuestInto(
    guestId: string,
    userId: string,
    transfers: readonly OwnedResourceTransfer[],
  ): Promise<void>;
}

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
