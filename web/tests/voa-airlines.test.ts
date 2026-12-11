import { describe, expect, it } from "vitest";
import { isVoaAirline } from "@/lib/status";

describe("isVoaAirline", () => {
  it("accepts every named airline, including names outside the suggestions", () => {
    for (const a of ["Etihad", "emirates", " EgyptAir ", "FLYADEAL", "Saudia", "Qatar Airways", "Turkish Airlines", "Kenya Airways"])
      expect(isVoaAirline(a)).toBe(true);
    for (const a of ["", "   ", null, undefined])
      expect(isVoaAirline(a)).toBe(false);
  });
});
