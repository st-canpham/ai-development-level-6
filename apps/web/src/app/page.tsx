import Link from 'next/link';
import { useTranslations } from 'next-intl';

const HomePage = () => {
  const t = useTranslations('home');

  return (
    <section className="home-page">
      <div className="page-inner">
        <h1>{t('title')}</h1>
        <p className="desc">{t('desc')}</p>
        <Link href="/map" className="btn btn-primary">
          {t('openMap')}
        </Link>
      </div>
    </section>
  );
};

export default HomePage;
