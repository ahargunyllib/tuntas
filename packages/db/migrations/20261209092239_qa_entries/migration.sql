CREATE TABLE "qa_entries" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "qa_entries_business_idx" ON "qa_entries" ("business_id","created_at");--> statement-breakpoint
ALTER TABLE "qa_entries" ADD CONSTRAINT "qa_entries_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");