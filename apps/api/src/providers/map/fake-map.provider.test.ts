import { describe, expect, it } from 'vitest';
import { FakeMapProvider } from './fake-map.provider';
import { FAKE_CITIES, FAKE_PLACES } from './fake-places';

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

// OpenSpec change trips-city-destination (PBI-46): the fake provider as the
// api builds it, `new FakeMapProvider(FAKE_PLACES, FAKE_CITIES)`.
describe('REQ-46-8 the fixed cities of the fake map provider', () => {
  it('REQ-46-8: the 4 cities of the design, in this order', () => {
    expect(FAKE_CITIES).toEqual([
      {
        placeId: 'fake-thanh-pho-da-lat',
        name: 'Thành phố Đà Lạt',
        address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
        location: { lat: 11.9521, lng: 108.4458 },
      },
      {
        placeId: 'fake-thanh-pho-da-nang',
        name: 'Thành phố Đà Nẵng',
        address: 'Thành phố Đà Nẵng',
        location: { lat: 16.0771, lng: 108.2232 },
      },
      {
        placeId: 'fake-thanh-pho-hoi-an',
        name: 'Thành phố Hội An',
        address: 'Thành phố Hội An, Tỉnh Quảng Nam',
        location: { lat: 15.8795, lng: 108.3326 },
      },
      {
        placeId: 'fake-tinh-lam-dong',
        name: 'Tỉnh Lâm Đồng',
        address: 'Tỉnh Lâm Đồng',
        location: { lat: 11.936, lng: 108.4431 },
      },
    ]);
  });

  it('REQ-46-8: no place id is both a place and a city', () => {
    const cityIds = new Set(placeIds(FAKE_CITIES));

    expect(placeIds(FAKE_PLACES).filter((id) => cityIds.has(id))).toEqual([]);
  });
});

describe('REQ-46-8 FakeMapProvider.autocompletePlaces with type "city"', () => {
  const seeded = new FakeMapProvider(FAKE_PLACES, FAKE_CITIES);
  const citySearch = (query: string) =>
    seeded.autocompletePlaces({ query, near: DA_NANG_CENTRE, type: 'city' });

  it('REQ-46-8: "đà lạt" finds only Thành phố Đà Lạt, without a café or a market', async () => {
    expect(asSuggestions(await citySearch('đà lạt'))).toEqual([
      {
        placeId: 'fake-thanh-pho-da-lat',
        name: 'Thành phố Đà Lạt',
        address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
      },
    ]);
  });

  it('REQ-46-8: "đà nẵng" finds only Thành phố Đà Nẵng, none of the 7 places named after it', async () => {
    expect(asSuggestions(await citySearch('đà nẵng'))).toEqual([
      {
        placeId: 'fake-thanh-pho-da-nang',
        name: 'Thành phố Đà Nẵng',
        address: 'Thành phố Đà Nẵng',
      },
    ]);
  });

  it('REQ-46-8: "cầu rồng" (a bridge, not a city) finds nothing', async () => {
    await expect(citySearch('cầu rồng')).resolves.toEqual([]);
  });

  it('REQ-46-8: "  THÀNH PHỐ  " finds the 3 cities in the order they were given (spaces and letter case ignored)', async () => {
    expect(placeIds(await citySearch('  THÀNH PHỐ  '))).toEqual([
      'fake-thanh-pho-da-lat',
      'fake-thanh-pho-da-nang',
      'fake-thanh-pho-hoi-an',
    ]);
  });

  it('REQ-46-8: "lâm đồng" finds the province by its name, not the city by its address', async () => {
    expect(placeIds(await citySearch('lâm đồng'))).toEqual([
      'fake-tinh-lam-dong',
    ]);
  });

  it('REQ-46-8: a provider built without cities finds nothing in a city search', async () => {
    await expect(
      new FakeMapProvider(FAKE_PLACES).autocompletePlaces({
        query: 'đà nẵng',
        near: DA_NANG_CENTRE,
        type: 'city',
      }),
    ).resolves.toEqual([]);
  });
});

describe('REQ-46-8 FakeMapProvider with cities, search without a type', () => {
  const seeded = new FakeMapProvider(FAKE_PLACES, FAKE_CITIES);

  it('REQ-46-8: "đà lạt" finds the café and the market, and not Thành phố Đà Lạt', async () => {
    const found = await seeded.autocompletePlaces({
      query: 'đà lạt',
      near: DA_NANG_CENTRE,
    });

    expect(found.map((place) => place.name)).toEqual([
      'Cà phê Đà Lạt Mộng Mơ',
      'Chợ Đà Lạt',
    ]);
  });

  it('REQ-46-8: "Đà Nẵng" still finds the same 7 places in seed order, without Thành phố Đà Nẵng', async () => {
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

  it('REQ-46-8: "thành phố" and "tỉnh lâm đồng" find nothing', async () => {
    await expect(
      seeded.autocompletePlaces({ query: 'thành phố', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([]);
    await expect(
      seeded.autocompletePlaces({
        query: 'tỉnh lâm đồng',
        near: DA_NANG_CENTRE,
      }),
    ).resolves.toEqual([]);
  });
});

describe('REQ-46-8 FakeMapProvider.getPlace with cities', () => {
  const seeded = new FakeMapProvider(FAKE_PLACES, FAKE_CITIES);

  it('REQ-46-8: fake-thanh-pho-da-lat is Thành phố Đà Lạt at 11.9521, 108.4458', async () => {
    await expect(seeded.getPlace('fake-thanh-pho-da-lat')).resolves.toEqual({
      placeId: 'fake-thanh-pho-da-lat',
      name: 'Thành phố Đà Lạt',
      address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
      location: { lat: 11.9521, lng: 108.4458 },
    });
  });

  it('REQ-46-8: fake-cau-rong is still Cầu Rồng, and fake-unknown-place is not known', async () => {
    await expect(seeded.getPlace('fake-cau-rong')).resolves.toEqual({
      placeId: 'fake-cau-rong',
      name: 'Cầu Rồng',
      address: 'Phường Hải Châu, Thành phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
    await expect(seeded.getPlace('fake-unknown-place')).resolves.toBeNull();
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
