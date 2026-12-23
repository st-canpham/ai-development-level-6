import { trips, type Database, type DbExecutor } from '@travel/db';
import { asc, desc, eq } from 'drizzle-orm';
import { onlyRow } from '../../auth/repositories/drizzle-rows';
import type {
  NewTrip,
  TripChanges,
  TripRecord,
  TripRepository,
} from './trip.repository.interface';

/** TripRepository on PostgreSQL (`trips` table of @travel/db). */
export class DrizzleTripRepository implements TripRepository {
  constructor(private readonly db: Database) {}

  async create(trip: NewTrip, now: Date): Promise<TripRecord> {
    return onlyRow(
      await this.db
        .insert(trips)
        .values({ ...trip, createdAt: now, updatedAt: now })
        .returning(),
    );
  }

  async findById(id: string): Promise<TripRecord | null> {
    const [row] = await this.db.select().from(trips).where(eq(trips.id, id));
    return row ?? null;
  }

  listByOwner(ownerId: string): Promise<TripRecord[]> {
    return this.db
      .select()
      .from(trips)
      .where(eq(trips.ownerId, ownerId))
      .orderBy(desc(trips.createdAt), asc(trips.id));
  }

  async update(
    id: string,
    changes: TripChanges,
    now: Date,
  ): Promise<TripRecord | null> {
    // Drizzle leaves a column out of SET when its value is undefined.
    const [row] = await this.db
      .update(trips)
      .set({
        name: changes.name,
        dayCount: changes.dayCount,
        startDate: changes.startDate,
        updatedAt: now,
      })
      .where(eq(trips.id, id))
      .returning();
    return row ?? null;
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(trips)
      .where(eq(trips.id, id))
      .returning({ id: trips.id });
    return deleted.length > 0;
  }

  /** Runs on `tx` when given (the guest merge transaction), else on the database. */
  async transferOwner(
    fromOwnerId: string,
    toOwnerId: string,
    tx: DbExecutor | null,
  ): Promise<void> {
    await (tx ?? this.db)
      .update(trips)
      .set({ ownerId: toOwnerId })
      .where(eq(trips.ownerId, fromOwnerId));
  }
}
