import { eq } from "drizzle-orm";
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
  }),
}));

const { getDb, schema } = await import("@/db");
const { saveSettings } = await import("@/lib/settings");
const { ensurePayToken, insertPayment } = await import("@/lib/payments");
const { canOpenInvoice, countWrong, invoiceText, rememberUnlock, tooManyTries } = await import("@/lib/invoice-access");
const { invoiceDoc } = await import("@/lib/invoice-doc");
const { findPayOrder } = await import("@/lib/pay-link");
const { getSettings } = await import("@/lib/settings");
const { removeSignature, saveSignature } = await import("@/lib/invoice-sign");
const { terbilang } = await import("@/lib/terbilang");
const { GET } = await import("@/app/invoice/[token]/pdf/route");

let token = "";
let voaId = 0;
const pdf = (t: string) => GET(new Request("http://x/"), { params: Promise.resolve({ token: t }) });
const doc = async () => invoiceDoc((await findPayOrder(token))!, token, await getSettings());

/** A drawn line on a white sheet, unless a real picture is given to look at the PDF. */
async function sign() {
  const picture = process.env.SIGN_IN
    ? readFileSync(process.env.SIGN_IN)
    : await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><path d="M40 150 Q150 10 260 120" fill="none" stroke="#000" stroke-width="6"/></svg>'))
        .flatten({ background: "#fff" })
        .png()
        .toBuffer();
  await saveSignature(new File([new Uint8Array(picture)], "ttd.png", { type: "image/png" }));
}

beforeAll(async () => {
  const db = await getDb();
  await sign();
  // As in real use: several accounts and the holder's name must still fit on one page.
  await saveSettings({ bankAccounts: "Bank Satu 1110002220\nBank Dua 0987654321\nDompet 081110002220", invoiceSigner: "Nama Pemilik Rekening" });
  const [c] = await db.insert(schema.customers).values({ name: "Siti Rahma", wa: "628111111111" }).returning();
  const [v] = await db
    .insert(schema.voaOrders)
    .values({ code: "VOA-DES26-900", customerId: c.id, pax: 2, rateUsd: 200, totalUsd: 400, status: "dokumen" })
    .returning();
  voaId = v.id;
  token = await ensurePayToken({ voaId });
});
beforeEach(() => jar.clear());

describe("invoice password", () => {
  it("is asked by default, and one unlock opens only that invoice", async () => {
    expect(await canOpenInvoice(token, "007")).toBe(false);
    await rememberUnlock(token, "007");
    expect(await canOpenInvoice(token, "007")).toBe(true);
    expect(await canOpenInvoice("x".repeat(24), "007")).toBe(false);
    expect(await canOpenInvoice(token, "008")).toBe(false);
    // No password set: the link alone is enough.
    expect(await canOpenInvoice(token, "")).toBe(true);
  });

  it("stops guessing after ten wrong tries, for ten minutes", () => {
    for (let i = 0; i < 9; i++) countWrong("t", 0);
    expect(tooManyTries("t", 0)).toBe(false);
    countWrong("t", 0);
    expect(tooManyTries("t", 1)).toBe(true);
    expect(tooManyTries("t", 10 * 60_000)).toBe(false);
  });

  it("goes along in the WhatsApp text", () => {
    expect(invoiceText("https://a/b", "007")).toBe("https://a/b\nPassword: 007");
    expect(invoiceText("https://a/b", "")).toBe("https://a/b");
  });
});

describe("invoice PDF", () => {
  it("is not given without the password", async () => {
    const res = await pdf(token);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`/invoice/${token}`);
    expect((await pdf("x".repeat(24))).status).toBe(404);
  });

  it("is a one-page PDF file once unlocked", async () => {
    await rememberUnlock(token, "007");
    const res = await pdf(token);
    expect(res.headers.get("content-disposition")).toContain("Invoice-Temantiket-VOA-DES26-900.pdf");
    const file = Buffer.from(await res.arrayBuffer());
    if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/voa.pdf`, file);
    const body = file.toString("latin1");
    expect(body.startsWith("%PDF-")).toBe(true);
    expect(body.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it("follows payments: deposit, rest, paid off", async () => {
    let d = await doc();
    expect(d.lines[0]).toMatchObject({ qty: 2 });
    expect(d.due.label).toBe("DP 50%, bayar sekarang");
    // The full price stays in view, so a deposit is not read as the whole price.
    expect(d.due.note).toMatch(/^Harga total /);
    expect(d.totals[0].label).toBe("Harga total");
    expect(d.trackHref).toMatch(/\/lacak\/VOA-DES26-900$/);
    const db = await getDb();
    const pay = async (amount: number, kind: "dp" | "pelunasan") => {
      const settings = await getSettings();
      await db.transaction((tx) => insertPayment(tx, { voaId }, { kind, method: "transfer", currency: "USD", amount }, settings));
    };
    await pay(200, "dp");
    d = await doc();
    expect(d.meta[2].value).toBe("Dibayar sebagian");
    await pay(200, "pelunasan");
    d = await doc();
    expect(d.open).toBe(false);
    expect(d.due.label).toBe("Lunas");
    expect(d.payments).toHaveLength(2);
  });

  it("keeps the owner's cost and rates out", async () => {
    await saveSettings({ voaCostUsd: 123.45 });
    expect(JSON.stringify(await doc())).not.toContain("123");
  });
});

describe("invoice details", () => {
  const tokenFor = async (target: { bookingId: number } | { studentVisaId: number }) => ensurePayToken(target);
  const docFor = async (t: string) => invoiceDoc((await findPayOrder(t))!, t, await getSettings());
  let customerId = 0;
  let passengerId = 0;
  beforeAll(async () => {
    const db = await getDb();
    const [c] = await db.insert(schema.customers).values({ name: "Ibu Wardah", wa: "628122222222" }).returning();
    const [p] = await db
      .insert(schema.passengers)
      .values({ customerId: c.id, fullName: "Ahmad Fikri", passportNo: "X7654321" })
      .returning();
    customerId = c.id;
    passengerId = p.id;
  });

  it("spells the amount out in Rupiah", () => {
    expect(terbilang(6_789_500)).toBe("enam juta tujuh ratus delapan puluh sembilan ribu lima ratus rupiah");
    expect(terbilang(1_011_111)).toBe("satu juta sebelas ribu seratus sebelas rupiah");
    expect(terbilang(1_000)).toBe("seribu rupiah");
    expect(terbilang(0)).toBe("");
  });

  it("carries the owner's signature, name and details", async () => {
    const d = await doc();
    expect(d.holder).toBe("Nama Pemilik Rekening");
    expect(d.sign!.image).toMatch(/^data:image\/png;base64,/);
    expect(d.sign!.lines.at(-1)).toContain("WA +62");
    await removeSignature();
    expect((await doc()).sign!.image).toBeNull();
    await saveSettings({ invoiceSigner: "" });
    expect((await doc()).sign).toBeNull();
    await saveSettings({ invoiceSigner: "Nama Pemilik Rekening" });
    await sign();
  });

  it("VOA: what is included, the steps, and the rate only when switched on", async () => {
    const db = await getDb();
    const [v] = await db
      .insert(schema.voaOrders)
      .values({ code: "VOA-DES26-901", customerId, pax: 2, rateUsd: 200, totalUsd: 400, status: "dokumen" })
      .returning();
    const t = await ensurePayToken({ voaId: v.id });
    let d = await docFor(t);
    expect(d.lines.map((l) => l.amount).slice(1)).toEqual(["Termasuk", "Termasuk"]);
    expect(d.guides[0].items).toHaveLength(4);
    expect(d.due.rupiah).toBeNull();
    await saveSettings({ invoiceRupiah: true, rates: { USD: 10_000, EGP: 300 } });
    d = await docFor(t);
    expect(d.due.rupiah).toContain("2.000.000");
    expect(d.due.words).toBe("dua juta rupiah");
    await saveSettings({ invoiceRupiah: false });
  });

  it("ticket: flights, transit, travellers and baggage, but no PNR or passport number", async () => {
    const db = await getDb();
    const [b] = await db
      .insert(schema.bookings)
      .values({
        code: "TKT-DES26-901",
        customerId,
        route: "CGK-CAI",
        airline: "Emirates",
        pnr: "ZZTOP9",
        status: "hold",
        sellPrice: 9_690_000,
        baggage: "2 x 23 kg, kabin 7 kg",
        segments: [
          { flightNo: "EK 357", airline: "Emirates", from: "CGK", to: "DXB", depart: "2026-12-13T17:45", arrive: "2026-12-13T23:00" },
          { flightNo: "EK 929", airline: "Emirates", from: "DXB", to: "CAI", depart: "2026-12-14T04:10", arrive: "2026-12-14T06:25" },
        ],
      })
      .returning();
    await db.insert(schema.bookingPassengers).values({ bookingId: b.id, passengerId });
    const t = await tokenFor({ bookingId: b.id });
    const d = await docFor(t);
    expect(d.trip!.flights).toHaveLength(2);
    expect(d.trip!.flights[0]).toMatchObject({ duration: "8j 15m", transit: "Transit di Dubai 5j 10m" });
    expect(d.trip!.facts.map((f) => f.value)).toContain("Ahmad Fikri");
    expect(d.due.words).toBe("sembilan juta enam ratus sembilan puluh ribu rupiah");
    expect(JSON.stringify(d)).not.toMatch(/ZZTOP9|X7654321/);
    await savePdf(t, "tiket");
    // Nothing to follow until the ticket is issued.
    expect(d.trackHref).toBeNull();
    await db.update(schema.bookings).set({ status: "issued" }).where(eq(schema.bookings.id, b.id));
    expect((await docFor(t)).trackHref).toMatch(/\/lacak\/TKT-DES26-901$/);
  });

  it("Visa Entry Student: papers, steps and shipping", async () => {
    const db = await getDb();
    const [s] = await db
      .insert(schema.studentVisas)
      .values({ code: "VES-DES26-901", customerId, passengerId, priceIdr: 1_200_000, status: "konfirmasi" })
      .returning();
    const t = await tokenFor({ studentVisaId: s.id });
    const d = await docFor(t);
    expect(d.billTo).toEqual(["Ibu Wardah", "Pemohon: Ahmad Fikri"]);
    expect(d.guides).toHaveLength(2);
    expect(JSON.stringify(d)).not.toContain("X7654321");
    await savePdf(t, "entry");
  });

  async function savePdf(t: string, name: string) {
    await rememberUnlock(t, "007");
    const body = Buffer.from(await (await pdf(t)).arrayBuffer());
    if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/${name}.pdf`, body);
    expect(body.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(1);
  }
});
