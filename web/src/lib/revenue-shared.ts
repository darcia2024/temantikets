// Shared by the server (which counts) and the chart in the browser (which draws): no database here.

export type Grain = "hari" | "minggu" | "bulan";
export type Measure = "penjualan" | "uang";

export type Point = {
  /** First day of the period, YYYY-MM-DD. */
  key: string;
  /** Short label under the bar. */
  label: string;
  /** Full name for the tooltip and the table. */
  title: string;
  value: number;
  /** The period that is still running: compare it with care. */
  current: boolean;
};

export type RevenueSeries = Record<Grain, Record<Measure, Point[]>>;

export const GRAIN_COUNT: Record<Grain, number> = { hari: 30, minggu: 12, bulan: 12 };

/** Change from the period before, in percent; null when there is nothing to compare with. */
export function changePct(value: number, before: number): number | null {
  if (before === 0) return value === 0 ? 0 : null;
  return ((value - before) / Math.abs(before)) * 100;
}