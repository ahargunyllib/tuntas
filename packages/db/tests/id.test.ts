import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { createId } from "../src/index.ts";
import type { ConversationId, TicketId } from "../src/index.ts";

describe(createId, () => {
  it("prefixes the ID with its kind", () => {
    expect(createId("ticket")).toMatch(/^tkt_[0-9A-Za-z]{21}$/u);
  });

  it("brands the ID with its kind, so kinds don't mix", () => {
    expectTypeOf(createId("ticket")).toEqualTypeOf<TicketId>();
    expectTypeOf<TicketId>().not.toExtend<ConversationId>();
    expectTypeOf<string>().not.toExtend<TicketId>();
  });
});
