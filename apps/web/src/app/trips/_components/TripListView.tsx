import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { Trip } from '@travel/shared';
import { RetryAlert } from '@shared/components/common';
import { Card, CardContent } from '@shared/components/ui/card';

export type TripListStatus = 'loading' | 'loaded' | 'failed';

interface TripListViewProps {
  status: TripListStatus;
  /** The person's trips, the newest first; used when `status` is `loaded`. */
  trips: Trip[];
  onRetry: () => void;
}

/**
 * The trip list in each of its states: loading, the load error with "Thử
 * lại", the empty state, or one link per trip with the number of days. The
 * link is named with the trip name, else the destination's name, else "Chuyến
 * đi chưa đặt tên". The line with the destination's name shows only under a
 * trip that has its own name: an unnamed trip already carries it as its title.
 */
export const TripListView = ({ status, trips, onRetry }: TripListViewProps) => {
  const t = useTranslations('trips');

  if (status === 'loading') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }

  if (status === 'failed') {
    return (
      <RetryAlert
        message={t('loadError')}
        retryLabel={t('retry')}
        onRetry={onRetry}
      />
    );
  }

  if (trips.length === 0) {
    return <p className="text-muted-foreground">{t('list.empty')}</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {trips.map((trip) => (
        <li key={trip.id}>
          <Card>
            <CardContent className="flex flex-col gap-1">
              <Link
                href={`/trips/${trip.id}`}
                className="font-medium hover:underline"
              >
                {trip.name ?? trip.destination?.name ?? t('untitled')}
              </Link>
              {trip.name !== null && trip.destination !== null && (
                <p className="text-sm text-muted-foreground">
                  {trip.destination.name}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                {t('dayCount', { count: trip.dayCount })}
              </p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
};
