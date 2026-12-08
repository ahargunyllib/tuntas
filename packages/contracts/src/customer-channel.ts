import { oc } from "@orpc/contract";
import { z } from "zod";

import { channelMessageSchema, channelUserSchema } from "./channel.ts";

export const customerChannel = {
  receiveMessage: oc
    .input(
      z.object({
        chat: z.object({ externalId: z.string().min(1) }),
        sender: channelUserSchema,
        message: channelMessageSchema,
      })
    )
    .output(z.object({ status: z.enum(["accepted", "duplicate"]) })),
};
