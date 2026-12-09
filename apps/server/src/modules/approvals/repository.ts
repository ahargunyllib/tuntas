import { approvalsTable } from "@tuntas/db";
import type { ApprovalId, InsertApproval, TicketId } from "@tuntas/db";
import { and, eq, sql } from "drizzle-orm";

import type { Executor, Transaction } from "../../shared/database.ts";

export const insertApproval = async (tx: Executor, values: InsertApproval) => {
  const [approval] = await tx.insert(approvalsTable).values(values).returning();

  return approval;
};

export const hasPendingApproval = async (tx: Executor, ticketId: TicketId) => {
  const [pending] = await tx
    .select({ id: approvalsTable.id })
    .from(approvalsTable)
    .where(
      and(
        eq(approvalsTable.ticketId, ticketId),
        eq(approvalsTable.status, "pending")
      )
    )
    .limit(1);

  return pending !== undefined;
};

export const lockApprovalOfTicket = async (
  tx: Transaction,
  ticketId: TicketId
) => {
  const [approval] = await tx
    .select()
    .from(approvalsTable)
    .where(eq(approvalsTable.ticketId, ticketId))
    .for("update")
    .limit(1);

  return approval;
};

export type ApprovalDecisionRecord = Pick<
  InsertApproval,
  | "status"
  | "decidedBy"
  | "callOutcome"
  | "callHttpStatus"
  | "callResult"
  | "callDurationMs"
>;

export const recordApprovalDecision = async (
  tx: Executor,
  approvalId: ApprovalId,
  decision: ApprovalDecisionRecord
) => {
  await tx
    .update(approvalsTable)
    .set({ ...decision, decidedAt: sql`now()` })
    .where(eq(approvalsTable.id, approvalId));
};
