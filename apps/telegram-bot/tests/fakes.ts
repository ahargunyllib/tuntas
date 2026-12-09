import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { json } from "node:stream/consumers";

import { createRouterClient, implement } from "@orpc/server";
import { contract } from "@tuntas/contracts";
import { initLogger } from "evlog";
import type { WideEvent } from "evlog";
import type { BotFullInfo } from "grammy/types";
import { z } from "zod";

import { createBot } from "../src/bot.ts";
import type { ChannelServer } from "../src/channel-server.ts";

export const wideEvents: WideEvent[] = [];

initLogger({
  silent: true,
  drain: ({ event }) => {
    wideEvents.push(event);
  },
});

const os = implement(contract);

type ReceiveMessageHandler = Parameters<
  typeof os.customerChannel.receiveMessage.handler
>[0];

type LinkIdentityHandler = Parameters<
  typeof os.customerChannel.linkIdentity.handler
>[0];

type RateConversationHandler = Parameters<
  typeof os.customerChannel.rateConversation.handler
>[0];

type StreamHandler = Parameters<typeof os.outbox.stream.handler>[0];

type AckHandler = Parameters<typeof os.outbox.ack.handler>[0];

interface FakeServerHandlers {
  receiveMessage?: ReceiveMessageHandler;
  linkIdentity?: LinkIdentityHandler;
  rateConversation?: RateConversationHandler;
  stream?: StreamHandler;
  ack?: AckHandler;
}

const notCalled = () => {
  throw new Error("This test doesn't expect the procedure to be called");
};

export const fakeServer = ({
  receiveMessage = notCalled,
  linkIdentity = notCalled,
  rateConversation = notCalled,
  stream = notCalled,
  ack = notCalled,
}: FakeServerHandlers): ChannelServer =>
  createRouterClient({
    customerChannel: {
      receiveMessage: os.customerChannel.receiveMessage.handler(receiveMessage),
      linkIdentity: os.customerChannel.linkIdentity.handler(linkIdentity),
      rateConversation:
        os.customerChannel.rateConversation.handler(rateConversation),
    },
    outbox: {
      stream: os.outbox.stream.handler(stream),
      ack: os.outbox.ack.handler(ack),
    },
  });

const botInfo: BotFullInfo = {
  id: 1000,
  is_bot: true,
  first_name: "Tuntas Test",
  username: "tuntas_test_bot",
  can_join_groups: false,
  can_read_all_group_messages: false,
  supports_guest_queries: false,
  supports_inline_queries: false,
  needs_inline_query_location: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  has_topic_sidebar: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};

const UNREACHABLE_API_ROOT = "http://127.0.0.1:9";

export const createTestBot = (
  server: ChannelServer,
  apiRoot = UNREACHABLE_API_ROOT
) => createBot("1000:test-token", server, { botInfo, client: { apiRoot } });

const sentMessageSchema = z.object({
  chat_id: z.union([z.string(), z.number()]),
  text: z.string(),
  reply_markup: z
    .object({
      inline_keyboard: z.array(
        z.array(z.object({ text: z.string(), callback_data: z.string() }))
      ),
    })
    .optional(),
});

export type SentMessage = z.infer<typeof sentMessageSchema>;

const otherCallSchema = z.object({
  callback_query_id: z.string().optional(),
  chat_id: z.union([z.string(), z.number()]).optional(),
  message_id: z.number().optional(),
  text: z.string().optional(),
});

export interface OtherCall {
  method: string;
  body: z.infer<typeof otherCallSchema>;
}

export type TelegramReply =
  | { ok: true; messageId: number }
  | {
      ok: false;
      errorCode: number;
      description: string;
      retryAfter?: number;
    }
  | "connection_reset";

const replyBody = (reply: TelegramReply, message: SentMessage) => {
  if (reply === "connection_reset") {
    return null;
  }

  if (reply.ok) {
    return {
      ok: true,
      result: {
        message_id: reply.messageId,
        date: 1_800_000_000,
        chat: {
          id: Number(message.chat_id),
          type: "private",
          first_name: "Ayu",
        },
        text: message.text,
      },
    };
  }

  return {
    ok: false,
    error_code: reply.errorCode,
    description: reply.description,
    parameters: { retry_after: reply.retryAfter },
  };
};

export const startFakeTelegram = async (replies: TelegramReply[]) => {
  const sent: SentMessage[] = [];
  const otherCalls: OtherCall[] = [];

  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    const path = request.url ?? "";

    if (!path.endsWith("/sendMessage")) {
      otherCalls.push({
        method: path.slice(path.lastIndexOf("/") + 1),
        body: otherCallSchema.parse(await json(request)),
      });
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true, result: true }));

      return;
    }

    const message = sentMessageSchema.parse(await json(request));
    sent.push(message);
    const body = replyBody(replies.shift() ?? "connection_reset", message);

    if (body === null) {
      request.socket.destroy();

      return;
    }

    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };

  const server = createServer((request, response) => {
    void answer(request, response);
  });

  const { promise: listening, resolve } = Promise.withResolvers<string>();

  server.listen(0, "127.0.0.1", () => {
    const { port } = z.object({ port: z.number() }).parse(server.address());
    resolve(`http://127.0.0.1:${port}`);
  });

  return {
    apiRoot: await listening,
    sent,
    otherCalls,
    [Symbol.asyncDispose]: async () => {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
};
