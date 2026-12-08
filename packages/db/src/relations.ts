import { defineRelations } from "drizzle-orm";

import * as schema from "./schemas/index.ts";

export const relations = defineRelations(schema, (r) => ({
  agentRunsTable: {
    conversation: r.one.conversationsTable({
      from: r.agentRunsTable.conversationId,
      to: r.conversationsTable.id,
      optional: false,
    }),
  },
  conversationsTable: {
    customer: r.one.customersTable({
      from: r.conversationsTable.customerId,
      to: r.customersTable.id,
      optional: false,
    }),
    messages: r.many.messagesTable(),
    tickets: r.many.ticketsTable(),
    agentRuns: r.many.agentRunsTable(),
  },
  messagesTable: {
    conversation: r.one.conversationsTable({
      from: r.messagesTable.conversationId,
      to: r.conversationsTable.id,
      optional: false,
    }),
    operator: r.one.operatorsTable({
      from: r.messagesTable.operatorId,
      to: r.operatorsTable.id,
    }),
  },
  ticketsTable: {
    conversation: r.one.conversationsTable({
      from: r.ticketsTable.conversationId,
      to: r.conversationsTable.id,
      optional: false,
    }),
    owner: r.one.operatorsTable({
      from: r.ticketsTable.ownerId,
      to: r.operatorsTable.id,
    }),
    internalNotes: r.many.internalNotesTable(),
  },
  internalNotesTable: {
    ticket: r.one.ticketsTable({
      from: r.internalNotesTable.ticketId,
      to: r.ticketsTable.id,
      optional: false,
    }),
    operator: r.one.operatorsTable({
      from: r.internalNotesTable.operatorId,
      to: r.operatorsTable.id,
      optional: false,
    }),
  },
}));
