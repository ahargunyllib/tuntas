// oxlint-disable no-await-in-loop -- a stream sends one command at a time and waits for its ack (ADR-006).
import { createRequestLogger } from "evlog";

import { os } from "../../orpc.ts";
import { anyConnection } from "../channel-connections/middleware.ts";
import { nextDelivery, recordAck } from "./service.ts";

export const outboxRouter = {
  stream: os.outbox.stream.use(anyConnection).handler(async function* stream({
    context,
    signal,
  }) {
    const { connection } = context;

    const target = {
      businessId: connection.businessId,
      channel: connection.channel,
    };

    using session = context.outboxRelay.open(target, signal);

    while (!session.signal.aborted) {
      const next = await nextDelivery(context.db, target);

      if (next.status === "idle") {
        await session.waitForWork(next.checkAgainInMs);
        continue;
      }

      const { command } = next;
      const log = createRequestLogger({ operation: "outbox_delivery" });
      log.set({
        business: { id: connection.businessId },
        channelConnection: { id: connection.id, channel: connection.channel },
        outboxCommand: { id: command.commandId, kind: command.kind },
      });

      const delivery = session.deliver(command.commandId);

      try {
        yield command;
        log.set({ outboxDelivery: { outcome: await delivery } });
      } finally {
        log.emit();
      }
    }
  }),
  ack: os.outbox.ack
    .use(anyConnection)
    .handler(async ({ context, input, errors }) => {
      const { connection } = context;

      const target = {
        businessId: connection.businessId,
        channel: connection.channel,
      };

      context.log.set({ outboxCommand: { id: input.commandId } });

      using inFlight = context.outboxRelay.takeInFlight(
        target,
        input.commandId
      );

      if (inFlight === null) {
        throw errors.COMMAND_NOT_IN_FLIGHT();
      }

      const status = await recordAck(
        context.db,
        target,
        input.commandId,
        input.outcome
      );

      context.log.set({ outboxCommand: { status } });

      return {};
    }),
};
