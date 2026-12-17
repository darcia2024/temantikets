import { and, count, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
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
  // One fixed amount per order, however many people travel on it.
  const amount = Math.max(0, settings.agent.voaPerPaxUsd);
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

export type CommissionSummary = { earned: AgentBalance; paidOut: AgentBalance; balance: AgentBalance };

/**
 * Totals from an agent's ledger rows. Always earned - paidOut = balance:
 * commission taken back (batal) and corrections change "earned", only payouts (cair) change "paidOut".
 */
export function commissionSummary(rows: { kind: string; currency: string; amount: number }[]): CommissionSummary {
  const out: CommissionSummary = { earned: { IDR: 0, USD: 0 }, paidOut: { IDR: 0, USD: 0 }, balance: { IDR: 0, USD: 0 } };
  for (const r of rows) {
    const cur = r.currency as "IDR" | "USD";
    if (r.kind === "cair") out.paidOut[cur] -= r.amount;
    else out.earned[cur] += r.amount;
    out.balance[cur] += r.amount;
  }
  return out;
}

export type OrderCommission = {
  customerId: number;
  code: string;
  currency: "IDR" | "USD";
  amount: number;
  /** "masuk" = in the ledger; "menunggu" = arrives when the ticket is issued or the VOA paid off */
  state: "masuk" | "menunggu";
};

/** Commission per order of the agent's customers, keyed "tiket:12" / "voa:7". */
export async function orderCommissions(agentId: number, rules: AgentRules): Promise<Map<string, OrderCommission>> {
  const db = await getDb();
  const out = new Map<string, OrderCommission>();
  const customers = await db
    .select({ id: schema.customers.id })
    .from(schema.customers)
    .where(eq(schema.customers.referredById, agentId));
  const ids = customers.map((c) => c.id);
  if (!ids.length) return out;
  const bookings = await db
    .select()
    .from(schema.bookings)
    .where(and(inArray(schema.bookings.customerId, ids), notInArray(schema.bookings.status, ["penawaran", "batal"])));
  const voas = await db
    .select()
    .from(schema.voaOrders)
    .where(and(inArray(schema.voaOrders.customerId, ids), notInArray(schema.voaOrders.status, ["batal"])));
  const ledger = await db.select().from(schema.agentLedger).where(eq(schema.agentLedger.agentId, agentId));
  const pax = bookings.length
    ? await db
        .select({ id: schema.bookingPassengers.bookingId, n: count() })
        .from(schema.bookingPassengers)
        .where(inArray(schema.bookingPassengers.bookingId, bookings.map((b) => b.id)))
        .groupBy(schema.bookingPassengers.bookingId)
    : [];
  const paxOf = new Map(pax.map((p) => [p.id, Number(p.n)]));

  const add = (key: string, rows: typeof ledger, base: { customerId: number; code: string }, expected: { currency: "IDR" | "USD"; amount: number } | null) => {
    if (rows.length) {
      const amount = rows.reduce((s, r) => s + r.amount, 0);
      if (amount > 0) out.set(key, { ...base, currency: rows[0].currency as "IDR" | "USD", amount, state: "masuk" });
    } else if (expected && expected.amount > 0) {
      out.set(key, { ...base, ...expected, state: "menunggu" });
    }
  };
  for (const b of bookings)
    add(
      `tiket:${b.id}`,
      ledger.filter((l) => l.bookingId === b.id),
      { customerId: b.customerId, code: b.code },
      b.status === "hold" || b.status === "dibayar"
        ? { currency: "IDR", amount: ticketCommission(b, paxOf.get(b.id) ?? 0, rules) }
        : null,
    );
  for (const v of voas)
    add(
      `voa:${v.id}`,
      ledger.filter((l) => l.voaId === v.id),
      { customerId: v.customerId, code: v.code },
      ["konfirmasi", "dokumen", "dp", "otb_terbit"].includes(v.status)
        ? { currency: "USD", amount: Math.max(0, rules.voaPerPaxUsd) }
        : null,
    );
  return out;
}

/** "Rp200.000", "$30" or "Rp200.000 + $30". */
export function fmtBoth(m: AgentBalance): string {
  if (!m.USD) return fmtCommission(m.IDR, "IDR");
  if (!m.IDR) return fmtCommission(m.USD, "USD");
  return `${fmtCommission(m.IDR, "IDR")} + ${fmtCommission(m.USD, "USD")}`;
}

export function sumCommissions(items: Iterable<{ currency: "IDR" | "USD"; amount: number }>): AgentBalance {
  const m = { IDR: 0, USD: 0 };
  for (const i of items) m[i.currency] += i.amount;
  return m;
}

export const agentKindLabel: Record<string, string> = {
  komisi: "Komisi",
  level: "Bonus level",
  jemput: "Fee jemput",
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
