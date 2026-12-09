import { z } from "zod";

import {
  channelMessageSchema,
  channelProcedure,
  channelUserSchema,
} from "./channel.ts";

export const customerChannel = {
  receiveMessage: channelProcedure
    .input(
      z.object({
        chat: z.object({ externalId: z.string().min(1) }),
        sender: channelUserSchema,
        message: channelMessageSchema,
      })
    )
    .output(z.object({ status: z.enum(["accepted", "duplicate"]) })),
  linkIdentity: channelProcedure
    .input(
      z.object({
        chat: z.object({ externalId: z.string().min(1) }),
        sender: channelUserSchema,
        token: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/u),
      })
    )
    .output(
      z.object({
        outcome: z.enum(["linked", "not_linked"]),
        reply: z.string().min(1),
      })
    ),
};
