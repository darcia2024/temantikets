import { cashIdr, type OrderLine, type PayRow, type Rates } from "./ledger";
import { todayWib } from "./time";
import { GRAIN_COUNT, type Grain, type Point, type RevenueSeries } from "./revenue-shared";

export * from "./revenue-shared";

/**
 * Revenue over time, on the Jakarta calendar: per day, per week (Monday to Sunday)
 * and per month. Two measures, never on one axis:
 * - sales: orders sold, counted on the day they were made (same as the order book);
 * - cash: money that came in minus refunds, on the day it was received (same as Kas).
 */


const DAY = 86_400_000;

/** A YYYY-MM-DD as noon UTC, so adding days never crosses a date line. */
const at = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (key: string, n: number) => ymd(new Date(at(key).getTime() + n * DAY));

/** Monday of the week a Jakarta date falls in. */
export function weekStart(key: string): string {
  const dow = (at(key).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(key, -dow);
}

function periodOf(key: string, grain: Grain): string {
  if (grain === "hari") return key;
  if (grain === "minggu") return weekStart(key);
  return `${key.slice(0, 7)}-01`;
}

function shiftPeriod(key: string, grain: Grain, n: number): string {
  if (grain === "hari") return addDays(key, n);
  if (grain === "minggu") return addDays(key, 7 * n);
  const d = at(key);
  d.setUTCMonth(d.getUTCMonth() + n, 1);
  return ymd(d);
}

const fmt = (key: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", { ...opts, timeZone: "UTC" }).format(at(key));

function names(key: string, grain: Grain): { label: string; title: string } {
  if (grain === "hari")
    return { label: fmt(key, { day: "numeric" }), title: fmt(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) };
  if (grain === "minggu") {
    const end = addDays(key, 6);
    return {
      label: fmt(key, { day: "numeric", month: "short" }),
      title: `${fmt(key, { day: "numeric", month: "short" })} – ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`,
    };
  }
  return { label: fmt(key, { month: "short" }), title: fmt(key, { month: "long", year: "numeric" }) };
}

type Dated<T> = { at: Date; row: T };

function bucket<T>(rows: Dated<T>[], grain: Grain, now: Date, sum: (rows: T[]) => number): Point[] {
  const last = periodOf(todayWib(now), grain);
  const n = GRAIN_COUNT[grain];
  const first = shiftPeriod(last, grain, -(n - 1));
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const k = periodOf(todayWib(r.at), grain);
    if (k < first || k > last) continue;
    groups.set(k, [...(groups.get(k) ?? []), r.row]);
  }
  return Array.from({ length: n }, (_, i) => {
    const key = shiftPeriod(first, grain, i);
    return { key, ...names(key, grain), value: sum(groups.get(key) ?? []), current: key === last };
  });
}

export function revenueSeries(
  lines: OrderLine[],
  payments: (PayRow & { receivedAt: Date })[],
  rates: Rates,
  now = new Date(),
): RevenueSeries {
  const sold = lines.filter((l) => l.sale).map((l) => ({ at: l.createdAt, row: l }));
  const cash = payments.map((p) => ({ at: p.receivedAt, row: p }));
  const one = (grain: Grain) => ({
    penjualan: bucket(sold, grain, now, (rows) => rows.reduce((s, l) => s + l.totalIdr, 0)),
    uang: bucket(cash, grain, now, (rows) => cashIdr(rows, rates)),
  });
  return { hari: one("hari"), minggu: one("minggu"), bulan: one("bulan") };
}
