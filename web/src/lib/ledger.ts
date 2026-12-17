/**
 * The one place money is calculated. Order pages, pay links, the member area, the order book,
 * Kas, Laporan and the dashboard all read these figures, so they cannot disagree.
 *
 * Rules
 *  - Billed      = price of the order, plus reschedule / name change fees on tickets.
 *  - Paid        = payments minus refunds, each converted at the rate of the day it came in.
 *  - Due         = billed - paid (never below zero; a cancelled order owes nothing).
 *  - Ticket margin = billed - (cost + airline fees) - agent commission - points discount.
 *  - VOA margin    = billed - (cost per person x people + pickup team) - agent commission - points discount.
 *    The cost per person is per order or the default in Kas; until one exists VOA has no margin.
 *  - Visa student margin = billed - cost - points discount, once the cost is typed in.
 *  - A cancelled order earns the money it kept (points excluded) minus what was already spent:
 *    the supplier deposit for a ticket, the partner charge for a VOA whose OK to Board was issued.
 *    A cancelled visa student is left out: whether its cost was spent is not recorded.
 *  - Margins are for owner pages only.
 *  - Redeemed points settle an order but are not money.
 */
import { eq, inArray } from "drizzle-orm";
import { getDb, schema, type Db } from "@/db";
import type { Currency, PayPlan } from "@/db/schema";
import type { Settings } from "./settings";
import { convert } from "./suppliers";

export type Rates = Settings["rates"];
export type Reader = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
export type OrderKind = "tiket" | "voa" | "student";

export type PayRow = {
  kind: string;
  method: string;
  currency: Currency;
  amount: number;
  rates?: Rates | null;
};

const round = (n: number) => Math.round(n * 100) / 100;
const signed = (p: PayRow) => (p.kind === "refund" ? -p.amount : p.amount);

/** What has been settled on an order, in the order's currency. */
export function paidIn(rows: PayRow[], currency: Currency, rates: Rates): number {
  return round(rows.reduce((s, p) => s + convert(signed(p), p.currency, currency, p.rates ?? rates), 0));
}

/** Real money in minus refunds, in Rupiah. Redeemed points are not money. */
export function cashIdr(rows: PayRow[], rates: Rates): number {
  return Math.round(
    rows.reduce((s, p) => (p.method === "poin" ? s : s + convert(signed(p), p.currency, "IDR", p.rates ?? rates)), 0),
  );
}

export function settle(total: number | null, paid: number, cancelled: boolean) {
  if (total == null) return { due: null, over: 0 };
  if (cancelled) return { due: 0, over: 0 };
  // A few cents left over from converting currencies is not a debt.
  const rest = round(total - paid);
  const dust = total >= 1000 ? 1 : 0.01;
  return { due: rest > dust ? rest : 0, over: rest < -dust ? round(-rest) : 0 };
}

export type Change = { kind: string; status: string; airlineFee: number | null; serviceFee: number | null };

/** Extra fees of reschedules and name changes that were not withdrawn. */
export function changeFees(changes: Change[]) {
  const live = changes.filter((c) => c.status !== "batal" && c.kind !== "refund");
  const airline = round(live.reduce((s, c) => s + (c.airlineFee ?? 0), 0));
  const service = round(live.reduce((s, c) => s + (c.serviceFee ?? 0), 0));
  return { airline, billed: round(airline + service) };
}

/** A ticket is a sale once money is committed; a VOA or visa order once it exists. */
const TICKET_SOLD = ["dibayar", "issued", "berangkat", "selesai", "perubahan"];

export type OrderLine = {
  kind: OrderKind;
  id: number;
  code: string;
  customerId: number;
  customer: string;
  detail: string;
  airline: string | null;
  status: string;
  /** VOA only: deposit first, or everything at the end. */
  payPlan?: PayPlan;
  createdAt: Date;
  currency: Currency;
  total: number | null;
  paid: number;
  due: number | null;
  over: number;
  /** Counts as a sale in reports. */
  sale: boolean;
  totalIdr: number;
  paidIdr: number;
  dueIdr: number;
  costIdr: number | null;
  /** VOA only: part of the cost that is our own team picking the customer up. */
  pickupIdr: number;
  commissionIdr: number;
  discountIdr: number;
  /** A cancelled order: the money it kept, in Rupiah at each payment's own rate (as in Kas). */
  keptIdr: number;
  marginIdr: number | null;
};

export type OrderFilter = { customerId?: number; bookingId?: number; voaId?: number; studentVisaId?: number };

const byOrder = <T>(rows: T[], key: (r: T) => number | null) => {
  const map = new Map<number, T[]>();
  for (const r of rows) {
    const k = key(r);
    if (k != null) map.set(k, [...(map.get(k) ?? []), r]);
  }
  return map;
};

/** Every order (or one, or one customer's) with its money worked out. Newest first. */
export async function orderLines(settings: Settings, filter: OrderFilter = {}, reader?: Reader): Promise<OrderLine[]> {
  const db = (reader ?? (await getDb())) as Db;
  const { rates } = settings;
  const one = filter.bookingId ?? filter.voaId ?? filter.studentVisaId;
  const want = (id: number | undefined) => one === undefined || id !== undefined;
  const c = schema.customers;

  // One query at a time: inside a transaction there is only one connection.
  const bookings = want(filter.bookingId)
    ? await db
        .select({ o: schema.bookings, customer: c.name })
        .from(schema.bookings)
        .innerJoin(c, eq(c.id, schema.bookings.customerId))
        .where(
          filter.bookingId
            ? eq(schema.bookings.id, filter.bookingId)
            : filter.customerId
              ? eq(schema.bookings.customerId, filter.customerId)
              : undefined,
        )
    : [];
  const voas = want(filter.voaId)
    ? await db
        .select({ o: schema.voaOrders, customer: c.name })
        .from(schema.voaOrders)
        .innerJoin(c, eq(c.id, schema.voaOrders.customerId))
        .where(
          filter.voaId
            ? eq(schema.voaOrders.id, filter.voaId)
            : filter.customerId
              ? eq(schema.voaOrders.customerId, filter.customerId)
              : undefined,
        )
    : [];
  const students = want(filter.studentVisaId)
    ? await db
        .select({ o: schema.studentVisas, customer: c.name, student: schema.passengers.fullName })
        .from(schema.studentVisas)
        .innerJoin(c, eq(c.id, schema.studentVisas.customerId))
        .innerJoin(schema.passengers, eq(schema.passengers.id, schema.studentVisas.passengerId))
        .where(
          filter.studentVisaId
            ? eq(schema.studentVisas.id, filter.studentVisaId)
            : filter.customerId
              ? eq(schema.studentVisas.customerId, filter.customerId)
              : undefined,
        )
    : [];

  const bIds = bookings.map((r) => r.o.id);
  const vIds = voas.map((r) => r.o.id);
  const sIds = students.map((r) => r.o.id);
  const p = schema.payments;
  const a = schema.agentLedger;

  const bPays = bIds.length ? await db.select().from(p).where(inArray(p.bookingId, bIds)) : [];
  const vPays = vIds.length ? await db.select().from(p).where(inArray(p.voaId, vIds)) : [];
  const sPays = sIds.length ? await db.select().from(p).where(inArray(p.studentVisaId, sIds)) : [];
  const changes = bIds.length
    ? await db.select().from(schema.bookingChanges).where(inArray(schema.bookingChanges.bookingId, bIds))
    : [];
  const bCommission = bIds.length ? await db.select().from(a).where(inArray(a.bookingId, bIds)) : [];
  const vCommission = vIds.length ? await db.select().from(a).where(inArray(a.voaId, vIds)) : [];
  const deposit = bIds.length
    ? await db
        .select({
          bookingId: schema.supplierLedger.bookingId,
          amount: schema.supplierLedger.amount,
          currency: schema.suppliers.currency,
        })
        .from(schema.supplierLedger)
        .innerJoin(schema.suppliers, eq(schema.suppliers.id, schema.supplierLedger.supplierId))
        .where(inArray(schema.supplierLedger.bookingId, bIds))
    : [];

  const payB = byOrder(bPays, (r) => r.bookingId);
  const payV = byOrder(vPays, (r) => r.voaId);
  const payS = byOrder(sPays, (r) => r.studentVisaId);
  const chg = byOrder(changes, (r) => r.bookingId);
  const comB = byOrder(bCommission, (r) => r.bookingId);
  const comV = byOrder(vCommission, (r) => r.voaId);
  const dep = byOrder(deposit, (r) => r.bookingId);

  const idr = (n: number, cur: Currency) => Math.round(convert(n, cur, "IDR", rates));
  const money = (currency: Currency, total: number | null, pays: PayRow[], cancelled: boolean) => {
    const paid = paidIn(pays, currency, rates);
    const { due, over } = settle(total, paid, cancelled);
    return {
      currency,
      total,
      paid,
      due,
      over,
      // Valued at today's rate so billed = paid + due in the order book.
      totalIdr: total == null || cancelled ? 0 : idr(total, currency),
      paidIdr: idr(paid, currency),
      dueIdr: due == null ? 0 : idr(due, currency),
      discountIdr: idr(paidIn(pays.filter((x) => x.method === "poin"), currency, rates), currency),
      keptIdr: cancelled ? cashIdr(pays, rates) : 0,
    };
  };
  const commission = (rows: { currency: Currency; amount: number; kind: string }[] = []) =>
    rows
      .filter((r) => r.kind === "komisi" || r.kind === "batal")
      .reduce((s, r) => s + idr(r.amount, r.currency), 0);

  const lines: OrderLine[] = [];
  for (const { o, customer } of bookings) {
    const fees = changeFees(chg.get(o.id) ?? []);
    const cancelled = o.status === "batal";
    const total = o.sellPrice == null ? null : round(o.sellPrice + fees.billed);
    const m = money(o.currency, total, payB.get(o.id) ?? [], cancelled);
    const sale = TICKET_SOLD.includes(o.status);
    const commissionIdr = commission(comB.get(o.id));
    let costIdr: number | null = o.costPrice == null ? null : idr(o.costPrice + fees.airline, o.currency);
    let marginIdr: number | null = null;
    if (cancelled) {
      // What we kept, minus what the supplier kept.
      costIdr = -(dep.get(o.id) ?? []).reduce((s, d) => s + idr(d.amount, d.currency), 0) || 0;
      marginIdr = m.keptIdr - costIdr - commissionIdr;
    } else if (sale && costIdr != null && total != null) {
      marginIdr = m.totalIdr - costIdr - commissionIdr - m.discountIdr;
    }
    lines.push({
      kind: "tiket",
      id: o.id,
      code: o.code,
      customerId: o.customerId,
      customer,
      detail: [o.route.replace("-", " → "), o.airline].filter(Boolean).join(" · "),
      airline: o.airline,
      status: o.status,
      createdAt: o.createdAt,
      sale,
      costIdr,
      pickupIdr: 0,
      commissionIdr,
      marginIdr,
      ...m,
    });
  }
  for (const { o, customer } of voas) {
    const cancelled = o.status === "batal";
    const m = money("USD", o.totalUsd, payV.get(o.id) ?? [], cancelled);
    const commissionIdr = commission(comV.get(o.id));
    const pickupIdr = o.pickupTeam && !cancelled ? (o.pickupFeeIdr ?? 0) + (o.pickupTransportIdr ?? 0) : 0;
    const costPerPax = o.costUsdPerPax ?? settings.voaCostUsd;
    // Cancelled after OK to Board: the partner was already paid for it (same rule as syncVoaCharge).
    const spent = cancelled && o.otbIssuedAt != null;
    const partnerIdr = costPerPax == null ? null : idr(costPerPax * o.pax, "USD");
    const costIdr = cancelled ? (spent ? partnerIdr : 0) : partnerIdr == null ? null : partnerIdr + pickupIdr;
    lines.push({
      kind: "voa",
      id: o.id,
      code: o.code,
      customerId: o.customerId,
      customer,
      detail: `${o.pax} orang`,
      payPlan: o.payPlan,
      airline: o.airline,
      status: o.status,
      createdAt: o.createdAt,
      sale: !cancelled,
      costIdr,
      pickupIdr,
      commissionIdr,
      marginIdr:
        costIdr == null
          ? null
          : cancelled
            ? m.keptIdr - costIdr - commissionIdr
            : o.totalUsd == null
              ? null
              : m.totalIdr - costIdr - commissionIdr - m.discountIdr,
      ...m,
    });
  }
  for (const { o, customer, student } of students) {
    const cancelled = o.status === "batal";
    const m = money("IDR", o.priceIdr, payS.get(o.id) ?? [], cancelled);
    const costIdr = cancelled || o.costIdr == null ? null : o.costIdr;
    lines.push({
      kind: "student",
      id: o.id,
      code: o.code,
      customerId: o.customerId,
      customer,
      detail: student,
      airline: null,
      status: o.status,
      createdAt: o.createdAt,
      sale: !cancelled,
      costIdr,
      pickupIdr: 0,
      commissionIdr: 0,
      marginIdr: costIdr == null ? null : m.totalIdr - costIdr - m.discountIdr,
      ...m,
    });
  }
  return lines.sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
}

/** Money still expected: a quote nobody has accepted yet is not a debt. */
export const isOwed = (l: OrderLine) => !!l.due && !(l.kind === "tiket" && l.status === "penawaran");

export function totals(lines: OrderLine[]) {
  const sales = lines.filter((l) => l.sale);
  const sum = (rows: OrderLine[], f: (l: OrderLine) => number) => rows.reduce((s, l) => s + f(l), 0);
  const withMargin = lines.filter((l) => l.marginIdr != null);
  return {
    orders: sales.length,
    salesIdr: sum(sales, (l) => l.totalIdr),
    costIdr: sum(withMargin, (l) => l.costIdr ?? 0),
    commissionIdr: sum(lines, (l) => l.commissionIdr),
    marginIdr: sum(withMargin, (l) => l.marginIdr ?? 0),
    owedIdr: sum(lines.filter(isOwed), (l) => l.dueIdr),
    owedOrders: lines.filter(isOwed).length,
    missingCost: sales.filter((l) => l.costIdr == null).length,
  };
}

type Spent = { amount: number; currency: Currency; rates?: Rates | null };

export const spentIdr = (rows: Spent[], rates: Rates) =>
  rows.reduce((s, e) => s + Math.round(convert(e.amount, e.currency, "IDR", e.rates ?? rates)), 0);

/**
 * Profit of a period. Only orders whose cost is known count, so every line adds up:
 * income - cost - commission - points = gross; gross - running costs = net.
 * What is left out is reported, never guessed.
 */
export function profit(lines: OrderLine[], expenseIdr: number) {
  const counted = lines.filter((l) => l.marginIdr != null);
  const sum = (rows: OrderLine[], f: (l: OrderLine) => number) => rows.reduce((s, l) => s + f(l), 0);
  // A cancelled order earns only what was not refunded.
  const cancelled = counted.filter((l) => l.status === "batal");
  const live = counted.filter((l) => l.status !== "batal");
  const salesIdr = sum(live, (l) => l.totalIdr);
  const keptIdr = sum(cancelled, (l) => l.keptIdr);
  const costIdr = sum(counted, (l) => l.costIdr ?? 0);
  const pickupIdr = sum(counted, (l) => l.pickupIdr);
  const commissionIdr = sum(counted, (l) => l.commissionIdr);
  const pointsIdr = sum(live, (l) => l.discountIdr);
  const grossIdr = sum(counted, (l) => l.marginIdr ?? 0);
  const netIdr = grossIdr - expenseIdr;
  const spentIdr = costIdr + commissionIdr + expenseIdr;
  const incomeIdr = salesIdr + keptIdr;
  // Includes a cancelled VOA or visa of which some money was never returned.
  const skipped = lines.filter((l) => l.marginIdr == null && (l.sale || (l.status === "batal" && l.paidIdr > 0)));
  return {
    orders: live.length,
    salesIdr,
    keptIdr,
    incomeIdr,
    costIdr,
    pickupIdr,
    commissionIdr,
    pointsIdr,
    grossIdr,
    expenseIdr,
    netIdr,
    /** Net profit per 100 earned. */
    marginPct: incomeIdr > 0 ? (netIdr / incomeIdr) * 100 : null,
    /** Net profit per 100 spent: how much the money put in brings back. */
    returnPct: spentIdr > 0 ? (netIdr / spentIdr) * 100 : null,
    skipped: {
      orders: skipped.length,
      salesIdr: sum(skipped, (l) => (l.sale ? l.totalIdr : l.paidIdr)),
      student: skipped.filter((l) => l.kind === "student").length,
    },
  };
}
export const orderHref = (l: Pick<OrderLine, "kind" | "id">) =>
  `/admin/${l.kind === "student" ? "visa-student" : l.kind}/${l.id}`;
