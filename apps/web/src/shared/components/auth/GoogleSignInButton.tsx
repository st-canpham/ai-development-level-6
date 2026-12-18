'use client';

import { useCallback, useEffect, useRef } from 'react';
import Script from 'next/script';
import { cn } from '@shared/utils/cn';

const GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

// GIS keeps one configuration per page: it is initialized once, and its
// callback forwards the ID token to the button mounted last.
const gsi = {
  isInitialized: false,
  onCredential: null as ((idToken: string) => void) | null,
};

interface GoogleSignInButtonProps {
  clientId: string;
  locale: string;
  className?: string;
  onCredential: (idToken: string) => void;
}

export const GoogleSignInButton = ({
  clientId,
  locale,
  className,
  onCredential,
}: GoogleSignInButtonProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    gsi.onCredential = onCredential;
  }, [onCredential]);

  const handleScriptReady = useCallback(() => {
    const accountsId = window.google?.accounts.id;
    if (!accountsId || !containerRef.current) {
      return;
    }
    if (!gsi.isInitialized) {
      // GIS option names are snake_case; the computed key keeps them out of
      // our camelCase identifiers (same as `payload['email_verified']` in apps/api).
      accountsId.initialize({
        ['client_id']: clientId,
        callback: (response) => gsi.onCredential?.(response.credential),
      });
      gsi.isInitialized = true;
    }
    accountsId.renderButton(containerRef.current, {
      type: 'standard',
      theme: 'outline',
      size: 'medium',
      shape: 'pill',
      text: 'signin',
      locale,
    });
  }, [clientId, locale]);

  return (
    <>
      <Script
        src={GSI_SCRIPT_URL}
        strategy="afterInteractive"
        onReady={handleScriptReady}
      />
      <div
        ref={containerRef}
        className={cn('flex min-h-8 items-center', className)}
      />
    </>
  );
};
