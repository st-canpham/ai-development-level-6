import type {
  GoogleIdentity,
  GuestMergePlan,
  IdentityCheck,
  OwnershipCheck,
  Principal,
} from './auth.types';

/** REQ-13-2: only a Google account with a verified email may sign in. */
export const checkGoogleIdentity = (identity: GoogleIdentity): IdentityCheck =>
  identity.emailVerified
    ? { ok: true }
    : { ok: false, code: 'GOOGLE_EMAIL_NOT_VERIFIED' };

/**
 * REQ-13-3: what happens to the caller's data when it signs in with Google.
 * `caller` is the principal of the access token sent with the request (null when
 * none); `linkedUserId` is the user already linked to the Google account (null
 * when none).
 */
export const planGuestMerge = (
  caller: Principal | null,
  linkedUserId: string | null,
): GuestMergePlan => {
  if (caller?.role !== 'guest') {
    return { kind: 'none' };
  }
  if (linkedUserId === null) {
    return { kind: 'upgrade', guestId: caller.userId };
  }
  return { kind: 'transfer', guestId: caller.userId, userId: linkedUserId };
};

/**
 * REQ-13-7: a resource is reachable only by its owner. A missing resource
 * (`ownerId` undefined) and another user's resource give the same answer, so
 * the API never reveals that an id exists.
 */
export const checkOwnership = (
  ownerId: string | undefined,
  principal: Principal,
): OwnershipCheck =>
  ownerId === principal.userId
    ? { ok: true }
    : { ok: false, code: 'RESOURCE_NOT_FOUND' };
