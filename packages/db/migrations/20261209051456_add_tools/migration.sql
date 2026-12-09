CREATE TABLE "tool_calls" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"agent_run_id" text NOT NULL,
	"attempt" integer NOT NULL,
	"tool_id" text,
	"tool_name" text NOT NULL,
	"input" jsonb NOT NULL,
	"outcome" text NOT NULL,
	"http_status" integer,
	"result" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tools" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"input_schema" jsonb NOT NULL,
	"endpoint" text NOT NULL,
	"credentials" jsonb,
	"credential_header_names" text[] DEFAULT '{}'::text[] NOT NULL,
	"risk_level" text NOT NULL,
	"requires_verified_identity" boolean DEFAULT false NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "tool_calls_agent_run_idx" ON "tool_calls" ("agent_run_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tools_name_idx" ON "tools" ("business_id","name");--> statement-breakpoint
ALTER TABLE "tool_calls" ADD CONSTRAINT "tool_calls_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "tool_calls" ADD CONSTRAINT "tool_calls_agent_run_id_agent_runs_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id");--> statement-breakpoint
ALTER TABLE "tool_calls" ADD CONSTRAINT "tool_calls_tool_id_tools_id_fkey" FOREIGN KEY ("tool_id") REFERENCES "tools"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "tools" ADD CONSTRAINT "tools_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
UPDATE "tickets" SET "handoff_summary" = "handoff_summary" || '{"toolCalls": []}'::jsonb WHERE NOT "handoff_summary" ? 'toolCalls';