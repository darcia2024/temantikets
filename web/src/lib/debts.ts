import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { DebtDirection } from "@/db/schema";
import type { Settings } from "./settings";
import { convert } from "./suppliers";
import { todayWib } from "./time";

type Debt = typeof schema.debts.$inferSelect;
type Payment = typeof schema.debtPayments.$inferSelect;

export type DebtLine = Debt & {
  payments: Payment[];
  paid: number;
  left: number;
  settled: boolean;
  /** Days past the due date; negative = days still to go, null = no due date or settled. */
  late: number | null;
};

const cents = (n: number) => Math.round(n * 100) / 100;
const dayNo = (ymd: string) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 86_400_000);

export function debtLine(debt: Debt, payments: Payment[], today = todayWib()): DebtLine {
  const paid = cents(payments.reduce((s, p) => s + p.amount, 0));
  const left = Math.max(0, cents(debt.amount - paid));
  const settled = left === 0;
  return {
    ...debt,
    payments,
    paid,
    left,
    settled,
    late: settled || !debt.dueOn ? null : dayNo(today) - dayNo(debt.dueOn),
  };
}

/** Open debts first, the most overdue on top; settled ones after, newest first. */
export function sortDebts(a: DebtLine, b: DebtLine): number {
  if (a.settled !== b.settled) return a.settled ? 1 : -1;
  if (!a.settled) return (b.late ?? -1e6) - (a.late ?? -1e6) || b.id - a.id;
  return b.id - a.id;
}

export async function debtLines(direction?: DebtDirection): Promise<DebtLine[]> {
  const db = await getDb();
  const debts = await db
    .select()
    .from(schema.debts)
    .where(direction ? eq(schema.debts.direction, direction) : undefined)
    .orderBy(desc(schema.debts.id));
  if (debts.length === 0) return [];
  const payments = await db
    .select()
    .from(schema.debtPayments)
    .where(inArray(schema.debtPayments.debtId, debts.map((d) => d.id)))
    .orderBy(asc(schema.debtPayments.paidOn), asc(schema.debtPayments.id));
  const today = todayWib();
  return debts
    .map((d) => debtLine(d, payments.filter((p) => p.debtId === d.id), today))
    .sort(sortDebts);
}

/** What is still open in one direction, in Rupiah at today's rates. */
export function openIdr(lines: DebtLine[], direction: DebtDirection, rates: Settings["rates"]): number {
  return lines
    .filter((d) => d.direction === direction)
    .reduce((s, d) => s + Math.round(convert(d.left, d.currency, "IDR", rates)), 0);
}

export function dueText(late: number | null): string | null {
  if (late == null) return null;
  if (late > 0) return `Lewat ${late} hari`;
  if (late === 0) return "Jatuh tempo hari ini";
  return `${-late} hari lagi`;
}