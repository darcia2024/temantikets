/**
 * Sends every invoice to the owner's DAR Invoices dashboard (a separate website).
 *
 * The whole list goes out after each change that touches an order or its money, so a send that
 * failed is repaired by the next one and nothing has to be tracked per order. DAR keeps the list
 * apart from its own invoices and only shows it: amounts and payments are changed here.
 *
 * Off until DAR_SYNC_SECRET is set (the same value in both Vercel projects). Do not set it on a
 * computer: the local database would then replace the real list in DAR.
 */
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { darConnected } from "./dar-queue";
import { DEMO_SOURCE } from "./demo";
import { cashIdr, orderLines, type OrderLine, type Rates } from "./ledger";
import { ensurePayToken } from "./payments";
import { getSettings, type Settings } from "./settings";
import { STUDENT_VISA_NAME } from "./student-visa";
import { todayWib } from "./time";
import { appUrl } from "./wa";

export type DarInvoice = {
  id: string;
  reference: string;
  name: string;
  description: string;
  /** WIB date, YYYY-MM-DD. */
  date: string;
  /** Rupiah: money received at the rate of its day, plus what is still owed at today's rate. */
  gross: number;
  paid: number;
  payments: { date: string; amount: number }[];
  url: string;
  /** Only sent when the owner turned it on. */
  profit?: number;
};

export type DarSyncResult = { at: string; ok: boolean; count: number; error?: string };

const RESULT_KEY = "dar-sync";
export const darUrl = () => (process.env.DAR_INVOICES_URL ?? "https://invoicesus.vercel.app").replace(/\/$/, "");

type Pay = Omit<typeof schema.payments.$inferSelect, "note">;

/** Money per day it came in. A refund is taken off the newest payments first. */
function received(rows: Pay[], rates: Rates): DarInvoice["payments"] {
  const list: DarInvoice["payments"] = [];
  for (const p of rows) {
    let amount = cashIdr([p], rates);
    if (amount > 0) list.push({ date: todayWib(p.receivedAt), amount });
    while (amount < 0 && list.length) {
      const last = list[list.length - 1];
      const cut = Math.min(last.amount, -amount);
      last.amount -= cut;
      amount += cut;
      if (!last.amount) list.pop();
    }
  }
  return list;
}

function describe(l: OrderLine): string {
  const what =
    l.kind === "voa"
      ? `Visa on Arrival Mesir, ${l.detail}`
      : l.kind === "student"
        ? `${STUDENT_VISA_NAME}, atas nama ${l.detail}`
        : `Tiket pesawat ${l.detail}`;
  return l.status === "batal" ? `${what}. Order batal, ini uang yang tidak dikembalikan.` : what;
}

/** Every order that has an invoice. Quotes nobody accepted, unpaid cancellations and sample data stay out. */
export async function darInvoices(settings: Settings): Promise<DarInvoice[]> {
  const db = await getDb();
  const lines = await orderLines(settings);
  const demo = new Set(
    (
      await db
        .select({ id: schema.customers.id })
        .from(schema.customers)
        .where(eq(schema.customers.source, DEMO_SOURCE))
    ).map((c) => c.id),
  );
  const pays = new Map<string, Pay[]>();
  for (const p of await db.select().from(schema.payments).orderBy(asc(schema.payments.receivedAt), asc(schema.payments.id))) {
    const key = p.bookingId ? `tiket${p.bookingId}` : p.voaId ? `voa${p.voaId}` : `student${p.studentVisaId}`;
    pays.set(key, [...(pays.get(key) ?? []), p]);
  }

  const tokens = new Map<string, string | null>();
  for (const [kind, table] of [
    ["tiket", schema.bookings],
    ["voa", schema.voaOrders],
    ["student", schema.studentVisas],
  ] as const) {
    for (const r of await db.select({ id: table.id, token: table.payToken }).from(table)) tokens.set(kind + r.id, r.token);
  }

  const out: DarInvoice[] = [];
  for (const l of lines) {
    if (demo.has(l.customerId) || l.total == null) continue;
    const payments = received(pays.get(l.kind + l.id) ?? [], settings.rates);
    const paid = payments.reduce((s, p) => s + p.amount, 0);
    if (!paid && (l.status === "batal" || (l.kind === "tiket" && l.status === "penawaran"))) continue;
    const gross = paid + l.dueIdr;
    if (gross <= 0) continue;
    const target =
      l.kind === "tiket" ? { bookingId: l.id } : l.kind === "voa" ? { voaId: l.id } : { studentVisaId: l.id };
    out.push({
      id: `tmt-${l.code}`,
      reference: `INV-${l.code}`,
      name: l.customer,
      description: describe(l),
      date: todayWib(l.createdAt),
      gross,
      paid,
      payments,
      url: appUrl(`/invoice/${tokens.get(l.kind + l.id) ?? (await ensurePayToken(target))}`),
      ...(settings.darProfit && l.costIdr != null ? { profit: gross - l.costIdr - l.commissionIdr } : {}),
    });
  }
  return out;
}

async function send(): Promise<DarSyncResult> {
  // Taken before reading, so of two sends at once DAR keeps the one that read last.
  const now = new Date();
  const result = { at: now.toISOString(), ok: false, count: 0 };
  try {
    const invoices = await darInvoices(await getSettings());
    const res = await fetch(`${darUrl()}/api/temantiket-invoices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.DAR_SYNC_SECRET}`,
      },
      body: JSON.stringify({ at: now.getTime(), invoices }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (res.ok) return { ...result, ok: true, count: invoices.length };
    const error =
      res.status === 401
        ? "Kode rahasianya beda dengan yang di DAR."
        : res.status === 404
          ? "Halaman penerima di DAR belum ada. Deploy DAR dulu."
          : res.status === 503
            ? "DAR belum siap. Cek DAR_SYNC_SECRET di project Vercel DAR."
            : `DAR menjawab dengan error ${res.status}.`;
    return { ...result, error };
  } catch (err) {
    console.error("DAR sync failed", err);
    return { ...result, error: "DAR tidak bisa dihubungi." };
  }
}

/** Send now and remember how it went. Never throws: an order must not fail because DAR is down. */
export async function syncDar(): Promise<DarSyncResult | null> {
  if (!darConnected()) return null;
  const value = await send();
  try {
    const db = await getDb();
    await db
      .insert(schema.settings)
      .values({ key: RESULT_KEY, value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
  } catch (err) {
    console.error("DAR sync result not saved", err);
  }
  return value;
}

export async function lastDarSync(): Promise<DarSyncResult | null> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, RESULT_KEY) });
  return (row?.value as DarSyncResult) ?? null;
}
