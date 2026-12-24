import { Inject, Injectable } from '@nestjs/common';
import {
  PLACE_SUGGESTION_LIMIT,
  type PlaceAutocompleteQuery,
  type PlaceAutocompleteResponse,
  type PlaceResponse,
} from '@travel/shared';
import {
  MAP_PROVIDER,
  MapProviderError,
  type MapProvider,
} from '../../providers/map/map-provider.interface';
import { placeError } from './place-errors';

/**
 * REQ-11-4: a failed provider call becomes `502 MAP_PROVIDER_UNAVAILABLE`,
 * whose fixed body holds nothing of the provider error.
 */
const unavailableWhenProviderFails = (error: unknown): never => {
  if (error instanceof MapProviderError) {
    throw placeError('MAP_PROVIDER_UNAVAILABLE');
  }
  throw error;
};

@Injectable()
export class PlacesService {
  constructor(@Inject(MAP_PROVIDER) private readonly map: MapProvider) {}

  /**
   * REQ-11-1: the provider's first PLACE_SUGGESTION_LIMIT suggestions for
   * `query.q` near `query.lat`, `query.lng`, limited to cities when
   * `query.type` is `city` (REQ-46-8). A MapProviderError becomes
   * `502 MAP_PROVIDER_UNAVAILABLE` (REQ-11-4).
   */
  async autocomplete(
    query: PlaceAutocompleteQuery,
  ): Promise<PlaceAutocompleteResponse> {
    const found = await this.map
      .autocompletePlaces({
        query: query.q,
        near: { lat: query.lat, lng: query.lng },
        // Left out of the input when absent, so a search without a type
        // reaches the provider exactly as before (REQ-11-7).
        ...(query.type === undefined ? {} : { type: query.type }),
      })
      .catch(unavailableWhenProviderFails);
    return { suggestions: found.slice(0, PLACE_SUGGESTION_LIMIT) };
  }

  /**
   * REQ-11-3: the place with its coordinates; `404 PLACE_NOT_FOUND` when the
   * provider does not know it, `502 MAP_PROVIDER_UNAVAILABLE` for a
   * MapProviderError (REQ-11-4).
   */
  async getPlace(placeId: string): Promise<PlaceResponse> {
    const place = await this.map
      .getPlace(placeId)
      .catch(unavailableWhenProviderFails);
    if (place === null) throw placeError('PLACE_NOT_FOUND');
    return place;
  }
}
