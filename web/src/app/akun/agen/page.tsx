import Link from "next/link";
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
import { Icon } from "@/components/public-shell";
import { Card, Empty, SectionTitle } from "@/components/ui";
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
import { fmtDate } from "@/lib/time";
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
    <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
      <p className="text-xs text-ink/50">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink/45">{sub}</p>}
    </div>
  );
}

export default async function AgenAkunPage() {
  const me = await requireMember();
  if (me.agentStatus !== "aktif") {
    return (
      <Card className="space-y-3 text-sm text-ink/75">
        <p className="text-lg font-semibold text-ink">Dashboard agen</p>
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
              className="inline-flex rounded-full bg-ink px-5 py-2.5 font-medium text-white"
            >
              Daftar jadi agen
            </Link>
          </>
        )}
      </Card>
    );
  }

  const db = await getDb();
  const settings = await getSettings();
  const r = settings.agent;
  const now = new Date();
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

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
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return {
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: MONTHS[d.getMonth()],
      idr: 0,
    };
  });
  for (const e of earnings) {
    const cur = e.currency as "IDR" | "USD";
    total[cur] += e.amount;
    if (e.createdAt >= monthStart) month[cur] += e.amount;
    if (e.createdAt >= sixMonthsAgo) {
      const b = buckets.find(
        (x) =>
          x.key === `${e.createdAt.getFullYear()}-${e.createdAt.getMonth()}`,
      );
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
      title: "VOA Mesir Express",
      text: `Masuk Mesir pakai VOA? Temantiket urus OK to Board sebelum berangkat, lalu Mandub jemput di gate Bandara Kairo sampai keluar. Info & pesan: ${link}`,
    },
    {
      title: "Paket hemat",
      text: `Beli tiket + VOA sekaligus di Temantiket, VOA-nya lebih murah per orang. Satu tim urus dari Jakarta sampai gate Kairo: ${link}`,
    },
  ];

  return (
    <>
      {/* Top: balance + key numbers */}
      <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr_1fr_1fr] [&>*]:min-w-0">
        <div className="relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(140deg,#0b2240_0%,#0b3f66_60%,#2a83b4_100%)] p-5 text-white sm:p-6 lg:row-span-1">
          <p className="text-xs text-white/60">
            Saldo komisi (belum dicairkan)
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {fmtCommission(balance.IDR, "IDR")}
          </p>
          {balance.USD !== 0 && (
            <p className="text-lg font-semibold text-white/85">
              + {fmtCommission(balance.USD, "USD")}
            </p>
          )}
          <a
            href={cair}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink hover:bg-brand-50"
          >
            Minta pencairan
          </a>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:contents [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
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

      {/* Missions */}
      <div className="mt-3 rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-semibold">
              <Icon name="star" size={18} />
              Misi agen
            </p>
            <p className="text-sm text-ink/55">
              Selesaikan misi, Temantiket kirim poinnya ke akunmu.
            </p>
          </div>
          <Link
            href="/akun/poin"
            className="rounded-2xl bg-brand-50 px-4 py-2 text-right ring-1 ring-brand-100"
          >
            <span className="block text-[11px] text-ink/50">Poin kamu</span>
            <span className="block text-lg font-semibold tracking-tight text-brand-800">
              {points.toLocaleString("id-ID")}
              <span className="ml-1 text-xs font-normal text-ink/50">
                ≈ {fmtCommission(points * settings.points.pointValueIdr, "IDR")}
              </span>
            </span>
          </Link>
        </div>
        {missions.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-[#f3f6f9] p-4 text-sm text-ink/55">
            Belum ada misi aktif. Nanti misi baru muncul di sini.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {missions.map((m) => {
              const at = m.doneBy.get(me.id);
              const expired = !at && missionExpired(m.endsOn);
              return (
                <li
                  key={m.id}
                  className={`flex flex-col rounded-2xl p-4 ring-1 ${at ? "bg-ink text-white ring-ink" : expired ? "bg-[#f3f6f9] opacity-60 ring-ink/5" : "bg-white ring-brand-200"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold leading-snug">{m.title}</p>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-1 text-xs font-semibold ${at ? "bg-white/15 text-white" : "bg-brand-500 text-white"}`}
                    >
                      +{m.points.toLocaleString("id-ID")}
                    </span>
                  </div>
                  {m.description && (
                    <p
                      className={`mt-1.5 text-sm ${at ? "text-white/70" : "text-ink/55"}`}
                    >
                      {m.description}
                    </p>
                  )}
                  <p
                    className={`mt-auto pt-3 text-xs font-medium ${at ? "text-sky-brand" : "text-ink/45"}`}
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
      </div>

      {/* Chart + share */}
      <div className="mt-3 grid gap-3 lg:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold">Komisi 6 bulan terakhir</p>
            <p className="text-xs text-ink/45">
              dalam Rupiah
              {earnings.some((e) => e.currency === "USD")
                ? ", VOA dihitung pakai kurs hari ini"
                : ""}
            </p>
          </div>
          <div
            className="mt-6 flex h-44 items-end gap-2 sm:gap-4"
            role="img"
            aria-label="Grafik komisi per bulan"
          >
            {buckets.map((b, i) => (
              <div
                key={b.key}
                className="flex h-full flex-1 flex-col items-center justify-end gap-2"
              >
                <span className="text-[10px] font-medium text-ink/50">
                  {b.idr
                    ? `${Math.round(b.idr / 1000).toLocaleString("id-ID")}rb`
                    : ""}
                </span>
                <div
                  className={`w-full max-w-12 rounded-t-xl ${i === buckets.length - 1 ? "bg-brand-500" : "bg-ink/80"}`}
                  style={{
                    height: `${Math.max(b.idr ? 6 : 2, (b.idr / peak) * 100)}%`,
                    opacity: b.idr ? 1 : 0.15,
                  }}
                />
                <span className="text-xs text-ink/50">{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
          <p className="font-semibold">Link & kode agen</p>
          <div className="mt-4 rounded-2xl bg-[#f3f6f9] p-4">
            <p className="text-xs text-ink/50">Kode agen</p>
            <p className="font-mono text-2xl font-bold tracking-widest">
              {code}
            </p>
            <p className="mt-1 break-all text-xs text-ink/50">{link}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={link} label="Salin link" />
            <a
              href={`https://wa.me/?text=${encodeURIComponent(templates[0].text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Bagikan ke WA
            </a>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-ink/50">
            Customer yang membuka link ini lalu chat atau pesan, tercatat
            sebagai customermu.
          </p>
        </div>
      </div>

      {/* Customers + history */}
      <div className="mt-3 grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div>
          <SectionTitle>Customer kamu ({myCustomers.length})</SectionTitle>
          {myCustomers.length === 0 ? (
            <Empty>
              Belum ada. Bagikan link agenmu ke grup WA atau kenalan.
            </Empty>
          ) : (
            <Card className="divide-y divide-ink/5 p-0">
              {myCustomers.slice(0, 30).map((c) => {
                const o = orders.get(c.id);
                const n = (o?.tiket ?? 0) + (o?.voa ?? 0);
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.name}</p>
                      <p className="text-xs text-ink/50">
                        {n
                          ? `${o!.tiket} tiket · ${o!.voa} VOA · terakhir ${fmtDate(o!.last)}`
                          : `Bergabung ${fmtDate(c.createdAt)}`}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${n ? "bg-emerald-50 text-emerald-700" : "bg-ink/[0.05] text-ink/50"}`}
                    >
                      {n ? `${n} order` : "Belum order"}
                    </span>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
        <div>
          <SectionTitle>Riwayat komisi</SectionTitle>
          {history.length === 0 ? (
            <Empty>
              Belum ada komisi. Komisi masuk otomatis setelah order customermu
              diproses.
            </Empty>
          ) : (
            <Card className="divide-y divide-ink/5 p-0">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {agentKindLabel[h.kind] ?? h.kind}
                    </p>
                    <p className="truncate text-xs text-ink/50">
                      {h.note ?? ""} ·{" "}
                      {fmtDate(h.createdAt.toISOString().slice(0, 10))}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-semibold ${h.amount > 0 ? "text-emerald-700" : "text-red-700"}`}
                  >
                    {h.amount > 0 ? "+" : "-"}
                    {fmtCommission(Math.abs(h.amount), h.currency)}
                  </span>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>

      {/* Ready-made promo texts */}
      <SectionTitle>Teks promosi siap kirim</SectionTitle>
      <div className="grid gap-3 md:grid-cols-3 [&>*]:min-w-0">
        {templates.map((t) => (
          <div
            key={t.title}
            className="flex flex-col rounded-3xl bg-white p-5 ring-1 ring-ink/5"
          >
            <p className="font-semibold">{t.title}</p>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-ink/60 [overflow-wrap:anywhere]">
              {t.text}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <CopyButton text={t.text} />
              <a
                href={`https://wa.me/?text=${encodeURIComponent(t.text)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                Kirim ke WA
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Rules */}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-3xl bg-white p-5 text-sm text-ink/65 ring-1 ring-ink/5">
        <span className="flex items-center gap-2 font-medium text-ink">
          <Icon name="gift" size={18} />
          Komisi
        </span>
        <span>
          Pulang-pergi {fmtCommission(r.ticketReturnIdr, "IDR")}/penumpang
        </span>
        <span>
          Sekali jalan {fmtCommission(r.ticketOnewayIdr, "IDR")}/penumpang
        </span>
        <span>VOA {fmtCommission(r.voaPerPaxUsd, "USD")}/orang</span>
        <span className="text-xs text-ink/45">
          Tiket: saat issued · VOA: saat lunas · refund menarik komisi
        </span>
      </div>
    </>
  );
}
