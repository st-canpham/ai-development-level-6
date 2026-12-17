const RESOURCES = {
  health: 'health',
  auth: 'auth',
  me: 'me',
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
};
