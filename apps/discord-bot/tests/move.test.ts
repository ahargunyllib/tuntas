import { setTimeout as sleep } from "node:timers/promises";

import type { OperatorMove } from "@tuntas/contracts";
import { Result } from "better-result";
import { initLogger } from "evlog";
import { describe, expect, it } from "vite-plus/test";

import { answerMove } from "../src/move.ts";
import type { MovePress } from "../src/move.ts";
import { createFakeServer } from "./fake-server.ts";
import type { FakeServerOptions } from "./fake-server.ts";
import { operator } from "./fixtures.ts";

initLogger({ silent: true });

const THREAD_ID = "1300000000000000000";
const TIMEOUT_MS = 200;
const SLOW_SERVER_MS = 50;

const pressMove = async (
  move: OperatorMove,
  moveTicket: FakeServerOptions["moveTicket"]
) => {
  const server = createFakeServer({ moveTicket });

  const press: MovePress = {
    threadId: THREAD_ID,
    operator,
    move,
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

  await answerMove(press, { server: server.client, timeoutMs: TIMEOUT_MS });

  return server;
};

describe(answerMove, () => {
  it("acknowledges the press before asking the server, then names the Ticket's new state", async () => {
    const server = await pressMove("resolve", async () => {
      await sleep(SLOW_SERVER_MS);

      return { ticketNumber: "TCK-1042", status: "resolved" };
    });

    expect(server.moves).toStrictEqual([
      { threadId: THREAD_ID, operator, move: "resolve" },
    ]);
    expect(server.timeline).toStrictEqual([
      "acknowledged",
      "resolve requested",
      "answered: TCK-1042 is now Resolved.",
    ]);
  });

  it("says a released Ticket is back in the queue", async () => {
    const server = await pressMove("release", () => ({
      ticketNumber: "TCK-1042",
      status: "open",
    }));

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is back in the queue for anyone to claim."
    );
  });

  it("names the Owner when another Operator presses", async () => {
    const server = await pressMove("wait_on_customer", ({ errors }) => {
      throw errors.TICKET_OWNED_BY_ANOTHER_OPERATOR({
        data: { ticketNumber: "TCK-1042", ownerName: "Rina" },
      });
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 belongs to Rina. Only its owner can change it."
    );
  });

  it("says nothing changed when the Ticket already left In progress", async () => {
    const server = await pressMove("resolve", ({ errors }) => {
      throw errors.TICKET_NOT_IN_PROGRESS({
        data: { ticketNumber: "TCK-1042", status: "resolved" },
      });
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is Resolved, so nothing changed."
    );
  });

  it("answers within its timeout when the server doesn't respond", async () => {
    const server = await pressMove("release", async ({ signal }) => {
      await sleep(TIMEOUT_MS * 10, undefined, { signal });

      return { ticketNumber: "TCK-1042", status: "open" };
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: Couldn't reach Tuntas. Try again in a moment."
    );
  });
});
