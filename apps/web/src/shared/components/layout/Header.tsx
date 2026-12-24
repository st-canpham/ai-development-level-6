'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { CircleAlert, CloudUpload, MapPinned } from 'lucide-react';
import { environment } from '@config/environment';
import {
  AuthNotice,
  GoogleSignInButton,
  UserMenu,
} from '@shared/components/auth';
import { useAuth } from '@shared/contexts/AuthContext';
import { cn } from '@shared/utils/cn';

const NAV_ITEMS = [
  { href: '/', labelKey: 'header.home' },
  { href: '/trips', labelKey: 'header.trips' },
  { href: '/map', labelKey: 'header.map' },
] as const;

const HAS_GOOGLE_SIGN_IN = environment.googleClientId.length > 0;

export const Header = () => {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations('common');
  const tAuth = useTranslations('auth');
  const { status, user, signInWithGoogle, signOut } = useAuth();
  const [isSaveBannerDismissed, setIsSaveBannerDismissed] = useState(false);
  const [hasSignInError, setHasSignInError] = useState(false);

  const canSignIn =
    HAS_GOOGLE_SIGN_IN && (status === 'signedOut' || status === 'guest');
  const shouldShowSaveBanner =
    HAS_GOOGLE_SIGN_IN && status === 'guest' && !isSaveBannerDismissed;

  const handleCredential = useCallback(
    async (idToken: string) => {
      setHasSignInError(false);
      try {
        await signInWithGoogle(idToken);
      } catch {
        setHasSignInError(true);
      }
    },
    [signInWithGoogle],
  );

  const handleSignOut = useCallback(() => {
    // The session is cleared locally even when the logout request fails.
    signOut().catch(() => undefined);
  }, [signOut]);

  return (
    <>
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <nav className="container mx-auto flex h-14 items-center justify-between gap-2 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <MapPinned className="size-5 text-primary" aria-hidden />
            <span className="sr-only sm:not-sr-only">{t('appName')}</span>
          </Link>
          <div className="flex items-center gap-1 sm:gap-3">
            <ul className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'rounded-md px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground sm:px-3',
                        isActive && 'text-primary',
                      )}
                    >
                      {t(item.labelKey)}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {canSignIn && (
              <GoogleSignInButton
                clientId={environment.googleClientId}
                locale={locale}
                onCredential={handleCredential}
              />
            )}
            {status === 'user' && user && (
              <UserMenu user={user} onSignOut={handleSignOut} />
            )}
          </div>
        </nav>
      </header>
      {hasSignInError && (
        <AuthNotice
          icon={CircleAlert}
          title={tAuth('signInError')}
          isError
          onDismiss={() => setHasSignInError(false)}
        />
      )}
      {shouldShowSaveBanner && (
        <AuthNotice
          icon={CloudUpload}
          title={tAuth('saveBanner.title')}
          description={tAuth('saveBanner.desc')}
          onDismiss={() => setIsSaveBannerDismissed(true)}
        />
      )}
    </>
  );
};
