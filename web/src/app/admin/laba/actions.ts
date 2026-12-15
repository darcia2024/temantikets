"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { CURRENCIES, EXPENSE_CATEGORY, type Currency, type ExpenseCategory } from "@/db/schema";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { str } from "@/lib/form";
import { parseAmount } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { todayWib } from "@/lib/time";

const monthOf = (ym: string) => `/admin/laba${/^\d{4}-\d{2}$/.test(ym) ? `?bulan=${ym}` : ""}`;

export async function addExpense(ym: string, formData: FormData) {
  await requireOwner();
  await guard(monthOf(ym), async () => {
    const category = str(formData, "category") as ExpenseCategory;
    if (!EXPENSE_CATEGORY.includes(category)) fail("Jenis biaya tidak valid.");
    const currency = (str(formData, "currency") ?? "IDR") as Currency;
    if (!CURRENCIES.includes(currency)) fail("Mata uang tidak valid.");
    const amount = parseAmount(formData.get("amount"));
    if (!amount || amount <= 0) fail("Nominal biaya harus lebih dari 0.");
    if (amount >= 1e12) fail("Nominal terlalu besar.");
    const spentOn = str(formData, "spentOn") ?? todayWib();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn) || Number.isNaN(Date.parse(`${spentOn}T00:00:00Z`)))
      fail("Tanggal biaya tidak valid.");
    if (spentOn > todayWib()) fail("Tanggal biaya tidak boleh lewat dari hari ini.");
    const { rates } = await getSettings();
    const db = await getDb();
    const [row] = await db
      .insert(schema.expenses)
      .values({ category, currency, amount, spentOn, rates, note: str(formData, "note")?.slice(0, 500) ?? null })
      .returning();
    await audit("expense", row.id, "create", null, row);
    revalidatePath("/admin", "layout");
    return `${monthOf(spentOn.slice(0, 7))}&ok=${encodeURIComponent("Biaya dicatat.")}#biaya`;
  });
}

export async function deleteExpense(id: number, ym: string) {
  await requireOwner();
  await guard(
    monthOf(ym),
    async () => {
      const db = await getDb();
      const [row] = await db.delete(schema.expenses).where(eq(schema.expenses.id, id)).returning();
      if (!row) fail("Biaya tidak ditemukan.");
      await audit("expense", id, "delete", row, null);
      revalidatePath("/admin", "layout");
    },
    "Biaya dihapus.",
  );
}