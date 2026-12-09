import type { Result } from "better-result";
import { createRequestLogger } from "evlog";

import { CONNECTION_REFUSED_MESSAGE } from "./connection-refused.ts";
import type { ChannelUser } from "./operator-call.ts";
import type { DiscordRequestFailed } from "./queue-channel.ts";
import { unreachable } from "./unreachable.ts";

export interface ButtonPress {
  threadId: string;
  operator: ChannelUser;
  acknowledge: () => Promise<Result<void, DiscordRequestFailed>>;
  answer: (text: string) => Promise<Result<void, DiscordRequestFailed>>;
}

export type PressFailure =
  | { kind: "not_found" }
  | { kind: "connection_refused" }
  | { kind: "failed"; message: string };

export interface PressAnswer {
  outcome: string;
  reply: string;
  error?: string;
}

export const pressFailureAnswer = (failure: PressFailure): PressAnswer => {
  switch (failure.kind) {
    case "not_found": {
      return {
        outcome: failure.kind,
        reply: "This ticket no longer exists.",
      };
    }

    case "connection_refused": {
      return {
        outcome: failure.kind,
        reply:
          "Tuntas didn't accept this bot's connection key, so nothing changed. Ask whoever runs Tuntas to check the Discord bot's settings.",
        error: CONNECTION_REFUSED_MESSAGE,
      };
    }

    case "failed": {
      return {
        outcome: failure.kind,
        reply: "Couldn't reach Tuntas. Try again in a moment.",
        error: failure.message,
      };
    }

    default: {
      return unreachable(failure);
    }
  }
};

export const answerButtonPress = async (
  press: ButtonPress,
  operation: string,
  settle: () => Promise<PressAnswer>
) => {
  const log = createRequestLogger({ operation });
  log.set({
    thread: { id: press.threadId },
    operator: { id: press.operator.externalId },
  });

  using emitted = new DisposableStack();
  emitted.defer(() => {
    log.emit();
  });

  const acknowledged = await press.acknowledge();

  if (acknowledged.isErr()) {
    log.error(acknowledged.error.message);

    return;
  }

  const answer = await settle();
  log.set({ press: { outcome: answer.outcome } });

  if (answer.error !== undefined) {
    log.error(answer.error);
  }

  const answered = await press.answer(answer.reply);

  if (answered.isErr()) {
    log.error(answered.error.message);
  }
};
