import { TaggedError } from "better-result";
import type { Result } from "better-result";

import type {
  CardContent,
  QueuePost,
  ThreadPost,
  TicketCard,
  UrgencyChange,
} from "./render.ts";

export class DiscordRequestFailed extends TaggedError("DiscordRequestFailed")<{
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
  postInQueue: (post: QueuePost) => Promise<Result<void, DiscordRequestFailed>>;
  changeTicketUrgency: (
    threadId: string,
    change: UrgencyChange
  ) => Promise<Result<void, DiscordRequestFailed>>;
}
