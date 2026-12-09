CREATE TABLE "knowledge_checks" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"cost_usd" numeric(12,8),
	"error" text,
	"started_at" timestamp(3) with time zone,
	"finished_at" timestamp(3) with time zone,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_warnings" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"knowledge_check_id" text NOT NULL,
	"kind" text NOT NULL,
	"sources" jsonb NOT NULL,
	"passage" text NOT NULL,
	"reason" text NOT NULL,
	"dismissed_at" timestamp(3) with time zone,
	"dismissed_by" text,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_checks_one_pending_idx" ON "knowledge_checks" ("business_id") WHERE "status" = 'pending';--> statement-breakpoint
CREATE INDEX "knowledge_checks_due_idx" ON "knowledge_checks" ("status","due_at");--> statement-breakpoint
CREATE INDEX "knowledge_checks_business_idx" ON "knowledge_checks" ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "knowledge_warnings_business_idx" ON "knowledge_warnings" ("business_id","dismissed_at");--> statement-breakpoint
ALTER TABLE "knowledge_checks" ADD CONSTRAINT "knowledge_checks_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "knowledge_warnings" ADD CONSTRAINT "knowledge_warnings_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "knowledge_warnings" ADD CONSTRAINT "knowledge_warnings_knowledge_check_id_knowledge_checks_id_fkey" FOREIGN KEY ("knowledge_check_id") REFERENCES "knowledge_checks"("id");