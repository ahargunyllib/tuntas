import {
  aiReplyRatingsTable,
  conversationsTable,
  eventsTable,
  messagesTable,
} from "@tuntas/db";
import type {
  AI_REPLY_RATINGS,
  BusinessId,
  ConversationId,
  DB,
  MessageId,
} from "@tuntas/db";
import { Result } from "better-result";
import { and, eq, ne, sql } from "drizzle-orm";

import type { CustomerConnection } from "../customer-channel/service.ts";
import { AiReplyNotFound } from "./errors.ts";
import type { CustomerRatingOutcome } from "./policy.ts";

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

export interface CustomerRatingInput {
  chat: { externalId: string };
  conversationId: ConversationId;
  score: number;
}

export const rateConversation = async (
  db: DB,
  connection: CustomerConnection,
  { chat, conversationId, score }: CustomerRatingInput
): Promise<CustomerRatingOutcome> =>
  await db.transaction(async (tx) => {
    const [conversation] = await tx
      .select({ id: conversationsTable.id })
      .from(conversationsTable)
      .where(
        and(
          eq(conversationsTable.id, conversationId),
          eq(conversationsTable.businessId, connection.businessId),
          eq(conversationsTable.channel, connection.channel),
          eq(conversationsTable.externalChatId, chat.externalId),
          eq(conversationsTable.status, "closed"),
          ne(conversationsTable.outcome, "abandoned")
        )
      )
      .for("update")
      .limit(1);

    if (conversation === undefined) {
      return "not_rateable";
    }

    const [rated] = await tx
      .select({ id: eventsTable.id })
      .from(eventsTable)
      .where(
        and(
          eq(eventsTable.subjectId, conversationId),
          eq(eventsTable.type, "conversation.rated")
        )
      )
      .limit(1);

    if (rated !== undefined) {
      return "already_rated";
    }

    await tx.insert(eventsTable).values({
      businessId: connection.businessId,
      type: "conversation.rated",
      subjectId: conversationId,
      data: { score },
    });

    return "rated";
  });
