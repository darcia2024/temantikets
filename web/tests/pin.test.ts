import { describe, expect, it } from "vitest";
import { memberNumber, pinProblem } from "@/lib/member";

describe("PIN member", () => {
  it("menerima 6 angka yang tidak mudah ditebak", () => {
    expect(pinProblem("274913")).toBeNull();
    expect(pinProblem("050291")).toBeNull();
  });
  it("menolak panjang salah, huruf, angka kembar, dan urutan", () => {
    expect(pinProblem("12345")).toMatch(/6 angka/);
    expect(pinProblem("12a456")).toMatch(/6 angka/);
    for (const p of ["111111", "000000", "123456", "234567", "987654", "654321"]) expect(pinProblem(p)).toMatch(/mudah/);
  });
  it("no. member dari id customer", () => {
    expect(memberNumber(3)).toBe("TT-00003");
    expect(memberNumber(166)).toBe("TT-00166");
  });
});