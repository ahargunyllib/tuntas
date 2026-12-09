import type { ToolInputSchema } from "@tuntas/contracts";
import { createId } from "@tuntas/db";
import type {
  AgentRunId,
  BusinessId,
  HandoffToolCall,
  InsertTool,
  InsertToolCall,
  SelectTool,
  TOOL_RISK_LEVELS,
  ToolId,
} from "@tuntas/db";
import { dynamicTool } from "ai";
import type { ToolSet } from "ai";
import { Result } from "better-result";

import type { Executor } from "../../shared/database.ts";
import type { CredentialCipher, SecretHeader } from "./credentials.ts";
import {
  ToolCredentialsUnavailable,
  ToolNameTaken,
  ToolNotFound,
} from "./errors.ts";
import type { ToolEndpointNotAllowed, RegisterToolError } from "./errors.ts";
import type { HttpToolResponse, ToolHttpClient } from "./http.ts";
import {
  checkEndpoint,
  cutText,
  awaitsVerification,
  idempotencyKey,
  isOfferedForCustomer,
  MAX_HANDOFF_RESULT_CHARACTERS,
  toolInputValidator,
  toolInputValuesSchema,
} from "./policy.ts";
import type { ToolInputValues } from "./policy.ts";
import {
  deleteTool,
  insertToolCalls,
  findTools,
  insertToolUnlessNameTaken,
  upsertTool,
} from "./repository.ts";

export interface ToolAccess {
  credentials: CredentialCipher | null;
  http: ToolHttpClient;
}

export interface NewTool {
  name: string;
  description: string;
  inputSchema: ToolInputSchema;
  endpoint: string;
  riskLevel: (typeof TOOL_RISK_LEVELS)[number];
  requiresVerifiedIdentity: boolean;
  secretHeaders: SecretHeader[];
}

const credentialBinding = (businessId: BusinessId, toolId: ToolId) =>
  `${businessId}/${toolId}`;

const toolValues = (
  access: ToolAccess,
  businessId: BusinessId,
  toolId: ToolId,
  tool: NewTool
): Result<InsertTool, ToolEndpointNotAllowed | ToolCredentialsUnavailable> => {
  const endpoint = checkEndpoint(
    tool.endpoint,
    access.http.allowPrivateEndpoints
  );

  if (endpoint.isErr()) {
    return Result.err(endpoint.error);
  }

  const cipher = access.credentials;

  if (tool.secretHeaders.length > 0 && cipher === null) {
    return Result.err(
      new ToolCredentialsUnavailable({
        message:
          "TOOL_CREDENTIALS_KEY is not set, so credentials can't be stored",
      })
    );
  }

  return Result.ok({
    id: toolId,
    businessId,
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    endpoint: endpoint.value.toString(),
    credentials:
      cipher === null || tool.secretHeaders.length === 0
        ? null
        : cipher.encrypt(
            tool.secretHeaders,
            credentialBinding(businessId, toolId)
          ),
    credentialHeaderNames: tool.secretHeaders.map(({ name }) => name),
    riskLevel: tool.riskLevel,
    requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
  });
};

export const saveTool = async (
  db: Executor,
  access: ToolAccess,
  businessId: BusinessId,
  toolId: ToolId,
  tool: NewTool
): Promise<
  Result<SelectTool, ToolEndpointNotAllowed | ToolCredentialsUnavailable>
> => {
  const values = toolValues(access, businessId, toolId, tool);

  if (values.isErr()) {
    return Result.err(values.error);
  }

  return Result.ok(await upsertTool(db, values.value));
};

export const registerTool = async (
  db: Executor,
  access: ToolAccess,
  businessId: BusinessId,
  tool: NewTool
): Promise<Result<SelectTool, RegisterToolError>> => {
  const values = toolValues(access, businessId, createId("tool"), tool);

  if (values.isErr()) {
    return Result.err(values.error);
  }

  const inserted = await insertToolUnlessNameTaken(db, values.value);

  return inserted === undefined
    ? Result.err(
        new ToolNameTaken({
          message: `Business ${businessId} already has a tool named ${tool.name}`,
        })
      )
    : Result.ok(inserted);
};

export const removeTool = async (
  db: Executor,
  businessId: BusinessId,
  toolId: ToolId
): Promise<Result<ToolId, ToolNotFound>> => {
  const deleted = await deleteTool(db, businessId, toolId);

  return deleted === undefined
    ? Result.err(
        new ToolNotFound({
          message: `No tool ${toolId} in Business ${businessId}`,
        })
      )
    : Result.ok(deleted.id);
};

export const listTools = async (db: Executor, businessId: BusinessId) =>
  await findTools(db, businessId);

export interface RecordedToolCall {
  toolId: ToolId;
  toolName: string;
  input: ToolInputValues;
  response: HttpToolResponse;
  durationMs: number;
}

interface ToolCallContext {
  access: ToolAccess;
  agentRunId: AgentRunId;
  customerRef: string | null;
}

const failed = (result: string): HttpToolResponse => ({
  outcome: "failed",
  httpStatus: null,
  result,
});

const secretHeadersOf = (
  tool: SelectTool,
  cipher: CredentialCipher | null
): Result<SecretHeader[], string> => {
  if (tool.credentials === null) {
    return Result.ok([]);
  }

  if (cipher === null) {
    return Result.err("The tool's credentials can't be read: no key is set");
  }

  return cipher
    .decrypt(tool.credentials, credentialBinding(tool.businessId, tool.id))
    .mapError(
      (unreadable) =>
        `The tool's credentials can't be read: ${unreadable.message}`
    );
};

const callTool = async (
  { access, agentRunId, customerRef }: ToolCallContext,
  tool: SelectTool,
  input: ToolInputValues,
  signal: AbortSignal
): Promise<HttpToolResponse> => {
  const headers = secretHeadersOf(tool, access.credentials);

  if (headers.isErr()) {
    return failed(headers.error);
  }

  return await access.http.call(
    {
      endpoint: tool.endpoint,
      input,
      secretHeaders: headers.value,
      idempotencyKey:
        tool.riskLevel === "safe_write"
          ? idempotencyKey(agentRunId, tool, input)
          : null,
      customerRef: tool.requiresVerifiedIdentity ? customerRef : null,
    },
    signal
  );
};

export interface ToolAwaitingVerification {
  name: string;
  description: string;
}

export const prepareRunTools = async (
  db: Executor,
  access: ToolAccess,
  businessId: BusinessId,
  agentRunId: AgentRunId,
  customerRef: string | null
) => {
  const registered = await findTools(db, businessId);

  const offered = registered.filter((tool) =>
    isOfferedForCustomer(tool, customerRef)
  );

  const awaitingVerification: ToolAwaitingVerification[] = registered.flatMap(
    (tool) =>
      awaitsVerification(tool, customerRef)
        ? [{ name: tool.name, description: tool.description }]
        : []
  );

  const calls: RecordedToolCall[] = [];

  const tools: ToolSet = Object.fromEntries(
    offered.map((tool) => [
      tool.name,
      dynamicTool({
        description: tool.description,
        inputSchema: toolInputValidator(tool.inputSchema),
        execute: async (validInput, { abortSignal }) => {
          const startedAt = performance.now();
          const input = toolInputValuesSchema.parse(validInput);

          const response = await callTool(
            { access, agentRunId, customerRef },
            tool,
            input,
            abortSignal ?? new AbortController().signal
          );

          calls.push({
            toolId: tool.id,
            toolName: tool.name,
            input,
            response,
            durationMs: Math.round(performance.now() - startedAt),
          });

          return {
            ok: response.outcome === "succeeded",
            httpStatus: response.httpStatus,
            body: response.result,
          };
        },
      }),
    ])
  );

  return { tools, calls, awaitingVerification };
};

export const recordToolCalls = async (
  db: Executor,
  run: { id: AgentRunId; businessId: BusinessId; attempts: number },
  calls: RecordedToolCall[]
) => {
  await insertToolCalls(
    db,
    calls.map((call): InsertToolCall => ({
      businessId: run.businessId,
      agentRunId: run.id,
      attempt: run.attempts,
      toolId: call.toolId,
      toolName: call.toolName,
      input: call.input,
      outcome: call.response.outcome,
      httpStatus: call.response.httpStatus,
      result: call.response.result,
      durationMs: call.durationMs,
    }))
  );
};

export const toHandoffToolCalls = (
  calls: RecordedToolCall[]
): HandoffToolCall[] =>
  calls.map((call) => ({
    tool: call.toolName,
    input: call.input,
    outcome: call.response.outcome,
    result: cutText(call.response.result, MAX_HANDOFF_RESULT_CHARACTERS),
  }));
