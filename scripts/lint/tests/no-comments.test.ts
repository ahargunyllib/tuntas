import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, it } from "vite-plus/test";

import plugin from "../no-comments.ts";

Object.assign(RuleTester, { describe, it });

new RuleTester().run("no-comments", plugin.rules["no-comments"], {
  valid: [
    "const answer = 42;",
    "// oxlint-disable no-barrel-file -- the package entry.\nexport {};",
    "// eslint-disable-next-line no-console\nconsole.log(1);",
    "// @ts-expect-error -- checks a runtime guard.\nmissing();",
    '/// <reference types="vite/client" />\nexport {};',
  ],
  invalid: [
    {
      code: "// The answer.\nconst answer = 42;",
      errors: [{ messageId: "noComments" }],
    },
    {
      code: "/** The answer. */\nconst answer = 42;",
      errors: [{ messageId: "noComments" }],
    },
    {
      code: "const answer = 42; /* why */ const other = 1;",
      errors: [{ messageId: "noComments" }],
    },
    {
      code: "// TODO: remove\n// oxlint-disable no-console\nconsole.log(1);",
      errors: [{ messageId: "noComments" }],
    },
  ],
});
