ALTER TABLE "agent_runs" ADD COLUMN "sources" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "message_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_runs_message_idx" ON "agent_runs" ("message_id");--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id");--> statement-breakpoint
UPDATE "agent_runs" SET "message_id" = "messages"."id" FROM "messages" WHERE "messages"."conversation_id" = "agent_runs"."conversation_id" AND "messages"."author" = 'ai' AND "messages"."created_at" = "agent_runs"."finished_at";
