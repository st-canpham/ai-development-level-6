# Routing & Layout (Next.js App Router)

Replaces the boilerplate's custom `react-router-dom` layer.

## Route files

- A route is a folder under `src/app/` with a `page.tsx` that **default-exports** a PascalCase `const` component (same export style as boilerplate route containers).
- Shared shells go in `layout.tsx`. The root layout imports `./globals.css` and renders `Header`, `<main>` and `Footer`.
- Use `loading.tsx` / `error.tsx` / `not-found.tsx` for route-level states instead of ad-hoc wrappers. `error.tsx` must be a Client Component.
- Route groups `(group)` may be used to give auth pages a different shell (boilerplate `Auth` shell = HeaderBasic + FooterBasic).

## Server vs client

- Default to Server Components. Add `'use client'` only for state, effects, event handlers or browser APIs (the map, geolocation, Web Share).
- Keep `'use client'` at the leaf: a server `page.tsx` renders a client `_components/X.tsx`.
- The map uses `@vis.gl/react-maplibre` (`Map`, `Marker`) on `maplibre-gl` with the VietMap style from `config/map.ts`, inside a client component that also imports `maplibre-gl/dist/maplibre-gl.css`. Keep decisions (style URL, views, load status) in pure helpers so vitest can test them without a DOM. Other libraries that touch `window` are imported dynamically inside `useEffect`.

## Navigation and protection

- Use `next/link` for links and `useRouter()` from `next/navigation` for programmatic navigation.
- Active nav state: compare `usePathname()` and produce `nav-link nav-link-active` (see `shared/components/layout/Header.tsx`).
- Route protection (later, with auth) is done in `middleware.ts` + a server-side check, not by hiding links.

## Share pages

Pages that are shared to social networks must render OG meta on the server via `generateMetadata`.
