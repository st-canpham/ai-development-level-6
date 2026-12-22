import { describe, expect, it } from 'vitest';
import { initialMapViewState, userMapViewState, vietmapStyleUrl } from './map';

// OpenSpec change switch-map-to-vietmap (PBI-41): the pure helpers that decide
// which style the map loads and which view it takes.

// The raster style of VietMap: MapLibre cannot parse the tiles of its vector
// styles (`maps/styles/tm/style.json` was the first choice).
const STYLE_URL = 'https://maps.vietmap.vn/api/maps/raster/styles.json';

describe('REQ-41-1 VietMap map on the map page', () => {
  it('REQ-41-1: builds the style URL with the tilemap key tm-key-123', () => {
    expect(vietmapStyleUrl('tm-key-123')).toBe(
      'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123',
    );
  });

  it('REQ-41-1: encodes the key `a b&c=d` in the style URL', () => {
    expect(vietmapStyleUrl('a b&c=d')).toBe(
      'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=a%20b%26c%3Dd',
    );
  });

  it('REQ-41-1: drops the 2 spaces on each side of the key', () => {
    expect(vietmapStyleUrl('  tm-key-123  ')).toBe(
      'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123',
    );
  });

  it.each([
    ['a tab and a newline around the key', '\ttm-key-123\n', 'tm-key-123'],
    ['a space inside the key (kept, encoded)', ' a b ', 'a%20b'],
    ['a key of one character', 'k', 'k'],
    ['`?`, `#`, `/` and `+` in the key', 'a?b#c/d+e', 'a%3Fb%23c%2Fd%2Be'],
  ])('REQ-41-1: trims first, then encodes: %s', (_label, key, encoded) => {
    expect(vietmapStyleUrl(key)).toBe(`${STYLE_URL}?apikey=${encoded}`);
  });

  it('REQ-41-1: opens on the Vietnam overview, longitude first', () => {
    expect(initialMapViewState()).toEqual({
      longitude: 106,
      latitude: 16,
      zoom: 5,
    });
  });
});

describe('REQ-41-2 notice when the tilemap key is missing', () => {
  it('REQ-41-2: has no style URL for the empty key', () => {
    expect(vietmapStyleUrl('')).toBeNull();
  });

  it('REQ-41-2: has no style URL for a key of 3 spaces', () => {
    expect(vietmapStyleUrl('   ')).toBeNull();
  });

  it.each([
    ['1 space', ' '],
    ['a tab', '\t'],
    ['a newline', '\n'],
    ['a space, a tab and a newline', ' \t\n'],
  ])('REQ-41-2: has no style URL for a key of only %s', (_label, key) => {
    expect(vietmapStyleUrl(key)).toBeNull();
  });
});

describe('REQ-41-5 map moves to the position of the person', () => {
  it('REQ-41-5: centres on Ha Noi (21.0285, 105.8542) at zoom 13', () => {
    expect(userMapViewState({ lat: 21.0285, lng: 105.8542 })).toEqual({
      longitude: 105.8542,
      latitude: 21.0285,
      zoom: 13,
    });
  });

  it.each([
    ['the south-west corner', 8, 102],
    ['the north-east corner', 23.5, 110],
    ['the north-west corner', 23.5, 102],
    ['the south-east corner', 8, 110],
    ['the south edge', 8, 105],
    ['the north edge', 23.5, 105],
    ['the west edge', 16, 102],
    ['the east edge', 16, 110],
    ['just inside the south edge', 8.0001, 105],
    ['just inside the north edge', 23.4999, 105],
    ['just inside the west edge', 16, 102.0001],
    ['just inside the east edge', 16, 109.9999],
  ])(
    'REQ-41-5: %s of the Vietnam box (%d, %d) is inside',
    (_label, lat, lng) => {
      expect(userMapViewState({ lat, lng })).toEqual({
        longitude: lng,
        latitude: lat,
        zoom: 13,
      });
    },
  );
});

describe('REQ-41-6 map stays on the overview without a position', () => {
  it('REQ-41-6: has no view for Bangkok (13.7563, 100.5018)', () => {
    expect(userMapViewState({ lat: 13.7563, lng: 100.5018 })).toBeNull();
  });

  it('REQ-41-6: has no view for Singapore (1.3521, 103.8198)', () => {
    expect(userMapViewState({ lat: 1.3521, lng: 103.8198 })).toBeNull();
  });

  it.each([
    ['south', 7.9999, 105],
    ['north', 23.5001, 105],
    ['west', 16, 101.9999],
    ['east', 16, 110.0001],
  ])(
    'REQ-41-6: has no view just outside the %s edge (%d, %d)',
    (_label, lat, lng) => {
      expect(userMapViewState({ lat, lng })).toBeNull();
    },
  );

  it.each([
    ['latitude and longitude swapped for Ha Noi', 105.8542, 21.0285],
    ['the origin', 0, 0],
    ['south and west of the box', 7.9999, 101.9999],
    ['north and east of the box', 23.5001, 110.0001],
    ['the southern hemisphere at a Vietnam longitude', -16, 106],
    ['the western hemisphere at a Vietnam latitude', 16, -106],
  ])('REQ-41-6: has no view for %s (%d, %d)', (_label, lat, lng) => {
    expect(userMapViewState({ lat, lng })).toBeNull();
  });
});
