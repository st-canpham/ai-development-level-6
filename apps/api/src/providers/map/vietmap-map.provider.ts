import type { LatLng } from '@travel/shared';
import { z } from 'zod';
import {
  MapProviderError,
  type AutocompletePlacesInput,
  type MapProvider,
  type Place,
  type PlaceSuggestion,
  type Route,
} from './map-provider.interface';

/**
 * VietMap Autocomplete v4: `apikey`, `text`, `focus` (`lat,lng`),
 * `display_type`, and `layers` for a city search.
 */
export const VIETMAP_AUTOCOMPLETE_URL =
  'https://maps.vietmap.vn/api/autocomplete/v4';
/** VietMap Place v4: `apikey`, `refid`. */
export const VIETMAP_PLACE_URL = 'https://maps.vietmap.vn/api/place/v4';
/** A VietMap call with no answer after this long is aborted. */
export const VIETMAP_TIMEOUT_MS = 5000;

/** `display_type=1`: the new 2-level address (ward, then province or city). */
const DISPLAY_TYPE_PARAMETER = 'display_type';
const DISPLAY_TYPE_TWO_LEVEL = '1';
/**
 * `display_type=2`: the 3-level address from before the 2025 merger, the only
 * format where cities such as "Thành phố Đà Lạt" still exist as units.
 */
const DISPLAY_TYPE_THREE_LEVEL = '2';
/** Provinces and districts: what a city search asks VietMap for (REQ-46-9). */
const CITY_LAYERS = 'CITY,DIST';
/** `type` of a boundary: the level of the administrative unit. */
const BOUNDARY_TYPE_PROVINCE = 0;
const BOUNDARY_TYPE_DISTRICT = 1;
/**
 * District prefixes that make a city or a town, in lower case: VietMap writes
 * "Thành phố" in one format and "Thành Phố" in another.
 */
const CITY_DISTRICT_PREFIXES = ['thành phố', 'thị xã'];
/** The lookup reference of an Autocomplete v4 item (VietMap's field name). */
const REF_ID_FIELD = 'ref_id';

/** An Autocomplete v4 item we can list: a reference and a name. */
const AutocompleteItemSchema = z.object({
  [REF_ID_FIELD]: z.string().min(1),
  name: z.string().min(1),
  address: z.string().default(''),
});

/**
 * The first `boundaries` entry of an Autocomplete v4 item: it describes the
 * item itself.
 */
const FirstBoundarySchema = z.object({
  boundaries: z
    .array(z.unknown())
    .min(1)
    .transform((boundaries) => boundaries[0])
    .pipe(z.object({ type: z.number(), prefix: z.string().optional() })),
});

/**
 * Whether an Autocomplete v4 item is a province, a centrally-run city, or a
 * city or town of district level (REQ-46-9). An item without a readable first
 * boundary is not: a change at VietMap then gives an empty list, never wrong
 * places.
 */
const isCityItem = (item: unknown): boolean => {
  const parsed = FirstBoundarySchema.safeParse(item);
  if (!parsed.success) return false;
  const { type, prefix } = parsed.data.boundaries;
  if (type === BOUNDARY_TYPE_PROVINCE) return true;
  return (
    type === BOUNDARY_TYPE_DISTRICT &&
    prefix !== undefined &&
    CITY_DISTRICT_PREFIXES.includes(prefix.trim().toLowerCase())
  );
};

/** Combining marks left by NFD: the tones and vowel marks of Vietnamese. */
const COMBINING_MARKS = /\p{M}/gu;
/** "đ" has no decomposition in NFD, so it is replaced by hand. */
const D_WITH_STROKE = /đ/g;

/**
 * A text ready for the name comparison of a city search (REQ-46-9): trimmed,
 * in lower case and without diacritics, with "đ" and "Đ" read as "d".
 */
const foldText = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(D_WITH_STROKE, 'd');

/**
 * The name rule of a city search (REQ-46-9): the first city is kept whatever
 * its name (VietMap can find it by another name, "sài gòn" for "Thành phố Hồ
 * Chí Minh"), a later one only when its name holds the text, because VietMap
 * adds unrelated cities after a match. The address is never compared.
 */
const keepCitiesNamedLike = (
  cities: PlaceSuggestion[],
  query: string,
): PlaceSuggestion[] => {
  const text = foldText(query);
  return cities.filter(
    (city, index) => index === 0 || foldText(city.name).includes(text),
  );
};

/** A Place v4 answer for a place VietMap knows: it has coordinates. */
const PlaceAnswerSchema = z.object({
  display: z.string().default(''),
  name: z.string().default(''),
  address: z.string().default(''),
  lat: z.number(),
  lng: z.number(),
});

/** Place v4 statuses read as "VietMap does not know this reference". */
const PLACE_UNKNOWN_STATUSES = [400, 404];

/**
 * VietMap adapter of the map port (REQ-11-4, REQ-11-7, REQ-46-9). The services key goes
 * in the query string, so no request URL is ever logged or put in an error.
 */
export class VietmapMapProvider implements MapProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async autocompletePlaces(
    input: AutocompletePlacesInput,
  ): Promise<PlaceSuggestion[]> {
    const isCitySearch = input.type === 'city';
    const response = await this.get(VIETMAP_AUTOCOMPLETE_URL, {
      text: input.query,
      focus: `${input.near.lat},${input.near.lng}`,
      ...(isCitySearch
        ? {
            [DISPLAY_TYPE_PARAMETER]: DISPLAY_TYPE_THREE_LEVEL,
            layers: CITY_LAYERS,
          }
        : { [DISPLAY_TYPE_PARAMETER]: DISPLAY_TYPE_TWO_LEVEL }),
    });
    if (!response.ok) throw new MapProviderError();
    const items = await this.readJson(response);
    if (!Array.isArray(items)) throw new MapProviderError();
    const suggestions = items.flatMap((item: unknown): PlaceSuggestion[] => {
      if (isCitySearch && !isCityItem(item)) return [];
      const parsed = AutocompleteItemSchema.safeParse(item);
      if (!parsed.success) return [];
      const { name, address } = parsed.data;
      return [{ placeId: parsed.data[REF_ID_FIELD], name, address }];
    });
    return isCitySearch
      ? keepCitiesNamedLike(suggestions, input.query)
      : suggestions;
  }

  async getPlace(placeId: string): Promise<Place | null> {
    const response = await this.get(VIETMAP_PLACE_URL, { refid: placeId });
    if (PLACE_UNKNOWN_STATUSES.includes(response.status)) return null;
    if (!response.ok) throw new MapProviderError();
    const parsed = PlaceAnswerSchema.safeParse(await this.readJson(response));
    if (!parsed.success) return null;
    const { display, name, address, lat, lng } = parsed.data;
    return {
      placeId,
      // A street address has no place name, and a ward or province has
      // neither a name nor a street address: VietMap sends "" for each.
      name: [name, address].find((text) => text !== '') ?? display,
      address: display,
      location: { lat, lng },
    };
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

  /**
   * One GET with the key and the given parameters, aborted after
   * VIETMAP_TIMEOUT_MS. The original error is dropped on purpose: it can hold
   * the request URL, and so the key.
   */
  private async get(
    endpoint: string,
    parameters: Record<string, string>,
  ): Promise<Response> {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      apikey: this.apiKey,
      ...parameters,
    }).toString();
    try {
      return await this.fetchFn(url, {
        signal: AbortSignal.timeout(VIETMAP_TIMEOUT_MS),
      });
    } catch {
      throw new MapProviderError();
    }
  }

  /** The JSON body; an answer that cannot be read is a failed call. */
  private async readJson(response: Response): Promise<unknown> {
    try {
      return (await response.json()) as unknown;
    } catch {
      throw new MapProviderError();
    }
  }
}
