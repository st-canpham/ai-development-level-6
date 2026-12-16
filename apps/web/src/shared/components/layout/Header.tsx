'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const NAV_ITEMS = [
  { href: '/', labelKey: 'header.home' },
  { href: '/map', labelKey: 'header.map' },
] as const;

export const Header = () => {
  const pathname = usePathname();
  const t = useTranslations('common');

  const getNavLinkClass = (href: string) =>
    pathname === href ? 'nav-link nav-link-active' : 'nav-link';

  return (
    <header className="header">
      <div className="container">
        <nav className="navbar">
          <Link href="/" className="navbar-brand">
            {t('appName')}
          </Link>
          <div className="navbar-collapse">
            <ul className="navbar-nav d-flex">
              {NAV_ITEMS.map((item) => (
                <li key={item.href} className="nav-item">
                  <Link href={item.href} className={getNavLinkClass(item.href)}>
                    {t(item.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </header>
  );
};
