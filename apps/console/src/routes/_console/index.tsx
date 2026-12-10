import { createFileRoute } from "@tanstack/react-router";
import { METRICS_PERIOD_DAYS } from "@tuntas/contracts";
import { z } from "zod";

import { AttentionContainer } from "@/features/attention/containers/attention-container";
import { MetricsContainer } from "@/features/metrics/containers/metrics-container";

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
      <AttentionContainer />
      <MetricsContainer
        days={days}
        onDaysChange={(nextDays) => {
          void navigate({ search: { days: nextDays } });
        }}
      />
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
