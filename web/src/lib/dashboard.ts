import { and, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { monthRange, salesByAirline, shiftMonth } from "./reports";
import type { Settings } from "./settings";
import { convert } from "./suppliers";

export type MonthKpi = {
  cashIn: number; // Rupiah received (refunds subtracted)
  ticketRevenue: number;
  ticketMargin: number;
  tickets: number;
  voaPax: number;
  voaIdr: number;
  requests: number;
};

/** Key numbers for one month, with the same rules as the Laporan page. */
export async function monthKpi(
  ym: string,
  rates: Settings["rates"],
): Promise<MonthKpi> {
  const db = await getDb();
  const { start, end } = monthRange(ym);
  const [bookings, voas, payments, [req]] = await Promise.all([
    db
      .select({
        airline: schema.bookings.airline,
        status: schema.bookings.status,
        currency: schema.bookings.currency,
        sellPrice: schema.bookings.sellPrice,
        costPrice: schema.bookings.costPrice,
        cancelReason: schema.bookings.cancelReason,
        requestId: schema.bookings.requestId,
      })
      .from(schema.bookings)
      .where(
        and(
          gte(schema.bookings.createdAt, start),
          lt(schema.bookings.createdAt, end),
        ),
      ),
    db
      .select({
        totalUsd: schema.voaOrders.totalUsd,
        pax: schema.voaOrders.pax,
      })
      .from(schema.voaOrders)
      .where(
        and(
          gte(schema.voaOrders.createdAt, start),
          lt(schema.voaOrders.createdAt, end),
          ne(schema.voaOrders.status, "batal"),
        ),
      ),
    db
      .select({
        kind: schema.payments.kind,
        currency: schema.payments.currency,
        amount: schema.payments.amount,
      })
      .from(schema.payments)
      .where(
        and(
          gte(schema.payments.receivedAt, start),
          lt(schema.payments.receivedAt, end),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.ticketRequests)
      .where(
        and(
          gte(schema.ticketRequests.createdAt, start),
          lt(schema.ticketRequests.createdAt, end),
        ),
      ),
  ]);
  const airlines = salesByAirline(bookings, rates);
  return {
    cashIn: payments.reduce(
      (s, p) =>
        s +
        (p.kind === "refund" ? -1 : 1) *
          convert(p.amount, p.currency, "IDR", rates),
      0,
    ),
    ticketRevenue: airlines.reduce((s, a) => s + a.revenueIdr, 0),
    ticketMargin: airlines.reduce((s, a) => s + a.marginIdr, 0),
    tickets: airlines.reduce((s, a) => s + a.tickets, 0),
    voaPax: voas.reduce((s, v) => s + v.pax, 0),
    voaIdr: voas.reduce(
      (s, v) => s + convert(v.totalUsd ?? 0, "USD", "IDR", rates),
      0,
    ),
    requests: req?.n ?? 0,
  };
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** Money received per month for the last `n` months (oldest first), in Rupiah. */
export async function cashInByMonth(
  ym: string,
  n: number,
  rates: Settings["rates"],
) {
  const db = await getDb();
  const first = shiftMonth(ym, -(n - 1));
  const { start } = monthRange(first);
  const { end } = monthRange(ym);
  const rows = await db
    .select({
      kind: schema.payments.kind,
      currency: schema.payments.currency,
      amount: schema.payments.amount,
      at: schema.payments.receivedAt,
    })
    .from(schema.payments)
    .where(
      and(
        gte(schema.payments.receivedAt, start),
        lt(schema.payments.receivedAt, end),
      ),
    );
  return Array.from({ length: n }, (_, i) => {
    const key = shiftMonth(first, i);
    const r = monthRange(key);
    const total = rows
      .filter((p) => p.at >= r.start && p.at < r.end)
      .reduce(
        (s, p) =>
          s +
          (p.kind === "refund" ? -1 : 1) *
            convert(p.amount, p.currency, "IDR", rates),
        0,
      );
    return { key, label: MONTHS[Number(key.slice(5)) - 1], total };
  });
}

/** Top agents this month by commission (Rupiah; VOA dollars converted). */
export async function topAgents(
  ym: string,
  rates: Settings["rates"],
  limit = 5,
) {
  const db = await getDb();
  const { start, end } = monthRange(ym);
  const rows = await db
    .select({
      id: schema.customers.id,
      name: schema.customers.name,
      currency: schema.agentLedger.currency,
      amount: schema.agentLedger.amount,
    })
    .from(schema.agentLedger)
    .innerJoin(
      schema.customers,
      eq(schema.customers.id, schema.agentLedger.agentId),
    )
    .where(
      and(
        eq(schema.agentLedger.kind, "komisi"),
        gte(schema.agentLedger.createdAt, start),
        lt(schema.agentLedger.createdAt, end),
      ),
    );
  const map = new Map<
    number,
    { id: number; name: string; idr: number; orders: number }
  >();
  for (const r of rows) {
    const a = map.get(r.id) ?? { id: r.id, name: r.name, idr: 0, orders: 0 };
    a.idr += convert(r.amount, r.currency, "IDR", rates);
    a.orders++;
    map.set(r.id, a);
  }
  return [...map.values()].sort((a, b) => b.idr - a.idr).slice(0, limit);
}

const ENTITY: Record<string, string> = {
  booking: "Tiket",
  voa: "VOA",
  student_visa: "Visa student",
  customer: "Customer",
  payment: "Pembayaran",
  settings: "Pengaturan",
  agent_ledger: "Komisi agen",
  request: "Request",
  supplier: "Supplier",
  payment_proof: "Bukti transfer",
  booking_change: "Reschedule/refund",
};

/** Latest changes from the audit log, in plain words. */
export async function recentActivity(limit = 8) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.auditLog)
    .where(inArray(schema.auditLog.entity, Object.keys(ENTITY)))
    .orderBy(desc(schema.auditLog.createdAt))
    .limit(limit);
  return rows.map((r) => {
    const action = r.action
      .replace(/^status:(\w+)->(\w+)$/, "status $1 → $2")
      .replace(/^mandub:(\w+)->(\w+)$/, "Mandub: $1 → $2")
      .replace(/^agent:/, "agen ")
      .replace("create", "dibuat")
      .replace("update", "diubah")
      .replace("delete", "dihapus")
      .replace("login_link", "link login dikirim");
    const href =
      r.entity === "booking" && r.entityId
        ? `/admin/tiket/${r.entityId}`
        : r.entity === "voa" && r.entityId
          ? `/admin/voa/${r.entityId}`
          : r.entity === "student_visa" && r.entityId
            ? `/admin/visa-student/${r.entityId}`
          : r.entity === "customer" && r.entityId
            ? `/admin/customer/${r.entityId}`
            : null;
    return {
      id: r.id,
      at: r.createdAt,
      who: r.actor,
      what: `${ENTITY[r.entity] ?? r.entity}${r.entityId ? ` #${r.entityId}` : ""}`,
      action,
      href,
    };
  });
}

/** Percentage change, or null when there is nothing to compare with. */
export function delta(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / Math.abs(before)) * 100);
}
