CREATE TABLE "debt_payments" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "debt_payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"debt_id" bigint NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"paid_on" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debt_payments_amount_check" CHECK (amount > 0)
);
--> statement-breakpoint
CREATE TABLE "debts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "debts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"direction" text NOT NULL,
	"person" text NOT NULL,
	"wa" text,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"started_on" date NOT NULL,
	"due_on" date,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debts_direction_check" CHECK (direction in ('piutang', 'hutang')),
	CONSTRAINT "debts_currency_check" CHECK (currency in ('IDR', 'EGP', 'USD')),
	CONSTRAINT "debts_amount_check" CHECK (amount > 0)
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "expenses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"category" text NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"spent_on" date NOT NULL,
	"rates" jsonb,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_category_check" CHECK (category in ('iklan', 'internet', 'transport', 'gaji', 'admin_bank', 'kantor', 'lainnya')),
	CONSTRAINT "expenses_currency_check" CHECK (currency in ('IDR', 'EGP', 'USD')),
	CONSTRAINT "expenses_amount_check" CHECK (amount > 0)
);
--> statement-breakpoint
CREATE TABLE "game_plays" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "game_plays_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"customer_id" bigint NOT NULL,
	"game" text NOT NULL,
	"played_on" date NOT NULL,
	"best" integer DEFAULT 0 NOT NULL,
	"plays" integer DEFAULT 0 NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"state" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_plays_game_check" CHECK (game in ('absen', 'kuis', 'kata', 'kosakata', 'memori', 'terbang', 'koper')),
	CONSTRAINT "game_plays_numbers_check" CHECK (best >= 0 and plays >= 0 and points >= 0)
);
--> statement-breakpoint
ALTER TABLE "point_ledger" DROP CONSTRAINT "point_ledger_kind_check";--> statement-breakpoint
ALTER TABLE "point_ledger" ADD COLUMN "play_day" date;--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_debt_id_debts_id_fk" FOREIGN KEY ("debt_id") REFERENCES "public"."debts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_plays" ADD CONSTRAINT "game_plays_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "debt_payments_debt_id_idx" ON "debt_payments" USING btree ("debt_id");--> statement-breakpoint
CREATE INDEX "debts_due_on_idx" ON "debts" USING btree ("due_on");--> statement-breakpoint
CREATE INDEX "expenses_spent_on_idx" ON "expenses" USING btree ("spent_on");--> statement-breakpoint
CREATE UNIQUE INDEX "game_plays_day_key" ON "game_plays" USING btree ("customer_id","game","played_on");--> statement-breakpoint
CREATE INDEX "game_plays_board_idx" ON "game_plays" USING btree ("game","played_on");--> statement-breakpoint
CREATE UNIQUE INDEX "point_ledger_play_day_key" ON "point_ledger" USING btree ("customer_id","play_day") WHERE kind = 'main';--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_kind_check" CHECK (kind in ('belanja', 'referral', 'tukar', 'koreksi', 'batal', 'misi', 'main'));--> statement-breakpoint
-- Same as earlier migrations: keep new tables closed to any public data API.
ALTER TABLE "debts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "debt_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "game_plays" ENABLE ROW LEVEL SECURITY;
