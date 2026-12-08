// oxlint-disable no-await-in-loop -- a lane runs one unit of work at a time; parallelism comes from the lanes.
import { createRequestLogger } from "evlog";

export interface WorkerOptions {
  name: string;
  lanes: number;
  sweepMs: number;
  wakeDelayMs: number;
}

export interface Worker extends AsyncDisposable {
  wake: () => void;
}

type RunNext = (signal: AbortSignal) => Promise<boolean>;

const createDoorbell = () => {
  let rings = 0;
  const listeners = new Set<() => void>();

  const ring = () => {
    rings += 1;

    for (const listener of listeners) {
      listener();
    }
  };

  const waitForRing = async (
    seen: number,
    timeoutMs: number,
    signal: AbortSignal
  ) => {
    if (rings !== seen || signal.aborted) {
      return;
    }

    const { promise, resolve } = Promise.withResolvers<"woken">();
    using cleanup = new DisposableStack();

    const wakeUp = () => {
      resolve("woken");
    };

    const timer = setTimeout(wakeUp, timeoutMs);

    listeners.add(wakeUp);
    signal.addEventListener("abort", wakeUp, { once: true });
    cleanup.defer(() => {
      clearTimeout(timer);
      listeners.delete(wakeUp);
      signal.removeEventListener("abort", wakeUp);
    });

    await promise;
  };

  return { ring, waitForRing, rings: () => rings };
};

const logSweepFailure = (name: string, error: Error) => {
  const log = createRequestLogger({ operation: `${name}_sweep` });

  log.error(error);
  log.emit();
};

export const startWorker = (
  runNext: RunNext,
  options: WorkerOptions,
  shutdown: AbortSignal
): Worker => {
  const stop = new AbortController();
  const signal = AbortSignal.any([shutdown, stop.signal]);
  const doorbell = createDoorbell();
  const timers = new Set<NodeJS.Timeout>();

  const lane = async () => {
    while (!signal.aborted) {
      const seen = doorbell.rings();
      let ran = false;

      try {
        ran = await runNext(signal);
      } catch (error) {
        logSweepFailure(
          options.name,
          error instanceof Error ? error : new Error("The sweep failed")
        );
      }

      if (!ran) {
        await doorbell.waitForRing(seen, options.sweepMs, signal);
      }
    }
  };

  const lanes = Promise.all(Array.from({ length: options.lanes }, lane));

  const wake = () => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      doorbell.ring();
    }, options.wakeDelayMs);

    timer.unref();
    timers.add(timer);
  };

  return {
    wake,
    [Symbol.asyncDispose]: async () => {
      stop.abort();

      for (const timer of timers) {
        clearTimeout(timer);
      }

      await lanes;
    },
  };
};
