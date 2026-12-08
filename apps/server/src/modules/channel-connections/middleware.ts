import { os, ORPCError } from "@orpc/server";
import {
  CHANNELS,
  channelConnectionsTable,
  CUSTOMER_CHANNELS,
  OPERATOR_CHANNELS,
} from "@tuntas/db";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { ServerContext } from "../../orpc.ts";
import { hashConnectionKey } from "./keys.ts";

const bearerSchema = z
  .string()
  .regex(/^Bearer \S+$/u)
  .transform((header) => header.slice("Bearer ".length));

const findConnection = async (context: ServerContext) => {
  const key = bearerSchema.safeParse(context.headers.get("authorization"));

  if (!key.success) {
    throw new ORPCError("UNAUTHORIZED");
  }

  const [connection] = await context.db
    .select({
      id: channelConnectionsTable.id,
      businessId: channelConnectionsTable.businessId,
      channel: channelConnectionsTable.channel,
    })
    .from(channelConnectionsTable)
    .where(eq(channelConnectionsTable.keyHash, hashConnectionKey(key.data)))
    .limit(1);

  if (connection === undefined) {
    throw new ORPCError("UNAUTHORIZED");
  }

  context.log.set({
    business: { id: connection.businessId },
    channelConnection: { id: connection.id, channel: connection.channel },
  });

  return connection;
};

const requireConnection = <const C extends readonly [string, ...string[]]>(
  channels: C
) => {
  const channelSchema = z.enum(channels);

  return os.$context<ServerContext>().middleware(async ({ context, next }) => {
    const connection = await findConnection(context);
    const channel = channelSchema.safeParse(connection.channel);

    if (!channel.success) {
      throw new ORPCError("FORBIDDEN");
    }

    return await next({
      context: { connection: { ...connection, channel: channel.data } },
    });
  });
};

export const customerConnection = requireConnection(CUSTOMER_CHANNELS);

export const operatorConnection = requireConnection(OPERATOR_CHANNELS);

export const anyConnection = requireConnection(CHANNELS);
