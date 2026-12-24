'use client';

import { useId, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import {
  TRIP_DAY_COUNT_MAX,
  TRIP_DAY_COUNT_MIN,
  TRIP_NAME_MAX_LENGTH,
  TRIP_START_DATE_MAX,
  TRIP_START_DATE_MIN,
} from '@travel/shared';
import { DatePicker } from '@shared/components/common';
import { Button } from '@shared/components/ui/button';
import { Input } from '@shared/components/ui/input';
import { Label } from '@shared/components/ui/label';

/** The boxes of the edit form as typed. `startDate` is `YYYY-MM-DD` or `''`. */
export interface TripEditFormValues {
  name: string;
  dayCount: string;
  startDate: string;
}

/** The field errors on show, as keys of `trips.detail.editForm.errors`. */
export interface TripEditFormErrors {
  name?: 'nameInvalid';
  dayCount?: 'dayCountRange';
}

interface TripEditFormProps {
  values: TripEditFormValues;
  errors: TripEditFormErrors;
  isSaving: boolean;
  onNameChange: (value: string) => void;
  onDayCountChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

/** The edit form of a trip: name, number of days, start date, "Lưu", "Huỷ". */
export const TripEditForm = ({
  values,
  errors,
  isSaving,
  onNameChange,
  onDayCountChange,
  onStartDateChange,
  onSubmit,
  onCancel,
}: TripEditFormProps) => {
  const t = useTranslations('trips.detail.editForm');
  const id = useId();
  const nameErrorId = `${id}-name-error`;
  const dayCountErrorId = `${id}-day-count-error`;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      noValidate
      aria-label={t('formLabel')}
      className="flex flex-col gap-4 rounded-lg border p-4"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>{t('nameLabel')}</Label>
        <Input
          id={`${id}-name`}
          type="text"
          value={values.name}
          aria-invalid={errors.name !== undefined}
          aria-describedby={errors.name ? nameErrorId : undefined}
          onChange={(event) => {
            onNameChange(event.target.value);
          }}
        />
        {errors.name && (
          <p id={nameErrorId} className="text-sm text-destructive">
            {t(`errors.${errors.name}`, { max: TRIP_NAME_MAX_LENGTH })}
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-day-count`}>{t('dayCountLabel')}</Label>
          <Input
            id={`${id}-day-count`}
            type="number"
            inputMode="numeric"
            min={TRIP_DAY_COUNT_MIN}
            max={TRIP_DAY_COUNT_MAX}
            step={1}
            value={values.dayCount}
            aria-invalid={errors.dayCount !== undefined}
            aria-describedby={errors.dayCount ? dayCountErrorId : undefined}
            onChange={(event) => {
              onDayCountChange(event.target.value);
            }}
          />
          {errors.dayCount && (
            <p id={dayCountErrorId} className="text-sm text-destructive">
              {t(`errors.${errors.dayCount}`, {
                min: TRIP_DAY_COUNT_MIN,
                max: TRIP_DAY_COUNT_MAX,
              })}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-start-date`}>{t('startDateLabel')}</Label>
          <DatePicker
            id={`${id}-start-date`}
            label={t('startDateLabel')}
            clearLabel={t('clearStartDate')}
            value={values.startDate}
            min={TRIP_START_DATE_MIN}
            max={TRIP_START_DATE_MAX}
            onChange={onStartDateChange}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={isSaving}>
          {t('save')}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
};
