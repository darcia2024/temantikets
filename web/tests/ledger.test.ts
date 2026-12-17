import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const { getDb, schema } = await import("@/db");
const { DEFAULT_SETTINGS } = await import("@/lib/settings");
const { orderLines, totals, settle, cashIdr, paidIn } = await import("@/lib/ledger");
const { insertPayment, orderBalance, stepBack } = await import("@/lib/payments");

const settings = structuredClone(DEFAULT_SETTINGS);
const rates = settings.rates;
let customerId: number;
let n = 0;

beforeAll(async () => {
  const db = await getDb();
  const [c] = await db.insert(schema.customers).values({ name: "Buku", wa: "6281200007001" }).returning();
  customerId = c.id;
});

async function ticket(over: Partial<typeof schema.bookings.$inferInsert> = {}) {
  const db = await getDb();
  const [b] = await db
    .insert(schema.bookings)
    .values({ code: `TT-LDG-${++n}`, customerId, route: "CGK-CAI", sellPrice: 10_000_000, costPrice: 9_000_000, status: "hold", ...over })
    .returning();
  return b;
}
async function voa(over: Partial<typeof schema.voaOrders.$inferInsert> = {}) {
  const db = await getDb();
  const [v] = await db
    .insert(schema.voaOrders)
    .values({ code: `VOA-LDG-${++n}`, customerId, pax: 1, totalUsd: 280, status: "otb_terbit", ...over })
    .returning();
  return v;
}
const pay = async (target: Parameters<typeof insertPayment>[1], p: Partial<Parameters<typeof insertPayment>[2]>, s = settings) => {
  const db = await getDb();
  return db.transaction((tx) => insertPayment(tx, target, { kind: "penuh", method: "transfer", currency: "IDR", amount: 1, ...p }, s));
};
const status = async (id: number) => (await (await getDb()).query.bookings.findFirst({ where: eq(schema.bookings.id, id) }))!.status;

describe("money rules", () => {
  it("settles with refunds, rounding dust and cancelled orders", () => {
    expect(settle(280, 279.995, false)).toEqual({ due: 0, over: 0 });
    expect(settle(280, 100, false)).toEqual({ due: 180, over: 0 });
    expect(settle(280, 300, false)).toEqual({ due: 0, over: 20 });
    expect(settle(280, 100, true)).toEqual({ due: 0, over: 0 });
    expect(settle(null, 100, false)).toEqual({ due: null, over: 0 });
  });

  it("subtracts refunds and keeps the rate of the day the money came in", () => {
    const rows = [
      { kind: "penuh", method: "transfer", currency: "USD" as const, amount: 280, rates: { USD: 16_000, EGP: 300 } },
      { kind: "refund", method: "transfer", currency: "IDR" as const, amount: 1_600_000 },
      { kind: "pelunasan", method: "poin", currency: "IDR" as const, amount: 160_000, rates: { USD: 16_000, EGP: 300 } },
    ];
    expect(cashIdr(rows, rates)).toBe(280 * 16_000 - 1_600_000); // points are not cash
    expect(paidIn(rows.slice(0, 1), "IDR", rates)).toBe(4_480_000);
    expect(paidIn(rows, "USD", rates)).toBe(Math.round((280 - 1_600_000 / rates.USD + 10) * 100) / 100);
  });
});

describe("order book", () => {
  it("adds reschedule fees to the bill and the margin, after commission", async () => {
    const db = await getDb();
    const b = await ticket({ status: "issued" });
    await db.insert(schema.bookingChanges).values([
      { bookingId: b.id, kind: "reschedule", status: "selesai", airlineFee: 500_000, serviceFee: 100_000 },
      { bookingId: b.id, kind: "reschedule", status: "batal", airlineFee: 999_999, serviceFee: 1 },
    ]);
    await db.insert(schema.agentLedger).values({ agentId: customerId, kind: "komisi", currency: "IDR", amount: 200_000, bookingId: b.id });
    const [line] = await orderLines(settings, { bookingId: b.id });
    expect(line).toMatchObject({ total: 10_600_000, costIdr: 9_500_000, commissionIdr: 200_000, marginIdr: 900_000, due: 10_600_000 });
    expect(totals([line])).toMatchObject({ salesIdr: 10_600_000, marginIdr: 900_000, owedIdr: 10_600_000, owedOrders: 1 });
  });

  it("works out VOA margin from the cost per person, once the owner has filled it in", async () => {
    const v = await voa({ pax: 2, totalUsd: 460 });
    const [unknown] = await orderLines(settings, { voaId: v.id });
    expect(unknown).toMatchObject({ costIdr: null, marginIdr: null });
    expect(totals([unknown]).missingCost).toBe(1);

    const priced = { ...settings, voaCostUsd: 100, rates: { USD: 18_000, EGP: 300 } };
    const [line] = await orderLines(priced, { voaId: v.id });
    expect(line).toMatchObject({ totalIdr: 460 * 18_000, costIdr: 200 * 18_000, marginIdr: 260 * 18_000 });
  });

  it("counts a cancelled VOA: the cash it kept, minus the partner cost once OK to Board was issued", async () => {
    const db = await getDb();
    const priced = { ...settings, voaCostUsd: 100, rates: { USD: 18_000, EGP: 300 } };
    // Cancelled before OK to Board: nothing spent, the DP kept is all profit.
    const early = await voa({ pax: 2, totalUsd: 460, status: "batal" });
    await db.insert(schema.payments).values({ voaId: early.id, kind: "dp", method: "transfer", currency: "IDR", amount: 1_000_000, receiptToken: "rcpt-ldg-a" });
    const [a] = await orderLines(priced, { voaId: early.id });
    expect(a).toMatchObject({ costIdr: 0, marginIdr: 1_000_000, totalIdr: 0 });
    // Cancelled after OK to Board with nothing paid: the partner charge is a loss.
    const late = await voa({ pax: 2, totalUsd: 460, status: "batal", otbIssuedAt: new Date() });
    const [b] = await orderLines(priced, { voaId: late.id });
    expect(b).toMatchObject({ costIdr: 200 * 18_000, marginIdr: -200 * 18_000 });
  });

  it("cancels an order on a refund, but not when the refund only returns an overpayment", async () => {
    const b = await ticket({ status: "hold" });
    await pay({ bookingId: b.id }, { kind: "penuh", amount: 10_500_000 });
    const over = await pay({ bookingId: b.id }, { kind: "refund", amount: 500_000 });
    expect(over.moved).toContain("Kelebihan bayar");
    expect(await status(b.id)).toBe("dibayar");
    const back = await pay({ bookingId: b.id }, { kind: "refund", amount: 7_000_000 });
    expect(back.moved).toContain("Batal");
    expect(await status(b.id)).toBe("batal");
    const [line] = await orderLines(settings, { bookingId: b.id });
    expect(line.keptIdr).toBe(3_000_000);
  });

  it("leaves redeemed points out of what a cancelled ticket kept", async () => {
    const db = await getDb();
    const b = await ticket({ status: "batal" });
    await db.insert(schema.payments).values([
      { bookingId: b.id, kind: "penuh", method: "transfer", currency: "IDR", amount: 900_000, receiptToken: "rcpt-ldg-b" },
      { bookingId: b.id, kind: "penuh", method: "poin", currency: "IDR", amount: 100_000, receiptToken: "rcpt-ldg-c" },
    ]);
    const [line] = await orderLines(settings, { bookingId: b.id });
    expect(line.marginIdr).toBe(900_000);
  });

  it("marks a ticket paid only when the money is complete, and steps back when it is removed", async () => {
    const db = await getDb();
    const b = await ticket();
    const first = await pay({ bookingId: b.id }, { kind: "penuh", amount: 4_000_000 });
    expect(first.moved).toContain("Masih kurang");
    expect(await status(b.id)).toBe("hold");
    const second = await pay({ bookingId: b.id }, { kind: "pelunasan", amount: 6_000_000 });
    expect(second.moved).toContain("Dibayar");
    expect(await status(b.id)).toBe("dibayar");

    await db.delete(schema.payments).where(eq(schema.payments.id, second.payment.id));
    await db.transaction((tx) => stepBack(tx, { bookingId: b.id }, settings));
    expect(await status(b.id)).toBe("penawaran"); // no PNR or time limit to go back to HOLD
  });

  it("keeps a paid order paid when the exchange rate changes later", async () => {
    const v = await voa();
    await pay({ voaId: v.id }, { currency: "IDR", amount: 280 * rates.USD });
    const later = { ...settings, rates: { USD: rates.USD + 2000, EGP: rates.EGP } };
    expect(await orderBalance({ voaId: v.id }, later)).toMatchObject({ paid: 280, due: 0, over: 0 });
  });

  it("does not call a VOA paid off while part of it is missing", async () => {
    const db = await getDb();
    const v = await voa();
    await pay({ voaId: v.id }, { kind: "pelunasan", currency: "USD", amount: 100 });
    const after = () => db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, v.id) });
    expect((await after())!.status).toBe("otb_terbit");
    await pay({ voaId: v.id }, { kind: "pelunasan", currency: "USD", amount: 180 });
    expect((await after())!.status).toBe("lunas");
  });
});