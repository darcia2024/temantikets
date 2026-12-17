import { and, desc, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ExpenseCategory } from "@/db/schema";

export const expenseLabel: Record<ExpenseCategory, string> = {
  iklan: "Iklan dan promosi",
  internet: "Internet, pulsa, aplikasi",
  transport: "Transport dan kurir",
  gaji: "Gaji dan upah",
  admin_bank: "Biaya admin bank",
  kantor: "Kantor dan perlengkapan",
  lainnya: "Lainnya",
};

/** Running costs from one day up to, not including, another (Jakarta dates). */
export async function expensesBetween(from: string, until: string) {
  const db = await getDb();
  return db
    .select()
    .from(schema.expenses)
    .where(and(gte(schema.expenses.spentOn, from), lt(schema.expenses.spentOn, until)))
    .orderBy(desc(schema.expenses.spentOn), desc(schema.expenses.id));
}
/**
 * What agents earn outside an order: level bonuses, pickups recorded by hand (not tied to a
 * VOA order, whose pickup is already in that order's cost) and corrections. Order commission
 * is part of each order's margin, so it is not here. Counted on the day it was recorded.
 */
export async function agentExtrasBetween(start: Date, end: Date) {
  const db = await getDb();
  const a = schema.agentLedger;
  return db
    .select({ kind: a.kind, amount: a.amount, currency: a.currency, createdAt: a.createdAt })
    .from(a)
    .where(
      and(
        gte(a.createdAt, start),
        lt(a.createdAt, end),
        or(inArray(a.kind, ["level", "koreksi"]), and(inArray(a.kind, ["jemput"]), isNull(a.voaId))),
      ),
    );
}