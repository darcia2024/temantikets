import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const { codePrefix, nextCode, ORDER_CODE } = await import("@/lib/codes");

describe("order codes", () => {
  it("use the kind, month name and year in Jakarta time", () => {
    // 30 Nov 2026 20:00 UTC is already 1 Dec in Jakarta.
    expect(codePrefix("TIKET", new Date("2026-11-30T20:00:00Z"))).toBe(
      "TIKET-DES26",
    );
    expect(codePrefix("VOA", new Date("2027-05-10T03:00:00Z"))).toBe(
      "VOA-MEI27",
    );
    expect(codePrefix("REQ", new Date("2027-08-01T03:00:00Z"))).toBe(
      "REQ-AGU27",
    );
  });

  it("count up per month and never repeat, even when two orders are made at once", async () => {
    const db = await getDb();
    const when = new Date("2026-12-05T05:00:00Z");
    const [c] = await db
      .insert(schema.customers)
      .values({ name: "Kode Tes", wa: "6281200008001" })
      .returning();
    const make = () =>
      db.transaction(async (tx) => {
        const code = await nextCode(tx, "TIKET", when);
        await tx
          .insert(schema.bookings)
          .values({ code, customerId: c.id, route: "CGK-CAI" });
        return code;
      });
    const ending = "-[A-HJKMNP-Z2-9]{4}$";
    expect(await make()).toMatch(new RegExp(`^TIKET-DES26-001${ending}`));
    const both = (await Promise.all([make(), make()])).sort();
    expect(both[0]).toMatch(new RegExp(`^TIKET-DES26-002${ending}`));
    expect(both[1]).toMatch(new RegExp(`^TIKET-DES26-003${ending}`));
    // Orders made before the random ending existed still count.
    await db
      .insert(schema.bookings)
      .values({ code: "TIKET-DES26-010", customerId: c.id, route: "CGK-CAI" });
    expect(await make()).toMatch(new RegExp(`^TIKET-DES26-011${ending}`));
    // A new month starts again at 001; VOA has its own counter. Requests are not public: no ending.
    expect(
      await nextCode(db, "TIKET", new Date("2027-01-05T05:00:00Z")),
    ).toMatch(new RegExp(`^TIKET-JAN27-001${ending}`));
    const voa = await nextCode(db, "VOA", when);
    expect(voa).toMatch(new RegExp(`^VOA-DES26-001${ending}`));
    expect(ORDER_CODE.voa.test(voa)).toBe(true);
    expect(await nextCode(db, "REQ", when)).toBe("REQ-DES26-001");
  });

  it("count 'this month' in Jakarta time for reports", async () => {
    const { monthRange } = await import("@/lib/reports");
    // 30 Nov 19:30 UTC is already 1 Dec 02:30 in Jakarta.
    expect(monthRange(undefined, new Date("2026-11-30T19:30:00Z")).ym).toBe(
      "2026-12",
    );
    expect(monthRange(undefined, new Date("2026-11-30T16:00:00Z")).ym).toBe(
      "2026-11",
    );
  });

  it("recognise new and old formats", () => {
    for (const ok of [
      "TIKET-DES26-007-K7PM",
      "TIKET-DES26-007",
      "TIKET-DES26-901D",
      "TT-2611-9JRU",
    ])
      expect(ORDER_CODE.tiket.test(ok)).toBe(true);
    for (const ok of ["VOA-DES26-003-R4XA", "VOA-DES26-003", "VOA-2611-6L54"])
      expect(ORDER_CODE.voa.test(ok)).toBe(true);
    for (const ok of ["REQ-DES26-012", "RQ-2611-4M53"])
      expect(ORDER_CODE.request.test(ok)).toBe(true);
    for (const bad of [
      "TIKET-DES26",
      "VOA-DES26-ABC",
      "VOA-DES26-003-R4",
      "<script>",
    ])
      expect(ORDER_CODE.tiket.test(bad) || ORDER_CODE.voa.test(bad)).toBe(
        false,
      );
  });
});
