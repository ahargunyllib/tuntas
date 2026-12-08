import { businessesTable } from "@tuntas/db";
import { eq } from "drizzle-orm";
import { initLogger } from "evlog";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { issueConnectionKeys } from "../src/modules/channel-connections/service.ts";
import type { FindConsoleBusiness } from "../src/modules/console/business.ts";
import { createHarness } from "./harness.ts";

initLogger({ silent: true, drain: () => {} });

const { db, clientFor, close } = createHarness();

const businessNamed =
  (name: string): FindConsoleBusiness =>
  async (executor) =>
    await executor.query.businessesTable.findFirst({ where: { name } });

const issueTwice = async () => {
  const name = `Toko ${crypto.randomUUID()}`;
  const request = { businessName: name, findBusiness: businessNamed(name) };

  const first = await issueConnectionKeys(db, request);
  const second = await issueConnectionKeys(db, request);

  return { name, first: first.unwrap(), second: second.unwrap() };
};

const receiveMessageWith = async (key: string) =>
  await clientFor(key).customerChannel.receiveMessage({
    chat: { externalId: crypto.randomUUID() },
    sender: { externalId: crypto.randomUUID(), displayName: "Rina" },
    message: {
      externalId: "1",
      text: "Halo",
      sentAt: new Date().toISOString(),
    },
  });

const claimTicketWith = async (key: string) =>
  await clientFor(key).operatorChannel.claimTicket({
    threadId: crypto.randomUUID(),
    operator: { externalId: crypto.randomUUID(), displayName: "Sari" },
  });

describe("connection keys", () => {
  afterAll(async () => {
    await close();
  });

  it("creates the Business on the first run and reuses it on the next", async () => {
    const { name, first, second } = await issueTwice();

    expect({ first: first.created, second: second.created }).toStrictEqual({
      first: true,
      second: false,
    });
    expect(second.business.id).toBe(first.business.id);
    await expect(
      db.select().from(businessesTable).where(eq(businessesTable.name, name))
    ).resolves.toHaveLength(1);
  });

  it("refuses the keys of the earlier run", async () => {
    const { first } = await issueTwice();

    await expect(receiveMessageWith(first.keys.telegram)).rejects.toMatchObject(
      { code: "UNAUTHORIZED" }
    );
    await expect(claimTicketWith(first.keys.discord)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("accepts the keys of the latest run", async () => {
    const { second } = await issueTwice();

    await expect(
      receiveMessageWith(second.keys.telegram)
    ).resolves.toStrictEqual({ status: "accepted" });
    await expect(claimTicketWith(second.keys.discord)).rejects.toMatchObject({
      code: "TICKET_NOT_FOUND",
    });
  });

  it("asks for a name when no Business exists", async () => {
    const issued = await issueConnectionKeys(db, {
      businessName: undefined,
      findBusiness: businessNamed(`Toko ${crypto.randomUUID()}`),
    });

    expect(issued.isErr()).toBeTruthy();
  });
});
