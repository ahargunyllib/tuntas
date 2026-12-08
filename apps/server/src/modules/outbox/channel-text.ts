import type { StoredOutboxCommand } from "./commands.ts";
import type { OutboxTarget } from "./relay.ts";
import { splitText } from "./split-text.ts";

const MESSAGE_LIMITS: Record<OutboxTarget["channel"], number> = {
  telegram: 4096,
  discord: 2000,
};

const THREAD_POST_LIMIT = 4096;

const textLimitOf = (
  channel: OutboxTarget["channel"],
  kind: "send_message" | "post_to_ticket"
) => (kind === "send_message" ? MESSAGE_LIMITS[channel] : THREAD_POST_LIMIT);

export const fitToChannel = (
  channel: OutboxTarget["channel"],
  command: StoredOutboxCommand
): StoredOutboxCommand[] => {
  if (command.kind !== "send_message" && command.kind !== "post_to_ticket") {
    return [command];
  }

  return splitText(command.text, textLimitOf(channel, command.kind)).map(
    (text) => ({ ...command, text })
  );
};
