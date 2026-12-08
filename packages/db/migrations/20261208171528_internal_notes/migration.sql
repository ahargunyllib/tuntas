CREATE TABLE "internal_notes" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"ticket_id" text NOT NULL,
	"operator_id" text NOT NULL,
	"body" text NOT NULL,
	"external_channel" text NOT NULL,
	"external_message_id" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "internal_notes_external_idx" ON "internal_notes" ("ticket_id","external_channel","external_message_id");--> statement-breakpoint
ALTER TABLE "internal_notes" ADD CONSTRAINT "internal_notes_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "internal_notes" ADD CONSTRAINT "internal_notes_ticket_id_tickets_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id");--> statement-breakpoint
ALTER TABLE "internal_notes" ADD CONSTRAINT "internal_notes_operator_id_operators_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id");