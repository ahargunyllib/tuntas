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
  handle: (body: string, customerRef: string | null) => MockResponse;
}

interface MockToolBase<Input extends z.ZodObject> {
  id: `tool_sim${string}`;
  name: string;
  description: string;
  input: Input;
  riskLevel: MockTool["riskLevel"];
}

interface MockToolDefinition<
  Input extends z.ZodObject,
> extends MockToolBase<Input> {
  respond: (input: z.output<Input>) => MockResponse;
}

interface PersonalMockToolDefinition<
  Input extends z.ZodObject,
> extends MockToolBase<Input> {
  respond: (input: z.output<Input>, customerRef: string) => MockResponse;
}

const jsonText = z.string().transform((text, context) => {
  try {
    return z.json().parse(JSON.parse(text));
  } catch {
    context.addIssue({ code: "custom", message: "The body isn't JSON" });

    return z.NEVER;
  }
});

export const parseJsonBody = <Body extends z.ZodType>(
  schema: Body,
  body: string
) => {
  const json = jsonText.safeParse(body);

  return json.success ? schema.safeParse(json.data) : null;
};

const invalidInput = () =>
  respondWith(400, {
    error: "The input doesn't match the tool's input schema",
  });

const inputSchemaOf = (input: z.ZodObject) =>
  toolInputSchemaSchema.parse(z.toJSONSchema(input, { io: "input" }));

export const defineMockTool = <Input extends z.ZodObject>({
  input,
  respond,
  ...tool
}: MockToolDefinition<Input>): MockTool => ({
  ...tool,
  requiresVerifiedIdentity: false,
  inputSchema: inputSchemaOf(input),
  handle: (body) => {
    const parsed = parseJsonBody(input, body);

    return parsed?.success === true ? respond(parsed.data) : invalidInput();
  },
});

export const definePersonalMockTool = <Input extends z.ZodObject>({
  input,
  respond,
  ...tool
}: PersonalMockToolDefinition<Input>): MockTool => ({
  ...tool,
  requiresVerifiedIdentity: true,
  inputSchema: inputSchemaOf(input),
  handle: (body, customerRef) => {
    if (customerRef === null) {
      return respondWith(403, {
        error: "This tool needs a verified customer reference",
      });
    }

    const parsed = parseJsonBody(input, body);

    return parsed?.success === true
      ? respond(parsed.data, customerRef)
      : invalidInput();
  },
});

export interface MockApi {
  slug: string;
  token: string;
  customerRefs: string[];
  createTools: () => MockTool[];
}
