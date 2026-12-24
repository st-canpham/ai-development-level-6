'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PlaceSuggestion } from '@travel/shared';
import { useAuth } from '@shared/contexts/AuthContext';
import { TripService } from '@shared/services/trip.service';
import { toTripDates } from '@shared/utils/trip-dates';
import { useDestinationSearch } from '../_hooks/useDestinationSearch';
import {
  CreateTripFormView,
  type CreateTripFormErrors,
  type CreateTripFormValues,
} from './CreateTripFormView';

const EMPTY_VALUES: CreateTripFormValues = {
  destinationText: '',
  startDate: '',
  endDate: '',
  dayCount: '',
};
const NO_ERRORS: CreateTripFormErrors = {};

const tripService = new TripService();

/**
 * The create form of the home page. It holds the typed values, searches
 * destinations as place search does (guest session first), checks the dates
 * with `toTripDates`, creates the trip with TripService and goes to
 * `/trips/<id>`.
 */
export const CreateTripForm = () => {
  const router = useRouter();
  const { ensureSession } = useAuth();
  const destinationSearch = useDestinationSearch();
  const [values, setValues] = useState(EMPTY_VALUES);
  // The suggestion picked from the list; typing in the box again drops it.
  const [destination, setDestination] = useState<PlaceSuggestion | null>(null);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [hasSaveError, setHasSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const dates = toTripDates(values);
  const rangeDayCount =
    'error' in dates || dates.startDate === null ? null : dates.dayCount;

  const handleDestinationTextChange = (text: string) => {
    setValues((current) => ({ ...current, destinationText: text }));
    setDestination(null);
    setErrors((current) => ({ ...current, destination: undefined }));
    destinationSearch.search(text);
  };

  const handleDestinationSelect = (suggestion: PlaceSuggestion) => {
    setValues((current) => ({ ...current, destinationText: suggestion.name }));
    setDestination(suggestion);
    setErrors((current) => ({ ...current, destination: undefined }));
    destinationSearch.clear();
  };

  const changeDates = (changes: Partial<CreateTripFormValues>) => {
    setValues((current) => ({ ...current, ...changes }));
    setErrors((current) => ({ ...current, dates: undefined }));
  };

  const handleSubmit = () => {
    const found: CreateTripFormErrors = {
      destination: destination === null ? 'destinationRequired' : undefined,
      dates: 'error' in dates ? dates.error : undefined,
    };
    setErrors(found);
    setHasSaveError(false);
    if (destination === null || 'error' in dates) {
      return;
    }
    const { startDate, dayCount } = dates;
    setIsSaving(true);
    ensureSession()
      .then(() =>
        tripService.createTrip({
          destinationPlaceId: destination.placeId,
          dayCount,
          ...(startDate === null ? {} : { startDate }),
        }),
      )
      .then((trip) => {
        // Stays "saving" until the trip page replaces the form.
        router.push(`/trips/${trip.id}`);
      })
      .catch(() => {
        setHasSaveError(true);
        setIsSaving(false);
      });
  };

  return (
    <CreateTripFormView
      values={values}
      suggestions={destinationSearch.suggestions}
      hasNoResults={
        destinationSearch.status === 'listed' &&
        destinationSearch.suggestions.length === 0
      }
      hasSuggestionsError={destinationSearch.status === 'failed'}
      rangeDayCount={rangeDayCount}
      errors={errors}
      hasSaveError={hasSaveError}
      isSaving={isSaving}
      onDestinationTextChange={handleDestinationTextChange}
      onDestinationSelect={handleDestinationSelect}
      onStartDateChange={(startDate) => {
        changeDates({ startDate });
      }}
      onEndDateChange={(endDate) => {
        changeDates({ endDate });
      }}
      onDayCountChange={(dayCount) => {
        changeDates({ dayCount });
      }}
      onRetrySuggestions={destinationSearch.retry}
      onSubmit={handleSubmit}
    />
  );
};
