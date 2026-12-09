ALTER TABLE "knowledge_documents" ADD COLUMN "origin" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
CREATE INDEX "knowledge_documents_business_idx" ON "knowledge_documents" ("business_id","created_at");--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "labelled_sources" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
UPDATE "agent_runs" AS "run" SET "labelled_sources" = coalesce((
  SELECT jsonb_agg(
    jsonb_build_object(
      'kind', 'knowledge_document',
      'knowledgeDocumentId', "document"."id",
      'title', "document"."title",
      'section', "source"."section"
    )
    ORDER BY "source"."position"
  )
  FROM unnest("run"."sources") WITH ORDINALITY AS "source"("section", "position")
  CROSS JOIN LATERAL (
    SELECT "id", "title" FROM "knowledge_documents"
    WHERE "business_id" = "run"."business_id"
    ORDER BY "created_at", "id"
    LIMIT 1
  ) AS "document"
  WHERE "source"."section" NOT IN (
    SELECT "name" FROM "tools" WHERE "business_id" = "run"."business_id"
  )
), '[]'::jsonb);--> statement-breakpoint
ALTER TABLE "agent_runs" DROP COLUMN "sources";--> statement-breakpoint
ALTER TABLE "agent_runs" RENAME COLUMN "labelled_sources" TO "sources";
