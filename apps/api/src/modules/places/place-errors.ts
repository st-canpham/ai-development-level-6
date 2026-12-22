import { HttpException, HttpStatus } from '@nestjs/common';
import type { PlaceErrorCode } from '@travel/shared';

const ERRORS: Record<PlaceErrorCode, { statusCode: number; message: string }> =
  {
    PLACE_NOT_FOUND: {
      statusCode: HttpStatus.NOT_FOUND,
      message: 'Place not found',
    },
    MAP_PROVIDER_UNAVAILABLE: {
      statusCode: HttpStatus.BAD_GATEWAY,
      message: 'Map provider unavailable',
    },
  };

/**
 * The HTTP exception for a place error code, with body
 * `{ statusCode, code, message }` (PlaceErrorResponseSchema): `404` and
 * "Place not found" for PLACE_NOT_FOUND, `502` and "Map provider unavailable"
 * for MAP_PROVIDER_UNAVAILABLE.
 */
export const placeError = (code: PlaceErrorCode): HttpException => {
  const { statusCode, message } = ERRORS[code];
  return new HttpException({ statusCode, code, message }, statusCode);
};
