import { describe, expect, it } from "vite-plus/test";

import {
  formatMinutes,
  formatScore,
  formatShare,
} from "../src/features/metrics/utils/format-metrics.ts";

describe(formatShare, () => {
  it("shows a whole percent, and a dash when there's nothing to divide", () => {
    expect(formatShare(0.8346)).toBe("83%");
    expect(formatShare(null)).toBe("—");
  });
});

describe(formatScore, () => {
  it("shows the average out of 5 with one decimal", () => {
    expect(formatScore(4.25)).toBe("4.3 / 5");
    expect(formatScore(5)).toBe("5 / 5");
    expect(formatScore(null)).toBe("—");
  });
});

describe(formatMinutes, () => {
  it("shows minutes under an hour and hours from then on", () => {
    expect(formatMinutes(0.4)).toBe("under 1 min");
    expect(formatMinutes(12.5)).toBe("13 min");
    expect(formatMinutes(90)).toBe("1.5 h");
    expect(formatMinutes(null)).toBe("—");
  });
});
