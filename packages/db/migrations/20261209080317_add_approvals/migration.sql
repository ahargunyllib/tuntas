CREATE TABLE "approvals" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"ticket_id" text NOT NULL,
	"agent_run_id" text NOT NULL,
	"tool_id" text,
	"tool_name" text NOT NULL,
	"input" jsonb NOT NULL,
	"customer_ref" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp(3) with time zone,
	"call_outcome" text,
	"call_http_status" integer,
	"call_result" text,
	"call_duration_ms" integer,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "approvals_ticket_idx" ON "approvals" ("ticket_id");--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_ticket_id_tickets_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id");--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_agent_run_id_agent_runs_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id");--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_tool_id_tools_id_fkey" FOREIGN KEY ("tool_id") REFERENCES "tools"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_decided_by_operators_id_fkey" FOREIGN KEY ("decided_by") REFERENCES "operators"("id");