import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@shared/components/ui/button';

/** Shown when the trip does not exist or belongs to someone else. */
export const TripNotFound = () => {
  const t = useTranslations('trips.detail');

  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-muted-foreground">{t('notFound')}</p>
      <Button asChild variant="outline">
        <Link href="/trips">{t('backToList')}</Link>
      </Button>
    </div>
  );
};
