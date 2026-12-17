import Link from "next/link";
import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Currency } from "@/db/schema";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { Empty, Field, Input, PageHeader } from "@/components/ui";
import { expensesBetween } from "@/lib/expenses";
import { cashIdr, orderHref, orderLines, spentIdr } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { monthRange, shiftMonth } from "@/lib/reports";
import { convert } from "@/lib/suppliers";
import { getSettings } from "@/lib/settings";
import { fmtDateTime, TZ_WIB } from "@/lib/time";
import { markDeposited, updateRates } from "./actions";

export const metadata = { title: "Kas" };

const kindLabel: Record<string, string> = {
  dp: "DP",
  pelunasan: "Pelunasan",
  penuh: "Bayar penuh",
  refund: "Refund",
};
const dayLabel = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ_WIB,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const clock = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ_WIB,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default async function KasPage({
  searchParams,
}: PageProps<"/admin/kas">) {
  const sp = await searchParams;
  const db = await getDb();
  const settings = await getSettings();
  // Same calendar month (Jakarta) as Beranda and Laporan.
  const { start: monthStart, end: monthEnd, ym } = monthRange(undefined);

  const [cash, recent] = await Promise.all([
    db
      .select()
      .from(schema.payments)
      .where(
        and(
          eq(schema.payments.method, "tunai"),
          isNull(schema.payments.depositedAt),
        ),
      )
      .orderBy(desc(schema.payments.receivedAt)),
    db
      .select()
      .from(schema.payments)
      .where(and(gte(schema.payments.receivedAt, monthStart), lt(schema.payments.receivedAt, monthEnd)))
      .orderBy(desc(schema.payments.receivedAt)),
  ]);

  // Cash currently held, per holder and currency (refunds paid out reduce it).
  const balances = new Map<string, Map<Currency, number>>();
  for (const p of cash) {
    const m = balances.get(p.receivedBy) ?? new Map<Currency, number>();
    m.set(
      p.currency,
      (m.get(p.currency) ?? 0) + (p.kind === "refund" ? -p.amount : p.amount),
    );
    balances.set(p.receivedBy, m);
  }
  const money = recent.filter((p) => p.method !== "poin");
  const inIdr = cashIdr(money.filter((p) => p.kind !== "refund"), settings.rates);
  const refundIdr = Math.abs(cashIdr(money.filter((p) => p.kind === "refund"), settings.rates));

  // Money going out: deposit top ups to suppliers and commission paid to agents.
  const [topups, payouts] = await Promise.all([
    db
      .select({ amount: schema.supplierLedger.amount, currency: schema.suppliers.currency })
      .from(schema.supplierLedger)
      .innerJoin(schema.suppliers, eq(schema.suppliers.id, schema.supplierLedger.supplierId))
      .where(
        and(
          eq(schema.supplierLedger.kind, "topup"),
          gte(schema.supplierLedger.createdAt, monthStart),
          lt(schema.supplierLedger.createdAt, monthEnd),
        ),
      ),
    db
      .select({ amount: schema.agentLedger.amount, currency: schema.agentLedger.currency })
      .from(schema.agentLedger)
      .where(
        and(
          eq(schema.agentLedger.kind, "cair"),
          gte(schema.agentLedger.createdAt, monthStart),
          lt(schema.agentLedger.createdAt, monthEnd),
        ),
      ),
  ]);
  const sumIdr = (rows: { amount: number; currency: Currency }[]) =>
    rows.reduce((s, r) => s + Math.round(convert(Math.abs(r.amount), r.currency, "IDR", settings.rates)), 0);
  const topupIdr = sumIdr(topups);
  const payoutIdr = sumIdr(payouts);
  const costIdr = spentIdr(await expensesBetween(`${ym}-01`, `${shiftMonth(ym, 1)}-01`), settings.rates);

  // Whose payment each line is, and the month as a day-by-day journal.
  const orders = new Map((await orderLines(settings)).map((l) => [`${l.kind}${l.id}`, l]));
  const orderOf = (p: (typeof recent)[number]) =>
    orders.get(
      p.bookingId ? `tiket${p.bookingId}` : p.studentVisaId ? `student${p.studentVisaId}` : `voa${p.voaId}`,
    );
  const days = new Map<string, typeof recent>();
  for (const p of recent) {
    const k = dayLabel.format(p.receivedAt);
    days.set(k, [...(days.get(k) ?? []), p]);
  }

  return (
    <>
      <PageHeader
        title="Kas & pembayaran"
        note={
          cash.length
            ? `${cash.length} penerimaan tunai belum disetor.`
            : "Semua uang tunai sudah disetor."
        }
        stats={[
          {
            label: "Arus kas bersih",
            value: fmtMoney(inIdr - refundIdr - topupIdr - payoutIdr - costIdr, "IDR"),
            note: "bulan ini",
          },
          {
            label: "Masuk",
            value: fmtMoney(inIdr, "IDR"),
            note: refundIdr ? `${money.length} transaksi, sebelum refund ${fmtMoney(refundIdr, "IDR")}` : `${money.length} transaksi`,
          },
          { label: "Top up supplier", value: fmtMoney(topupIdr, "IDR") },
          { label: "Komisi dicairkan", value: fmtMoney(payoutIdr, "IDR") },
          { label: "Biaya usaha", value: fmtMoney(costIdr, "IDR"), href: "/admin/laba#biaya" },
          { label: "Refund", value: fmtMoney(refundIdr, "IDR") },
        ]}
      />
      <Flash sp={sp} />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-14">
        <section className="min-w-0 max-xl:order-2">
          <h2 className="text-lg font-bold">Transaksi bulan ini</h2>
          {recent.length === 0 ? (
            <Empty>Belum ada transaksi bulan ini.</Empty>
          ) : (
            [...days].map(([day, rows]) => (
              <section key={day} className="mt-4">
                <h3 className="text-sm font-semibold text-ink/70">{day}</h3>
                <ul className="divide-y divide-ink/10">
                  {rows.map((p) => {
                    const o = orderOf(p);
                    const out = p.kind === "refund";
                    return (
                      <li key={p.id}>
                        <Link
                          href={o ? orderHref(o) : "/admin/order"}
                          className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-baseline gap-x-3 py-3 transition-colors lg:-mx-3 lg:items-center lg:gap-x-4 lg:px-3 lg:hover:bg-brand-50"
                        >
                          <span className="text-sm tabular-nums text-ink/65">
                            {clock.format(p.receivedAt)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-semibold">{o?.customer ?? "Order"}</span>
                            <span className="block text-sm text-ink/70 lg:truncate">
                              {kindLabel[p.kind] ?? p.kind} <span className="whitespace-nowrap">{o?.code}</span>, {p.method}
                              {p.method === "tunai" ? ` di ${p.receivedBy}` : ""}
                            </span>
                          </span>
                          <span className="text-right font-bold tabular-nums">
                            {out ? "-" : "+"}
                            {fmtMoney(Math.abs(p.amount), p.currency)}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </section>

        <div className="min-w-0 max-xl:contents xl:space-y-8">
          {cash.length > 0 && (
            <section className="rounded-2xl bg-brand-200 p-5 text-navy">
              <h2 className="text-lg font-bold">Tunai belum disetor</h2>
              <dl className="mt-2 space-y-1">
                {[...balances.entries()].map(([holder, m]) => (
                  <div key={holder} className="flex items-baseline justify-between gap-4">
                    <dt>{holder}</dt>
                    <dd className="text-right text-xl font-bold tabular-nums">
                      {[...m.entries()].map(([c, amt]) => (
                        <span key={c} className="block">
                          {fmtMoney(amt, c)}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
              <form action={markDeposited} className="mt-3">
                <ul className="divide-y divide-navy/15 border-y border-navy/15">
                  {cash.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 text-sm">
                      <label className="flex min-h-12 flex-1 items-center gap-3 py-2">
                        <input
                          type="checkbox"
                          name="paymentIds"
                          value={p.id}
                          className="h-5 w-5 shrink-0 accent-brand-700"
                        />
                        <span>
                          <span className="block font-semibold tabular-nums">
                            {fmtMoney(p.amount, p.currency)}
                          </span>
                          <span className="block text-xs">
                            {p.receivedBy}, {fmtDateTime(p.receivedAt)}
                          </span>
                        </span>
                      </label>
                      <Link
                        href={`/kwitansi/${p.receiptToken}`}
                        target="_blank"
                        className="tap text-xs font-semibold underline underline-offset-4"
                      >
                        Kwitansi
                      </Link>
                    </li>
                  ))}
                </ul>
                <SubmitButton variant="secondary" className="mt-4 w-full !ring-0">
                  Tandai sudah disetor
                </SubmitButton>
              </form>
            </section>
          )}

          <section className="max-xl:order-3">
            <h2 className="text-lg font-bold">Kurs dan modal VOA</h2>
            <p className="mt-1 text-sm text-ink/70">
              Dipakai untuk menyetarakan semua angka ke Rupiah. Pembayaran lama tetap memakai kurs saat
              diterima.
            </p>
            <form action={updateRates} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="1 USD = Rp">
                  <Input name="USD" inputMode="decimal" defaultValue={settings.rates.USD} />
                </Field>
                <Field label="Rp1 juta = LE">
                  <Input
                    name="lePerJuta"
                    inputMode="decimal"
                    defaultValue={Math.round((1_000_000 / settings.rates.EGP) * 100) / 100}
                  />
                </Field>
              </div>
              <Field
                label="Modal VOA per orang (US$)"
                hint="Hanya tampil di halaman owner. Kosongkan kalau belum mau dihitung."
              >
                <Input name="voaCostUsd" inputMode="decimal" defaultValue={settings.voaCostUsd ?? ""} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fee tim jemput (Rp)" hint="Per order, kalau jemput pakai tim.">
                  <Input name="pickupFeeIdr" inputMode="numeric" defaultValue={settings.pickup.feeIdr ?? ""} />
                </Field>
                <Field label="Ongkos jemput PP (Rp)">
                  <Input name="pickupTransportIdr" inputMode="numeric" defaultValue={settings.pickup.transportIdr ?? ""} />
                </Field>
              </div>
              <Field
                label="Pemegang kas tunai"
                hint="Pisahkan dengan koma, misal: owner, Fulan (Kairo)"
              >
                <Input name="cashHolders" defaultValue={settings.cashHolders.join(", ")} />
              </Field>
              <SubmitButton variant="secondary">Simpan</SubmitButton>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
