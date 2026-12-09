import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { createDB, LOCAL_DATABASE_URL } from "@tuntas/db";
import { SIMULATED_BUSINESSES } from "@tuntas/simulation";
import { LOCAL_MOCK_API_URL } from "@tuntas/simulation/mock-api";
import { Pool } from "pg";
import { z } from "zod";

import {
  createOpenRouterModel,
  DEFAULT_AI_MODEL,
} from "./modules/agent-runs/model.ts";
import { formatChanges, formatReport } from "./modules/evaluation/format.ts";
import {
  evaluateKnowledgeCheck,
  KNOWLEDGE_CHECK_BUSINESS,
} from "./modules/evaluation/knowledge-check.ts";
import { compareReports } from "./modules/evaluation/policy.ts";
import { evaluationReportSchema } from "./modules/evaluation/report.ts";
import type { EvaluationReport } from "./modules/evaluation/report.ts";
import { evaluateScenarios } from "./modules/evaluation/service.ts";
import { toolAccessFrom, toolEnvVariables } from "./modules/tools/settings.ts";

const REPORTS_FOLDER = path.resolve(
  import.meta.dirname,
  "../evaluation-reports"
);

const parsedEnv = z
  .object({
    DATABASE_URL: z.url().default(LOCAL_DATABASE_URL),
    OPENROUTER_API_KEY: z.string().trim().min(1, {
      error:
        "OPENROUTER_API_KEY is required: the evaluation calls the real model",
    }),
    AI_MODEL: z.string().min(1).default(DEFAULT_AI_MODEL),
    SIMULATION_API_URL: z.url().default(LOCAL_MOCK_API_URL),
    ...toolEnvVariables,
  })
  .safeParse(process.env);

if (!parsedEnv.success) {
  console.error(z.prettifyError(parsedEnv.error));
  process.exit(1);
}

const env = parsedEnv.data;

const { values: flags } = parseArgs({
  options: {
    repeat: { type: "string", default: "3" },
    concurrency: { type: "string", default: "4" },
    business: { type: "string", multiple: true },
    scenario: { type: "string", multiple: true },
    "max-cost": { type: "string", default: "0.15" },
    compare: { type: "string" },
  },
});

const options = z
  .object({
    repeat: z.coerce.number().int().positive(),
    concurrency: z.coerce.number().int().positive(),
    business: z.array(z.string()).optional(),
    scenario: z.array(z.string()).optional(),
    "max-cost": z.coerce.number().positive(),
    compare: z.string().optional(),
  })
  .parse(flags);

const latestReportFile = async () => {
  const files = await readdir(REPORTS_FOLDER).catch(() => []);

  return files
    .filter((file) => file.endsWith(".json"))
    .toSorted()
    .at(-1);
};

const loadReport = async (
  name: string
): Promise<{ file: string; report: EvaluationReport }> => {
  const file =
    name === "latest"
      ? await latestReportFile()
      : path.resolve(REPORTS_FOLDER, name);

  if (file === undefined) {
    throw new Error(`No saved report in ${REPORTS_FOLDER} to compare with`);
  }

  const fullPath = path.resolve(REPORTS_FOLDER, file);

  return {
    file: fullPath,
    report: evaluationReportSchema.parse(
      JSON.parse(await readFile(fullPath, "utf-8"))
    ),
  };
};

const reportFileName = (report: EvaluationReport) =>
  `${report.startedAt.replaceAll(":", "-")}_${report.model.replaceAll(/[^A-Za-z0-9.-]+/gu, "-")}.json`;

const matchesWanted = (
  wanted: string[],
  { id, name }: (typeof SIMULATED_BUSINESSES)[number]
) =>
  wanted.some(
    (value) => value === id || value.toLowerCase() === name.toLowerCase()
  );

const wantedBusinesses = options.business;

const chosenBusinesses =
  wantedBusinesses === undefined
    ? SIMULATED_BUSINESSES
    : SIMULATED_BUSINESSES.filter((business) =>
        matchesWanted(wantedBusinesses, business)
      );

if (chosenBusinesses.length === 0) {
  throw new Error(
    `No Simulated Business matches --business. Use one of: ${SIMULATED_BUSINESSES.map(({ name }) => `"${name}"`).join(", ")}`
  );
}

const wantedScenarios = options.scenario;

const withWantedScenarios = (wanted: string[]) => {
  const unknown = wanted.filter(
    (id) =>
      !chosenBusinesses.some(({ scenarios }) =>
        scenarios.some((scenario) => scenario.id === id)
      )
  );

  if (unknown.length > 0) {
    throw new Error(
      `No Test scenario matches --scenario ${unknown.join(", ")} in ${chosenBusinesses.map(({ name }) => name).join(", ")}`
    );
  }

  return chosenBusinesses
    .map((business) => ({
      ...business,
      scenarios: business.scenarios.filter(({ id }) => wanted.includes(id)),
    }))
    .filter(({ scenarios }) => scenarios.length > 0);
};

const businesses =
  wantedScenarios === undefined
    ? chosenBusinesses
    : withWantedScenarios(wantedScenarios);

const previous =
  options.compare === undefined ? undefined : await loadReport(options.compare);

const isMockApiUp = async () => {
  try {
    const response = await fetch(
      new URL("health", `${env.SIMULATION_API_URL}/`)
    );

    return response.ok;
  } catch {
    return false;
  }
};

if (!(await isMockApiUp())) {
  console.error(
    `The Simulated Businesses' mock API isn't answering at ${env.SIMULATION_API_URL}. Start it with \`vp run mock-api\` (or \`vp run dev\`), then run the evaluation again.`
  );
  process.exit(1);
}

const tools = toolAccessFrom(env);

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: options.concurrency,
});

const interrupted = new AbortController();

process.once("SIGINT", () => {
  interrupted.abort();
});

const model = createOpenRouterModel(env.OPENROUTER_API_KEY, env.AI_MODEL);

const knowledgeCheckBusiness =
  wantedScenarios === undefined
    ? businesses.find(({ name }) => name === KNOWLEDGE_CHECK_BUSINESS)
    : undefined;

const plannedRuns =
  businesses.reduce((count, { scenarios }) => count + scenarios.length, 0) *
  options.repeat;

console.log(
  `Running ${plannedRuns} runs. New runs stop once they cost $${options["max-cost"]} (--max-cost).`
);

try {
  const evaluated = await evaluateScenarios(
    { db: createDB(pool), model, tools },
    businesses,
    {
      repeat: options.repeat,
      concurrency: options.concurrency,
      maxCostUsd: options["max-cost"],
    },
    interrupted.signal
  );

  if (evaluated.isErr()) {
    console.error(
      `${evaluated.error.message}: ${evaluated.error.missing.join(", ")}. Run vp run db:seed first.`
    );
    process.exitCode = 1;
  } else {
    const report = {
      ...evaluated.value,
      knowledgeCheck:
        knowledgeCheckBusiness === undefined
          ? undefined
          : await evaluateKnowledgeCheck(
              model,
              knowledgeCheckBusiness,
              interrupted.signal
            ),
    };

    await mkdir(REPORTS_FOLDER, { recursive: true });
    const file = path.join(REPORTS_FOLDER, reportFileName(report));
    await writeFile(file, `${JSON.stringify(report, null, 2)}\n`);

    console.log(formatReport(report));

    if (previous !== undefined) {
      console.log(
        `\n${formatChanges(previous.report, compareReports(previous.report, report))}`
      );
    }

    console.log(`\nReport saved to ${path.relative(process.cwd(), file)}`);
  }
} finally {
  await pool.end();
  await tools.http[Symbol.asyncDispose]();
}
