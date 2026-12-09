import { readFileSync } from "node:fs";
import path from "node:path";

import { parseId } from "@tuntas/db";
import { z } from "zod";

import { klinikSehatSentosa } from "./businesses/klinik-sehat-sentosa/business.ts";
import { rumahRapi } from "./businesses/rumah-rapi/business.ts";
import { tagihin } from "./businesses/tagihin/business.ts";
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
});

export type SimulatedBusiness = z.infer<typeof simulatedBusinessSchema>;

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

export const SIMULATED_BUSINESSES: SimulatedBusiness[] = z
  .array(simulatedBusinessSchema)
  .parse([
    withKnowledgeBody("rumah-rapi", rumahRapi),
    withKnowledgeBody("tagihin", tagihin),
    withKnowledgeBody("klinik-sehat-sentosa", klinikSehatSentosa),
  ]);
