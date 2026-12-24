import { isAxiosError } from 'axios';
import {
  AuthErrorResponseSchema,
  type CreateTripRequest,
  type Trip,
  type TripListResponse,
  type UpdateTripRequest,
} from '@travel/shared';
import { ENDPOINT } from '@config/endpoint';
import { ApiService } from '@core/services/api.service';

const NOT_FOUND_STATUS = 404;

/**
 * Trip calls of the web client (OpenSpec change add-trips). Ownership, the
 * destination lookup and every field rule are decided by apps/api.
 */
export class TripService {
  api = new ApiService();

  /** The path of one trip, the id encoded as one path part. */
  private tripPath(tripId: string): (string | object)[] {
    return [ENDPOINT.trips.details, { tripId: encodeURIComponent(tripId) }];
  }

  /** `POST /trips` (ENDPOINT.trips.index); resolves to the created trip. */
  createTrip(body: CreateTripRequest): Promise<Trip> {
    return this.api.post<Trip>([ENDPOINT.trips.index], body);
  }

  /**
   * `GET /trips` (ENDPOINT.trips.index); resolves to the `trips` of the
   * answer, the newest first. `signal` cancels the request.
   */
  async listTrips(signal?: AbortSignal): Promise<Trip[]> {
    const answer = await this.api.get<TripListResponse>(
      [ENDPOINT.trips.index],
      {},
      { signal },
    );
    return answer.trips;
  }

  /**
   * `GET /trips/:tripId` (ENDPOINT.trips.details), the id encoded in the
   * path. Rejects with the axios error; `isTripNotFound` tells a 404 apart.
   * `signal` cancels the request.
   */
  getTrip(tripId: string, signal?: AbortSignal): Promise<Trip> {
    return this.api.get<Trip>(this.tripPath(tripId), {}, { signal });
  }

  /** `PATCH /trips/:tripId` with the changed fields; resolves to the trip. */
  updateTrip(tripId: string, body: UpdateTripRequest): Promise<Trip> {
    return this.api.patch<Trip>(this.tripPath(tripId), body);
  }

  /** `DELETE /trips/:tripId`; resolves when the api answers `204`. */
  async deleteTrip(tripId: string): Promise<void> {
    await this.api.delete(this.tripPath(tripId));
  }

  /**
   * True when `error` is the api's `404` for a trip that does not exist or
   * belongs to someone else (code `RESOURCE_NOT_FOUND`).
   */
  isTripNotFound(error: unknown): boolean {
    if (!isAxiosError(error) || error.response?.status !== NOT_FOUND_STATUS) {
      return false;
    }
    const body = AuthErrorResponseSchema.safeParse(error.response.data);
    return body.success && body.data.code === 'RESOURCE_NOT_FOUND';
  }
}
