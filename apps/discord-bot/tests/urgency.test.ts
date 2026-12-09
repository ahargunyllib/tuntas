import { setTimeout as sleep } from "node:timers/promises";

import type { TicketUrgency } from "@tuntas/contracts";
import { Result } from "better-result";
import { initLogger } from "evlog";
import { describe, expect, it } from "vite-plus/test";

import { answerUrgencyChange } from "../src/urgency.ts";
import type { UrgencyPress } from "../src/urgency.ts";
import { createFakeServer } from "./fake-server.ts";
import type { FakeServerOptions } from "./fake-server.ts";
import { operator } from "./fixtures.ts";

initLogger({ silent: true });

const THREAD_ID = "1300000000000000000";
const TIMEOUT_MS = 200;
const SLOW_SERVER_MS = 50;

const pickUrgency = async (
  urgency: TicketUrgency,
  setTicketUrgency: FakeServerOptions["setTicketUrgency"]
) => {
  const server = createFakeServer({ setTicketUrgency });

  const press: UrgencyPress = {
    threadId: THREAD_ID,
    operator,
    urgency,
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

  await answerUrgencyChange(press, {
    server: server.client,
    timeoutMs: TIMEOUT_MS,
  });

  return server;
};

describe(answerUrgencyChange, () => {
  it("acknowledges the pick before asking the server, then names the new urgency", async () => {
    const server = await pickUrgency("high", async () => {
      await sleep(SLOW_SERVER_MS);

      return { ticketNumber: "TCK-1042", urgency: "high", changed: true };
    });

    expect(server.urgencyChanges).toStrictEqual([
      { threadId: THREAD_ID, operator, urgency: "high" },
    ]);
    expect(server.timeline).toStrictEqual([
      "acknowledged",
      "high urgency requested",
      "answered: TCK-1042 is now High urgency.",
    ]);
  });

  it("says the Ticket already had that urgency", async () => {
    const server = await pickUrgency("low", () => ({
      ticketNumber: "TCK-1042",
      urgency: "low",
      changed: false,
    }));

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is already Low urgency."
    );
  });

  it("says nothing changed when the Ticket left the Queue", async () => {
    const server = await pickUrgency("high", ({ errors }) => {
      throw errors.TICKET_NOT_IN_QUEUE({
        data: { ticketNumber: "TCK-1042", status: "resolved" },
      });
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is Resolved, so its urgency can't change."
    );
  });
});
