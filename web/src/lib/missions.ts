import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema, type Db } from "@/db";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Give an agent the points for a mission. Safe to tap twice: the unique index on
 * (mission, agent) keeps it to one reward. Returns true when points were added now.
 */
export async function awardMission(
  tx: Tx | Db,
  missionId: number,
  agentId: number,
): Promise<boolean> {
  const m = await tx.query.agentMissions.findFirst({
    where: eq(schema.agentMissions.id, missionId),
  });
  if (!m) return false;
  const rows = await tx
    .insert(schema.pointLedger)
    .values({
      customerId: agentId,
      kind: "misi",
      points: m.points,
      missionId: m.id,
      note: `Misi: ${m.title}`,
    })
    .onConflictDoNothing()
    .returning({ id: schema.pointLedger.id });
  return rows.length > 0;
}

/** Missions that are on, newest first, with which agents already got the reward. */
export async function missionBoard(opts: { includeInactive?: boolean } = {}) {
  const db = await getDb();
  const missions = await db
    .select()
    .from(schema.agentMissions)
    .where(
      opts.includeInactive ? undefined : eq(schema.agentMissions.active, true),
    )
    .orderBy(
      desc(schema.agentMissions.active),
      desc(schema.agentMissions.createdAt),
    );
  const ids = missions.map((m) => m.id);
  const done = ids.length
    ? await db
        .select({
          missionId: schema.pointLedger.missionId,
          customerId: schema.pointLedger.customerId,
          at: schema.pointLedger.createdAt,
        })
        .from(schema.pointLedger)
        .where(
          and(
            eq(schema.pointLedger.kind, "misi"),
            isNotNull(schema.pointLedger.missionId),
            inArray(schema.pointLedger.missionId, ids),
          ),
        )
    : [];
  const doneBy = new Map<number, Map<number, Date>>();
  for (const d of done) {
    const m = doneBy.get(d.missionId!) ?? new Map<number, Date>();
    m.set(d.customerId, d.at);
    doneBy.set(d.missionId!, m);
  }
  return missions.map((m) => ({
    ...m,
    doneBy: doneBy.get(m.id) ?? new Map<number, Date>(),
  }));
}

/** True when the mission's end date has passed (date string in Jakarta time). */
export function missionExpired(
  endsOn: string | null,
  now = new Date(),
): boolean {
  if (!endsOn) return false;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(now);
  return endsOn < today;
}
