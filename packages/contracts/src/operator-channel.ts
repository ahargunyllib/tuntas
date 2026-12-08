import { oc } from "@orpc/contract";
import { z } from "zod";

import { channelMessageSchema, channelUserSchema } from "./channel.ts";

export const ticketNumberSchema = z.string().regex(/^TCK-\d+$/u);

const threadIdSchema = z.string().min(1);

export const operatorChannel = {
  claimTicket: oc
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
      TICKET_ALREADY_CLAIMED: {
        status: 409,
        data: z.object({
          ticketNumber: ticketNumberSchema,
          ownerName: z.string().min(1),
        }),
      },
    })
    .input(z.object({ threadId: threadIdSchema, operator: channelUserSchema }))
    .output(z.object({ ticketNumber: ticketNumberSchema })),
  postMessage: oc
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
    })
    .input(
      z.object({
        threadId: threadIdSchema,
        operator: channelUserSchema,
        message: channelMessageSchema,
      })
    )
    .output(
      z.object({ visibility: z.enum(["sent_to_customer", "internal_note"]) })
    ),
};
