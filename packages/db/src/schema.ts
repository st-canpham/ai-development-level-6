// Drizzle table definitions. Tables are added with the features that need them.
import { sql } from 'drizzle-orm';
import {
  check,
  date,
  doublePrecision,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

/** Same values as `USER_ROLES` in @travel/shared. `admin` is set only in the database. */
export const userRole = pgEnum('user_role', ['guest', 'user', 'admin']);

/**
 * A guest (no sign-up) or a person signed in with Google. Owned data in later
 * features points at `users.id` whatever the role, so a guest that signs in
 * keeps or transfers its data (OpenSpec change add-guest-and-google-sign-in).
 * Name and avatar come from the user's own Google account, not a map vendor.
 */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  role: userRole('role').notNull().default('guest'),
  /** Google account ID (`sub`); null for guests. */
  googleSub: text('google_sub').unique(),
  email: text('email'),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

/**
 * One row per signed-in device. The refresh token is `<id>.<secret>`; only the
 * sha256 of the latest secret is stored, and it changes on every refresh.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    /** Set by sign-out, reuse of a rotated token or a guest merge. */
    revokedAt: timestamptz('revoked_at'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    lastUsedAt: timestamptz('last_used_at').notNull().defaultNow(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

/**
 * A trip of one person, guest or signed in (OpenSpec change add-trips). The
 * destination columns hold what the map provider returned for the picked
 * place; `destination_ref_id` is its lookup reference (VietMap `ref_id`).
 * Days are the numbers 1 to `day_count`; nothing is stored per day yet.
 */
export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 1 to 100 characters (`TRIP_NAME_MAX_LENGTH` in @travel/shared). */
    name: text('name').notNull(),
    destinationName: text('destination_name').notNull(),
    destinationAddress: text('destination_address').notNull(),
    destinationLat: doublePrecision('destination_lat').notNull(),
    destinationLng: doublePrecision('destination_lng').notNull(),
    destinationRefId: text('destination_ref_id').notNull(),
    dayCount: smallint('day_count').notNull(),
    /** Calendar date of day 1 as `YYYY-MM-DD`; null while no date is chosen. */
    startDate: date('start_date', { mode: 'string' }),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('trips_owner_id_created_at_idx').on(table.ownerId, table.createdAt),
    check('trips_day_count_check', sql`${table.dayCount} between 1 and 30`),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type TripRow = typeof trips.$inferSelect;
