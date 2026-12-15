import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { debtLine, dueText, sortDebts } from "@/lib/debts";
import { orderLines, profit } from "@/lib/ledger";
import { insertPayment } from "@/lib/payments";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const settings = structuredClone(DEFAULT_SETTINGS);
type Debt = Parameters<typeof debtLine>[0];
type Payment = Parameters<typeof debtLine>[1][number];
const debt = (over: Partial<Debt>) =>
  ({ id: 1, direction: "piutang", currency: "IDR", amount: 1_500_000, startedOn: "2026-11-20", dueOn: null, ...over }) as Debt;
const paid = (amount: number) => ({ amount }) as Payment;

describe("debts", () => {
  it("works out what is left and how late it is", () => {
    const open = debtLine(debt({ dueOn: "2026-12-10" }), [paid(500_000)], "2026-12-15");
    expect(open).toMatchObject({ paid: 500_000, left: 1_000_000, settled: false, late: 5 });
    const done = debtLine(debt({ dueOn: "2026-12-10" }), [paid(500_000), paid(1_000_000)], "2026-12-15");
    expect(done).toMatchObject({ left: 0, settled: true, late: null });
    // Dollar cents must not leave a debt of a fraction of a cent.
    expect(debtLine(debt({ amount: 0.3 }), [paid(0.1), paid(0.2)]).settled).toBe(true);
    expect([5, 0, -3, null].map(dueText)).toEqual(["Lewat 5 hari", "Jatuh tempo hari ini", "3 hari lagi", null]);
  });

  it("puts the most overdue first and settled ones last", () => {
    const today = "2026-12-15";
    const list = [
      debtLine(debt({ id: 1 }), [paid(1_500_000)], today),
      debtLine(debt({ id: 2 }), [], today),
      debtLine(debt({ id: 3, dueOn: "2026-12-20" }), [], today),
      debtLine(debt({ id: 4, dueOn: "2026-12-01" }), [], today),
    ].sort(sortDebts);
    expect(list.map((d) => d.id)).toEqual([4, 3, 2, 1]);
  });
});

describe("profit", () => {
  beforeAll(async () => {
    const db = await getDb();
    const [c] = await db.insert(schema.customers).values({ name: "Laba", wa: "6280000000201" }).returning();
    const make = async (over: Partial<typeof schema.bookings.$inferInsert>) => {
      const [b] = await db
        .insert(schema.bookings)
        .values({ code: `TT-LABA-${Math.random()}`, customerId: c.id, route: "CGK-CAI", status: "issued", ...over })
        .returning();
      return b;
    };
    const sold = await make({ sellPrice: 10_000_000, costPrice: 9_000_000 });
    await db.transaction((tx) =>
      insertPayment(tx, { bookingId: sold.id }, { kind: "penuh", method: "transfer", currency: "IDR", amount: 10_000_000 }, settings),
    );
    await make({ sellPrice: 8_000_000, costPrice: null });
  });

  it("adds up from sales down to net profit and leaves out orders without a cost", async () => {
    const p = profit(await orderLines(settings), 400_000);
    expect(p).toMatchObject({ orders: 1, salesIdr: 10_000_000, costIdr: 9_000_000, grossIdr: 1_000_000, netIdr: 600_000 });
    expect(p.incomeIdr - p.costIdr - p.commissionIdr - p.pointsIdr).toBe(p.grossIdr);
    expect(p.marginPct).toBeCloseTo(6);
    expect(p.returnPct).toBeCloseTo((600_000 / 9_400_000) * 100);
    expect(p.skipped).toMatchObject({ orders: 1, salesIdr: 8_000_000 });
  });

  it("shows a loss when only costs were made", () => {
    expect(profit([], 250_000)).toMatchObject({ netIdr: -250_000, marginPct: null, returnPct: -100 });
  });
});

describe("pickup by our team", () => {
  it("adds the fee and transport to the VOA cost", async () => {
    const db = await getDb();
    const [c] = await db.insert(schema.customers).values({ name: "Jemput", wa: "6280000000202" }).returning();
    const [v] = await db
      .insert(schema.voaOrders)
      .values({
        code: "VOA-JEMPUT-1",
        customerId: c.id,
        pax: 1,
        totalUsd: 300,
        status: "lunas",
        pickupTeam: true,
        pickupFeeIdr: 200_000,
        pickupTransportIdr: 150_000,
      })
      .returning();
    const s = { ...settings, voaCostUsd: 100 };
    const [line] = await orderLines(s, { voaId: v.id });
    expect(line.pickupIdr).toBe(350_000);
    expect(line.costIdr).toBe(Math.round(100 * s.rates.USD) + 350_000);
    expect(profit([line], 0).pickupIdr).toBe(350_000);
    // Without the team the pickup costs nothing extra.
    await db.update(schema.voaOrders).set({ pickupTeam: false }).where(eq(schema.voaOrders.id, v.id));
    const [plain] = await orderLines(s, { voaId: v.id });
    expect(plain.pickupIdr).toBe(0);
  });
});
