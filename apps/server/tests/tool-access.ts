import { randomBytes } from "node:crypto";

import { createCredentialCipher } from "../src/modules/tools/credentials.ts";
import { createToolHttpClient } from "../src/modules/tools/http.ts";
import type { ToolAccess } from "../src/modules/tools/service.ts";

const KEY_BYTES = 32;

export const testToolAccess = (): ToolAccess => ({
  credentials: createCredentialCipher(randomBytes(KEY_BYTES)),
  http: createToolHttpClient(true),
});
