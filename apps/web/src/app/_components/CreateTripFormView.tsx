'use client';

import { useId, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import {
  TRIP_DAY_COUNT_MAX,
  TRIP_DAY_COUNT_MIN,
  type PlaceSuggestion,
} from '@travel/shared';
import { RetryAlert } from '@shared/components/common';
import { Button } from '@shared/components/ui/button';
import { Input } from '@shared/components/ui/input';
import { Label } from '@shared/components/ui/label';
import type { TripDatesError } from '@shared/utils/trip-dates';
import { DestinationCombobox } from './DestinationCombobox';

/** The boxes of the create form as typed. Dates are `YYYY-MM-DD` or `''`. */
export interface CreateTripFormValues {
  destinationText: string;
  startDate: string;
  endDate: string;
  dayCount: string;
}

/** The field errors on show, as keys of `trips.create.errors`. */
export interface CreateTripFormErrors {
  destination?: 'destinationRequired';
  dates?: TripDatesError;
}

interface CreateTripFormViewProps {
  values: CreateTripFormValues;
  suggestions: PlaceSuggestion[];
  /** A destination search answered with no suggestion. */
  hasNoResults: boolean;
  /** The destination search failed: the alert with "Thử lại" shows. */
  hasSuggestionsError: boolean;
  /**
   * The days of the chosen dates when both are set: "3 ngày" shows and the
   * "Số ngày" box is hidden. null while no date is chosen: the box shows.
   */
  rangeDayCount: number | null;
  errors: CreateTripFormErrors;
  /** `POST /trips` failed: the alert with "Thử lại" shows. */
  hasSaveError: boolean;
  isSaving: boolean;
  onDestinationTextChange: (text: string) => void;
  onDestinationSelect: (suggestion: PlaceSuggestion) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onDayCountChange: (value: string) => void;
  onRetrySuggestions: () => void;
  onSubmit: () => void;
}

const DAY_LIMITS = { min: TRIP_DAY_COUNT_MIN, max: TRIP_DAY_COUNT_MAX };

/** The create form of the home page: every element, no state of its own. */
export const CreateTripFormView = ({
  values,
  suggestions,
  hasNoResults,
  hasSuggestionsError,
  rangeDayCount,
  errors,
  hasSaveError,
  isSaving,
  onDestinationTextChange,
  onDestinationSelect,
  onStartDateChange,
  onEndDateChange,
  onDayCountChange,
  onRetrySuggestions,
  onSubmit,
}: CreateTripFormViewProps) => {
  const t = useTranslations('trips');
  const id = useId();
  const destinationErrorId = `${id}-destination-error`;
  const datesErrorId = `${id}-dates-error`;
  const hasDatesError = errors.dates !== undefined;
  const hasDayCountError = errors.dates === 'dayCountRange';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      noValidate
      aria-label={t('create.formLabel')}
      className="flex w-full flex-col gap-4 text-left"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-col gap-2">
        <DestinationCombobox
          text={values.destinationText}
          suggestions={suggestions}
          hasNoResults={hasNoResults}
          isInvalid={errors.destination !== undefined}
          errorId={errors.destination ? destinationErrorId : undefined}
          onTextChange={onDestinationTextChange}
          onSelect={onDestinationSelect}
        />
        {errors.destination && (
          <p id={destinationErrorId} className="text-sm text-destructive">
            {t(`create.errors.${errors.destination}`)}
          </p>
        )}
        {hasSuggestionsError && (
          <RetryAlert
            message={t('create.suggestionsError')}
            retryLabel={t('retry')}
            onRetry={onRetrySuggestions}
          />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-start-date`}>
            {t('create.startDateLabel')}
          </Label>
          <Input
            id={`${id}-start-date`}
            type="date"
            value={values.startDate}
            aria-invalid={hasDatesError && !hasDayCountError}
            aria-describedby={hasDatesError ? datesErrorId : undefined}
            onChange={(event) => {
              onStartDateChange(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-end-date`}>{t('create.endDateLabel')}</Label>
          <Input
            id={`${id}-end-date`}
            type="date"
            value={values.endDate}
            aria-invalid={hasDatesError && !hasDayCountError}
            aria-describedby={hasDatesError ? datesErrorId : undefined}
            onChange={(event) => {
              onEndDateChange(event.target.value);
            }}
          />
        </div>
      </div>
      {rangeDayCount === null ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-day-count`}>{t('create.dayCountLabel')}</Label>
          <Input
            id={`${id}-day-count`}
            type="number"
            inputMode="numeric"
            min={TRIP_DAY_COUNT_MIN}
            max={TRIP_DAY_COUNT_MAX}
            step={1}
            value={values.dayCount}
            aria-invalid={hasDayCountError}
            aria-describedby={hasDayCountError ? datesErrorId : undefined}
            onChange={(event) => {
              onDayCountChange(event.target.value);
            }}
          />
        </div>
      ) : (
        <p className="text-sm font-medium">
          {t('dayCount', { count: rangeDayCount })}
        </p>
      )}
      {errors.dates && (
        <p id={datesErrorId} className="text-sm text-destructive">
          {t(`create.errors.${errors.dates}`, DAY_LIMITS)}
        </p>
      )}
      {hasSaveError && (
        <RetryAlert
          message={t('create.saveError')}
          retryLabel={t('retry')}
          onRetry={onSubmit}
        />
      )}
      <Button type="submit" size="lg" disabled={isSaving}>
        {t('create.submit')}
      </Button>
    </form>
  );
};
