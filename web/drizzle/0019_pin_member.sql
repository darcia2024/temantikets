ALTER TABLE "customers" ADD COLUMN "pin_hash" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "pin_fails" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "pin_locked_until" timestamp with time zone;