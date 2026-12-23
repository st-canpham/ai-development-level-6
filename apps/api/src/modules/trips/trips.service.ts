import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '@travel/core';
import type { CreateTripRequest, Trip, TripListResponse } from '@travel/shared';
import { CLOCK, type Clock } from '../../providers/clock/clock.interface';
import {
  MAP_PROVIDER,
  type MapProvider,
} from '../../providers/map/map-provider.interface';
import {
  TRIP_REPOSITORY,
  type TripRepository,
} from './repositories/trip.repository.interface';

/**
 * Trip use cases (OpenSpec change add-trips). A trip is visible to its owner
 * only: a missing trip, another person's trip and a `tripId` that is not a
 * UUID all answer `404 RESOURCE_NOT_FOUND` through `assertOwned` (REQ-13-7).
 */
@Injectable()
export class TripsService {
  constructor(
    @Inject(TRIP_REPOSITORY) private readonly trips: TripRepository,
    @Inject(MAP_PROVIDER) private readonly map: MapProvider,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * REQ-46-1: looks `body.destinationPlaceId` up through the map provider and
   * stores a trip owned by `principal` with the provider's name, address and
   * location; the name defaults to the destination's name. `404
   * PLACE_NOT_FOUND` when the provider does not know the place, `502
   * MAP_PROVIDER_UNAVAILABLE` for a MapProviderError; no trip is stored then.
   */
  create(principal: Principal, body: CreateTripRequest): Promise<Trip> {
    void principal;
    void body;
    throw new Error('not implemented');
  }

  /** REQ-46-3: the trips `principal` owns, the most recently created first. */
  list(principal: Principal): Promise<TripListResponse> {
    void principal;
    throw new Error('not implemented');
  }

  /**
   * REQ-46-3: the trip `tripId` when `principal` owns it. `tripId` is the raw
   * path text; `404 RESOURCE_NOT_FOUND` when it is not a UUID, names no trip
   * or names another person's trip.
   */
  get(principal: Principal, tripId: string): Promise<Trip> {
    void principal;
    void tripId;
    throw new Error('not implemented');
  }

  /**
   * REQ-46-4: changes the fields present in `body` (`name`, `dayCount`,
   * `startDate`) and nothing else. `body` is the raw request body: ownership is
   * checked first (`404 RESOURCE_NOT_FOUND`), then the body against
   * UpdateTripRequestSchema (`400`, REQ-46-2). Never calls the map provider.
   */
  update(principal: Principal, tripId: string, body: unknown): Promise<Trip> {
    void principal;
    void tripId;
    void body;
    throw new Error('not implemented');
  }

  /**
   * REQ-46-5: deletes the trip `tripId` when `principal` owns it; `404
   * RESOURCE_NOT_FOUND` otherwise (a second delete included).
   */
  remove(principal: Principal, tripId: string): Promise<void> {
    void principal;
    void tripId;
    throw new Error('not implemented');
  }
}
