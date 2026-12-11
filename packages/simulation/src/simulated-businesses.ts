import { readFileSync } from "node:fs";
import path from "node:path";

import { parseId } from "@tuntas/db";
import { z } from "zod";

import { klinikSehatSentosa } from "./businesses/klinik-sehat-sentosa/business.ts";
import { klinikSehatSentosaMockApi } from "./businesses/klinik-sehat-sentosa/mock-api.ts";
import { rumahRapi } from "./businesses/rumah-rapi/business.ts";
import { rumahRapiMockApi } from "./businesses/rumah-rapi/mock-api.ts";
import { tagihin } from "./businesses/tagihin/business.ts";
import { tagihinMockApi } from "./businesses/tagihin/mock-api.ts";
import type { MockApi } from "./mock-api/tool.ts";
import { simulatedBusinessDefinitionSchema } from "./schema.ts";
import type { SimulatedBusinessDefinition } from "./schema.ts";

const BUSINESSES_FOLDER = path.join(import.meta.dirname, "businesses");

const simulatedBusinessSchema = simulatedBusinessDefinitionSchema.extend({
  id: simulatedBusinessDefinitionSchema.shape.id.transform((id) =>
    parseId("business", id)
  ),
  knowledge: simulatedBusinessDefinitionSchema.shape.knowledge
    .extend({ body: z.string().trim().min(1) })
    .transform(({ id, ...knowledge }) => ({
      id: parseId("knowledgeDocument", id),
      ...knowledge,
    })),
  operator: simulatedBusinessDefinitionSchema.shape.operator.transform(
    ({ id, ...operator }) => ({ id: parseId("operator", id), ...operator })
  ),
  qaEntries: simulatedBusinessDefinitionSchema.shape.qaEntries.transform(
    (entries) =>
      entries.map(({ id, ...entry }) => ({
        id: parseId("qaEntry", id),
        ...entry,
      }))
  ),
});

export type SimulatedBusiness = z.infer<typeof simulatedBusinessSchema> & {
  mockApi: MockApi;
};

const withKnowledgeBody = (
  folder: string,
  definition: SimulatedBusinessDefinition
) => ({
  ...definition,
  knowledge: {
    ...definition.knowledge,
    body: readFileSync(
      path.join(BUSINESSES_FOLDER, folder, "knowledge.md"),
      "utf-8"
    ),
  },
});

const simulated = (
  folder: string,
  definition: SimulatedBusinessDefinition,
  mockApi: MockApi
): SimulatedBusiness => ({
  ...simulatedBusinessSchema.parse(withKnowledgeBody(folder, definition)),
  mockApi,
});

export const SIMULATED_BUSINESSES: SimulatedBusiness[] = [
  simulated("rumah-rapi", rumahRapi, rumahRapiMockApi),
  simulated("tagihin", tagihin, tagihinMockApi),
  simulated(
    "klinik-sehat-sentosa",
    klinikSehatSentosa,
    klinikSehatSentosaMockApi
  ),
];
