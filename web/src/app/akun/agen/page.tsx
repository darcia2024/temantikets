import Link from "next/link";
import { and, count, desc, eq, inArray, max, ne, notInArray } from "drizzle-orm";
import { CopyButton } from "@/components/copy-button";
import { Panel } from "@/components/public-shell";
import { btn, Tabs } from "@/components/ui";
import { getDb, schema } from "@/db";
import {
  agentHistory,
  agentKindLabel,
  commissionSummary,
  fmtBoth,
  fmtCommission,
  orderCommissions,
  sumCommissions,
} from "@/lib/agents";
import { ensureReferralCode, requireMember } from "@/lib/member";
import { missionBoard, missionExpired } from "@/lib/missions";
import { pointBalance, pointHistory } from "@/lib/points";
import { getSettings } from "@/lib/settings";
import { fmtDate, wibMonthStart, wibYearMonth } from "@/lib/time";
import { appUrl, waLink } from "@/lib/wa";
import { siteInfo } from "@/lib/site-info";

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
    <div>
      <p className="text-xs text-ink/70 sm:text-sm">{label}</p>
      <p className="text-lg font-bold sm:mt-1.5 sm:text-2xl tracking-[-0.022em] tabular-nums">
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs text-ink/65">{sub}</p>}
    </div>
  );
}

const ROW = "flex items-center justify-between gap-3 py-3";
const LIST = "divide-y divide-ink/15 border-y border-ink/15";
const H2 = "mb-2 text-lg font-bold tracking-[-0.022em] sm:mb-3 sm:text-xl";
const EMPTY = "border-t border-ink/15 pt-3 text-sm text-ink/70";
const SHARE = "inline-flex h-10 items-center rounded-full bg-brand-300 px-4 text-sm font-semibold text-navy transition hover:bg-brand-200";

const TABS = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "misi", label: "Misi & poin" },
  { id: "customer", label: "Customer" },
  { id: "komisi", label: "Komisi" },
  { id: "promosi", label: "Promosi" },
] as const;

export default async function AgenAkunPage({ searchParams }: PageProps<"/akun/agen">) {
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

  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.tab)?.id ?? "ringkasan";

  const [missions, points, pointRows, ledger, commissions, code, myCustomers] = await Promise.all([
    missionBoard(),
    pointBalance(me.id),
    pointHistory(me.id, 200),
    // Every row: the totals, the chart and the history all come from this one list.
    agentHistory(me.id, 1000),
    orderCommissions(me.id, r),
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
  const { earned, paidOut, balance } = commissionSummary(ledger);
  const earnedRows = ledger.filter((e) => e.kind !== "cair");
  const month = commissionSummary(earnedRows.filter((e) => e.createdAt >= monthStart)).earned;
  const buckets = Array.from({ length: 6 }, (_, i) => {
    const d = wibYearMonth(wibMonthStart(ym.y, ym.m - 5 + i));
    return { key: `${d.y}-${d.m}`, label: MONTHS[d.m], idr: 0 };
  });
  for (const e of earnedRows) {
    if (e.createdAt < sixMonthsAgo) continue;
    const em = wibYearMonth(e.createdAt);
    const b = buckets.find((x) => x.key === `${em.y}-${em.m}`);
    if (b) b.idr += e.currency === "USD" ? e.amount * usdRate : e.amount;
  }
  const peak = Math.max(1, ...buckets.map((b) => b.idr));
  const waiting = [...commissions.values()].filter((c) => c.state === "menunggu");
  const waitingSum = sumCommissions(waiting);
  const buyers = [...orders.values()].filter((o) => o.tiket + o.voa > 0).length;
  const missionRows = pointRows.filter((p) => p.kind === "misi");
  const missionPoints = missionRows.reduce((s, p) => s + p.points, 0);
  const openMissions = missions.filter((m) => !m.doneBy.has(me.id) && !missionExpired(m.endsOn));
  const pointRp = (n: number) => fmtCommission(n * settings.points.pointValueIdr, "IDR");

  const link = appUrl(`/?ref=${code}`);
  const { ownerWa } = await siteInfo();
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
      title: "Visa on Arrival Mesir",
      text: `Masuk Mesir pakai VOA? Temantiket urus OK to Board sebelum berangkat, lalu Mandub jemput di gate Bandara Kairo sampai keluar. Info & pesan: ${link}`,
    },
  ];

  const stats = [
    { label: "Saldo komisi", value: fmtBoth(balance), sub: "uang, bisa dicairkan" },
    { label: "Komisi menunggu", value: fmtBoth(waitingSum), sub: `${waiting.length} order belum selesai` },
    { label: "Poin misi", value: missionPoints.toLocaleString("id-ID"), sub: `≈ ${pointRp(missionPoints)} potongan` },
    { label: "Customer", value: String(myCustomers.length), sub: `${buyers} sudah order` },
  ];

  return (
    <div className="max-w-4xl space-y-6 sm:space-y-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-[-0.022em] sm:text-3xl">Dashboard agen</h2>
        <a href={cair} target="_blank" rel="noopener noreferrer" className={SHARE}>
          Cairkan komisi
        </a>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-ink/15 py-4 sm:grid-cols-4 sm:py-6">
        {stats.map((x) => (
          <Stat key={x.label} {...x} />
        ))}
      </dl>

      <Tabs
        label="Bagian dashboard agen"
        items={TABS.map((t) => ({
          href: t.id === "ringkasan" ? "/akun/agen" : `/akun/agen?tab=${t.id}`,
          label: t.label,
          active: t.id === tab,
        }))}
      />

      {tab === "ringkasan" && (
        <div className="space-y-9 sm:space-y-12">
          <section className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink/70">Kode agenmu</p>
              <p className="text-2xl font-bold tracking-wide tabular-nums text-brand-900 sm:text-3xl">{code}</p>
              <p className="mt-1 break-all text-xs text-ink/70">{link}</p>
              <p className="mt-1 text-xs text-ink/70">
                Customer yang membuka link ini lalu chat atau pesan, tercatat sebagai customermu.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={link} label="Salin link" />
              <a href={`https://wa.me/?text=${encodeURIComponent(templates[0].text)}`} target="_blank" rel="noopener noreferrer" className={SHARE}>
                Bagikan ke WA
              </a>
            </div>
          </section>

          <section>
            <h2 className={H2}>Dua jenis hadiah agen</h2>
            <dl className={LIST}>
              <div className="py-3">
                <dt className="font-semibold">Komisi</dt>
                <dd className="mt-0.5 text-sm text-ink/75">
                  Uang dari tiap order customermu: tiket masuk saat issued, VOA saat lunas. Saldonya bisa dicairkan ke rekening.
                </dd>
              </div>
              <div className="py-3">
                <dt className="font-semibold">Poin</dt>
                <dd className="mt-0.5 text-sm text-ink/75">
                  Hadiah dari menyelesaikan misi. 1 poin = {pointRp(1)}, dipakai jadi potongan saat kamu pesan.
                </dd>
              </div>
            </dl>
            <Link href="/akun/agen?tab=misi" className={`${SHARE} mt-4`}>
              {openMissions.length ? `${openMissions.length} misi menunggu` : "Lihat misi & poin"}
            </Link>
          </section>
        </div>
      )}

      {tab === "misi" && (
        <div className="space-y-9 sm:space-y-12">
          <section className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-ink/70">Poin kamu</p>
              <p className="text-3xl font-bold tracking-[-0.022em] tabular-nums text-brand-900 sm:text-4xl">
                {points.toLocaleString("id-ID")}
              </p>
              <p className="text-sm text-ink/70">≈ {pointRp(points)} potongan saat pesan</p>
            </div>
            <Link href="/akun/poin" className={SHARE}>
              Riwayat semua poin
            </Link>
          </section>

          <section>
            <h2 className={H2}>Misi</h2>
            {missions.length === 0 ? (
              <p className={EMPTY}>Belum ada misi aktif. Nanti misi baru muncul di sini.</p>
            ) : (
              <ul className={LIST}>
                {missions.map((m) => {
                  const at = m.doneBy.get(me.id);
                  const expired = !at && missionExpired(m.endsOn);
                  return (
                    <li key={m.id} className={`py-3 ${expired ? "opacity-60" : ""}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold leading-snug">{m.title}</p>
                        <span className="shrink-0 font-bold tabular-nums text-brand-700">
                          +{m.points.toLocaleString("id-ID")} poin
                        </span>
                      </div>
                      {m.description && <p className="mt-0.5 text-sm text-ink/70">{m.description}</p>}
                      <p className="mt-0.5 text-xs font-medium text-ink/65">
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

          <section>
            <h2 className={H2}>Poin dari misi</h2>
            {missionRows.length === 0 ? (
              <p className={EMPTY}>Belum ada. Poin masuk setelah Temantiket menandai misimu selesai.</p>
            ) : (
              <ul className={LIST}>
                {missionRows.map((p) => (
                  <li key={p.id} className={ROW}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{(p.note ?? "").replace(/^Misi: /, "")}</span>
                      <span className="block text-xs text-ink/65">{fmtDate(p.createdAt)}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-brand-800">
                      +{p.points.toLocaleString("id-ID")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === "customer" && (
        <section>
          {myCustomers.length === 0 ? (
            <p className={EMPTY}>Belum ada. Bagikan link agenmu ke grup WA atau kenalan.</p>
          ) : (
            <ul className={LIST}>
              {myCustomers.map((c) => {
                const o = orders.get(c.id);
                const n = (o?.tiket ?? 0) + (o?.voa ?? 0);
                const mine = [...commissions.values()].filter((x) => x.customerId === c.id);
                const got = sumCommissions(mine.filter((x) => x.state === "masuk"));
                const next = sumCommissions(mine.filter((x) => x.state === "menunggu"));
                return (
                  <li key={c.id} className={ROW}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block text-xs text-ink/65">
                        {n
                          ? `${o!.tiket} tiket · ${o!.voa} VOA · terakhir ${fmtDate(o!.last)}`
                          : `Belum order · bergabung ${fmtDate(c.createdAt)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      {(got.IDR > 0 || got.USD > 0) && (
                        <span className="block text-sm font-semibold tabular-nums">{fmtBoth(got)}</span>
                      )}
                      {(next.IDR > 0 || next.USD > 0) && (
                        <span className="block text-xs tabular-nums text-ink/65">menunggu {fmtBoth(next)}</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {tab === "komisi" && (
        <div className="space-y-9 sm:space-y-12">
          <dl className={LIST}>
            <div className={ROW}>
              <dt>Masuk bulan ini</dt>
              <dd className="font-semibold tabular-nums">{fmtBoth(month)}</dd>
            </div>
            <div className={ROW}>
              <dt>Total komisi sejak jadi agen</dt>
              <dd className="font-semibold tabular-nums">{fmtBoth(earned)}</dd>
            </div>
            <div className={ROW}>
              <dt>Sudah dicairkan</dt>
              <dd className="font-semibold tabular-nums">{fmtBoth(paidOut)}</dd>
            </div>
            <div className={ROW}>
              <dt className="font-bold">Saldo (total dikurangi dicairkan)</dt>
              <dd className="font-bold tabular-nums">{fmtBoth(balance)}</dd>
            </div>
          </dl>

          {waiting.length > 0 && (
            <section>
              <h2 className={H2}>Menunggu masuk</h2>
              <ul className={LIST}>
                {waiting.map((w) => (
                  <li key={w.code} className={ROW}>
                    <span className="font-medium">{w.code}</span>
                    <span className="tabular-nums text-ink/70">{fmtCommission(w.amount, w.currency)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink/65">Tiket masuk saat issued, VOA saat lunas.</p>
            </section>
          )}

          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="text-lg font-bold tracking-[-0.022em] sm:text-xl">6 bulan terakhir</h2>
              <p className="text-right text-xs text-ink/65">
                dalam Rupiah{earned.USD ? ", VOA pakai kurs hari ini" : ""}
              </p>
            </div>
            <div className="flex h-36 items-end gap-2" role="img" aria-label="Grafik komisi per bulan">
              {buckets.map((b, i) => (
                <div key={b.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-xs font-medium text-ink/65">
                    {b.idr ? `${Math.round(b.idr / 1000).toLocaleString("id-ID")}rb` : ""}
                  </span>
                  <div
                    className={`w-full max-w-9 rounded-t-lg ${i === buckets.length - 1 ? "bg-brand-400" : "bg-brand-200"}`}
                    style={{ height: `${Math.max(b.idr > 0 ? 6 : 2, (b.idr / peak) * 100)}%`, opacity: b.idr > 0 ? 1 : 0.4 }}
                  />
                  <span className="text-xs text-ink/65">{b.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className={H2}>Riwayat</h2>
            {ledger.length === 0 ? (
              <p className={EMPTY}>Belum ada komisi. Komisi masuk otomatis setelah order customermu diproses.</p>
            ) : (
              <ul className={LIST}>
                {ledger.map((h) => (
                  <li key={h.id} className={ROW}>
                    <span className="min-w-0">
                      <span className="block font-medium">{agentKindLabel[h.kind] ?? h.kind}</span>
                      <span className="block truncate text-xs text-ink/65">
                        {h.note ?? ""} · {fmtDate(h.createdAt)}
                      </span>
                    </span>
                    <span className={`shrink-0 font-semibold tabular-nums ${h.amount > 0 ? "text-brand-800" : "text-ink/70"}`}>
                      {h.amount > 0 ? "+" : "-"}
                      {fmtCommission(Math.abs(h.amount), h.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className={H2}>Tarif komisi</h2>
            <ul className={LIST}>
              <li className={ROW}>
                <span>Tiket pulang-pergi, per penumpang</span>
                <span className="font-semibold tabular-nums">{fmtCommission(r.ticketReturnIdr, "IDR")}</span>
              </li>
              <li className={ROW}>
                <span>Tiket sekali jalan, per penumpang</span>
                <span className="font-semibold tabular-nums">{fmtCommission(r.ticketOnewayIdr, "IDR")}</span>
              </li>
              <li className={ROW}>
                <span>VOA, per orang</span>
                <span className="font-semibold tabular-nums">{fmtCommission(r.voaPerPaxUsd, "USD")}</span>
              </li>
            </ul>
            <p className="mt-2 text-xs text-ink/65">Refund tiket menarik kembali komisinya.</p>
          </section>
        </div>
      )}

      {tab === "promosi" && (
        <section>
          <p className="mb-3 text-sm text-ink/70">Teks sudah berisi link agenmu, tinggal kirim.</p>
          <ul className={LIST}>
            {templates.map((t) => (
              <li key={t.title} className="py-4">
                <p className="font-semibold">{t.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink/75 [overflow-wrap:anywhere]">{t.text}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <CopyButton text={t.text} />
                  <a href={`https://wa.me/?text=${encodeURIComponent(t.text)}`} target="_blank" rel="noopener noreferrer" className={SHARE}>
                    Kirim ke WA
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
