import { useTranslations } from 'next-intl';

export const Footer = () => {
  const t = useTranslations('common');

  return (
    <footer className="border-t py-4">
      <p className="container mx-auto px-4 text-center text-sm text-muted-foreground">
        {t('footer.copyright')}
      </p>
    </footer>
  );
};
