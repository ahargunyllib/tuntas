ALTER TABLE "businesses" ADD COLUMN "ticket_no_reply_days" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "waiting_on_customer_at" timestamp(3) with time zone;--> statement-breakpoint
UPDATE "tickets" SET "waiting_on_customer_at" = "updated_at" WHERE "status" = 'waiting_on_customer';
