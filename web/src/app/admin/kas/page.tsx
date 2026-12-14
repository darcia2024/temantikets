import Link from "next/link";
import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Currency } from "@/db/schema";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  Empty,
  Field,
  Input,
  PageHeader,
  SectionTitle,
} from "@/components/ui";
import { StatStrip } from "@/components/order-table";
import { cashIdr } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { monthRange } from "@/lib/reports";
import { convert } from "@/lib/suppliers";
import { getSettings } from "@/lib/settings";
import { fmtDateTime } from "@/lib/time";
import { markDeposited, updateRates } from "./actions";

export const metadata = { title: "Kas" };

export default async function KasPage({
  searchParams,
}: PageProps<"/admin/kas">) {
  const sp = await searchParams;
  const db = await getDb();
  const settings = await getSettings();
  // Same calendar month (Jakarta) as Beranda and Laporan.
  const { start: monthStart, end: monthEnd } = monthRange(undefined);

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

  return (
    <>
      <PageHeader title="Kas & pembayaran" />
      <Flash sp={sp} />
      <StatStrip
        items={[
          { label: "Masuk bulan ini", value: fmtMoney(inIdr, "IDR"), note: `${money.length} transaksi` },
          { label: "Refund ke customer", value: fmtMoney(refundIdr, "IDR") },
          { label: "Top up supplier", value: fmtMoney(topupIdr, "IDR") },
          { label: "Komisi agen dicairkan", value: fmtMoney(payoutIdr, "IDR") },
          { label: "Arus kas bersih", value: fmtMoney(inIdr - refundIdr - topupIdr - payoutIdr, "IDR") },
        ]}
      />
      <p className="text-xs text-ink/60">
        Setara Rupiah. Kurs sekarang: USD {fmtMoney(settings.rates.USD, "IDR")}, EGP{" "}
        {fmtMoney(settings.rates.EGP, "IDR")}. Pembayaran lama tetap memakai kurs saat diterima.
      </p>

      <SectionTitle>Uang tunai yang belum disetor</SectionTitle>
      {cash.length === 0 ? (
        <Empty>Semua uang tunai sudah disetor.</Empty>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-x-5 gap-y-4">
            {[...balances.entries()].map(([holder, m]) => (
              <Card key={holder} className="pb-0">
                <p className="text-sm text-ink/70">{holder}</p>
                {[...m.entries()].map(([c, amt]) => (
                  <p key={c} className="font-semibold tabular-nums">
                    {fmtMoney(amt, c)}
                  </p>
                ))}
              </Card>
            ))}
          </div>
          <Card>
            <form action={markDeposited} className="space-y-2">
              {cash.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="paymentIds"
                    value={p.id}
                    className="h-5 w-5 accent-brand-600"
                  />
                  <span className="flex-1">
                    {fmtMoney(p.amount, p.currency)}{" "}
                    <span className="text-gray-500">
                      · {p.receivedBy} · {fmtDateTime(p.receivedAt)}
                    </span>
                  </span>
                  <Link
                    href={`/kwitansi/${p.receiptToken}`}
                    target="_blank"
                    className="text-xs text-brand-700 underline"
                  >
                    kwitansi
                  </Link>
                </label>
              ))}
              <SubmitButton>Tandai sudah disetor</SubmitButton>
            </form>
          </Card>
        </>
      )}

      <SectionTitle>Transaksi bulan ini</SectionTitle>
      {recent.length === 0 ? (
        <Empty>Belum ada transaksi bulan ini.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0">
          {recent.map((p) => (
            <Link
              key={p.id}
              href={
                p.bookingId
                  ? `/admin/tiket/${p.bookingId}`
                  : p.studentVisaId
                    ? `/admin/visa-student/${p.studentVisaId}`
                    : `/admin/voa/${p.voaId}`
              }
              className="flex items-center justify-between px-4 py-3 text-sm hover:text-brand-700"
            >
              <span>
                <span className="font-medium">
                  {fmtMoney(p.amount, p.currency)}
                </span>{" "}
                <span className="text-gray-500">
                  {p.bookingId
                    ? "Tiket"
                    : p.studentVisaId
                      ? "Visa student"
                      : "VOA"}{" "}
                  · {p.method} ·{" "}
                  {fmtDateTime(p.receivedAt)}
                </span>
              </span>
              <Badge tone={p.kind === "refund" ? "red" : "green"}>
                {p.kind}
              </Badge>
            </Link>
          ))}
        </Card>
      )}

      <SectionTitle>Kurs, modal VOA & pemegang kas</SectionTitle>
      <Card>
        <form action={updateRates} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="1 USD = Rp">
              <Input
                name="USD"
                inputMode="decimal"
                defaultValue={settings.rates.USD}
              />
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
            <Input
              name="voaCostUsd"
              inputMode="decimal"
              defaultValue={settings.voaCostUsd ?? ""}
            />
          </Field>
          <Field
            label="Pemegang kas tunai"
            hint="Pisahkan dengan koma, misal: owner, Fulan (Kairo)"
          >
            <Input
              name="cashHolders"
              defaultValue={settings.cashHolders.join(", ")}
            />
          </Field>
          <SubmitButton>Simpan</SubmitButton>
        </form>
      </Card>
    </>
  );
}
