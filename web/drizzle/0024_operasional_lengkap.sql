ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_kind_check";--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ADD COLUMN "ledger_id" bigint;--> statement-breakpoint
ALTER TABLE "student_visas" ADD COLUMN "cost_idr" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "supplier_ledger" ADD COLUMN "voa_id" bigint;--> statement-breakpoint
ALTER TABLE "voa_orders" ADD COLUMN "partner_id" bigint;--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ADD CONSTRAINT "agent_mission_checks_ledger_id_agent_ledger_id_fk" FOREIGN KEY ("ledger_id") REFERENCES "public"."agent_ledger"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_ledger" ADD CONSTRAINT "supplier_ledger_voa_id_voa_orders_id_fk" FOREIGN KEY ("voa_id") REFERENCES "public"."voa_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voa_orders" ADD CONSTRAINT "voa_orders_partner_id_suppliers_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_ledger_voa_id_idx" ON "supplier_ledger" USING btree ("voa_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_ledger_voa_charge_key" ON "supplier_ledger" USING btree ("voa_id") WHERE kind = 'potong' and voa_id is not null;--> statement-breakpoint
CREATE INDEX "voa_orders_partner_id_idx" ON "voa_orders" USING btree ("partner_id");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_kind_check" CHECK (kind in ('konsolidator', 'agen', 'maskapai', 'partner', 'lainnya'));--> statement-breakpoint
-- Link pickups recorded by hand to the fee paid with them, pairing by agent and day.
WITH c AS (
  SELECT id, agent_id, day::text AS d, row_number() OVER (PARTITION BY agent_id, day ORDER BY id) AS rn
  FROM agent_mission_checks WHERE service = 'jemput' AND voa_id IS NULL
), l AS (
  SELECT id, agent_id, substring(note FROM 'Jemput tamu (\d{4}-\d{2}-\d{2})') AS d,
    row_number() OVER (PARTITION BY agent_id, substring(note FROM 'Jemput tamu (\d{4}-\d{2}-\d{2})') ORDER BY id) AS rn
  FROM agent_ledger WHERE kind = 'jemput' AND voa_id IS NULL
)
UPDATE agent_mission_checks m SET ledger_id = l.id
FROM c JOIN l ON l.agent_id = c.agent_id AND l.d = c.d AND l.rn = c.rn
WHERE m.id = c.id;
