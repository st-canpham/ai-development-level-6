import { defineConfig } from 'drizzle-kit';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://travel:travel@localhost:5432/travel';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './migrations',
  dbCredentials: { url: DATABASE_URL },
  // PostGIS owns these; never let drizzle-kit diff or drop them.
  extensionsFilters: ['postgis'],
});
