import { describe, expect, it } from 'vitest';
import { FakeMapProvider } from './fake-map.provider';
import { FAKE_PLACES } from './fake-places';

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

const DA_NANG_CENTRE = { lat: 16.0471, lng: 108.2208 };
const DA_LAT_CENTRE = { lat: 11.9404, lng: 108.4583 };

/** The fields of a suggestion (REQ-11-1): what a search result promises. */
const asSuggestions = (
  places: { placeId: string; name: string; address: string }[],
) => places.map(({ placeId, name, address }) => ({ placeId, name, address }));

const placeIds = (places: { placeId: string }[]) =>
  places.map((place) => place.placeId);

describe('REQ-11-1 FakeMapProvider.autocompletePlaces', () => {
  const provider = new FakeMapProvider([BRIDGE_PLACE, BEACH_PLACE]);
  const seeded = new FakeMapProvider(FAKE_PLACES);

  it('REQ-11-1: finds places by case-insensitive name', async () => {
    const found = await provider.autocompletePlaces({
      query: 'cầu',
      near: DA_NANG_CENTRE,
    });

    expect(asSuggestions(found)).toEqual([
      { placeId: 'p1', name: 'Cầu Rồng', address: 'Đà Nẵng' },
    ]);
  });

  it('REQ-11-1: trims and lower-cases the query', async () => {
    const found = await provider.autocompletePlaces({
      query: '  BIỂN  ',
      near: DA_NANG_CENTRE,
    });

    expect(asSuggestions(found)).toEqual([
      { placeId: 'p2', name: 'Biển Mỹ Khê', address: 'Đà Nẵng' },
    ]);
  });

  it('REQ-11-1: returns no places when nothing matches', async () => {
    await expect(
      provider.autocompletePlaces({ query: 'Hội An', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([]);
  });

  it('REQ-11-1: returns no places when it was built without any', async () => {
    await expect(
      new FakeMapProvider().autocompletePlaces({
        query: 'cầu',
        near: DA_NANG_CENTRE,
      }),
    ).resolves.toEqual([]);
  });

  it('REQ-11-1: "cà phê Đà Lạt" near Đà Lạt finds the one café of the seed places', async () => {
    const found = await seeded.autocompletePlaces({
      query: 'cà phê Đà Lạt',
      near: DA_LAT_CENTRE,
    });

    expect(asSuggestions(found)).toEqual([
      {
        placeId: 'fake-cafe-da-lat-mong-mo',
        name: 'Cà phê Đà Lạt Mộng Mơ',
        address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
      },
    ]);
  });

  it('REQ-11-1: "  CẦU RỒNG  " finds fake-cau-rong (spaces and letter case ignored)', async () => {
    const found = await seeded.autocompletePlaces({
      query: '  CẦU RỒNG  ',
      near: DA_NANG_CENTRE,
    });

    expect(asSuggestions(found)).toEqual([
      {
        placeId: 'fake-cau-rong',
        name: 'Cầu Rồng',
        address: 'Phường Hải Châu, Thành phố Đà Nẵng',
      },
    ]);
  });

  it('REQ-11-1: "cầu" finds the two bridges in the order of the seed places', async () => {
    const found = await seeded.autocompletePlaces({
      query: 'cầu',
      near: DA_NANG_CENTRE,
    });

    expect(placeIds(found)).toEqual(['fake-cau-rong', 'fake-cau-song-han']);
  });

  it('REQ-11-1: "Đà Nẵng" finds all 7 places whose names contain it, in seed order (the caller cuts the list)', async () => {
    const found = await seeded.autocompletePlaces({
      query: 'Đà Nẵng',
      near: DA_NANG_CENTRE,
    });

    expect(placeIds(found)).toEqual([
      'fake-bao-tang-da-nang',
      'fake-bao-tang-dieu-khac-cham-da-nang',
      'fake-bao-tang-my-thuat-da-nang',
      'fake-ga-da-nang',
      'fake-san-bay-quoc-te-da-nang',
      'fake-nha-tho-chinh-toa-da-nang',
      'fake-trung-tam-hanh-chinh-da-nang',
    ]);
  });

  it('REQ-11-1: "zzqx" finds nothing in the seed places', async () => {
    await expect(
      seeded.autocompletePlaces({ query: 'zzqx', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([]);
  });
});

describe('REQ-11-3 FakeMapProvider.getPlace with the seed places', () => {
  const seeded = new FakeMapProvider(FAKE_PLACES);

  it('REQ-11-3: fake-cau-rong is Cầu Rồng at 16.0611, 108.2272', async () => {
    await expect(seeded.getPlace('fake-cau-rong')).resolves.toEqual({
      placeId: 'fake-cau-rong',
      name: 'Cầu Rồng',
      address: 'Phường Hải Châu, Thành phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
  });

  it('REQ-11-3: fake-unknown-place and auto:RAkPcicm-Z3d_NQ are not known', async () => {
    await expect(seeded.getPlace('fake-unknown-place')).resolves.toBeNull();
    await expect(seeded.getPlace('auto:RAkPcicm-Z3d_NQ')).resolves.toBeNull();
  });
});

describe('FakeMapProvider', () => {
  const provider = new FakeMapProvider([BRIDGE_PLACE, BEACH_PLACE]);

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
