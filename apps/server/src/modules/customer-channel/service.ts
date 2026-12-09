import { conversationsTable, customersTable, messagesTable } from "@tuntas/db";
import type {
  BusinessId,
  ConversationId,
  CUSTOMER_CHANNELS,
  CustomerId,
  DB,
  MessageId,
  SelectTicket,
} from "@tuntas/db";
import { and, eq, sql } from "drizzle-orm";

import type { Transaction } from "../../shared/database.ts";
import {
  findTicketOfConversation,
  lockTicketOfConversation,
  routeCustomerMessageToTicket,
} from "../tickets/service.ts";
import type { TicketRoute } from "../tickets/service.ts";

export interface CustomerConnection {
  businessId: BusinessId;
  channel: (typeof CUSTOMER_CHANNELS)[number];
}

export interface IncomingCustomerMessage {
  chat: { externalId: string };
  sender: { externalId: string; displayName: string };
  message: { externalId: string; text: string };
}

export type ReceivedMessage =
  | { status: "duplicate" }
  | {
      status: "accepted";
      conversationId: ConversationId;
      messageId: MessageId;
      ticket: TicketRoute | null;
    };

const isDuplicate = async (
  tx: Transaction,
  connection: CustomerConnection,
  incoming: IncomingCustomerMessage
) => {
  const [existing] = await tx
    .select({ id: messagesTable.id })
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.businessId, connection.businessId),
        eq(messagesTable.externalChannel, connection.channel),
        eq(messagesTable.externalChatId, incoming.chat.externalId),
        eq(messagesTable.externalMessageId, incoming.message.externalId)
      )
    )
    .limit(1);

  return existing !== undefined;
};

export const upsertCustomer = async (
  tx: Transaction,
  connection: CustomerConnection,
  sender: IncomingCustomerMessage["sender"]
) => {
  const [customer] = await tx
    .insert(customersTable)
    .values({
      businessId: connection.businessId,
      channel: connection.channel,
      externalUserId: sender.externalId,
      displayName: sender.displayName,
    })
    .onConflictDoUpdate({
      target: [
        customersTable.businessId,
        customersTable.channel,
        customersTable.externalUserId,
      ],
      set: { displayName: sender.displayName },
    })
    .returning({ id: customersTable.id });

  return customer.id;
};

const openConversation = async (
  tx: Transaction,
  connection: CustomerConnection,
  customerId: CustomerId,
  chatId: string
) => {
  await tx
    .insert(conversationsTable)
    .values({
      businessId: connection.businessId,
      customerId,
      channel: connection.channel,
      externalChatId: chatId,
    })
    .onConflictDoNothing();

  const [conversation] = await tx
    .select({ id: conversationsTable.id })
    .from(conversationsTable)
    .where(
      and(
        eq(conversationsTable.customerId, customerId),
        eq(conversationsTable.channel, connection.channel),
        eq(conversationsTable.status, "open")
      )
    )
    .limit(1);

  return conversation.id;
};

const touchOpenConversation = async (
  tx: Transaction,
  conversationId: ConversationId
) => {
  const [touched] = await tx
    .update(conversationsTable)
    .set({ lastMessageAt: sql`now()` })
    .where(
      and(
        eq(conversationsTable.id, conversationId),
        eq(conversationsTable.status, "open")
      )
    )
    .returning({ id: conversationsTable.id });

  return touched !== undefined;
};

const claimOpenConversation = async (
  tx: Transaction,
  connection: CustomerConnection,
  customerId: CustomerId,
  chatId: string
): Promise<{
  conversationId: ConversationId;
  ticket: SelectTicket | undefined;
}> => {
  const conversationId = await openConversation(
    tx,
    connection,
    customerId,
    chatId
  );

  const lockedTicket = await lockTicketOfConversation(tx, conversationId);

  if (!(await touchOpenConversation(tx, conversationId))) {
    return await claimOpenConversation(tx, connection, customerId, chatId);
  }

  return {
    conversationId,
    ticket:
      lockedTicket ?? (await findTicketOfConversation(tx, conversationId)),
  };
};

export const receiveCustomerMessage = async (
  db: DB,
  connection: CustomerConnection,
  incoming: IncomingCustomerMessage
): Promise<ReceivedMessage> =>
  await db.transaction(async (tx) => {
    if (await isDuplicate(tx, connection, incoming)) {
      return { status: "duplicate" };
    }

    const customerId = await upsertCustomer(tx, connection, incoming.sender);

    const { conversationId, ticket } = await claimOpenConversation(
      tx,
      connection,
      customerId,
      incoming.chat.externalId
    );

    const [message] = await tx
      .insert(messagesTable)
      .values({
        businessId: connection.businessId,
        conversationId,
        author: "customer",
        body: incoming.message.text,
        externalChannel: connection.channel,
        externalChatId: incoming.chat.externalId,
        externalMessageId: incoming.message.externalId,
      })
      .onConflictDoNothing()
      .returning({ id: messagesTable.id });

    if (message === undefined) {
      return { status: "duplicate" };
    }

    return {
      status: "accepted",
      conversationId,
      messageId: message.id,
      ticket:
        ticket === undefined
          ? null
          : await routeCustomerMessageToTicket(
              tx,
              ticket,
              incoming.sender.displayName,
              incoming.message.text
            ),
    };
  });
