import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button } from '@shared/components/ui/button';
import { TripList } from './_components/TripList';

const TripsPage = () => {
  const t = useTranslations('trips.list');

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <Button asChild>
          <Link href="/">
            <Plus aria-hidden />
            {t('createLink')}
          </Link>
        </Button>
      </div>
      <TripList />
    </section>
  );
};

export default TripsPage;
