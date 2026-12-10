import { describe, expect, it } from "vite-plus/test";

import {
  formatWaiting,
  queueWaiting,
} from "../src/features/tickets/utils/queue-waiting.ts";

const now = Date.parse("2026-12-10T10:00:00.000Z");

const minutesBefore = (minutes: number) =>
  new Date(now - minutes * 60_000).toISOString();

describe(formatWaiting, () => {
  it("shows minutes, then rounded hours, then rounded days", () => {
    expect(formatWaiting(0)).toBe("0 min");
    expect(formatWaiting(46)).toBe("46 min");
    expect(formatWaiting(118)).toBe("2 h");
    expect(formatWaiting(47 * 60 + 29)).toBe("47 h");
    expect(formatWaiting(47 * 60 + 30)).toBe("2 d");
  });
});

describe(queueWaiting, () => {
  it("flags an Open Ticket only once it has waited past the Unclaimed reminder", () => {
    expect(
      queueWaiting({ status: "open", queuedAt: minutesBefore(30) }, 30, now)
    ).toStrictEqual({
      label: "30 min",
      unclaimed: true,
      pastUnclaimedReminder: false,
    });
    expect(
      queueWaiting({ status: "open", queuedAt: minutesBefore(31) }, 30, now)
        .pastUnclaimedReminder
    ).toBeTruthy();
  });

  it("never flags an In progress Ticket, however long it has been in the Queue", () => {
    expect(
      queueWaiting(
        { status: "in_progress", queuedAt: minutesBefore(188) },
        30,
        now
      )
    ).toStrictEqual({
      label: "3 h",
      unclaimed: false,
      pastUnclaimedReminder: false,
    });
  });
});
