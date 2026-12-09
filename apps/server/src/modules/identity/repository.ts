import {
  businessesTable,
  customersTable,
  eventsTable,
  redeemedLinkTokensTable,
} from "@tuntas/db";
import type { BusinessId, CustomerId, EncryptedCredentials } from "@tuntas/db";
import { and, eq, sql } from "drizzle-orm";

import type { Executor, Transaction } from "../../shared/database.ts";
import type { CustomerConnection } from "../customer-channel/service.ts";

export const findBusinessIdentityEndpoint = async (
  db: Executor,
  businessId: BusinessId
) =>
  await db.query.businessesTable.findFirst({
    columns: { id: true, identityEndpoint: true, identityCredentials: true },
    where: { id: businessId },
  });

export const updateIdentityEndpoint = async (
  db: Executor,
  businessId: BusinessId,
  values: {
    identityEndpoint: string;
    identityCredentials: EncryptedCredentials | null;
    identityCredentialHeaderNames: string[];
  }
) => {
  await db
    .update(businessesTable)
    .set(values)
    .where(eq(businessesTable.id, businessId));
};

export const clearIdentityEndpoint = async (
  db: Executor,
  businessId: BusinessId
) => {
  await db
    .update(businessesTable)
    .set({
      identityEndpoint: null,
      identityCredentials: null,
      identityCredentialHeaderNames: [],
    })
    .where(eq(businessesTable.id, businessId));
};

export const findRedeemedToken = async (
  db: Executor,
  businessId: BusinessId,
  tokenHash: string
) =>
  await db.query.redeemedLinkTokensTable.findFirst({
    where: { businessId, tokenHash },
  });

export const findChannelCustomer = async (
  db: Executor,
  connection: CustomerConnection,
  externalUserId: string
) =>
  await db.query.customersTable.findFirst({
    columns: { id: true },
    where: {
      businessId: connection.businessId,
      channel: connection.channel,
      externalUserId,
    },
  });

export const insertRedeemedToken = async (
  tx: Transaction,
  values: { businessId: BusinessId; tokenHash: string; customerId: CustomerId }
) => {
  const [inserted] = await tx
    .insert(redeemedLinkTokensTable)
    .values(values)
    .onConflictDoNothing()
    .returning({ customerId: redeemedLinkTokensTable.customerId });

  return inserted;
};

export const markCustomerVerified = async (
  tx: Transaction,
  businessId: BusinessId,
  customerId: CustomerId,
  customerRef: string
) => {
  await tx
    .update(customersTable)
    .set({ verifiedCustomerRef: customerRef, verifiedAt: sql`now()` })
    .where(
      and(
        eq(customersTable.businessId, businessId),
        eq(customersTable.id, customerId)
      )
    );

  await tx.insert(eventsTable).values({
    businessId,
    type: "customer.verified",
    subjectId: customerId,
    data: { method: "account_linking" },
  });
};
