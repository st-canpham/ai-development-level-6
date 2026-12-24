'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { Trip } from '@travel/shared';
import { formatTripDayDate } from '@shared/utils/trip-dates';

interface TripDaysProps {
  trip: Pick<Trip, 'dayCount' | 'startDate'>;
}

/**
 * One section per day of the trip, headed "Ngày 1" to "Ngày N", with the
 * calendar date ("Ngày 1 · 15/01/2027") when the trip has a start date.
 * No day holds a place yet (#47).
 */
export const TripDays = ({ trip }: TripDaysProps) => {
  const t = useTranslations('trips.detail');
  const id = useId();
  const dayNumbers = Array.from(
    { length: trip.dayCount },
    (_, index) => index + 1,
  );

  return (
    <div className="flex flex-col gap-4">
      {dayNumbers.map((number) => (
        <section
          key={number}
          aria-labelledby={`${id}-day-${number}`}
          className="flex flex-col gap-2 rounded-lg border p-4"
        >
          <h2 id={`${id}-day-${number}`} className="text-lg font-semibold">
            {trip.startDate === null
              ? t('day', { number })
              : t('dayWithDate', {
                  number,
                  date: formatTripDayDate(trip.startDate, number),
                })}
          </h2>
          <p className="text-sm text-muted-foreground">{t('noPlaces')}</p>
        </section>
      ))}
    </div>
  );
};
