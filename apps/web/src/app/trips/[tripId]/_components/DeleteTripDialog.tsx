'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@shared/components/ui/dialog';

interface DeleteTripDialogProps {
  isOpen: boolean;
  isDeleting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The confirmation before a trip is deleted: "Xoá chuyến đi này?", "Xoá", "Huỷ". */
export const DeleteTripDialog = ({
  isOpen,
  isDeleting,
  onConfirm,
  onCancel,
}: DeleteTripDialogProps) => {
  const t = useTranslations('trips.detail.deleteDialog');

  const handleOpenChange = (isNextOpen: boolean) => {
    if (!isNextOpen) {
      onCancel();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={false} aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={onConfirm}
          >
            {t('confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
