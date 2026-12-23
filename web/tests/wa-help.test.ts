import { beforeAll, describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
process.env.APP_URL = "https://contoh.test";

const { getDb, schema } = await import("@/db");
const { DEFAULT_SETTINGS } = await import("@/lib/settings");
const { insertPayment, orderBalance } = await import("@/lib/payments");
const { appUrl, helpMessages, waLink } = await import("@/lib/wa");
const { messageCard } = await import("@/lib/og-links");

const settings = structuredClone(DEFAULT_SETTINGS);
const order = { code: "TKT-DES26-901", status: "hold", what: "tiket CGK-CAI" };
const pay = appUrl("/bayar/token-contoh");

describe("offer of help with a payment", () => {
  it("names the customer and the order, links to the pay page and names no amount", () => {
    const [m] = helpMessages("Budi", order, 10_500_000, pay);
    expect(m.label).toBe("Tawarkan bantuan");
    for (const part of ["Budi", order.code, order.what, "bisa kami bantu", pay]) expect(m.text).toContain(part);
    expect(m.text).not.toMatch(/Rp|US\$|10\.500\.000|batas|segera|lunasi|tagihan/i);
    expect(messageCard(m.text, { title: "t", description: "d" })?.image).toBe("/og/bayar");
  });

  it("opens WhatsApp on the customer's number with the whole message", () => {
    const [m] = helpMessages("Budi", order, 1, pay);
    const url = new URL(waLink("6281200007201", m.text));
    expect(url.origin + url.pathname).toBe("https://wa.me/6281200007201");
    expect(url.searchParams.get("text")).toBe(m.text);
  });

  it("is not offered when paid off, cancelled or without a price", () => {
    expect(helpMessages("Budi", order, 0, pay)).toEqual([]);
    expect(helpMessages("Budi", order, null, pay)).toEqual([]);
    expect(helpMessages("Budi", { ...order, status: "batal" }, 100, pay)).toEqual([]);
  });
});

describe("with a real order", () => {
  let customerId: number;
  beforeAll(async () => {
    const db = await getDb();
    const [c] = await db.insert(schema.customers).values({ name: "Budi", wa: "6281200007202" }).returning();
    customerId = c.id;
  });

  it("stays after a deposit and goes away once paid off", async () => {
    const db = await getDb();
    const [v] = await db
      .insert(schema.voaOrders)
      .values({ code: "VOA-DES26-921", customerId, pax: 2, totalUsd: 460, status: "dokumen" })
      .returning();
    const target = { voaId: v.id };
    const offered = async () =>
      helpMessages("Budi", { ...v, what: "VOA" }, (await orderBalance(target, settings)).due, pay).length;
    const receive = (kind: "dp" | "pelunasan") =>
      db.transaction((tx) => insertPayment(tx, target, { kind, method: "transfer", currency: "USD", amount: 230 }, settings));

    expect(await offered()).toBe(1);
    await receive("dp");
    expect(await offered()).toBe(1);
    await receive("pelunasan");
    expect(await offered()).toBe(0);
  });
});