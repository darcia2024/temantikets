import { count, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const { seedDemo, clearDemo, demoCount } = await import("@/lib/demo");
const { nextCode } = await import("@/lib/codes");

describe("demo data", () => {
  it("fills every area, and clearing it leaves real data untouched", async () => {
    const db = await getDb();
    // Real data that must survive.
    const [real] = await db
      .insert(schema.customers)
      .values({ name: "Customer Asli", wa: "6281200007777" })
      .returning();
    const [realB] = await db
      .insert(schema.bookings)
      .values({
        code: "TIKET-DES26-001",
        customerId: real.id,
        route: "CGK-CAI",
      })
      .returning();
    await db
      .insert(schema.payments)
      .values({
        bookingId: realB.id,
        kind: "penuh",
        method: "transfer",
        currency: "IDR",
        amount: 1000,
        receiptToken: "asli-1",
      });

    const r = await seedDemo();
    expect(r).toMatchObject({ bookings: 20, voas: 10 });
    expect(await demoCount()).toBeGreaterThanOrEqual(28);
    await expect(seedDemo()).rejects.toThrow(/sudah ada/);

    const n = async (
      t:
        | typeof schema.bookings
        | typeof schema.voaOrders
        | typeof schema.payments
        | typeof schema.agentLedger
        | typeof schema.paymentProofs
        | typeof schema.agentMissions
        | typeof schema.ticketRequests,
    ) => Number((await db.select({ n: count() }).from(t))[0].n);
    expect(await n(schema.bookings)).toBe(21);
    expect(await n(schema.voaOrders)).toBe(10);
    expect(await n(schema.agentLedger)).toBeGreaterThan(0); // commissions for agent customers
    expect(await n(schema.paymentProofs)).toBe(2);
    expect(await n(schema.agentMissions)).toBe(2);
    expect(await n(schema.ticketRequests)).toBe(4);

    // Real numbering ignores demo codes ("…-9xxD").
    expect(await nextCode(db, "TIKET", new Date("2026-12-05T05:00:00Z"))).toBe(
      "TIKET-DES26-002",
    );

    expect(await clearDemo()).toBeGreaterThanOrEqual(28);
    expect(await demoCount()).toBe(0);
    expect(await n(schema.bookings)).toBe(1);
    expect(await n(schema.voaOrders)).toBe(0);
    expect(await n(schema.payments)).toBe(1);
    expect(await n(schema.agentLedger)).toBe(0);
    expect(await n(schema.paymentProofs)).toBe(0);
    expect(await n(schema.agentMissions)).toBe(0);
    expect(await n(schema.ticketRequests)).toBe(0);
    expect(
      await db.query.customers.findFirst({
        where: eq(schema.customers.id, real.id),
      }),
    ).toBeTruthy();
  });
});
