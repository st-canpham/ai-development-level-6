import type {
  PlaceAutocompleteQuery,
  PlaceResponse,
  PlaceSuggestion,
} from '@travel/shared';
import { ApiService } from '@core/services/api.service';

/**
 * Place search calls of the web client. Matching, ranking and the limit of 5
 * are decided by apps/api; the browser never calls VietMap search itself.
 */
export class PlaceService {
  api = new ApiService();

  /**
   * `GET /places/autocomplete` (ENDPOINT.places.autocomplete) with `q`, `lat`
   * and `lng`; resolves to the `suggestions` of the answer. `signal` cancels
   * the request.
   */
  autocomplete(
    query: PlaceAutocompleteQuery,
    signal?: AbortSignal,
  ): Promise<PlaceSuggestion[]> {
    void query;
    void signal;
    throw new Error('not implemented');
  }

  /**
   * `GET /places/:placeId` (ENDPOINT.places.details), the id encoded in the
   * path. `signal` cancels the request.
   */
  getPlace(placeId: string, signal?: AbortSignal): Promise<PlaceResponse> {
    void placeId;
    void signal;
    throw new Error('not implemented');
  }
}
