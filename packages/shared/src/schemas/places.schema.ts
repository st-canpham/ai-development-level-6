import { z } from 'zod';
import { LatLngSchema } from './geo.schema';

/** Shortest and longest search text, counted after trimming. */
export const PLACE_QUERY_MIN_LENGTH = 2;
export const PLACE_QUERY_MAX_LENGTH = 100;
/** Longest `placeId` (the map provider's lookup reference). */
export const PLACE_ID_MAX_LENGTH = 512;
/** Most suggestions one `GET /places/autocomplete` answers. */
export const PLACE_SUGGESTION_LIMIT = 5;

/** Letters, digits, `_`, `-` and `:` (provider prefix such as `auto:`). */
export const PLACE_ID_PATTERN = new RegExp(
  `^[A-Za-z0-9_:-]{1,${PLACE_ID_MAX_LENGTH}}$`,
);

/** Stable error codes of the places API (OpenSpec change add-place-search). */
export const PLACE_ERROR_CODES = [
  'PLACE_NOT_FOUND',
  'MAP_PROVIDER_UNAVAILABLE',
] as const;
export const PlaceErrorCodeSchema = z.enum(PLACE_ERROR_CODES);
export type PlaceErrorCode = z.infer<typeof PlaceErrorCodeSchema>;

/**
 * Kinds of place a search can be limited to (REQ-46-8). `city`: a province, a
 * centrally-run city, or a city or town of district level.
 */
export const PLACE_AUTOCOMPLETE_TYPES = ['city'] as const;
export const PlaceAutocompleteTypeSchema = z.enum(PLACE_AUTOCOMPLETE_TYPES);
export type PlaceAutocompleteType = z.infer<typeof PlaceAutocompleteTypeSchema>;

/**
 * Query of `GET /places/autocomplete`. `lat` and `lng` arrive as query-string
 * text and are read as numbers; they rank the results near that point. `type`
 * is optional: left out, every kind of place is searched; an empty or unknown
 * value is refused.
 */
const coordinate = (min: number, max: number) =>
  z.preprocess(
    // A blank value would be coerced to 0, a real point: treat it as missing.
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.coerce.number().min(min).max(max),
  );

export const PlaceAutocompleteQuerySchema = z.object({
  q: z.string().trim().min(PLACE_QUERY_MIN_LENGTH).max(PLACE_QUERY_MAX_LENGTH),
  lat: coordinate(-90, 90),
  lng: coordinate(-180, 180),
  type: PlaceAutocompleteTypeSchema.optional(),
});
export type PlaceAutocompleteQuery = z.infer<
  typeof PlaceAutocompleteQuerySchema
>;

/** One suggestion: no coordinates until the place is looked up. */
export const PlaceSuggestionSchema = z.object({
  placeId: z.string().min(1).max(PLACE_ID_MAX_LENGTH),
  name: z.string().min(1),
  address: z.string(),
});
export type PlaceSuggestion = z.infer<typeof PlaceSuggestionSchema>;

/** Response of `GET /places/autocomplete`. */
export const PlaceAutocompleteResponseSchema = z.object({
  suggestions: z.array(PlaceSuggestionSchema).max(PLACE_SUGGESTION_LIMIT),
});
export type PlaceAutocompleteResponse = z.infer<
  typeof PlaceAutocompleteResponseSchema
>;

/** Path parameters of `GET /places/:placeId`. */
export const PlaceDetailsParamsSchema = z.object({
  placeId: z.string().regex(PLACE_ID_PATTERN),
});
export type PlaceDetailsParams = z.infer<typeof PlaceDetailsParamsSchema>;

/** Response of `GET /places/:placeId`: a suggestion plus its coordinates. */
export const PlaceResponseSchema = PlaceSuggestionSchema.extend({
  location: LatLngSchema,
});
export type PlaceResponse = z.infer<typeof PlaceResponseSchema>;

/** Body of every place error (`404`, `502`). */
export const PlaceErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  code: PlaceErrorCodeSchema,
  message: z.string().min(1),
});
export type PlaceErrorResponse = z.infer<typeof PlaceErrorResponseSchema>;
