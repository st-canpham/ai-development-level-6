const RESOURCES = {
  health: 'health',
  auth: 'auth',
  me: 'me',
  places: 'places',
  trips: 'trips',
};

export const ENDPOINT = {
  health: {
    index: `${RESOURCES.health}`,
  },
  auth: {
    guest: `${RESOURCES.auth}/guest`,
    google: `${RESOURCES.auth}/google`,
    refresh: `${RESOURCES.auth}/refresh`,
    logout: `${RESOURCES.auth}/logout`,
  },
  me: {
    index: `${RESOURCES.me}`,
  },
  places: {
    autocomplete: `${RESOURCES.places}/autocomplete`,
    details: `${RESOURCES.places}/:placeId`,
  },
  trips: {
    index: `${RESOURCES.trips}`,
    details: `${RESOURCES.trips}/:tripId`,
  },
};
