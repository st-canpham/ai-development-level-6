import { describe, expect, it } from 'vitest';
import { nextMapLoadStatus } from './map-load-status';

// OpenSpec change switch-map-to-vietmap (PBI-41): the load status behind
// `aria-busy` and the `loadError` alert (design.md, flow 4).

describe('REQ-41-3 notice when the map cannot load', () => {
  it('REQ-41-3: loading + load becomes ready (the map finished loading)', () => {
    expect(nextMapLoadStatus('loading', 'load')).toBe('ready');
  });

  it('REQ-41-3: loading + error becomes failed (the alert is shown)', () => {
    expect(nextMapLoadStatus('loading', 'error')).toBe('failed');
  });

  it('REQ-41-3: failed + error stays failed', () => {
    expect(nextMapLoadStatus('failed', 'error')).toBe('failed');
  });

  // VietMap serves the style to any key and refuses only the tiles, and the
  // map library still reports its first load after every tile failed: the
  // load must not clear the alert.
  it('REQ-41-3: failed + load stays failed (the alert stays after the first load)', () => {
    expect(nextMapLoadStatus('failed', 'load')).toBe('failed');
  });

  it('REQ-41-3: ready + error stays ready (no alert after the map is ready)', () => {
    expect(nextMapLoadStatus('ready', 'error')).toBe('ready');
  });

  it('REQ-41-3: ready + load stays ready', () => {
    expect(nextMapLoadStatus('ready', 'load')).toBe('ready');
  });

  it('REQ-41-3: a style that cannot be fetched (error, then nothing) ends failed', () => {
    expect(nextMapLoadStatus('loading', 'error')).toBe('failed');
    expect(
      nextMapLoadStatus(nextMapLoadStatus('loading', 'error'), 'error'),
    ).toBe('failed');
  });

  it('REQ-41-3: a wrong key (2 tiles answer 401, then the first load) ends failed', () => {
    const afterFirstTile = nextMapLoadStatus('loading', 'error');
    const afterSecondTile = nextMapLoadStatus(afterFirstTile, 'error');

    expect(afterFirstTile).toBe('failed');
    expect(afterSecondTile).toBe('failed');
    expect(nextMapLoadStatus(afterSecondTile, 'load')).toBe('failed');
  });

  it('REQ-41-3: the alert stays after the first load (a tile error while loading, then the load, ends failed)', () => {
    const afterError = nextMapLoadStatus('loading', 'error');

    expect(afterError).toBe('failed');
    expect(nextMapLoadStatus(afterError, 'load')).toBe('failed');
  });

  it('REQ-41-3: a tile error after the first load keeps the map ready', () => {
    const afterLoad = nextMapLoadStatus('loading', 'load');

    expect(afterLoad).toBe('ready');
    expect(nextMapLoadStatus(afterLoad, 'error')).toBe('ready');
  });
});
