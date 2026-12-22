import type { LatLng } from '@travel/shared';
import type {
  AutocompletePlacesInput,
  MapProvider,
  Place,
  PlaceSuggestion,
  Route,
} from './map-provider.interface';

/** VietMap Autocomplete v4: `apikey`, `text`, `focus` (`lat,lng`), `display_type`. */
export const VIETMAP_AUTOCOMPLETE_URL =
  'https://maps.vietmap.vn/api/autocomplete/v4';
/** VietMap Place v4: `apikey`, `refid`. */
export const VIETMAP_PLACE_URL = 'https://maps.vietmap.vn/api/place/v4';
/** A VietMap call with no answer after this long is aborted. */
export const VIETMAP_TIMEOUT_MS = 5000;

/**
 * VietMap adapter of the map port (REQ-11-4, REQ-11-7). The services key goes
 * in the query string, so no request URL is ever logged or put in an error.
 */
export class VietmapMapProvider implements MapProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  autocompletePlaces(
    input: AutocompletePlacesInput,
  ): Promise<PlaceSuggestion[]> {
    void input;
    throw new Error('not implemented');
  }

  getPlace(placeId: string): Promise<Place | null> {
    void placeId;
    throw new Error('not implemented');
  }

  // Routing and the distance matrix come with PBI-17 and PBI-18.
  distanceMatrix(points: LatLng[]): Promise<number[][]> {
    void points;
    throw new Error('not implemented');
  }

  getRoute(ordered: LatLng[]): Promise<Route> {
    void ordered;
    throw new Error('not implemented');
  }
}
