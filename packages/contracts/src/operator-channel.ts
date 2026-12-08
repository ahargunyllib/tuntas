import { z } from "zod";

import {
  channelMessageSchema,
  channelProcedure,
  channelUserSchema,
} from "./channel.ts";

export const ticketNumberSchema = z.string().regex(/^TCK-\d+$/u);

const threadIdSchema = z.string().min(1);

export const operatorChannel = {
  claimTicket: channelProcedure
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
      TICKET_ALREADY_CLAIMED: {
        status: 409,
        data: z.object({
          ticketNumber: ticketNumberSchema,
          ownerName: z.string().min(1),
        }),
      },
      TICKET_NOT_CLAIMABLE: {
        status: 409,
        data: z.object({
          ticketNumber: ticketNumberSchema,
          status: z.enum([
            "in_progress",
            "waiting_on_customer",
            "resolved",
            "closed",
          ]),
        }),
      },
    })
    .input(z.object({ threadId: threadIdSchema, operator: channelUserSchema }))
    .output(z.object({ ticketNumber: ticketNumberSchema })),
  postMessage: channelProcedure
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
