CREATE TABLE "card_claims" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "card_claims_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"customer_id" bigint NOT NULL,
	"card" integer NOT NULL,
	"stamps" integer NOT NULL,
	"prize" text NOT NULL,
	"given_on" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_claims_numbers_check" CHECK (card >= 1 and stamps between 1 and 16)
);
--> statement-breakpoint
ALTER TABLE "card_claims" ADD CONSTRAINT "card_claims_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "card_claims_prize_key" ON "card_claims" USING btree ("customer_id","card","stamps");--> statement-breakpoint
-- Same as earlier migrations: keep new tables closed to any public data API.
ALTER TABLE "card_claims" ENABLE ROW LEVEL SECURITY;