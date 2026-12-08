import { createHash } from "node:crypto";
import path from "node:path";

import { Client } from "pg";
import { z } from "zod";

import { LOCAL_DATABASE_URL } from "./db.ts";

const CHECKOUT_ROOT = path.resolve(import.meta.dirname, "../../..");
const CHECKOUT_NAME_LENGTH = 32;
const CHECKOUT_HASH_LENGTH = 8;

const checkoutDatabaseName = (checkoutRoot: string) => {
  const name = path
    .basename(checkoutRoot)
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "_")
    .slice(0, CHECKOUT_NAME_LENGTH);

  const hash = createHash("sha256")
    .update(checkoutRoot)
    .digest("hex")
    .slice(0, CHECKOUT_HASH_LENGTH);

  return `tuntas_test_${name}_${hash}`;
};

const databaseUrlNamed = (databaseName: string) => {
  const url = new URL(LOCAL_DATABASE_URL);
  url.pathname = `/${databaseName}`;

  return url.toString();
};

export const testDatabaseUrl = (): string => {
  const env = z
    .object({ TEST_DATABASE_URL: z.url().optional() })
    .parse(process.env);

  return (
    env.TEST_DATABASE_URL ??
    databaseUrlNamed(checkoutDatabaseName(CHECKOUT_ROOT))
  );
};

export const createTestDatabaseIfMissing = async (databaseUrl: string) => {
  const url = new URL(databaseUrl);
  const databaseName = decodeURIComponent(url.pathname.slice(1));
  url.pathname = "/postgres";

  const client = new Client({ connectionString: url.toString() });
  await client.connect();

  try {
    const existing = await client.query(
      "select 1 from pg_database where datname = $1",
      [databaseName]
    );

    if (existing.rowCount === 0) {
      await client.query(
        `create database ${client.escapeIdentifier(databaseName)}`
      );
    }
  } finally {
    await client.end();
  }
};
