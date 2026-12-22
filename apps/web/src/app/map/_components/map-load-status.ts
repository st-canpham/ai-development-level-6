/**
 * `loading` until the first load or the first error. `failed` once an error
 * came before the first load: the alert stays, also after that load. `ready`
 * when the first load came with no error before it.
 */
export type MapLoadStatus = 'loading' | 'ready' | 'failed';

/** What the map library reports: its first complete load, or an error. */
export type MapLoadEvent = 'load' | 'error';

/**
 * Status of the map after `event`. `ready` and `failed` are final: an error
 * after `ready` shows no alert, and a load after `failed` keeps the alert
 * (the map library reports its first load even when every tile failed).
 */
export const nextMapLoadStatus = (
  status: MapLoadStatus,
  event: MapLoadEvent,
): MapLoadStatus => {
  if (status !== 'loading') {
    return status;
  }
  return event === 'load' ? 'ready' : 'failed';
};
