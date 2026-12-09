import { Result } from "better-result";
import { createRequestLogger } from "evlog";
import { InlineKeyboard } from "grammy";
import type { Api } from "grammy";
import { z } from "zod";

import type { ChannelServer } from "./channel-server.ts";
import { serverCallError, ServerCallFailed } from "./channel-server.ts";
import type { ConnectionKeyRefused } from "./connection-refused.ts";

const RATING_SCORES = [1, 2, 3, 4, 5] as const;
const RATING_BUTTON_PREFIX = "rate";
const RATE_TIMEOUT_MS = 2000;
const RATE_RETRIES = 2;
const RATE_RETRY_DELAY_MS = 250;

export const ratingKeyboard = (conversationId: string) =>
  new InlineKeyboard([
    RATING_SCORES.map((score) =>
      InlineKeyboard.text(
        String(score),
        `${RATING_BUTTON_PREFIX}:${conversationId}:${score}`
      )
    ),
  ]);

const ratingButtonSchema = z
  .tuple([
    z.literal(RATING_BUTTON_PREFIX),
    z.string().min(1).brand<"ConversationId">(),
    z.coerce.number().pipe(
      z
        .int()
        .min(RATING_SCORES[0])
        .max(RATING_SCORES.at(-1) ?? 5)
    ),
  ])
  .transform(([, conversationId, score]) => ({ conversationId, score }));

export const parseRatingButton = (data: string) => {
  const parsed = ratingButtonSchema.safeParse(data.split(":"));

  return parsed.success ? parsed.data : null;
};

export interface RatingPress {
  callbackQueryId: string;
  chatId: number;
  messageId: number | null;
  data: string;
}

const answerPress = async (
  api: Api,
  press: RatingPress,
  reply: string | null
) =>
  await Result.tryPromise(async () => {
    await api.answerCallbackQuery(press.callbackQueryId);

    if (reply !== null && press.messageId !== null) {
      await api.editMessageText(press.chatId, press.messageId, reply);
    }
  });

export const answerRatingPress = async (
  server: ChannelServer,
  api: Api,
  press: RatingPress,
  updateId: number
): Promise<Result<void, ServerCallFailed | ConnectionKeyRefused>> => {
  const log = createRequestLogger({ operation: "rate_conversation" });
  log.set({ telegram: { updateId } });

  const button = parseRatingButton(press.data);

  if (button === null) {
    log.set({ customerRating: { outcome: "unknown_button" } });
    await answerPress(api, press, null);
    log.emit();

    return Result.ok();
  }

  log.set({
    conversation: { id: button.conversationId },
    customerRating: { score: button.score },
  });

  const rated = await Result.tryPromise(
    {
      try: async () =>
        await server.customerChannel.rateConversation(
          {
            chat: { externalId: String(press.chatId) },
            conversationId: button.conversationId,
            score: button.score,
          },
          { signal: AbortSignal.timeout(RATE_TIMEOUT_MS) }
        ),
      catch: serverCallError,
    },
    {
      retry: {
        times: RATE_RETRIES,
        delayMs: RATE_RETRY_DELAY_MS,
        backoff: "exponential",
        shouldRetry: (error) => ServerCallFailed.is(error) && !error.rejected,
      },
    }
  );

  if (rated.isErr()) {
    const { error } = rated;
    const rejected = ServerCallFailed.is(error) && error.rejected;

    log.set({ customerRating: { outcome: rejected ? "rejected" : "failed" } });
    log.error(error);

    if (!rejected) {
      log.emit();

      return Result.err(error);
    }

    await answerPress(api, press, null);
    log.emit();

    return Result.ok();
  }

  log.set({ customerRating: { outcome: rated.value.outcome } });

  const answered = await answerPress(api, press, rated.value.reply);

  if (answered.isErr()) {
    log.warn(answered.error.message);
  }

  log.emit();

  return Result.ok();
};
