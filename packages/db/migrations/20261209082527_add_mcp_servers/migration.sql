CREATE TABLE "mcp_servers" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"credentials" jsonb,
	"credential_header_names" text[] DEFAULT '{}'::text[] NOT NULL,
	"synced_at" timestamp(3) with time zone,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tools" ADD COLUMN "source" text DEFAULT 'http' NOT NULL;--> statement-breakpoint
ALTER TABLE "tools" ADD COLUMN "mcp_server_id" text;--> statement-breakpoint
ALTER TABLE "tools" ALTER COLUMN "input_schema" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tools" ALTER COLUMN "endpoint" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tools" ALTER COLUMN "risk_level" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_servers_name_idx" ON "mcp_servers" ("business_id","name");--> statement-breakpoint
ALTER TABLE "mcp_servers" ADD CONSTRAINT "mcp_servers_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "tools" ADD CONSTRAINT "tools_mcp_server_id_mcp_servers_id_fkey" FOREIGN KEY ("mcp_server_id") REFERENCES "mcp_servers"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tools" ADD CONSTRAINT "tools_source_check" CHECK (("source" = 'http' and "mcp_server_id" is null and "endpoint" is not null and "input_schema" is not null and "risk_level" is not null) or ("source" = 'mcp' and "mcp_server_id" is not null and "endpoint" is null and "credentials" is null));