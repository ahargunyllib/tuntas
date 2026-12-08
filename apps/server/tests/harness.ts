import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ServerClient } from "@tuntas/contracts";
import { createDB } from "@tuntas/db";
import { Pool } from "pg";

import { createApp } from "../src/app.ts";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://tuntas@localhost:5432/tuntas_test";

export const createHarness = () => {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL, max: 4 });
  const db = createDB(pool);
  const app = createApp({ db });

  const clientFor = (key?: string): ServerClient =>
    createORPCClient(
      new RPCLink({
        url: "http://localhost/rpc",
        headers: key === undefined ? {} : { authorization: `Bearer ${key}` },
        fetch: async (request) => await app.fetch(request),
      })
    );

  const close = async () => {
    await pool.end();
  };

  return { app, db, clientFor, close };
};
