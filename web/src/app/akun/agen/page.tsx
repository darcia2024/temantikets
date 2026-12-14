import Link from "next/link";
import type { ReactNode } from "react";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  max,
  ne,
  notInArray,
} from "drizzle-orm";
import { CopyButton } from "@/components/copy-button";
import { Icon, Panel } from "@/components/public-shell";
import { btn } from "@/components/ui";
import { getDb, schema } from "@/db";
import {
  agentBalance,
  agentHistory,
  agentKindLabel,
  fmtCommission,
} from "@/lib/agents";
import { ensureReferralCode, requireMember } from "@/lib/member";
import { missionBoard, missionExpired } from "@/lib/missions";
import { pointBalance } from "@/lib/points";
import { getSettings } from "@/lib/settings";
import { fmtDate, wibMonthStart, wibYearMonth } from "@/lib/time";
import { appUrl, waLink } from "@/lib/wa";

export const metadata = { title: "Dashboard agen" };

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl bg-white px-3.5 py-3 sm:rounded-3xl sm:p-5">
      <p className="text-xs text-ink/70 sm:text-sm">{label}</p>
      <p className="text-lg font-bold sm:mt-1.5 sm:text-2xl tracking-[-0.022em] tabular-nums">
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs text-ink/65">{sub}</p>}
    </div>
  );
}

const ROW =
  "flex items-center px-4 py-2.5 sm:rounded-3xl sm:bg-white sm:py-3";

/** Rows as one card with lines on phones, separate cards from tablet up. Past 5 rows, the rest opens on tap. */
function RowList({ children }: { children: ReactNode[] }) {
  const list =
    "divide-y divide-ink/10 overflow-hidden rounded-3xl bg-white sm:space-y-2 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:bg-transparent";
  const rest = children.slice(5);
  return (
    <>
      <ul className={list}>{children.slice(0, 5)}</ul>
      {rest.length > 0 && (
        <details className="group mt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-full text-sm font-semibold text-brand-700 hover:bg-brand-100 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Lihat {rest.length} lagi</span>
            <span className="hidden group-open:inline">Tampilkan sedikit</span>
          </summary>
          <ul className={`${list} mt-2`}>{rest}</ul>
        </details>
      )}
    </>
  );
}

export default async function AgenAkunPage() {
  const me = await requireMember();
  if (me.agentStatus !== "aktif") {
    return (
      <Panel className="space-y-3 text-sm text-ink/80">
        <p className="text-xl font-bold tracking-[-0.022em] text-ink">Dashboard agen</p>
        {me.agentStatus === "menunggu" ? (
          <p>
            Pendaftaran agenmu sedang dicek. Temantiket akan mengabari lewat
            WhatsApp.
          </p>
        ) : (
          <>
            <p>Dapat komisi dari setiap tiket dan VOA yang kamu bantu jual.</p>
            <Link
              href="/agen"
              className={btn.primary}
            >
              Daftar jadi agen
            </Link>
          </>
        )}
      </Panel>
    );
  }

  const db = await getDb();
  const settings = await getSettings();
  const r = settings.agent;
  const now = new Date();
  // Months follow the Jakarta calendar, not the server's UTC clock.
  const ym = wibYearMonth(now);
  const sixMonthsAgo = wibMonthStart(ym.y, ym.m - 5);
  const monthStart = wibMonthStart(ym.y, ym.m);

  const [missions, points] = await Promise.all([
    missionBoard(),
    pointBalance(me.id),
  ]);
  const [balance, history, code, myCustomers, earnings] = await Promise.all([
    agentBalance(me.id),
    agentHistory(me.id, 20),
    ensureReferralCode(me),
    db
      .select({
        id: schema.customers.id,
        name: schema.customers.name,
        createdAt: schema.customers.createdAt,
      })
      .from(schema.customers)
      .where(eq(schema.customers.referredById, me.id))
      .orderBy(desc(schema.customers.createdAt)),
    db
      .select({
        amount: schema.agentLedger.amount,
        currency: schema.agentLedger.currency,
        createdAt: schema.agentLedger.createdAt,
      })
      .from(schema.agentLedger)
      .where(
        and(
          eq(schema.agentLedger.agentId, me.id),
          eq(schema.agentLedger.kind, "komisi"),
        ),
      ),
  ]);

  // Orders per customer of this agent (no prices or personal data, just counts).
  const ids = myCustomers.map((c) => c.id);
  const [bk, vo] = ids.length
    ? await Promise.all([
        db
          .select({
            id: schema.bookings.customerId,
            n: count(),
            last: max(schema.bookings.createdAt),
          })
          .from(schema.bookings)
          .where(
            and(
              inArray(schema.bookings.customerId, ids),
              notInArray(schema.bookings.status, ["batal", "penawaran"]),
            ),
          )
          .groupBy(schema.bookings.customerId),
        db
          .select({
            id: schema.voaOrders.customerId,
            n: count(),
            last: max(schema.voaOrders.createdAt),
          })
          .from(schema.voaOrders)
          .where(
            and(
              inArray(schema.voaOrders.customerId, ids),
              ne(schema.voaOrders.status, "batal"),
            ),
          )
          .groupBy(schema.voaOrders.customerId),
      ])
    : [[], []];
  const orders = new Map<
    number,
    { tiket: number; voa: number; last: Date | null }
  >();
  for (const [rows, kind] of [
    [bk, "tiket"],
    [vo, "voa"],
  ] as const) {
    for (const x of rows) {
      const o = orders.get(x.id) ?? { tiket: 0, voa: 0, last: null };
      o[kind] += x.n;
      if (x.last && (!o.last || x.last > o.last)) o.last = x.last;
      orders.set(x.id, o);
    }
  }

  // Totals and a 6-month chart (USD converted to Rupiah at today's rate, for the chart only).
  const usdRate = settings.rates.USD;
  const total = { IDR: 0, USD: 0 };
  const month = { IDR: 0, USD: 0 };
  const buckets = Array.from({ length: 6 }, (_, i) => {
    const d = wibYearMonth(wibMonthStart(ym.y, ym.m - 5 + i));
    return {
      key: `${d.y}-${d.m}`,
      label: MONTHS[d.m],
      idr: 0,
    };
  });
  for (const e of earnings) {
    const cur = e.currency as "IDR" | "USD";
    total[cur] += e.amount;
    if (e.createdAt >= monthStart) month[cur] += e.amount;
    if (e.createdAt >= sixMonthsAgo) {
      const em = wibYearMonth(e.createdAt);
      const b = buckets.find((x) => x.key === `${em.y}-${em.m}`);
      if (b) b.idr += cur === "USD" ? e.amount * usdRate : e.amount;
    }
  }
  const peak = Math.max(1, ...buckets.map((b) => b.idr));
  const ordersThisMonth = earnings.filter(
    (e) => e.createdAt >= monthStart,
  ).length;
  const buyers = [...orders.values()].filter((o) => o.tiket + o.voa > 0).length;

  const link = appUrl(`/?ref=${code}`);
  const ownerWa = process.env.OWNER_WA || "6281311506025";
  const cair = waLink(
    ownerWa,
    `Assalamualaikum Temantiket, saya ${me.name} (agen ${code}) mau mencairkan komisi.\nSaldo di akun: ${fmtCommission(balance.IDR, "IDR")}` +
      (balance.USD ? ` + ${fmtCommission(balance.USD, "USD")}` : "") +
      (me.agentBank ? `\nRekening: ${me.agentBank}` : ""),
  );
  const templates = [
    {
      title: "Tiket Jakarta ⇄ Kairo",
      text: `Mau pulang kampung atau balik ke Kairo? Temantiket bandingkan beberapa maskapai CGK ⇄ CAI dan kirim harga terbaru lewat WhatsApp. Cek di sini: ${link}`,
    },
    {
      title: "Visa Munakhabat Mesir",
      text: `Masuk Mesir pakai VOA? Temantiket urus OK to Board sebelum berangkat, lalu Mandub jemput di gate Bandara Kairo sampai keluar. Info & pesan: ${link}`,
    },
    {
      title: "Paket hemat",
      text: `Beli tiket + VOA sekaligus di Temantiket, VOA-nya lebih murah per orang. Satu tim urus dari Jakarta sampai gate Kairo: ${link}`,
    },
  ];

  const initialsOf = (name: string) =>
    name
      .replace(/\(.*?\)/g, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");

  return (
    <div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px]">
      {/* ============ kolom utama ============ */}
      <div className="min-w-0 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-[-0.022em] sm:text-3xl">
              Dashboard agen
            </h2>
            <p className="mt-0.5 text-sm text-ink/70">
              Bulan ini {ordersThisMonth} order masuk dari customermu.
            </p>
          </div>
          <Link
            href="/akun/agen/order"
            className="hidden h-10 items-center gap-2 rounded-full bg-brand-200 px-4 sm:inline-flex text-sm font-semibold text-brand-900 transition hover:bg-brand-300"
          >
            Tracking order customer
            <span aria-hidden>→</span>
          </Link>
        </div>

        {/* Saldo + angka penting */}
        <div className="space-y-2 sm:space-y-3 [&>*]:min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-brand-300 p-4 sm:items-end sm:gap-4 text-brand-900 sm:p-6">
            <div>
              <p className="text-sm font-medium">Saldo komisi</p>
              <p className="text-2xl font-bold tracking-[-0.022em] tabular-nums sm:mt-2 sm:text-4xl">
                {fmtCommission(balance.IDR, "IDR")}
              </p>
              {balance.USD !== 0 && (
                <p className="font-semibold tabular-nums sm:text-lg">
                  + {fmtCommission(balance.USD, "USD")}
                </p>
              )}
              <p className="text-xs text-brand-900/80 sm:mt-1">belum dicairkan</p>
            </div>
            <a
              href={cair}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-brand-900 transition hover:bg-brand-50 active:scale-[0.98]"
            >
              Minta pencairan
            </a>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
            <Stat
              label="Komisi bulan ini"
              value={fmtCommission(month.IDR, "IDR")}
              sub={`${month.USD ? `+ ${fmtCommission(month.USD, "USD")} · ` : ""}${ordersThisMonth} order`}
            />
            <Stat
              label="Total komisi"
              value={fmtCommission(total.IDR, "IDR")}
              sub={
                total.USD
                  ? `+ ${fmtCommission(total.USD, "USD")}`
                  : "sejak jadi agen"
              }
            />
            <Stat
              label="Customer kamu"
              value={String(myCustomers.length)}
              sub={`${buyers} sudah order`}
            />
          </div>
        </div>

        {/* Misi */}
        <section>
          <div className="mb-2 flex items-end justify-between gap-3 sm:mb-3">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.022em] sm:text-xl">
                Misi agen
              </h2>
              <p className="text-sm text-ink/70">
                Selesaikan misi, Temantiket kirim poinnya ke akunmu.
              </p>
            </div>
            <Link
              href="/akun/poin"
              className="shrink-0 rounded-2xl bg-brand-100 px-3 py-1.5 text-right sm:px-4 sm:py-2 transition hover:bg-brand-200"
            >
              <span className="block text-xs text-ink/70">Poin kamu</span>
              <span className="block text-lg font-bold leading-tight tracking-[-0.022em] text-brand-900 sm:text-xl">
                {points.toLocaleString("id-ID")}
                <span className="ml-1 text-xs font-normal text-ink/70">
                  ≈{" "}
                  {fmtCommission(points * settings.points.pointValueIdr, "IDR")}
                </span>
              </span>
            </Link>
          </div>
          {missions.length === 0 ? (
            <p className="rounded-3xl bg-white p-5 text-sm text-ink/70">
              Belum ada misi aktif. Nanti misi baru muncul di sini.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              {missions.map((m) => {
                const at = m.doneBy.get(me.id);
                const expired = !at && missionExpired(m.endsOn);
                return (
                  <li
                    key={m.id}
                    className={`flex flex-col rounded-2xl p-3.5 sm:rounded-3xl sm:p-4 ${at ? "bg-brand-200 text-brand-900" : expired ? "bg-white opacity-60" : "bg-white"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug">{m.title}</p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${at ? "bg-white text-brand-900" : "bg-brand-100 text-brand-900"}`}
                      >
                        +{m.points.toLocaleString("id-ID")}
                      </span>
                    </div>
                    {m.description && (
                      <p
                        className={`mt-0.5 text-sm sm:mt-1.5 ${at ? "text-brand-900/85" : "text-ink/70"}`}
                      >
                        {m.description}
                      </p>
                    )}
                    <p
                      className={`mt-auto pt-1.5 text-xs font-medium sm:pt-3 sm:text-sm ${at ? "text-brand-900" : "text-ink/65"}`}
                    >
                      {at
                        ? `✓ Selesai · poin masuk ${fmtDate(at)}`
                        : expired
                          ? "Waktu habis"
                          : m.endsOn
                            ? `Berlaku sampai ${fmtDate(m.endsOn)}`
                            : "Sedang berjalan"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Customer + riwayat */}
        <div className="grid gap-5 sm:gap-6 [&>*]:min-w-0">
          <section>
            <h2 className="mb-2 text-lg font-bold sm:mb-3 sm:text-xl tracking-[-0.022em]">
              Customer kamu
              <sup className="ml-1 text-xs font-medium text-ink/55">
                {myCustomers.length}
              </sup>
            </h2>
            {myCustomers.length === 0 ? (
              <p className="rounded-3xl bg-white p-5 text-sm text-ink/70">
                Belum ada. Bagikan link agenmu ke grup WA atau kenalan.
              </p>
            ) : (
              <RowList>
                {myCustomers.slice(0, 30).map((c) => {
                  const o = orders.get(c.id);
                  const n = (o?.tiket ?? 0) + (o?.voa ?? 0);
                  return (
                    <li
                      key={c.id}
                      className={`${ROW} gap-3`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">
                        {initialsOf(c.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {c.name}
                        </span>
                        <span className="block truncate text-xs text-ink/65">
                          {n
                            ? `${o!.tiket} tiket · ${o!.voa} VOA · terakhir ${fmtDate(o!.last)}`
                            : `Bergabung ${fmtDate(c.createdAt)}`}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${n ? "bg-brand-200 text-brand-900" : "bg-brand-50 text-ink/65"}`}
                      >
                        {n ? `${n} order` : "Belum order"}
                      </span>
                    </li>
                  );
                })}
              </RowList>
            )}
          </section>
          <section>
            <h2 className="mb-2 text-lg font-bold sm:mb-3 sm:text-xl tracking-[-0.022em]">
              Riwayat komisi
            </h2>
            {history.length === 0 ? (
              <p className="rounded-3xl bg-white p-5 text-sm text-ink/70">
                Belum ada komisi. Komisi masuk otomatis setelah order customermu
                diproses.
              </p>
            ) : (
              <RowList>
                {history.map((h) => (
                  <li
                    key={h.id}
                    className={`${ROW} justify-between gap-3`}
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {agentKindLabel[h.kind] ?? h.kind}
                      </span>
                      <span className="block truncate text-xs text-ink/65">
                        {h.note ?? ""} · {fmtDate(h.createdAt)}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${h.amount > 0 ? "text-brand-800" : "text-ink/70"}`}
                    >
                      {h.amount > 0 ? "+" : "-"}
                      {fmtCommission(Math.abs(h.amount), h.currency)}
                    </span>
                  </li>
                ))}
              </RowList>
            )}
          </section>
        </div>
      </div>

      {/* ============ panel kanan ============ */}
      <aside className="min-w-0 space-y-2 sm:space-y-4 lg:border-l lg:border-brand-100 lg:pl-6">
        <div className="rounded-3xl bg-brand-100 p-4 sm:p-5">
          <p className="text-sm font-medium text-brand-900">Kode agenmu</p>
          <p className="text-2xl font-bold tracking-wide sm:mt-1 sm:text-3xl tabular-nums text-brand-900">
            {code}
          </p>
          <p className="mt-1 break-all text-xs text-ink/70">{link}</p>
          <div className="mt-2.5 flex flex-wrap gap-2 sm:mt-4">
            <CopyButton text={link} label="Salin link" />
            <a
              href={`https://wa.me/?text=${encodeURIComponent(templates[0].text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center rounded-full bg-brand-300 px-4 text-sm font-semibold text-brand-900 transition hover:bg-brand-200"
            >
              Bagikan ke WA
            </a>
          </div>
          <p className="mt-2 text-xs text-ink/70 sm:mt-3 sm:leading-relaxed">
            Customer yang membuka link ini lalu chat atau pesan, tercatat
            sebagai customermu.
          </p>
        </div>

        <div className="rounded-3xl bg-white p-4 sm:p-5">
          <p className="font-semibold">Komisi 6 bulan terakhir</p>
          <p className="text-xs text-ink/65">
            dalam Rupiah
            {earnings.some((e) => e.currency === "USD")
              ? ", VOA pakai kurs hari ini"
              : ""}
          </p>
          <div
            className="mt-3 flex h-28 items-end sm:mt-5 sm:h-36 gap-2"
            role="img"
            aria-label="Grafik komisi per bulan"
          >
            {buckets.map((b, i) => (
              <div
                key={b.key}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-xs font-medium text-ink/65">
                  {b.idr
                    ? `${Math.round(b.idr / 1000).toLocaleString("id-ID")}rb`
                    : ""}
                </span>
                <div
                  className={`w-full max-w-9 rounded-t-lg ${i === buckets.length - 1 ? "bg-brand-400" : "bg-brand-200"}`}
                  style={{
                    height: `${Math.max(b.idr ? 6 : 2, (b.idr / peak) * 100)}%`,
                    opacity: b.idr ? 1 : 0.4,
                  }}
                />
                <span className="text-xs text-ink/65">{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-white p-4 sm:p-5">
          <p className="font-semibold">Teks promosi siap kirim</p>
          <ul className="mt-2 space-y-3 sm:mt-3 sm:space-y-4">
            {templates.map((t) => (
              <li key={t.title}>
                <p className="text-sm font-medium">{t.title}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-ink/75 [overflow-wrap:anywhere] sm:mt-1 sm:line-clamp-none sm:leading-relaxed">
                  {t.text}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CopyButton text={t.text} />
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(t.text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center rounded-full bg-brand-300 px-4 text-sm font-semibold text-brand-900 transition hover:bg-brand-200"
                  >
                    Kirim ke WA
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl bg-white p-4 text-sm text-ink/75 sm:p-5">
          <p className="mb-2 flex items-center gap-2 font-semibold text-ink">
            <Icon name="gift" size={18} />
            Komisi per order
          </p>
          <ul className="space-y-1">
            <li>
              Pulang-pergi {fmtCommission(r.ticketReturnIdr, "IDR")}/penumpang
            </li>
            <li>
              Sekali jalan {fmtCommission(r.ticketOnewayIdr, "IDR")}/penumpang
            </li>
            <li>VOA {fmtCommission(r.voaPerPaxUsd, "USD")}/orang</li>
          </ul>
          <p className="mt-2 text-xs text-ink/65">
            Tiket: saat issued · VOA: saat lunas · refund menarik komisi
          </p>
        </div>
      </aside>
    </div>
  );
}
