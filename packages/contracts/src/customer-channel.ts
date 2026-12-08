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
};
