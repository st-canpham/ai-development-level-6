import { Inject, Injectable } from '@nestjs/common';
import type {
  PlaceAutocompleteQuery,
  PlaceAutocompleteResponse,
  PlaceResponse,
} from '@travel/shared';
import {
  MAP_PROVIDER,
  type MapProvider,
} from '../../providers/map/map-provider.interface';

@Injectable()
export class PlacesService {
  constructor(@Inject(MAP_PROVIDER) private readonly map: MapProvider) {}

  /**
   * REQ-11-1: the provider's first PLACE_SUGGESTION_LIMIT suggestions for
   * `query.q` near `query.lat`, `query.lng`. A MapProviderError becomes
   * `502 MAP_PROVIDER_UNAVAILABLE` (REQ-11-4).
   */
  autocomplete(
    query: PlaceAutocompleteQuery,
  ): Promise<PlaceAutocompleteResponse> {
    void query;
    throw new Error('not implemented');
  }

  /**
   * REQ-11-3: the place with its coordinates; `404 PLACE_NOT_FOUND` when the
   * provider does not know it, `502 MAP_PROVIDER_UNAVAILABLE` for a
   * MapProviderError (REQ-11-4).
   */
  getPlace(placeId: string): Promise<PlaceResponse> {
    void placeId;
    throw new Error('not implemented');
  }
}
