CREATE TABLE "redeemed_link_tokens" (
	"business_id" text,
	"token_hash" text,
	"customer_id" text NOT NULL,
	"redeemed_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redeemed_link_tokens_pkey" PRIMARY KEY("business_id","token_hash")
);
--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "identity_endpoint" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "identity_credentials" jsonb;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "identity_credential_header_names" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "verified_customer_ref" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "verified_at" timestamp(3) with time zone;--> statement-breakpoint
ALTER TABLE "redeemed_link_tokens" ADD CONSTRAINT "redeemed_link_tokens_business_id_businesses_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id");--> statement-breakpoint
ALTER TABLE "redeemed_link_tokens" ADD CONSTRAINT "redeemed_link_tokens_customer_id_customers_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id");