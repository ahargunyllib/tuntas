CREATE TABLE "knowledge_gap_runs" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"tickets" integer NOT NULL,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"cost_usd" numeric(12,8),
	"error" text,
	"started_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp(3) with time zone,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_gap_suggestion_tickets" (
	"knowledge_gap_suggestion_id" text,
	"ticket_id" text,
	CONSTRAINT "knowledge_gap_suggestion_tickets_pkey" PRIMARY KEY("knowledge_gap_suggestion_id","ticket_id")
);
--> statement-breakpoint
CREATE TABLE "knowledge_gap_suggestions" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"knowledge_gap_run_id" text NOT NULL,
	"question" text NOT NULL,
	"customers_wanted" text NOT NULL,
	"dismissed_at" timestamp(3) with time zone,
	"dismissed_by" text,
	"saved_at" timestamp(3) with time zone,
	"qa_entry_id" text,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_gap_runs_one_running_idx" ON "knowledge_gap_runs" ("business_id") WHERE "status" = 'running';--> statement-breakpoint
CREATE INDEX "knowledge_gap_runs_business_idx" ON "knowledge_gap_runs" ("business_id","started_at");--> statement-breakpoint
CREATE INDEX "knowledge_gap_suggestion_tickets_ticket_idx" ON "knowledge_gap_suggestion_tickets" ("ticket_id");--> statement-breakpoint
CREATE INDEX "knowledge_gap_suggestions_business_idx" ON "knowledge_gap_suggestions" ("business_id","created_at");--> statement-breakpoint
ALTER TABLE "knowledge_gap_runs" ADD CONSTRAINT "knowledge_gap_runs_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "knowledge_gap_suggestion_tickets" ADD CONSTRAINT "knowledge_gap_suggestion_tickets_VrdUutZ204mn_fkey" FOREIGN KEY ("knowledge_gap_suggestion_id") REFERENCES "knowledge_gap_suggestions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "knowledge_gap_suggestion_tickets" ADD CONSTRAINT "knowledge_gap_suggestion_tickets_ticket_id_tickets_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id");--> statement-breakpoint
ALTER TABLE "knowledge_gap_suggestions" ADD CONSTRAINT "knowledge_gap_suggestions_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "knowledge_gap_suggestions" ADD CONSTRAINT "knowledge_gap_suggestions_pMb455RcCgV4_fkey" FOREIGN KEY ("knowledge_gap_run_id") REFERENCES "knowledge_gap_runs"("id");--> statement-breakpoint
ALTER TABLE "knowledge_gap_suggestions" ADD CONSTRAINT "knowledge_gap_suggestions_dismissed_by_auth_users_id_fkey" FOREIGN KEY ("dismissed_by") REFERENCES "auth_users"("id");--> statement-breakpoint
ALTER TABLE "knowledge_gap_suggestions" ADD CONSTRAINT "knowledge_gap_suggestions_qa_entry_id_qa_entries_id_fkey" FOREIGN KEY ("qa_entry_id") REFERENCES "qa_entries"("id") ON DELETE SET NULL;