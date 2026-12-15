import { and, desc, eq, gte, max, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { GameId } from "@/db/schema";
import { checkInPoints, streakOf, weekStart } from "./game-data";
import { getSettings } from "./settings";
import { todayWib } from "./time";

export type Play = typeof schema.gamePlays.$inferSelect;
export type PlayResult = {
  /** Points given just now. */
  won: number;
  /** Points won with all games today, and the most a day can give. */
  today: number;
  max: number;
  best: number;
};

type Turn = {
  score: number;
  /** Points this result is worth. Given once per game per day. */
  reward: number;
  state?: string[];
};

/**
 * One finished turn of a game. Everything that earns points goes through here: the customer's
 * row is locked, so taps from two phones cannot pay twice or go past the day's limit.
 * `turn` gets today's row as it is now and returns null when there is nothing to save.
 */
export async function playTurn(
  customerId: number,
  game: GameId,
  turn: (before: Play | undefined) => Turn | null,
): Promise<PlayResult> {
  const { games } = await getSettings();
  const limit = games.enabled ? games.dailyMax : 0;
  const day = todayWib();
  const db = await getDb();
  const p = schema.gamePlays;
  return db.transaction(async (tx) => {
    await tx
      .select({ id: schema.customers.id })
      .from(schema.customers)
      .where(eq(schema.customers.id, customerId))
      .for("update");
    const rows = await tx
      .select()
      .from(p)
      .where(and(eq(p.customerId, customerId), eq(p.playedOn, day)));
    const before = rows.find((r) => r.game === game);
    const today = rows.reduce((s, r) => s + r.points, 0);
    const t = turn(before);
    if (!t) return { won: 0, today, max: limit, best: before?.best ?? 0 };

    const won = before?.points ? 0 : Math.max(0, Math.min(t.reward, limit - today));
    const best = Math.max(before?.best ?? 0, t.score);
    const values = {
      best,
      plays: (before?.plays ?? 0) + 1,
      points: (before?.points ?? 0) + won,
      state: t.state ?? before?.state ?? null,
      updatedAt: new Date(),
    };
    await tx
      .insert(p)
      .values({ customerId, game, playedOn: day, ...values })
      .onConflictDoUpdate({ target: [p.customerId, p.game, p.playedOn], set: values });
    if (won > 0) {
      const l = schema.pointLedger;
      // One line a day in the points history, whatever was played.
      await tx
        .insert(l)
        .values({ customerId, kind: "main", points: won, playDay: day, note: "Main di akun" })
        .onConflictDoUpdate({
          target: [l.customerId, l.playDay],
          targetWhere: sql`kind = 'main'`,
          set: { points: sql`${l.points} + ${won}` },
        });
    }
    return { won, today: today + won, max: limit, best };
  });
}

export async function checkIn(customerId: number): Promise<PlayResult & { streak: number }> {
  const days = await checkInDays(customerId);
  const today = todayWib();
  const streak = streakOf([...days, today], today);
  const result = await playTurn(customerId, "absen", (before) =>
    before ? null : { score: streak, reward: checkInPoints(streak) },
  );
  return { ...result, streak };
}

export async function checkInDays(customerId: number): Promise<string[]> {
  const db = await getDb();
  const p = schema.gamePlays;
  const rows = await db
    .select({ day: p.playedOn })
    .from(p)
    .where(and(eq(p.customerId, customerId), eq(p.game, "absen")));
  return rows.map((r) => r.day);
}

/** Today's rows and the best score ever per game. */
export async function myGames(customerId: number) {
  const db = await getDb();
  const p = schema.gamePlays;
  const [today, best] = await Promise.all([
    db
      .select()
      .from(p)
      .where(and(eq(p.customerId, customerId), eq(p.playedOn, todayWib()))),
    db
      .select({ game: p.game, best: max(p.best) })
      .from(p)
      .where(eq(p.customerId, customerId))
      .groupBy(p.game),
  ]);
  return {
    today: new Map(today.map((r) => [r.game, r])),
    points: today.reduce((s, r) => s + r.points, 0),
    best: new Map(best.map((r) => [r.game, r.best ?? 0])),
  };
}

/** This week's best scores. Other customers only ever see a first name. */
export async function weekBoard(game: GameId, me: number, limit = 5) {
  const db = await getDb();
  const p = schema.gamePlays;
  const top = max(p.best);
  const rows = await db
    .select({ id: p.customerId, name: schema.customers.name, best: top })
    .from(p)
    .innerJoin(schema.customers, eq(schema.customers.id, p.customerId))
    .where(and(eq(p.game, game), gte(p.playedOn, weekStart(todayWib()))))
    .groupBy(p.customerId, schema.customers.name)
    .having(sql`max(${p.best}) > 0`)
    .orderBy(desc(top), p.customerId)
    .limit(limit);
  return rows.map((r) => ({ name: r.name.trim().split(/\s+/)[0], best: r.best ?? 0, me: r.id === me }));
}

/** For the owner: how much the games are used and what they cost. */
export async function gameUse(from: string) {
  const db = await getDb();
  const p = schema.gamePlays;
  const [row] = await db
    .select({
      players: sql<number>`count(distinct ${p.customerId})::int`,
      points: sql<number>`coalesce(sum(${p.points}), 0)::int`,
    })
    .from(p)
    .where(gte(p.playedOn, from));
  return row;
}