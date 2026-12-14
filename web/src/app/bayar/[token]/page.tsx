import { VISA_ALL_IN_NOTE } from "@/lib/visa-policy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { HelpCard, Icon, Panel, PublicShell } from "@/components/public-shell";
import { BankInfo, ProofForm } from "@/components/proof-form";
import { PublicFlash } from "@/components/public-flash";
import { Badge } from "@/components/ui";
import { fmtMoney } from "@/lib/money";
import { orderBalance } from "@/lib/payments";
import { publicGuard, submitProof } from "@/lib/proofs";
import { getSettings } from "@/lib/settings";
import { bookingStatusMeta, voaStatusMeta } from "@/lib/status";
import { fmtDateTime, fmtDepart } from "@/lib/time";

export const metadata = { title: "Pembayaran", robots: { index: false } };

const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

async function findOrder(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const b = await db.query.bookings.findFirst({
    where: eq(schema.bookings.payToken, token),
  });
  if (b) return { kind: "booking" as const, b };
  const v = await db.query.voaOrders.findFirst({
    where: eq(schema.voaOrders.payToken, token),
  });
  if (v) return { kind: "voa" as const, v };
  return null;
}

async function send(token: string, formData: FormData) {
  "use server";
  const back = `/bayar/${token}`;
  await publicGuard(
    back,
    async () => {
      const o = await findOrder(token);
      if (!o) notFound();
      const order =
        o.kind === "booking"
          ? { ...o.b, kind: o.kind }
          : { ...o.v, kind: o.kind };
      await submitProof(order, formData, "link", "link");
    },
    "terkirim",
  );
}

export default async function PayPage({
  params,
  searchParams,
}: PageProps<"/bayar/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const o = await findOrder(token);
  if (!o) notFound();
  const db = await getDb();
  const settings = await getSettings();
  const customerId = o.kind === "booking" ? o.b.customerId : o.v.customerId;
  const target =
    o.kind === "booking" ? { bookingId: o.b.id } : { voaId: o.v.id };
  const [customer, balance, proofs] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(schema.customers.id, customerId),
    }),
    orderBalance(target, settings),
    db
      .select()
      .from(schema.paymentProofs)
      .where(
        o.kind === "booking"
          ? eq(schema.paymentProofs.bookingId, o.b.id)
          : eq(schema.paymentProofs.voaId, o.v.id),
      )
      .orderBy(desc(schema.paymentProofs.createdAt))
      .limit(5),
  ]);
  // First name only: this link may be forwarded to family.
  const firstName = customer?.name.split(/\s+/)[0] ?? "";
  const status = o.kind === "booking" ? o.b.status : o.v.status;
  const cancelled = status === "batal";
  const paidOff = balance.due === 0;
  const code = o.kind === "booking" ? o.b.code : o.v.code;

  const statusLabel =
    o.kind === "booking"
      ? bookingStatusMeta[o.b.status].label
      : voaStatusMeta[o.v.status].public;
  const statusTone =
    o.kind === "booking"
      ? bookingStatusMeta[o.b.status].tone
      : voaStatusMeta[o.v.status].tone;
  const pct =
    balance.total && balance.total > 0
      ? Math.min(100, Math.round((balance.paid / balance.total) * 100))
      : paidOff
        ? 100
        : 0;

  return (
    <PublicShell
      eyebrow={`Kode order ${code}`}
      top="Pembayaran."
      bottom={`${o.kind === "booking" ? "Tiket pesawat" : "Visa on Arrival Mesir"} · ${firstName}`}
      lead="Link ini boleh diteruskan ke orang tua atau keluarga yang membayar."
      photo={null}
    >
      <PublicFlash sp={sp} />
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-20">
        <div>
          <Panel>
            <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:justify-between sm:gap-3">
              <div>
                <p className="text-xs text-ink/60">
                  {paidOff ? "Status pembayaran" : "Sisa tagihan"}
                </p>
                <p
                  className={`mt-0.5 text-3xl font-bold sm:mt-1 sm:text-4xl tracking-[-0.022em] ${paidOff ? "text-emerald-600" : "text-ink"}`}
                >
                  {paidOff ? "Lunas" : fmtMoney(balance.due, balance.currency)}
                </p>
              </div>
              <Badge tone={statusTone}>{statusLabel}</Badge>
            </div>
            <div className="mt-3 sm:mt-5">
              <div className="h-2 overflow-hidden rounded-full bg-ink/[0.06]">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-ink/65">
                <span>Dibayar {fmtMoney(balance.paid, balance.currency)}</span>
                <span>Total {fmtMoney(balance.total, balance.currency)}</span>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-ink/5 pt-3 sm:mt-5 sm:grid-cols-3 sm:gap-3 sm:pt-5">
              {(o.kind === "booking"
                ? [
                    { l: "Rute", v: o.b.route.replace("-", " → ") },
                    { l: "Maskapai", v: o.b.airline ?? "-" },
                    { l: "Berangkat", v: fmtDepart(o.b) },
                  ]
                : [
                    { l: "Layanan", v: "OK to Board + Mandub" },
                    { l: "Jumlah", v: `${o.v.pax} orang` },
                    { l: "Kode order", v: code },
                  ]
              ).map((d) => (
                <div key={d.l}>
                  <dt className="text-xs text-ink/60">{d.l}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{d.v}</dd>
                </div>
              ))}
            </dl>
            {o.kind === "booking" &&
              o.b.status === "hold" &&
              o.b.timeLimitAt && (
                <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <Icon name="clock" size={18} />
                  Bayar sebelum {fmtDateTime(o.b.timeLimitAt)} supaya kursi
                  tidak lepas.
                </p>
              )}
            {o.kind === "voa" &&
              !paidOff &&
              ["konfirmasi", "dokumen"].includes(o.v.status) &&
              balance.total != null && (
                <p className="mt-4 text-sm text-ink/80">
                  DP 50%:{" "}
                  <span className="font-semibold">
                    {fmtMoney(balance.total / 2, "USD")}
                  </span>
                  . Sisanya dilunasi setelah OK to Board terbit.
                </p>
              )}
            {o.kind === "voa" && (
              <p className="mt-2 text-sm text-ink/80">{VISA_ALL_IN_NOTE}</p>
            )}
          </Panel>

          {proofs.length > 0 && (
            <Panel title="Bukti yang sudah dikirim">
              <ul className="divide-y divide-ink/5">
                {proofs.map((p) => (
                  <li key={p.id} className="py-3 text-sm first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">
                        {fmtMoney(p.amount, p.currency)}
                      </span>
                      <Badge
                        tone={
                          p.status === "diterima"
                            ? "green"
                            : p.status === "ditolak"
                              ? "red"
                              : "amber"
                        }
                      >
                        {p.status === "menunggu"
                          ? "Sedang dicek"
                          : p.status === "diterima"
                            ? "Diterima"
                            : "Ditolak"}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink/65">
                      {fmtDateTime(p.createdAt)}
                    </p>
                    {p.status === "ditolak" && p.rejectReason && (
                      <p className="mt-1 text-xs text-red-700">
                        {p.rejectReason}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <aside className="space-y-5 max-lg:border-t max-lg:border-ink/15 max-lg:pt-5">
          {!cancelled && !paidOff && (
            <Panel
              title="Bayar sekarang"
              sub="Transfer, lalu kirim buktinya di sini."
            >
              <div className="space-y-4">
                <p className="text-sm text-ink/80">
                  Periksa dulu nama dan jadwalnya.{" "}
                  <strong className="font-semibold text-ink">
                    Pembayaran yang sudah masuk tidak bisa direfund.
                  </strong>{" "}
                  <Link
                    href="/syarat#refund"
                    className="font-medium text-brand-700 underline underline-offset-4"
                  >
                    Baca aturannya
                  </Link>
                </p>
                <BankInfo accounts={settings.bankAccounts} />
                <ProofForm
                  action={send.bind(null, token)}
                  suggested={{
                    amount: balance.due,
                    currency: balance.currency,
                  }}
                />
              </div>
            </Panel>
          )}
          <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-ink/65">
            <Icon name="shield" size={16} />
            Nomor rekening hanya dari WhatsApp resmi Temantiket atau halaman
            ini. Hati-hati dengan rekening lain.
          </p>
          <HelpCard
            title="Ada pertanyaan soal tagihan?"
            body="Sebutkan kode order supaya cepat kami cek."
            waText={`Assalamualaikum Temantiket, saya mau tanya pembayaran ${code}.`}
          />
        </aside>
      </div>
    </PublicShell>
  );
}
