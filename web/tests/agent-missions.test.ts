import { describe, expect, it } from "vitest";
import { levelInfo, levelReward } from "@/lib/agent-missions";
import { DEFAULT_AGENT_MISSIONS } from "@/lib/settings";

const rules = DEFAULT_AGENT_MISSIONS;

describe("level agen", () => {
  it("naik level tiap 150 poin", () => {
    expect(levelInfo(0, rules)).toMatchObject({ level: 0, into: 0, perLevel: 150 });
    expect(levelInfo(140, rules)).toMatchObject({ level: 0, into: 140 });
    expect(levelInfo(150, rules)).toMatchObject({ level: 1, into: 0 });
    expect(levelInfo(310, rules)).toMatchObject({ level: 2, into: 10 });
  });

  it("hadiah naik dari 50rb sampai 200rb, lalu tetap 200rb", () => {
    expect(levelReward(0, rules.levelRewardsIdr)).toBe(0);
    expect(levelReward(1, rules.levelRewardsIdr)).toBe(50_000);
    expect(levelReward(5, rules.levelRewardsIdr)).toBe(200_000);
    expect(levelReward(9, rules.levelRewardsIdr)).toBe(200_000);
    expect(levelInfo(150, rules).nextReward).toBe(75_000);
  });
});