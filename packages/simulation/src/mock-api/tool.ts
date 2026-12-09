import { toolInputSchemaSchema } from "@tuntas/contracts";
import type { ToolInputSchemaDefinition, TOOL_RISK_LEVELS } from "@tuntas/db";
import { z } from "zod";

export interface MockResponse {
  status: number;
  body: string;
}

type JsonValue = z.output<ReturnType<typeof z.json>>;

export const respondWith = (status: number, body: JsonValue): MockResponse => ({
  status,
  body: JSON.stringify(body),
});

export interface MockTool {
  id: string;
  name: string;
  description: string;
  inputSchema: ToolInputSchemaDefinition;
  riskLevel: (typeof TOOL_RISK_LEVELS)[number];
  requiresVerifiedIdentity: boolean;
  handle: (body: string) => MockResponse;
}

interface MockToolDefinition<Input extends z.ZodObject> {
  id: `tool_sim${string}`;
  name: string;
  description: string;
  input: Input;
  riskLevel: MockTool["riskLevel"];
  requiresVerifiedIdentity: boolean;
  respond: (input: z.output<Input>) => MockResponse;
}

const jsonText = z.string().transform((text, context) => {
  try {
    return z.json().parse(JSON.parse(text));
  } catch {
    context.addIssue({ code: "custom", message: "The body isn't JSON" });

    return z.NEVER;
  }
});

export const defineMockTool = <Input extends z.ZodObject>({
  input,
  respond,
  ...tool
}: MockToolDefinition<Input>): MockTool => ({
  ...tool,
  inputSchema: toolInputSchemaSchema.parse(
    z.toJSONSchema(input, { io: "input" })
  ),
  handle: (body) => {
    const json = jsonText.safeParse(body);
    const parsed = json.success ? input.safeParse(json.data) : null;

    if (parsed === null || !parsed.success) {
      return respondWith(400, {
        error: "The input doesn't match the tool's input schema",
      });
    }

    return respond(parsed.data);
  },
});

export interface MockApi {
  slug: string;
  token: string;
  createTools: () => MockTool[];
}
