import { METRICS_PERIOD_DAYS } from "@tuntas/contracts";
import type { MetricsPeriodDays } from "@tuntas/contracts";

import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";

const isPeriodDays = (value: unknown): value is MetricsPeriodDays =>
  METRICS_PERIOD_DAYS.some((days) => days === value);

export const MetricsPeriodTabs = ({
  days,
  onDaysChange,
}: {
  days: MetricsPeriodDays;
  onDaysChange: (days: MetricsPeriodDays) => void;
}) => (
  <Tabs
    value={days}
    onValueChange={(value) => {
      if (isPeriodDays(value)) {
        onDaysChange(value);
      }
    }}
  >
    <TabsList aria-label="Period">
      {METRICS_PERIOD_DAYS.map((option) => (
        <TabsTrigger key={option} value={option}>
          {option} days
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);
