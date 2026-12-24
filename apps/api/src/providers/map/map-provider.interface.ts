import type { LatLng } from '@travel/shared';

/** A search result: enough to list it, no coordinates yet. */
export interface PlaceSuggestion {
  /** The vendor's lookup reference, passed back to `getPlace`. */
  placeId: string;
  name: string;
  address: string;
}

export interface Place extends PlaceSuggestion {
  location: LatLng;
}

export interface AutocompletePlacesInput {
  /** Search text, already trimmed. */
  query: string;
  /** Results near this point rank first; places farther away still match. */
  near: LatLng;
  /**
   * `city`: only provinces, centrally-run cities, and cities and towns of
   * district level (REQ-46-8). Left out: every kind of place.
   */
  type?: 'city';
}

export interface Route {
  distanceMeters: number;
  durationSeconds: number;
  polyline: LatLng[];
}

/**
 * A map vendor call that failed: HTTP error, refused key or quota, unreadable
 * answer, network error or timeout. The message never holds a request URL, an
 * API key or vendor response text.
 */
export class MapProviderError extends Error {
  constructor(message = 'Map provider call failed') {
    super(message);
    this.name = 'MapProviderError';
  }
}

/**
 * Port for any map vendor (VietMap for the MVP). Business code depends on this
 * interface only, so tests use FakeMapProvider and a vendor switch is one adapter.
 * Every method rejects with MapProviderError when the vendor call fails.
 */
export interface MapProvider {
  /** Suggestions in the vendor's ranking order; the caller cuts the list. */
  autocompletePlaces(
    input: AutocompletePlacesInput,
  ): Promise<PlaceSuggestion[]>;
  /** The place with its coordinates, or `null` when the vendor does not know it. */
  getPlace(placeId: string): Promise<Place | null>;
  distanceMatrix(points: LatLng[]): Promise<number[][]>;
  getRoute(ordered: LatLng[]): Promise<Route>;
}

export const MAP_PROVIDER = Symbol('MAP_PROVIDER');
