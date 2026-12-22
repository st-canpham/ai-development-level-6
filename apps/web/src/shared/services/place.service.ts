import type {
  PlaceAutocompleteQuery,
  PlaceAutocompleteResponse,
  PlaceResponse,
  PlaceSuggestion,
} from '@travel/shared';
import { ENDPOINT } from '@config/endpoint';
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
  async autocomplete(
    query: PlaceAutocompleteQuery,
    signal?: AbortSignal,
  ): Promise<PlaceSuggestion[]> {
    const answer = await this.api.get<PlaceAutocompleteResponse>(
      [ENDPOINT.places.autocomplete],
      query,
      { signal },
    );
    return answer.suggestions;
  }

  /**
   * `GET /places/:placeId` (ENDPOINT.places.details), the id encoded in the
   * path. `signal` cancels the request.
   */
  getPlace(placeId: string, signal?: AbortSignal): Promise<PlaceResponse> {
    return this.api.get<PlaceResponse>(
      [ENDPOINT.places.details, { placeId: encodeURIComponent(placeId) }],
      {},
      { signal },
    );
  }
}
