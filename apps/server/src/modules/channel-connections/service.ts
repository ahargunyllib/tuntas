import { businessesTable, channelConnectionsTable } from "@tuntas/db";
import type {
  BusinessId,
  CHANNELS,
  DB,
  SelectChannelConnection,
} from "@tuntas/db";
import { Result } from "better-result";
import { sql } from "drizzle-orm";

import type { Executor } from "../../shared/database.ts";
import type { FindConsoleBusiness } from "../console/business.ts";
import { BusinessNameMissing } from "./errors.ts";
import { createConnectionKey } from "./keys.ts";

type Channel = (typeof CHANNELS)[number];

const CONNECTION_KEYS_LOCK = "tuntas:connection-keys";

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

const replaceConnectionKey = async (
  db: Executor,
  businessId: BusinessId,
  channel: Channel
): Promise<IssuedConnection> => {
  const { key, keyHash } = createConnectionKey();

  const [connection] = await db
    .insert(channelConnectionsTable)
    .values({ businessId, channel, keyHash })
    .onConflictDoUpdate({
      target: [
        channelConnectionsTable.businessId,
        channelConnectionsTable.channel,
      ],
      set: { keyHash, updatedAt: new Date() },
    })
    .returning();

  return { connection, key };
};

export interface ConnectionKeysRequest {
  businessName: string | undefined;
  findBusiness: FindConsoleBusiness;
}

export const issueConnectionKeys = async (
  db: DB,
  { businessName, findBusiness }: ConnectionKeysRequest
) =>
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${CONNECTION_KEYS_LOCK}))`
    );

    const existing = await findBusiness(tx);
    let business = existing;

    if (business === undefined) {
      if (businessName === undefined) {
        return Result.err(
          new BusinessNameMissing({
            message: "No Business exists yet, so it needs a name",
          })
        );
      }

      [business] = await tx
        .insert(businessesTable)
        .values({ name: businessName })
        .returning();
    }

    const telegram = await replaceConnectionKey(tx, business.id, "telegram");
    const discord = await replaceConnectionKey(tx, business.id, "discord");

    return Result.ok({
      business,
      created: existing === undefined,
      keys: { telegram: telegram.key, discord: discord.key },
    });
  });
