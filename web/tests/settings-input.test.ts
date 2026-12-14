import { describe, expect, it } from "vitest";
import { DEFAULT_BUSINESS, fillRules, otbTime, studentVisaTime } from "@/lib/business";
import { DEFAULT_SETTINGS, voaTierFor } from "@/lib/settings";
import { siteDescription } from "@/lib/site";
import { buildTiers } from "@/lib/tariff";
import { isVisaSubmissionTimely } from "@/lib/visa-policy";

const row = (minPax: string | null, rate: string | null, label: string | null = null) => ({ minPax, rate, label });

describe("VOA tariff typed in by the owner", () => {
  it("sorts the tiers and lets each run until the next", () => {
    const tiers = buildTiers([row("5", "210"), row("1", "290", "Sendiri"), row(null, null), row("2", "240,5")]);
    expect(tiers).toEqual([
      { label: "Sendiri", minPax: 1, maxPax: 1, rateUsd: 290 },
      { label: "2-4 orang", minPax: 2, maxPax: 4, rateUsd: 240.5 },
      { label: "5 orang atau lebih", minPax: 5, maxPax: null, rateUsd: 210 },
    ]);
    for (const pax of [1, 2, 4, 5, 60]) expect(voaTierFor(tiers, pax)).toBeDefined();
  });
  it("keeps an empty price as negotiable", () => {
    expect(buildTiers([row("1", null)])[0].rateUsd).toBeNull();
  });
  it("refuses tables that leave someone without a price", () => {
    expect(() => buildTiers([])).toThrow(/minimal satu/);
    expect(() => buildTiers([row("2", "230")])).toThrow(/1 orang/);
    expect(() => buildTiers([row("1", "280"), row("1", "230")])).toThrow(/dua tarif/);
    expect(() => buildTiers([row("1", "0")])).toThrow(/lebih dari 0/);
    expect(() => buildTiers([row(null, "230")])).toThrow(/mulai berapa/);
  });
});

describe("rules typed in by the owner", () => {
  const b = { ...DEFAULT_BUSINESS, noticeDays: 7, otbMinDays: 5, otbMaxDays: 5, studentDays: 10 };
  it("fills them into texts", () => {
    expect(fillRules("{batas}, {otb}, {visa}", b)).toBe("H-7, 5 hari kerja, kurang lebih 10 hari");
    expect(otbTime(DEFAULT_BUSINESS)).toBe("3-4 hari kerja");
    expect(studentVisaTime(DEFAULT_BUSINESS)).toBe("kurang lebih 1 minggu");
  });
  it("moves the submission deadline", () => {
    const now = new Date("2027-01-10T10:00:00Z");
    const arrival = new Date("2027-01-16T10:00:00Z");
    expect(isVisaSubmissionTimely(arrival, now, 5)).toBe(true);
    expect(isVisaSubmissionTimely(arrival, now, 7)).toBe(false);
  });
  it("writes the prices into the Google description", () => {
    expect(siteDescription(DEFAULT_SETTINGS)).toContain("1 orang US$280, mulai 2 orang US$230/orang");
  });
});
