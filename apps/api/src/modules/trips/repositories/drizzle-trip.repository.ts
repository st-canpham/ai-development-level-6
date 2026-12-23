import type { Database, DbExecutor } from '@travel/db';
import type {
  NewTrip,
  TripChanges,
  TripRecord,
  TripRepository,
} from './trip.repository.interface';

/** TripRepository on PostgreSQL (`trips` table of @travel/db). */
export class DrizzleTripRepository implements TripRepository {
  constructor(private readonly db: Database) {}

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

  /** Runs on `tx` when given (the guest merge transaction), else on the database. */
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
