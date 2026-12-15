ALTER TABLE "voa_orders" ADD COLUMN "pickup_team" boolean;--> statement-breakpoint
ALTER TABLE "voa_orders" ADD COLUMN "pickup_fee_idr" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "voa_orders" ADD COLUMN "pickup_transport_idr" numeric(14, 2);