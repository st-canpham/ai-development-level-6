import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALES,
  Locale,
  NAMESPACES,
} from './config';

const isLocale = (value: string | undefined): value is Locale =>
  LOCALES.includes(value as Locale);

export default getRequestConfig(async () => {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;

  const entries = await Promise.all(
    NAMESPACES.map(async (namespace) => [
      namespace,
      (await import(`../../messages/${locale}/${namespace}.json`)).default,
    ]),
  );

  return { locale, messages: Object.fromEntries(entries) };
});
