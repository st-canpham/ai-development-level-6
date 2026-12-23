'use client';

import { TripListView } from './TripListView';

const handleNothing = () => undefined;

/**
 * The person's trips on `/trips`. It will start the guest session, load the
 * trips with TripService and show the list, the empty state or the load error
 * with its retry.
 */
export const TripList = () => (
  <TripListView status="loading" trips={[]} onRetry={handleNothing} />
);
