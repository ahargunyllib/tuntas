import { index } from "drizzle-orm/pg-core";

import { pgTable, timestamps, timestamptz } from "./table.ts";

export const authUsersTable = pgTable("auth_users", (t) => ({
  id: t.text().primaryKey(),
  name: t.text().notNull(),
  email: t.text().notNull().unique(),
  emailVerified: t.boolean().notNull().default(false),
  image: t.text(),
  ...timestamps(),
}));

export const authSessionsTable = pgTable(
  "auth_sessions",
  (t) => ({
    id: t.text().primaryKey(),
    userId: t
      .text()
      .notNull()
      .references(() => authUsersTable.id, { onDelete: "cascade" }),
    token: t.text().notNull().unique(),
    expiresAt: timestamptz().notNull(),
    ipAddress: t.text(),
    userAgent: t.text(),
    ...timestamps(),
  }),
  (table) => [index("auth_sessions_user_idx").on(table.userId)]
);

export const authAccountsTable = pgTable(
  "auth_accounts",
  (t) => ({
    id: t.text().primaryKey(),
    userId: t
      .text()
      .notNull()
      .references(() => authUsersTable.id, { onDelete: "cascade" }),
    accountId: t.text().notNull(),
    providerId: t.text().notNull(),
    accessToken: t.text(),
    refreshToken: t.text(),
    idToken: t.text(),
    accessTokenExpiresAt: timestamptz(),
    refreshTokenExpiresAt: timestamptz(),
    scope: t.text(),
    password: t.text(),
    ...timestamps(),
  }),
  (table) => [index("auth_accounts_user_idx").on(table.userId)]
);

export const authVerificationsTable = pgTable(
  "auth_verifications",
  (t) => ({
    id: t.text().primaryKey(),
    identifier: t.text().notNull(),
    value: t.text().notNull(),
    expiresAt: timestamptz().notNull(),
    ...timestamps(),
  }),
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)]
);
