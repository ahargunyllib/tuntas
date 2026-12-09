import { isSpanContextValid, SpanStatusCode, trace } from "@opentelemetry/api";
import type {
  BusinessId,
  ConversationId,
  DB,
  SelectAgentRun,
  SelectConversation,
  SelectMessage,
} from "@tuntas/db";
import { createId, eventsTable } from "@tuntas/db";
import { Result } from "better-result";
import { createRequestLogger } from "evlog";
import type { RequestLogger } from "evlog";
import { createAILogger } from "evlog/ai";

import type { Executor, Transaction } from "../../shared/database.ts";
import { formatTicketNumber } from "../../shared/ticket-number.ts";
import { startWorker } from "../../shared/worker.ts";
import type { WorkerOptions } from "../../shared/worker.ts";
import { insertApproval } from "../approvals/repository.ts";
import { resolveSources } from "../knowledge/policy.ts";
import type { Knowledge } from "../knowledge/policy.ts";
import { loadKnowledge } from "../knowledge/service.ts";
import type { OutboxRelay } from "../outbox/relay.ts";
import { enqueueOutboxCommand } from "../outbox/service.ts";
import {
  operatorTarget,
  postCustomerMessagesToTicket,
} from "../tickets/service.ts";
import {
  prepareRunTools,
  recordToolCalls,
  toHandoffToolCalls,
} from "../tools/service.ts";
import type {
  ProposedCall,
  RecordedToolCall,
  ToolAccess,
} from "../tools/service.ts";
import { BusinessNotFound, InvalidDecision } from "./errors.ts";
import type { DecideError } from "./errors.ts";
import { decide, noUsage } from "./model.ts";
import type { AgentModel, ModelAnswer } from "./model.ts";
import {
  AGENT_RUN_TIMEOUT_MS,
  aiUnavailableHandoff,
  MAX_ATTEMPTS,
  nextAttemptDelayMs,
} from "./policy.ts";
import { buildPrompt } from "./prompt.ts";
import {
  claimRun,
  customerMessagesSince,
  customerTarget,
  finishRun,
  loadRunContext,
  lockConversation,
  lockDueConversation,
  lockNextDueConversation,
  openTicket,
  requeueInterruptedRuns,
  scheduleRetry,
  sendToCustomer,
} from "./repository.ts";
import type {
  RunContext as ConversationContext,
  NewTicket,
  RunRecord,
} from "./repository.ts";

type RunContext = ConversationContext & { knowledge: Knowledge };

export interface AgentRunSettings {
  quietMs: number;
  runTimeoutMs: number;
  retryDelaysMs: readonly number[];
}

export interface AgentRunDeps {
  db: DB;
  model: AgentModel;
  tools: ToolAccess;
  outboxRelay: Pick<OutboxRelay, "notify">;
  settings: AgentRunSettings;
}

export type RunOutcome =
  | "not_due"
  | "replied"
  | "escalated"
  | "retrying"
  | "gave_up"
  | "interrupted";

const tracer = trace.getTracer("tuntas-server");

interface Escalation {
  ticket: NewTicket;
  handover: string;
  proposal: ProposedCall | null;
}

const requireEscalationForProposal = (
  answer: Result<ModelAnswer, DecideError>,
  proposals: readonly ProposedCall[]
): Result<ModelAnswer, DecideError> =>
  answer.andThen((value) =>
    proposals.length > 0 && value.decision.action === "reply"
      ? Result.err(
          new InvalidDecision({
            message:
              "The AI proposed an action that needs approval, then replied instead of escalating",
            usage: value.usage,
          })
        )
      : Result.ok(value)
  );

const escalate = async (
  tx: Transaction,
  run: SelectAgentRun,
  context: RunContext,
  { ticket, handover, proposal }: Escalation,
  log: RequestLogger
) => {
  const { conversation, customer } = context;
  const { urgency, category, handoffSummary: summary } = ticket;
  await lockConversation(tx, conversation.id);

  const { ticket: opened, previousTicketNumber } = await openTicket(
    tx,
    conversation,
    ticket
  );

  await tx.insert(eventsTable).values({
    businessId: conversation.businessId,
    type: "ticket.opened",
    subjectId: opened.id,
    data: {
      reason: proposal === null ? "escalation" : "approval",
      urgency,
      category,
    },
  });

  if (proposal !== null) {
    const approval = await insertApproval(tx, {
      businessId: conversation.businessId,
      ticketId: opened.id,
      agentRunId: run.id,
      toolId: proposal.toolId,
      toolName: proposal.toolName,
      input: proposal.input,
      customerRef: customer.verifiedCustomerRef,
    });

    await tx.insert(eventsTable).values({
      businessId: conversation.businessId,
      type: "approval.requested",
      subjectId: opened.id,
      data: { approvalId: approval.id, tool: proposal.toolName },
    });

    log.set({ approval: { id: approval.id, tool: proposal.toolName } });
  }

  await enqueueOutboxCommand(tx, operatorTarget(conversation.businessId), {
    kind: "open_ticket",
    ticketId: opened.id,
    ticketNumber: formatTicketNumber(opened.number),
    customerName: customer.displayName,
    urgency,
    summary,
    previousTicketNumber:
      previousTicketNumber === null
        ? null
        : formatTicketNumber(previousTicketNumber),
    proposedAction:
      proposal === null
        ? null
        : { tool: proposal.toolName, input: proposal.input },
  });

  const sentWhileEscalating = await customerMessagesSince(
    tx,
    conversation.id,
    run.answeredThrough
  );

  await postCustomerMessagesToTicket(
    tx,
    opened,
    customer.displayName,
    sentWhileEscalating
  );

  const messageId = await sendToCustomer(tx, conversation, "ai", handover);

  log.set({
    ticket: {
      id: opened.id,
      number: opened.number,
      urgency,
      previousNumber: previousTicketNumber,
    },
  });

  return messageId;
};

const recordAnswer = async (
  tx: Transaction,
  run: SelectAgentRun,
  context: RunContext,
  answer: ModelAnswer,
  calls: RecordedToolCall[],
  proposal: ProposedCall | null,
  record: RunRecord,
  log: RequestLogger
): Promise<RunOutcome> => {
  const { decision } = answer;
  const sources = resolveSources(context.knowledge, decision.sources);
  await recordToolCalls(tx, run, calls);

  log.set({
    agentRun: {
      decision: decision.action,
      sources: sources.length,
      unknownSources: decision.sources.length - sources.length,
    },
  });

  switch (decision.action) {
    case "reply": {
      const messageId = await sendToCustomer(
        tx,
        context.conversation,
        "ai",
        decision.message
      );

      await finishRun(
        tx,
        run.id,
        {
          status: "succeeded",
          decision: "reply",
          sources,
          messageId,
        },
        record
      );

      return "replied";
    }

    case "escalate": {
      const { urgency, category, ...aiSummary } = decision.handoff;

      const messageId = await escalate(
        tx,
        run,
        context,
        {
          ticket: {
            urgency,
            category,
            handoffSummary: {
              ...aiSummary,
              toolCalls: toHandoffToolCalls(calls),
            },
          },
          handover: decision.message,
          proposal,
        },
        log
      );

      await finishRun(
        tx,
        run.id,
        {
          status: "succeeded",
          decision: "escalate",
          sources,
          messageId,
        },
        record
      );

      return "escalated";
    }

    default: {
      throw new Error("Unknown agent decision", {
        cause: decision satisfies never,
      });
    }
  }
};

const recordFailure = async (
  tx: Transaction,
  run: SelectAgentRun,
  context: RunContext,
  error: DecideError,
  calls: RecordedToolCall[],
  record: RunRecord,
  deps: AgentRunDeps,
  log: RequestLogger
): Promise<RunOutcome> => {
  log.set({ agentRun: { error: error._tag } });
  await recordToolCalls(tx, run, calls);

  if (run.attempts < MAX_ATTEMPTS) {
    if (run.attempts === 1) {
      await sendToCustomer(
        tx,
        context.conversation,
        "system",
        context.business.delayNotice
      );
    }

    await scheduleRetry(
      tx,
      run.id,
      nextAttemptDelayMs(deps.settings.retryDelaysMs, run.attempts),
      record
    );

    return "retrying";
  }

  const lastAnswered = await tx.query.agentRunsTable.findFirst({
    where: {
      conversationId: context.conversation.id,
      status: { in: ["succeeded", "failed"] },
    },
    orderBy: { answeredThrough: "desc" },
  });

  const unanswered = await customerMessagesSince(
    tx,
    context.conversation.id,
    lastAnswered?.answeredThrough ?? new Date(0),
    run.answeredThrough
  );

  const messageId = await escalate(
    tx,
    run,
    context,
    {
      ticket: {
        urgency: "normal",
        category: "ai_unavailable",
        handoffSummary: aiUnavailableHandoff(
          unanswered,
          toHandoffToolCalls(calls)
        ),
      },
      handover: context.business.aiUnavailableHandover,
      proposal: null,
    },
    log
  );

  await finishRun(
    tx,
    run.id,
    { status: "failed", decision: null, sources: [], messageId },
    record
  );

  return "gave_up";
};

const execute = async (
  deps: AgentRunDeps,
  run: SelectAgentRun,
  context: RunContext,
  signal: AbortSignal,
  log: RequestLogger
): Promise<RunOutcome> => {
  const startedAt = performance.now();

  const { tools, calls, proposals, proposable, awaitingVerification } =
    await prepareRunTools(
      deps.db,
      deps.tools,
      context.business.id,
      run.id,
      context.customer.verifiedCustomerRef
    );

  const decided = await decide(
    createAILogger(log).wrap(deps.model),
    buildPrompt({
      businessName: context.business.name,
      hasTools: Object.keys(tools).length > 0,
      awaitingVerification,
      proposable,
      knowledge: context.knowledge,
      messages: context.messages,
    }),
    tools,
    signal,
    deps.settings.runTimeoutMs
  );

  if (signal.aborted) {
    return "interrupted";
  }

  const answer = requireEscalationForProposal(decided, proposals);
  const durationMs = Math.round(performance.now() - startedAt);

  const usage = answer.isOk()
    ? answer.value.usage
    : (answer.error.usage ?? noUsage(deps.model.modelId));

  log.set({
    ai: { costUsd: usage.costUsd },
    agentRun: {
      durationMs,
      costUsd: usage.costUsd,
      toolsOffered: Object.keys(tools).length,
      toolCalls: calls.length,
      proposedActions: proposals.length,
      failedToolCalls: calls.filter(
        ({ response }) => response.outcome === "failed"
      ).length,
    },
  });

  const outcome = await deps.db.transaction(async (tx) =>
    answer.isOk()
      ? await recordAnswer(
          tx,
          run,
          context,
          answer.value,
          calls,
          proposals[0] ?? null,
          { ...usage, durationMs, error: null },
          log
        )
      : await recordFailure(
          tx,
          run,
          context,
          answer.error,
          calls,
          {
            ...usage,
            durationMs,
            error: `${answer.error._tag}: ${answer.error.message}`,
          },
          deps,
          log
        )
  );

  deps.outboxRelay.notify(customerTarget(context.conversation));

  if (outcome === "escalated" || outcome === "gave_up") {
    deps.outboxRelay.notify(operatorTarget(context.conversation.businessId));
  }

  return outcome;
};

const withRunEvent = async (
  run: SelectAgentRun,
  conversation: SelectConversation,
  work: (log: RequestLogger) => Promise<RunOutcome>
) =>
  await tracer.startActiveSpan("agent_run", async (span) => {
    const log = createRequestLogger({ operation: "agent_run" });
    const spanContext = span.spanContext();

    if (isSpanContextValid(spanContext)) {
      log.set({ traceId: spanContext.traceId, spanId: spanContext.spanId });
    }

    span.setAttributes({
      "tuntas.agent_run.id": run.id,
      "tuntas.agent_run.attempt": run.attempts,
      "tuntas.conversation.id": conversation.id,
    });
    log.set({
      agentRun: { id: run.id, attempt: run.attempts },
      conversation: { id: conversation.id },
      business: { id: conversation.businessId },
    });

    try {
      const outcome = await work(log);

      log.set({ agentRun: { outcome } });
      span.setAttribute("tuntas.agent_run.outcome", outcome);

      if (outcome === "retrying" || outcome === "gave_up") {
        log.warn("the agent run failed");
      }

      return outcome;
    } catch (error) {
      const failure =
        error instanceof Error ? error : new Error("Agent run crashed");

      log.error(failure);
      span.recordException(failure);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      log.emit();
      span.end();
    }
  });

const run = async (
  deps: AgentRunDeps,
  signal: AbortSignal,
  lock: (tx: Transaction) => Promise<SelectConversation | undefined>
): Promise<RunOutcome> => {
  const claimed = await deps.db.transaction(async (tx) => {
    const conversation = await lock(tx);

    if (conversation === undefined) {
      return null;
    }

    const agentRun = await claimRun(tx, conversation);

    const context = await loadRunContext(
      tx,
      conversation,
      agentRun.answeredThrough
    );

    const knowledge = await loadKnowledge(tx, conversation.businessId);

    return { agentRun, context: { ...context, knowledge } };
  });

  if (claimed === null) {
    return "not_due";
  }

  return await withRunEvent(
    claimed.agentRun,
    claimed.context.conversation,
    async (log) =>
      await execute(deps, claimed.agentRun, claimed.context, signal, log)
  );
};

export const runNextConversation = async (
  deps: AgentRunDeps,
  signal: AbortSignal
) =>
  await run(
    deps,
    signal,
    async (tx) => await lockNextDueConversation(tx, deps.settings.quietMs)
  );

export const runConversation = async (
  deps: AgentRunDeps,
  conversationId: ConversationId,
  signal: AbortSignal
) =>
  await run(
    deps,
    signal,
    async (tx) =>
      await lockDueConversation(tx, deps.settings.quietMs, conversationId)
  );

export const startAgentRunWorker = async (
  deps: AgentRunDeps,
  options: Omit<WorkerOptions, "name">,
  shutdown: AbortSignal
) => {
  await requeueInterruptedRuns(deps.db);

  return startWorker(
    async (signal) => (await runNextConversation(deps, signal)) !== "not_due",
    { ...options, name: "agent_run" },
    shutdown
  );
};

export interface BusinessDecisionRequest {
  businessId: BusinessId;
  verifiedCustomerRef: string | null;
  messages: Pick<SelectMessage, "author" | "body">[];
}

export const decideAsBusiness = async (
  db: Executor,
  model: AgentModel,
  access: ToolAccess,
  { businessId, verifiedCustomerRef, messages }: BusinessDecisionRequest,
  signal: AbortSignal
): Promise<
  Result<
    ModelAnswer & {
      toolCalls: RecordedToolCall[];
      proposedCall: ProposedCall | null;
    },
    DecideError | BusinessNotFound
  >
> => {
  const business = await db.query.businessesTable.findFirst({
    where: { id: businessId },
  });

  if (business === undefined) {
    return Result.err(
      new BusinessNotFound({ message: `No Business ${businessId}` })
    );
  }

  const knowledge = await loadKnowledge(db, businessId);

  const { tools, calls, proposals, proposable, awaitingVerification } =
    await prepareRunTools(
      db,
      access,
      businessId,
      createId("agentRun"),
      verifiedCustomerRef
    );

  const answer = await decide(
    model,
    buildPrompt({
      businessName: business.name,
      hasTools: Object.keys(tools).length > 0,
      awaitingVerification,
      proposable,
      knowledge,
      messages,
    }),
    tools,
    signal,
    AGENT_RUN_TIMEOUT_MS
  );

  return requireEscalationForProposal(answer, proposals).map((value) => ({
    ...value,
    toolCalls: calls,
    proposedCall: proposals[0] ?? null,
  }));
};
