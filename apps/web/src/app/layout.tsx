import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { Footer, Header } from '@shared/components/layout';
import { AuthProvider } from '@shared/contexts/AuthContext';
import './globals.css';

export const metadata: Metadata = {
  title: 'Travel Map Planner',
  description: 'Plan trips on the map, discover trending places and check in.',
};

interface RootLayoutProps {
  children: ReactNode;
}

const RootLayout = async ({ children }: RootLayoutProps) => {
  const locale = await getLocale();

  return (
    <html lang={locale}>
      <body className="flex min-h-svh flex-col">
        <NextIntlClientProvider>
          <AuthProvider>
            <Header />
            <main className="container mx-auto flex w-full flex-1 flex-col px-4 py-8">
              {children}
            </main>
            <Footer />
          </AuthProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
};

export default RootLayout;
