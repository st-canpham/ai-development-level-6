import { describe, expect, it } from 'vitest';
import { FakeMapProvider } from './fake-map.provider';

const DRAGON_BRIDGE = { lat: 16.0611, lng: 108.2272 };
const MY_KHE_BEACH = { lat: 16.0544, lng: 108.2478 };
// One degree of arc on a 6,371 km sphere is 2πR / 360 = 111,194.93 m.
const ONE_DEGREE_METERS = 111_194.93;

const BRIDGE_PLACE = {
  placeId: 'p1',
  name: 'Cầu Rồng',
  address: 'Đà Nẵng',
  location: DRAGON_BRIDGE,
};
const BEACH_PLACE = {
  placeId: 'p2',
  name: 'Biển Mỹ Khê',
  address: 'Đà Nẵng',
  location: MY_KHE_BEACH,
};

describe('FakeMapProvider', () => {
  const provider = new FakeMapProvider([BRIDGE_PLACE, BEACH_PLACE]);

  it('finds places by case-insensitive name', async () => {
    await expect(provider.searchPlaces('cầu')).resolves.toEqual([BRIDGE_PLACE]);
  });

  it('trims and lower-cases the query', async () => {
    await expect(provider.searchPlaces('  BIỂN  ')).resolves.toEqual([
      BEACH_PLACE,
    ]);
  });

  it('returns no places when nothing matches', async () => {
    await expect(provider.searchPlaces('Hội An')).resolves.toEqual([]);
  });

  it('returns no places when it was built without any', async () => {
    await expect(new FakeMapProvider().searchPlaces('')).resolves.toEqual([]);
  });

  it('gets a place by id, or null for an unknown id', async () => {
    await expect(provider.getPlace('p2')).resolves.toEqual(BEACH_PLACE);
    await expect(provider.getPlace('p9')).resolves.toBeNull();
  });

  it('returns a symmetric distance matrix with zero diagonal', async () => {
    const matrix = await provider.distanceMatrix([DRAGON_BRIDGE, MY_KHE_BEACH]);

    expect(matrix).toHaveLength(2);
    expect(matrix[0]?.[0]).toBe(0);
    expect(matrix[1]?.[1]).toBe(0);
    expect(matrix[0]?.[1]).toBeCloseTo(2323.9, 1);
    expect(matrix[1]?.[0]).toBeCloseTo(2323.9, 1);
  });

  it('measures great-circle distances along latitude and longitude', async () => {
    const matrix = await provider.distanceMatrix([
      { lat: 0, lng: 0 },
      { lat: 1, lng: 0 },
      { lat: 0, lng: 1 },
      { lat: 60, lng: 0 },
      { lat: 60, lng: 1 },
    ]);

    expect(matrix[0]?.[1]).toBeCloseTo(ONE_DEGREE_METERS, 1);
    expect(matrix[0]?.[2]).toBeCloseTo(ONE_DEGREE_METERS, 1);
    // A degree of longitude at 60°N is about half as long (cos 60° = 0.5).
    expect(matrix[3]?.[4]).toBeCloseTo(55_596.9, 0);
  });

  it('sums the legs of an ordered route', async () => {
    const route = await provider.getRoute([
      { lat: 0, lng: 0 },
      { lat: 0, lng: 1 },
      { lat: 0, lng: 3 },
    ]);

    expect(route.distanceMeters).toBeCloseTo(3 * ONE_DEGREE_METERS, 0);
    expect(route.durationSeconds).toBe(0);
    expect(route.polyline).toEqual([
      { lat: 0, lng: 0 },
      { lat: 0, lng: 1 },
      { lat: 0, lng: 3 },
    ]);
  });

  it('returns a zero-length route for a single point', async () => {
    const route = await provider.getRoute([DRAGON_BRIDGE]);

    expect(route).toEqual({
      distanceMeters: 0,
      durationSeconds: 0,
      polyline: [DRAGON_BRIDGE],
    });
  });
});
