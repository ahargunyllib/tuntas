import { useQuery } from "@tanstack/react-query";
import type { MetricsPeriodDays } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { MetricsCards } from "../components/metrics-cards";
import { MetricsPeriodTabs } from "../components/metrics-period-tabs";

export const MetricsContainer = ({
  days,
  onDaysChange,
}: {
  days: MetricsPeriodDays;
  onDaysChange: (days: MetricsPeriodDays) => void;
}) => {
  const metrics = useQuery(
    orpc.console.metrics.get.queryOptions({ input: { days } })
  );

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading">Last {days} days</h2>
        <MetricsPeriodTabs days={days} onDaysChange={onDaysChange} />
      </div>
      {metrics.isPending ? <LoadingState label="Loading metrics…" /> : null}
      {metrics.isError ? (
        <LoadError title="We couldn't load the metrics" />
      ) : null}
      {metrics.isSuccess ? <MetricsCards metrics={metrics.data} /> : null}
    </section>
  );
};
