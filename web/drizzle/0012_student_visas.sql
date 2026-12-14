CREATE TABLE "student_visas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "student_visas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"code" text NOT NULL,
	"customer_id" bigint NOT NULL,
	"passenger_id" bigint NOT NULL,
	"status" text DEFAULT 'konfirmasi' NOT NULL,
	"price_idr" numeric(14, 2) NOT NULL,
	"docs_passport" boolean DEFAULT false NOT NULL,
	"docs_tadaruj" boolean DEFAULT false NOT NULL,
	"docs_photo" boolean DEFAULT false NOT NULL,
	"issue" text,
	"campus" text,
	"recipient_name" text,
	"recipient_wa" text,
	"shipping_address" text,
	"courier" text,
	"tracking_no" text,
	"paid_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"visa_issued_at" timestamp with time zone,
	"shipped_at" timestamp with time zone,
	"cancel_reason" text,
	"notes" text,
	"pay_token" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_visas_status_check" CHECK (status in ('konfirmasi', 'berkas', 'dibayar', 'diproses', 'visa_jadi', 'dikirim', 'selesai', 'batal')),
	CONSTRAINT "student_visas_price_check" CHECK (price_idr > 0)
);
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "files_kind_check";--> statement-breakpoint
ALTER TABLE "order_updates" DROP CONSTRAINT "order_updates_one_order_check";--> statement-breakpoint
ALTER TABLE "payment_proofs" DROP CONSTRAINT "payment_proofs_target_check";--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT "payments_target_check";--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "student_visa_id" bigint;--> statement-breakpoint
ALTER TABLE "order_updates" ADD COLUMN "student_visa_id" bigint;--> statement-breakpoint
ALTER TABLE "payment_proofs" ADD COLUMN "student_visa_id" bigint;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "student_visa_id" bigint;--> statement-breakpoint
ALTER TABLE "student_visas" ADD CONSTRAINT "student_visas_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_visas" ADD CONSTRAINT "student_visas_passenger_id_passengers_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."passengers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_visas_code_key" ON "student_visas" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "student_visas_pay_token_key" ON "student_visas" USING btree ("pay_token");--> statement-breakpoint
CREATE INDEX "student_visas_customer_id_idx" ON "student_visas" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "student_visas_passenger_id_idx" ON "student_visas" USING btree ("passenger_id");--> statement-breakpoint
CREATE INDEX "student_visas_status_idx" ON "student_visas" USING btree ("status");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_student_visa_id_student_visas_id_fk" FOREIGN KEY ("student_visa_id") REFERENCES "public"."student_visas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_updates" ADD CONSTRAINT "order_updates_student_visa_id_student_visas_id_fk" FOREIGN KEY ("student_visa_id") REFERENCES "public"."student_visas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_student_visa_id_student_visas_id_fk" FOREIGN KEY ("student_visa_id") REFERENCES "public"."student_visas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_student_visa_id_student_visas_id_fk" FOREIGN KEY ("student_visa_id") REFERENCES "public"."student_visas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_student_visa_id_idx" ON "files" USING btree ("student_visa_id");--> statement-breakpoint
CREATE INDEX "order_updates_student_visa_id_idx" ON "order_updates" USING btree ("student_visa_id","created_at");--> statement-breakpoint
CREATE INDEX "payment_proofs_student_visa_id_idx" ON "payment_proofs" USING btree ("student_visa_id");--> statement-breakpoint
CREATE INDEX "payments_student_visa_id_idx" ON "payments" USING btree ("student_visa_id");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_kind_check" CHECK (kind in ('tiket', 'otb', 'bukti', 'boarding', 'paspor', 'tadaruj', 'pasfoto', 'dokumen', 'lainnya'));--> statement-breakpoint
ALTER TABLE "order_updates" ADD CONSTRAINT "order_updates_one_order_check" CHECK (num_nonnulls(booking_id, voa_id, student_visa_id) = 1);--> statement-breakpoint
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_target_check" CHECK (num_nonnulls(booking_id, voa_id, student_visa_id) = 1);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_target_check" CHECK (num_nonnulls(booking_id, voa_id, student_visa_id) = 1);--> statement-breakpoint
-- Same as earlier migrations: keep new tables closed to any public data API.
ALTER TABLE "student_visas" ENABLE ROW LEVEL SECURITY;
