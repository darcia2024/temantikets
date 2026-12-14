import { describe, expect, it } from "vitest";
import { earliestVisaArrival, isVisaSubmissionTimely, visaSubmissionDeadline } from "@/lib/visa-policy";

describe("Visa on Arrival H-5 submission policy on the Cairo calendar", () => {
  it("accepts H-5 inclusively and rejects H-4", () => {
    const submitted = new Date("2027-01-10T21:59:00Z");
    expect(earliestVisaArrival(submitted)).toBe("2027-01-15");
    expect(isVisaSubmissionTimely(new Date("2027-01-14T22:00:00Z"), submitted)).toBe(true);
    expect(isVisaSubmissionTimely(new Date("2027-01-14T21:59:00Z"), submitted)).toBe(false);
  });
  it("uses Cairo's day even when UTC is on the previous date", () => {
    expect(earliestVisaArrival(new Date("2027-01-10T22:00:00Z"))).toBe("2027-01-16");
  });
  it("counts calendar days across weekends and year boundaries", () => {
    expect(earliestVisaArrival(new Date("2026-12-29T12:00:00Z"))).toBe("2027-01-03");
    expect(visaSubmissionDeadline(new Date("2027-01-03T10:00:00Z"))).toBe("2026-12-29");
  });
  it("uses Cairo summer time", () => {
    expect(earliestVisaArrival(new Date("2027-07-01T21:30:00Z"))).toBe("2027-07-07");
  });
  it("handles leap years", () => {
    expect(earliestVisaArrival(new Date("2028-02-25T12:00:00Z"))).toBe("2028-03-01");
  });
});
