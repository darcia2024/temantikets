import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const { getDb, schema } = await import("@/db");
const { DEFAULT_SETTINGS } = await import("@/lib/settings");
const { billNow } = await import("@/lib/invoice");
const { findPayOrder } = await import("@/lib/pay-link");
const { ensurePayToken, insertPayment, orderBalance, stepBack } = await import("@/lib/payments");
const { lacakOrder } = await import("@/lib/lacak");
const { canChangePayPlan, voaMeta } = await import("@/lib/status");
const { fileLabel, voaTemplates } = await import("@/lib/wa");
const { messageCard } = await import("@/lib/og-links");

const settings = structuredClone(DEFAULT_SETTINGS);
const bal = (total: number | null, paid = 0) => ({ total, paid, due: total == null ? null : total - paid });
const voa = (status: string, payPlan: "dp" | "akhir" = "dp") => ({ kind: "voa" as const, status, payPlan });

it("names a file after its person", () => {
  expect(fileLabel("OK to Board - Desi Oktavia.pdf")).toBe("Desi Oktavia");
  expect(fileLabel("3W4FHW.pdf")).toBe("3W4FHW");
});

describe("billNow", () => {
  it("asks for half first, then the rest", () => {
    expect(billNow(voa("dokumen"), bal(460))).toMatchObject({ label: "DP 50%", amount: 230, kind: "dp" });
    expect(billNow(voa("dokumen"), bal(460, 100))).toMatchObject({ label: "Sisa DP 50%", amount: 130, kind: "dp" });
    expect(billNow(voa("dp"), bal(460, 230))).toMatchObject({ label: "Sisa tagihan", amount: 230, kind: "pelunasan" });
    expect(billNow(voa("otb_terbit"), bal(460, 230))).toMatchObject({ label: "Pelunasan", amount: 230 });
  });

  it("never asks for a deposit when everything is paid at the end", () => {
    for (const status of ["konfirmasi", "dokumen", "dp", "otb_terbit"])
      expect(billNow(voa(status, "akhir"), bal(460))).toMatchObject({ label: "Total tagihan", amount: 460, kind: "penuh" });
    expect(billNow(voa("dp", "akhir"), bal(460)).note).toContain("sekaligus");
  });

  it("handles no price, paid off, cancelled and other services", () => {
    expect(billNow(voa("dokumen"), bal(null)).amount).toBeNull();
    expect(billNow(voa("dokumen"), bal(460, 460))).toMatchObject({ label: "Lunas", amount: 0 });
    expect(billNow(voa("batal"), bal(460))).toMatchObject({ label: "Order dibatalkan", amount: 0 });
    expect(billNow({ kind: "booking", status: "hold" }, bal(10_000_000))).toMatchObject({ amount: 10_000_000, kind: "penuh" });
  });
});

describe("pay at the end", () => {
  let customerId: number;
  beforeAll(async () => {
    const db = await getDb();
    const [c] = await db.insert(schema.customers).values({ name: "Bayar Akhir", wa: "6281200007101" }).returning();
    customerId = c.id;
  });

  it("stays in progress without money and is settled in one payment", async () => {
    const db = await getDb();
    const [v] = await db
      .insert(schema.voaOrders)
      .values({ code: "VOA-DES26-901", customerId, pax: 2, totalUsd: 460, status: "dp", payPlan: "akhir", dpAt: new Date() })
      .returning();
    const target = { voaId: v.id };
    const now = async () => (await db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, v.id) }))!;

    await db.transaction((tx) => stepBack(tx, target, settings));
    expect((await now()).status).toBe("dp");

    const r = await lacakOrder("VOA-DES26-901");
    expect(r?.statusLabel).toBe("OK to Board diproses");
    expect(r?.steps.some((s) => s.label.includes("DP"))).toBe(false);

    await db.update(schema.voaOrders).set({ status: "otb_terbit" }).where(eq(schema.voaOrders.id, v.id));
    const bill = billNow({ ...(await now()), kind: "voa" }, await orderBalance(target, settings));
    const msg = voaTemplates.otb("Budi", v, [{ label: "Budi", url: "https://x/f/a" }], bill, "https://x/invoice/t", 18000);
    expect(msg).toContain("460");
    expect(msg).toContain("https://x/invoice/t");
    expect(msg).toContain("8.280.000");
    // WhatsApp draws the picture of the first link, so the tracking link comes before the PDFs.
    const text = { title: "t", description: "d" };
    expect(messageCard(msg, text)).toEqual({ image: "/lacak/VOA-DES26-901/opengraph-image", ...text });
    expect(messageCard("https://x/f/a", text)).toBeNull();
    expect(messageCard("Invoice: https://x/invoice/t", text)?.image).toBe("/og/invoice");

    await db.transaction((tx) =>
      insertPayment(tx, target, { kind: "penuh", method: "transfer", currency: "USD", amount: 460 }, settings),
    );
    expect((await now()).status).toBe("lunas");
  });

  it("finds the order behind an invoice link only by its exact token", async () => {
    const db = await getDb();
    const v = (await db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.code, "VOA-DES26-901") }))!;
    const token = await ensurePayToken({ voaId: v.id });
    expect(await findPayOrder(token)).toMatchObject({ kind: "voa", v: { id: v.id } });
    expect(await findPayOrder("VOA-DES26-901")).toBeNull();
    expect(await findPayOrder("a".repeat(24))).toBeNull();
  });

  it("only goes back to a deposit before the work starts", () => {
    expect(canChangePayPlan({ status: "dokumen", payPlan: "akhir" }, "dp")).toBe(true);
    expect(canChangePayPlan({ status: "dp", payPlan: "akhir" }, "dp")).toBe(false);
    expect(canChangePayPlan({ status: "dp", payPlan: "dp" }, "akhir")).toBe(true);
    expect(canChangePayPlan({ status: "lunas", payPlan: "dp" }, "akhir")).toBe(false);
    expect(voaMeta({ status: "dp", payPlan: "dp" }).label).toBe("DP masuk");
  });
});
