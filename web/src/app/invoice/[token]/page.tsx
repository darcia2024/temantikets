import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Logo } from "@/components/logo";
import { PrintButton } from "@/components/print-button";
import { BankInfo } from "@/components/proof-form";
import { OWNER_WA } from "@/components/public-shell";
import { billNow } from "@/lib/invoice";
import { fmtMoney } from "@/lib/money";
import { findPayOrder } from "@/lib/pay-link";
import { orderBalance, targetIs } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { STUDENT_VISA_NAME } from "@/lib/student-visa";
import { fmtDate, fmtDateTime, fmtDepart, TZ_CAIRO } from "@/lib/time";
import { VISA_ALL_IN_NOTE } from "@/lib/visa-policy";
import { waLink } from "@/lib/wa";

export const metadata = { title: "Invoice", robots: { index: false } };

const kindLabel: Record<string, string> = {
  dp: "DP",
  pelunasan: "Pelunasan",
  penuh: "Pembayaran penuh",
  refund: "Refund",
};

export default async function InvoicePage({
  params,
}: PageProps<"/invoice/[token]">) {
  const { token } = await params;
  const o = await findPayOrder(token);
  if (!o) notFound();
  const db = await getDb();
  const settings = await getSettings();
  const order = o.kind === "booking" ? o.b : o.kind === "voa" ? o.v : o.s;
  const target =
    o.kind === "booking"
      ? { bookingId: order.id }
      : o.kind === "voa"
        ? { voaId: order.id }
        : { studentVisaId: order.id };
  const [customer, balance, payments, applicant, [pax]] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(schema.customers.id, order.customerId),
      columns: { name: true },
    }),
    orderBalance(target, settings),
    db
      .select()
      .from(schema.payments)
      .where(targetIs(schema.payments, target))
      .orderBy(asc(schema.payments.receivedAt)),
    o.kind === "student"
      ? db.query.passengers.findFirst({
          where: eq(schema.passengers.id, o.s.passengerId),
          columns: { fullName: true },
        })
      : null,
    db
      .select({ n: count() })
      .from(schema.bookingPassengers)
      .where(eq(schema.bookingPassengers.bookingId, o.kind === "booking" ? o.b.id : 0)),
  ]);
  const bill = billNow(
    {
      kind: o.kind,
      status: order.status,
      payPlan: o.kind === "voa" ? o.v.payPlan : undefined,
    },
    balance,
  );
  const money = (n: number | null) => fmtMoney(n, balance.currency);
  const open = order.status !== "batal" && !!balance.due;

  const lines: { title: string; note: string; amount: number | null }[] = [];
  if (o.kind === "voa") {
    lines.push({
      title: "Visa on Arrival Mesir",
      note: [
        o.v.rateUsd != null
          ? `${o.v.pax} orang x ${money(o.v.rateUsd)}`
          : `${o.v.pax} orang`,
        o.v.arrivalAt && `tiba di Kairo ${fmtDateTime(o.v.arrivalAt, TZ_CAIRO)}`,
      ]
        .filter(Boolean)
        .join(", "),
      amount: balance.total,
    });
  } else if (o.kind === "student") {
    lines.push({
      title: STUDENT_VISA_NAME,
      note: `Atas nama ${applicant?.fullName ?? "-"}, ongkir paspor sudah termasuk`,
      amount: balance.total,
    });
  } else {
    lines.push({
      title: `Tiket pesawat ${o.b.route.replace("-", " ke ")}`,
      note: [
        pax.n > 0 && `${pax.n} penumpang`,
        o.b.airline,
        `berangkat ${fmtDepart(o.b)}`,
      ]
        .filter(Boolean)
        .join(", "),
      amount: o.b.sellPrice,
    });
    const extra = (balance.total ?? 0) - (o.b.sellPrice ?? 0);
    if (extra > 0)
      lines.push({
        title: "Biaya perubahan tiket",
        note: "Reschedule atau ganti nama",
        amount: extra,
      });
  }

  return (
    <div className="min-h-dvh bg-brand-50 px-3 py-4 sm:py-10 print:min-h-0 print:bg-white print:p-0">
      <main className="mx-auto max-w-3xl rounded-3xl bg-white p-5 text-ink sm:p-10 print:max-w-none print:rounded-none print:p-0">
        <header className="flex items-start justify-between gap-4">
          <Logo size={34} />
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Invoice
          </h1>
        </header>

        <dl className="mt-6 grid grid-cols-2 gap-4 sm:mt-9 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-sm text-ink/65">Nomor invoice</dt>
            <dd className="font-semibold">INV-{order.code}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-ink/65">Ditagihkan ke</dt>
            <dd className="break-words font-semibold">{customer?.name ?? "-"}</dd>
          </div>
          <div className="text-right">
            <dt className="text-sm text-ink/65">Tanggal order</dt>
            <dd className="font-semibold">{fmtDate(order.createdAt)}</dd>
          </div>
        </dl>

        <section className="mt-6 rounded-2xl bg-brand-200 p-5 text-navy [print-color-adjust:exact] sm:mt-8 sm:p-7">
          <h2 className="font-semibold">{bill.label}</h2>
          {order.status !== "batal" && bill.amount !== null && (
            <p className="mt-0.5 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {money(open ? bill.amount : balance.paid)}
            </p>
          )}
          {bill.note && <p className="mt-2">{bill.note}</p>}
          {open && (
            <Link
              href={`/bayar/${token}`}
              className="mt-5 flex min-h-12 items-center justify-center rounded-full bg-navy px-7 font-semibold text-white hover:bg-brand-900 sm:inline-flex print:hidden"
            >
              Kirim bukti transfer
            </Link>
          )}
        </section>

        <section className="mt-7 sm:mt-9">
          <h2 className="text-lg font-bold">Rincian</h2>
          <ul className="mt-2 divide-y divide-ink/10">
            {lines.map((l) => (
              <li key={l.title} className="flex justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{l.title}</p>
                  <p className="text-sm text-ink/70">{l.note}</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">
                  {money(l.amount)}
                </p>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-ink/20 pt-3 tabular-nums">
            <div className="flex justify-between gap-4">
              <dt>Total</dt>
              <dd className="font-semibold">{money(balance.total)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Sudah dibayar</dt>
              <dd className="font-semibold">{money(balance.paid)}</dd>
            </div>
            {order.status !== "batal" && (
              <div className="flex justify-between gap-4 text-lg font-bold">
                <dt>Sisa</dt>
                <dd>{money(balance.due)}</dd>
              </div>
            )}
          </dl>
          {o.kind === "voa" && (
            <p className="mt-3 text-sm text-ink/70">{VISA_ALL_IN_NOTE}</p>
          )}
        </section>

        {payments.length > 0 && (
          <section className="mt-7 sm:mt-9">
            <h2 className="text-lg font-bold">Pembayaran masuk</h2>
            <ul className="mt-2 divide-y divide-ink/10">
              {payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-4 py-2.5">
                  <span>
                    {kindLabel[p.kind]}, {fmtDate(p.receivedAt)}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {fmtMoney(p.amount, p.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {open && (
          <section className="mt-7 sm:mt-9">
            <h2 className="mb-2 text-lg font-bold">Cara bayar</h2>
            <BankInfo accounts={settings.bankAccounts} />
            {balance.currency === "USD" && (
              <p className="mt-3 text-sm text-ink/80">
                Pembayaran dalam Rupiah. Tanyakan nominal Rupiahnya lewat
                WhatsApp sebelum transfer.
              </p>
            )}
            <p className="mt-2 text-sm text-ink/80">
              Pembayaran yang sudah masuk tidak bisa direfund.{" "}
              <Link
                href="/syarat#refund"
                className="font-semibold text-brand-700 underline underline-offset-4 print:hidden"
              >
                Baca aturannya
              </Link>
            </p>
          </section>
        )}

        <div className="mt-8 flex flex-wrap gap-2 print:hidden">
          <PrintButton className="min-h-11" />
          <a
            href={waLink(
              OWNER_WA(),
              `Assalamualaikum Temantiket, saya mau tanya invoice ${order.code}.`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium ring-1 ring-ink/15 hover:bg-ink/[0.03]"
          >
            Tanya lewat WhatsApp
          </a>
        </div>
      </main>
    </div>
  );
}
