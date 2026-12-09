import { describe, expect, it } from "vite-plus/test";

import { metricsPeriod, shareOf } from "../src/modules/metrics/policy.ts";

describe(metricsPeriod, () => {
  it("starts the given number of days back, at midnight in WIB", () => {
    const now = new Date("2026-12-09T05:00:00Z");

    expect(metricsPeriod(7, now)).toStrictEqual({
      from: new Date("2026-12-02T17:00:00Z"),
      to: now,
    });
  });

  it("counts a time after midnight WIB as the next day, even while it's still the day before in UTC", () => {
    const now = new Date("2026-12-08T18:30:00Z");

    expect(metricsPeriod(1, now).from).toStrictEqual(
      new Date("2026-12-08T17:00:00Z")
    );
  });
});

describe(shareOf, () => {
  it("divides the part by the whole, and has no share of nothing", () => {
    expect(shareOf(3, 4)).toBe(0.75);
    expect(shareOf(0, 0)).toBeNull();
  });
});
