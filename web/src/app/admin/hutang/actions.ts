"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { CURRENCIES, DEBT_DIRECTION, type Currency, type DebtDirection } from "@/db/schema";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { debtLine } from "@/lib/debts";
import { reqStr, str } from "@/lib/form";
import { fmtMoney, parseAmount } from "@/lib/money";
import { normalizeWa } from "@/lib/phone";
import { todayWib } from "@/lib/time";

const LIST = "/admin/hutang";
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

function amountOf(formData: FormData): number {
  const amount = parseAmount(formData.get("amount"));
  if (!amount || amount <= 0) fail("Nominal harus lebih dari 0.");
  if (amount >= 1e12) fail("Nominal terlalu besar.");
  return amount;
}

function debtFields(formData: FormData) {
  const direction = str(formData, "direction") as DebtDirection;
  if (!DEBT_DIRECTION.includes(direction)) fail("Pilih dulu siapa yang berhutang.");
  const currency = (str(formData, "currency") ?? "IDR") as Currency;
  if (!CURRENCIES.includes(currency)) fail("Mata uang tidak valid.");
  const startedOn = str(formData, "startedOn") ?? todayWib();
  const dueOn = str(formData, "dueOn");
  if (!isDay(startedOn)) fail("Tanggal hutang tidak valid.");
  if (dueOn && !isDay(dueOn)) fail("Tanggal jatuh tempo tidak valid.");
  if (dueOn && dueOn < startedOn) fail("Jatuh tempo tidak boleh sebelum tanggal hutang.");
  const rawWa = str(formData, "wa");
  const wa = normalizeWa(rawWa);
  if (rawWa && !wa) fail("Nomor WhatsApp tidak valid.");
  return {
    direction,
    person: reqStr(formData, "person", "Nama").slice(0, 120),
    wa,
    currency,
    amount: amountOf(formData),
    startedOn,
    dueOn,
    note: str(formData, "note")?.slice(0, 1000) ?? null,
  };
}

function refresh(id?: number) {
  revalidatePath(LIST);
  revalidatePath("/admin");
  if (id) revalidatePath(`${LIST}/${id}`);
}

export async function createDebt(formData: FormData) {
  await requireOwner();
  const direction = str(formData, "direction") === "hutang" ? "hutang" : "piutang";
  await guard(`${LIST}?arah=${direction}`, async () => {
    const db = await getDb();
    const fields = debtFields(formData);
    const [row] = await db.insert(schema.debts).values(fields).returning();
    await audit("debt", row.id, "create", null, row);
    refresh();
    return `${LIST}?arah=${row.direction}&ok=${encodeURIComponent(`Hutang ${row.person} dicatat.`)}`;
  });
}

export async function updateDebt(id: number, formData: FormData) {
  await requireOwner();
  await guard(
    `${LIST}/${id}`,
    async () => {
      const db = await getDb();
      const fields = debtFields(formData);
      const { before, after } = await db.transaction(async (tx) => {
        const [before] = await tx.select().from(schema.debts).where(eq(schema.debts.id, id)).for("update");
        if (!before) fail("Catatan hutang tidak ditemukan.");
        const payments = await tx.select().from(schema.debtPayments).where(eq(schema.debtPayments.debtId, id));
        const { paid } = debtLine(before, payments);
        if (payments.length && fields.currency !== before.currency)
          fail("Mata uang tidak bisa diubah setelah ada cicilan.");
        if (fields.amount < paid)
          fail(`Jumlah hutang tidak boleh di bawah yang sudah dibayar (${fmtMoney(paid, before.currency)}).`);
        const [after] = await tx.update(schema.debts).set(fields).where(eq(schema.debts.id, id)).returning();
        return { before, after };
      });
      await audit("debt", id, "update", before, after);
      refresh(id);
    },
    "Catatan hutang disimpan.",
  );
}

export async function payDebt(id: number, formData: FormData) {
  await requireOwner();
  await guard(`${LIST}/${id}`, async () => {
    const db = await getDb();
    const paidOn = str(formData, "paidOn") ?? todayWib();
    if (!isDay(paidOn)) fail("Tanggal bayar tidak valid.");
    if (paidOn > todayWib()) fail("Tanggal bayar tidak boleh lewat dari hari ini.");
    const { row, left, currency } = await db.transaction(async (tx) => {
      // Locked, so two quick taps cannot pay the same rest twice.
      const [debt] = await tx.select().from(schema.debts).where(eq(schema.debts.id, id)).for("update");
      if (!debt) fail("Catatan hutang tidak ditemukan.");
      const payments = await tx.select().from(schema.debtPayments).where(eq(schema.debtPayments.debtId, id));
      const line = debtLine(debt, payments);
      if (line.settled) fail("Hutang ini sudah lunas.");
      const amount = formData.get("all") ? line.left : amountOf(formData);
      if (amount > line.left) fail(`Pembayaran melebihi sisa hutang (${fmtMoney(line.left, debt.currency)}).`);
      const [row] = await tx
        .insert(schema.debtPayments)
        .values({ debtId: id, amount, paidOn, note: str(formData, "note")?.slice(0, 500) ?? null })
        .returning();
      return { row, left: debtLine(debt, [...payments, row]).left, currency: debt.currency };
    });
    await audit("debt_payment", id, "create", null, row);
    refresh(id);
    const ok = left === 0 ? "Alhamdulillah, lunas." : `Pembayaran dicatat. Sisa ${fmtMoney(left, currency)}.`;
    return `${LIST}/${id}?ok=${encodeURIComponent(ok)}`;
  });
}

export async function deleteDebtPayment(id: number, paymentId: number) {
  await requireOwner();
  await guard(
    `${LIST}/${id}`,
    async () => {
      const db = await getDb();
      const [row] = await db
        .delete(schema.debtPayments)
        .where(eq(schema.debtPayments.id, paymentId))
        .returning();
      if (!row) fail("Pembayaran tidak ditemukan.");
      await audit("debt_payment", id, "delete", row, null);
      refresh(id);
    },
    "Pembayaran dihapus.",
  );
}

export async function deleteDebt(id: number) {
  await requireOwner();
  await guard(`${LIST}/${id}`, async () => {
    const db = await getDb();
    const payments = await db.select().from(schema.debtPayments).where(eq(schema.debtPayments.debtId, id));
    const [row] = await db.delete(schema.debts).where(eq(schema.debts.id, id)).returning();
    if (!row) fail("Catatan hutang tidak ditemukan.");
    await audit("debt", id, "delete", { ...row, payments }, null);
    refresh();
    return `${LIST}?arah=${row.direction}&ok=${encodeURIComponent(`Catatan ${row.person} dihapus.`)}`;
  });
}