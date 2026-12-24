import { randomUUID } from 'node:crypto';
import type { DbExecutor } from '@travel/db';
import type {
  NewTrip,
  TripChanges,
  TripRecord,
  TripRepository,
} from './trip.repository.interface';

/** The most recently created first; trips of one instant by id ascending. */
const byNewestThenId = (a: TripRecord, b: TripRecord): number => {
  const newerFirst = b.createdAt.getTime() - a.createdAt.getTime();
  if (newerFirst !== 0) return newerFirst;
  return a.id < b.id ? -1 : 1;
};

/** TripRepository kept in memory, for service tests (CI has no database). */
export class InMemoryTripRepository implements TripRepository {
  readonly trips = new Map<string, TripRecord>();

  create(trip: NewTrip, now: Date): Promise<TripRecord> {
    const created: TripRecord = {
      ...trip,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.trips.set(created.id, created);
    return Promise.resolve(created);
  }

  findById(id: string): Promise<TripRecord | null> {
    return Promise.resolve(this.trips.get(id) ?? null);
  }

  listByOwner(ownerId: string): Promise<TripRecord[]> {
    const owned = [...this.trips.values()].filter(
      (trip) => trip.ownerId === ownerId,
    );
    return Promise.resolve(owned.sort(byNewestThenId));
  }

  update(
    id: string,
    changes: TripChanges,
    now: Date,
  ): Promise<TripRecord | null> {
    const trip = this.trips.get(id);
    if (trip === undefined) return Promise.resolve(null);
    const updated: TripRecord = {
      ...trip,
      name: changes.name ?? trip.name,
      dayCount: changes.dayCount ?? trip.dayCount,
      // null clears the date; only an absent field keeps it.
      startDate:
        changes.startDate === undefined ? trip.startDate : changes.startDate,
      updatedAt: now,
    };
    this.trips.set(id, updated);
    return Promise.resolve(updated);
  }

  delete(id: string): Promise<boolean> {
    return Promise.resolve(this.trips.delete(id));
  }

  transferOwner(
    fromOwnerId: string,
    toOwnerId: string,
    tx: DbExecutor | null,
  ): Promise<void> {
    void tx;
    for (const trip of this.trips.values()) {
      if (trip.ownerId === fromOwnerId) {
        this.trips.set(trip.id, { ...trip, ownerId: toOwnerId });
      }
    }
    return Promise.resolve();
  }
}
