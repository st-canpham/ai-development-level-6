import { Module } from '@nestjs/common';
import type { DbConnection } from '@travel/db';
import { DB_CONNECTION } from '../../providers/db/db.module';
import { DrizzleTripRepository } from './repositories/drizzle-trip.repository';
import { TRIP_REPOSITORY } from './repositories/trip.repository.interface';
import { TripsTransfer } from './trips.transfer';

/**
 * Trip storage and its guest transfer. It imports no auth code, so AuthModule
 * (which runs the transfer) and TripsModule (which needs AuthModule for the
 * guard) both import it without a cycle and share one repository.
 */
@Module({
  providers: [
    {
      provide: TRIP_REPOSITORY,
      inject: [DB_CONNECTION],
      useFactory: (connection: DbConnection) =>
        new DrizzleTripRepository(connection.db),
    },
    TripsTransfer,
  ],
  exports: [TRIP_REPOSITORY, TripsTransfer],
})
export class TripsDataModule {}
