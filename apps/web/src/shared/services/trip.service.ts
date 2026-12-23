import type {
  CreateTripRequest,
  Trip,
  UpdateTripRequest,
} from '@travel/shared';
import { ApiService } from '@core/services/api.service';

/**
 * Trip calls of the web client (OpenSpec change add-trips). Ownership, the
 * destination lookup and every field rule are decided by apps/api.
 */
export class TripService {
  api = new ApiService();

  /** `POST /trips` (ENDPOINT.trips.index); resolves to the created trip. */
  createTrip(body: CreateTripRequest): Promise<Trip> {
    void body;
    throw new Error('not implemented');
  }

  /**
   * `GET /trips` (ENDPOINT.trips.index); resolves to the `trips` of the
   * answer, the newest first. `signal` cancels the request.
   */
  listTrips(signal?: AbortSignal): Promise<Trip[]> {
    void signal;
    throw new Error('not implemented');
  }

  /**
   * `GET /trips/:tripId` (ENDPOINT.trips.details), the id encoded in the
   * path. Rejects with the axios error; `isTripNotFound` tells a 404 apart.
   * `signal` cancels the request.
   */
  getTrip(tripId: string, signal?: AbortSignal): Promise<Trip> {
    void tripId;
    void signal;
    throw new Error('not implemented');
  }

  /** `PATCH /trips/:tripId` with the changed fields; resolves to the trip. */
  updateTrip(tripId: string, body: UpdateTripRequest): Promise<Trip> {
    void tripId;
    void body;
    throw new Error('not implemented');
  }

  /** `DELETE /trips/:tripId`; resolves when the api answers `204`. */
  deleteTrip(tripId: string): Promise<void> {
    void tripId;
    throw new Error('not implemented');
  }

  /**
   * True when `error` is the api's `404` for a trip that does not exist or
   * belongs to someone else (code `RESOURCE_NOT_FOUND`).
   */
  isTripNotFound(error: unknown): boolean {
    void error;
    throw new Error('not implemented');
  }
}
