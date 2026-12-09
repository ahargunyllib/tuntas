import { uniqueIndex } from "drizzle-orm/pg-core";

import type { BusinessId, MessageId } from "../id.ts";
import { authUsersTable } from "./auth.ts";
import { businessesTable } from "./businesses.ts";
import { messagesTable } from "./conversations.ts";
import { id, pgTable, timestamps } from "./table.ts";

export const AI_REPLY_RATINGS = ["good", "bad"] as const;

export const aiReplyRatingsTable = pgTable(
  "ai_reply_ratings",
  (t) => ({
    id: id("aiReplyRating"),
    businessId: t
      .text()
      .$type<BusinessId>()
      .notNull()
      .references(() => businessesTable.id),
    messageId: t
      .text()
      .$type<MessageId>()
      .notNull()
      .references(() => messagesTable.id),
    rating: t.text({ enum: AI_REPLY_RATINGS }).notNull(),
    correction: t.text(),
    ratedBy: t
      .text()
      .notNull()
      .references(() => authUsersTable.id),
    ...timestamps(),
  }),
  (table) => [uniqueIndex("ai_reply_ratings_message_idx").on(table.messageId)]
);

export type SelectAiReplyRating = typeof aiReplyRatingsTable.$inferSelect;

export type InsertAiReplyRating = typeof aiReplyRatingsTable.$inferInsert;
