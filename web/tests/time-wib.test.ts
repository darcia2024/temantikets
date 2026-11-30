import { describe, expect, it } from "vitest";
import { todayWib, wibMonthStart, wibYearMonth } from "@/lib/time";

describe("Jakarta calendar helpers", () => {
  // 30 Nov 23:30 UTC is already 1 Dec 06:30 in Jakarta.
  const lateNovUtc = new Date("2026-11-30T23:30:00Z");

  it("uses the Jakarta date, not the UTC one", () => {
    expect(todayWib(lateNovUtc)).toBe("2026-12-01");
    expect(wibYearMonth(lateNovUtc)).toEqual({ y: 2026, m: 11 });
  });

  it("starts a month at 00:00 WIB and handles month overflow", () => {
    expect(wibMonthStart(2026, 11).toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(wibMonthStart(2026, 11 - 5).toISOString()).toBe("2026-06-30T17:00:00.000Z");
    expect(wibMonthStart(2026, 12).toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });
});
