import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeMapProvider } from './fake-map.provider';
import { createMapProvider } from './map-provider.module';
import { VietmapMapProvider } from './vietmap-map.provider';

// OpenSpec change add-place-search (PBI-11): which adapter stands behind the
// MAP_PROVIDER port. The global `fetch` is stubbed, so VietMap is never
// called.

const DA_NANG_CENTRE = { lat: 16.0471, lng: 108.2208 };
const VIETMAP_HOST = 'maps.vietmap.vn';
/** Field names of VietMap answers (snake case, as VietMap sends them). */
const REF_ID = 'ref_id';

const stubFetch = () => {
  const fetchFn = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(
        JSON.stringify([
          { [REF_ID]: 'auto:RAkPcicm-Z3d_NQ', name: 'Cầu Rồng', address: 'A' },
        ]),
        { status: 200 },
      ),
    ),
  );
  vi.stubGlobal('fetch', fetchFn);
  return fetchFn;
};

const requestedUrls = (fetchFn: ReturnType<typeof stubFetch>): URL[] =>
  fetchFn.mock.calls.map(
    ([input]) => new URL(input instanceof Request ? input.url : String(input)),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('REQ-11-6 createMapProvider', () => {
  it('REQ-11-6: `fake` without a key gives the fake provider with its seed places', async () => {
    const provider = createMapProvider({
      provider: 'fake',
      vietmapApiKey: undefined,
    });

    expect(provider).toBeInstanceOf(FakeMapProvider);
    await expect(provider.getPlace('fake-cau-rong')).resolves.toEqual({
      placeId: 'fake-cau-rong',
      name: 'Cầu Rồng',
      address: 'Phường Hải Châu, Thành phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
  });

  it('REQ-11-6: `fake` with VIETMAP_API_KEY set still gives the fake provider, and sends 0 requests to maps.vietmap.vn', async () => {
    const fetchFn = stubFetch();

    const provider = createMapProvider({
      provider: 'fake',
      vietmapApiKey: 'test-services-key',
    });
    const found = await provider.autocompletePlaces({
      query: 'cầu rồng',
      near: DA_NANG_CENTRE,
    });

    expect(provider).toBeInstanceOf(FakeMapProvider);
    expect(found.map((place) => place.placeId)).toEqual(['fake-cau-rong']);
    expect(fetchFn).toHaveBeenCalledTimes(0);
  });

  it('REQ-11-6: `vietmap` with a key gives the VietMap adapter, which calls VietMap with that key (REQ-11-7)', async () => {
    const fetchFn = stubFetch();

    const provider = createMapProvider({
      provider: 'vietmap',
      vietmapApiKey: 'test-services-key',
    });

    expect(provider).toBeInstanceOf(VietmapMapProvider);
    expect(provider).not.toBeInstanceOf(FakeMapProvider);
    await expect(
      provider.autocompletePlaces({ query: 'cầu rồng', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([
      { placeId: 'auto:RAkPcicm-Z3d_NQ', name: 'Cầu Rồng', address: 'A' },
    ]);
    const urls = requestedUrls(fetchFn);
    expect(urls.map((url) => url.hostname)).toEqual([VIETMAP_HOST]);
    expect(urls.map((url) => url.searchParams.get('apikey'))).toEqual([
      'test-services-key',
    ]);
  });

  it.each([
    ['unset', undefined],
    ['""', ''],
    ['"   " (3 spaces)', '   '],
  ])(
    'REQ-11-6: `vietmap` with VIETMAP_API_KEY %s gives no provider: an error naming VIETMAP_API_KEY',
    (_label, vietmapApiKey) => {
      stubFetch();

      expect(() =>
        createMapProvider({ provider: 'vietmap', vietmapApiKey }),
      ).toThrow(/VIETMAP_API_KEY/);
    },
  );
});
