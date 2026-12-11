import type {
  AiReplyRating,
  ConversationMessage,
  ConversationPage,
  ConversationSummary,
  CustomerTexts,
  InternalNote,
  KnowledgeDocument,
  KnowledgeCheck,
  KnowledgeDocumentSummary,
  KnowledgeGaps,
  KnowledgeWarning,
  QaEntry,
  QueuedTicket,
  Ticket,
} from "@tuntas/contracts";
import type {
  SelectAiReplyRating,
  SelectBusiness,
  SelectKnowledgeCheck,
  SelectKnowledgeDocument,
  SelectKnowledgeWarning,
  SelectQaEntry,
} from "@tuntas/db";

import { formatTicketNumber } from "../../shared/ticket-number.ts";
import type { KnowledgeGapSuggestionView } from "../knowledge-gaps/policy.ts";
import { sectionsOf } from "../knowledge/policy.ts";
import type {
  ConversationSummaryRow,
  InternalNoteRow,
  MessageRow,
  TicketRow,
} from "./repository.ts";

export const QUEUED_TICKET_STATUSES = ["open", "in_progress"] as const;

const AI_UNAVAILABLE_HANDOVER_RUN = {
  decision: "escalate",
  sources: [],
} as const satisfies Extract<ConversationMessage, { author: "ai" }>["agentRun"];

export const toKnowledgeDocumentSummary = (
  document: SelectKnowledgeDocument
): KnowledgeDocumentSummary => ({
  knowledgeDocumentId: document.id,
  title: document.title,
  origin: document.origin,
  sourceUrl: document.sourceUrl,
  fileName: document.fileName,
  characters: document.body.length,
  sections: sectionsOf(document.body),
  updatedAt: document.updatedAt.toISOString(),
});

export const toQaEntry = (entry: SelectQaEntry): QaEntry => ({
  qaEntryId: entry.id,
  question: entry.question,
  answer: entry.answer,
  updatedAt: entry.updatedAt.toISOString(),
});

export const toKnowledgeDocument = (
  document: SelectKnowledgeDocument
): KnowledgeDocument => ({
  ...toKnowledgeDocumentSummary(document),
  body: document.body,
});

export const toKnowledgeCheck = (
  check: Pick<SelectKnowledgeCheck, "status" | "finishedAt"> | null
): KnowledgeCheck | null =>
  check === null
    ? null
    : {
        status: check.status,
        finishedAt: check.finishedAt?.toISOString() ?? null,
      };

export const toKnowledgeWarning = (
  warning: SelectKnowledgeWarning
): KnowledgeWarning => ({
  knowledgeWarningId: warning.id,
  kind: warning.kind,
  sources: warning.sources,
  passage: warning.passage,
  reason: warning.reason,
  createdAt: warning.createdAt.toISOString(),
});

export const toKnowledgeGaps = ({
  run,
  suggestions,
}: {
  run: {
    status: "running" | "succeeded" | "failed";
    startedAt: Date;
    finishedAt: Date | null;
  } | null;
  suggestions: KnowledgeGapSuggestionView[];
}): KnowledgeGaps => ({
  run:
    run === null
      ? null
      : {
          status: run.status,
          startedAt: run.startedAt.toISOString(),
          finishedAt: run.finishedAt?.toISOString() ?? null,
        },
  suggestions: suggestions.map((suggestion) => ({
    knowledgeGapSuggestionId: suggestion.id,
    question: suggestion.question,
    customersWanted: suggestion.customersWanted,
    suggestedAt: suggestion.suggestedAt.toISOString(),
    tickets: suggestion.tickets.map(({ number, openedAt }) => ({
      ticketNumber: formatTicketNumber(number),
      openedAt: openedAt.toISOString(),
    })),
    operatorReplies: suggestion.operatorReplies.map(
      ({ ticketNumber, body, sentAt }) => ({
        ticketNumber: formatTicketNumber(ticketNumber),
        body,
        sentAt: sentAt.toISOString(),
      })
    ),
  })),
});

export const toCustomerTexts = (
  business: Pick<SelectBusiness, "delayNotice" | "aiUnavailableHandover">
): CustomerTexts => ({
  delayNotice: business.delayNotice,
  aiUnavailableHandover: business.aiUnavailableHandover,
});

export const toConversationSummary = (
  row: ConversationSummaryRow
): ConversationSummary => ({
  ...row,
  startedAt: row.startedAt.toISOString(),
  lastMessageAt: row.lastMessageAt.toISOString(),
  ticketNumber:
    row.ticketNumber === null ? null : formatTicketNumber(row.ticketNumber),
});

export const toConversationPage = (
  rows: ConversationSummaryRow[],
  pageSize: number
): ConversationPage => {
  const page = rows.slice(0, pageSize);
  const last = page.at(-1);

  return {
    conversations: page.map(toConversationSummary),
    nextCursor:
      rows.length > pageSize && last !== undefined
        ? {
            lastMessageAt: last.lastMessageAt.toISOString(),
            conversationId: last.conversationId,
          }
        : null,
  };
};

export const toAiReplyRating = ({
  rating,
  correction,
  updatedAt,
}: Pick<
  SelectAiReplyRating,
  "rating" | "correction" | "updatedAt"
>): AiReplyRating => ({
  rating,
  correction,
  ratedAt: updatedAt.toISOString(),
});

const ratingOf = ({ rating, correction, ratedAt }: MessageRow) =>
  rating === null || ratedAt === null
    ? null
    : toAiReplyRating({ rating, correction, updatedAt: ratedAt });

export const toConversationMessage = (row: MessageRow): ConversationMessage => {
  const fields = {
    messageId: row.messageId,
    body: row.body,
    sentAt: row.sentAt.toISOString(),
  };

  switch (row.author) {
    case "customer":
    case "system": {
      return { ...fields, author: row.author };
    }

    case "ai": {
      return {
        ...fields,
        author: "ai",
        agentRun:
          row.decision === null || row.sources === null
            ? AI_UNAVAILABLE_HANDOVER_RUN
            : { decision: row.decision, sources: row.sources },
        rating: ratingOf(row),
      };
    }

    case "operator": {
      if (row.operatorName === null) {
        throw new Error(`Operator message ${row.messageId} has no operator`);
      }

      return { ...fields, author: "operator", operatorName: row.operatorName };
    }

    default: {
      throw new Error("Unknown message author", {
        cause: row.author satisfies never,
      });
    }
  }
};

export const toQueuedTicket = ({
  ticketId: _ticketId,
  handoffSummary: _handoffSummary,
  previousNumber: _previousNumber,
  number,
  openedAt,
  queuedAt,
  ...row
}: TicketRow): QueuedTicket => ({
  ...row,
  ticketNumber: formatTicketNumber(number),
  openedAt: openedAt.toISOString(),
  queuedAt: queuedAt.toISOString(),
});

const toInternalNote = (row: InternalNoteRow): InternalNote => ({
  ...row,
  writtenAt: row.writtenAt.toISOString(),
});

export const toTicket = (
  row: TicketRow,
  internalNotes: InternalNoteRow[]
): Ticket => ({
  ...toQueuedTicket(row),
  previousTicketNumber:
    row.previousNumber === null ? null : formatTicketNumber(row.previousNumber),
  handoffSummary: row.handoffSummary,
  internalNotes: internalNotes.map(toInternalNote),
});
