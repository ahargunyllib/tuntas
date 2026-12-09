import { z } from "zod";

import {
  channelMessageSchema,
  channelProcedure,
  channelUserSchema,
} from "./channel.ts";

export const ticketNumberSchema = z.string().regex(/^TCK-\d+$/u);

export const ticketUrgencySchema = z.enum(["low", "normal", "high"]);

export type TicketUrgency = z.infer<typeof ticketUrgencySchema>;

const threadIdSchema = z.string().min(1);

export const operatorMoveSchema = z.enum([
  "release",
  "wait_on_customer",
  "resolve",
]);

export type OperatorMove = z.infer<typeof operatorMoveSchema>;

export const approvalDecisionSchema = z.enum(["approve", "reject"]);

export type ApprovalDecision = z.infer<typeof approvalDecisionSchema>;

const ownedByAnotherOperatorError = {
  status: 403,
  data: z.object({
    ticketNumber: ticketNumberSchema,
    ownerName: z.string().min(1),
  }),
} as const;

const notInProgressError = {
  status: 409,
  data: z.object({
    ticketNumber: ticketNumberSchema,
    status: z.enum(["open", "waiting_on_customer", "resolved", "closed"]),
  }),
} as const;

const notInQueueError = {
  status: 409,
  data: z.object({
    ticketNumber: ticketNumberSchema,
    status: z.enum(["waiting_on_customer", "resolved", "closed"]),
  }),
} as const;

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
  moveTicket: channelProcedure
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
      TICKET_NOT_IN_PROGRESS: notInProgressError,
      TICKET_OWNED_BY_ANOTHER_OPERATOR: ownedByAnotherOperatorError,
    })
    .input(
      z.object({
        threadId: threadIdSchema,
        operator: channelUserSchema,
        move: operatorMoveSchema,
      })
    )
    .output(
      z.object({
        ticketNumber: ticketNumberSchema,
        status: z.enum(["open", "waiting_on_customer", "resolved"]),
      })
    ),
  decideApproval: channelProcedure
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
      APPROVAL_NOT_FOUND: {
        status: 404,
        data: z.object({ ticketNumber: ticketNumberSchema }),
      },
      APPROVAL_ALREADY_DECIDED: {
        status: 409,
        data: z.object({
          ticketNumber: ticketNumberSchema,
          status: z.enum(["approved", "rejected"]),
          deciderName: z.string().min(1),
        }),
      },
      TICKET_NOT_IN_PROGRESS: notInProgressError,
      TICKET_OWNED_BY_ANOTHER_OPERATOR: ownedByAnotherOperatorError,
    })
    .input(
      z.object({
        threadId: threadIdSchema,
        operator: channelUserSchema,
        decision: approvalDecisionSchema,
      })
    )
    .output(
      z.discriminatedUnion("status", [
        z.object({
          ticketNumber: ticketNumberSchema,
          status: z.literal("approved"),
          tool: z.string().min(1),
          callOutcome: z.enum(["succeeded", "failed"]),
        }),
        z.object({
          ticketNumber: ticketNumberSchema,
          status: z.literal("rejected"),
          tool: z.string().min(1),
        }),
      ])
    ),
  assignTicket: channelProcedure
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
      TICKET_NOT_IN_QUEUE: notInQueueError,
      TICKET_OWNED_BY_ANOTHER_OPERATOR: ownedByAnotherOperatorError,
    })
    .input(
      z.object({
        threadId: threadIdSchema,
        operator: channelUserSchema,
        assignee: channelUserSchema,
      })
    )
    .output(
      z.object({
        ticketNumber: ticketNumberSchema,
        ownerName: z.string().min(1),
        changed: z.boolean(),
      })
    ),
  setTicketUrgency: channelProcedure
    .errors({
      TICKET_NOT_FOUND: { status: 404 },
      TICKET_NOT_IN_QUEUE: notInQueueError,
    })
    .input(
      z.object({
        threadId: threadIdSchema,
        operator: channelUserSchema,
        urgency: ticketUrgencySchema,
      })
    )
    .output(
      z.object({
        ticketNumber: ticketNumberSchema,
        urgency: ticketUrgencySchema,
        changed: z.boolean(),
      })
    ),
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
