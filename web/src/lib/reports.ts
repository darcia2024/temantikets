export const SOLD = ["dibayar", "issued", "berangkat", "selesai", "perubahan"];

export type AirlineLine = {
  airline: string;
  tickets: number;
  revenueIdr: number;
  marginIdr: number;
  missingCost: number;
};

/** Revenue and margin per airline, in Rupiah, for sold tickets (lines from the order book). */
export function salesByAirline(
  lines: { airline: string | null; sale: boolean; totalIdr: number; marginIdr: number | null }[],
): AirlineLine[] {
  const map = new Map<string, AirlineLine>();
  for (const r of lines) {
    if (!r.sale) continue;
    const key = r.airline?.trim() || "Tanpa maskapai";
    const line = map.get(key) ?? { airline: key, tickets: 0, revenueIdr: 0, marginIdr: 0, missingCost: 0 };
    line.tickets++;
    line.revenueIdr += r.totalIdr;
    if (r.marginIdr != null) line.marginIdr += r.marginIdr;
    else line.missingCost++;
    map.set(key, line);
  }
  return [...map.values()].sort((a, b) => b.revenueIdr - a.revenueIdr);
}

/** Group cancel reasons loosely (lowercase, first 40 chars) so typos don't split them. */
export function cancelReasons(
  rows: { status: string; cancelReason: string | null }[],
): { reason: string; count: number }[] {
  const map = new Map<string, { reason: string; count: number }>();
  for (const r of rows) {
    if (r.status !== "batal") continue;
    const reason = (r.cancelReason ?? "Tanpa alasan").trim();
    const key = reason.toLowerCase().slice(0, 40);
    const e = map.get(key) ?? { reason, count: 0 };
    e.count++;
    map.set(key, e);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export function monthRange(
  ym: string | undefined,
  now = new Date(),
): { start: Date; end: Date; ym: string } {
  // "This month" follows the Jakarta calendar, not UTC (1 Dec 02:00 WIB is still 30 Nov in UTC).
  const m =
    ym && /^\d{4}-\d{2}$/.test(ym)
      ? ym
      : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })
          .format(now)
          .slice(0, 7);
  const [y, mo] = m.split("-").map(Number);
  // Month boundaries in WIB (UTC+7), where the owner works.
  const start = new Date(Date.UTC(y, mo - 1, 1, -7));
  const end = new Date(Date.UTC(y, mo, 1, -7));
  return { start, end, ym: m };
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
