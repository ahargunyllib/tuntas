import {
  knowledgeChecksTable,
  knowledgeDocumentsTable,
  knowledgeWarningsTable,
  qaEntriesTable,
} from "@tuntas/db";
import type {
  BusinessId,
  InsertKnowledgeWarning,
  KnowledgeCheckId,
  KnowledgeWarningId,
  SelectKnowledgeCheck,
} from "@tuntas/db";
import {
  and,
  asc,
  desc,
  eq,
  isNotNull,
  isNull,
  notInArray,
  sql,
} from "drizzle-orm";

import type { Executor, Transaction } from "../../shared/database.ts";

const inMs = (delayMs: number) =>
  sql`now() + make_interval(secs => ${delayMs / 1000})`;

export const scheduleKnowledgeChecks = async (
  db: Executor,
  businessIds: BusinessId[],
  delayMs: number
) => {
  if (businessIds.length === 0) {
    return;
  }

  await db
    .insert(knowledgeChecksTable)
    .values(
      businessIds.map((businessId) => ({ businessId, dueAt: inMs(delayMs) }))
    )
    .onConflictDoUpdate({
      target: knowledgeChecksTable.businessId,
      targetWhere: sql`${knowledgeChecksTable.status} = 'pending'`,
      set: { dueAt: sql`excluded.due_at` },
    });
};

export const lockDueCheck = async (
  tx: Transaction,
  businessId: BusinessId | undefined
) => {
  const [check] = await tx
    .select()
    .from(knowledgeChecksTable)
    .where(
      and(
        businessId === undefined
          ? undefined
          : eq(knowledgeChecksTable.businessId, businessId),
        sql`${knowledgeChecksTable.status} = 'pending'
          and ${knowledgeChecksTable.dueAt} <= now()
          and not exists (
            select 1 from ${knowledgeChecksTable} as running
            where running.business_id = ${knowledgeChecksTable.businessId}
              and running.status = 'running'
          )`
      )
    )
    .orderBy(asc(knowledgeChecksTable.dueAt))
    .limit(1)
    .for("update", { skipLocked: true });

  return check;
};

export const claimCheck = async (
  tx: Transaction,
  checkId: KnowledgeCheckId
) => {
  const [claimed] = await tx
    .update(knowledgeChecksTable)
    .set({
      status: "running",
      attempts: sql`${knowledgeChecksTable.attempts} + 1`,
      startedAt: sql`now()`,
    })
    .where(eq(knowledgeChecksTable.id, checkId))
    .returning();

  return claimed;
};

export type CheckRecord = Pick<
  SelectKnowledgeCheck,
  "model" | "inputTokens" | "outputTokens" | "costUsd" | "error"
>;

export const finishCheck = async (
  tx: Transaction,
  checkId: KnowledgeCheckId,
  status: "succeeded" | "failed",
  record: CheckRecord
) => {
  await tx
    .update(knowledgeChecksTable)
    .set({ ...record, status, finishedAt: sql`now()` })
    .where(eq(knowledgeChecksTable.id, checkId));
};

export const hasPendingCheck = async (
  tx: Transaction,
  businessId: BusinessId
) =>
  (await tx.query.knowledgeChecksTable.findFirst({
    columns: { id: true },
    where: { businessId, status: "pending" },
  })) !== undefined;

export const retryCheck = async (
  tx: Transaction,
  checkId: KnowledgeCheckId,
  delayMs: number,
  record: CheckRecord
) => {
  await tx
    .update(knowledgeChecksTable)
    .set({ ...record, status: "pending", dueAt: inMs(delayMs) })
    .where(eq(knowledgeChecksTable.id, checkId));
};

export const failInterruptedChecks = async (db: Executor) =>
  await db
    .update(knowledgeChecksTable)
    .set({
      status: "failed",
      error: "Interrupted by a server restart",
      finishedAt: sql`now()`,
    })
    .where(eq(knowledgeChecksTable.status, "running"))
    .returning({ businessId: knowledgeChecksTable.businessId });

export const latestCheck = async (db: Executor, businessId: BusinessId) => {
  const [check] = await db
    .select()
    .from(knowledgeChecksTable)
    .where(eq(knowledgeChecksTable.businessId, businessId))
    .orderBy(
      desc(knowledgeChecksTable.createdAt),
      desc(knowledgeChecksTable.id)
    )
    .limit(1);

  return check;
};

export const knowledgeUpdatedAt = async (
  tx: Transaction,
  businessId: BusinessId
) => {
  const documents = await tx
    .select({
      id: knowledgeDocumentsTable.id,
      updatedAt: knowledgeDocumentsTable.updatedAt,
    })
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.businessId, businessId));

  const entries = await tx
    .select({ id: qaEntriesTable.id, updatedAt: qaEntriesTable.updatedAt })
    .from(qaEntriesTable)
    .where(eq(qaEntriesTable.businessId, businessId));

  return new Map<string, Date>(
    [...documents, ...entries].map(({ id, updatedAt }) => [id, updatedAt])
  );
};

export const listDismissedWarnings = async (
  tx: Transaction,
  businessId: BusinessId
) =>
  await tx
    .select()
    .from(knowledgeWarningsTable)
    .where(
      and(
        eq(knowledgeWarningsTable.businessId, businessId),
        isNotNull(knowledgeWarningsTable.dismissedAt)
      )
    );

export const replaceWarnings = async (
  tx: Transaction,
  businessId: BusinessId,
  keptDismissals: KnowledgeWarningId[],
  raised: InsertKnowledgeWarning[]
) => {
  await tx
    .delete(knowledgeWarningsTable)
    .where(
      and(
        eq(knowledgeWarningsTable.businessId, businessId),
        notInArray(knowledgeWarningsTable.id, keptDismissals)
      )
    );

  if (raised.length > 0) {
    await tx.insert(knowledgeWarningsTable).values(raised);
  }
};

export const listOpenWarnings = async (db: Executor, businessId: BusinessId) =>
  await db
    .select()
    .from(knowledgeWarningsTable)
    .where(
      and(
        eq(knowledgeWarningsTable.businessId, businessId),
        isNull(knowledgeWarningsTable.dismissedAt)
      )
    )
    .orderBy(
      asc(knowledgeWarningsTable.createdAt),
      asc(knowledgeWarningsTable.id)
    );

export const dismissWarning = async (
  db: Executor,
  businessId: BusinessId,
  warningId: KnowledgeWarningId,
  dismissedBy: string
) => {
  const [dismissed] = await db
    .update(knowledgeWarningsTable)
    .set({ dismissedAt: new Date(), dismissedBy })
    .where(
      and(
        eq(knowledgeWarningsTable.id, warningId),
        eq(knowledgeWarningsTable.businessId, businessId),
        isNull(knowledgeWarningsTable.dismissedAt)
      )
    )
    .returning();

  return dismissed;
};

export const deleteWarningsAbout = async (
  tx: Transaction,
  businessId: BusinessId,
  sourceId: string
) => {
  await tx
    .delete(knowledgeWarningsTable)
    .where(
      and(
        eq(knowledgeWarningsTable.businessId, businessId),
        sql`jsonb_path_exists(${knowledgeWarningsTable.sources}, '$[*] ? (@.knowledgeDocumentId == $id || @.qaEntryId == $id)', jsonb_build_object('id', ${sourceId}::text))`
      )
    );
};
