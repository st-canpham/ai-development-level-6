// Drizzle table definitions. Tables are added with the features that need them.
import {
  index,
  pgEnum,
  pgTable,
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

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
