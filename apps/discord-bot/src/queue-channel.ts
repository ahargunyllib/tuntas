import { TaggedError as taggedError } from "better-result";
import type { Result } from "better-result";

import type { CardContent, ThreadPost, TicketCard } from "./render.ts";

export class DiscordRequestFailed extends taggedError("DiscordRequestFailed")<{
  retryable: boolean;
  message: string;
}> {}

export interface QueueChannel {
  openTicketThread: (
    card: TicketCard
  ) => Promise<Result<string, DiscordRequestFailed>>;
  postInThread: (
    threadId: string,
    post: ThreadPost
  ) => Promise<Result<void, DiscordRequestFailed>>;
  updateTicketCard: (
    threadId: string,
    card: CardContent
  ) => Promise<Result<void, DiscordRequestFailed>>;
}
