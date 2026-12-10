import { describe, expect, it } from "vite-plus/test";

import { cn } from "../src/shared/lib/utils.ts";

describe(cn, () => {
  it("keeps the text color when a brand type size overrides text-sm", () => {
    expect(cn("text-muted-foreground text-sm", "text-small")).toBe(
      "text-muted-foreground text-small"
    );
  });

  it("lets a positioned button drop relative and keep its touch target", () => {
    expect(cn("touch-target relative size-7", "absolute")).toBe(
      "touch-target size-7 absolute"
    );
  });

  it("keeps a coarse-pointer size next to the size variant", () => {
    expect(cn("size-7", "pointer-coarse:size-11")).toBe(
      "size-7 pointer-coarse:size-11"
    );
  });
});
