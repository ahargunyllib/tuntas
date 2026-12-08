import { businessesTable, channelConnectionsTable } from "@tuntas/db";
import type { BusinessId, CHANNELS, SelectChannelConnection } from "@tuntas/db";

import type { Executor } from "../../shared/database.ts";
import { createConnectionKey } from "./keys.ts";

type Channel = (typeof CHANNELS)[number];

export interface IssuedConnection {
  connection: SelectChannelConnection;
  key: string;
}

export const createChannelConnection = async (
  db: Executor,
  businessId: BusinessId,
  channel: Channel
): Promise<IssuedConnection> => {
  const { key, keyHash } = createConnectionKey();

  const [connection] = await db
    .insert(channelConnectionsTable)
    .values({ businessId, channel, keyHash })
    .returning();

  return { connection, key };
};

export const createBusinessWithConnections = async (
  db: Executor,
  name: string
) => {
  const [business] = await db
    .insert(businessesTable)
    .values({ name })
    .returning();

  const [telegram, discord] = await Promise.all([
    createChannelConnection(db, business.id, "telegram"),
    createChannelConnection(db, business.id, "discord"),
  ]);

  return { business, telegram, discord };
};
