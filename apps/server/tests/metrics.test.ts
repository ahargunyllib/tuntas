import { businessesTable, eventsTable } from "@tuntas/db";
import type { BusinessId, InsertEvent } from "@tuntas/db";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { metricsPeriod } from "../src/modules/metrics/policy.ts";
import { computeMetrics } from "../src/modules/metrics/service.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, consoleClientFor, close } = createHarness();

const NOW = new Date("2026-12-09T05:00:00Z");
const IN_PERIOD = new Date("2026-12-05T03:00:00Z");
const BEFORE_PERIOD = new Date("2026-12-01T03:00:00Z");

const minutesAfter = (start: Date, minutes: number) =>
  new Date(start.getTime() + minutes * 60 * 1000);

const createBusiness = async () => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name: "Toko Contoh" })
    .returning();

  return business.id;
};

type SeededEvent = Pick<InsertEvent, "type" | "subjectId" | "data"> & {
  at?: Date;
};

const seed = async (businessId: BusinessId, events: SeededEvent[]) => {
  await db.insert(eventsTable).values(
    events.map(({ at = IN_PERIOD, ...event }) => ({
      ...event,
      businessId,
      occurredAt: at,
    }))
  );
};

const closed = (outcome: string, at = IN_PERIOD): SeededEvent => ({
  type: "conversation.closed",
  subjectId: crypto.randomUUID(),
  data: { outcome, reason: "idle_time" },
  at,
});

describe(computeMetrics, () => {
  afterAll(async () => {
    await close();
  });

  it("computes every metric from the Business's Events in the period", async () => {
    const businessId = await createBusiness();
    const otherBusinessId = await createBusiness();

    await seed(businessId, [
      closed("ai_answered"),
      closed("ai_answered"),
      closed("ai_answered"),
      closed("escalated"),
      closed("abandoned"),
      closed("ai_answered", BEFORE_PERIOD),
      { type: "ticket.opened", subjectId: "tkt_1", data: {} },
      {
        type: "ticket.claimed",
        subjectId: "tkt_1",
        data: {},
        at: minutesAfter(IN_PERIOD, 10),
      },
      {
        type: "ticket.claimed",
        subjectId: "tkt_1",
        data: {},
        at: minutesAfter(IN_PERIOD, 120),
      },
      { type: "ticket.opened", subjectId: "tkt_2", data: {} },
      {
        type: "ticket.assigned",
        subjectId: "tkt_2",
        data: { from: "open" },
        at: minutesAfter(IN_PERIOD, 30),
      },
      { type: "ticket.opened", subjectId: "tkt_3", data: {} },
      { type: "ticket.reopened", subjectId: "tkt_1", data: {} },
      { type: "approval.approved", subjectId: "tkt_4", data: {} },
      { type: "approval.approved", subjectId: "tkt_5", data: {} },
      { type: "approval.rejected", subjectId: "tkt_6", data: {} },
      { type: "conversation.rated", subjectId: "cnv_1", data: { score: 4 } },
      { type: "conversation.rated", subjectId: "cnv_2", data: { score: 5 } },
      {
        type: "ai_reply.rated",
        subjectId: "msg_1",
        data: { rating: "good" },
      },
      {
        type: "ai_reply.rated",
        subjectId: "msg_1",
        data: { rating: "bad" },
        at: minutesAfter(IN_PERIOD, 5),
      },
      {
        type: "ai_reply.rated",
        subjectId: "msg_2",
        data: { rating: "good" },
      },
    ]);
    await seed(otherBusinessId, [
      closed("escalated"),
      { type: "ticket.opened", subjectId: "tkt_9", data: {} },
    ]);

    await expect(
      computeMetrics(db, businessId, metricsPeriod(7, NOW))
    ).resolves.toStrictEqual({
      period: {
        from: "2026-12-02T17:00:00.000Z",
        to: "2026-12-09T05:00:00.000Z",
      },
      conversations: {
        aiAnswered: 3,
        escalated: 1,
        abandoned: 1,
        aiAnsweredShare: 0.75,
      },
      tickets: { opened: 3, reopened: 1, medianMinutesToClaim: 20 },
      approvals: { approved: 2, rejected: 1 },
      customerRatings: {
        asked: 4,
        answered: 2,
        responseRate: 0.5,
        averageScore: 4.5,
      },
      aiReplyRatings: { good: 1, bad: 1 },
    });
  });

  it("has zeros and no shares for a Business without Events", async () => {
    const businessId = await createBusiness();

    await expect(
      computeMetrics(db, businessId, metricsPeriod(30, NOW))
    ).resolves.toMatchObject({
      conversations: { aiAnswered: 0, aiAnsweredShare: null },
      tickets: { opened: 0, medianMinutesToClaim: null },
      customerRatings: { asked: 0, responseRate: null, averageScore: null },
    });
  });

  it("serves the signed-in Business's metrics to the console", async () => {
    const businessId = await createBusiness();
    await seed(businessId, [{ ...closed("escalated"), at: new Date() }]);

    const client = await consoleClientFor(businessId);

    await expect(
      client.console.metrics.get({ days: 30 })
    ).resolves.toMatchObject({ conversations: { escalated: 1 } });
  });
});
