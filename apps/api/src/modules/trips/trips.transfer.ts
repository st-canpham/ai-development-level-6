import { Inject, Injectable } from '@nestjs/common';
import type { DbExecutor } from '@travel/db';
import type { OwnedResourceTransfer } from '../auth/repositories/owned-resource-transfer.interface';
import {
  TRIP_REPOSITORY,
  type TripRepository,
} from './repositories/trip.repository.interface';

/**
 * REQ-46-7: moves the trips of a guest to the user it signs in as, inside the
 * guest merge transaction (REQ-13-3). Registered in OWNED_RESOURCE_TRANSFERS
 * by AuthModule.
 */
@Injectable()
export class TripsTransfer implements OwnedResourceTransfer {
  readonly name = 'trips';

  constructor(
    @Inject(TRIP_REPOSITORY) private readonly trips: TripRepository,
  ) {}

  transfer(
    fromUserId: string,
    toUserId: string,
    tx: DbExecutor | null,
  ): Promise<void> {
    void fromUserId;
    void toUserId;
    void tx;
    throw new Error('not implemented');
  }
}
