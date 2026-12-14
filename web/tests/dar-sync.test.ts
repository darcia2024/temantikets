import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const after = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/server", () => ({ after }));

const { getDb, schema } = await import("@/db");
const { audit } = await import("@/lib/action");
const { DEFAULT_SETTINGS } = await import("@/lib/settings");
const { darInvoices, lastDarSync, syncDar } = await import("@/lib/dar-sync");

const settings = { ...structuredClone(DEFAULT_SETTINGS), rates: { USD: 10_000, EGP: 300 }, voaCostUsd: 100 };
const day = (d: string) => new Date(`2026-11-${d}T05:00:00Z`);
let customerId: number;

beforeAll(async () => {
  const db = await getDb();
  const [c] = await db.insert(schema.customers).values({ name: "Sinta", wa: "6281200008001" }).returning();
  const [demo] = await db
    .insert(schema.customers)
    .values({ name: "Budi (contoh)", wa: "628999000999", source: "demo" })
    .returning();
  customerId = c.id;
  await db.insert(schema.bookings).values([
    { code: "TT-DAR-1", customerId, route: "CGK-CAI", sellPrice: 9_000_000, costPrice: 8_000_000, status: "hold", createdAt: day("01") },
    { code: "TT-DAR-2", customerId, route: "CGK-CAI", sellPrice: 9_000_000, status: "penawaran" },
    { code: "TT-DAR-3", customerId, route: "CGK-CAI", sellPrice: 9_000_000, status: "batal" },
    { code: "TT-DAR-4", customerId: demo.id, route: "CGK-CAI", sellPrice: 9_000_000, status: "hold" },
    { code: "TT-DAR-5", customerId, route: "CGK-CAI", status: "hold" },
  ]);
  const [v] = await db
    .insert(schema.voaOrders)
    .values({ code: "VOA-DAR-1", customerId, pax: 2, totalUsd: 400, status: "dp", createdAt: day("02") })
    .returning();
  const base = { voaId: v.id, method: "transfer", receivedBy: "owner" };
  await db.insert(schema.payments).values([
    // Came in at another rate than today's: the Rupiah really received counts.
    { ...base, kind: "dp", currency: "USD", amount: 200, rates: { USD: 9_000, EGP: 300 }, receivedAt: day("03"), receiptToken: "d1" },
    { ...base, kind: "dp", currency: "IDR", amount: 500_000, rates: settings.rates, receivedAt: day("05"), receiptToken: "d2" },
    { ...base, kind: "refund", currency: "IDR", amount: 100_000, rates: settings.rates, receivedAt: day("06"), receiptToken: "d3" },
  ]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  after.mockClear();
});

describe("invoices sent to DAR", () => {
  it("sends orders that have a bill, without quotes, unpaid cancellations, unpriced and sample orders", async () => {
    const list = await darInvoices(settings);
    expect(list.map((i) => i.id).sort()).toEqual(["tmt-TT-DAR-1", "tmt-VOA-DAR-1"]);
    const ticket = list.find((i) => i.id === "tmt-TT-DAR-1")!;
    expect(ticket).toMatchObject({ reference: "INV-TT-DAR-1", name: "Sinta", date: "2026-11-01", gross: 9_000_000, paid: 0, payments: [] });
    expect(ticket.url).toMatch(/\/invoice\/[A-Za-z0-9_-]{20,}$/);
  });

  it("adds up the Rupiah received and what is still owed, refunds taken off", async () => {
    const voa = (await darInvoices(settings)).find((i) => i.id === "tmt-VOA-DAR-1")!;
    expect(voa.payments).toEqual([
      { date: "2026-11-03", amount: 1_800_000 },
      { date: "2026-11-05", amount: 400_000 },
    ]);
    expect(voa.paid).toBe(2_200_000);
    expect(voa.gross).toBe(voa.paid + (400 - 200 - 40) * 10_000);
  });

  it("keeps cost and profit out unless the owner turned it on", async () => {
    const off = JSON.stringify(await darInvoices(settings));
    expect(off).not.toMatch(/profit|cost|margin/i);
    const on = await darInvoices({ ...settings, darProfit: true });
    expect(on.find((i) => i.id === "tmt-TT-DAR-1")!.profit).toBe(1_000_000);
    expect(on.find((i) => i.id === "tmt-VOA-DAR-1")!.profit).toBe(3_800_000 - 2 * 100 * 10_000);
  });

  it("does nothing without the secret, and queues a send after a change with it", async () => {
    await audit("voa", 1, "update");
    expect(after).not.toHaveBeenCalled();
    expect(await syncDar()).toBeNull();
    vi.stubEnv("DAR_SYNC_SECRET", "x".repeat(40));
    await audit("voa", 1, "update");
    await audit("supplier", 1, "update");
    expect(after).toHaveBeenCalledTimes(1);
    const send = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", send);
    await after.mock.calls[0][0]();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("remembers a failed send instead of throwing", async () => {
    vi.stubEnv("DAR_SYNC_SECRET", "x".repeat(40));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await syncDar()).toMatchObject({ ok: false });
    expect(await lastDarSync()).toMatchObject({ ok: false, error: "DAR tidak bisa dihubungi." });
    const fetchOk = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchOk);
    expect(await syncDar()).toMatchObject({ ok: true, count: 2 });
    expect(fetchOk.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${"x".repeat(40)}`);
    expect(await lastDarSync()).toMatchObject({ ok: true, count: 2 });
  });
});
