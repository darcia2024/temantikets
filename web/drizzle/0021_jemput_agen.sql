ALTER TABLE "agent_ledger" DROP CONSTRAINT "agent_ledger_kind_check";--> statement-breakpoint
ALTER TABLE "agent_mission_checks" DROP CONSTRAINT "agent_mission_checks_service_check";--> statement-breakpoint
DROP INDEX "agent_mission_checks_key";--> statement-breakpoint
CREATE UNIQUE INDEX "agent_mission_checks_key" ON "agent_mission_checks" USING btree ("agent_id","service","day") WHERE service <> 'jemput';--> statement-breakpoint
ALTER TABLE "agent_ledger" ADD CONSTRAINT "agent_ledger_kind_check" CHECK (kind in ('komisi', 'level', 'batal', 'cair', 'koreksi', 'jemput'));--> statement-breakpoint
ALTER TABLE "agent_mission_checks" ADD CONSTRAINT "agent_mission_checks_service_check" CHECK (service in ('tiket', 'voa', 'student', 'jemput'));