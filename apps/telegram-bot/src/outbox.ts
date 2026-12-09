import { setTimeout as sleep } from "node:timers/promises";

import type { OutboxCommand } from "@tuntas/contracts";
import { Result, TaggedError } from "better-result";
import { createRequestLogger } from "evlog";
import { GrammyError, HttpError } from "grammy";
import type { Api, InlineKeyboard } from "grammy";

import type { ChannelServer } from "./channel-server.ts";
import { ServerCallFailed, telegramMessageId } from "./channel-server.ts";
import { connectionRefusal } from "./connection-refused.ts";
import { ratingKeyboard } from "./rating.ts";

type AckOutcome = Parameters<ChannelServer["outbox"]["ack"]>[0]["outcome"];

type StreamEnd = "closed" | "ack_failed";

export interface ReconnectDelay {
  initialMs: number;
  maxMs: number;
}

export interface OutboxDelivery {
  server: ChannelServer;
  api: Api;
  shutdown: AbortSignal;
  reconnectDelay: ReconnectDelay;
}

const ACK_TIMEOUT_MS = 5000;
const TOO_MANY_REQUESTS = 429;
const TELEGRAM_SERVER_ERROR_MIN = 500;

class TelegramSendFailed extends TaggedError("TelegramSendFailed")<{
  message: string;
  retryable: boolean;
}> {}

const sendMessage = async (
  api: Api,
  chatId: string,
  text: string,
  buttons?: InlineKeyboard
): Promise<AckOutcome> => {
  const sent = await Result.tryPromise({
    try: async () =>
      await api.sendMessage(
        chatId,
        text,
        buttons === undefined ? undefined : { reply_markup: buttons }
      ),
    catch: (cause) =>
      new TelegramSendFailed({
        message: cause instanceof Error ? cause.message : String(cause),
        retryable:
          cause instanceof HttpError ||
          (cause instanceof GrammyError &&
            (cause.error_code === TOO_MANY_REQUESTS ||
              cause.error_code >= TELEGRAM_SERVER_ERROR_MIN)),
      }),
  });

  if (sent.isOk()) {
    return {
      ok: true,
      externalId: telegramMessageId(chatId, sent.value.message_id),
    };
  }

  return {
    ok: false,
    retryable: sent.error.retryable,
    error: sent.error.message,
  };
};

const carryOut = async (
  api: Api,
  command: OutboxCommand
): Promise<AckOutcome> => {
  if (command.kind === "send_message") {
    return await sendMessage(api, command.chatId, command.text);
  }

  if (command.kind === "ask_for_rating") {
    return await sendMessage(
      api,
      command.chatId,
      command.text,
      ratingKeyboard(command.conversationId)
    );
  }

  return {
    ok: false,
    retryable: false,
    error: `The Telegram bot does not handle ${command.kind}`,
  };
};

const describeOutcome = (outcome: AckOutcome) => {
  if (outcome.ok) {
    return "sent";
  }

  return outcome.retryable ? "retryable_failure" : "permanent_failure";
};

const deliver = async (
  server: ChannelServer,
  api: Api,
  command: OutboxCommand
): Promise<Result<AckOutcome, ServerCallFailed>> => {
  const log = createRequestLogger({ operation: "outbox_delivery" });
  log.set({ outboxCommand: { id: command.commandId, kind: command.kind } });

  const outcome = await carryOut(api, command);
  log.set({ outboxCommand: { outcome: describeOutcome(outcome) } });

  const acked = await Result.tryPromise({
    try: async () =>
      await server.outbox.ack(
        { commandId: command.commandId, outcome },
        { signal: AbortSignal.timeout(ACK_TIMEOUT_MS) }
      ),
    catch: (cause) =>
      new ServerCallFailed({
        message: cause instanceof Error ? cause.message : String(cause),
        cause,
        rejected: false,
      }),
  });

  if (acked.isErr()) {
    log.error(acked.error);
  } else if (!outcome.ok) {
    log.warn(outcome.error);
  }

  log.emit();

  return acked.map(() => outcome);
};

const streamOnce = async (
  { server, api, shutdown }: OutboxDelivery,
  onConnected: () => void,
  onDelivered: () => void
): Promise<Result<StreamEnd, ServerCallFailed>> =>
  await Result.tryPromise({
    try: async (): Promise<StreamEnd> => {
      const commands = await server.outbox.stream(undefined, {
        signal: shutdown,
      });

      onConnected();

      for await (const command of commands) {
        const acked = await deliver(server, api, command);

        if (acked.isErr()) {
          return "ack_failed";
        }

        onDelivered();
      }

      return "closed";
    },
    catch: (cause) =>
      new ServerCallFailed({
        message: cause instanceof Error ? cause.message : String(cause),
        cause,
        rejected: false,
      }),
  });

type Connection =
  | { refused: false; failuresInARow: number }
  | { refused: true };

const connect = async (
  delivery: OutboxDelivery,
  failuresInARow: number
): Promise<Connection> => {
  const log = createRequestLogger({ operation: "outbox_stream" });
  let connected = false;
  let delivered = 0;

  const ended = await streamOnce(
    delivery,
    () => {
      connected = true;
    },
    () => {
      delivered += 1;
    }
  );

  const end = ended.match({
    ok: (reason) => reason,
    err: (error) => {
      if (delivery.shutdown.aborted) {
        return "shutdown";
      }

      log.error(error);

      return connectionRefusal.safeParse(error.cause).success
        ? "connection_refused"
        : "failed";
    },
  });

  log.set({ outboxStream: { connected, delivered, end } });
  log.emit();

  if (end === "connection_refused") {
    return { refused: true };
  }

  return { refused: false, failuresInARow: connected ? 0 : failuresInARow + 1 };
};

const waitBeforeReconnecting = async (
  { shutdown, reconnectDelay }: OutboxDelivery,
  failuresInARow: number
) => {
  const delayMs = Math.min(
    reconnectDelay.maxMs,
    reconnectDelay.initialMs * 2 ** failuresInARow
  );

  await Result.tryPromise(async () => {
    await sleep(delayMs, undefined, { signal: shutdown });
  });
};

export const deliverOutbox = async (
  delivery: OutboxDelivery,
  failuresInARow = 0
): Promise<"stopped" | "connection_refused"> => {
  if (delivery.shutdown.aborted) {
    return "stopped";
  }

  const connection = await connect(delivery, failuresInARow);

  if (connection.refused) {
    return "connection_refused";
  }

  if (!delivery.shutdown.aborted) {
    await waitBeforeReconnecting(delivery, connection.failuresInARow);
  }

  return await deliverOutbox(delivery, connection.failuresInARow);
};
