import { and, desc, gte, lt } from "drizzle-orm";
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