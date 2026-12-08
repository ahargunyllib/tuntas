import { pgTableCreator, text, timestamp } from "drizzle-orm/pg-core";

import { createId } from "../id.ts";
import type { IdKind, IdOf } from "../id.ts";

export const pgTable = pgTableCreator((name) => name, "snake_case");

export const CUSTOMER_CHANNELS = ["telegram"] as const;
export const OPERATOR_CHANNELS = ["discord"] as const;
export const CHANNELS = [...CUSTOMER_CHANNELS, ...OPERATOR_CHANNELS] as const;

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonObject = Record<string, JsonValue>;

export const id = <Kind extends IdKind>(kind: Kind) =>
  text()
    .$type<IdOf<Kind>>()
    .primaryKey()
    .$defaultFn(() => createId(kind));

export const timestamptz = () =>
  timestamp({ withTimezone: true, precision: 3 });

export const timestamps = () => ({
  createdAt: timestamptz().notNull().defaultNow(),
  updatedAt: timestamptz()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
