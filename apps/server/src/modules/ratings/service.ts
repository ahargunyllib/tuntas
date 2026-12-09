import {
  aiReplyRatingsTable,
  conversationsTable,
  eventsTable,
  messagesTable,
} from "@tuntas/db";
import type { AI_REPLY_RATINGS, BusinessId, DB, MessageId } from "@tuntas/db";
import { Result } from "better-result";
import { and, eq, sql } from "drizzle-orm";

import { AiReplyNotFound } from "./errors.ts";

export interface AiReplyRatingInput {
  messageId: MessageId;
  rating: (typeof AI_REPLY_RATINGS)[number];
  correction: string | null;
}

export const rateAiReply = async (
  db: DB,
  businessId: BusinessId,
  ratedBy: string,
  { messageId, rating, correction }: AiReplyRatingInput
) =>
  await db.transaction(async (tx) => {
    const [reply] = await tx
      .select({ id: messagesTable.id })
      .from(messagesTable)
      .innerJoin(
        conversationsTable,
        eq(conversationsTable.id, messagesTable.conversationId)
      )
      .where(
        and(
          eq(messagesTable.id, messageId),
          eq(messagesTable.author, "ai"),
          eq(conversationsTable.businessId, businessId)
        )
      );

    if (reply === undefined) {
      return Result.err(
        new AiReplyNotFound({
          message: `No AI reply ${messageId} in Business ${businessId}`,
        })
      );
    }

    const [saved] = await tx
      .insert(aiReplyRatingsTable)
      .values({ businessId, messageId, rating, correction, ratedBy })
      .onConflictDoUpdate({
        target: aiReplyRatingsTable.messageId,
        set: { rating, correction, ratedBy, updatedAt: sql`now()` },
      })
      .returning();

    await tx.insert(eventsTable).values({
      businessId,
      type: "ai_reply.rated",
      subjectId: messageId,
      data: { rating, hasCorrection: correction !== null, ratedBy },
    });

    return Result.ok(saved);
  });
