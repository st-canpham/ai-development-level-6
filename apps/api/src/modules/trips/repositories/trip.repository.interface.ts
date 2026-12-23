import type { DbExecutor } from '@travel/db';

/** A stored trip: one row of the `trips` table of @travel/db. */
export interface TripRecord {
  id: string;
  ownerId: string;
  /** The name the person gave the trip, or null while it has none. */
  name: string | null;
  /**
   * The map provider's lookup reference of the destination (VietMap `ref_id`):
   * the only data of the map provider that is stored.
   */
  destinationRefId: string;
  dayCount: number;
  /** `YYYY-MM-DD`, or null while no date is chosen. */
  startDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What `create` stores; the id is made by the repository. */
export type NewTrip = Omit<TripRecord, 'id' | 'createdAt' | 'updatedAt'>;

/** The fields `update` may change; an absent field keeps its value. */
export interface TripChanges {
  name?: string;
  dayCount?: number;
  /** null clears the start date. */
  startDate?: string | null;
}

export interface TripRepository {
  /** A new trip with `createdAt` and `updatedAt` equal to `now`. */
  create(trip: NewTrip, now: Date): Promise<TripRecord>;
  /** The trip with that id whoever owns it, or null. `id` is a UUID. */
  findById(id: string): Promise<TripRecord | null>;
  /** Every trip of `ownerId`, the most recently created first, then by id. */
  listByOwner(ownerId: string): Promise<TripRecord[]>;
  /**
   * Sets the fields present in `changes` and `updatedAt` to `now`; returns the
   * changed trip, or null when no trip has that id.
   */
  update(
    id: string,
    changes: TripChanges,
    now: Date,
  ): Promise<TripRecord | null>;
  /** Deletes the trip; true when a trip was deleted, false when none had that id. */
  delete(id: string): Promise<boolean>;
  /**
   * REQ-46-7: every trip of `fromOwnerId` becomes owned by `toOwnerId`, with
   * no other field changed. `tx` is the guest merge transaction (null for the
   * in-memory repository).
   */
  transferOwner(
    fromOwnerId: string,
    toOwnerId: string,
    tx: DbExecutor | null,
  ): Promise<void>;
}

export const TRIP_REPOSITORY = Symbol('TRIP_REPOSITORY');
