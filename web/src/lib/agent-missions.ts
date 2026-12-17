import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { AGENT_MISSION_SERVICES, type AgentMissionService, type AgentPointSource } from "@/db/schema";
import type { AgentMissionRules } from "./settings";
import { todayWib } from "./time";

export const MISSION_SERVICES = AGENT_MISSION_SERVICES;

export const missionLabel: Record<AgentPointSource, string> = {
  tiket: "Tiket Pesawat",
  voa: "VOA Mesir",
  student: "Visa Student Entry",
  jemput: "Jemput tamu di bandara",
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

/** Which daily missions an agent (or every agent) ticked on a day. Pickups are not missions. */
export async function checksOn(day: string, agentId?: number) {
  const db = await getDb();
  return db
    .select()
    .from(schema.agentMissionChecks)
    .where(
      and(
        eq(schema.agentMissionChecks.day, day),
        inArray(schema.agentMissionChecks.service, [...AGENT_MISSION_SERVICES]),
        agentId ? eq(schema.agentMissionChecks.agentId, agentId) : undefined,
      ),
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
    return { added: true, newLevels: await payLevels(tx, agentId, rules) };
  });
}

type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];

/** Pay the bonus of every level reached that is not paid yet. Returns the levels paid now. */
async function payLevels(tx: Tx, agentId: number, rules: AgentMissionRules): Promise<number[]> {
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
  return newLevels;
}

/**
 * Record one airport pickup by an agent: the fee into the commission balance
 * and level points, paying any level bonus reached.
 */
export async function recordPickup(
  agentId: number,
  input: { day: string; feeIdr: number; points: number; note?: string | null },
  rules: AgentMissionRules,
): Promise<{ newLevels: number[] }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const label = `Jemput tamu ${input.day}${input.note ? ` · ${input.note}` : ""}`;
    const [fee] =
      input.feeIdr > 0
        ? await tx
            .insert(schema.agentLedger)
            .values({ agentId, kind: "jemput", currency: "IDR", amount: input.feeIdr, note: label })
            .returning({ id: schema.agentLedger.id })
        : [];
    if (input.points > 0)
      await tx
        .insert(schema.agentMissionChecks)
        .values({ agentId, service: "jemput", day: input.day, points: input.points, ledgerId: fee?.id ?? null });
    return { newLevels: await payLevels(tx, agentId, rules) };
  });
}
/**
 * Bring the pickup credit of one VOA order in line with the order: the agent who picked
 * the customer up gets the team fee into their commission balance and pickup points.
 * Changing or clearing the agent moves or removes that credit. Level bonuses already paid stay.
 */
export async function syncVoaPickup(voaId: number, rules: AgentMissionRules): Promise<{ agentId: number | null; newLevels: number[] }> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [v] = await tx.select().from(schema.voaOrders).where(eq(schema.voaOrders.id, voaId));
    if (!v) return { agentId: null, newLevels: [] };
    await tx
      .delete(schema.agentLedger)
      .where(and(eq(schema.agentLedger.voaId, voaId), eq(schema.agentLedger.kind, "jemput")));
    await tx.delete(schema.agentMissionChecks).where(eq(schema.agentMissionChecks.voaId, voaId));
    const agentId = v.pickupTeam && v.status !== "batal" ? v.pickupAgentId : null;
    if (!agentId) return { agentId: null, newLevels: [] };
    const fee = v.pickupFeeIdr ?? 0;
    if (fee > 0)
      await tx
        .insert(schema.agentLedger)
        .values({ agentId, kind: "jemput", currency: "IDR", amount: fee, voaId, note: `Jemput tamu ${v.code}` });
    if (rules.pickupPoints > 0)
      await tx.insert(schema.agentMissionChecks).values({
        agentId,
        service: "jemput",
        day: todayWib(v.arrivalAt ?? new Date()),
        points: rules.pickupPoints,
        voaId,
      });
    return { agentId, newLevels: await payLevels(tx, agentId, rules) };
  });
}
/** Take back the bonus of every level the agent no longer reaches. Returns the levels taken back. */
async function dropLevels(tx: Tx, agentId: number, rules: AgentMissionRules): Promise<number[]> {
  const [sum] = await tx
    .select({ total: sql<string>`sum(${schema.agentMissionChecks.points})` })
    .from(schema.agentMissionChecks)
    .where(eq(schema.agentMissionChecks.agentId, agentId));
  const { level } = levelInfo(Number(sum?.total ?? 0), rules);
  const gone = await tx
    .delete(schema.agentLedger)
    .where(
      and(
        eq(schema.agentLedger.agentId, agentId),
        eq(schema.agentLedger.kind, "level"),
        sql`${schema.agentLedger.level} > ${level}`,
      ),
    )
    .returning({ level: schema.agentLedger.level });
  return gone.map((g) => g.level ?? 0).sort((a, b) => a - b);
}

/** Entries the owner may delete by hand. Commissions, level bonuses and order pickups follow their orders. */
export const isDeletableEntry = (e: { kind: string; voaId: number | null }) =>
  e.kind === "cair" || e.kind === "koreksi" || (e.kind === "jemput" && e.voaId == null);

/**
 * Delete a payout, correction or hand-recorded pickup fee. A pickup takes its points with it,
 * and any level bonus no longer reached is taken back.
 */
export async function deleteAgentEntry(
  agentId: number,
  ledgerId: number,
  rules: AgentMissionRules,
): Promise<{ entry: typeof schema.agentLedger.$inferSelect; droppedLevels: number[] } | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(schema.agentLedger)
      .where(and(eq(schema.agentLedger.id, ledgerId), eq(schema.agentLedger.agentId, agentId)));
    if (!entry || !isDeletableEntry(entry)) return null;
    await tx.delete(schema.agentLedger).where(eq(schema.agentLedger.id, ledgerId));
    return { entry, droppedLevels: entry.kind === "jemput" ? await dropLevels(tx, agentId, rules) : [] };
  });
}

/** Delete pickup points recorded by hand without a fee. */
export async function deletePickupPoints(
  agentId: number,
  checkId: number,
  rules: AgentMissionRules,
): Promise<{ check: typeof schema.agentMissionChecks.$inferSelect; droppedLevels: number[] } | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [check] = await tx
      .delete(schema.agentMissionChecks)
      .where(
        and(
          eq(schema.agentMissionChecks.id, checkId),
          eq(schema.agentMissionChecks.agentId, agentId),
          eq(schema.agentMissionChecks.service, "jemput"),
          sql`${schema.agentMissionChecks.voaId} is null`,
        ),
      )
      .returning();
    if (!check) return null;
    return { check, droppedLevels: await dropLevels(tx, agentId, rules) };
  });
}