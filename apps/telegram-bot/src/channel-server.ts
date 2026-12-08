import type { ServerClient } from "@tuntas/contracts";
import { TaggedError } from "better-result";

export type ChannelServer = Pick<ServerClient, "customerChannel" | "outbox">;

export class ServerCallFailed extends TaggedError("ServerCallFailed")<{
  message: string;
  cause: unknown;
  rejected: boolean;
}> {}

export const telegramMessageId = (chatId: number | string, messageId: number) =>
  `${chatId}:${messageId}`;
