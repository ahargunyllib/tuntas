import type { ToolInputSchema } from "@tuntas/contracts";
import { createId } from "@tuntas/db";
import type {
  AgentRunId,
  BusinessId,
  DB,
  EncryptedCredentials,
  HandoffToolCall,
  InsertTool,
  InsertToolCall,
  SelectMcpServer,
  SelectTool,
  TOOL_RISK_LEVELS,
  ToolId,
  ToolInputSchemaDefinition,
} from "@tuntas/db";
import { dynamicTool } from "ai";
import type { ToolSet } from "ai";
import { Result } from "better-result";

import type { Executor } from "../../shared/database.ts";
import { callMcpTool } from "../mcp/client.ts";
import type { CredentialCipher, SecretHeader } from "./credentials.ts";
import {
  ToolCredentialsUnavailable,
  ToolNameTaken,
  ToolNotFound,
} from "./errors.ts";
import type {
  EditToolError,
  RegisterToolError,
  ToolEndpointNotAllowed,
} from "./errors.ts";
import type { HttpToolResponse, ToolHttpClient } from "./http.ts";
import { toolRequestHeaders } from "./http.ts";
import {
  ALREADY_PROPOSED_RESULT,
  checkEndpoint,
  cutText,
  awaitsVerification,
  idempotencyKey,
  isOfferedForCustomer,
  MAX_HANDOFF_RESULT_CHARACTERS,
  PROPOSED_RESULT,
  toolInputValidator,
  toolInputValuesSchema,
  waitsForApproval,
} from "./policy.ts";
import type { ToolInputValues } from "./policy.ts";
import {
  deleteTool,
  findHttpTools,
  findToolsWithServers,
  findToolWithServer,
  insertToolCalls,
  insertToolUnlessNameTaken,
  isToolNameTakenByAnother,
  lockHttpTool,
  updateHttpTool,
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

export const credentialBinding = (businessId: BusinessId, ownerId: string) =>
  `${businessId}/${ownerId}`;

type StoredCredentials = Pick<
  InsertTool,
  "credentials" | "credentialHeaderNames"
>;

const encryptCredentials = (
  access: ToolAccess,
  businessId: BusinessId,
  toolId: ToolId,
  secretHeaders: SecretHeader[]
): Result<StoredCredentials, ToolCredentialsUnavailable> => {
  if (secretHeaders.length === 0) {
    return Result.ok({ credentials: null, credentialHeaderNames: [] });
  }

  const cipher = access.credentials;

  if (cipher === null) {
    return Result.err(
      new ToolCredentialsUnavailable({
        message:
          "TOOL_CREDENTIALS_KEY is not set, so credentials can't be stored",
      })
    );
  }

  return Result.ok({
    credentials: cipher.encrypt(
      secretHeaders,
      credentialBinding(businessId, toolId)
    ),
    credentialHeaderNames: secretHeaders.map(({ name }) => name),
  });
};

const toolValuesWith = (
  access: ToolAccess,
  businessId: BusinessId,
  toolId: ToolId,
  tool: Omit<NewTool, "secretHeaders">,
  credentials: StoredCredentials
): Result<InsertTool, ToolEndpointNotAllowed> => {
  const endpoint = checkEndpoint(
    tool.endpoint,
    access.http.allowPrivateEndpoints
  );

  if (endpoint.isErr()) {
    return Result.err(endpoint.error);
  }

  return Result.ok({
    id: toolId,
    businessId,
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    endpoint: endpoint.value.toString(),
    credentials: credentials.credentials,
    credentialHeaderNames: credentials.credentialHeaderNames,
    riskLevel: tool.riskLevel,
    requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
  });
};

const toolValues = (
  access: ToolAccess,
  businessId: BusinessId,
  toolId: ToolId,
  tool: NewTool
): Result<InsertTool, ToolEndpointNotAllowed | ToolCredentialsUnavailable> => {
  const credentials = encryptCredentials(
    access,
    businessId,
    toolId,
    tool.secretHeaders
  );

  return credentials.isErr()
    ? Result.err(credentials.error)
    : toolValuesWith(access, businessId, toolId, tool, credentials.value);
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

export type SecretHeadersChange =
  | { action: "keep" }
  | { action: "replace"; secretHeaders: SecretHeader[] };

export interface ToolEdit extends Omit<NewTool, "secretHeaders"> {
  secretHeaders: SecretHeadersChange;
}

const credentialsAfter = (
  access: ToolAccess,
  stored: SelectTool,
  change: SecretHeadersChange
): Result<StoredCredentials, ToolCredentialsUnavailable> =>
  change.action === "keep"
    ? Result.ok({
        credentials: stored.credentials,
        credentialHeaderNames: stored.credentialHeaderNames,
      })
    : encryptCredentials(
        access,
        stored.businessId,
        stored.id,
        change.secretHeaders
      );

export const editTool = async (
  db: DB,
  access: ToolAccess,
  businessId: BusinessId,
  toolId: ToolId,
  edit: ToolEdit
): Promise<Result<SelectTool, EditToolError>> =>
  await db.transaction(async (tx) => {
    const stored = await lockHttpTool(tx, businessId, toolId);

    if (stored === undefined) {
      return Result.err(
        new ToolNotFound({
          message: `No tool ${toolId} in Business ${businessId}`,
        })
      );
    }

    if (await isToolNameTakenByAnother(tx, businessId, toolId, edit.name)) {
      return Result.err(
        new ToolNameTaken({
          message: `Business ${businessId} already has a tool named ${edit.name}`,
        })
      );
    }

    const credentials = credentialsAfter(access, stored, edit.secretHeaders);

    if (credentials.isErr()) {
      return Result.err(credentials.error);
    }

    const values = toolValuesWith(
      access,
      businessId,
      toolId,
      edit,
      credentials.value
    );

    if (values.isErr()) {
      return Result.err(values.error);
    }

    const updated = await updateHttpTool(tx, businessId, toolId, values.value);

    return updated === undefined
      ? Result.err(
          new ToolNotFound({
            message: `No tool ${toolId} in Business ${businessId}`,
          })
        )
      : Result.ok(updated);
  });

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
  await findHttpTools(db, businessId);

export interface RecordedToolCall {
  toolId: ToolId;
  toolName: string;
  input: ToolInputValues;
  response: HttpToolResponse;
  durationMs: number;
}

type RiskLevel = (typeof TOOL_RISK_LEVELS)[number];

export interface RunnableTool {
  id: ToolId;
  name: string;
  description: string;
  inputSchema: ToolInputSchemaDefinition;
  riskLevel: RiskLevel;
  requiresVerifiedIdentity: boolean;
  target: { kind: "http"; endpoint: string } | { kind: "mcp"; url: string };
  credentials: EncryptedCredentials | null;
  credentialBinding: string;
}

type ServerOfTool = Pick<SelectMcpServer, "id" | "url" | "credentials">;

const toRunnableTool = (
  tool: SelectTool,
  server: ServerOfTool | null
): RunnableTool | null => {
  const { inputSchema, riskLevel } = tool;

  if (inputSchema === null || riskLevel === null) {
    return null;
  }

  const rules = {
    id: tool.id,
    name: tool.name,
    description: tool.description,
    inputSchema,
    riskLevel,
    requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
  };

  if (tool.source === "mcp") {
    return server === null
      ? null
      : {
          ...rules,
          target: { kind: "mcp", url: server.url },
          credentials: server.credentials,
          credentialBinding: credentialBinding(tool.businessId, server.id),
        };
  }

  return tool.endpoint === null
    ? null
    : {
        ...rules,
        target: { kind: "http", endpoint: tool.endpoint },
        credentials: tool.credentials,
        credentialBinding: credentialBinding(tool.businessId, tool.id),
      };
};

const runnableToolsOf = (
  rows: { tool: SelectTool; server: ServerOfTool | null }[]
) =>
  rows.flatMap(({ tool, server }) => {
    const runnable = toRunnableTool(tool, server);

    return runnable === null ? [] : [runnable];
  });

export const findRunnableTool = async (db: Executor, toolId: ToolId) => {
  const row = await findToolWithServer(db, toolId);

  return row === undefined
    ? undefined
    : (toRunnableTool(row.tool, row.server) ?? undefined);
};

interface CallSettings {
  idempotencyKey: string | null;
  customerRef: string | null;
}

const failed = (result: string): HttpToolResponse => ({
  outcome: "failed",
  httpStatus: null,
  result,
});

export const decryptHeaders = (
  credentials: EncryptedCredentials | null,
  binding: string,
  cipher: CredentialCipher | null
): Result<SecretHeader[], string> => {
  if (credentials === null) {
    return Result.ok([]);
  }

  if (cipher === null) {
    return Result.err("The credentials can't be read: no key is set");
  }

  return cipher
    .decrypt(credentials, binding)
    .mapError(
      (unreadable) => `The credentials can't be read: ${unreadable.message}`
    );
};

const callTool = async (
  access: ToolAccess,
  tool: RunnableTool,
  input: ToolInputValues,
  { idempotencyKey: key, customerRef }: CallSettings,
  signal: AbortSignal
): Promise<HttpToolResponse> => {
  const headers = decryptHeaders(
    tool.credentials,
    tool.credentialBinding,
    access.credentials
  );

  if (headers.isErr()) {
    return failed(headers.error);
  }

  const request = {
    secretHeaders: headers.value,
    idempotencyKey: key,
    customerRef: tool.requiresVerifiedIdentity ? customerRef : null,
  };

  if (tool.target.kind === "mcp") {
    return await callMcpTool(
      access.http,
      { url: tool.target.url, headers: toolRequestHeaders(request) },
      tool.name,
      input,
      signal
    );
  }

  return await access.http.call(
    { ...request, endpoint: tool.target.endpoint, input },
    signal
  );
};

export interface ApprovedCall {
  approvalId: string;
  input: ToolInputValues;
  customerRef: string | null;
}

export interface ApprovedCallResult {
  response: HttpToolResponse;
  durationMs: number;
}

export const callApprovedTool = async (
  access: ToolAccess,
  tool: RunnableTool | undefined,
  { approvalId, input, customerRef }: ApprovedCall,
  signal: AbortSignal
): Promise<ApprovedCallResult> => {
  const startedAt = performance.now();

  const response =
    tool === undefined
      ? failed("The tool was deleted or turned off, so the call wasn't made")
      : await callTool(
          access,
          tool,
          input,
          { idempotencyKey: approvalId, customerRef },
          signal
        );

  return { response, durationMs: Math.round(performance.now() - startedAt) };
};

export interface ToolAwaitingVerification {
  name: string;
  description: string;
}

export interface ProposedCall {
  toolId: ToolId;
  toolName: string;
  input: ToolInputValues;
}

const proposingTool = (tool: RunnableTool, proposals: ProposedCall[]) =>
  dynamicTool({
    description: tool.description,
    inputSchema: toolInputValidator(tool.inputSchema),
    execute: (validInput) => {
      if (proposals.length > 0) {
        return { ok: false, httpStatus: null, body: ALREADY_PROPOSED_RESULT };
      }

      proposals.push({
        toolId: tool.id,
        toolName: tool.name,
        input: toolInputValuesSchema.parse(validInput),
      });

      return { ok: false, httpStatus: null, body: PROPOSED_RESULT };
    },
  });

const callingTool = (
  access: ToolAccess,
  tool: RunnableTool,
  agentRunId: AgentRunId,
  customerRef: string | null,
  calls: RecordedToolCall[]
) =>
  dynamicTool({
    description: tool.description,
    inputSchema: toolInputValidator(tool.inputSchema),
    execute: async (validInput, { abortSignal }) => {
      const startedAt = performance.now();
      const input = toolInputValuesSchema.parse(validInput);

      const response = await callTool(
        access,
        tool,
        input,
        {
          idempotencyKey:
            tool.riskLevel === "safe_write"
              ? idempotencyKey(agentRunId, tool, input)
              : null,
          customerRef,
        },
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
  });

export const prepareRunTools = async (
  db: Executor,
  access: ToolAccess,
  businessId: BusinessId,
  agentRunId: AgentRunId,
  customerRef: string | null
) => {
  const registered = runnableToolsOf(
    await findToolsWithServers(db, businessId)
  );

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
  const proposals: ProposedCall[] = [];

  const tools: ToolSet = Object.fromEntries(
    offered.map((tool) => [
      tool.name,
      waitsForApproval(tool)
        ? proposingTool(tool, proposals)
        : callingTool(access, tool, agentRunId, customerRef, calls),
    ])
  );

  const proposable = offered.filter(waitsForApproval).map(({ name }) => name);

  return { tools, calls, proposals, proposable, awaitingVerification };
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
