import { describe, expect, it } from "vitest";
import { isVoaAirline } from "@/lib/status";

describe("isVoaAirline", () => {
  it("accepts only Etihad, Emirates, EgyptAir and flyadeal, any case", () => {
    for (const a of ["Etihad", "emirates", " EgyptAir ", "FLYADEAL"])
      expect(isVoaAirline(a)).toBe(true);
    for (const a of ["Saudia", "Qatar Airways", "Turkish Airlines", "", null])
      expect(isVoaAirline(a)).toBe(false);
  });
});
