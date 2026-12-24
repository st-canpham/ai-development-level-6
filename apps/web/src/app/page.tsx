import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MapIcon } from 'lucide-react';
import { Button } from '@shared/components/ui/button';
import { CreateTripForm } from './_components/CreateTripForm';

const HomePage = () => {
  const t = useTranslations('home');

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        {t('title')}
      </h1>
      <p className="text-lg text-muted-foreground">{t('desc')}</p>
      <CreateTripForm />
      <Button asChild variant="outline">
        <Link href="/map">
          <MapIcon aria-hidden />
          {t('openMap')}
        </Link>
      </Button>
    </section>
  );
};

export default HomePage;
