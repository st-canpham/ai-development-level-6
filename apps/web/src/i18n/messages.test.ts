import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALES, NAMESPACES } from './config';

type Messages = { [key: string]: string | Messages };

const MESSAGES_DIR = path.resolve(__dirname, '../../messages');

const load = (locale: string, namespace: string): Messages =>
  JSON.parse(
    readFileSync(path.join(MESSAGES_DIR, locale, `${namespace}.json`), 'utf8'),
  );

const keysOf = (messages: Messages, prefix = ''): string[] =>
  Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [`${prefix}${key}`]
      : keysOf(value, `${prefix}${key}.`),
  );

describe('i18n messages', () => {
  it('uses one of the supported locales as default', () => {
    expect(LOCALES).toContain(DEFAULT_LOCALE);
  });

  describe.each(NAMESPACES)('namespace %s', (namespace) => {
    const reference = keysOf(load(DEFAULT_LOCALE, namespace)).sort();

    it.each(LOCALES)(
      'has the same keys in %s as the default locale',
      (locale) => {
        expect(keysOf(load(locale, namespace)).sort()).toEqual(reference);
      },
    );
  });
});
