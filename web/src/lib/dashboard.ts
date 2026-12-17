import { and, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { cashIdr, totals, type OrderLine } from "./ledger";
import { monthRange, shiftMonth } from "./reports";
import type { Settings } from "./settings";
import { convert } from "./suppliers";

export type MonthKpi = {
  cashIn: number; // Rupiah received (refunds subtracted, points excluded)
  salesIdr: number;
  marginIdr: number; // tickets and VOA
  tickets: number;
  voaPax: number;
  requests: number;
};

/** Key numbers for one month. `lines` is the full order book. */
export async function monthKpi(ym: string, rates: Settings["rates"], lines: OrderLine[]): Promise<MonthKpi> {
  const db = await getDb();
  const { start, end } = monthRange(ym);
  const [voas, payments, [req]] = await Promise.all([
    db
      .select({ pax: schema.voaOrders.pax })
      .from(schema.voaOrders)
      .where(
        and(
          gte(schema.voaOrders.createdAt, start),
          lt(schema.voaOrders.createdAt, end),
          ne(schema.voaOrders.status, "batal"),
        ),
      ),
    db
      .select()
      .from(schema.payments)
      .where(and(gte(schema.payments.receivedAt, start), lt(schema.payments.receivedAt, end))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.ticketRequests)
      .where(and(gte(schema.ticketRequests.createdAt, start), lt(schema.ticketRequests.createdAt, end))),
  ]);
  const month = lines.filter((l) => l.createdAt >= start && l.createdAt < end);
  const sum = totals(month);
  return {
    cashIn: cashIdr(payments, rates),
    salesIdr: sum.salesIdr,
    marginIdr: sum.marginIdr,
    tickets: month.filter((l) => l.kind === "tiket" && l.sale).length,
    voaPax: voas.reduce((n, v) => n + v.pax, 0),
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
    .select()
    .from(schema.payments)
    .where(and(gte(schema.payments.receivedAt, start), lt(schema.payments.receivedAt, end)));
  return Array.from({ length: n }, (_, i) => {
    const key = shiftMonth(first, i);
    const r = monthRange(key);
    const total = cashIdr(rows.filter((p) => p.receivedAt >= r.start && p.receivedAt < r.end), rates);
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
      kind: schema.agentLedger.kind,
    })
    .from(schema.agentLedger)
    .innerJoin(
      schema.customers,
      eq(schema.customers.id, schema.agentLedger.agentId),
    )
    .where(
      and(
        // Commission minus what was taken back when an order was cancelled.
        inArray(schema.agentLedger.kind, ["komisi", "batal"]),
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
    if (r.kind === "komisi") a.orders++;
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
