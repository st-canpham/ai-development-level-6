import type { HttpException } from '@nestjs/common';
import type { PlaceErrorCode } from '@travel/shared';

/**
 * The HTTP exception for a place error code, with body
 * `{ statusCode, code, message }` (PlaceErrorResponseSchema): `404` and
 * "Place not found" for PLACE_NOT_FOUND, `502` and "Map provider unavailable"
 * for MAP_PROVIDER_UNAVAILABLE.
 */
export const placeError = (code: PlaceErrorCode): HttpException => {
  void code;
  throw new Error('not implemented');
};
