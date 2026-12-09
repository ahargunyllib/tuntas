const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface MetricsPeriod {
  from: Date;
  to: Date;
}

export const metricsPeriod = (days: number, now: Date): MetricsPeriod => {
  const wibNow = now.getTime() + WIB_OFFSET_MS;
  const startOfTodayInWib = wibNow - (wibNow % DAY_MS) - WIB_OFFSET_MS;

  return {
    from: new Date(startOfTodayInWib - (days - 1) * DAY_MS),
    to: now,
  };
};

export const shareOf = (part: number, whole: number) =>
  whole === 0 ? null : part / whole;
