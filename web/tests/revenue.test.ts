import { describe, expect, it } from "vitest";
import type { OrderLine } from "@/lib/ledger";
import { changePct, revenueSeries, weekStart } from "@/lib/revenue";

const rates = { USD: 18_000, EGP: 350 };
// Thursday 17 Dec 2026, 10:00 WIB
const now = new Date("2026-12-17T03:00:00Z");

const line = (createdAt: string, totalIdr: number, sale = true) =>
  ({ createdAt: new Date(createdAt), totalIdr, sale }) as OrderLine;

describe("naik turun pendapatan", () => {
  it("minggu mulai Senin", () => {
    expect(weekStart("2026-12-17")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
  });

  it("menghitung per hari menurut jam Jakarta, order batal tidak dihitung", () => {
    const s = revenueSeries(
      [
        line("2026-12-16T18:00:00Z", 1_000_000), // 17 Des 01:00 WIB
        line("2026-12-16T03:00:00Z", 500_000),
        line("2026-12-16T04:00:00Z", 900_000, false),
      ],
      [],
      rates,
      now,
    );
    const days = s.hari.penjualan;
    expect(days).toHaveLength(30);
    expect(days.at(-1)).toMatchObject({ key: "2026-12-17", value: 1_000_000, current: true });
    expect(days.at(-2)).toMatchObject({ key: "2026-12-16", value: 500_000, current: false });
  });

  it("uang masuk dikurangi refund, poin bukan uang, dollar dirupiahkan", () => {
    const s = revenueSeries(
      [],
      [
        { receivedAt: new Date("2026-12-02T03:00:00Z"), kind: "penuh", method: "transfer", currency: "IDR", amount: 2_000_000 },
        { receivedAt: new Date("2026-12-03T03:00:00Z"), kind: "dp", method: "transfer", currency: "USD", amount: 100 },
        { receivedAt: new Date("2026-12-04T03:00:00Z"), kind: "refund", method: "transfer", currency: "IDR", amount: 500_000 },
        { receivedAt: new Date("2026-12-05T03:00:00Z"), kind: "penuh", method: "poin", currency: "IDR", amount: 50_000 },
      ],
      rates,
      now,
    );
    expect(s.bulan.uang.at(-1)).toMatchObject({ key: "2026-12-01", value: 3_300_000 });
    expect(s.bulan.uang).toHaveLength(12);
    expect(s.bulan.uang[0].key).toBe("2026-01-01");
  });

  it("perubahan persen", () => {
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(50, 100)).toBe(-50);
    expect(changePct(0, 0)).toBe(0);
    expect(changePct(10, 0)).toBeNull();
  });
});
