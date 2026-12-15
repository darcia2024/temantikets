"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AGENT_MISSION_SERVICES, type AgentMissionService } from "@/db/schema";
import { audit } from "@/lib/action";
import { tickMission } from "@/lib/agent-missions";
import { requireMember } from "@/lib/member";
import { getSettings } from "@/lib/settings";

const back = (key: string) => `/akun/agen?tab=misi&ok=${key}#misi-harian`;

/** The agent says they shared today's poster for this service. */
export async function tickTodayMission(service: AgentMissionService) {
  const me = await requireMember();
  if (me.agentStatus !== "aktif" || !AGENT_MISSION_SERVICES.includes(service)) redirect("/akun/agen");
  const rules = (await getSettings()).agentMissions;
  if (!rules.enabled) redirect(back("misi_off"));
  const { added, newLevels } = await tickMission(me.id, service, rules);
  if (added) await audit("agent_mission_check", me.id, service, null, { newLevels }, "member");
  revalidatePath("/akun/agen");
  redirect(back(!added ? "misi_sudah" : newLevels.length ? "misi_level" : "misi_ok"));
}