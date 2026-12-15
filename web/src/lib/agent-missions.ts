import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { AGENT_MISSION_SERVICES, type AgentMissionService } from "@/db/schema";
import type { AgentMissionRules } from "./settings";
import { todayWib } from "./time";

export const MISSION_SERVICES = AGENT_MISSION_SERVICES;

export const missionLabel: Record<AgentMissionService, string> = {
  tiket: "Tiket Pesawat",
  voa: "VOA Mesir",
  student: "Visa Student Entry",
};

export type LevelInfo = {
  points: number;
  /** Levels reached so far (0 before the first) */
  level: number;
  /** Points gathered toward the next level */
  into: number;
  perLevel: number;
  /** Bonus for reaching the next level, in Rupiah */
  nextReward: number;
};

/** Bonus for reaching `level` (1-based). The last listed amount repeats. */
export function levelReward(level: number, rewards: number[]): number {
  if (level < 1 || rewards.length === 0) return 0;
  return Math.max(0, rewards[Math.min(level, rewards.length) - 1] ?? 0);
}

export function levelInfo(points: number, rules: AgentMissionRules): LevelInfo {
  const per = Math.max(1, rules.pointsPerLevel);
  const level = Math.floor(Math.max(0, points) / per);
  return { points, level, into: points - level * per, perLevel: per, nextReward: levelReward(level + 1, rules.levelRewardsIdr) };
}

/** Level points of one agent, or of many, keyed by agent id. */
export async function missionPoints(agentIds: number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if (!agentIds.length) return out;
  const db = await getDb();
  const rows = await db
    .select({ id: schema.agentMissionChecks.agentId, total: sql<string>`sum(${schema.agentMissionChecks.points})` })
    .from(schema.agentMissionChecks)
    .where(inArray(schema.agentMissionChecks.agentId, agentIds))
    .groupBy(schema.agentMissionChecks.agentId);
  for (const r of rows) out.set(r.id, Number(r.total));
  return out;
}

/** Which services an agent (or every agent) ticked on a day. */
export async function checksOn(day: string, agentId?: number) {
  const db = await getDb();
  return db
    .select()
    .from(schema.agentMissionChecks)
    .where(
      agentId
        ? and(eq(schema.agentMissionChecks.day, day), eq(schema.agentMissionChecks.agentId, agentId))
        : eq(schema.agentMissionChecks.day, day),
    );
}

export async function recentChecks(agentId: number, limit = 60) {
  const db = await getDb();
  return db
    .select()
    .from(schema.agentMissionChecks)
    .where(eq(schema.agentMissionChecks.agentId, agentId))
    .orderBy(desc(schema.agentMissionChecks.day), desc(schema.agentMissionChecks.id))
    .limit(limit);
}

/**
 * Tick today's mission for one service. Once per service per day.
 * Pays the bonus of every level reached into the commission balance, once per level.
 * Returns the levels newly reached.
 */
export async function tickMission(
  agentId: number,
  service: AgentMissionService,
  rules: AgentMissionRules,
  now = new Date(),
): Promise<{ added: boolean; newLevels: number[] }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const rows = await tx
      .insert(schema.agentMissionChecks)
      .values({ agentId, service, day: todayWib(now), points: Math.max(1, rules.pointsPerMission) })
      .onConflictDoNothing()
      .returning({ id: schema.agentMissionChecks.id });
    if (!rows.length) return { added: false, newLevels: [] };
    const [sum] = await tx
      .select({ total: sql<string>`sum(${schema.agentMissionChecks.points})` })
      .from(schema.agentMissionChecks)
      .where(eq(schema.agentMissionChecks.agentId, agentId));
    const { level } = levelInfo(Number(sum?.total ?? 0), rules);
    const newLevels: number[] = [];
    for (let l = 1; l <= level; l++) {
      const amount = levelReward(l, rules.levelRewardsIdr);
      if (amount <= 0) continue;
      const paid = await tx
        .insert(schema.agentLedger)
        .values({ agentId, kind: "level", currency: "IDR", amount, level: l, note: `Bonus naik Level ${l}` })
        .onConflictDoNothing()
        .returning({ id: schema.agentLedger.id });
      if (paid.length) newLevels.push(l);
    }
    return { added: true, newLevels };
  });
}