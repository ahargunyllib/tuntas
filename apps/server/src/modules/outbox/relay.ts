import type { BusinessId, CHANNELS } from "@tuntas/db";

export interface OutboxTarget {
  businessId: BusinessId;
  channel: (typeof CHANNELS)[number];
}

interface Session {
  controller: AbortController;
  wake: () => void;
  inFlight: { commandId: string; settle: () => void } | undefined;
}

const keyOf = (target: OutboxTarget) =>
  `${target.businessId}:${target.channel}`;

const whenAborted = async (signal: AbortSignal) => {
  const { promise, resolve } = Promise.withResolvers<"disconnected">();

  if (signal.aborted) {
    resolve("disconnected");
  } else {
    signal.addEventListener(
      "abort",
      () => {
        resolve("disconnected");
      },
      { once: true }
    );
  }

  return await promise;
};

export const createOutboxRelay = (shutdown: AbortSignal) => {
  const sessions = new Map<string, Session>();

  const notify = (target: OutboxTarget) => {
    sessions.get(keyOf(target))?.wake();
  };

  const open = (target: OutboxTarget, request: AbortSignal | undefined) => {
    const key = keyOf(target);
    sessions.get(key)?.controller.abort();

    const controller = new AbortController();

    const signal = AbortSignal.any(
      request === undefined
        ? [controller.signal, shutdown]
        : [controller.signal, shutdown, request]
    );

    const disconnected = whenAborted(signal);
    let wakeup = Promise.withResolvers<"woken">();

    const session: Session = {
      controller,
      wake: () => {
        wakeup.resolve("woken");
      },
      inFlight: undefined,
    };

    sessions.set(key, session);

    const waitForWork = async (maxWaitMs: number) => {
      const timer = Promise.withResolvers<"timed_out">();

      const timeout = setTimeout(() => {
        timer.resolve("timed_out");
      }, maxWaitMs);

      await Promise.race([wakeup.promise, timer.promise, disconnected]);
      clearTimeout(timeout);
      wakeup = Promise.withResolvers<"woken">();
    };

    const deliver = async (commandId: string) => {
      const acked = Promise.withResolvers<"acked">();
      session.inFlight = {
        commandId,
        settle: () => {
          acked.resolve("acked");
        },
      };

      return await Promise.race([acked.promise, disconnected]);
    };

    return {
      signal,
      waitForWork,
      deliver,
      [Symbol.dispose]: () => {
        controller.abort();

        if (sessions.get(key) === session) {
          sessions.delete(key);
        }
      },
    };
  };

  const takeInFlight = (target: OutboxTarget, commandId: string) => {
    const session = sessions.get(keyOf(target));
    const inFlight = session?.inFlight;

    if (session === undefined || inFlight?.commandId !== commandId) {
      return null;
    }

    session.inFlight = undefined;

    return { [Symbol.dispose]: inFlight.settle };
  };

  return { notify, open, takeInFlight };
};

export type OutboxRelay = ReturnType<typeof createOutboxRelay>;
