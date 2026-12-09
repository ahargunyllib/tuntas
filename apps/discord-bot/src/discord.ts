import { Result } from "better-result";
import {
  ChannelType,
  Client,
  DiscordAPIError,
  Events,
  GatewayIntentBits,
  HTTPError,
  MessageFlags,
  RateLimitError,
  ThreadAutoArchiveDuration,
} from "discord.js";
import type { Message, MessageComponentInteraction } from "discord.js";
import { z } from "zod";

import { answerAssign } from "./assign.ts";
import type { ButtonPress } from "./button-press.ts";
import { answerClaim } from "./claim.ts";
import { answerDecision } from "./decide.ts";
import { failureMessage } from "./failure-message.ts";
import { answerMove } from "./move.ts";
import type { OperatorCallOptions } from "./operator-call.ts";
import { DiscordRequestFailed } from "./queue-channel.ts";
import type { QueueChannel } from "./queue-channel.ts";
import {
  ASSIGN_SELECT_ID,
  CLAIM_BUTTON_ID,
  decisionOfButton,
  moveOfButton,
  restyleTicketSummary,
  URGENCY_SELECT_ID,
  urgencyOfSelect,
} from "./render.ts";
import { forwardThreadMessage } from "./thread-message.ts";
import type { ThreadMessage } from "./thread-message.ts";
import { answerUrgencyChange } from "./urgency.ts";

const DISCORD_REQUEST_TIMEOUT_MS = 10_000;
const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;

const NO_MENTIONS = { parse: [] };

const discordFailure = z.union([
  z.instanceof(DiscordAPIError).transform((refusal) => ({
    retryable:
      refusal.status === TOO_MANY_REQUESTS ||
      refusal.status >= FIRST_SERVER_ERROR,
    message: `Discord ${refusal.status} (${refusal.code}): ${refusal.message}`,
  })),
  z.instanceof(HTTPError).transform((refusal) => ({
    retryable: true,
    message: `Discord ${refusal.status}: ${refusal.message}`,
  })),
  z.instanceof(RateLimitError).transform((limit) => ({
    retryable: true,
    message: `Discord rate limit on ${limit.route}`,
  })),
  z.unknown().transform((cause) => ({
    retryable: true,
    message: failureMessage.parse(cause),
  })),
]);

const discordCall = async <Value>(request: () => Promise<Value>) =>
  await Result.tryPromise({
    try: request,
    catch: (cause) => new DiscordRequestFailed(discordFailure.parse(cause)),
  });

const notUsable = (message: string) =>
  Result.err(new DiscordRequestFailed({ retryable: false, message }));

export const createDiscordClient = () =>
  new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
    rest: { timeout: DISCORD_REQUEST_TIMEOUT_MS },
  });

export const createQueueChannel = (
  client: Client,
  queueChannelId: string
): QueueChannel => {
  const fetchQueueChannel = async () => {
    const channel = await discordCall(
      async () => await client.channels.fetch(queueChannelId)
    );

    return channel.andThen((found) =>
      found?.type === ChannelType.GuildText
        ? Result.ok(found)
        : notUsable("The queue channel isn't a text channel")
    );
  };

  const fetchThread = async (threadId: string) => {
    const channel = await discordCall(
      async () => await client.channels.fetch(threadId)
    );

    return channel.andThen((found) =>
      found?.isThread() === true && found.parentId === queueChannelId
        ? Result.ok(found)
        : notUsable("The ticket thread isn't in the queue channel")
    );
  };

  return {
    openTicketThread: async (card) =>
      await Result.gen(async function* openTicketThread() {
        const channel = yield* Result.await(fetchQueueChannel());

        const message = yield* Result.await(
          discordCall(
            async () =>
              await channel.send({
                ...card.message,
                allowedMentions: NO_MENTIONS,
              })
          )
        );

        const thread = yield* Result.await(
          discordCall(
            async () =>
              await message.startThread({
                name: card.threadName,
                autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek,
              })
          )
        );

        return Result.ok(thread.id);
      }),
    postInThread: async (threadId, post) =>
      await Result.gen(async function* postInThread() {
        const thread = yield* Result.await(fetchThread(threadId));
        yield* Result.await(
          discordCall(
            async () =>
              await thread.send({ ...post, allowedMentions: NO_MENTIONS })
          )
        );

        return Result.ok();
      }),
    updateTicketCard: async (threadId, card) =>
      await Result.gen(async function* updateTicketCard() {
        const channel = yield* Result.await(fetchQueueChannel());
        yield* Result.await(
          discordCall(
            async () =>
              await channel.messages.edit(threadId, {
                ...card,
                allowedMentions: NO_MENTIONS,
              })
          )
        );

        return Result.ok();
      }),
    postInQueue: async (post) =>
      await Result.gen(async function* postInQueue() {
        const channel = yield* Result.await(fetchQueueChannel());
        yield* Result.await(
          discordCall(
            async () =>
              await channel.send({ ...post, allowedMentions: NO_MENTIONS })
          )
        );

        return Result.ok();
      }),
    changeTicketUrgency: async (threadId, change) =>
      await Result.gen(async function* changeTicketUrgency() {
        const channel = yield* Result.await(fetchQueueChannel());

        const card = yield* Result.await(
          discordCall(async () => await channel.messages.fetch(threadId))
        );

        const [summary] = card.embeds;

        if (summary === undefined) {
          return notUsable("The ticket card has no handoff summary");
        }

        yield* Result.await(
          discordCall(
            async () =>
              await card.edit({
                embeds: [restyleTicketSummary(summary.toJSON(), change)],
                allowedMentions: NO_MENTIONS,
              })
          )
        );

        return Result.ok();
      }),
  };
};

const toButtonPress = (
  interaction: MessageComponentInteraction
): ButtonPress => ({
  threadId: interaction.message.id,
  operator: {
    externalId: interaction.user.id,
    displayName: interaction.inCachedGuild()
      ? interaction.member.displayName
      : interaction.user.displayName,
  },
  acknowledge: async () =>
    await discordCall(async () => {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    }),
  answer: async (text) =>
    await discordCall(async () => {
      await interaction.editReply({
        content: text,
        allowedMentions: NO_MENTIONS,
      });
    }),
});

const toThreadMessage = (message: Message<true>): ThreadMessage => ({
  threadId: message.channelId,
  operator: {
    externalId: message.author.id,
    displayName: message.member?.displayName ?? message.author.displayName,
  },
  message: {
    externalId: message.id,
    text: message.content,
    sentAt: message.createdAt.toISOString(),
  },
  react: async (emoji) =>
    await discordCall(async () => {
      await message.react(emoji);
    }),
});

const isOperatorThreadMessage = (
  message: Message,
  queueChannelId: string
): message is Message<true> =>
  !(message.author.bot || message.system) &&
  message.inGuild() &&
  message.channel.isThread() &&
  message.channel.parentId === queueChannelId &&
  message.content.trim() !== "";

export const listenToOperators = (
  client: Client,
  queueChannelId: string,
  options: OperatorCallOptions
) => {
  const inFlight = new Set<Promise<void>>();

  const track = async (work: Promise<void>) => {
    inFlight.add(work);

    using settled = new DisposableStack();
    settled.defer(() => {
      inFlight.delete(work);
    });

    await work;
  };

  client.on(Events.InteractionCreate, (interaction) => {
    if (
      !interaction.isMessageComponent() ||
      interaction.channelId !== queueChannelId
    ) {
      return;
    }

    if (interaction.isUserSelectMenu()) {
      const assignee = interaction.users.first();

      if (interaction.customId === ASSIGN_SELECT_ID && assignee !== undefined) {
        void track(
          answerAssign(
            {
              ...toButtonPress(interaction),
              assignee: {
                externalId: assignee.id,
                displayName:
                  (interaction.inCachedGuild()
                    ? interaction.members.get(assignee.id)?.displayName
                    : undefined) ?? assignee.displayName,
                isBot: assignee.bot,
              },
            },
            options
          )
        );
      }

      return;
    }

    if (interaction.isStringSelectMenu()) {
      const urgency = urgencyOfSelect.safeParse(interaction.values);

      if (interaction.customId === URGENCY_SELECT_ID && urgency.success) {
        void track(
          answerUrgencyChange(
            { ...toButtonPress(interaction), urgency: urgency.data },
            options
          )
        );
      }

      return;
    }

    if (!interaction.isButton()) {
      return;
    }

    if (interaction.customId === CLAIM_BUTTON_ID) {
      void track(answerClaim(toButtonPress(interaction), options));

      return;
    }

    const decision = decisionOfButton.safeParse(interaction.customId);

    if (decision.success) {
      void track(
        answerDecision(
          { ...toButtonPress(interaction), decision: decision.data },
          options
        )
      );

      return;
    }

    const move = moveOfButton.safeParse(interaction.customId);

    if (move.success) {
      void track(
        answerMove({ ...toButtonPress(interaction), move: move.data }, options)
      );
    }
  });

  client.on(Events.MessageCreate, (message) => {
    if (isOperatorThreadMessage(message, queueChannelId)) {
      void track(forwardThreadMessage(toThreadMessage(message), options));
    }
  });

  return {
    settle: async () => {
      client.removeAllListeners(Events.InteractionCreate);
      client.removeAllListeners(Events.MessageCreate);
      await Promise.allSettled(inFlight);
    },
  };
};
