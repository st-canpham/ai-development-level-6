import type { DbExecutor } from '@travel/db';

/**
 * Moves one kind of owned row (trips from #46, ...) from a guest to the user
 * it signs in as, inside the merge transaction `tx`, typically
 * `UPDATE <table> SET owner_id = toUserId WHERE owner_id = fromUserId`.
 * In-memory repositories pass `tx` as null.
 */
export interface OwnedResourceTransfer {
  readonly name: string;
  transfer(
    fromUserId: string,
    toUserId: string,
    tx: DbExecutor | null,
  ): Promise<void>;
}

/** Every registered transfer; AuthModule lists them (trips since #46). */
export const OWNED_RESOURCE_TRANSFERS = Symbol('OWNED_RESOURCE_TRANSFERS');
