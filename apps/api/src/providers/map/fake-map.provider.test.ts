import { describe, expect, it } from 'vitest';
import { FakeMapProvider } from './fake-map.provider';

const DRAGON_BRIDGE = { lat: 16.0611, lng: 108.2272 };
const MY_KHE_BEACH = { lat: 16.0544, lng: 108.2478 };

describe('FakeMapProvider', () => {
  const provider = new FakeMapProvider([
    {
      placeId: 'p1',
      name: 'Cầu Rồng',
      address: 'Đà Nẵng',
      location: DRAGON_BRIDGE,
    },
  ]);

  it('finds places by case-insensitive name', async () => {
    await expect(provider.searchPlaces('cầu')).resolves.toHaveLength(1);
  });

  it('returns a symmetric distance matrix with zero diagonal', async () => {
    const matrix = await provider.distanceMatrix([DRAGON_BRIDGE, MY_KHE_BEACH]);

    expect(matrix[0]?.[0]).toBe(0);
    expect(matrix[0]?.[1]).toBeCloseTo(matrix[1]?.[0] ?? -1);
    expect(matrix[0]?.[1]).toBeGreaterThan(2000);
    expect(matrix[0]?.[1]).toBeLessThan(2500);
  });
});
