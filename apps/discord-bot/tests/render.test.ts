import { describe, expect, it } from "vite-plus/test";

import { renderTicketCard } from "../src/render.ts";
import { openTicket } from "./fixtures.ts";

const EMBED_TOTAL_LIMIT = 6000;
const EMBED_FIELD_LIMIT = 1024;
const THREAD_NAME_LIMIT = 100;

describe(renderTicketCard, () => {
  it("keeps a long handoff summary within Discord's limits", () => {
    const long = "x".repeat(5000);

    const card = renderTicketCard(
      openTicket("cmd_open", {
        customerName: long,
        summary: {
          customerWants: long,
          aiChecked: Array.from({ length: 50 }, () => ({
            finding: long,
            source: "orders",
          })),
          escalationReason: long,
          suggestedNextSteps: [long, long],
        },
      })
    );

    const [embed] = card.message.embeds;
    const fields = embed?.fields ?? [];

    const total = [
      embed?.title ?? "",
      embed?.description ?? "",
      ...fields.flatMap(({ name, value }) => [name, value]),
    ].join("").length;

    expect(card.threadName.length).toBeLessThanOrEqual(THREAD_NAME_LIMIT);
    expect(total).toBeLessThanOrEqual(EMBED_TOTAL_LIMIT);
    expect(
      Math.max(...fields.map(({ value }) => value.length))
    ).toBeLessThanOrEqual(EMBED_FIELD_LIMIT);
  });

  it("fills empty summary parts so Discord accepts the card", () => {
    const card = renderTicketCard(
      openTicket("cmd_open", {
        summary: {
          customerWants: " ",
          aiChecked: [],
          escalationReason: "",
          suggestedNextSteps: [],
        },
      })
    );

    const [embed] = card.message.embeds;
    expect(embed?.description).toBe("—");
    expect(embed?.fields?.map(({ value }) => value)).toStrictEqual([
      "High",
      "—",
      "—",
      "—",
    ]);
  });
});
