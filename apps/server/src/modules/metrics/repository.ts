import { eventsTable } from "@tuntas/db";
import type { BusinessId, DB } from "@tuntas/db";
import { and, count, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { MetricsPeriod } from "./policy.ts";

const inPeriod = (businessId: BusinessId, period: MetricsPeriod) =>
  and(
    eq(eventsTable.businessId, businessId),
    gte(eventsTable.occurredAt, period.from),
    lte(eventsTable.occurredAt, period.to)
  );

const countsBy = async (
  db: DB,
  key: SQL<string | null>,
  where: SQL | undefined
) => {
  const rows = await db
    .select({ key, total: count() })
    .from(eventsTable)
    .where(where)
    .groupBy(key);

  return new Map(rows.map((row) => [row.key, row.total]));
};

export const countConversationOutcomes = async (
  db: DB,
  businessId: BusinessId,
  period: MetricsPeriod
) =>
  await countsBy(
    db,
    sql<string | null>`${eventsTable.data}->>'outcome'`,
    and(
      inPeriod(businessId, period),
      eq(eventsTable.type, "conversation.closed")
    )
  );

export const countEventTypes = async (
  db: DB,
  businessId: BusinessId,
  period: MetricsPeriod,
  types: readonly string[]
) =>
  await countsBy(
    db,
    sql<string | null>`${eventsTable.type}`,
    and(inPeriod(businessId, period), inArray(eventsTable.type, [...types]))
  );

export const medianMinutesToClaim = async (
  db: DB,
  businessId: BusinessId,
  period: MetricsPeriod
) => {
  const [row] = await db
    .select({
      minutes: sql<number | null>`percentile_cont(0.5) within group (
        order by extract(epoch from (first_owned.at - ${eventsTable.occurredAt})) / 60
      )::float8`,
    })
    .from(eventsTable)
    .innerJoinLateral(
      sql`(
        select min(owned.occurred_at) as at from ${eventsTable} as owned
        where owned.subject_id = ${eventsTable.subjectId}
          and (
            owned.type = 'ticket.claimed'
            or (owned.type = 'ticket.assigned' and owned.data->>'from' = 'open')
          )
      ) as first_owned`,
      sql`first_owned.at is not null`
    )
    .where(
      and(inPeriod(businessId, period), eq(eventsTable.type, "ticket.opened"))
    );

  return row.minutes;
};

export const customerRatingTotals = async (
  db: DB,
  businessId: BusinessId,
  period: MetricsPeriod
) => {
  const [row] = await db
    .select({
      answered: count(),
      averageScore: sql<
        number | null
      >`avg((${eventsTable.data}->>'score')::numeric)::float8`,
    })
    .from(eventsTable)
    .where(
      and(
        inPeriod(businessId, period),
        eq(eventsTable.type, "conversation.rated")
      )
    );

  return row;
};

export const countLatestAiReplyRatings = async (
  db: DB,
  businessId: BusinessId,
  period: MetricsPeriod
) => {
  const latest = db
    .selectDistinctOn([eventsTable.subjectId], {
      rating: sql<string | null>`${eventsTable.data}->>'rating'`.as("rating"),
    })
    .from(eventsTable)
    .where(
      and(inPeriod(businessId, period), eq(eventsTable.type, "ai_reply.rated"))
    )
    .orderBy(eventsTable.subjectId, sql`${eventsTable.occurredAt} desc`)
    .as("latest");

  const rows = await db
    .select({ rating: latest.rating, total: count() })
    .from(latest)
    .groupBy(latest.rating);

  return new Map(rows.map((row) => [row.rating, row.total]));
};
