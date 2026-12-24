'use client';

import { useSessionLoad } from '@shared/hooks/useSessionLoad';
import { TripService } from '@shared/services/trip.service';
import { TripListView } from './TripListView';

const tripService = new TripService();

const loadTrips = (signal: AbortSignal) => tripService.listTrips(signal);

/**
 * The person's trips on `/trips`. It starts the guest session, loads the
 * trips with TripService and shows the list, the empty state or the load error
 * with its retry.
 */
export const TripList = () => {
  const { state, reload } = useSessionLoad(loadTrips);

  return (
    <TripListView
      status={state.status}
      trips={state.status === 'loaded' ? state.data : []}
      onRetry={reload}
    />
  );
};
