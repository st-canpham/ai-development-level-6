'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  UpdateTripRequestSchema,
  type Trip,
  type UpdateTripRequest,
} from '@travel/shared';
import { RetryAlert } from '@shared/components/common';
import { useSessionLoad } from '@shared/hooks/useSessionLoad';
import { TripService } from '@shared/services/trip.service';
import type { TripEditFormErrors, TripEditFormValues } from './TripEditForm';
import { TripNotFound } from './TripNotFound';
import { TripView } from './TripView';

interface TripDetailProps {
  /** The `tripId` of the URL, as typed: it may not be a UUID. */
  tripId: string;
}

/** A change or a delete of the trip that is running or has failed. */
type TripAction = 'save' | 'delete';

const EMPTY_EDIT_VALUES: TripEditFormValues = {
  name: '',
  dayCount: '',
  startDate: '',
};
const NO_EDIT_ERRORS: TripEditFormErrors = {};
const WHOLE_NUMBER = /^\d+$/;

const tripService = new TripService();

const toEditValues = (trip: Trip): TripEditFormValues => ({
  // An unnamed trip opens the form with an empty name.
  name: trip.name ?? '',
  dayCount: String(trip.dayCount),
  startDate: trip.startDate ?? '',
});

/**
 * The typed values as the body of `PATCH /trips/:tripId`, checked with the
 * schema the api uses, so the limits are written once (@travel/shared). The
 * name box of an unnamed trip left empty is not a field of the body: the trip
 * stays unnamed. An emptied name of a named trip is checked, and refused: a
 * `PATCH` cannot clear a name.
 */
const parseEditValues = (trip: Trip, values: TripEditFormValues) =>
  UpdateTripRequestSchema.safeParse({
    ...(trip.name === null && values.name.trim() === ''
      ? {}
      : { name: values.name }),
    dayCount: WHOLE_NUMBER.test(values.dayCount)
      ? Number(values.dayCount)
      : Number.NaN,
    startDate: values.startDate === '' ? null : values.startDate,
  });

/**
 * The fields of `next` that differ from `trip`: only those are sent. A name
 * absent from `next` (an unnamed trip left unnamed) is not a change.
 */
const changedFields = (
  trip: Trip,
  next: UpdateTripRequest,
): UpdateTripRequest => ({
  ...(next.name === undefined || next.name === trip.name
    ? {}
    : { name: next.name }),
  ...(next.dayCount === trip.dayCount ? {} : { dayCount: next.dayCount }),
  ...(next.startDate === trip.startDate ? {} : { startDate: next.startDate }),
});

/**
 * The `/trips/[tripId]` screen. It starts the guest session, loads the trip
 * with TripService (a 404 shows TripNotFound, another failure the load error
 * with its retry), and runs the edit form and the delete dialog.
 */
export const TripDetail = ({ tripId }: TripDetailProps) => {
  const t = useTranslations('trips');
  const router = useRouter();
  const loadTrip = useCallback(
    (signal: AbortSignal) => tripService.getTrip(tripId, signal),
    [tripId],
  );
  const { state, reload, setData } = useSessionLoad(loadTrip);
  // null while the edit form is closed.
  const [editValues, setEditValues] = useState<TripEditFormValues | null>(null);
  const [editErrors, setEditErrors] = useState(NO_EDIT_ERRORS);
  const [runningAction, setRunningAction] = useState<TripAction | null>(null);
  const [failedAction, setFailedAction] = useState<TripAction | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  if (state.status === 'loading') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }

  if (state.status === 'failed') {
    return tripService.isTripNotFound(state.error) ? (
      <TripNotFound />
    ) : (
      <RetryAlert
        message={t('loadError')}
        retryLabel={t('retry')}
        onRetry={reload}
      />
    );
  }

  const trip = state.data;

  const handleActionError = (action: TripAction) => (error: unknown) => {
    setRunningAction(null);
    if (tripService.isTripNotFound(error)) {
      // Deleted elsewhere, or no longer this person's: load it again (404).
      reload();
      return;
    }
    setFailedAction(action);
  };

  const changeEditValues = (changes: Partial<TripEditFormValues>) => {
    setEditValues((current) => ({
      ...(current ?? EMPTY_EDIT_VALUES),
      ...changes,
    }));
  };

  const closeEditForm = () => {
    setEditValues(null);
    setEditErrors(NO_EDIT_ERRORS);
  };

  const handleEdit = () => {
    setEditValues(toEditValues(trip));
    setEditErrors(NO_EDIT_ERRORS);
    setFailedAction(null);
  };

  const handleEditSubmit = () => {
    const parsed = parseEditValues(trip, editValues ?? toEditValues(trip));
    if (!parsed.success) {
      const invalidFields = parsed.error.issues.map((issue) => issue.path[0]);
      setEditErrors({
        name: invalidFields.includes('name') ? 'nameInvalid' : undefined,
        dayCount: invalidFields.includes('dayCount')
          ? 'dayCountRange'
          : undefined,
        startDate: invalidFields.includes('startDate')
          ? 'startDateInvalid'
          : undefined,
      });
      return;
    }
    setEditErrors(NO_EDIT_ERRORS);
    setFailedAction(null);
    const changes = changedFields(trip, parsed.data);
    if (Object.keys(changes).length === 0) {
      closeEditForm();
      return;
    }
    setRunningAction('save');
    tripService
      .updateTrip(trip.id, changes)
      .then((updated) => {
        setData(updated);
        setRunningAction(null);
        closeEditForm();
      })
      .catch(handleActionError('save'));
  };

  const handleEditCancel = () => {
    closeEditForm();
    setFailedAction(null);
  };

  const handleDelete = () => {
    setFailedAction(null);
    setIsDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    setFailedAction(null);
    setRunningAction('delete');
    tripService
      .deleteTrip(trip.id)
      .then(() => {
        // Stays "deleting" until the list replaces this page.
        router.push('/trips');
      })
      .catch((error: unknown) => {
        setIsDeleteDialogOpen(false);
        handleActionError('delete')(error);
      });
  };

  const handleRetrySave = () => {
    if (failedAction === 'delete') {
      handleDeleteConfirm();
      return;
    }
    handleEditSubmit();
  };

  return (
    <TripView
      trip={trip}
      isEditing={editValues !== null}
      editValues={editValues ?? EMPTY_EDIT_VALUES}
      editErrors={editErrors}
      isSaving={runningAction === 'save'}
      hasSaveError={failedAction !== null}
      isDeleteDialogOpen={isDeleteDialogOpen}
      isDeleting={runningAction === 'delete'}
      onEdit={handleEdit}
      onEditNameChange={(name) => {
        changeEditValues({ name });
      }}
      onEditDayCountChange={(dayCount) => {
        changeEditValues({ dayCount });
      }}
      onEditStartDateChange={(startDate) => {
        changeEditValues({ startDate });
      }}
      onEditSubmit={handleEditSubmit}
      onEditCancel={handleEditCancel}
      onRetrySave={handleRetrySave}
      onDelete={handleDelete}
      onDeleteConfirm={handleDeleteConfirm}
      onDeleteCancel={() => {
        setIsDeleteDialogOpen(false);
      }}
    />
  );
};
