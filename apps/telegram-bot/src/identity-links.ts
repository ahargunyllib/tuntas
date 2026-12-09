import { ORPCError } from "@orpc/client";
import { Result } from "better-result";
import { createRequestLogger } from "evlog";
import type { User } from "grammy/types";

import type { ChannelServer } from "./channel-server.ts";
import { ServerCallFailed } from "./channel-server.ts";
import type { ConnectionKeyRefused } from "./connection-refused.ts";
import {
  connectionKeyRefused,
  connectionRefusal,
} from "./connection-refused.ts";
import { displayName } from "./customer-messages.ts";

const LINK_TIMEOUT_MS = 15_000;
const LINK_RETRIES = 1;
const LINK_RETRY_DELAY_MS = 500;
const HTTP_UNAUTHORIZED = 401;
const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

export interface StartWithToken {
  chatId: number;
  from: User;
  token: string;
}

export const linkIdentity = async (
  server: ChannelServer,
  { chatId, from, token }: StartWithToken,
  updateId: number
): Promise<Result<string | null, ServerCallFailed | ConnectionKeyRefused>> => {
  const log = createRequestLogger({ operation: "link_identity" });
  log.set({ telegram: { updateId } });

  const linked = await Result.tryPromise(
    {
      try: async () =>
        await server.customerChannel.linkIdentity(
          {
            chat: { externalId: String(chatId) },
            sender: {
              externalId: String(from.id),
              displayName: displayName(from),
            },
            token,
          },
          { signal: AbortSignal.timeout(LINK_TIMEOUT_MS) }
        ),
      catch: (cause) =>
        connectionRefusal.safeParse(cause).success
          ? connectionKeyRefused()
          : new ServerCallFailed({
              message: cause instanceof Error ? cause.message : String(cause),
              cause,
              rejected:
                cause instanceof ORPCError &&
                cause.status >= HTTP_CLIENT_ERROR_MIN &&
                cause.status < HTTP_SERVER_ERROR_MIN &&
                cause.status !== HTTP_UNAUTHORIZED,
            }),
    },
    {
      retry: {
        times: LINK_RETRIES,
        delayMs: LINK_RETRY_DELAY_MS,
        backoff: "exponential",
        shouldRetry: (error) => ServerCallFailed.is(error) && !error.rejected,
      },
    }
  );

  if (linked.isOk()) {
    log.set({ linkIdentity: { outcome: linked.value.outcome } });
    log.emit();

    return Result.ok(linked.value.reply);
  }

  const { error } = linked;

  if (!ServerCallFailed.is(error)) {
    log.set({ linkIdentity: { outcome: "connection_refused" } });
    log.error(error);
    log.emit();

    return Result.err(error);
  }

  log.set({
    linkIdentity: { outcome: error.rejected ? "rejected" : "failed" },
  });
  log.error(error);
  log.emit();

  return error.rejected ? Result.ok(null) : Result.err(error);
};
