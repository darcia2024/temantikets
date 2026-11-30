CREATE TABLE "agent_missions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "agent_missions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"title" text NOT NULL,
	"description" text,
	"points" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"ends_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_missions_points_check" CHECK (points > 0)
);
--> statement-breakpoint
ALTER TABLE "point_ledger" DROP CONSTRAINT "point_ledger_kind_check";--> statement-breakpoint
ALTER TABLE "point_ledger" ADD COLUMN "mission_id" bigint;--> statement-breakpoint
CREATE INDEX "agent_missions_active_idx" ON "agent_missions" USING btree ("active");--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_mission_id_agent_missions_id_fk" FOREIGN KEY ("mission_id") REFERENCES "public"."agent_missions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "point_ledger_mission_key" ON "point_ledger" USING btree ("mission_id","customer_id") WHERE kind = 'misi';--> statement-breakpoint
CREATE INDEX "point_ledger_mission_id_idx" ON "point_ledger" USING btree ("mission_id");--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_kind_check" CHECK (kind in ('belanja', 'referral', 'tukar', 'koreksi', 'batal', 'misi'));--> statement-breakpoint
-- Same as earlier migrations: keep new tables closed to any public data API.
ALTER TABLE "agent_missions" ENABLE ROW LEVEL SECURITY;
