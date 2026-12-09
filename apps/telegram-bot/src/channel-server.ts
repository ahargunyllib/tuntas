import { ORPCError } from "@orpc/client";
import type { ServerClient } from "@tuntas/contracts";
import { TaggedError } from "better-result";

import type { ConnectionKeyRefused } from "./connection-refused.ts";
import {
  connectionKeyRefused,
  connectionRefusal,
} from "./connection-refused.ts";

export type ChannelServer = Pick<ServerClient, "customerChannel" | "outbox">;

export class ServerCallFailed extends TaggedError("ServerCallFailed")<{
  message: string;
  cause: unknown;
  rejected: boolean;
}> {}

const HTTP_UNAUTHORIZED = 401;
const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

export const serverCallError = (
  cause: unknown
): ServerCallFailed | ConnectionKeyRefused =>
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
      });

export const telegramMessageId = (chatId: number | string, messageId: number) =>
  `${chatId}:${messageId}`;
