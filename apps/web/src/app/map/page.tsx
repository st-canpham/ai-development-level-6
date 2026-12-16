import { useTranslations } from 'next-intl';
import { TravelMap } from './_components/TravelMap';

const MapPage = () => {
  const t = useTranslations('map');

  return (
    <section className="map-page">
      <div className="page-heading">
        <h2 className="page-title">{t('title')}</h2>
      </div>
      <TravelMap />
    </section>
  );
};

export default MapPage;
