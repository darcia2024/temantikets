import { describe, expect, it } from "vitest";
import { cardState, DEFAULT_CARD_REWARDS, prizeList, shortPrize } from "@/lib/member-card";

describe("member card", () => {
  it("fills one card of 16, then starts the next", () => {
    expect(cardState(0, DEFAULT_CARD_REWARDS)).toMatchObject({ card: 1, inCard: 0 });
    expect(cardState(5, DEFAULT_CARD_REWARDS).rewards.map((r) => [r.reached, r.left])).toEqual([
      [true, 0],
      [false, 3],
      [false, 11],
    ]);
    // A full card stays full until the next stamp.
    const full = cardState(16, DEFAULT_CARD_REWARDS);
    expect(full).toMatchObject({ card: 1, inCard: 16 });
    expect(full.rewards.every((r) => r.reached)).toBe(true);
    expect(cardState(17, DEFAULT_CARD_REWARDS)).toMatchObject({ card: 2, inCard: 1 });
    expect(cardState(32, DEFAULT_CARD_REWARDS)).toMatchObject({ card: 2, inCard: 16 });
  });

  it("puts a short prize in the box", () => {
    expect(DEFAULT_CARD_REWARDS.map((r) => shortPrize(r.prize))).toEqual(["50rb", "100rb", "200rb"]);
    expect(shortPrize("Voucher Rp 1.000.000")).toBe("1jt");
    expect(shortPrize("Kaos Temantiket")).toBeNull();
  });

  it("lists prizes per card with what was handed over", () => {
    const given = { id: 1, card: 1, stamps: 4, prize: "Voucher lama", givenOn: "2026-12-01" };
    const rows = prizeList(18, DEFAULT_CARD_REWARDS, [given]);
    // Card 1 is full, card 2 has 2 stamps.
    expect(rows.map((r) => [r.card, r.stamps, r.reached, r.claim?.id ?? null])).toEqual([
      [1, 4, true, 1],
      [1, 8, true, null],
      [1, 16, true, null],
      [2, 4, false, null],
      [2, 8, false, null],
      [2, 16, false, null],
    ]);
    // A prize keeps the name it was given under.
    expect(rows[0].prize).toBe("Voucher lama");
    expect(rows[3].left).toBe(2);
    // A claim for a prize no longer in the settings still shows.
    expect(prizeList(2, [], [given])).toHaveLength(1);
  });
});