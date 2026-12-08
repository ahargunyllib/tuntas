import { describe, expect, it } from "vite-plus/test";

import { startWorker } from "../src/shared/worker.ts";

const LONG_SWEEP_MS = 60_000;

const countingRuns = (results: boolean[]) => {
  let calls = 0;
  const waiters: { calls: number; resolve: (value: "reached") => void }[] = [];

  const runNext = async () => {
    calls += 1;

    for (const waiter of waiters.filter((entry) => entry.calls <= calls)) {
      waiter.resolve("reached");
    }

    return await Promise.resolve(results[calls - 1] ?? false);
  };

  const reached = async (target: number) => {
    if (calls >= target) {
      return;
    }

    const { promise, resolve } = Promise.withResolvers<"reached">();
    waiters.push({ calls: target, resolve });
    await promise;
  };

  return { runNext, reached, calls: () => calls };
};

describe(startWorker, () => {
  it("looks for due work at start and keeps going while there is some", async () => {
    const runs = countingRuns([true, true, false]);

    await using worker = startWorker(
      runs.runNext,
      { name: "test", lanes: 1, sweepMs: LONG_SWEEP_MS, wakeDelayMs: 0 },
      new AbortController().signal
    );

    await runs.reached(3);

    expect(worker).toBeDefined();
    expect(runs.calls()).toBe(3);
  });

  it("looks again when woken instead of waiting for the sweep", async () => {
    const runs = countingRuns([false]);

    await using worker = startWorker(
      runs.runNext,
      { name: "test", lanes: 1, sweepMs: LONG_SWEEP_MS, wakeDelayMs: 0 },
      new AbortController().signal
    );

    await runs.reached(1);
    worker.wake();
    await runs.reached(2);

    expect(runs.calls()).toBe(2);
  });

  it("sweeps on a timer when nothing wakes it", async () => {
    const runs = countingRuns([]);

    await using worker = startWorker(
      runs.runNext,
      { name: "test", lanes: 1, sweepMs: 10, wakeDelayMs: 0 },
      new AbortController().signal
    );

    await runs.reached(3);

    expect(worker).toBeDefined();
  });

  it("stops when the shutdown signal aborts", async () => {
    const runs = countingRuns([]);
    const shutdown = new AbortController();

    const worker = startWorker(
      runs.runNext,
      { name: "test", lanes: 2, sweepMs: LONG_SWEEP_MS, wakeDelayMs: 0 },
      shutdown.signal
    );

    await runs.reached(2);
    shutdown.abort();
    await worker[Symbol.asyncDispose]();
    worker.wake();

    expect(runs.calls()).toBe(2);
  });
});
