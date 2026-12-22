/** `loading` until the first load, `failed` when an error came before it. */
export type MapLoadStatus = 'loading' | 'ready' | 'failed';

/** What the map library reports: its first complete load, or an error. */
export type MapLoadEvent = 'load' | 'error';

// Stub (L6 commit order): replaced by the implementation commit.
const notImplemented = (...args: unknown[]): never => {
  throw new Error('not implemented', { cause: args });
};

/** Status of the map after `event`; an error after `ready` changes nothing. */
export const nextMapLoadStatus = (
  status: MapLoadStatus,
  event: MapLoadEvent,
): MapLoadStatus => notImplemented(status, event);
