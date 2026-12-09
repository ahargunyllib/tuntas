import type { Metrics } from "@tuntas/contracts";
import type { BusinessId, DB } from "@tuntas/db";

import type { MetricsPeriod } from "./policy.ts";
import { shareOf } from "./policy.ts";
import {
  countConversationOutcomes,
  countEventTypes,
  countLatestAiReplyRatings,
  customerRatingTotals,
  medianMinutesToClaim,
} from "./repository.ts";

const COUNTED_TYPES = [
  "ticket.opened",
  "ticket.reopened",
  "approval.approved",
  "approval.rejected",
] as const;

export const computeMetrics = async (
  db: DB,
  businessId: BusinessId,
  period: MetricsPeriod
): Promise<Metrics> => {
  const [outcomes, types, minutesToClaim, customerRatings, aiReplyRatings] =
    await Promise.all([
      countConversationOutcomes(db, businessId, period),
      countEventTypes(db, businessId, period, COUNTED_TYPES),
      medianMinutesToClaim(db, businessId, period),
      customerRatingTotals(db, businessId, period),
      countLatestAiReplyRatings(db, businessId, period),
    ]);

  const aiAnswered = outcomes.get("ai_answered") ?? 0;
  const escalated = outcomes.get("escalated") ?? 0;
  const asked = aiAnswered + escalated;

  return {
    period: {
      from: period.from.toISOString(),
      to: period.to.toISOString(),
    },
    conversations: {
      aiAnswered,
      escalated,
      abandoned: outcomes.get("abandoned") ?? 0,
      aiAnsweredShare: shareOf(aiAnswered, asked),
    },
    tickets: {
      opened: types.get("ticket.opened") ?? 0,
      reopened: types.get("ticket.reopened") ?? 0,
      medianMinutesToClaim: minutesToClaim,
    },
    approvals: {
      approved: types.get("approval.approved") ?? 0,
      rejected: types.get("approval.rejected") ?? 0,
    },
    customerRatings: {
      asked,
      answered: customerRatings.answered,
      responseRate: shareOf(customerRatings.answered, asked),
      averageScore: customerRatings.averageScore,
    },
    aiReplyRatings: {
      good: aiReplyRatings.get("good") ?? 0,
      bad: aiReplyRatings.get("bad") ?? 0,
    },
  };
};
