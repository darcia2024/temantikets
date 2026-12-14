ALTER TABLE "payments" DROP CONSTRAINT "payments_method_check";--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "rates" jsonb;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_check" CHECK (method in ('transfer', 'tunai', 'gateway', 'poin'));--> statement-breakpoint
-- Old payments keep the rate in force today, so later rate changes no longer move their balances.
UPDATE "payments" SET "rates" = coalesce((SELECT "value"->'rates' FROM "settings" WHERE "key" = 'app'), '{"USD":18500,"EGP":330}'::jsonb) WHERE "rates" IS NULL;