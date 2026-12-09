import type { ApprovalDecision } from "@tuntas/contracts";
import { Result } from "better-result";
import { initLogger } from "evlog";
import { describe, expect, it } from "vite-plus/test";

import { answerDecision } from "../src/decide.ts";
import type { DecisionPress } from "../src/decide.ts";
import { createFakeServer } from "./fake-server.ts";
import type { FakeServerOptions } from "./fake-server.ts";
import { operator } from "./fixtures.ts";

initLogger({ silent: true });

const THREAD_ID = "1300000000000000000";
const TIMEOUT_MS = 200;

const pressDecision = async (
  decision: ApprovalDecision,
  decideApproval: FakeServerOptions["decideApproval"]
) => {
  const server = createFakeServer({ decideApproval });

  const press: DecisionPress = {
    threadId: THREAD_ID,
    operator,
    decision,
    acknowledge: async () => {
      await Promise.resolve();
      server.timeline.push("acknowledged");

      return Result.ok();
    },
    answer: async (text) => {
      await Promise.resolve();
      server.timeline.push(`answered: ${text}`);

      return Result.ok();
    },
  };

  await answerDecision(press, {
    server: server.client,
    timeoutMs: TIMEOUT_MS,
  });

  return server;
};

describe(answerDecision, () => {
  it("acknowledges the press, then tells the Owner to pass on the approved call's result", async () => {
    const server = await pressDecision("approve", () => ({
      ticketNumber: "TCK-1042",
      status: "approved",
      tool: "refund_order",
      callOutcome: "succeeded",
    }));

    expect({
      decisions: server.decisions,
      timeline: server.timeline,
    }).toStrictEqual({
      decisions: [{ threadId: THREAD_ID, operator, decision: "approve" }],
      timeline: [
        "acknowledged",
        "approve requested",
        "answered: Approved. refund_order ran for TCK-1042. Tell the customer the result.",
      ],
    });
  });

  it("says when the approved call failed", async () => {
    const server = await pressDecision("approve", () => ({
      ticketNumber: "TCK-1042",
      status: "approved",
      tool: "refund_order",
      callOutcome: "failed",
    }));

    expect(server.timeline.at(-1)).toBe(
      "answered: Approved, but refund_order failed for TCK-1042. The thread has the error. Handle it with the customer."
    );
  });

  it("confirms a rejection", async () => {
    const server = await pressDecision("reject", () => ({
      ticketNumber: "TCK-1042",
      status: "rejected",
      tool: "refund_order",
    }));

    expect(server.timeline.at(-1)).toBe(
      "answered: Rejected. refund_order wasn't called for TCK-1042. Tell the customer."
    );
  });

  it.each([
    [
      "names the Owner when another Operator presses",
      (
        errors: Parameters<
          NonNullable<FakeServerOptions["decideApproval"]>
        >[0]["errors"]
      ) =>
        errors.TICKET_OWNED_BY_ANOTHER_OPERATOR({
          data: { ticketNumber: "TCK-1042", ownerName: "Budi" },
        }),
      "TCK-1042 belongs to Budi. Only its owner approves or rejects its action.",
    ],
    [
      "names who already decided",
      (
        errors: Parameters<
          NonNullable<FakeServerOptions["decideApproval"]>
        >[0]["errors"]
      ) =>
        errors.APPROVAL_ALREADY_DECIDED({
          data: {
            ticketNumber: "TCK-1042",
            status: "rejected",
            deciderName: "Budi",
          },
        }),
      "Budi already rejected the action on TCK-1042.",
    ],
    [
      "asks for a claim on an Open Ticket",
      (
        errors: Parameters<
          NonNullable<FakeServerOptions["decideApproval"]>
        >[0]["errors"]
      ) =>
        errors.TICKET_NOT_IN_PROGRESS({
          data: { ticketNumber: "TCK-1042", status: "open" },
        }),
      "TCK-1042 is Open. Claim it first to approve or reject its action.",
    ],
  ])("%s", async (_name, refusal, reply) => {
    const server = await pressDecision("approve", ({ errors }) => {
      throw refusal(errors);
    });

    expect(server.timeline.at(-1)).toBe(`answered: ${reply}`);
  });
});
