import { once } from "node:events";

import { implement, ORPCError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { contract } from "@tuntas/contracts";
import type { OutboxCommand, ServerClient } from "@tuntas/contracts";

import { createServerClient } from "../src/server-client.ts";

type ClaimInput = Parameters<ServerClient["operatorChannel"]["claimTicket"]>[0];

type MoveInput = Parameters<ServerClient["operatorChannel"]["moveTicket"]>[0];

type PostInput = Parameters<ServerClient["operatorChannel"]["postMessage"]>[0];

type DecideInput = Parameters<
  ServerClient["operatorChannel"]["decideApproval"]
>[0];

type AssignInput = Parameters<
  ServerClient["operatorChannel"]["assignTicket"]
>[0];

type UrgencyInput = Parameters<
  ServerClient["operatorChannel"]["setTicketUrgency"]
>[0];

type AckInput = Parameters<ServerClient["outbox"]["ack"]>[0];

const os = implement(contract);

type ClaimHandler = Parameters<
  typeof os.operatorChannel.claimTicket.handler
>[0];

type MoveHandler = Parameters<typeof os.operatorChannel.moveTicket.handler>[0];

type AssignHandler = Parameters<
  typeof os.operatorChannel.assignTicket.handler
>[0];

type UrgencyHandler = Parameters<
  typeof os.operatorChannel.setTicketUrgency.handler
>[0];

type PostHandler = Parameters<typeof os.operatorChannel.postMessage.handler>[0];

type DecideHandler = Parameters<
  typeof os.operatorChannel.decideApproval.handler
>[0];

const notImplemented = () => {
  throw new ORPCError("NOT_IMPLEMENTED");
};

export const CONNECTION_KEY = "connection-key-for-tests";

export interface FakeServerOptions {
  commands?: OutboxCommand[];
  refusedStreams?: number;
  keepsStreamOpen?: boolean;
  connectionRefused?: boolean;
  claimTicket?: ClaimHandler | undefined;
  moveTicket?: MoveHandler | undefined;
  postMessage?: PostHandler | undefined;
  decideApproval?: DecideHandler | undefined;
  setTicketUrgency?: UrgencyHandler | undefined;
  assignTicket?: AssignHandler | undefined;
  timeline?: string[];
}

export const createFakeServer = ({
  commands = [],
  refusedStreams = 0,
  keepsStreamOpen = false,
  connectionRefused = false,
  claimTicket = notImplemented,
  moveTicket = notImplemented,
  postMessage = notImplemented,
  decideApproval = notImplemented,
  setTicketUrgency = notImplemented,
  assignTicket = notImplemented,
  timeline = [],
}: FakeServerOptions = {}) => {
  const authorizations: (string | null)[] = [];
  const acks: AckInput[] = [];
  const claims: ClaimInput[] = [];
  const moves: MoveInput[] = [];
  const posts: PostInput[] = [];
  const decisions: DecideInput[] = [];
  const urgencyChanges: UrgencyInput[] = [];
  const assignments: AssignInput[] = [];
  let streamsOpened = 0;

  const router = os.router({
    system: {
      ping: os.system.ping.handler(() => ({
        ok: true as const,
        serverTime: new Date().toISOString(),
      })),
    },
    customerChannel: {
      receiveMessage: os.customerChannel.receiveMessage.handler(notImplemented),
      linkIdentity: os.customerChannel.linkIdentity.handler(notImplemented),
      rateConversation:
        os.customerChannel.rateConversation.handler(notImplemented),
    },
    operatorChannel: {
      claimTicket: os.operatorChannel.claimTicket.handler(async (call) => {
        claims.push(call.input);
        timeline.push("claim requested");

        return await claimTicket(call);
      }),
      moveTicket: os.operatorChannel.moveTicket.handler(async (call) => {
        moves.push(call.input);
        timeline.push(`${call.input.move} requested`);

        return await moveTicket(call);
      }),
      postMessage: os.operatorChannel.postMessage.handler(async (call) => {
        posts.push(call.input);

        return await postMessage(call);
      }),
      decideApproval: os.operatorChannel.decideApproval.handler(
        async (call) => {
          decisions.push(call.input);
          timeline.push(`${call.input.decision} requested`);

          return await decideApproval(call);
        }
      ),
      assignTicket: os.operatorChannel.assignTicket.handler(async (call) => {
        assignments.push(call.input);
        timeline.push(`assign to ${call.input.assignee.displayName} requested`);

        return await assignTicket(call);
      }),
      setTicketUrgency: os.operatorChannel.setTicketUrgency.handler(
        async (call) => {
          urgencyChanges.push(call.input);
          timeline.push(`${call.input.urgency} urgency requested`);

          return await setTicketUrgency(call);
        }
      ),
    },
    outbox: {
      stream: os.outbox.stream.handler(async function* stream({
        signal,
        errors,
      }) {
        streamsOpened += 1;

        if (connectionRefused) {
          throw errors.UNAUTHORIZED();
        }

        if (streamsOpened <= refusedStreams) {
          throw new ORPCError("NOT_IMPLEMENTED");
        }

        const ackedIds = new Set(acks.map(({ commandId }) => commandId));

        for (const command of commands) {
          if (!ackedIds.has(command.commandId)) {
            timeline.push(`sent ${command.commandId}`);
            yield command;
          }
        }

        const disconnected = keepsStreamOpen
          ? new AbortController().signal
          : signal;

        if (disconnected !== undefined) {
          await once(disconnected, "abort");
        }
      }),
      ack: os.outbox.ack.handler(({ input }) => {
        acks.push(input);
        timeline.push(`acked ${input.commandId}`);

        return {};
      }),
    },
    signIn: {
      status: os.signIn.status.handler(notImplemented),
    },
    console: {
      tools: {
        list: os.console.tools.list.handler(notImplemented),
        create: os.console.tools.create.handler(notImplemented),
        update: os.console.tools.update.handler(notImplemented),
        delete: os.console.tools.delete.handler(notImplemented),
      },
      mcpServers: {
        list: os.console.mcpServers.list.handler(notImplemented),
        add: os.console.mcpServers.add.handler(notImplemented),
        refresh: os.console.mcpServers.refresh.handler(notImplemented),
        configureTool:
          os.console.mcpServers.configureTool.handler(notImplemented),
        remove: os.console.mcpServers.remove.handler(notImplemented),
      },
      identityEndpoint: {
        get: os.console.identityEndpoint.get.handler(notImplemented),
        replace: os.console.identityEndpoint.replace.handler(notImplemented),
        remove: os.console.identityEndpoint.remove.handler(notImplemented),
      },
      knowledge: {
        list: os.console.knowledge.list.handler(notImplemented),
        get: os.console.knowledge.get.handler(notImplemented),
        create: os.console.knowledge.create.handler(notImplemented),
        update: os.console.knowledge.update.handler(notImplemented),
        remove: os.console.knowledge.remove.handler(notImplemented),
        importUrl: os.console.knowledge.importUrl.handler(notImplemented),
        upload: os.console.knowledge.upload.handler(notImplemented),
        dismissWarning:
          os.console.knowledge.dismissWarning.handler(notImplemented),
      },
      knowledgeGaps: {
        list: os.console.knowledgeGaps.list.handler(notImplemented),
        find: os.console.knowledgeGaps.find.handler(notImplemented),
        dismiss: os.console.knowledgeGaps.dismiss.handler(notImplemented),
      },
      onboarding: {
        get: os.console.onboarding.get.handler(notImplemented),
        save: os.console.onboarding.save.handler(notImplemented),
      },
      qaEntries: {
        create: os.console.qaEntries.create.handler(notImplemented),
        update: os.console.qaEntries.update.handler(notImplemented),
        remove: os.console.qaEntries.remove.handler(notImplemented),
      },
      customerTexts: {
        get: os.console.customerTexts.get.handler(notImplemented),
        replace: os.console.customerTexts.replace.handler(notImplemented),
      },
      conversations: {
        list: os.console.conversations.list.handler(notImplemented),
        get: os.console.conversations.get.handler(notImplemented),
        rateReply: os.console.conversations.rateReply.handler(notImplemented),
      },
      metrics: {
        get: os.console.metrics.get.handler(notImplemented),
      },
      tickets: {
        queue: os.console.tickets.queue.handler(notImplemented),
        get: os.console.tickets.get.handler(notImplemented),
      },
    },
  });

  const handler = new RPCHandler(router);

  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    authorizations.push(request.headers.get("authorization"));

    const { matched, response } = await handler.handle(request, {
      prefix: "/rpc",
    });

    return matched ? response : new Response("Not found", { status: 404 });
  };

  return {
    client: createServerClient({
      serverUrl: "http://tuntas.test",
      connectionKey: CONNECTION_KEY,
      fetch,
    }),
    timeline,
    authorizations,
    acks,
    claims,
    moves,
    posts,
    decisions,
    urgencyChanges,
    assignments,
    streamsOpened: () => streamsOpened,
  };
};
