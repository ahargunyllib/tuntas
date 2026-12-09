import { setTimeout as sleep } from "node:timers/promises";

import { Result } from "better-result";
import { initLogger } from "evlog";
import { describe, expect, it } from "vite-plus/test";

import type { ButtonPress } from "../src/button-press.ts";
import { answerClaim } from "../src/claim.ts";
import { createFakeServer } from "./fake-server.ts";
import type { FakeServerOptions } from "./fake-server.ts";
import { operator } from "./fixtures.ts";

initLogger({ silent: true });

const THREAD_ID = "1300000000000000000";
const TIMEOUT_MS = 200;
const SLOW_SERVER_MS = 50;

const pressClaim = async (claimTicket: FakeServerOptions["claimTicket"]) => {
  const server = createFakeServer({ claimTicket });

  const press: ButtonPress = {
    threadId: THREAD_ID,
    operator,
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

  await answerClaim(press, { server: server.client, timeoutMs: TIMEOUT_MS });

  return server;
};

describe(answerClaim, () => {
  it("acknowledges the press before asking the server, then answers with the ticket number", async () => {
    const server = await pressClaim(async () => {
      await sleep(SLOW_SERVER_MS);

      return { ticketNumber: "TCK-1042" };
    });

    expect(server.claims).toStrictEqual([{ threadId: THREAD_ID, operator }]);
    expect(server.timeline).toStrictEqual([
      "acknowledged",
      "claim requested",
      "answered: TCK-1042 is yours.",
    ]);
  });

  it("names the owner when the ticket is already claimed", async () => {
    const server = await pressClaim(({ errors }) => {
      throw errors.TICKET_ALREADY_CLAIMED({
        data: { ticketNumber: "TCK-1042", ownerName: "Rina" },
      });
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is already claimed by Rina."
    );
  });

  it("says so when the thread's ticket no longer exists", async () => {
    const server = await pressClaim(({ errors }) => {
      throw errors.TICKET_NOT_FOUND();
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: This ticket no longer exists."
    );
  });

  it("says why a Closed ticket can't be claimed", async () => {
    const server = await pressClaim(({ errors }) => {
      throw errors.TICKET_NOT_CLAIMABLE({
        data: { ticketNumber: "TCK-1042", status: "closed" },
      });
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: TCK-1042 is Closed, so it can't be claimed."
    );
  });

  it("tells the Operator to check the bot's settings when the server refuses its key", async () => {
    const server = await pressClaim(({ errors }) => {
      throw errors.UNAUTHORIZED();
    });

    expect(server.timeline.at(-1)).toBe(
      "answered: Tuntas didn't accept this bot's connection key, so nothing changed. Ask whoever runs Tuntas to check the Discord bot's settings."
    );
  });

  it("answers within its timeout when the server doesn't respond", async () => {
    const started = Date.now();

    const server = await pressClaim(async ({ signal }) => {
      await sleep(TIMEOUT_MS * 10, undefined, { signal });

      return { ticketNumber: "TCK-1042" };
    });

    expect(Date.now() - started).toBeLessThan(TIMEOUT_MS * 5);
    expect(server.timeline.at(-1)).toBe(
      "answered: Couldn't reach Tuntas. Try again in a moment."
    );
  });
});
