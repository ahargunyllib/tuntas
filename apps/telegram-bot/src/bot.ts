import { autoRetry } from "@grammyjs/auto-retry";
import { Bot } from "grammy";
import type { BotConfig, BotError, Context } from "grammy";

import type { ChannelServer } from "./channel-server.ts";
import { receiveCustomerMessage } from "./customer-messages.ts";
import { linkIdentity } from "./identity-links.ts";
import { answerRatingPress } from "./rating.ts";

export const POLLING_TIMEOUT_SECONDS = 10;
const TELEGRAM_REQUEST_TIMEOUT_SECONDS = 20;
const RATE_LIMIT_MAX_WAIT_SECONDS = 5;
const RATE_LIMIT_MAX_RETRIES = 3;

const stopPollingWithoutConfirmingTheUpdate = (error: BotError) => {
  throw error;
};

const isStartCommand = (context: Context) => context.hasCommand("start");

export const createBot = (
  token: string,
  server: ChannelServer,
  config: BotConfig<Context> = {}
) => {
  const bot = new Bot(token, {
    ...config,
    client: {
      ...config.client,
      timeoutSeconds: TELEGRAM_REQUEST_TIMEOUT_SECONDS,
    },
  });

  bot.api.config.use(
    autoRetry({
      maxDelaySeconds: RATE_LIMIT_MAX_WAIT_SECONDS,
      maxRetryAttempts: RATE_LIMIT_MAX_RETRIES,
      rethrowHttpErrors: true,
      rethrowInternalServerErrors: true,
    })
  );

  bot.chatType("private").command("start", async (context) => {
    const linkToken = context.match.trim();

    if (linkToken === "") {
      return;
    }

    const linked = await linkIdentity(
      server,
      { chatId: context.chat.id, from: context.from, token: linkToken },
      context.update.update_id
    );

    if (linked.isErr()) {
      throw linked.error;
    }

    if (linked.value !== null) {
      await context.reply(linked.value);
    }
  });

  bot
    .chatType("private")
    .drop(isStartCommand)
    .on("message:text", async (context) => {
      const received = await receiveCustomerMessage(
        server,
        { ...context.msg, from: context.from },
        context.update.update_id
      );

      if (received.isErr()) {
        throw received.error;
      }
    });

  bot.chatType("private").on("callback_query:data", async (context) => {
    const answered = await answerRatingPress(
      server,
      context.api,
      {
        callbackQueryId: context.callbackQuery.id,
        chatId: context.chat.id,
        messageId: context.callbackQuery.message?.message_id ?? null,
        data: context.callbackQuery.data,
      },
      context.update.update_id
    );

    if (answered.isErr()) {
      throw answered.error;
    }
  });

  bot.catch(stopPollingWithoutConfirmingTheUpdate);

  return bot;
};
