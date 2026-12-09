import { parseId } from "@tuntas/db";
import type { DB } from "@tuntas/db";
import type { SimulatedBusiness } from "@tuntas/simulation";
import { seedSimulatedBusinesses } from "@tuntas/simulation/seed";
import { Result } from "better-result";

import { ToolCredentialsUnavailable } from "./modules/tools/errors.ts";
import type { ToolEndpointNotAllowed } from "./modules/tools/errors.ts";
import { saveTool } from "./modules/tools/service.ts";
import type { ToolAccess } from "./modules/tools/service.ts";

const mockToolEndpoint = (
  mockApiUrl: string,
  business: SimulatedBusiness,
  toolName: string
) =>
  new URL(`${business.mockApi.slug}/${toolName}`, `${mockApiUrl}/`).toString();

const seedMockApiTools = async (
  db: DB,
  access: ToolAccess,
  mockApiUrl: string,
  business: SimulatedBusiness
) =>
  await Promise.all(
    business.mockApi.createTools().map(
      async (tool) =>
        await saveTool(db, access, business.id, parseId("tool", tool.id), {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          endpoint: mockToolEndpoint(mockApiUrl, business, tool.name),
          riskLevel: tool.riskLevel,
          requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
          secretHeaders: [
            {
              name: "Authorization",
              value: `Bearer ${business.mockApi.token}`,
            },
          ],
        })
    )
  );

export const seedSimulation = async (
  db: DB,
  access: ToolAccess,
  mockApiUrl: string
): Promise<
  Result<
    SimulatedBusiness[],
    ToolCredentialsUnavailable | ToolEndpointNotAllowed
  >
> => {
  if (access.credentials === null) {
    return Result.err(
      new ToolCredentialsUnavailable({
        message:
          "TOOL_CREDENTIALS_KEY is not set, so the mock API tools' credentials can't be stored",
      })
    );
  }

  const businesses = await seedSimulatedBusinesses(db);

  const saved = await Promise.all(
    businesses.map(
      async (business) =>
        await seedMockApiTools(db, access, mockApiUrl, business)
    )
  );

  const failed = saved.flat().find((tool) => tool.isErr());

  return failed === undefined
    ? Result.ok(businesses)
    : Result.err(failed.error);
};
