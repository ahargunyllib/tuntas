import type {
  ConversationId,
  KnowledgeGapSuggestionId,
  TicketId,
} from "@tuntas/db";
import { z } from "zod";

export const KNOWLEDGE_GAP_WINDOW_DAYS = 30;

export const MAX_KNOWLEDGE_GAP_TICKETS = 200;

export const KNOWLEDGE_GAP_TIMEOUT_MS = 60_000;

export const MAX_KNOWLEDGE_GAP_SUGGESTIONS = 20;

export const MIN_TICKETS_PER_SUGGESTION = 2;

export const MAX_OPERATOR_REPLIES_SHOWN = 5;

const TICKET_TEXT_LIMIT = 500;

const OPERATOR_REPLY_LIMIT = 500;

const QUESTION_LIMIT = 300;

const CUSTOMERS_WANTED_LIMIT = 500;

export interface GapTicket {
  id: TicketId;
  ref: string;
  createdAt: Date;
  customerWants: string;
  escalationReason: string;
}

export interface FoundGap {
  question: string;
  customersWanted: string;
  ticketIds: TicketId[];
}

export const windowStart = (now: Date) =>
  new Date(now.getTime() - KNOWLEDGE_GAP_WINDOW_DAYS * 24 * 60 * 60 * 1000);

export const labelTickets = (tickets: Omit<GapTicket, "ref">[]): GapTicket[] =>
  tickets.map((ticket, index) => ({
    ...ticket,
    ref: `T${index + 1}`,
    customerWants: ticket.customerWants.slice(0, TICKET_TEXT_LIMIT),
    escalationReason: ticket.escalationReason.slice(0, TICKET_TEXT_LIMIT),
  }));

export const modelGroupsSchema = z.object({
  groups: z
    .array(
      z.object({
        question: z
          .string()
          .describe(
            "The question as a customer would ask it, in the customers' language, short enough for a Q&A entry"
          ),
        customersWanted: z
          .string()
          .describe(
            "One plain sentence for the business admin: what these customers wanted"
          ),
        tickets: z
          .array(z.string())
          .describe("The refs of the tickets in the group, such as T1 and T4"),
      })
    )
    .describe("Every group of two or more tickets; empty when there are none"),
});

const nonEmptyText = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((text) => text.slice(0, limit));

export const knowledgeGapGroupsSchema = z.object({
  groups: z.array(
    z.object({
      question: nonEmptyText(QUESTION_LIMIT),
      customersWanted: nonEmptyText(CUSTOMERS_WANTED_LIMIT),
      tickets: z.array(z.string().trim()),
    })
  ),
});

export type ModelGroup = z.infer<
  typeof knowledgeGapGroupsSchema
>["groups"][number];

export const resolveGroups = (
  tickets: GapTicket[],
  groups: ModelGroup[]
): FoundGap[] => {
  const byRef = new Map(tickets.map((ticket) => [ticket.ref, ticket.id]));
  const grouped = new Set<TicketId>();

  return groups.flatMap(({ question, customersWanted, tickets: refs }) => {
    const ticketIds = [
      ...new Set(
        refs
          .map((ref) => byRef.get(ref.toUpperCase()))
          .filter((id) => id !== undefined)
          .filter((id) => !grouped.has(id))
      ),
    ];

    if (ticketIds.length < MIN_TICKETS_PER_SUGGESTION) {
      return [];
    }

    for (const id of ticketIds) {
      grouped.add(id);
    }

    return [{ question, customersWanted, ticketIds }];
  });
};

export const suggestionsToRaise = (
  found: FoundGap[],
  handled: ReadonlySet<TicketId>
) =>
  found
    .filter(({ ticketIds }) => ticketIds.some((id) => !handled.has(id)))
    .slice(0, MAX_KNOWLEDGE_GAP_SUGGESTIONS);

export const hasNewTickets = (
  tickets: Pick<GapTicket, "id" | "createdAt">[],
  handled: ReadonlySet<TicketId>,
  lastGroupedAt: Date | null
) =>
  tickets.length >= MIN_TICKETS_PER_SUGGESTION &&
  tickets.some(
    ({ id, createdAt }) =>
      !handled.has(id) && (lastGroupedAt === null || createdAt > lastGroupedAt)
  );

export interface SuggestionTicketRow {
  suggestionId: KnowledgeGapSuggestionId;
  question: string;
  customersWanted: string;
  suggestedAt: Date;
  ticketId: TicketId;
  ticketNumber: number;
  conversationId: ConversationId;
  openedAt: Date;
  closedAt: Date | null;
}

export interface ConversationReply {
  conversationId: ConversationId;
  body: string;
  sentAt: Date;
}

const repliesDuring = (
  ticket: SuggestionTicketRow,
  replies: ConversationReply[]
) =>
  replies.flatMap(({ conversationId, body, sentAt }) =>
    conversationId === ticket.conversationId &&
    sentAt >= ticket.openedAt &&
    (ticket.closedAt === null || sentAt <= ticket.closedAt)
      ? [
          {
            ticketNumber: ticket.ticketNumber,
            body: body.slice(0, OPERATOR_REPLY_LIMIT),
            sentAt,
          },
        ]
      : []
  );

export const toSuggestions = (
  rows: SuggestionTicketRow[],
  replies: ConversationReply[]
) =>
  [...Map.groupBy(rows, ({ suggestionId }) => suggestionId).values()].map(
    (tickets) => {
      const [first] = tickets;

      return {
        id: first.suggestionId,
        question: first.question,
        customersWanted: first.customersWanted,
        suggestedAt: first.suggestedAt,
        tickets: tickets.map(({ ticketId, ticketNumber, openedAt }) => ({
          ticketId,
          number: ticketNumber,
          openedAt,
        })),
        operatorReplies: tickets
          .flatMap((ticket) => repliesDuring(ticket, replies))
          .toSorted((a, b) => a.sentAt.getTime() - b.sentAt.getTime())
          .slice(-MAX_OPERATOR_REPLIES_SHOWN),
      };
    }
  );

export type KnowledgeGapSuggestionView = ReturnType<
  typeof toSuggestions
>[number];
