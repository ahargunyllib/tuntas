CREATE TABLE "ai_reply_ratings" (
	"id" text PRIMARY KEY,
	"business_id" text NOT NULL,
	"message_id" text NOT NULL,
	"rating" text NOT NULL,
	"correction" text,
	"rated_by" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ai_reply_ratings_message_idx" ON "ai_reply_ratings" ("message_id");--> statement-breakpoint
ALTER TABLE "ai_reply_ratings" ADD CONSTRAINT "ai_reply_ratings_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "ai_reply_ratings" ADD CONSTRAINT "ai_reply_ratings_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id");--> statement-breakpoint
ALTER TABLE "ai_reply_ratings" ADD CONSTRAINT "ai_reply_ratings_rated_by_auth_users_id_fkey" FOREIGN KEY ("rated_by") REFERENCES "auth_users"("id");