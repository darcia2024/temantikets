import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, schema } from "@/db";
import {
  ALBUM,
  checkInPoints,
  dayNo,
  markGuess,
  QUESTIONS,
  QUIZ_SIZE,
  quizFor,
  streakOf,
  VOCAB,
  weekStart,
  wordFor,
  WORDS,
} from "@/lib/game-data";
import { checkIn, myGames, playTurn, weekBoard } from "@/lib/games";
import { photos } from "@/lib/photos";
import { getSettings, saveSettings } from "@/lib/settings";

describe("game rules", () => {
  it("counts days in a row and keeps yesterday's streak open", () => {
    expect(streakOf(["2026-12-13", "2026-12-14", "2026-12-15"], "2026-12-15")).toBe(3);
    expect(streakOf(["2026-12-13", "2026-12-14"], "2026-12-15")).toBe(2);
    expect(streakOf(["2026-12-12", "2026-12-13"], "2026-12-15")).toBe(0);
    expect(streakOf(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
    expect([1, 6, 7, 8, 14].map(checkInPoints)).toEqual([1, 1, 3, 1, 3]);
  });

  it("starts the week on Monday", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(weekStart("2026-12-15")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
  });

  it("marks a guess, counting doubled letters once each", () => {
    expect(markGuess("KOPER", "KOPER")).toEqual(Array(5).fill("pas"));
    expect(markGuess("AABBB", "CAXXA")).toEqual(["ada", "pas", "tidak", "tidak", "tidak"]);
    expect(markGuess("AAABB", "CAXXX")).toEqual(["tidak", "pas", "tidak", "tidak", "tidak"]);
  });

  it("has clean words, questions, vocabulary and photos", () => {
    expect(WORDS.filter((w) => !/^[A-Z]{5}$/.test(w))).toEqual([]);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(new Set(QUESTIONS.map((q) => q.q)).size).toBe(QUESTIONS.length);
    expect(new Set(VOCAB.map((v) => v.say)).size).toBe(VOCAB.length);
    // Two words with the same meaning would make a right pair look wrong.
    expect(new Set(VOCAB.map((v) => v.id)).size).toBe(VOCAB.length);
    expect(ALBUM.every((a) => photos[a.photo])).toBe(true);
  });

  it("gives five different questions a day, the same all day, none twice within a round", () => {
    const day = dayNo("2026-12-15");
    expect(quizFor(7, day)).toEqual(quizFor(7, day));
    for (let d = day; d < day + 60; d++) {
      const quiz = quizFor(7, d);
      expect(new Set(quiz.map((q) => q.q)).size).toBe(QUIZ_SIZE);
      for (const q of quiz) {
        expect(new Set(q.options).size).toBe(4);
        expect(q.options[q.answer]).toBeTruthy();
      }
    }
    expect(wordFor(day)).not.toBe(wordFor(day + 1));
  });
});

describe("points from games", () => {
  let a: number;
  let b: number;
  beforeAll(async () => {
    const db = await getDb();
    const rows = await db
      .insert(schema.customers)
      .values([
        { name: "Aisyah Rahma", wa: "6280000000101" },
        { name: "Budi Santoso", wa: "6280000000102" },
      ])
      .returning({ id: schema.customers.id });
    [a, b] = rows.map((r) => r.id);
  });
  const ledger = async (id: number) =>
    (await getDb()).select().from(schema.pointLedger).where(eq(schema.pointLedger.customerId, id));

  it("pays a game once a day and keeps the best score", async () => {
    const first = await playTurn(a, "terbang", () => ({ score: 1500, reward: 1 }));
    expect(first).toMatchObject({ won: 1, today: 1, best: 1500 });
    const second = await playTurn(a, "terbang", () => ({ score: 900, reward: 1 }));
    expect(second).toMatchObject({ won: 0, today: 1, best: 1500 });
  });

  it("checks in once a day", async () => {
    expect((await checkIn(a)).won).toBe(1);
    expect((await checkIn(a)).won).toBe(0);
  });

  it("stops at the day's limit, also with taps at the same time", async () => {
    const { games } = await getSettings();
    await Promise.all(
      (["kuis", "kata", "koper", "memori", "kosakata"] as const).map((g) =>
        playTurn(a, g, () => ({ score: 10, reward: 2 })),
      ),
    );
    const mine = await myGames(a);
    expect(mine.points).toBe(games.dailyMax);
    const rows = await ledger(a);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "main", points: games.dailyMax });
  });

  it("gives no points when the limit is zero or the games are closed", async () => {
    const { games } = await getSettings();
    await saveSettings({ games: { ...games, dailyMax: 0 } });
    expect((await playTurn(b, "koper", () => ({ score: 12, reward: 1 }))).won).toBe(0);
    await saveSettings({ games: { enabled: false, dailyMax: 5 } });
    expect((await playTurn(b, "memori", () => ({ score: 90, reward: 1 }))).won).toBe(0);
    await saveSettings({ games });
    expect(await ledger(b)).toEqual([]);
  });

  it("shows first names only on the weekly board", async () => {
    const board = await weekBoard("koper", b);
    expect(board).toEqual([
      { name: "Budi", best: 12, me: true },
      { name: "Aisyah", best: 10, me: false },
    ]);
  });
});