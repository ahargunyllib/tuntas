ALTER TABLE "tickets" ADD COLUMN "escalation_category" text;--> statement-breakpoint
UPDATE "tickets" SET "escalation_category" = 'ai_unavailable' WHERE "handoff_summary"->>'escalationReason' = 'AI unavailable';
