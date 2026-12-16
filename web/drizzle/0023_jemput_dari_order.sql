DROP INDEX "agent_ledger_voa_kind_key";--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ADD COLUMN "voa_id" bigint;--> statement-breakpoint
ALTER TABLE "voa_orders" ADD COLUMN "pickup_agent_id" bigint;--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ADD CONSTRAINT "agent_mission_checks_voa_id_voa_orders_id_fk" FOREIGN KEY ("voa_id") REFERENCES "public"."voa_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voa_orders" ADD CONSTRAINT "voa_orders_pickup_agent_id_customers_id_fk" FOREIGN KEY ("pickup_agent_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_mission_checks_voa_key" ON "agent_mission_checks" USING btree ("voa_id") WHERE voa_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_ledger_voa_kind_key" ON "agent_ledger" USING btree ("voa_id","kind") WHERE voa_id is not null and kind in ('komisi', 'batal', 'jemput');