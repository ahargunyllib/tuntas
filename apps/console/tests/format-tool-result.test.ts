import { describe, expect, it } from "vite-plus/test";

import { formatToolResult } from "../src/features/tickets/utils/format-tool-result.ts";

describe(formatToolResult, () => {
  it("indents a JSON result", () => {
    expect(formatToolResult('{"status":"delivered","items":[1]}')).toBe(
      '{\n  "status": "delivered",\n  "items": [\n    1\n  ]\n}'
    );
  });

  it("keeps a result that isn't JSON as it is", () => {
    expect(
      formatToolResult("HTTP 503: the roastery system didn't answer")
    ).toBe("HTTP 503: the roastery system didn't answer");
  });

  it("names an empty result", () => {
    expect(formatToolResult(" ")).toBe("(empty response)");
  });
});
