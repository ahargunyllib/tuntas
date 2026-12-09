import { createId } from "@tuntas/db";
import { describe, expect, it } from "vite-plus/test";

import { fitToChannel } from "../src/modules/outbox/channel-text.ts";
import { splitText } from "../src/modules/outbox/split-text.ts";

const LIMIT = 20;

describe(splitText, () => {
  it("keeps a text within the limit as one part, unchanged", () => {
    expect(splitText("  Short reply.\n", LIMIT)).toStrictEqual([
      "  Short reply.\n",
    ]);
  });

  it("splits at the last paragraph break before the limit", () => {
    expect(
      splitText("First paragraph.\n\nSecond one.\nStill second.", LIMIT)
    ).toStrictEqual(["First paragraph.", "Second one.", "Still second."]);
  });

  it("splits at a line break when no paragraph break is near the limit", () => {
    expect(splitText("Hi.\n\nLine one long\nline two", LIMIT)).toStrictEqual([
      "Hi.\n\nLine one long",
      "line two",
    ]);
  });

  it("splits between words when a line is longer than the limit", () => {
    expect(splitText("one two three four five six seven", LIMIT)).toStrictEqual(
      ["one two three four", "five six seven"]
    );
  });

  it("cuts a word longer than the limit without splitting an emoji", () => {
    const parts = splitText(
      `${"a".repeat(LIMIT - 1)}😀${"b".repeat(5)}`,
      LIMIT
    );

    expect(parts).toStrictEqual(["a".repeat(LIMIT - 1), `😀${"b".repeat(5)}`]);
  });

  it("keeps every part within the limit and every word in order", () => {
    const words = Array.from({ length: 200 }, (_, index) => `word${index}`);

    const text = words
      .map((word, index) => (index % 7 === 6 ? `${word}\n\n` : `${word} `))
      .join("");

    const parts = splitText(text, 64);

    expect(Math.max(...parts.map((part) => part.length))).toBeLessThanOrEqual(
      64
    );
    expect(parts.join(" ").split(/\s+/u)).toStrictEqual(words);
  });
});

describe(fitToChannel, () => {
  it("splits a reply at Telegram's limit of 4096 characters", () => {
    const text = `${"a ".repeat(1500)}\n\n${"b ".repeat(1500)}`.trim();

    const parts = fitToChannel("telegram", {
      kind: "send_message",
      chatId: "chat-1",
      text,
    });

    expect(parts).toHaveLength(2);
    expect(parts).toMatchObject([
      { kind: "send_message", chatId: "chat-1" },
      { kind: "send_message", chatId: "chat-1" },
    ]);
  });

  it("splits a Ticket thread post at Discord's embed limit of 4096 characters", () => {
    const parts = fitToChannel("discord", {
      kind: "post_to_ticket",
      ticketId: createId("ticket"),
      author: "customer",
      authorName: "Rina",
      text: "x".repeat(5000),
    });

    expect(
      parts.map((part) => "text" in part && part.text.length)
    ).toStrictEqual([4096, 904]);
  });

  it("leaves commands without text alone", () => {
    const command = {
      kind: "update_ticket" as const,
      ticketId: createId("ticket"),
      ticketNumber: "TCK-1001",
      status: "open" as const,
      ownerName: null,
      approvalPending: false,
    };

    expect(fitToChannel("discord", command)).toStrictEqual([command]);
  });
});
