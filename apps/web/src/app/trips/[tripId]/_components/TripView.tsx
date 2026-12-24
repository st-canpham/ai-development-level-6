'use client';

import { useTranslations } from 'next-intl';
import { Pencil, Trash2 } from 'lucide-react';
import type { Trip } from '@travel/shared';
import { RetryAlert } from '@shared/components/common';
import { Button } from '@shared/components/ui/button';
import { DeleteTripDialog } from './DeleteTripDialog';
import { TripDays } from './TripDays';
import {
  TripEditForm,
  type TripEditFormErrors,
  type TripEditFormValues,
} from './TripEditForm';

interface TripViewProps {
  trip: Trip;
  /** The edit form shows in place of "Sửa". */
  isEditing: boolean;
  editValues: TripEditFormValues;
  editErrors: TripEditFormErrors;
  isSaving: boolean;
  /** A change or the delete failed: the alert with "Thử lại" shows. */
  hasSaveError: boolean;
  isDeleteDialogOpen: boolean;
  isDeleting: boolean;
  onEdit: () => void;
  onEditNameChange: (value: string) => void;
  onEditDayCountChange: (value: string) => void;
  onEditStartDateChange: (value: string) => void;
  onEditSubmit: () => void;
  onEditCancel: () => void;
  onRetrySave: () => void;
  onDelete: () => void;
  onDeleteConfirm: () => void;
  onDeleteCancel: () => void;
}

/**
 * A loaded trip: its name as the page heading (else the destination's name,
 * else "Chuyến đi chưa đặt tên"), the destination under it (or "Chưa tải
 * được thông tin điểm đến." when the api could not read it),
 * "Sửa" and "Xoá chuyến đi", the edit form, the days and the delete dialog.
 */
export const TripView = ({
  trip,
  isEditing,
  editValues,
  editErrors,
  isSaving,
  hasSaveError,
  isDeleteDialogOpen,
  isDeleting,
  onEdit,
  onEditNameChange,
  onEditDayCountChange,
  onEditStartDateChange,
  onEditSubmit,
  onEditCancel,
  onRetrySave,
  onDelete,
  onDeleteConfirm,
  onDeleteCancel,
}: TripViewProps) => {
  const t = useTranslations('trips');

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {trip.name ?? trip.destination?.name ?? t('untitled')}
        </h1>
        <p className="text-muted-foreground">
          {trip.destination === null
            ? t('destinationUnavailable')
            : t('detail.destination', {
                name: trip.destination.name,
                address: trip.destination.address,
              })}
        </p>
      </div>
      {hasSaveError && (
        <RetryAlert
          message={t('saveError')}
          retryLabel={t('retry')}
          onRetry={onRetrySave}
        />
      )}
      {isEditing ? (
        <TripEditForm
          values={editValues}
          errors={editErrors}
          isSaving={isSaving}
          onNameChange={onEditNameChange}
          onDayCountChange={onEditDayCountChange}
          onStartDateChange={onEditStartDateChange}
          onSubmit={onEditSubmit}
          onCancel={onEditCancel}
        />
      ) : (
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onEdit}>
            <Pencil aria-hidden />
            {t('detail.edit')}
          </Button>
          <Button type="button" variant="destructive" onClick={onDelete}>
            <Trash2 aria-hidden />
            {t('detail.delete')}
          </Button>
        </div>
      )}
      <TripDays trip={trip} />
      <DeleteTripDialog
        isOpen={isDeleteDialogOpen}
        isDeleting={isDeleting}
        onConfirm={onDeleteConfirm}
        onCancel={onDeleteCancel}
      />
    </>
  );
};
