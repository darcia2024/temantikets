CREATE TABLE "agent_mission_checks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "agent_mission_checks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"agent_id" bigint NOT NULL,
	"service" text NOT NULL,
	"day" date NOT NULL,
	"points" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_mission_checks_service_check" CHECK (service in ('tiket', 'voa', 'student')),
	CONSTRAINT "agent_mission_checks_points_check" CHECK (points > 0)
);
--> statement-breakpoint
ALTER TABLE "agent_ledger" DROP CONSTRAINT "agent_ledger_kind_check";--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "files_kind_check";--> statement-breakpoint
ALTER TABLE "agent_ledger" ADD COLUMN "level" integer;--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ADD CONSTRAINT "agent_mission_checks_agent_id_customers_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_mission_checks_key" ON "agent_mission_checks" USING btree ("agent_id","service","day");--> statement-breakpoint
CREATE INDEX "agent_mission_checks_day_idx" ON "agent_mission_checks" USING btree ("day");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_ledger_level_key" ON "agent_ledger" USING btree ("agent_id","level") WHERE kind = 'level';--> statement-breakpoint
ALTER TABLE "agent_ledger" ADD CONSTRAINT "agent_ledger_kind_check" CHECK (kind in ('komisi', 'level', 'batal', 'cair', 'koreksi'));--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_kind_check" CHECK (kind in ('tiket', 'otb', 'bukti', 'boarding', 'paspor', 'tadaruj', 'pasfoto', 'dokumen', 'lainnya', 'poster'));--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ENABLE ROW LEVEL SECURITY;
