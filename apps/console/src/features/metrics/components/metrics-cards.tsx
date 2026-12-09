import type { Metrics } from "@tuntas/contracts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/shared/components/ui/card";

import {
  formatCount,
  formatMinutes,
  formatScore,
  formatShare,
} from "../utils/format-metrics";

const MetricCard = ({
  title,
  value,
  detail,
}: {
  title: string;
  value: string;
  detail: string;
}) => (
  <Card size="sm">
    <CardHeader>
      <CardDescription>{title}</CardDescription>
    </CardHeader>
    <CardContent className="flex flex-col gap-1">
      <p className="text-title tabular-nums">{value}</p>
      <p className="text-muted-foreground text-sm">{detail}</p>
    </CardContent>
  </Card>
);

export const MetricsCards = ({ metrics }: { metrics: Metrics }) => {
  const { conversations, tickets, approvals, customerRatings, aiReplyRatings } =
    metrics;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <MetricCard
        title="Answered by AI"
        value={formatShare(conversations.aiAnsweredShare)}
        detail={`${formatCount(conversations.aiAnswered)} answered by AI, ${formatCount(conversations.escalated)} escalated, ${formatCount(conversations.abandoned)} abandoned`}
      />
      <MetricCard
        title="Tickets opened"
        value={formatCount(tickets.opened)}
        detail={`${formatCount(tickets.reopened)} reopened`}
      />
      <MetricCard
        title="Time to claim"
        value={formatMinutes(tickets.medianMinutesToClaim)}
        detail="Median, from a Ticket opening to its first owner"
      />
      <MetricCard
        title="Approvals"
        value={formatCount(approvals.approved + approvals.rejected)}
        detail={`${formatCount(approvals.approved)} approved, ${formatCount(approvals.rejected)} rejected`}
      />
      <MetricCard
        title="Customer rating"
        value={formatScore(customerRatings.averageScore)}
        detail={`${formatCount(customerRatings.answered)} of ${formatCount(customerRatings.asked)} asked answered (${formatShare(customerRatings.responseRate)})`}
      />
      <MetricCard
        title="AI replies you rated"
        value={`${formatCount(aiReplyRatings.good)} good`}
        detail={`${formatCount(aiReplyRatings.bad)} bad`}
      />
    </div>
  );
};
