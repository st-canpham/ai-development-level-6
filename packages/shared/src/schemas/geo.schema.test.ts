import { describe, expect, it } from 'vitest';
import { LatLngSchema } from './geo.schema';

describe('LatLngSchema', () => {
  it('accepts a coordinate inside Vietnam', () => {
    expect(
      LatLngSchema.safeParse({ lat: 16.0611, lng: 108.2272 }).success,
    ).toBe(true);
  });

  it.each([
    { lat: 90.0001, lng: 0 },
    { lat: -90.0001, lng: 0 },
    { lat: 0, lng: 180.0001 },
    { lat: 0, lng: -180.0001 },
  ])('rejects out-of-range coordinate %o', (value) => {
    expect(LatLngSchema.safeParse(value).success).toBe(false);
  });
});
