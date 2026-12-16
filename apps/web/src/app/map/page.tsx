import { useTranslations } from 'next-intl';
import { TravelMap } from './_components/TravelMap';

const MapPage = () => {
  const t = useTranslations('map');

  return (
    <section className="flex flex-1 flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <TravelMap />
    </section>
  );
};

export default MapPage;
