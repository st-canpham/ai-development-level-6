import type {
  GoogleIdentity,
  GuestMergePlan,
  IdentityCheck,
  OwnershipCheck,
  Principal,
} from './auth.types';

// Stub (L6 commit order): replaced by the implementation commit.
const notImplemented = (...args: unknown[]): never => {
  throw new Error('not implemented', { cause: args });
};

/** PBI-2: only a Google account with a verified email may sign in. */
export const checkGoogleIdentity = (identity: GoogleIdentity): IdentityCheck =>
  notImplemented(identity);

/**
 * PBI-3: what happens to the caller's data when it signs in with Google.
 * `caller` is the principal of the access token sent with the request (null when
 * none); `linkedUserId` is the user already linked to the Google account (null
 * when none).
 */
export const planGuestMerge = (
  caller: Principal | null,
  linkedUserId: string | null,
): GuestMergePlan => notImplemented(caller, linkedUserId);

/**
 * PBI-7: a resource is reachable only by its owner. A missing resource
 * (`ownerId` undefined) and another user's resource give the same answer, so
 * the API never reveals that an id exists.
 */
export const checkOwnership = (
  ownerId: string | undefined,
  principal: Principal,
): OwnershipCheck => notImplemented(ownerId, principal);
