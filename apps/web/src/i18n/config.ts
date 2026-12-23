export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'vi';
export const LOCALE_COOKIE = 'NEXT_LOCALE';
// One JSON file per namespace under messages/<locale>/<namespace>.json
export const NAMESPACES = [
  'common',
  'home',
  'map',
  'auth',
  'places',
  'trips',
] as const;
