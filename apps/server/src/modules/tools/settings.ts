import { z } from "zod";

import { createCredentialCipher, credentialKeySchema } from "./credentials.ts";
import { createToolHttpClient } from "./http.ts";
import type { ToolAccess } from "./service.ts";

export const toolEnvVariables = {
  TOOL_CREDENTIALS_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === "" ? undefined : value))
    .pipe(credentialKeySchema.optional()),
  TOOLS_ALLOW_PRIVATE_ENDPOINTS: z.stringbool().default(false),
};

const toolEnvSchema = z.object(toolEnvVariables);

export const toolAccessFrom = (
  env: z.output<typeof toolEnvSchema>
): ToolAccess => ({
  credentials:
    env.TOOL_CREDENTIALS_KEY === undefined
      ? null
      : createCredentialCipher(env.TOOL_CREDENTIALS_KEY),
  http: createToolHttpClient(env.TOOLS_ALLOW_PRIVATE_ENDPOINTS),
});
