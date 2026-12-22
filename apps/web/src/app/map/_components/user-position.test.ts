import { describe, expect, it } from 'vitest';
import { requestUserPosition, USER_POSITION_OPTIONS } from './user-position';

// OpenSpec change switch-map-to-vietmap (PBI-41): the one position request
// `/map` makes. Web unit tests have no DOM, so `navigator.geolocation` is
// replaced by a hand-made fake.

type Answer =
  | { kind: 'position'; latitude: number; longitude: number }
  | { kind: 'error'; code: number; message: string }
  | { kind: 'silent' };

interface FakeGeolocation {
  geolocation: Geolocation;
  /** The `options` argument of every `getCurrentPosition` call, in order. */
  currentPositionCalls: (PositionOptions | undefined)[];
  watchCalls: number;
}

const positionOf = (latitude: number, longitude: number) =>
  ({
    coords: {
      latitude,
      longitude,
      accuracy: 25,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: 1_766_361_600_000,
  }) as GeolocationPosition;

const errorOf = (code: number, message: string) =>
  ({
    code,
    message,
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3,
  }) as GeolocationPositionError;

/**
 * Stands in for `navigator.geolocation`: records every call and answers like a
 * browser does, after the call has returned.
 */
const fakeGeolocation = (answer: Answer): FakeGeolocation => {
  const fake: FakeGeolocation = {
    currentPositionCalls: [],
    watchCalls: 0,
    geolocation: {
      getCurrentPosition: (onSuccess, onError, options) => {
        fake.currentPositionCalls.push(options);
        queueMicrotask(() => {
          if (answer.kind === 'position') {
            onSuccess(positionOf(answer.latitude, answer.longitude));
          }
          if (answer.kind === 'error') {
            onError?.(errorOf(answer.code, answer.message));
          }
        });
      },
      watchPosition: () => {
        fake.watchCalls += 1;
        return 1;
      },
      clearWatch: () => undefined,
    },
  };
  return fake;
};

const HA_NOI: Answer = {
  kind: 'position',
  latitude: 21.0285,
  longitude: 105.8542,
};

describe('REQ-41-5 map moves to the position of the person', () => {
  it('REQ-41-5: asks the browser 1 time, 10000 ms limit, no high accuracy, up to 300000 ms old', async () => {
    const fake = fakeGeolocation(HA_NOI);

    await requestUserPosition(fake.geolocation);

    expect(fake.currentPositionCalls).toEqual([
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    ]);
    expect(USER_POSITION_OPTIONS).toEqual({
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 300000,
    });
  });

  it('REQ-41-5: does not track the person (watchPosition is never called)', async () => {
    const fake = fakeGeolocation(HA_NOI);

    await requestUserPosition(fake.geolocation);

    expect(fake.watchCalls).toBe(0);
    expect(fake.currentPositionCalls).toHaveLength(1);
  });

  it('REQ-41-5: resolves to { lat: 21.0285, lng: 105.8542 } for a person in Ha Noi', async () => {
    const fake = fakeGeolocation(HA_NOI);

    await expect(requestUserPosition(fake.geolocation)).resolves.toEqual({
      lat: 21.0285,
      lng: 105.8542,
    });
  });

  it.each([
    ['the south-west corner of the Vietnam box', 8, 102],
    ['the north-east corner of the Vietnam box', 23.5, 110],
    ['Bangkok, which the view helper then leaves out', 13.7563, 100.5018],
  ])(
    'REQ-41-5: returns the position of the browser as it is: %s (%d, %d)',
    async (_label, latitude, longitude) => {
      const fake = fakeGeolocation({ kind: 'position', latitude, longitude });

      await expect(requestUserPosition(fake.geolocation)).resolves.toEqual({
        lat: latitude,
        lng: longitude,
      });
    },
  );

  it('REQ-41-5: resolves when the browser answers before getCurrentPosition returns', async () => {
    const calls: (PositionOptions | undefined)[] = [];
    const geolocation: Geolocation = {
      getCurrentPosition: (onSuccess, _onError, options) => {
        calls.push(options);
        onSuccess(positionOf(21.0285, 105.8542));
      },
      watchPosition: () => 1,
      clearWatch: () => undefined,
    };

    await expect(requestUserPosition(geolocation)).resolves.toEqual({
      lat: 21.0285,
      lng: 105.8542,
    });
    expect(calls).toEqual([
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    ]);
  });
});

describe('REQ-41-6 map stays on the overview without a position', () => {
  it('REQ-41-6: resolves to null when the browser has no position API', async () => {
    await expect(requestUserPosition(undefined)).resolves.toBeNull();
  });

  it.each([
    [1, 'permission denied', 'User denied Geolocation'],
    [2, 'position unavailable', 'Position unavailable'],
    [3, 'no position within 10000 ms', 'Timeout expired'],
  ])(
    'REQ-41-6: resolves to null on error code %d (%s)',
    async (code, _label, message) => {
      const fake = fakeGeolocation({ kind: 'error', code, message });

      await expect(requestUserPosition(fake.geolocation)).resolves.toBeNull();
      expect(fake.currentPositionCalls).toEqual([
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
      ]);
      expect(fake.watchCalls).toBe(0);
    },
  );

  it('REQ-41-6: does not ask again after an error (1 call, no retry)', async () => {
    const fake = fakeGeolocation({
      kind: 'error',
      code: 3,
      message: 'Timeout expired',
    });

    await requestUserPosition(fake.geolocation);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fake.currentPositionCalls).toHaveLength(1);
  });
});
