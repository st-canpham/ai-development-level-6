'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Trip } from '@travel/shared';
import { RetryAlert } from '@shared/components/common';
import type { TripEditFormErrors, TripEditFormValues } from './TripEditForm';
import { TripNotFound } from './TripNotFound';
import { TripView } from './TripView';

export type TripDetailStatus = 'loading' | 'loaded' | 'notFound' | 'failed';

interface TripDetailProps {
  /** The `tripId` of the URL, as typed: it may not be a UUID. */
  tripId: string;
}

const EMPTY_EDIT_VALUES: TripEditFormValues = {
  name: '',
  dayCount: '',
  startDate: '',
};
const NO_EDIT_ERRORS: TripEditFormErrors = {};

const handleNothing = () => undefined;

/**
 * The `/trips/[tripId]` screen. It will start the guest session, load the
 * trip with TripService (a 404 shows TripNotFound, another failure the load
 * error with its retry), and run the edit form and the delete dialog.
 */
export const TripDetail = ({ tripId }: TripDetailProps) => {
  const t = useTranslations('trips');
  const [status] = useState<TripDetailStatus>('loading');
  const [trip] = useState<Trip | null>(null);

  if (status === 'notFound') {
    return <TripNotFound />;
  }

  if (status === 'failed') {
    return (
      <RetryAlert
        message={t('loadError')}
        retryLabel={t('retry')}
        onRetry={handleNothing}
      />
    );
  }

  if (status === 'loading' || trip === null) {
    return (
      <p
        role="status"
        data-trip-id={tripId}
        className="text-sm text-muted-foreground"
      >
        {t('loading')}
      </p>
    );
  }

  return (
    <TripView
      trip={trip}
      isEditing={false}
      editValues={EMPTY_EDIT_VALUES}
      editErrors={NO_EDIT_ERRORS}
      isSaving={false}
      hasSaveError={false}
      isDeleteDialogOpen={false}
      isDeleting={false}
      onEdit={handleNothing}
      onEditNameChange={handleNothing}
      onEditDayCountChange={handleNothing}
      onEditStartDateChange={handleNothing}
      onEditSubmit={handleNothing}
      onEditCancel={handleNothing}
      onRetrySave={handleNothing}
      onDelete={handleNothing}
      onDeleteConfirm={handleNothing}
      onDeleteCancel={handleNothing}
    />
  );
};
