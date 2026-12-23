import type { DbExecutor } from '@travel/db';
import type {
  NewTrip,
  TripChanges,
  TripRecord,
  TripRepository,
} from './trip.repository.interface';

/** TripRepository kept in memory, for service tests (CI has no database). */
export class InMemoryTripRepository implements TripRepository {
  readonly trips = new Map<string, TripRecord>();

  create(trip: NewTrip, now: Date): Promise<TripRecord> {
    void trip;
    void now;
    throw new Error('not implemented');
  }

  findById(id: string): Promise<TripRecord | null> {
    void id;
    throw new Error('not implemented');
  }

  listByOwner(ownerId: string): Promise<TripRecord[]> {
    void ownerId;
    throw new Error('not implemented');
  }

  update(
    id: string,
    changes: TripChanges,
    now: Date,
  ): Promise<TripRecord | null> {
    void id;
    void changes;
    void now;
    throw new Error('not implemented');
  }

  delete(id: string): Promise<boolean> {
    void id;
    throw new Error('not implemented');
  }

  transferOwner(
    fromOwnerId: string,
    toOwnerId: string,
    tx: DbExecutor | null,
  ): Promise<void> {
    void fromOwnerId;
    void toOwnerId;
    void tx;
    throw new Error('not implemented');
  }
}
