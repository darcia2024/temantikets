import { asc, desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { KIND_LABEL, statusMeta } from "@/components/order-table";
import { isOwner } from "@/lib/auth";
import { isOwed, orderLines } from "@/lib/ledger";
import { displayWa } from "@/lib/phone";
import { monthRange } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import { convert } from "@/lib/suppliers";
import { todayWib } from "@/lib/time";

// Owner-only spreadsheets for backup and bookkeeping. Opens in Excel or Google Sheets.
// No passport numbers or other ID data: only what the bookkeeping needs.

type Cell = string | number | null | undefined;

/** Semicolons, because Indonesian Excel reads those as the column separator. */
function csv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    if (v == null) return "";
    const s = typeof v === "number" ? String(Math.round(v * 100) / 100) : v;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

const day = (d: Date | null | undefined) => (d ? todayWib(d) : "");

const JENIS = ["order", "pembayaran", "customer", "biaya"] as const;
type Jenis = (typeof JENIS)[number];

export async function GET(req: Request, ctx: RouteContext<"/admin/unduh/[jenis]">) {
  if (!(await isOwner())) return new Response("Not found", { status: 404 });
  const jenis = (await ctx.params).jenis as Jenis;
  if (!JENIS.includes(jenis)) return new Response("Not found", { status: 404 });
  const bulan = new URL(req.url).searchParams.get("bulan") ?? "";
  const all = !/^\d{4}-\d{2}$/.test(bulan);
  const range = all ? null : monthRange(bulan);
  const inRange = (d: Date) => !range || (d >= range.start && d < range.end);

  const settings = await getSettings();
  const lines = await orderLines(settings);
  const db = await getDb();
  let rows: Cell[][];

  if (jenis === "order") {
    rows = [
      [
        "Tanggal",
        "Kode",
        "Layanan",
        "Customer",
        "Detail",
        "Status",
        "Mata uang",
        "Tagihan",
        "Dibayar",
        "Sisa",
        "Tagihan (Rp)",
        "Dibayar (Rp)",
        "Modal (Rp)",
        "Komisi agen (Rp)",
        "Potongan poin (Rp)",
        "Keuntungan (Rp)",
      ],
      ...lines
        .filter((l) => inRange(l.createdAt))
        .reverse()
        .map((l) => [
          day(l.createdAt),
          l.code,
          KIND_LABEL[l.kind],
          l.customer,
          l.detail,
          statusMeta(l)?.label ?? l.status,
          l.currency,
          l.total,
          l.paid,
          l.due,
          l.totalIdr,
          l.paidIdr,
          l.costIdr,
          l.commissionIdr,
          l.discountIdr,
          l.marginIdr,
        ]),
    ];
  } else if (jenis === "pembayaran") {
    const order = new Map(lines.map((l) => [`${l.kind}${l.id}`, l]));
    const pays = await db.select().from(schema.payments).orderBy(asc(schema.payments.receivedAt));
    rows = [
      ["Tanggal terima", "Kode order", "Customer", "Jenis", "Metode", "Mata uang", "Nominal", "Setara Rp", "Sudah disetor", "Catatan"],
      ...pays
        .filter((p) => inRange(p.receivedAt))
        .map((p) => {
          const l = order.get(
            p.bookingId ? `tiket${p.bookingId}` : p.voaId ? `voa${p.voaId}` : `student${p.studentVisaId}`,
          );
          const amount = p.kind === "refund" ? -p.amount : p.amount;
          return [
            day(p.receivedAt),
            l?.code,
            l?.customer,
            p.kind,
            p.method,
            p.currency,
            amount,
            Math.round(convert(amount, p.currency, "IDR", p.rates ?? settings.rates)),
            p.depositedAt ? day(p.depositedAt) : "belum",
            p.note,
          ];
        }),
    ];
  } else if (jenis === "customer") {
    const per = new Map<number, { n: number; spent: number; due: number; margin: number }>();
    for (const l of lines) {
      const c = per.get(l.customerId) ?? { n: 0, spent: 0, due: 0, margin: 0 };
      if (l.marginIdr != null) c.margin += l.marginIdr;
      if (l.status !== "batal") {
        c.n += 1;
        if (l.sale) c.spent += l.totalIdr;
        if (isOwed(l)) c.due += l.dueIdr;
      }
      per.set(l.customerId, c);
    }
    // For one month: who joined or ordered that month. Totals stay lifetime.
    const active = new Set(lines.filter((l) => inRange(l.createdAt)).map((l) => l.customerId));
    const customers = await db.select().from(schema.customers).orderBy(desc(schema.customers.createdAt));
    rows = [
      ["Nama", "WhatsApp", "Sumber", "Bergabung", "Agen", "Jumlah order", "Belanja (Rp)", "Sisa tagihan (Rp)", "Keuntungan (Rp)"],
      ...customers
        .filter((c) => all || inRange(c.createdAt) || active.has(c.id))
        .map((c) => {
          const p = per.get(c.id);
          return [
            c.name,
            displayWa(c.wa),
            c.source,
            day(c.createdAt),
            c.agentStatus === "aktif" ? "ya" : "",
            p?.n ?? 0,
            p?.spent ?? 0,
            p?.due ?? 0,
            p?.margin ?? 0,
          ];
        }),
    ];
  } else {
    const costs = await db.select().from(schema.expenses).orderBy(asc(schema.expenses.spentOn));
    rows = [
      ["Tanggal", "Kategori", "Mata uang", "Nominal", "Setara Rp", "Catatan"],
      ...costs
        .filter((e) => all || e.spentOn.slice(0, 7) === bulan)
        .map((e) => [
          e.spentOn,
          e.category,
          e.currency,
          e.amount,
          Math.round(convert(e.amount, e.currency, "IDR", e.rates ?? settings.rates)),
          e.note,
        ]),
    ];
  }

  const name = `temantiket-${jenis}-${all ? "semua" : bulan}.csv`;
  return new Response(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
