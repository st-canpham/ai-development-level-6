import { HttpException } from '@nestjs/common';
import { PlaceErrorResponseSchema } from '@travel/shared';
import { describe, expect, it } from 'vitest';
import { placeError } from './place-errors';

describe('REQ-11-3 place not found response', () => {
  it('REQ-11-3: PLACE_NOT_FOUND is a 404 with message "Place not found"', () => {
    const error = placeError('PLACE_NOT_FOUND');

    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual({
      statusCode: 404,
      code: 'PLACE_NOT_FOUND',
      message: 'Place not found',
    });
    expect(
      PlaceErrorResponseSchema.safeParse(error.getResponse()).success,
    ).toBe(true);
  });
});

describe('REQ-11-4 map provider unavailable response', () => {
  it('REQ-11-4: MAP_PROVIDER_UNAVAILABLE is a 502 with message "Map provider unavailable"', () => {
    const error = placeError('MAP_PROVIDER_UNAVAILABLE');

    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(502);
    expect(error.getResponse()).toEqual({
      statusCode: 502,
      code: 'MAP_PROVIDER_UNAVAILABLE',
      message: 'Map provider unavailable',
    });
    expect(
      PlaceErrorResponseSchema.safeParse(error.getResponse()).success,
    ).toBe(true);
  });
});
