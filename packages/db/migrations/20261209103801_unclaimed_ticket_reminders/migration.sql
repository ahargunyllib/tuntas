ALTER TABLE "businesses" ADD COLUMN "ticket_unclaimed_minutes" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "queued_at" timestamp(3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "unclaimed_reminder_at" timestamp(3) with time zone;--> statement-breakpoint
UPDATE "tickets" SET "queued_at" = "created_at";--> statement-breakpoint
UPDATE "tickets" SET "unclaimed_reminder_at" = now() WHERE "status" = 'open';
