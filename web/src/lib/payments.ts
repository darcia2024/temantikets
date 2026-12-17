import { and, eq, sql } from "drizzle-orm";
import { getDb, schema, type Db } from "@/db";
import { syncVoaCharge } from "./suppliers";
import type { Currency } from "@/db/schema";
import { newToken } from "./codes";
import { orderLines, type Reader } from "./ledger";
import { awardVoaCommission, reverseBookingCommission } from "./agents";
import { awardVoaPoints, reverseBookingPoints } from "./points";
import type { Settings } from "./settings";
import { fmtMoney } from "./money";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type PayTarget = {
  bookingId?: number;
  voaId?: number;
  studentVisaId?: number;
};
export type PaymentKind = "dp" | "pelunasan" | "penuh" | "refund";

export type NewPayment = {
  kind: PaymentKind;
  method: "transfer" | "tunai" | "gateway" | "poin";
  currency: Currency;
  amount: number;
  receivedBy?: string;
  /** When the money came in; now when left out. */
  receivedAt?: Date;
  note?: string | null;
};

/**
 * Insert a payment and move the order forward when it matches the next step.
 * Returns the row and a short note about any status change.
 */
export async function insertPayment(tx: Tx, target: PayTarget, p: NewPayment, settings: Settings) {
  const [payment] = await tx
    .insert(schema.payments)
    .values({
      bookingId: target.bookingId ?? null,
      voaId: target.voaId ?? null,
      studentVisaId: target.studentVisaId ?? null,
      kind: p.kind,
      method: p.method,
      currency: p.currency,
      amount: p.amount,
      receivedBy: p.receivedBy ?? "owner",
      ...(p.receivedAt ? { receivedAt: p.receivedAt } : {}),
      receiptToken: newToken(),
      rates: settings.rates,
      note: p.note ?? null,
    })
    .returning();

  let moved = "";
  if (p.kind === "refund") return { payment, ...(await cancelForRefund(tx, target, settings)) };
  const bal = await orderBalance(target, settings, tx);
  // Without a price there is nothing to compare with, so trust the kind the owner picked.
  const settled = bal.due == null ? p.kind !== "dp" : bal.due === 0;
  const short = !settled && p.kind !== "dp" && bal.due ? ` Masih kurang ${fmtMoney(bal.due, bal.currency)}.` : "";
  if (target.bookingId && settled) {
    const b = await tx.query.bookings.findFirst({ where: eq(schema.bookings.id, target.bookingId) });
    if (b && (b.status === "hold" || b.status === "penawaran")) {
      await tx.update(schema.bookings).set({ status: "dibayar", updatedAt: new Date() }).where(eq(schema.bookings.id, b.id));
      moved = " Status booking jadi Dibayar.";
    }
  }
  if (target.voaId) {
    const v = await tx.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, target.voaId) });
    if (v && p.kind === "dp" && (v.status === "konfirmasi" || v.status === "dokumen")) {
      await tx.update(schema.voaOrders).set({ status: "dp", dpAt: payment.receivedAt, updatedAt: new Date() }).where(eq(schema.voaOrders.id, v.id));
      await syncVoaCharge(tx, v.id, settings);
      moved = v.payPlan === "akhir" ? " Status order jadi Diproses." : " Status order jadi DP masuk.";
    }
    if (v && p.kind !== "dp" && settled && v.status === "otb_terbit") {
      await tx.update(schema.voaOrders).set({ status: "lunas", updatedAt: new Date() }).where(eq(schema.voaOrders.id, v.id));
      await awardVoaPoints(tx, v, settings);
      await awardVoaCommission(tx, v, settings);
      moved = " Status order jadi Lunas.";
    }
  }
  if (target.studentVisaId && settled) {
    // Only once the papers are checked; money that comes in earlier leaves the order at "Cek berkas".
    const [s] = await tx
      .update(schema.studentVisas)
      .set({ status: "dibayar", paidAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.studentVisas.id, target.studentVisaId), eq(schema.studentVisas.status, "berkas")))
      .returning({ id: schema.studentVisas.id });
    if (s) moved = " Status order jadi Sudah dibayar.";
  }
  return { payment, moved: moved || short };
}

/**
 * A refund cancels the order: its status becomes Batal with reason "Refund", and what it earned
 * (points, agent commission) is taken back. What the customer did not get back stays as income,
 * worked out from the payments the owner records. The one exception is a refund that only
 * returns an overpayment: the order is still fully paid, so it carries on.
 */
async function cancelForRefund(tx: Tx, target: PayTarget, settings: Settings): Promise<{ moved: string; cancelledVoa?: number }> {
  const bal = await orderBalance(target, settings, tx);
  if (bal.total != null && bal.due === 0) return { moved: " Kelebihan bayar dikembalikan, order tetap jalan." };
  const now = new Date();
  const reason = "Refund";
  const note = " Order jadi Batal (refund), poin dan komisi agennya ditarik.";
  if (target.bookingId) {
    const [b] = await tx
      .update(schema.bookings)
      .set({ status: "batal", cancelReason: reason, updatedAt: now })
      .where(and(eq(schema.bookings.id, target.bookingId), sql`${schema.bookings.status} <> 'batal'`))
      .returning();
    if (!b) return { moved: "" };
    await reverseBookingPoints(tx, b);
    await reverseBookingCommission(tx, b);
    return { moved: note };
  }
  if (target.voaId) {
    const [v] = await tx
      .update(schema.voaOrders)
      .set({ status: "batal", cancelReason: reason, updatedAt: now })
      .where(and(eq(schema.voaOrders.id, target.voaId), sql`${schema.voaOrders.status} <> 'batal'`))
      .returning();
    if (!v) return { moved: "" };
    await tx.delete(schema.pointLedger).where(and(eq(schema.pointLedger.voaId, v.id), eq(schema.pointLedger.kind, "belanja")));
    await tx.delete(schema.agentLedger).where(and(eq(schema.agentLedger.voaId, v.id), eq(schema.agentLedger.kind, "komisi")));
    // The partner is still owed if the OK to Board was already issued.
    await syncVoaCharge(tx, v.id, settings);
    return { moved: note, cancelledVoa: v.id };
  }
  const [s] = await tx
    .update(schema.studentVisas)
    .set({ status: "batal", cancelReason: reason, issue: null, updatedAt: now })
    .where(and(eq(schema.studentVisas.id, target.studentVisaId!), sql`${schema.studentVisas.status} <> 'batal'`))
    .returning({ id: schema.studentVisas.id });
  return { moved: s ? " Order jadi Batal (refund)." : "" };
}

/** Rows of `payments` or `payment_proofs` that belong to this order. */
export function targetIs(
  t: typeof schema.payments | typeof schema.paymentProofs,
  target: PayTarget,
) {
  if (target.bookingId) return eq(t.bookingId, target.bookingId);
  if (target.studentVisaId) return eq(t.studentVisaId, target.studentVisaId);
  return eq(t.voaId, target.voaId!);
}

export type Balance = { currency: Currency; total: number | null; paid: number; due: number | null; over: number };

/** What an order costs, what has come in and what is left. Rules live in ledger.ts. */
export async function orderBalance(target: PayTarget, settings: Settings, reader?: Reader): Promise<Balance> {
  const [line] = await orderLines(settings, target, reader);
  if (!line) return { currency: "IDR", total: null, paid: 0, due: null, over: 0 };
  const { currency, total, paid, due, over } = line;
  return { currency, total, paid, due, over };
}

/**
 * After a payment was removed or refunded as a correction, step the order back
 * when its status no longer matches the money. Returns a note for the owner.
 */
export async function stepBack(tx: Tx, target: PayTarget, settings: Settings): Promise<string> {
  const bal = await orderBalance(target, settings, tx);
  if (bal.total == null || !bal.due) return "";
  const now = new Date();
  if (target.bookingId) {
    const b = await tx.query.bookings.findFirst({ where: eq(schema.bookings.id, target.bookingId) });
    if (b?.status !== "dibayar") return "";
    const status = b.pnr && b.timeLimitAt ? "hold" : "penawaran";
    await tx.update(schema.bookings).set({ status, updatedAt: now }).where(eq(schema.bookings.id, b.id));
    return ` Status booking kembali ke ${status === "hold" ? "HOLD" : "Penawaran"}.`;
  }
  if (target.voaId) {
    const v = await tx.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, target.voaId) });
    if (v?.status === "lunas") {
      await tx.update(schema.voaOrders).set({ status: "otb_terbit", updatedAt: now }).where(eq(schema.voaOrders.id, v.id));
      // Points and commission are earned when paid off, so they go back too.
      await tx.delete(schema.pointLedger).where(and(eq(schema.pointLedger.voaId, v.id), eq(schema.pointLedger.kind, "belanja")));
      await tx.delete(schema.agentLedger).where(and(eq(schema.agentLedger.voaId, v.id), eq(schema.agentLedger.kind, "komisi")));
      return " Status order kembali ke OTB terbit, poin dan komisinya ditarik.";
    }
    // An order that is paid at the end is allowed to be in progress without money.
    if (v?.status === "dp" && v.payPlan === "dp" && bal.paid <= 0) {
      const status = v.docsPassport && v.docsTicket ? "dokumen" : "konfirmasi";
      await tx.update(schema.voaOrders).set({ status, dpAt: null, updatedAt: now }).where(eq(schema.voaOrders.id, v.id));
      await syncVoaCharge(tx, v.id, settings);
      return " DP dibatalkan, status order ikut kembali.";
    }
    return "";
  }
  const [s] = await tx
    .update(schema.studentVisas)
    .set({ status: "berkas", paidAt: null, updatedAt: now })
    .where(and(eq(schema.studentVisas.id, target.studentVisaId!), eq(schema.studentVisas.status, "dibayar")))
    .returning({ id: schema.studentVisas.id });
  return s ? " Status order kembali ke Berkas lengkap." : "";
}

/** Make sure an order has a pay-link token and return it. */
export async function ensurePayToken(target: PayTarget): Promise<string> {
  const db = await getDb();
  const table = target.bookingId ? schema.bookings : target.studentVisaId ? schema.studentVisas : schema.voaOrders;
  const idCol = table.id;
  const rowId = (target.bookingId ?? target.studentVisaId ?? target.voaId)!;
  const [row] = await db.select({ token: table.payToken }).from(table).where(eq(idCol, rowId));
  if (row?.token) return row.token;
  const token = newToken();
  // Only set when still empty, so two clicks at once agree on one token.
  await db.update(table).set({ payToken: token }).where(and(eq(idCol, rowId), sql`${table.payToken} is null`));
  const [again] = await db.select({ token: table.payToken }).from(table).where(eq(idCol, rowId));
  return again?.token ?? token;
}
