import { describe, expect, it } from "vite-plus/test";

import {
  ASSIGN_SELECT_ID,
  CLAIM_BUTTON_ID,
  decisionOfButton,
  moveOfButton,
  renderCardUpdate,
  renderTicketCard,
  renderUnclaimedReminder,
  restyleTicketSummary,
  URGENCY_SELECT_ID,
  urgencyOfSelect,
} from "../src/render.ts";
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
          urgencyReason: long,
          toolCalls: Array.from({ length: 5 }, () => ({
            tool: "get_order_status",
            input: { orderNumber: long },
            outcome: "failed" as const,
            result: long,
          })),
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
          urgencyReason: " ",
          toolCalls: [],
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

  it("lists the tools the AI called, with their input, outcome, and a short result", () => {
    const card = renderTicketCard(
      openTicket("cmd_open", {
        summary: {
          customerWants: "Where is order RR-20431?",
          aiChecked: [],
          escalationReason: "The order system is down",
          suggestedNextSteps: [],
          urgencyReason: "",
          toolCalls: [
            {
              tool: "get_order_status",
              input: { orderNumber: "RR-20431", includeItems: true },
              outcome: "failed",
              result: `HTTP 503:\n${"x".repeat(300)}`,
            },
          ],
        },
      })
    );

    const field = card.message.embeds[0]?.fields?.find(
      ({ name }) => name === "Tools the AI called"
    );

    expect(field?.value).toBe(
      `• \`get_order_status\` (orderNumber: "RR-20431", includeItems: true) · Failed\n  HTTP 503: ${"x".repeat(139)}…`
    );
  });

  it("shows the proposed action and marks the card as needing approval", () => {
    const card = renderTicketCard(
      openTicket("cmd_open", {
        proposedAction: {
          tool: "refund_order",
          input: { orderNumber: "RR-20431" },
        },
      })
    );

    expect({
      content: card.message.content,
      field: card.message.embeds[0]?.fields?.find(
        ({ name }) => name === "Proposed action"
      )?.value,
    }).toStrictEqual({
      content: "**TCK-1042** · Open · Unclaimed · Needs approval",
      field:
        '`refund_order` (orderNumber: "RR-20431")\nNot called yet. The owner approves or rejects it.',
    });
  });

  it("explains the urgency below it", () => {
    const card = renderTicketCard(openTicket("cmd_open"));

    const [embed] = card.message.embeds;
    expect(embed?.fields?.slice(0, 2)).toStrictEqual([
      { name: "Urgency", value: "High", inline: true },
      {
        name: "Why this urgency",
        value: "The customer can't use what they paid for.",
      },
    ]);
  });

  it("names the Customer's previous Ticket next to the urgency", () => {
    const card = renderTicketCard(
      openTicket("cmd_open", { previousTicketNumber: "TCK-1007" })
    );

    const [embed] = card.message.embeds;
    expect(embed?.fields?.slice(0, 2)).toStrictEqual([
      { name: "Urgency", value: "High", inline: true },
      { name: "Previous ticket", value: "TCK-1007", inline: true },
    ]);
  });
});

const buttonsOn = (
  status: Parameters<typeof renderCardUpdate>[0]["status"],
  ownerName: string | null,
  approvalPending = false
) =>
  renderCardUpdate({
    commandId: "cmd_update",
    kind: "update_ticket",
    threadId: "1300000000000000000",
    ticketNumber: "TCK-1042",
    status,
    ownerName,
    approvalPending,
  }).components.flatMap(({ components }) =>
    components.map((button) =>
      "custom_id" in button ? button.custom_id : null
    )
  );

describe(renderCardUpdate, () => {
  it("offers Claim, the urgency, and assigning on an Open Ticket without an Owner", () => {
    expect(buttonsOn("open", null)).toStrictEqual([
      CLAIM_BUTTON_ID,
      URGENCY_SELECT_ID,
      ASSIGN_SELECT_ID,
    ]);
  });

  it("offers the Owner's three moves, then the urgency and assigning, on an In progress Ticket", () => {
    const buttons = buttonsOn("in_progress", "Ayu");

    expect({
      moves: buttons
        .slice(0, -2)
        .map((customId) => moveOfButton.parse(customId)),
      menus: buttons.slice(-2),
    }).toStrictEqual({
      moves: ["release", "wait_on_customer", "resolve"],
      menus: [URGENCY_SELECT_ID, ASSIGN_SELECT_ID],
    });
  });

  it("offers Approve and Reject before the moves while an action waits for approval", () => {
    const [approve, reject, ...rest] = buttonsOn("in_progress", "Ayu", true);

    expect({
      decisions: [approve, reject].map((customId) =>
        decisionOfButton.parse(customId)
      ),
      moves: rest.slice(0, -2).map((customId) => moveOfButton.parse(customId)),
      menus: rest.slice(-2),
    }).toStrictEqual({
      decisions: ["approve", "reject"],
      moves: ["release", "wait_on_customer", "resolve"],
      menus: [URGENCY_SELECT_ID, ASSIGN_SELECT_ID],
    });
  });

  it("offers Claim and the menus, but not Approve, on an Open Ticket that waits for approval", () => {
    expect(buttonsOn("open", null, true)).toStrictEqual([
      CLAIM_BUTTON_ID,
      URGENCY_SELECT_ID,
      ASSIGN_SELECT_ID,
    ]);
  });

  it("offers nothing while a Ticket waits on the Customer, is Resolved, or is Closed", () => {
    expect([
      ...buttonsOn("waiting_on_customer", "Ayu"),
      ...buttonsOn("resolved", "Ayu"),
      ...buttonsOn("closed", "Ayu"),
    ]).toStrictEqual([]);
  });
});

describe(restyleTicketSummary, () => {
  it("adds who set the urgency when the AI gave no reason", () => {
    const [embed] = renderTicketCard(
      openTicket("cmd_open", {
        summary: {
          ...openTicket("cmd_open").summary,
          urgencyReason: "",
        },
      })
    ).message.embeds;

    const restyled = restyleTicketSummary(embed ?? {}, {
      urgency: "normal",
      changedBy: "Budi",
    });

    expect({
      color: restyled.color,
      fields: restyled.fields?.slice(0, 3).map(({ name }) => name),
      urgency: restyled.fields?.[0]?.value,
      reason: restyled.fields?.[1]?.value,
    }).toStrictEqual({
      color: 0xfe_e7_5c,
      fields: ["Urgency", "Why this urgency", "What the AI checked"],
      urgency: "Normal",
      reason: "Set by Budi",
    });
  });
});

describe("the urgency menu", () => {
  it("reads one known urgency from the select menu", () => {
    expect({
      high: urgencyOfSelect.safeParse(["high"]).data,
      unknown: urgencyOfSelect.safeParse(["urgent"]).success,
      several: urgencyOfSelect.safeParse(["low", "high"]).success,
    }).toStrictEqual({ high: "high", unknown: false, several: false });
  });
});

const reminderAfter = (waitedMinutes: number) =>
  renderUnclaimedReminder({
    commandId: "cmd_remind",
    kind: "remind_unclaimed_ticket",
    threadId: "1300000000000000000",
    ticketNumber: "TCK-1042",
    waitedMinutes,
  }).content;

describe(renderUnclaimedReminder, () => {
  it("names the Ticket, how long it waited, and links its thread", () => {
    expect(reminderAfter(30)).toBe(
      "**TCK-1042** has waited 30 minutes without an owner: <#1300000000000000000>"
    );
  });

  it("counts whole hours as hours", () => {
    expect([
      reminderAfter(60),
      reminderAfter(120),
      reminderAfter(90),
    ]).toStrictEqual([
      "**TCK-1042** has waited 1 hour without an owner: <#1300000000000000000>",
      "**TCK-1042** has waited 2 hours without an owner: <#1300000000000000000>",
      "**TCK-1042** has waited 90 minutes without an owner: <#1300000000000000000>",
    ]);
  });
});
