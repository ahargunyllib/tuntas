import { Result } from "better-result";
import { createRequestLogger } from "evlog";
import type { Message, User } from "grammy/types";

import type { ChannelServer } from "./channel-server.ts";
import {
  serverCallError,
  ServerCallFailed,
  telegramMessageId,
} from "./channel-server.ts";
import type { ConnectionKeyRefused } from "./connection-refused.ts";

type ReceiveMessageInput = Parameters<
  ChannelServer["customerChannel"]["receiveMessage"]
>[0];

export type CustomerTextMessage = Message.TextMessage & { from: User };

const RECEIVE_TIMEOUT_MS = 2000;
const RECEIVE_RETRIES = 2;
const RECEIVE_RETRY_DELAY_MS = 250;

export const displayName = (user: User) =>
  user.last_name === undefined
    ? user.first_name
    : `${user.first_name} ${user.last_name}`;

export const toReceiveMessageInput = (
  message: CustomerTextMessage
): ReceiveMessageInput => ({
  chat: { externalId: String(message.chat.id) },
  sender: {
    externalId: String(message.from.id),
    displayName: displayName(message.from),
  },
  message: {
    externalId: telegramMessageId(message.chat.id, message.message_id),
    text: message.text,
    sentAt: new Date(message.date * 1000).toISOString(),
  },
});

export const receiveCustomerMessage = async (
  server: ChannelServer,
  message: CustomerTextMessage,
  updateId: number
): Promise<
  Result<
    "accepted" | "duplicate" | "rejected",
    ServerCallFailed | ConnectionKeyRefused
  >
> => {
  const log = createRequestLogger({ operation: "receive_message" });
  const input = toReceiveMessageInput(message);

  log.set({
    telegram: { updateId },
    message: { externalId: input.message.externalId },
  });

  const received = await Result.tryPromise(
    {
      try: async () =>
        await server.customerChannel.receiveMessage(input, {
          signal: AbortSignal.timeout(RECEIVE_TIMEOUT_MS),
        }),
      catch: serverCallError,
    },
    {
      retry: {
        times: RECEIVE_RETRIES,
        delayMs: RECEIVE_RETRY_DELAY_MS,
        backoff: "exponential",
        shouldRetry: (error) => ServerCallFailed.is(error) && !error.rejected,
      },
    }
  );

  if (received.isOk()) {
    log.set({ receiveMessage: { outcome: received.value.status } });
    log.emit();

    return Result.ok(received.value.status);
  }

  const { error } = received;

  if (!ServerCallFailed.is(error)) {
    log.set({ receiveMessage: { outcome: "connection_refused" } });
    log.error(error);
    log.emit();

    return Result.err(error);
  }

  log.set({
    receiveMessage: { outcome: error.rejected ? "rejected" : "failed" },
  });
  log.error(error);
  log.emit();

  return error.rejected ? Result.ok("rejected") : Result.err(error);
};
