import { setTimeout as sleep } from "node:timers/promises";

import type { OutboxCommand, ServerClient } from "@tuntas/contracts";
import { Result } from "better-result";
import { createRequestLogger } from "evlog";

import {
  CONNECTION_REFUSED_MESSAGE,
  connectionRefusal,
} from "./connection-refused.ts";
import { failureMessage } from "./failure-message.ts";
import type { DiscordRequestFailed, QueueChannel } from "./queue-channel.ts";
import {
  renderCardUpdate,
  renderThreadPost,
  renderTicketCard,
  renderUnclaimedReminder,
} from "./render.ts";

type AckOutcome = Parameters<ServerClient["outbox"]["ack"]>[0]["outcome"];

type OutboxStream = Awaited<ReturnType<ServerClient["outbox"]["stream"]>>;

export interface RetryDelay {
  baseMs: number;
  maxMs: number;
}

export interface OutboxOptions {
  server: ServerClient;
  queue: QueueChannel;
  signal: AbortSignal;
  retryDelay: RetryDelay;
}

const ACK_TIMEOUT_MS = 10_000;

const toAckOutcome = (
  delivered: Result<string | null, DiscordRequestFailed>
): AckOutcome =>
  delivered.match({
    ok: (externalId): AckOutcome =>
      externalId === null ? { ok: true } : { ok: true, externalId },
    err: (failure): AckOutcome => ({
      ok: false,
      retryable: failure.retryable,
      error: failure.message,
    }),
  });

const deliver = async (
  command: OutboxCommand,
  queue: QueueChannel
): Promise<AckOutcome> => {
  switch (command.kind) {
    case "open_ticket": {
      return toAckOutcome(
        await queue.openTicketThread(renderTicketCard(command))
      );
    }

    case "post_to_ticket": {
      const posted = await queue.postInThread(
        command.threadId,
        renderThreadPost(command)
      );

      return toAckOutcome(posted.andThen(() => Result.ok(null)));
    }

    case "update_ticket": {
      const updated = await queue.updateTicketCard(
        command.threadId,
        renderCardUpdate(command)
      );

      return toAckOutcome(updated.andThen(() => Result.ok(null)));
    }

    case "change_ticket_urgency": {
      const changed = await queue.changeTicketUrgency(command.threadId, {
        urgency: command.urgency,
        changedBy: command.changedBy,
      });

      return toAckOutcome(changed.andThen(() => Result.ok(null)));
    }

    case "remind_unclaimed_ticket": {
      const posted = await queue.postInQueue(renderUnclaimedReminder(command));

      return toAckOutcome(posted.andThen(() => Result.ok(null)));
    }

    case "send_message":
    case "ask_for_rating": {
      return {
        ok: false,
        retryable: false,
        error: `${command.kind} belongs to a customer channel`,
      };
    }

    default: {
      return {
        ok: false,
        retryable: false,
        error: "The Discord bot doesn't know this command",
      };
    }
  }
};

const deliverAndLog = async (command: OutboxCommand, queue: QueueChannel) => {
  const log = createRequestLogger({ operation: "outbox_delivery" });
  log.set({ command: { id: command.commandId, kind: command.kind } });

  const outcome = await deliver(command, queue);

  if (outcome.ok) {
    log.set({ delivery: { ok: true, externalId: outcome.externalId } });
  } else {
    log.set({ delivery: { ok: false, retryable: outcome.retryable } });
    log.error(outcome.error);
  }

  log.emit();

  return outcome;
};

const closeStreamOnShutdown = (stream: OutboxStream, signal: AbortSignal) => {
  const close = () => {
    void Result.tryPromise(async () => await stream.return());
  };

  const closing = new DisposableStack();

  if (signal.aborted) {
    close();
  } else {
    signal.addEventListener("abort", close, { once: true });
    closing.defer(() => {
      signal.removeEventListener("abort", close);
    });
  }

  return closing;
};

const consumeCommands = async (
  server: ServerClient,
  queue: QueueChannel,
  stream: OutboxStream,
  signal: AbortSignal
) => {
  using _closing = closeStreamOnShutdown(stream, signal);
  let delivered = 0;

  const consumed = await Result.tryPromise({
    try: async () => {
      for await (const command of stream) {
        const outcome = await deliverAndLog(command, queue);
        await server.outbox.ack(
          { commandId: command.commandId, outcome },
          { signal: AbortSignal.timeout(ACK_TIMEOUT_MS) }
        );
        delivered += 1;
      }
    },
    catch: (cause) => cause,
  });

  if (consumed.isErr() && !signal.aborted) {
    throw consumed.error;
  }

  return delivered;
};

const runStreamSession = async ({ server, queue, signal }: OutboxOptions) => {
  const log = createRequestLogger({ operation: "outbox_stream" });

  using emitted = new DisposableStack();
  emitted.defer(() => {
    log.emit();
  });

  const reportFailure = (failure: string) => {
    if (!signal.aborted) {
      log.error(failure);
    }
  };

  const stopRefused = () => {
    log.set({ outbox: { stopped: "connection_refused" } });
    log.error(CONNECTION_REFUSED_MESSAGE);

    return "refused" as const;
  };

  const opened = await Result.tryPromise({
    try: async () => await server.outbox.stream(undefined, { signal }),
    catch: (cause) => cause,
  });

  if (opened.isErr()) {
    if (connectionRefusal.safeParse(opened.error).success) {
      return stopRefused();
    }

    reportFailure(failureMessage.parse(opened.error));

    return "unreachable";
  }

  log.set({ outbox: { connected: true } });

  const consumed = await Result.tryPromise({
    try: async () => await consumeCommands(server, queue, opened.value, signal),
    catch: (cause) => cause,
  });

  if (consumed.isErr()) {
    if (connectionRefusal.safeParse(consumed.error).success) {
      return stopRefused();
    }

    reportFailure(failureMessage.parse(consumed.error));
  } else {
    log.set({ outbox: { commands: consumed.value } });
  }

  return "connected";
};

const pause = async (delayMs: number, signal: AbortSignal) => {
  await Result.tryPromise(async () => {
    await sleep(delayMs, undefined, { signal });
  });
};

export const runOutbox = async (
  options: OutboxOptions,
  failedConnections = 0
): Promise<void> => {
  if (options.signal.aborted) {
    return;
  }

  const session = await runStreamSession(options);

  if (session === "refused") {
    return;
  }

  const failures = session === "connected" ? 0 : failedConnections + 1;
  const { baseMs, maxMs } = options.retryDelay;
  await pause(Math.min(baseMs * 2 ** failures, maxMs), options.signal);

  await runOutbox(options, failures);
};
