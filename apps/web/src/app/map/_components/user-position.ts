import type { LatLng } from '@travel/shared';

/** One request, no tracking; a position up to 5 minutes old is accepted. */
export const USER_POSITION_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 10_000,
  maximumAge: 300_000,
};

/**
 * Asks the browser once for the person's position. Resolves to `null` when
 * the browser has no position API, the person denies the permission, or no
 * position comes within the time limit. The position is returned to the
 * caller only: it is never sent anywhere or stored.
 */
export const requestUserPosition = (
  geolocation: Geolocation | undefined,
): Promise<LatLng | null> =>
  new Promise((resolve) => {
    if (geolocation === undefined) {
      resolve(null);
      return;
    }
    geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      () => {
        resolve(null);
      },
      USER_POSITION_OPTIONS,
    );
  });
