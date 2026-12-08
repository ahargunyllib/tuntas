import { ORPCError } from "@orpc/client";
import { TaggedError } from "better-result";
import { z } from "zod";

export class ConnectionKeyRefused extends TaggedError("ConnectionKeyRefused")<{
  message: string;
}> {}

const REFUSAL_CODES = new Set(["UNAUTHORIZED", "FORBIDDEN"]);

export const connectionRefusal = z
  .instanceof(ORPCError)
  .refine((refused) => refused.defined && REFUSAL_CODES.has(refused.code));

export const connectionKeyRefused = () =>
  new ConnectionKeyRefused({
    message:
      "The server refused the channel connection key. Check CHANNEL_CONNECTION_KEY.",
  });
