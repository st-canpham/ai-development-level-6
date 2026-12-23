import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Principal } from '@travel/core';
import {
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
  type Place,
} from '../../providers/map/map-provider.interface';
import { assertOwned } from '../auth/ownership';
import { placeError } from '../places/place-errors';
import {
  TRIP_REPOSITORY,
  type TripRecord,
  type TripRepository,
} from './repositories/trip.repository.interface';

/**
 * The destination of a response: what the map provider returns for the place
 * now, without its place reference; null when the provider did not return it.
 */
const toDestination = (place: Place | null): Trip['destination'] =>
  place === null
    ? null
    : { name: place.name, address: place.address, location: place.location };

/**
 * The trip of a response: no owner and no place reference. `place` is the
 * destination as the map provider just returned it, never a stored value
 * (REQ-46-1, REQ-46-3).
 */
const toTrip = (record: TripRecord, place: Place | null): Trip => ({
  id: record.id,
  name: record.name,
  destination: toDestination(place),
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
 *
 * Of the map provider's data only the place reference of the destination is
 * stored. Every success answer reads the destination through `getPlace`, once
 * per trip, with no cache; only `create` requires the place to be found.
 */
@Injectable()
export class TripsService {
  private readonly logger = new Logger(TripsService.name);

  constructor(
    @Inject(TRIP_REPOSITORY) private readonly trips: TripRepository,
    @Inject(MAP_PROVIDER) private readonly map: MapProvider,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * REQ-46-1: looks `body.destinationPlaceId` up through the map provider
   * (one call) and stores a trip owned by `principal` with the reference of
   * `body` and no other data of the provider; the name is the one in `body`,
   * or null. Answers with the destination of that one call. `404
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
        name: body.name ?? null,
        destinationRefId: body.destinationPlaceId,
        dayCount: body.dayCount,
        startDate: body.startDate ?? null,
      },
      this.clock(),
    );
    return toTrip(created, place);
  }

  /**
   * REQ-46-3: the trips `principal` owns, the most recently created first,
   * each with its destination read from the map provider; the reads run
   * together, one per trip. A trip whose read fails has `destination: null`.
   */
  async list(principal: Principal): Promise<TripListResponse> {
    const owned = await this.trips.listByOwner(principal.userId);
    const trips = await Promise.all(
      owned.map((record) => this.withDestination(record)),
    );
    return { trips };
  }

  /**
   * REQ-46-3: the trip `tripId` when `principal` owns it. `tripId` is the raw
   * path text; `404 RESOURCE_NOT_FOUND` when it is not a UUID, names no trip
   * or names another person's trip (the map provider is not called then).
   * `destination` is null when the map provider cannot return it.
   */
  async get(principal: Principal, tripId: string): Promise<Trip> {
    return this.withDestination(await this.findOwned(principal, tripId));
  }

  /**
   * REQ-46-4: changes the fields present in `body` (`name`, `dayCount`,
   * `startDate`) and nothing else. `body` is the raw request body: ownership is
   * checked first (`404 RESOURCE_NOT_FOUND`), then the body against
   * UpdateTripRequestSchema (`400`, REQ-46-2); the map provider is not called
   * on either error. The answer reads the destination once, after the change
   * is stored: a failed read gives `destination: null`, never an error.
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
    return this.withDestination(assertOwned(updated, principal));
  }

  /**
   * REQ-46-5: deletes the trip `tripId` when `principal` owns it; `404
   * RESOURCE_NOT_FOUND` otherwise (a second delete included). Never calls the
   * map provider, so a trip is deletable while the provider fails.
   */
  async remove(principal: Principal, tripId: string): Promise<void> {
    const owned = await this.findOwned(principal, tripId);
    await this.trips.delete(owned.id);
  }

  /**
   * REQ-46-3: the trip of a response, with its destination read from the map
   * provider now (one `getPlace`, no cache). A person must still reach, rename
   * and delete a trip while the provider is down or after its reference stops
   * resolving, so any failed read gives `destination: null`: a
   * MapProviderError, a place the provider no longer knows, and also an
   * unexpected error, which is logged by its name only (no vendor text).
   */
  private async withDestination(record: TripRecord): Promise<Trip> {
    const place = await this.map
      .getPlace(record.destinationRefId)
      .catch((error: unknown) => {
        if (!(error instanceof MapProviderError)) {
          this.logger.error(
            `Destination lookup of trip ${record.id} failed: ${
              error instanceof Error ? error.name : 'unknown error'
            }`,
          );
        }
        return null;
      });
    return toTrip(record, place);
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
