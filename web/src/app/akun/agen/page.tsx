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
import { PublicFlash } from "@/components/public-flash";
import { checksOn, levelInfo, missionLabel, missionPoints, MISSION_SERVICES, recentChecks } from "@/lib/agent-missions";
import { getSettings } from "@/lib/settings";
import { fmtDate, todayWib, wibMonthStart, wibYearMonth } from "@/lib/time";
import { tickTodayMission } from "./actions";
import { PosterShare } from "./poster-share";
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
  { id: "misi", label: "Misi harian" },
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

  const mr = settings.agentMissions;
  const today = todayWib(now);
  const [levelPoints, todayChecks, checkRows, ledger, commissions, code, myCustomers] = await Promise.all([
    missionPoints([me.id]).then((m) => m.get(me.id) ?? 0),
    checksOn(today, me.id),
    recentChecks(me.id, 90),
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
  const [bk, vo, sv] = ids.length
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
        db
          .select({
            id: schema.studentVisas.customerId,
            n: count(),
            last: max(schema.studentVisas.createdAt),
          })
          .from(schema.studentVisas)
          .where(and(inArray(schema.studentVisas.customerId, ids), ne(schema.studentVisas.status, "batal")))
          .groupBy(schema.studentVisas.customerId),
      ])
    : [[], [], []];
  const orders = new Map<
    number,
    { tiket: number; voa: number; student: number; last: Date | null }
  >();
  for (const [rows, kind] of [
    [bk, "tiket"],
    [vo, "voa"],
    [sv, "student"],
  ] as const) {
    for (const x of rows) {
      const o = orders.get(x.id) ?? { tiket: 0, voa: 0, student: 0, last: null };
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
  const buyers = [...orders.values()].filter((o) => o.tiket + o.voa + o.student > 0).length;
  const lv = levelInfo(levelPoints, mr);
  const doneToday = new Set(todayChecks.map((c) => c.service));
  const openToday = mr.enabled ? MISSION_SERVICES.filter((s) => !doneToday.has(s)).length : 0;
  // Recent days, newest first: which services were ticked and the points they gave.
  const days = new Map<string, { services: string[]; points: number }>();
  for (const c of checkRows) {
    const d = days.get(c.day) ?? { services: [], points: 0 };
    d.services.push(missionLabel[c.service]);
    d.points += c.points;
    days.set(c.day, d);
  }
  const levelBonuses = ledger.filter((l) => l.kind === "level");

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
    { label: "Level", value: `Level ${lv.level}`, sub: `${lv.into}/${lv.perLevel} poin` },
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
                <dt className="font-semibold">Poin level</dt>
                <dd className="mt-0.5 text-sm text-ink/75">
                  Dari misi harian: sebar poster, centang, dapat {mr.pointsPerMission} poin. Tiap {mr.pointsPerLevel} poin
                  kamu naik level dan dapat bonus uang yang masuk ke saldo komisi.
                </dd>
              </div>
            </dl>
            <Link href="/akun/agen?tab=misi" className={`${SHARE} mt-4`}>
              {openToday ? `${openToday} misi hari ini` : "Lihat misi harian"}
            </Link>
          </section>
        </div>
      )}

      {tab === "misi" && (
        <div className="space-y-9 sm:space-y-12">
          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink/70">Level kamu</p>
                <p className="text-3xl font-bold tracking-[-0.022em] text-brand-900 sm:text-4xl">Level {lv.level}</p>
              </div>
              <p className="text-right text-sm text-ink/70">
                <span className="block font-semibold tabular-nums text-ink">
                  {lv.into} / {lv.perLevel} poin
                </span>
                {lv.nextReward > 0 && <>Level {lv.level + 1}: bonus {fmtCommission(lv.nextReward, "IDR")}</>}
              </p>
            </div>
            <div
              className="mt-3 h-3 overflow-hidden rounded-full bg-brand-100"
              role="progressbar"
              aria-label="Poin menuju level berikutnya"
              aria-valuemin={0}
              aria-valuemax={lv.perLevel}
              aria-valuenow={lv.into}
            >
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${(lv.into / lv.perLevel) * 100}%` }} />
            </div>
            <p className="mt-2 text-xs text-ink/65">
              Bonus naik level masuk ke saldo komisi dan bisa dicairkan bersama komisi.
            </p>
          </section>

          <section id="misi-harian" className="scroll-mt-24">
            <PublicFlash sp={sp} />
            <h2 className={H2}>Misi hari ini · {fmtDate(today)}</h2>
            {!mr.enabled ? (
              <p className={EMPTY}>Misi harian sedang tidak berjalan.</p>
            ) : (
              <>
                <p className="mb-3 text-sm text-ink/70">
                  Sebar poster ke status WA, IG, atau grup. Setelah itu tekan Sudah disebar: +{mr.pointsPerMission} poin per
                  misi, sekali sehari.
                </p>
                <ul className={LIST}>
                  {MISSION_SERVICES.map((s) => {
                    const p = mr.posters[s];
                    const done = doneToday.has(s);
                    const text = `${p.caption}\n\nInfo & pesan: ${link}`;
                    return (
                      <li key={s} className="flex gap-3 py-4 sm:gap-4">
                        {p.token ? (
                          <a href={`/f/${p.token}`} target="_blank" rel="noopener noreferrer" className="shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element -- poster served from the files table */}
                            <img
                              src={`/f/${p.token}`}
                              alt={`Poster ${missionLabel[s]}`}
                              className="h-28 w-20 rounded-lg bg-brand-100 object-cover sm:h-36 sm:w-28"
                              loading="lazy"
                            />
                          </a>
                        ) : (
                          <span className="flex h-28 w-20 shrink-0 items-center justify-center rounded-lg bg-brand-100 px-1 text-center text-xs text-ink/60 sm:h-36 sm:w-28">
                            Poster belum ada
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold">{missionLabel[s]}</p>
                            <span className={`shrink-0 text-sm font-bold tabular-nums ${done ? "text-ink/55" : "text-brand-700"}`}>
                              +{mr.pointsPerMission} poin
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-sm text-ink/70">{p.caption}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                            <PosterShare token={p.token} text={text} name={`poster-${s}`} />
                            {done ? (
                              <span className="text-sm font-semibold text-brand-800">✓ Selesai hari ini</span>
                            ) : (
                              <form action={tickTodayMission.bind(null, s)}>
                                <button
                                  type="submit"
                                  className="inline-flex h-10 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white transition hover:bg-navy/90 active:scale-95"
                                >
                                  Sudah disebar
                                </button>
                              </form>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <section>
            <h2 className={H2}>Hadiah level</h2>
            <ul className={LIST}>
              {Array.from({ length: Math.max(5, lv.level + 1) }, (_, i) => i + 1).map((l) => {
                const paid = levelBonuses.find((b) => b.level === l);
                const amount = mr.levelRewardsIdr[Math.min(l, mr.levelRewardsIdr.length) - 1] ?? 0;
                return (
                  <li key={l} className={ROW}>
                    <span>
                      <span className="block font-medium">Level {l}</span>
                      <span className="block text-xs text-ink/65">{(l * lv.perLevel).toLocaleString("id-ID")} poin</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold tabular-nums">
                        {fmtCommission(paid ? paid.amount : amount, "IDR")}
                      </span>
                      <span className="block text-xs text-ink/65">
                        {paid ? `✓ Masuk ${fmtDate(paid.createdAt)}` : `${(l * lv.perLevel - levelPoints).toLocaleString("id-ID")} poin lagi`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h2 className={H2}>Riwayat misi</h2>
            {days.size === 0 ? (
              <p className={EMPTY}>Belum ada. Mulai dari misi hari ini di atas.</p>
            ) : (
              <ul className={LIST}>
                {[...days].map(([d, v]) => (
                  <li key={d} className={ROW}>
                    <span className="min-w-0">
                      <span className="block font-medium">{fmtDate(d)}</span>
                      <span className="block truncate text-xs text-ink/65">{v.services.join(", ")}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-brand-800">+{v.points}</span>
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
                const n = (o?.tiket ?? 0) + (o?.voa ?? 0) + (o?.student ?? 0);
                const mine = [...commissions.values()].filter((x) => x.customerId === c.id);
                const got = sumCommissions(mine.filter((x) => x.state === "masuk"));
                const next = sumCommissions(mine.filter((x) => x.state === "menunggu"));
                return (
                  <li key={c.id}>
                    <Link href={`/akun/agen/order?c=${c.id}`} className={`${ROW} hover:bg-ink/[0.02]`}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block text-xs text-ink/65">
                        {n
                          ? [
                              o!.tiket ? `${o!.tiket} tiket` : null,
                              o!.voa ? `${o!.voa} VOA` : null,
                              o!.student ? `${o!.student} visa student` : null,
                              `terakhir ${fmtDate(o!.last)}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : `Belum order · bergabung ${fmtDate(c.createdAt)}`}
                      </span>
                      {n > 0 && <span className="block text-xs font-semibold text-brand-700">Lacak order →</span>}
                    </span>
                    <span className="shrink-0 text-right">
                      {(got.IDR > 0 || got.USD > 0) && (
                        <span className="block text-sm font-semibold tabular-nums">{fmtBoth(got)}</span>
                      )}
                      {(next.IDR > 0 || next.USD > 0) && (
                        <span className="block text-xs tabular-nums text-ink/65">menunggu {fmtBoth(next)}</span>
                      )}
                    </span>
                    </Link>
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
