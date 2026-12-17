import { and, eq, sql } from "drizzle-orm";
import { getDb, schema, type Db } from "@/db";
import type { Currency } from "@/db/schema";
import type { Settings } from "./settings";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Convert between IDR/USD/EGP using the owner's rates (Rupiah per unit). */
export function convert(amount: number, from: Currency, to: Currency, rates: Settings["rates"]): number {
  if (from === to) return amount;
  const idr = from === "IDR" ? amount : amount * rates[from];
  const out = to === "IDR" ? idr : idr / rates[to];
  return Math.round(out * 100) / 100;
}

export async function supplierBalances(): Promise<Map<number, number>> {
  const db = await getDb();
  const rows = await db
    .select({ supplierId: schema.supplierLedger.supplierId, balance: sql<string>`sum(${schema.supplierLedger.amount})` })
    .from(schema.supplierLedger)
    .groupBy(schema.supplierLedger.supplierId);
  return new Map(rows.map((r) => [r.supplierId, Number(r.balance)]));
}

/**
 * Charge a booking's cost against its supplier deposit, once.
 * Returns a note when it could not charge, so the caller can tell the owner.
 */
export async function chargeBooking(
  tx: Tx,
  b: typeof schema.bookings.$inferSelect,
  rates: Settings["rates"],
): Promise<string | null> {
  if (!b.supplierId) return null;
  if (b.costPrice == null) return "Harga modal kosong, deposit supplier belum dipotong.";
  const supplier = await tx.query.suppliers.findFirst({ where: eq(schema.suppliers.id, b.supplierId) });
  if (!supplier) return null;
  const amount = convert(b.costPrice, b.currency, supplier.currency, rates);
  await tx
    .insert(schema.supplierLedger)
    .values({ supplierId: supplier.id, bookingId: b.id, kind: "potong", amount: -amount, note: `Issued ${b.code}` })
    .onConflictDoNothing();
  return null;
}

/** A VOA order is owed to its partner once work on the OK to Board has started. */
const STARTED = ["dp", "otb_terbit", "lunas", "dijemput", "selesai"];

/**
 * Keep the partner's charge for one VOA order in line with the order: its cost per person
 * times the number of people, owed to the partner once work started. A cancelled order,
 * no partner or no known cost leaves no charge. Returns a note when the cost is missing.
 */
export async function syncVoaCharge(tx: Tx | Db, voaId: number, settings: Settings): Promise<string | null> {
  const v = await tx.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, voaId) });
  if (!v) return null;
  const charge = and(eq(schema.supplierLedger.voaId, voaId), eq(schema.supplierLedger.kind, "potong"));
  // A cancelled order stays owed only when the partner already issued the OK to Board.
  const started =
    v.status === "batal" ? v.otbIssuedAt != null : v.dpAt != null || STARTED.includes(v.status);
  const perPax = v.costUsdPerPax ?? settings.voaCostUsd;
  const partner = v.partnerId
    ? await tx.query.suppliers.findFirst({ where: eq(schema.suppliers.id, v.partnerId) })
    : null;
  if (!partner || !started || perPax == null) {
    await tx.delete(schema.supplierLedger).where(charge);
    return partner && started ? "Modal VOA belum diisi, utang ke partner belum tercatat." : null;
  }
  const amount = -convert(perPax * v.pax, "USD", partner.currency, settings.rates);
  const note = `OK to Board ${v.code}, ${v.pax} orang`;
  const [row] = await tx.select({ id: schema.supplierLedger.id }).from(schema.supplierLedger).where(charge);
  if (row)
    await tx
      .update(schema.supplierLedger)
      .set({ supplierId: partner.id, amount, note })
      .where(eq(schema.supplierLedger.id, row.id));
  else
    await tx
      .insert(schema.supplierLedger)
      .values({ supplierId: partner.id, voaId, kind: "potong", amount, note });
  return null;
}