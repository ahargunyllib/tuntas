import { createId } from "@tuntas/db";
import type {
  BusinessId,
  DB,
  McpServerId,
  SelectMcpServer,
  SelectTool,
  TOOL_RISK_LEVELS,
  ToolId,
} from "@tuntas/db";
import { Result } from "better-result";

import type { Executor } from "../../shared/database.ts";
import type { SecretHeader } from "../tools/credentials.ts";
import { ToolCredentialsUnavailable } from "../tools/errors.ts";
import type { ToolEndpointNotAllowed } from "../tools/errors.ts";
import { toolRequestHeaders } from "../tools/http.ts";
import { checkEndpoint } from "../tools/policy.ts";
import { credentialBinding, decryptHeaders } from "../tools/service.ts";
import type { ToolAccess } from "../tools/service.ts";
import { listMcpTools } from "./client.ts";
import type { ListedMcpTool } from "./client.ts";
import {
  McpServerNameTaken,
  McpServerNotFound,
  McpServerUnreachable,
  McpToolInputUnsupported,
  McpToolNotFound,
} from "./errors.ts";
import { isModelToolName } from "./policy.ts";
import {
  deleteMcpServer,
  deleteMcpTools,
  findMcpServer,
  findMcpServersOf,
  findMcpTool,
  findMcpToolsOf,
  findToolsOfMcpServer,
  insertMcpServerUnlessNameTaken,
  insertMcpToolUnlessNameTaken,
  markMcpServerSynced,
  setMcpToolRules,
  updateMcpTool,
} from "./repository.ts";

export interface NewMcpServer {
  name: string;
  url: string;
  secretHeaders: SecretHeader[];
}

export interface SkippedMcpTool {
  name: string;
  reason: "name_taken" | "invalid_name";
}

export interface McpSync {
  added: string[];
  updated: string[];
  removed: string[];
  skipped: SkippedMcpTool[];
  unsupported: string[];
}

const connectionTo = (url: string, secretHeaders: SecretHeader[]) => ({
  url,
  headers: toolRequestHeaders({
    secretHeaders,
    idempotencyKey: null,
    customerRef: null,
  }),
});

const listOrFail = async (
  access: ToolAccess,
  url: string,
  secretHeaders: SecretHeader[],
  signal: AbortSignal
) => {
  const listed = await listMcpTools(
    access.http,
    connectionTo(url, secretHeaders),
    signal
  );

  return listed.mapError((message) => new McpServerUnreachable({ message }));
};

const syncTool = async (
  tx: Executor,
  server: Pick<SelectMcpServer, "id" | "businessId">,
  existing: Map<string, ToolId>,
  listed: ListedMcpTool
): Promise<
  | { kind: "added" | "updated"; supported: boolean }
  | { kind: "skipped"; reason: SkippedMcpTool["reason"] }
> => {
  if (!isModelToolName(listed.name)) {
    return { kind: "skipped", reason: "invalid_name" };
  }

  const { inputSchema } = listed;
  const known = existing.get(listed.name);

  if (known !== undefined) {
    await updateMcpTool(tx, known, {
      description: listed.description,
      inputSchema,
    });

    return { kind: "updated", supported: inputSchema !== null };
  }

  const inserted = await insertMcpToolUnlessNameTaken(tx, {
    businessId: server.businessId,
    source: "mcp",
    mcpServerId: server.id,
    name: listed.name,
    description: listed.description,
    inputSchema,
    endpoint: null,
    riskLevel: null,
  });

  return inserted === undefined
    ? { kind: "skipped", reason: "name_taken" }
    : { kind: "added", supported: inputSchema !== null };
};

const syncTools = async (
  tx: Executor,
  server: Pick<SelectMcpServer, "id" | "businessId">,
  listed: ListedMcpTool[]
): Promise<McpSync> => {
  const known = await findToolsOfMcpServer(tx, server.id);
  const existing = new Map(known.map(({ name, id }) => [name, id]));

  const outcomes = await Promise.all(
    listed.map(async (tool) => ({
      name: tool.name,
      outcome: await syncTool(tx, server, existing, tool),
    }))
  );

  const listedNames = new Set(listed.map(({ name }) => name));
  const gone = [...existing].filter(([name]) => !listedNames.has(name));

  await deleteMcpTools(
    tx,
    gone.map(([, id]) => id)
  );
  await markMcpServerSynced(tx, server.id);

  return {
    added: outcomes.flatMap(({ name, outcome }) =>
      outcome.kind === "added" ? [name] : []
    ),
    updated: outcomes.flatMap(({ name, outcome }) =>
      outcome.kind === "updated" ? [name] : []
    ),
    removed: gone.map(([name]) => name),
    skipped: outcomes.flatMap(({ name, outcome }) =>
      outcome.kind === "skipped" ? [{ name, reason: outcome.reason }] : []
    ),
    unsupported: outcomes.flatMap(({ name, outcome }) =>
      outcome.kind !== "skipped" && !outcome.supported ? [name] : []
    ),
  };
};

export const addMcpServer = async (
  db: DB,
  access: ToolAccess,
  businessId: BusinessId,
  { name, url, secretHeaders }: NewMcpServer,
  signal: AbortSignal
): Promise<
  Result<
    { server: SelectMcpServer; sync: McpSync },
    | ToolEndpointNotAllowed
    | ToolCredentialsUnavailable
    | McpServerUnreachable
    | McpServerNameTaken
  >
> => {
  const endpoint = checkEndpoint(url, access.http.allowPrivateEndpoints);

  if (endpoint.isErr()) {
    return Result.err(endpoint.error);
  }

  const cipher = access.credentials;

  if (secretHeaders.length > 0 && cipher === null) {
    return Result.err(
      new ToolCredentialsUnavailable({
        message:
          "TOOL_CREDENTIALS_KEY is not set, so credentials can't be stored",
      })
    );
  }

  const listed = await listOrFail(
    access,
    endpoint.value.toString(),
    secretHeaders,
    signal
  );

  if (listed.isErr()) {
    return Result.err(listed.error);
  }

  const serverId = createId("mcpServer");

  return await db.transaction(async (tx) => {
    const server = await insertMcpServerUnlessNameTaken(tx, {
      id: serverId,
      businessId,
      name,
      url: endpoint.value.toString(),
      credentials:
        cipher === null || secretHeaders.length === 0
          ? null
          : cipher.encrypt(
              secretHeaders,
              credentialBinding(businessId, serverId)
            ),
      credentialHeaderNames: secretHeaders.map((header) => header.name),
    });

    if (server === undefined) {
      return Result.err(
        new McpServerNameTaken({
          message: `Business ${businessId} already has an MCP server named ${name}`,
        })
      );
    }

    return Result.ok({
      server,
      sync: await syncTools(tx, server, listed.value),
    });
  });
};

export const syncMcpServer = async (
  db: DB,
  access: ToolAccess,
  businessId: BusinessId,
  serverId: McpServerId,
  signal: AbortSignal
): Promise<Result<McpSync, McpServerNotFound | McpServerUnreachable>> => {
  const server = await findMcpServer(db, businessId, serverId);

  if (server === undefined) {
    return Result.err(
      new McpServerNotFound({
        message: `No MCP server ${serverId} in Business ${businessId}`,
      })
    );
  }

  const headers = decryptHeaders(
    server.credentials,
    credentialBinding(businessId, server.id),
    access.credentials
  );

  if (headers.isErr()) {
    return Result.err(new McpServerUnreachable({ message: headers.error }));
  }

  const listed = await listOrFail(access, server.url, headers.value, signal);

  if (listed.isErr()) {
    return Result.err(listed.error);
  }

  return Result.ok(
    await db.transaction(
      async (tx) => await syncTools(tx, server, listed.value)
    )
  );
};

export interface McpToolRules {
  riskLevel: (typeof TOOL_RISK_LEVELS)[number] | null;
  requiresVerifiedIdentity: boolean;
}

export const configureMcpTool = async (
  db: Executor,
  businessId: BusinessId,
  toolId: ToolId,
  rules: McpToolRules
): Promise<Result<SelectTool, McpToolNotFound | McpToolInputUnsupported>> => {
  const tool = await findMcpTool(db, businessId, toolId);

  if (tool === undefined) {
    return Result.err(
      new McpToolNotFound({
        message: `No MCP tool ${toolId} in Business ${businessId}`,
      })
    );
  }

  if (rules.riskLevel !== null && tool.inputSchema === null) {
    return Result.err(
      new McpToolInputUnsupported({
        message: `${tool.name} has an input Tuntas can't check, so the AI can't call it`,
      })
    );
  }

  return Result.ok(await setMcpToolRules(db, tool.id, rules));
};

export const removeMcpServer = async (
  db: Executor,
  businessId: BusinessId,
  serverId: McpServerId
): Promise<Result<McpServerId, McpServerNotFound>> => {
  const deleted = await deleteMcpServer(db, businessId, serverId);

  return deleted === undefined
    ? Result.err(
        new McpServerNotFound({
          message: `No MCP server ${serverId} in Business ${businessId}`,
        })
      )
    : Result.ok(deleted.id);
};

export interface McpServerWithTools {
  server: SelectMcpServer;
  tools: SelectTool[];
}

export const listMcpServers = async (
  db: Executor,
  businessId: BusinessId
): Promise<McpServerWithTools[]> => {
  const [servers, tools] = await Promise.all([
    findMcpServersOf(db, businessId),
    findMcpToolsOf(db, businessId),
  ]);

  return servers.map((server) => ({
    server,
    tools: tools.filter((tool) => tool.mcpServerId === server.id),
  }));
};

export const findMcpServerWithTools = async (
  db: Executor,
  businessId: BusinessId,
  serverId: McpServerId
): Promise<McpServerWithTools | undefined> => {
  const servers = await listMcpServers(db, businessId);

  return servers.find(({ server }) => server.id === serverId);
};
