import { describe, expect, it } from "vitest";
import { cardState, DEFAULT_CARD_REWARDS, shortPrize } from "@/lib/member-card";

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
});