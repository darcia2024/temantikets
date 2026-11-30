CREATE TABLE "order_updates" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "order_updates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"booking_id" bigint,
	"voa_id" bigint,
	"author_type" text NOT NULL,
	"agent_id" bigint,
	"message" text NOT NULL,
	"file_id" bigint,
	"status_from" text,
	"status_to" text,
	"is_public" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_updates_author_check" CHECK (author_type in ('owner', 'agent')),
	CONSTRAINT "order_updates_one_order_check" CHECK ((booking_id is null) <> (voa_id is null)),
	CONSTRAINT "order_updates_message_check" CHECK (length(message) between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "order_updates" ADD CONSTRAINT "order_updates_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_updates" ADD CONSTRAINT "order_updates_voa_id_voa_orders_id_fk" FOREIGN KEY ("voa_id") REFERENCES "public"."voa_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_updates" ADD CONSTRAINT "order_updates_agent_id_customers_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_updates" ADD CONSTRAINT "order_updates_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_updates_booking_id_idx" ON "order_updates" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE INDEX "order_updates_voa_id_idx" ON "order_updates" USING btree ("voa_id","created_at");--> statement-breakpoint
CREATE INDEX "order_updates_agent_id_idx" ON "order_updates" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "order_updates_file_id_idx" ON "order_updates" USING btree ("file_id");--> statement-breakpoint
-- Same as earlier migrations: keep new tables closed to any public data API.
ALTER TABLE "order_updates" ENABLE ROW LEVEL SECURITY;