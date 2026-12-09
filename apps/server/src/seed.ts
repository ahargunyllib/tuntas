import { createDB, LOCAL_DATABASE_URL } from "@tuntas/db";
import { LOCAL_MOCK_API_URL } from "@tuntas/simulation/mock-api";
import { Pool } from "pg";
import { z } from "zod";

import { toolAccessFrom, toolEnvVariables } from "./modules/tools/settings.ts";
import { seedSimulation } from "./simulated-businesses.ts";

const parsedEnv = z
  .object({
    DATABASE_URL: z.url().default(LOCAL_DATABASE_URL),
    SIMULATION_API_URL: z.url().default(LOCAL_MOCK_API_URL),
    ...toolEnvVariables,
  })
  .safeParse(process.env);

if (!parsedEnv.success) {
  console.error(z.prettifyError(parsedEnv.error));
  process.exit(1);
}

const env = parsedEnv.data;
const pool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
const access = toolAccessFrom(env);

try {
  const seeded = await seedSimulation(
    createDB(pool),
    access,
    env.SIMULATION_API_URL
  );

  if (seeded.isErr()) {
    console.error(
      `${seeded.error.message}. Set TOOL_CREDENTIALS_KEY (openssl rand -base64 32) and TOOLS_ALLOW_PRIVATE_ENDPOINTS=true, then run it again.`
    );
    process.exitCode = 1;
  } else {
    for (const business of seeded.value) {
      console.log(
        `Seeded ${business.name} (${business.id}) with ${business.scenarios.length} test scenarios and ${business.mockApi.createTools().length} tools.`
      );
    }
  }
} finally {
  await access.http[Symbol.asyncDispose]();
  await pool.end();
}
