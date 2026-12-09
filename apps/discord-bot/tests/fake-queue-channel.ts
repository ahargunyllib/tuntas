import { Result } from "better-result";

import { DiscordRequestFailed } from "../src/queue-channel.ts";
import type { QueueChannel } from "../src/queue-channel.ts";
import { restyleTicketSummary } from "../src/render.ts";
import type {
  CardContent,
  QueuePost,
  ThreadPost,
  TicketCard,
} from "../src/render.ts";

interface FakeThread {
  card: TicketCard;
  current: CardContent;
  posts: ThreadPost[];
}

const FIRST_THREAD_ID = 1_300_000_000_000_000_000n;

const missingThread = (threadId: string) =>
  Result.err(
    new DiscordRequestFailed({
      retryable: false,
      message: `Unknown thread ${threadId}`,
    })
  );

export const createFakeQueueChannel = () => {
  const timeline: string[] = [];
  const threads = new Map<string, FakeThread>();
  const queuePosts: QueuePost[] = [];
  let outage: DiscordRequestFailed | null = null;

  const queue: QueueChannel = {
    openTicketThread: async (card) => {
      await Promise.resolve();

      if (outage !== null) {
        return Result.err(outage);
      }

      const threadId = String(FIRST_THREAD_ID + BigInt(threads.size));
      threads.set(threadId, { card, current: card.message, posts: [] });
      timeline.push(`opened ${threadId}`);

      return Result.ok(threadId);
    },
    postInThread: async (threadId, post) => {
      await Promise.resolve();
      const thread = threads.get(threadId);

      if (thread === undefined) {
        return missingThread(threadId);
      }

      thread.posts.push(post);
      timeline.push(`posted in ${threadId}`);

      return Result.ok();
    },
    updateTicketCard: async (threadId, card) => {
      await Promise.resolve();
      const thread = threads.get(threadId);

      if (thread === undefined) {
        return missingThread(threadId);
      }

      thread.current = card;
      timeline.push(`updated ${threadId}`);

      return Result.ok();
    },
    postInQueue: async (post) => {
      await Promise.resolve();

      if (outage !== null) {
        return Result.err(outage);
      }

      queuePosts.push(post);
      timeline.push("posted in the queue");

      return Result.ok();
    },
    changeTicketUrgency: async (threadId, change) => {
      await Promise.resolve();
      const thread = threads.get(threadId);

      if (thread === undefined) {
        return missingThread(threadId);
      }

      thread.card.message.embeds = thread.card.message.embeds.map((embed) =>
        restyleTicketSummary(embed, change)
      );
      timeline.push(`changed urgency of ${threadId}`);

      return Result.ok();
    },
  };

  return {
    queue,
    threads,
    queuePosts,
    timeline,
    failWith: (failure: DiscordRequestFailed) => {
      outage = failure;
    },
  };
};
