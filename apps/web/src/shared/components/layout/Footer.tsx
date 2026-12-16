import { useTranslations } from 'next-intl';

export const Footer = () => {
  const t = useTranslations('common');

  return (
    <footer className="footer">
      <div className="container">
        <p className="footer-text">{t('footer.copyright')}</p>
      </div>
    </footer>
  );
};
