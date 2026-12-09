import type { OutboxCommand } from "@tuntas/contracts";
import { channelRefsTable, eventsTable, outboxCommandsTable } from "@tuntas/db";
import type {
  OutboxCommandId,
  SelectOutboxCommand,
  TicketId,
} from "@tuntas/db";
import { Result } from "better-result";
import { and, asc, eq } from "drizzle-orm";

import type { Executor } from "../../shared/database.ts";
import { fitToChannel } from "./channel-text.ts";
import { storedOutboxCommandSchema } from "./commands.ts";
import type { StoredOutboxCommand } from "./commands.ts";
import { CommandPayloadInvalid, TicketThreadMissing } from "./errors.ts";
import { afterFailedDelivery } from "./policy.ts";
import type { OutboxTarget } from "./relay.ts";

const IDLE_POLL_MS = 30_000;

export type AckOutcome =
  | { ok: true; externalId?: string | undefined }
  | { ok: false; retryable: boolean; error: string };

export type NextDelivery =
  | { status: "ready"; command: OutboxCommand }
  | { status: "idle"; checkAgainInMs: number };

export const enqueueOutboxCommands = async (
  db: Executor,
  target: OutboxTarget,
  commands: readonly StoredOutboxCommand[]
): Promise<OutboxCommandId[]> => {
  const parts = commands.flatMap((command) =>
    fitToChannel(target.channel, command)
  );

  if (parts.length === 0) {
    return [];
  }

  const rows = await db
    .insert(outboxCommandsTable)
    .values(
      parts.map(({ kind, ...payload }) => ({
        businessId: target.businessId,
        channel: target.channel,
        kind,
        payload,
      }))
    )
    .returning({ id: outboxCommandsTable.id });

  return rows.map((row) => row.id);
};

export const enqueueOutboxCommand = async (
  db: Executor,
  target: OutboxTarget,
  command: StoredOutboxCommand
): Promise<OutboxCommandId> => {
  const [id] = await enqueueOutboxCommands(db, target, [command]);

  return id;
};

const targetFilter = (target: OutboxTarget) =>
  and(
    eq(outboxCommandsTable.businessId, target.businessId),
    eq(outboxCommandsTable.channel, target.channel)
  );

const parseStored = (row: SelectOutboxCommand) => {
  const parsed = storedOutboxCommandSchema.safeParse({
    ...row.payload,
    kind: row.kind,
  });

  return parsed.success
    ? Result.ok(parsed.data)
    : Result.err(
        new CommandPayloadInvalid({ message: "The stored payload is invalid" })
      );
};

const findThreadId = async (
  db: Executor,
  target: OutboxTarget,
  ticketId: TicketId
) => {
  const [ref] = await db
    .select({ externalId: channelRefsTable.externalId })
    .from(channelRefsTable)
    .where(
      and(
        eq(channelRefsTable.entityType, "ticket"),
        eq(channelRefsTable.entityId, ticketId),
        eq(channelRefsTable.channel, target.channel)
      )
    )
    .limit(1);

  return ref === undefined
    ? Result.err(
        new TicketThreadMissing({
          ticketId,
          message: "The ticket has no thread on this channel",
        })
      )
    : Result.ok(ref.externalId);
};

const toWireCommand = async (
  db: Executor,
  target: OutboxTarget,
  commandId: OutboxCommandId,
  stored: StoredOutboxCommand
): Promise<Result<OutboxCommand, TicketThreadMissing>> => {
  if (stored.kind === "send_message" || stored.kind === "ask_for_rating") {
    return Result.ok({ ...stored, commandId });
  }

  if (stored.kind === "open_ticket") {
    return Result.ok({
      commandId,
      kind: stored.kind,
      ticketNumber: stored.ticketNumber,
      customerName: stored.customerName,
      urgency: stored.urgency,
      summary: stored.summary,
      previousTicketNumber: stored.previousTicketNumber,
      proposedAction: stored.proposedAction,
    });
  }

  const { ticketId, ...command } = stored;
  const threadId = await findThreadId(db, target, ticketId);

  return threadId.isErr()
    ? Result.err(threadId.error)
    : Result.ok({ ...command, commandId, threadId: threadId.value });
};

const failCommand = async (
  db: Executor,
  row: SelectOutboxCommand,
  attempts: number,
  reason: string
) => {
  await db
    .update(outboxCommandsTable)
    .set({ status: "failed", attempts, lastError: reason })
    .where(eq(outboxCommandsTable.id, row.id));
  await db.insert(eventsTable).values({
    businessId: row.businessId,
    type: "outbox_command.failed",
    subjectId: row.id,
    data: { kind: row.kind, channel: row.channel, attempts },
  });
};

const prepareDelivery = async (
  db: Executor,
  target: OutboxTarget,
  row: SelectOutboxCommand
) =>
  await Result.gen(async function* prepare() {
    const stored = yield* parseStored(row);

    return Result.ok(
      yield* Result.await(toWireCommand(db, target, row.id, stored))
    );
  });

export const nextDelivery = async (
  db: Executor,
  target: OutboxTarget
): Promise<NextDelivery> => {
  const [head] = await db
    .select()
    .from(outboxCommandsTable)
    .where(and(targetFilter(target), eq(outboxCommandsTable.status, "pending")))
    .orderBy(asc(outboxCommandsTable.sequence))
    .limit(1);

  if (head === undefined) {
    return { status: "idle", checkAgainInMs: IDLE_POLL_MS };
  }

  const waitMs = head.availableAt.getTime() - Date.now();

  if (waitMs > 0) {
    return { status: "idle", checkAgainInMs: Math.min(waitMs, IDLE_POLL_MS) };
  }

  const command = await prepareDelivery(db, target, head);

  if (command.isOk()) {
    return { status: "ready", command: command.value };
  }

  await db.transaction(async (tx) => {
    await failCommand(tx, head, head.attempts, command.error.message);
  });

  return await nextDelivery(db, target);
};

export const recordAck = async (
  db: Executor,
  target: OutboxTarget,
  commandId: OutboxCommandId,
  outcome: AckOutcome
) =>
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(outboxCommandsTable)
      .where(
        and(
          targetFilter(target),
          eq(outboxCommandsTable.id, commandId),
          eq(outboxCommandsTable.status, "pending")
        )
      )
      .for("update")
      .limit(1);

    if (row === undefined) {
      return "not_pending" as const;
    }

    const attempts = row.attempts + 1;

    if (outcome.ok) {
      await tx
        .update(outboxCommandsTable)
        .set({ status: "sent", attempts, sentAt: new Date(), lastError: null })
        .where(eq(outboxCommandsTable.id, row.id));

      const stored = parseStored(row);

      if (
        stored.isOk() &&
        stored.value.kind === "open_ticket" &&
        outcome.externalId !== undefined
      ) {
        await tx
          .insert(channelRefsTable)
          .values({
            entityType: "ticket",
            entityId: stored.value.ticketId,
            channel: target.channel,
            externalId: outcome.externalId,
          })
          .onConflictDoUpdate({
            target: [
              channelRefsTable.entityType,
              channelRefsTable.entityId,
              channelRefsTable.channel,
            ],
            set: { externalId: outcome.externalId },
          });
      }

      return "sent" as const;
    }

    const next = afterFailedDelivery(attempts, outcome.retryable);

    if (next.status === "failed") {
      await failCommand(tx, row, attempts, outcome.error);

      return "failed" as const;
    }

    await tx
      .update(outboxCommandsTable)
      .set({
        attempts,
        lastError: outcome.error,
        availableAt: new Date(Date.now() + next.retryInMs),
      })
      .where(eq(outboxCommandsTable.id, row.id));

    return "retrying" as const;
  });
