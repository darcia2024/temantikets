import { and, count, desc, eq, sql } from "drizzle-orm";
import { getDb, schema, type Db } from "@/db";
import type { Currency } from "@/db/schema";
import type { AgentRules, Settings } from "./settings";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Booking = typeof schema.bookings.$inferSelect;
type Voa = typeof schema.voaOrders.$inferSelect;

/** The active agent who brought this customer in, if any. */
export async function agentFor(tx: Tx, customerId: number) {
  const c = await tx.query.customers.findFirst({
    where: eq(schema.customers.id, customerId),
  });
  if (!c?.referredById) return null;
  const a = await tx.query.customers.findFirst({
    where: eq(schema.customers.id, c.referredById),
  });
  return a?.agentStatus === "aktif" ? a : null;
}

/** Ticket commission: a fixed amount per passenger, depending on one-way or return. */
export function ticketCommission(
  b: Pick<Booking, "tripType">,
  passengers: number,
  rules: AgentRules,
): number {
  const per =
    b.tripType === "return" ? rules.ticketReturnIdr : rules.ticketOnewayIdr;
  return Math.max(0, per) * Math.max(1, passengers);
}

/** Called when a ticket is issued. Safe to call twice. */
export async function awardBookingCommission(
  tx: Tx,
  b: Booking,
  settings: Settings,
): Promise<number> {
  const agent = await agentFor(tx, b.customerId);
  if (!agent) return 0;
  const [p] = await tx
    .select({ n: count() })
    .from(schema.bookingPassengers)
    .where(eq(schema.bookingPassengers.bookingId, b.id));
  const pax = Number(p?.n ?? 0);
  const amount = ticketCommission(b, pax, settings.agent);
  if (amount <= 0) return 0;
  const trip = b.tripType === "return" ? "pulang-pergi" : "sekali jalan";
  await tx
    .insert(schema.agentLedger)
    .values({
      agentId: agent.id,
      kind: "komisi",
      currency: "IDR",
      amount,
      bookingId: b.id,
      note: `Tiket ${b.code} · ${trip} · ${Math.max(1, pax)} orang`,
    })
    .onConflictDoNothing();
  return amount;
}

/** Called when a VOA order is paid off. Safe to call twice. */
export async function awardVoaCommission(
  tx: Tx,
  v: Voa,
  settings: Settings,
): Promise<number> {
  const agent = await agentFor(tx, v.customerId);
  if (!agent) return 0;
  const amount = Math.max(0, settings.agent.voaPerPaxUsd) * v.pax;
  if (amount <= 0) return 0;
  await tx
    .insert(schema.agentLedger)
    .values({
      agentId: agent.id,
      kind: "komisi",
      currency: "USD",
      amount,
      voaId: v.id,
      note: `VOA ${v.code} · ${v.pax} orang`,
    })
    .onConflictDoNothing();
  return amount;
}

/** Take back the commission of a refunded ticket. */
export async function reverseBookingCommission(
  tx: Tx,
  b: Booking,
): Promise<void> {
  const earned = await tx.query.agentLedger.findFirst({
    where: and(
      eq(schema.agentLedger.bookingId, b.id),
      eq(schema.agentLedger.kind, "komisi"),
    ),
  });
  if (!earned) return;
  await tx
    .insert(schema.agentLedger)
    .values({
      agentId: earned.agentId,
      kind: "batal",
      currency: earned.currency,
      amount: -earned.amount,
      bookingId: b.id,
      note: `Refund ${b.code}`,
    })
    .onConflictDoNothing();
}

export type AgentBalance = { IDR: number; USD: number };

export async function agentBalances(
  agentId?: number,
): Promise<Map<number, AgentBalance>> {
  const db = await getDb();
  const rows = await db
    .select({
      agentId: schema.agentLedger.agentId,
      currency: schema.agentLedger.currency,
      total: sql<string>`sum(${schema.agentLedger.amount})`,
    })
    .from(schema.agentLedger)
    .where(agentId ? eq(schema.agentLedger.agentId, agentId) : undefined)
    .groupBy(schema.agentLedger.agentId, schema.agentLedger.currency);
  const out = new Map<number, AgentBalance>();
  for (const r of rows) {
    const b = out.get(r.agentId) ?? { IDR: 0, USD: 0 };
    b[r.currency as "IDR" | "USD"] = Number(r.total);
    out.set(r.agentId, b);
  }
  return out;
}

export async function agentBalance(agentId: number): Promise<AgentBalance> {
  return (await agentBalances(agentId)).get(agentId) ?? { IDR: 0, USD: 0 };
}

export async function agentHistory(agentId: number, limit = 50) {
  const db = await getDb();
  return db
    .select()
    .from(schema.agentLedger)
    .where(eq(schema.agentLedger.agentId, agentId))
    .orderBy(desc(schema.agentLedger.createdAt), desc(schema.agentLedger.id))
    .limit(limit);
}

export const agentKindLabel: Record<string, string> = {
  komisi: "Komisi",
  batal: "Dibatalkan",
  cair: "Dicairkan",
  koreksi: "Koreksi",
};

export const agentStatusLabel: Record<string, string> = {
  menunggu: "Menunggu persetujuan",
  aktif: "Agen aktif",
  nonaktif: "Nonaktif",
};

export function fmtCommission(
  amount: number,
  currency: Currency | string,
): string {
  return currency === "USD"
    ? `$${amount.toLocaleString("en-US")}`
    : `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}
