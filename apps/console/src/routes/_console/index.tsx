import { createFileRoute } from "@tanstack/react-router";
import { METRICS_PERIOD_DAYS } from "@tuntas/contracts";
import { z } from "zod";

import { MetricsContainer } from "@/features/metrics/containers/metrics-container";
import { ServerStatusContainer } from "@/features/system/containers/server-status-container";

const HomePage = () => {
  const { days } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-title">Home</h1>
        <p className="text-muted-foreground">
          How the AI and your Operators are doing for your business.
        </p>
      </div>
      <MetricsContainer
        days={days}
        onDaysChange={(nextDays) => {
          void navigate({ search: { days: nextDays } });
        }}
      />
      <ServerStatusContainer />
    </>
  );
};

export const Route = createFileRoute("/_console/")({
  validateSearch: z.object({
    days: z
      .union(METRICS_PERIOD_DAYS.map((days) => z.literal(days)))
      .default(7),
  }),
  component: HomePage,
});
