import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const { getDb, schema } = await import("@/db");
const { DEFAULT_SETTINGS } = await import("@/lib/settings");
const { commissionSummary, orderCommissions } = await import("@/lib/agents");

const rules = DEFAULT_SETTINGS.agent;

describe("agent commission", () => {
  let agentId: number;
  let buyerId: number;

  beforeAll(async () => {
    const db = await getDb();
    const [a] = await db.insert(schema.customers).values({ name: "Agen", wa: "6281200008001", agentStatus: "aktif" }).returning();
    agentId = a.id;
    const [b] = await db.insert(schema.customers).values({ name: "Pembeli", wa: "6281200008002", referredById: agentId }).returning();
    buyerId = b.id;
  });

  it("keeps earned minus paid out equal to the balance", () => {
    const s = commissionSummary([
      { kind: "komisi", currency: "IDR", amount: 400_000 },
      { kind: "batal", currency: "IDR", amount: -200_000 },
      { kind: "koreksi", currency: "IDR", amount: 50_000 },
      { kind: "cair", currency: "IDR", amount: -100_000 },
      { kind: "komisi", currency: "USD", amount: 30 },
    ]);
    expect(s.earned).toEqual({ IDR: 250_000, USD: 30 });
    expect(s.paidOut).toEqual({ IDR: 100_000, USD: 0 });
    expect(s.balance).toEqual({ IDR: 150_000, USD: 30 });
  });

  it("shows received and still-expected commission per order", async () => {
    const db = await getDb();
    const ticket = async (code: string, status: "hold" | "issued" | "penawaran") =>
      (await db.insert(schema.bookings).values({ code, customerId: buyerId, route: "CGK-CAI", status }).returning())[0];
    await ticket("TT-KOM-1", "hold");
    const issued = await ticket("TT-KOM-2", "issued");
    const refunded = await ticket("TT-KOM-3", "issued");
    await ticket("TT-KOM-4", "penawaran");
    await db.insert(schema.agentLedger).values([
      { agentId, kind: "komisi", currency: "IDR", amount: 200_000, bookingId: issued.id },
      { agentId, kind: "komisi", currency: "IDR", amount: 200_000, bookingId: refunded.id },
      { agentId, kind: "batal", currency: "IDR", amount: -200_000, bookingId: refunded.id },
    ]);
    const [voa] = await db.insert(schema.voaOrders).values({ code: "VOA-KOM-1", customerId: buyerId, pax: 3, totalUsd: 690, status: "dp" }).returning();

    const map = await orderCommissions(agentId, rules);
    expect([...map.values()].map((c) => [c.code, c.state, c.amount]).sort()).toEqual([
      ["TT-KOM-1", "menunggu", rules.ticketOnewayIdr],
      ["TT-KOM-2", "masuk", 200_000],
      ["VOA-KOM-1", "menunggu", rules.voaPerPaxUsd], // per order, not per person
    ]);
    expect(map.get(`voa:${voa.id}`)?.currency).toBe("USD");
  });
});