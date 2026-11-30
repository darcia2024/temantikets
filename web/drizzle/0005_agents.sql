CREATE TABLE "agent_ledger" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "agent_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"agent_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"currency" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"booking_id" bigint,
	"voa_id" bigint,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_ledger_kind_check" CHECK (kind in ('komisi', 'batal', 'cair', 'koreksi')),
	CONSTRAINT "agent_ledger_currency_check" CHECK (currency in ('IDR', 'USD')),
	CONSTRAINT "agent_ledger_amount_check" CHECK (amount <> 0)
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "trip_type" text DEFAULT 'oneway' NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "agent_status" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "agent_bank" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "agent_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agent_ledger" ADD CONSTRAINT "agent_ledger_agent_id_customers_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_ledger" ADD CONSTRAINT "agent_ledger_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_ledger" ADD CONSTRAINT "agent_ledger_voa_id_voa_orders_id_fk" FOREIGN KEY ("voa_id") REFERENCES "public"."voa_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_ledger_agent_id_idx" ON "agent_ledger" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "agent_ledger_booking_id_idx" ON "agent_ledger" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "agent_ledger_voa_id_idx" ON "agent_ledger" USING btree ("voa_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_ledger_booking_kind_key" ON "agent_ledger" USING btree ("booking_id","kind") WHERE booking_id is not null and kind in ('komisi', 'batal');--> statement-breakpoint
CREATE UNIQUE INDEX "agent_ledger_voa_kind_key" ON "agent_ledger" USING btree ("voa_id","kind") WHERE voa_id is not null and kind in ('komisi', 'batal');--> statement-breakpoint
CREATE INDEX "customers_agent_status_idx" ON "customers" USING btree ("agent_status");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_trip_type_check" CHECK (trip_type in ('oneway', 'return'));--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_agent_status_check" CHECK (agent_status is null or agent_status in ('menunggu', 'aktif', 'nonaktif'));--> statement-breakpoint
-- Same as 0001/0003/0004: keep new tables closed to any public data API.
ALTER TABLE "agent_ledger" ENABLE ROW LEVEL SECURITY;