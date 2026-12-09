import { Result } from "better-result";
import { initLogger } from "evlog";
import { describe, expect, it } from "vite-plus/test";

import { answerAssign } from "../src/assign.ts";
import type { AssignPress } from "../src/assign.ts";
import { createFakeServer } from "./fake-server.ts";
import type { FakeServerOptions } from "./fake-server.ts";
import { operator } from "./fixtures.ts";

initLogger({ silent: true });

const THREAD_ID = "1300000000000000000";
const TIMEOUT_MS = 200;

const budi = { externalId: "448123456789099999", displayName: "Budi" };

const pickAssignee = async (
  assignee: AssignPress["assignee"],
  assignTicket: FakeServerOptions["assignTicket"]
) => {
  const server = createFakeServer({ assignTicket });

  const press: AssignPress = {
    threadId: THREAD_ID,
    operator,
    assignee,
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

  await answerAssign(press, { server: server.client, timeoutMs: TIMEOUT_MS });

  return server;
};

describe(answerAssign, () => {
  it("acknowledges the pick, assigns the Ticket, and names its new Owner", async () => {
    const server = await pickAssignee({ ...budi, isBot: false }, () => ({
      ticketNumber: "TCK-1042",
      ownerName: "Budi",
      changed: true,
    }));

    expect(server.assignments).toStrictEqual([
      { threadId: THREAD_ID, operator, assignee: budi },
    ]);
    expect(server.timeline).toStrictEqual([
      "acknowledged",
      "assign to Budi requested",
      "answered: TCK-1042 now belongs to Budi.",
    ]);
  });

  it("refuses a bot without asking the server", async () => {
    const server = await pickAssignee(
      { externalId: "1", displayName: "Tuntas", isBot: true },
      undefined
    );

    expect(server.assignments).toStrictEqual([]);
    expect(server.timeline.at(-1)).toBe(
      "answered: Pick a person, not a bot. Nothing changed."
    );
  });

  it("names the Owner when another Operator assigns their Ticket", async () => {
    const server = await pickAssignee(
      { ...budi, isBot: false },
      ({ errors }) => {
        throw errors.TICKET_OWNED_BY_ANOTHER_OPERATOR({
          data: { ticketNumber: "TCK-1042", ownerName: "Rina" },
        });
      }
    );

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 belongs to Rina. Only its owner can hand it to someone else."
    );
  });

  it("says a Ticket outside the Queue can't be assigned", async () => {
    const server = await pickAssignee(
      { ...budi, isBot: false },
      ({ errors }) => {
        throw errors.TICKET_NOT_IN_QUEUE({
          data: { ticketNumber: "TCK-1042", status: "closed" },
        });
      }
    );

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is Closed, so it can't be assigned."
    );
  });
});
