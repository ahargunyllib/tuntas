import { describe, expect, it } from "vite-plus/test";

import { cn } from "../src/shared/lib/utils.ts";

describe(cn, () => {
  it("keeps the text color when a brand type size overrides text-sm", () => {
    expect(cn("text-muted-foreground text-sm", "text-small")).toBe(
      "text-muted-foreground text-small"
    );
  });
});
