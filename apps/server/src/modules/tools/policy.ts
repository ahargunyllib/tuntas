import { createHash } from "node:crypto";
import { BlockList, isIP } from "node:net";

import type { Tool } from "@tuntas/contracts";
import { toolInputSchemaSchema } from "@tuntas/contracts";
import { TOOL_RISK_LEVELS } from "@tuntas/db";
import type {
  AgentRunId,
  SelectTool,
  ToolInputSchemaDefinition,
} from "@tuntas/db";
import { Result } from "better-result";
import { z } from "zod";

import { ToolEndpointNotAllowed } from "./errors.ts";

export const TOOL_CALL_TIMEOUT_MS = 10_000;

export const MAX_TOOL_STEPS = 5;

export const MAX_RESULT_CHARACTERS = 8000;

export const MAX_HANDOFF_RESULT_CHARACTERS = 500;

const NON_PUBLIC_RANGES: [string, number, "ipv4" | "ipv6"][] = [
  ["0.0.0.0", 8, "ipv4"],
  ["10.0.0.0", 8, "ipv4"],
  ["100.64.0.0", 10, "ipv4"],
  ["127.0.0.0", 8, "ipv4"],
  ["169.254.0.0", 16, "ipv4"],
  ["172.16.0.0", 12, "ipv4"],
  ["192.168.0.0", 16, "ipv4"],
  ["224.0.0.0", 3, "ipv4"],
  ["::", 128, "ipv6"],
  ["::1", 128, "ipv6"],
  ["fc00::", 7, "ipv6"],
  ["fe80::", 10, "ipv6"],
  ["ff00::", 8, "ipv6"],
];

const nonPublicAddresses = new BlockList();

for (const [network, prefix, family] of NON_PUBLIC_RANGES) {
  nonPublicAddresses.addSubnet(network, prefix, family);
}

const IPV4_MAPPED_PREFIX = "::ffff:";

export const isPublicAddress = (address: string): boolean => {
  const unmapped = address.toLowerCase().startsWith(IPV4_MAPPED_PREFIX)
    ? address.slice(IPV4_MAPPED_PREFIX.length)
    : address;

  const family = isIP(unmapped);

  if (family === 0) {
    return false;
  }

  return !nonPublicAddresses.check(unmapped, family === 4 ? "ipv4" : "ipv6");
};

const hostnameOf = (url: URL) =>
  url.hostname.replace(/^\[(?<address>.*)\]$/u, "$<address>");

export const checkEndpoint = (
  endpoint: string,
  allowPrivateEndpoints: boolean
): Result<URL, ToolEndpointNotAllowed> => {
  const url = new URL(endpoint);

  if (allowPrivateEndpoints) {
    return Result.ok(url);
  }

  if (url.protocol !== "https:") {
    return Result.err(
      new ToolEndpointNotAllowed({ message: "A tool endpoint must use https" })
    );
  }

  const host = hostnameOf(url);

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    (isIP(host) !== 0 && !isPublicAddress(host))
  ) {
    return Result.err(
      new ToolEndpointNotAllowed({
        message: "A tool endpoint must be a public address",
      })
    );
  }

  return Result.ok(url);
};

export const CUSTOMER_REF_HEADER = "tuntas-customer-ref";

type ToolRules = Pick<SelectTool, "riskLevel" | "requiresVerifiedIdentity">;

export const offeredTo = (tool: ToolRules) =>
  tool.requiresVerifiedIdentity ? "verified_customers" : "every_customer";

export const isOfferedForCustomer = (
  tool: ToolRules,
  customerRef: string | null
) => !tool.requiresVerifiedIdentity || customerRef !== null;

export const awaitsVerification = (
  tool: ToolRules,
  customerRef: string | null
) => tool.requiresVerifiedIdentity && customerRef === null;

export const waitsForApproval = (tool: ToolRules) =>
  tool.riskLevel === "needs_approval";

export const PROPOSED_RESULT =
  "Not done yet: this action needs an operator's approval first. Escalate now. Tell the customer that a person from the team will review the request here, and explain in the handoff why the action is needed.";

export const ALREADY_PROPOSED_RESULT =
  "Not done: another action already waits for an operator's approval. Escalate now.";

const jsonPrimitiveSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const toolInputValuesSchema = z.record(z.string(), jsonPrimitiveSchema);

export type ToolInputValues = z.infer<typeof toolInputValuesSchema>;

type FieldDefinition = ToolInputSchemaDefinition["properties"][string];

const fieldValueSchema = ({ type, enum: allowed }: FieldDefinition) => {
  if (allowed !== undefined && type === "string") {
    return z.enum(allowed);
  }

  switch (type) {
    case "string": {
      return z.string();
    }

    case "number": {
      return z.number();
    }

    case "integer": {
      return z.int();
    }

    case "boolean": {
      return z.boolean();
    }

    default: {
      throw new Error("Unknown tool field type", {
        cause: type satisfies never,
      });
    }
  }
};

export const toolInputValidator = ({
  properties,
  required,
}: ToolInputSchemaDefinition) =>
  z.strictObject(
    Object.fromEntries(
      Object.entries(properties).map(([name, field]) => {
        const value = fieldValueSchema(field);

        const described =
          field.description === undefined
            ? value
            : value.describe(field.description);

        return [
          name,
          required.includes(name) ? described : described.optional(),
        ];
      })
    )
  );

const canonicalJson = (input: ToolInputValues) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(input).toSorted(([left], [right]) =>
        left.localeCompare(right)
      )
    )
  );

export const idempotencyKey = (
  agentRunId: AgentRunId,
  tool: Pick<SelectTool, "id">,
  input: ToolInputValues
) =>
  createHash("sha256")
    .update(`${agentRunId}\n${tool.id}\n${canonicalJson(input)}`)
    .digest("hex");

export const cutText = (text: string, limit: number) =>
  text.length <= limit ? text : `${text.slice(0, limit)}… (cut)`;

export const toToolView = (tool: SelectTool): Tool => ({
  toolId: tool.id,
  name: tool.name,
  description: tool.description,
  inputSchema: toolInputSchemaSchema.parse(tool.inputSchema),
  endpoint: z.url().parse(tool.endpoint),
  riskLevel: z.enum(TOOL_RISK_LEVELS).parse(tool.riskLevel),
  requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
  credentialHeaderNames: tool.credentialHeaderNames,
  offeredTo: offeredTo(tool),
  createdAt: tool.createdAt.toISOString(),
});
