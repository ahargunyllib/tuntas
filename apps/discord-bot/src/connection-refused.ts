import { ORPCError } from "@orpc/client";
import { z } from "zod";

export const CONNECTION_REFUSED_MESSAGE =
  "The server refused the channel connection key. Check CHANNEL_CONNECTION_KEY.";

const REFUSAL_CODES = new Set(["UNAUTHORIZED", "FORBIDDEN"]);

export const connectionRefusal = z
  .instanceof(ORPCError)
  .refine((refused) => refused.defined && REFUSAL_CODES.has(refused.code));
