import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '@travel/core';
import {
  TRIP_NAME_MAX_LENGTH,
  TripIdParamSchema,
  UpdateTripRequestSchema,
  type CreateTripRequest,
  type Trip,
  type TripListResponse,
} from '@travel/shared';
import { ZodValidationException } from 'nestjs-zod';
import { CLOCK, type Clock } from '../../providers/clock/clock.interface';
import {
  MAP_PROVIDER,
  MapProviderError,
  type MapProvider,
} from '../../providers/map/map-provider.interface';
import { assertOwned } from '../auth/ownership';
import { placeError } from '../places/place-errors';
import {
  TRIP_REPOSITORY,
  type TripRecord,
  type TripRepository,
} from './repositories/trip.repository.interface';

/** The trip of a response: no owner and no place reference. */
const toTrip = (record: TripRecord): Trip => ({
  id: record.id,
  name: record.name,
  destination: {
    name: record.destinationName,
    address: record.destinationAddress,
    location: { lat: record.destinationLat, lng: record.destinationLng },
  },
  dayCount: record.dayCount,
  startDate: record.startDate,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

/**
 * A failed provider call becomes `502 MAP_PROVIDER_UNAVAILABLE`; any other
 * error is a bug and is rethrown as it is.
 */
const unavailableWhenProviderFails = (error: unknown): never => {
  if (error instanceof MapProviderError) {
    throw placeError('MAP_PROVIDER_UNAVAILABLE');
  }
  throw error;
};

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
   * location; the name defaults to the first 100 characters of the
   * destination's name, so it fits the limit of REQ-46-2. `404
   * PLACE_NOT_FOUND` when the provider does not know the place, `502
   * MAP_PROVIDER_UNAVAILABLE` for a MapProviderError; no trip is stored then.
   */
  async create(principal: Principal, body: CreateTripRequest): Promise<Trip> {
    const place = await this.map
      .getPlace(body.destinationPlaceId)
      .catch(unavailableWhenProviderFails);
    if (place === null) throw placeError('PLACE_NOT_FOUND');
    const created = await this.trips.create(
      {
        ownerId: principal.userId,
        name: body.name ?? place.name.slice(0, TRIP_NAME_MAX_LENGTH),
        destinationName: place.name,
        destinationAddress: place.address,
        destinationLat: place.location.lat,
        destinationLng: place.location.lng,
        destinationRefId: place.placeId,
        dayCount: body.dayCount,
        startDate: body.startDate ?? null,
      },
      this.clock(),
    );
    return toTrip(created);
  }

  /** REQ-46-3: the trips `principal` owns, the most recently created first. */
  async list(principal: Principal): Promise<TripListResponse> {
    const owned = await this.trips.listByOwner(principal.userId);
    return { trips: owned.map(toTrip) };
  }

  /**
   * REQ-46-3: the trip `tripId` when `principal` owns it. `tripId` is the raw
   * path text; `404 RESOURCE_NOT_FOUND` when it is not a UUID, names no trip
   * or names another person's trip.
   */
  async get(principal: Principal, tripId: string): Promise<Trip> {
    return toTrip(await this.findOwned(principal, tripId));
  }

  /**
   * REQ-46-4: changes the fields present in `body` (`name`, `dayCount`,
   * `startDate`) and nothing else. `body` is the raw request body: ownership is
   * checked first (`404 RESOURCE_NOT_FOUND`), then the body against
   * UpdateTripRequestSchema (`400`, REQ-46-2). Never calls the map provider.
   */
  async update(
    principal: Principal,
    tripId: string,
    body: unknown,
  ): Promise<Trip> {
    const owned = await this.findOwned(principal, tripId);
    const parsed = UpdateTripRequestSchema.safeParse(body);
    if (!parsed.success) throw new ZodValidationException(parsed.error);
    const updated = await this.trips.update(
      owned.id,
      parsed.data,
      this.clock(),
    );
    // null: the trip was deleted between the two calls.
    return toTrip(assertOwned(updated, principal));
  }

  /**
   * REQ-46-5: deletes the trip `tripId` when `principal` owns it; `404
   * RESOURCE_NOT_FOUND` otherwise (a second delete included).
   */
  async remove(principal: Principal, tripId: string): Promise<void> {
    const owned = await this.findOwned(principal, tripId);
    await this.trips.delete(owned.id);
  }

  /**
   * The trip `tripId` of `principal`, or `404 RESOURCE_NOT_FOUND`. A `tripId`
   * that is not a UUID names no trip and is never handed to the repository
   * (PostgreSQL refuses to compare it with a uuid column).
   */
  private async findOwned(
    principal: Principal,
    tripId: string,
  ): Promise<TripRecord> {
    const isTripId = TripIdParamSchema.safeParse({ tripId }).success;
    const found = isTripId ? await this.trips.findById(tripId) : null;
    return assertOwned(found, principal);
  }
}
