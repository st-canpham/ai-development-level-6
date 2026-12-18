import { checkOwnership, type Principal } from '@travel/core';
import { authError } from './auth-errors';

/**
 * REQ-13-7: returns `resource` when `principal` owns it; throws
 * `authError('RESOURCE_NOT_FOUND')` (404) when it is missing or owned by
 * someone else. Services call it right after loading a row by id.
 */
export const assertOwned = <T extends { ownerId: string }>(
  resource: T | null | undefined,
  principal: Principal,
): T => {
  const check = checkOwnership(resource?.ownerId, principal);
  if (check.ok && resource) {
    return resource;
  }
  throw authError('RESOURCE_NOT_FOUND');
};
