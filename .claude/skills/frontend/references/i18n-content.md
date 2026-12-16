# i18n Content (next-intl)

Replaces the boilerplate's i18next setup; the conventions (namespaces per feature, every key in every locale) stay the same.

## Files

```txt
apps/web/messages/
├── vi/   common.json  home.json  map.json
└── en/   common.json  home.json  map.json
```

- Locales: `vi` (default) and `en`, listed in `src/i18n/config.ts` (`LOCALES`, `NAMESPACES`).
- The active locale comes from the `NEXT_LOCALE` cookie (`src/i18n/request.ts`); there is no locale prefix in URLs.
- Adding a namespace: create the JSON in **every** locale and add its name to `NAMESPACES`.

## Usage

```tsx
const t = useTranslations('map');   // Server or Client Component
t('missingKey');
```

- Async Server Components use `getTranslations('map')` from `next-intl/server`.
- Prefer a new feature namespace over dumping text into `common`. `common` holds app name, header, footer and generic buttons.
- Keys are camelCase and grouped by UI area (`header.home`, `footer.copyright`).
- Never hard-code user-facing text in components, including error messages and `alt` text.
