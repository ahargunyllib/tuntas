import { describe, expect, it } from "vite-plus/test";

import {
  afterFailedDelivery,
  MAX_DELIVERY_ATTEMPTS,
} from "../src/modules/outbox/policy.ts";

describe(afterFailedDelivery, () => {
  it("retries a retryable failure with a growing backoff", () => {
    expect(afterFailedDelivery(1, true)).toStrictEqual({
      status: "pending",
      retryInMs: 1000,
    });
    expect(afterFailedDelivery(3, true)).toStrictEqual({
      status: "pending",
      retryInMs: 4000,
    });
  });

  it("fails a command after the last attempt", () => {
    expect(afterFailedDelivery(MAX_DELIVERY_ATTEMPTS, true)).toStrictEqual({
      status: "failed",
    });
  });

  it("fails a command at once when the failure isn't retryable", () => {
    expect(afterFailedDelivery(1, false)).toStrictEqual({ status: "failed" });
  });
});
