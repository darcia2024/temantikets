import Link from "next/link";
import { and, gte, lt, max, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/db";
import { KIND_LABEL } from "@/components/order-table";
import { Card, Empty, PageHeader, SectionTitle, WaButton } from "@/components/ui";
import { cashIdr, orderLines, totals, type OrderKind, type OrderLine } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { displayWa } from "@/lib/phone";
import { cancelReasons, monthRange, salesByAirline, shiftMonth, SOLD } from "@/lib/reports";
import { revenueSeries } from "@/lib/revenue";
import { RevenueChart } from "@/components/revenue-chart";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/time";
import { waLink } from "@/lib/wa";

export const metadata = { title: "Laporan" };

const rp = (n: number) => fmtMoney(n, "IDR");

/** One row per service; the bottom row is the month. */
function ServiceTable({ lines }: { lines: OrderLine[] }) {
  const rows = (Object.keys(KIND_LABEL) as OrderKind[]).map((k) => ({
    label: KIND_LABEL[k],
    margin: lines.some((l) => l.kind === k && l.marginIdr != null),
    ...totals(lines.filter((l) => l.kind === k)),
  }));
  const all = totals(lines);
  const th = "px-2 py-2.5 text-right font-medium";
  const num = "whitespace-nowrap px-2 py-2.5 text-right tabular-nums";
  return (
    <>
    <ul className="divide-y divide-ink/15 border-t border-ink/15 lg:hidden">
      {[...rows, { ...all, label: "Total", margin: true }].map((r) => (
        <li key={r.label} className="py-3">
          <p className="flex items-baseline justify-between gap-4 text-base font-semibold">
            <span>{r.label}</span>
            <span className="tabular-nums">{rp(r.salesIdr)}</span>
          </p>
          <p className="text-sm text-ink/65">{r.orders} order</p>
          {r.orders > 0 && (
            <dl className="mt-1.5 grid grid-cols-2 gap-x-5 gap-y-1.5 text-sm">
              {[
                ["Modal", r.margin ? rp(r.costIdr) : "-"],
                ["Margin", r.margin ? rp(r.marginIdr) : "-"],
                ["Komisi", rp(r.commissionIdr)],
                ["Belum dibayar", rp(r.owedIdr)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-ink/65">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink/40 text-ink/70">
            <th className="px-2 py-2.5 text-left font-medium">Layanan</th>
            <th className={th}>Order</th>
            <th className={th}>Penjualan</th>
            <th className={th}>Modal</th>
            <th className={th}>Komisi</th>
            <th className={th}>Margin</th>
            <th className={th}>Belum dibayar</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-ink/15">
              <td className="whitespace-nowrap px-2 py-2.5 font-medium">{r.label}</td>
              <td className={num}>{r.orders}</td>
              <td className={num}>{rp(r.salesIdr)}</td>
              <td className={num}>{r.margin ? rp(r.costIdr) : "-"}</td>
              <td className={num}>{rp(r.commissionIdr)}</td>
              <td className={num}>{r.margin ? rp(r.marginIdr) : "-"}</td>
              <td className={num}>{rp(r.owedIdr)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-b border-ink/40 font-bold">
            <td className="px-2 py-3">Total</td>
            <td className={num}>{all.orders}</td>
            <td className={num}>{rp(all.salesIdr)}</td>
            <td className={num}>{rp(all.costIdr)}</td>
            <td className={num}>{rp(all.commissionIdr)}</td>
            <td className={num}>{rp(all.marginIdr)}</td>
            <td className={num}>{rp(all.owedIdr)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  );
}

/** Sold tickets grouped by airline, from the same order lines as the table above. */
function airlineRows(lines: OrderLine[]) {
  return salesByAirline(lines.filter((l) => l.kind === "tiket"));
}

export default async function ReportPage({ searchParams }: PageProps<"/admin/laporan">) {
  const sp = await searchParams;
  const { start, end, ym } = monthRange(typeof sp.bulan === "string" ? sp.bulan : undefined);
  const db = await getDb();
  const settings = await getSettings();
  const inMonth = (col: PgColumn) => and(gte(col, start), lt(col, end));

  const allLines = await orderLines(settings);
  // Rise and fall per day, week and month, up to today.
  const allPayments = await db
    .select({
      receivedAt: schema.payments.receivedAt,
      kind: schema.payments.kind,
      method: schema.payments.method,
      currency: schema.payments.currency,
      amount: schema.payments.amount,
      rates: schema.payments.rates,
    })
    .from(schema.payments);
  const revenue = revenueSeries(allLines, allPayments, settings.rates);
  const lines = allLines.filter((l) => l.createdAt >= start && l.createdAt < end);
  // The chosen month and the five before it.
  const trend = [-5, -4, -3, -2, -1, 0].map((back) => {
    const m = monthRange(shiftMonth(ym, back));
    return {
      ym: m.ym,
      ...totals(allLines.filter((l) => l.createdAt >= m.start && l.createdAt < m.end)),
    };
  });
  const peak = Math.max(1, ...trend.map((t) => t.salesIdr));
  const [bookings, payments, requests, lastActivity] = await Promise.all([
    db
      .select({
        status: schema.bookings.status,
        cancelReason: schema.bookings.cancelReason,
        requestId: schema.bookings.requestId,
      })
      .from(schema.bookings)
      .where(inMonth(schema.bookings.createdAt)),
    db.select().from(schema.payments).where(inMonth(schema.payments.receivedAt)),
    db
      .select({ id: schema.ticketRequests.id })
      .from(schema.ticketRequests)
      .where(inMonth(schema.ticketRequests.createdAt)),
    // Latest order per customer, for "belum repeat order".
    db
      .select({
        id: schema.customers.id,
        name: schema.customers.name,
        wa: schema.customers.wa,
        lastBooking: max(schema.bookings.createdAt),
        lastVoa: sql<Date | null>`max(${schema.voaOrders.createdAt})`,
        lastStudent: sql<Date | null>`max(${schema.studentVisas.createdAt})`,
      })
      .from(schema.customers)
      .leftJoin(
        schema.bookings,
        sql`${schema.bookings.customerId} = ${schema.customers.id} and ${schema.bookings.status} <> 'batal'`,
      )
      .leftJoin(
        schema.voaOrders,
        sql`${schema.voaOrders.customerId} = ${schema.customers.id} and ${schema.voaOrders.status} <> 'batal'`,
      )
      .leftJoin(
        schema.studentVisas,
        sql`${schema.studentVisas.customerId} = ${schema.customers.id} and ${schema.studentVisas.status} <> 'batal'`,
      )
      .groupBy(schema.customers.id),
  ]);

  const sum = totals(lines);
  const airlines = airlineRows(lines);
  // Points redeemed are not money, so they are left out here.
  const money = payments.filter((p) => p.method !== "poin");
  const byMethod = new Map<string, number>();
  for (const p of money) {
    const k = `${p.method} ${p.currency}`;
    byMethod.set(k, (byMethod.get(k) ?? 0) + (p.kind === "refund" ? -p.amount : p.amount));
  }
  const reqIds = new Set(requests.map((r) => r.id));
  const converted = new Set(
    bookings.filter((b) => b.requestId && reqIds.has(b.requestId) && SOLD.includes(b.status)).map((b) => b.requestId),
  );
  const reasons = cancelReasons(bookings);

  const yearAgo = new Date();
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  const dormant = lastActivity
    .map((c) => {
      const dates = [c.lastBooking, c.lastVoa, c.lastStudent]
        .filter(Boolean)
        .map((d) => new Date(d as unknown as string));
      const last = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
      return { ...c, last };
    })
    .filter((c) => c.last && c.last < yearAgo)
    .sort((a, b) => a.last!.getTime() - b.last!.getTime())
    .slice(0, 50);

  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${ym}-15T00:00:00Z`));
  const arrow = "grid h-11 w-11 place-items-center rounded-full text-2xl text-white hover:bg-white/15";
  const juta = (n: number) => (n ? `${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : "0");
  const shortMonth = (m: string) =>
    new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(new Date(`${m}-15T00:00:00Z`));

  return (
    <>
      <PageHeader
        title="Laporan"
        note={
          <span className="-ml-3 inline-flex items-center">
        <Link href={`/admin/laporan?bulan=${shiftMonth(ym, -1)}`} className={arrow} aria-label="Bulan sebelumnya">
          ‹
        </Link>
        <span className="min-w-40 text-center text-lg font-bold capitalize">{monthLabel}</span>
        <Link href={`/admin/laporan?bulan=${shiftMonth(ym, 1)}`} className={arrow} aria-label="Bulan berikutnya">
          ›
        </Link>
          </span>
        }
        stats={[
          { label: "Penjualan", value: rp(sum.salesIdr), note: `${sum.orders} order`, href: `/admin/order?bulan=${ym}` },
          {
            label: "Margin",
            value: rp(sum.marginIdr),
            note: sum.missingCost ? `${sum.missingCost} order tanpa harga modal` : undefined,
          },
          { label: "Uang masuk", value: rp(cashIdr(payments, settings.rates)), note: "sesuai tanggal terima", href: "/admin/kas" },
          {
            label: "Request jadi order",
            value: requests.length ? `${Math.round((converted.size / requests.length) * 100)}%` : "-",
            note: `${converted.size} dari ${requests.length} request`,
          },
        ]}
      />

      <RevenueChart series={revenue} />

      <section className="mt-12">
        <h2 className="text-lg font-bold lg:text-xl">Penjualan 6 bulan terakhir</h2>
        <ol className="mt-5 grid grid-cols-6 items-end gap-2 sm:gap-5">
          {trend.map((t) => {
            const on = t.ym === ym;
            return (
              <li key={t.ym} className="min-w-0">
                <Link
                  href={`/admin/laporan?bulan=${t.ym}`}
                  aria-current={on ? "true" : undefined}
                  className="group block text-center"
                >
                  <span className={`block truncate text-xs tabular-nums sm:text-sm ${on ? "font-bold" : "text-ink/70"}`}>
                    {juta(t.salesIdr)}
                  </span>
                  <span className="mt-1 flex h-36 items-end border-b border-ink/30 lg:h-44">
                    <span
                      className={`mx-auto block w-full max-w-24 rounded-t-[4px] ${on ? "bg-brand-700" : "bg-brand-300 group-hover:bg-brand-400"}`}
                      style={{ height: `${(t.salesIdr / peak) * 100}%` }}
                    />
                  </span>
                  <span className={`mt-2 block text-sm capitalize ${on ? "font-bold" : ""}`}>{shortMonth(t.ym)}</span>
                  <span className="block whitespace-nowrap text-xs text-ink/65">{t.orders}<span className="max-sm:hidden"> order</span></span>
                </Link>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-ink/65 sm:hidden">Angka di bawah nama bulan adalah jumlah order.</p>
      </section>

      <SectionTitle>Per layanan</SectionTitle>
      <ServiceTable lines={lines} />
      <p className="mt-2 text-xs text-ink/60">
        Order dihitung dari tanggal dibuat, uang masuk dari tanggal terima. Modal VOA per orang diisi di halaman
        Kas, modal visa student di halaman ordernya.
      </p>

      <div className="grid xl:grid-cols-2 xl:gap-x-14">
        <div className="min-w-0">
      <SectionTitle>Per maskapai</SectionTitle>
      {airlines.length === 0 ? (
        <Empty>Belum ada tiket terjual bulan ini.</Empty>
      ) : (
        <>
        <ul className="divide-y divide-ink/15 border-t border-ink/15 lg:hidden">
          {airlines.map((a) => (
            <li key={a.airline} className="flex items-start justify-between gap-4 py-3">
              <span>
                <span className="block text-base font-semibold">{a.airline}</span>
                <span className="block text-sm text-ink/65">{a.tickets} tiket</span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block text-base font-semibold">{rp(a.revenueIdr)}</span>
                <span className="block text-sm text-ink/65">margin {rp(a.marginIdr)}</span>
              </span>
            </li>
          ))}
        </ul>
        <Card className="hidden overflow-x-auto p-0 lg:block">
          <table className="w-full text-sm">
            <thead className="border-b border-ink/30 text-left text-sm text-ink/70">
              <tr>
                <th className="px-4 py-2">Maskapai</th>
                <th className="px-2 py-2 text-right">Tiket</th>
                <th className="px-2 py-2 text-right">Penjualan</th>
                <th className="px-4 py-2 text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/15">
              {airlines.map((a) => (
                <tr key={a.airline}>
                  <td className="px-4 py-2 font-medium">{a.airline}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{a.tickets}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{rp(a.revenueIdr)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{rp(a.marginIdr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        </>
      )}

        </div>
        <div className="min-w-0">
      <SectionTitle>Uang masuk per metode</SectionTitle>
      {byMethod.size === 0 ? (
        <Empty>Belum ada pembayaran bulan ini.</Empty>
      ) : (
        <Card className="space-y-1 text-sm">
          {[...byMethod.entries()].map(([k, v]) => (
            <p key={k} className="flex justify-between">
              <span className="capitalize text-gray-600">{k}</span>
              <span className="font-medium tabular-nums">{fmtMoney(v, k.split(" ")[1])}</span>
            </p>
          ))}
        </Card>
      )}

      <SectionTitle>Alasan batal</SectionTitle>
      {reasons.length === 0 ? (
        <Empty>Tidak ada booking batal bulan ini.</Empty>
      ) : (
        <Card className="space-y-1 text-sm">
          {reasons.map((r) => (
            <p key={r.reason} className="flex justify-between gap-3">
              <span>{r.reason}</span>
              <span className="font-semibold">{r.count}</span>
            </p>
          ))}
        </Card>
      )}

        </div>
      </div>

      <SectionTitle>Unduh data</SectionTitle>
      <p className="max-w-prose text-sm text-ink/70">
        File CSV untuk cadangan atau pembukuan, bisa dibuka di Excel atau Google Sheets. Tanpa nomor paspor.
      </p>
      <div className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
        {(
          [
            ["order", "Order", "tagihan, modal, komisi, dan keuntungan"],
            ["pembayaran", "Pembayaran", "uang masuk dan refund"],
            ["customer", "Customer", "kontak, belanja, dan keuntungan"],
            ["biaya", "Biaya operasional", "dari halaman Laba"],
          ] as const
        ).map(([jenis, label, note]) => (
          <p key={jenis} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ink/10 py-3">
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="block text-xs text-ink/65">{note}</span>
            </span>
            <span className="flex gap-4">
              <a
                href={`/admin/unduh/${jenis}?bulan=${ym}`}
                download
                className="font-semibold text-brand-700 underline underline-offset-4"
              >
                <span className="capitalize">{monthLabel}</span>
              </a>
              <a href={`/admin/unduh/${jenis}`} download className="font-semibold text-brand-700 underline underline-offset-4">
                Semua
              </a>
            </span>
          </p>
        ))}
      </div>

      <SectionTitle>Belum repeat order lebih dari 12 bulan</SectionTitle>
      {dormant.length === 0 ? (
        <Empty>Tidak ada. Semua customer bertransaksi dalam 12 bulan terakhir.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0">
          {dormant.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 px-4 py-3">
              <Link href={`/admin/customer/${c.id}`} className="min-w-0">
                <p className="truncate font-medium">{c.name}</p>
                <p className="text-xs text-gray-500">
                  {displayWa(c.wa)} · terakhir {fmtDate(c.last)}
                </p>
              </Link>
              <WaButton
                href={waLink(
                  c.wa,
                  `Assalamualaikum ${c.name}, apa kabar? Temantiket mau info harga tiket Jakarta - Kairo terbaru, mau dicek sekalian?`,
                )}
              >
                Sapa
              </WaButton>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
