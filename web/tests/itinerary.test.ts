import { describe, expect, it } from "vitest";
import { fmtDuration, fmtLocal, parseSegments, segmentInstant } from "@/lib/itinerary";

const form = (rows: Record<string, string>[]) => {
  const fd = new FormData();
  rows.forEach((r, i) => Object.entries(r).forEach(([k, v]) => fd.set(`seg${i}_${k}`, v)));
  return fd;
};

describe("itinerary", () => {
  it("reads flight legs, skips empty rows and normalises codes", () => {
    const segs = parseSegments(
      form([
        { flightNo: "sv 817", from: "cgk", to: "jed", depart: "2027-01-15T00:30", arrive: "2027-01-15T06:05" },
        { flightNo: "", from: "", to: "", depart: "", arrive: "" },
        { flightNo: "SV 309", from: "JED", to: "CAI", depart: "2027-01-15T09:10", arrive: "2027-01-15T11:15" },
      ]),
    );
    expect(segs).toHaveLength(2);
    expect(segs[0]).toMatchObject({ flightNo: "SV 817", from: "CGK", to: "JED" });
  });

  it("works out durations across time zones", () => {
    // 00:30 WIB (17:30 UTC) to 06:05 Riyadh (03:05 UTC) = 9h 35m.
    expect(fmtDuration(segmentInstant("CGK", "2027-01-15T00:30"), segmentInstant("JED", "2027-01-15T06:05"))).toBe("9j 35m");
    // Layover in Jeddah 06:05 → 09:10 = 3h 5m.
    expect(fmtDuration(segmentInstant("JED", "2027-01-15T06:05"), segmentInstant("JED", "2027-01-15T09:10"))).toBe("3j 5m");
    // Unknown airport: no made-up number.
    expect(fmtDuration(segmentInstant("XXX", "2027-01-15T06:05"), segmentInstant("JED", "2027-01-15T09:10"))).toBeNull();
    expect(fmtLocal("2027-01-15T06:05").time).toBe("06.05");
  });

  it("rejects incomplete or impossible legs with a clear message", () => {
    expect(() => parseSegments(form([{ flightNo: "SV 817", from: "CGK", to: "JE", depart: "2027-01-15T00:30", arrive: "2027-01-15T06:05" }]))).toThrow(/3 huruf/);
    expect(() => parseSegments(form([{ flightNo: "SV 817", from: "CGK", to: "JED", depart: "2027-01-15T00:30", arrive: "" }]))).toThrow(/jam/);
    expect(() => parseSegments(form([{ flightNo: "SV 817", from: "CGK", to: "JED", depart: "2027-01-15T10:30", arrive: "2027-01-15T06:05" }]))).toThrow(/setelah/);
  });
});
