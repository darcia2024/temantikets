import Link from "next/link";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  notInArray,
} from "drizzle-orm";
import type { ReactNode } from "react";
import { getDb, schema } from "@/db";
import { PushToggle } from "@/components/push-toggle";
import { delta, monthKpi, recentActivity, topAgents } from "@/lib/dashboard";
import { fmtMoney } from "@/lib/money";
import { monthRange, shiftMonth } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import {
  bookingStatusMeta,
  VOA_PUBLIC_STEPS,
  voaStatusMeta,
} from "@/lib/status";
import { supplierBalances } from "@/lib/suppliers";
import { fmtDate, fmtDateTime, TZ_CAIRO, routeTimeZone } from "@/lib/time";

export const metadata = { title: "Ops Center" };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WIB = "Asia/Jakarta";

const rpShort = (n: number) =>
  Math.abs(n) >= 1e9
    ? `Rp ${(n / 1e9).toFixed(1).replace(".", ",")} M`
    : Math.abs(n) >= 1e6
      ? `Rp ${(n / 1e6).toFixed(1).replace(".", ",")} jt`
      : `Rp ${Math.round(n).toLocaleString("id-ID")}`;

const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

/** "45 mnt", "5 jam", "3 hari", or "lewat" once the moment has passed. */
function shortLeft(ms: number) {
  if (ms <= 0) return "lewat";
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / 60000))} mnt`;
  if (ms < 48 * HOUR) return `${Math.floor(ms / HOUR)} jam`;
  return `${Math.floor(ms / DAY)} hari`;
}

const dayKey = (d: Date, tz = WIB) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
const weekday = (d: Date, tz = WIB) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: tz, weekday: "short" }).format(
    d,
  );
const hourIn = (d: Date, tz = WIB) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      hour12: false,
    }).format(d),
  ) % 24;
const timeIn = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

/* ---------- small pieces ---------- */

function Avatars({ names }: { names: string[] }) {
  return (
    <span className="flex">
      {names.slice(0, 3).map((n, i) => (
        <span
          key={i}
          className="-ml-1.5 grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-800 ring-2 ring-white first:ml-0"
        >
          {n}
        </span>
      ))}
    </span>
  );
}

function SectionHead({
  title,
  count,
  right,
}: {
  title: string;
  count?: number;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight">
        {title}
        {count != null && (
          <sup className="ml-1 text-xs font-medium text-ink/55">{count}</sup>
        )}
      </h2>
      {right}
    </div>
  );
}

type CardItem = {
  key: string;
  href: string;
  label: string;
  title: string;
  big: string;
  chip: string;
  chipIcon?: "clock" | "check" | "user";
  people?: string[];
  hot?: boolean;
};

const ICON: Record<NonNullable<CardItem["chipIcon"]>, string> = {
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  check: "M20 6 9 17l-5-5",
  user: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
};

/** A card in the "Perlu tindakan" and "Jadwal terdekat" rows. */
function OrderCard({ c }: { c: CardItem }) {
  return (
    <Link
      href={c.href}
      className={`flex w-[78%] shrink-0 snap-start flex-col justify-between rounded-3xl p-4 transition hover:-translate-y-0.5 sm:w-[46%] lg:w-auto ${
        c.hot ? "bg-brand-300 text-brand-900" : "bg-white text-ink"
      }`}
    >
      <div>
        <p
          className={`truncate text-xs ${c.hot ? "text-brand-900/80" : "text-ink/60"}`}
        >
          {c.label}
        </p>
        <div className="mt-1 flex items-start justify-between gap-3">
          <p className="min-w-0 truncate font-semibold">{c.title}</p>
          <p className="shrink-0 text-2xl font-semibold leading-none tracking-tight tabular-nums">
            {c.big}
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        {c.people?.length ? <Avatars names={c.people} /> : <span />}
        <span
          className={`inline-flex min-w-0 items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
            c.hot ? "ring-brand-900/40" : "text-ink/70 ring-ink/15"
          }`}
        >
          {c.chipIcon && (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={ICON[c.chipIcon]} />
            </svg>
          )}
          <span className="truncate">{c.chip}</span>
        </span>
      </div>
    </Link>
  );
}

function AddCard({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="grid w-[40%] shrink-0 snap-start place-items-center rounded-3xl border-2 border-dashed border-brand-200 p-4 text-center text-sm font-medium text-brand-800 transition hover:bg-white sm:w-[30%] lg:w-auto"
    >
      <span>
        <span className="mx-auto mb-1.5 grid h-9 w-9 place-items-center rounded-full bg-white text-xl leading-none">
          +
        </span>
        {label}
      </span>
    </Link>
  );
}

const ROW_SCROLL =
  "-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0";

/* ---------- the page ---------- */

export default async function TodayPage({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const kerja = ["voa", "request", "tiket"].includes(String(sp.kerja))
    ? (String(sp.kerja) as "voa" | "request" | "tiket")
    : null;
  const panel = ["agenda", "aktivitas"].includes(String(sp.panel))
    ? (String(sp.panel) as "agenda" | "aktivitas")
    : "statistik";
  const link = (over: Record<string, string>) => {
    const q = new URLSearchParams({
      ...(kerja ? { kerja } : {}),
      ...(panel !== "statistik" ? { panel } : {}),
      ...over,
    });
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    const s = q.toString();
    return `/admin${s ? `?${s}` : ""}`;
  };

  const db = await getDb();
  const settings = await getSettings();
  const now = new Date();
  // The week starts today on the Jakarta calendar.
  const todayKey = dayKey(now);
  const weekStart = new Date(`${todayKey}T00:00:00+07:00`);
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY);
  const { ym } = monthRange(undefined);

  const [
    holds,
    proofs,
    paidNotIssued,
    openChanges,
    requests,
    voas,
    cash,
    weekFlights,
    weekArrivals,
    activeTickets,
    suppliers,
    balances,
  ] = await Promise.all([
    db
      .select({ b: schema.bookings, name: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(eq(schema.bookings.status, "hold"))
      .orderBy(asc(schema.bookings.timeLimitAt)),
    db
      .select({
        p: schema.paymentProofs,
        bookingCode: schema.bookings.code,
        voaCode: schema.voaOrders.code,
      })
      .from(schema.paymentProofs)
      .leftJoin(
        schema.bookings,
        eq(schema.bookings.id, schema.paymentProofs.bookingId),
      )
      .leftJoin(
        schema.voaOrders,
        eq(schema.voaOrders.id, schema.paymentProofs.voaId),
      )
      .where(eq(schema.paymentProofs.status, "menunggu"))
      .orderBy(asc(schema.paymentProofs.createdAt)),
    db
      .select({ b: schema.bookings, name: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(eq(schema.bookings.status, "dibayar")),
    db
      .select({
        c: schema.bookingChanges,
        code: schema.bookings.code,
        name: schema.customers.name,
      })
      .from(schema.bookingChanges)
      .innerJoin(
        schema.bookings,
        eq(schema.bookings.id, schema.bookingChanges.bookingId),
      )
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(inArray(schema.bookingChanges.status, ["diajukan", "diproses"])),
    db
      .select()
      .from(schema.ticketRequests)
      .where(eq(schema.ticketRequests.status, "baru"))
      .orderBy(asc(schema.ticketRequests.createdAt)),
    db
      .select({ v: schema.voaOrders, name: schema.customers.name })
      .from(schema.voaOrders)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.voaOrders.customerId),
      )
      .where(
        inArray(schema.voaOrders.status, [
          "konfirmasi",
          "dokumen",
          "dp",
          "otb_terbit",
          "lunas",
        ]),
      )
      .orderBy(asc(schema.voaOrders.arrivalAt)),
    db
      .select({ id: schema.payments.id })
      .from(schema.payments)
      .where(
        and(
          eq(schema.payments.method, "tunai"),
          isNull(schema.payments.depositedAt),
        ),
      ),
    db
      .select({ b: schema.bookings, name: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(
        and(
          inArray(schema.bookings.status, [
            "hold",
            "dibayar",
            "issued",
            "berangkat",
          ]),
          gte(schema.bookings.departAt, weekStart),
          lt(schema.bookings.departAt, weekEnd),
        ),
      )
      .orderBy(asc(schema.bookings.departAt)),
    db
      .select({ v: schema.voaOrders, name: schema.customers.name })
      .from(schema.voaOrders)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.voaOrders.customerId),
      )
      .where(
        and(
          notInArray(schema.voaOrders.status, ["batal", "selesai"]),
          gte(schema.voaOrders.arrivalAt, weekStart),
          lt(schema.voaOrders.arrivalAt, weekEnd),
        ),
      )
      .orderBy(asc(schema.voaOrders.arrivalAt)),
    db
      .select({ b: schema.bookings, name: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(
        inArray(schema.bookings.status, [
          "hold",
          "dibayar",
          "issued",
          "perubahan",
        ]),
      )
      .orderBy(asc(schema.bookings.departAt)),
    db.select().from(schema.suppliers).where(eq(schema.suppliers.active, true)),
    supplierBalances(),
  ]);

  const [kpi, kpiBefore, agents, activity] = await Promise.all([
    monthKpi(ym, settings.rates),
    monthKpi(shiftMonth(ym, -1), settings.rates),
    topAgents(ym, settings.rates, 4),
    recentActivity(6),
  ]);
  const lowSuppliers = suppliers.filter(
    (s) => s.lowBalance != null && (balances.get(s.id) ?? 0) < s.lowBalance,
  );

  // ---- Perlu tindakan: what can't wait, most urgent first.
  const actions: CardItem[] = [
    ...holds.map(({ b, name }): CardItem => {
      const left = b.timeLimitAt
        ? b.timeLimitAt.getTime() - now.getTime()
        : Infinity;
      return {
        key: `h${b.id}`,
        href: `/admin/tiket/${b.id}`,
        label: `HOLD · ${b.airline ?? b.route}`,
        title: name,
        big: Number.isFinite(left) ? shortLeft(left) : "—",
        chip: b.timeLimitAt
          ? `batas ${timeIn(b.timeLimitAt, WIB)} WIB`
          : b.code,
        chipIcon: "clock",
        people: [initials(name)],
        hot: left < 6 * HOUR,
      };
    }),
    ...proofs.map(({ p, bookingCode, voaCode }): CardItem => ({
      key: `p${p.id}`,
      href: p.bookingId
        ? `/admin/tiket/${p.bookingId}`
        : `/admin/voa/${p.voaId}`,
      label: "Bukti transfer masuk",
      title: bookingCode ?? voaCode ?? "Order",
      big: fmtMoney(p.amount, p.currency),
      chip: "Cek mutasi",
      chipIcon: "check",
      people: p.payerName ? [initials(p.payerName)] : [],
      hot: true,
    })),
    ...paidNotIssued.map(({ b, name }): CardItem => ({
      key: `i${b.id}`,
      href: `/admin/tiket/${b.id}`,
      label: `Sudah bayar · ${b.airline ?? b.route}`,
      title: name,
      big: "Issue",
      chip: b.code,
      people: [initials(name)],
    })),
    ...openChanges.map(({ c, code, name }): CardItem => ({
      key: `c${c.id}`,
      href: `/admin/tiket/${c.bookingId}`,
      label: c.kind === "refund" ? "Refund" : "Reschedule",
      title: name,
      big: c.status === "diajukan" ? "Baru" : "Proses",
      chip: code,
      people: [initials(name)],
    })),
    ...lowSuppliers.map((s): CardItem => ({
      key: `s${s.id}`,
      href: `/admin/supplier/${s.id}`,
      label: "Deposit supplier menipis",
      title: s.name,
      big: fmtMoney(balances.get(s.id) ?? 0, s.currency),
      chip: `batas ${fmtMoney(s.lowBalance, s.currency)}`,
      hot: true,
    })),
    ...requests.map((r): CardItem => ({
      key: `r${r.id}`,
      href: "/admin/request",
      label: `Request · ${r.route.replace("-", "→")}`,
      title: r.name,
      big: `${r.pax} org`,
      chip: r.code,
      people: [initials(r.name)],
    })),
  ].sort((a, b) => Number(!!b.hot) - Number(!!a.hot));

  // ---- The week: departures and Cairo arrivals, one list for the cards and the calendar.
  type Flight = {
    key: string;
    at: Date;
    kind: "dep" | "arr";
    href: string;
    label: string;
    title: string;
    tz: string;
    people: string[];
  };
  const flights: Flight[] = [
    ...weekFlights.map(({ b, name }): Flight => ({
      key: `b${b.id}`,
      at: b.departAt!,
      kind: "dep",
      href: `/admin/tiket/${b.id}`,
      label: `${b.segments?.[0]?.flightNo ?? b.airline ?? "Tiket"} · ${b.route.replace("-", "→")}`,
      title: name,
      tz: routeTimeZone(b.route),
      people: [initials(name)],
    })),
    ...weekArrivals.map(({ v, name }): Flight => ({
      key: `v${v.id}`,
      at: v.arrivalAt!,
      kind: "arr",
      href: `/admin/voa/${v.id}`,
      label: `${v.flightNo ?? v.airline ?? "VOA"} · tiba CAI`,
      title: v.pax > 1 ? `${name} +${v.pax - 1}` : name,
      tz: TZ_CAIRO,
      people: [initials(name)],
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const upcoming = flights.filter(
    (f) => f.at.getTime() >= now.getTime() - 2 * HOUR,
  );
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart.getTime() + i * DAY + 12 * HOUR);
    const key = dayKey(d);
    return {
      key,
      name: weekday(d),
      date: Number(key.slice(8)),
      items: flights.filter((f) => dayKey(f.at) === key),
    };
  });

  // ---- Work list tabs.
  const voaAction: Record<string, string> = {
    konfirmasi: "Minta paspor + tiket PP",
    dokumen: "Tagih DP 50%",
    dp: "Proses OK to Board",
    otb_terbit: "Kirim OTB, tagih pelunasan",
    lunas: "Siapkan Mandub",
  };
  const ticketStep: Record<string, number> = {
    hold: 1,
    dibayar: 2,
    issued: 3,
    perubahan: 3,
  };
  type Row = {
    key: string;
    href: string;
    path: string;
    title: string;
    step?: string;
    people: string[];
    when: string;
    next: string;
  };
  const tabs: {
    id: "voa" | "request" | "tiket";
    label: string;
    rows: Row[];
  }[] = [
    {
      id: "voa",
      label: "VOA",
      rows: voas.map(({ v, name }) => ({
        key: `v${v.id}`,
        href: `/admin/voa/${v.id}`,
        path: `VOA · ${v.airline ?? "maskapai belum diisi"} · ${voaStatusMeta[v.status].label}`,
        title: `${name} · ${v.pax} org`,
        step: `${VOA_PUBLIC_STEPS.indexOf(v.status) + 1}/${VOA_PUBLIC_STEPS.length}`,
        people: [initials(name)],
        when: v.arrivalAt ? fmtDate(v.arrivalAt, TZ_CAIRO) : "—",
        next: voaAction[v.status] ?? "",
      })),
    },
    {
      id: "request",
      label: "Request",
      rows: requests.map((r) => ({
        key: `r${r.id}`,
        href: "/admin/request",
        path: `Request · ${r.route.replace("-", "→")} · ${r.returnDate ? "pulang-pergi" : "sekali jalan"}`,
        title: `${r.name} · ${r.pax} org`,
        people: [initials(r.name)],
        when: fmtDate(r.departDate),
        next: r.wantsVoa ? "Kirim penawaran + VOA" : "Kirim penawaran",
      })),
    },
    {
      id: "tiket",
      label: "Tiket berjalan",
      rows: activeTickets.map(({ b, name }) => ({
        key: `b${b.id}`,
        href: `/admin/tiket/${b.id}`,
        path: `Tiket · ${b.route.replace("-", "→")} · ${b.airline ?? "-"}`,
        title: name,
        step: `${ticketStep[b.status] ?? 1}/4`,
        people: [initials(name)],
        when: b.departAt ? fmtDate(b.departAt, routeTimeZone(b.route)) : "—",
        next: bookingStatusMeta[b.status].label,
      })),
    },
  ];
  const tab =
    tabs.find((t) => t.id === kerja) ??
    tabs.find((t) => t.rows.length) ??
    tabs[0];

  const hour = hourIn(now);
  const greeting =
    hour < 11
      ? "Selamat pagi"
      : hour < 15
        ? "Selamat siang"
        : hour < 18
          ? "Selamat sore"
          : "Selamat malam";
  const todayLong = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const cashIn = delta(kpi.cashIn, kpiBefore.cashIn);
  const marginPct = kpi.ticketRevenue
    ? Math.round((kpi.ticketMargin / kpi.ticketRevenue) * 100)
    : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px]">
      {/* ================= main column ================= */}
      <div className="min-w-0 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
              {greeting}, Owner
            </h1>
            <p className="mt-1 text-sm text-ink/65">
              {todayLong} ·{" "}
              {actions.length
                ? `${actions.length} hal perlu tindakan`
                : "tidak ada yang mendesak"}
            </p>
          </div>
          <div className="flex gap-5">
            {[
              { href: "/admin/tiket", l: "Tiket", n: activeTickets.length },
              { href: "/admin/voa", l: "VOA", n: voas.length },
            ].map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="group flex items-center gap-2 text-lg font-semibold"
              >
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-brand-700 transition group-hover:bg-brand-200">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M7 17 17 7M8 7h9v9" />
                  </svg>
                </span>
                {s.l}
                <sup className="text-xs font-medium text-ink/55">{s.n}</sup>
              </Link>
            ))}
          </div>
        </header>

        <section>
          <SectionHead
            title="Perlu tindakan"
            count={actions.length}
            right={
              cash.length > 0 && (
                <Link
                  href="/admin/kas"
                  className="text-sm font-medium text-brand-700 hover:underline"
                >
                  {cash.length} tunai belum disetor →
                </Link>
              )
            }
          />
          <div className={ROW_SCROLL}>
            {actions.slice(0, 5).map((c) => (
              <OrderCard key={c.key} c={c} />
            ))}
            {actions.length === 0 && (
              <p className="flex w-full shrink-0 items-center rounded-3xl bg-white p-5 text-sm text-ink/70 lg:col-span-2">
                Tidak ada yang mendesak. Alhamdulillah.
              </p>
            )}
            <AddCard href="/admin/voa/baru" label="Order VOA" />
          </div>
          {actions.length > 5 && (
            <p className="mt-2 text-sm text-ink/60">
              +{actions.length - 5} lagi di daftar kerja dan halaman Tiket.
            </p>
          )}
        </section>

        <section>
          <SectionHead title="Jadwal terdekat" count={upcoming.length} />
          <div className={ROW_SCROLL}>
            {upcoming.slice(0, 3).map((f, i) => (
              <OrderCard
                key={f.key}
                c={{
                  key: f.key,
                  href: f.href,
                  label: f.label,
                  title: f.title,
                  big: weekday(f.at, f.tz),
                  chip: `${timeIn(f.at, f.tz)} ${f.tz === TZ_CAIRO ? "Kairo" : "WIB"}`,
                  chipIcon: f.kind === "arr" ? "user" : "clock",
                  people: f.people,
                  hot: i === 0,
                }}
              />
            ))}
            {upcoming.length === 0 && (
              <p className="flex w-full shrink-0 items-center rounded-3xl bg-white p-5 text-sm text-ink/70 lg:col-span-3">
                Tidak ada keberangkatan atau kedatangan 7 hari ke depan.
              </p>
            )}
          </div>
        </section>

        <section>
          <SectionHead title="Daftar kerja" count={tab.rows.length} />
          <nav
            aria-label="Daftar kerja"
            className="mb-3 flex gap-2 overflow-x-auto [scrollbar-width:none]"
          >
            {tabs.map((t) => (
              <Link
                key={t.id}
                href={link({ kerja: t.id })}
                aria-current={t.id === tab.id ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                  t.id === tab.id
                    ? "bg-brand-200 text-brand-900"
                    : "bg-white text-ink/70 hover:text-ink"
                }`}
              >
                {t.label}
                <span
                  className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs ${
                    t.id === tab.id
                      ? "bg-white text-brand-900"
                      : "bg-brand-50 text-ink/70"
                  }`}
                >
                  {t.rows.length}
                </span>
              </Link>
            ))}
          </nav>
          {tab.rows.length === 0 ? (
            <p className="rounded-3xl bg-white p-5 text-sm text-ink/70">
              Kosong. Semua beres.
            </p>
          ) : (
            <ul className="space-y-2">
              {tab.rows.slice(0, 8).map((r) => (
                <li key={r.key}>
                  <Link
                    href={r.href}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-3xl bg-white px-4 py-3 transition hover:ring-2 hover:ring-brand-200 sm:grid-cols-[minmax(0,1fr)_3.5rem_4.5rem_5.5rem_1rem] sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-ink/60">
                        {r.path}
                      </span>
                      <span className="block truncate font-semibold">
                        {r.title}
                      </span>
                      <span className="block truncate text-xs text-brand-800 sm:hidden">
                        {r.next} · {r.when}
                      </span>
                    </span>
                    <span className="hidden text-sm tabular-nums text-ink/65 sm:block">
                      {r.step ?? ""}
                    </span>
                    <span className="hidden sm:block">
                      <Avatars names={r.people} />
                    </span>
                    <span className="hidden text-right text-sm text-ink/65 sm:block">
                      {r.when}
                    </span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                      className="text-ink/40"
                    >
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {tab.rows.length > 8 && (
            <Link
              href={
                tab.id === "request"
                  ? "/admin/request"
                  : tab.id === "voa"
                    ? "/admin/voa"
                    : "/admin/tiket"
              }
              className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline"
            >
              Lihat semua {tab.rows.length} →
            </Link>
          )}
        </section>
      </div>

      {/* ================= right rail ================= */}
      <aside className="min-w-0 space-y-5 lg:border-l lg:border-brand-100 lg:pl-6">
        <nav aria-label="Panel" className="flex gap-1.5">
          {(
            [
              { id: "agenda", l: "Agenda" },
              { id: "aktivitas", l: "Aktivitas" },
              { id: "statistik", l: "Statistik" },
            ] as const
          ).map((p) => (
            <Link
              key={p.id}
              href={link({ panel: p.id === "statistik" ? "" : p.id })}
              aria-current={p.id === panel ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                p.id === panel
                  ? "bg-brand-200 text-brand-900"
                  : "bg-white text-ink/70 hover:text-ink"
              }`}
            >
              {p.l}
            </Link>
          ))}
        </nav>

        {panel === "statistik" && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <Link
                href="/admin/laporan"
                className="rounded-3xl bg-brand-300 p-5 text-brand-900 transition hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">Uang masuk</p>
                  <span className="rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-brand-900/40">
                    {cashIn == null
                      ? "bulan ini"
                      : `${cashIn >= 0 ? "+" : ""}${cashIn}%`}
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">
                  {rpShort(kpi.cashIn)}
                </p>
                <p className="text-xs text-brand-900/80">
                  bulan ini, semua mata uang
                </p>
              </Link>
              <Link
                href="/admin/laporan"
                className="rounded-3xl bg-brand-100 p-5 text-brand-900 transition hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">Margin tiket</p>
                  {marginPct != null && (
                    <span className="rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-brand-900/40">
                      {marginPct}%
                    </span>
                  )}
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">
                  {rpShort(kpi.ticketMargin)}
                </p>
                <p className="text-xs text-brand-900/80">
                  {kpi.tickets} tiket · {kpi.voaPax} orang VOA
                </p>
              </Link>
            </div>

            <div className="rounded-3xl bg-white p-4">
              <p className="font-semibold">Jadwal 7 hari</p>
              <div className="mt-3 grid grid-cols-7 gap-1 text-center">
                {days.map((d) => (
                  <div
                    key={d.key}
                    className={`rounded-full py-1.5 ${d.key === todayKey ? "bg-brand-200 text-brand-900" : "text-ink/65"}`}
                  >
                    <span className="block text-[11px]">{d.name}</span>
                    <span className="block text-sm font-semibold tabular-nums text-ink">
                      {d.date}
                    </span>
                  </div>
                ))}
              </div>
              <div className="relative mt-2 grid h-40 grid-cols-7 gap-1">
                {days.map((d) => (
                  <div key={d.key} className="relative rounded-lg bg-brand-50">
                    {d.items.map((f) => (
                      <Link
                        key={f.key}
                        href={f.href}
                        title={`${f.label} · ${f.title} · ${timeIn(f.at, f.tz)} ${f.tz === TZ_CAIRO ? "Kairo" : "WIB"}`}
                        className={`absolute inset-x-1 h-5 rounded-md ${f.kind === "dep" ? "bg-brand-400" : "bg-brand-200 ring-1 ring-brand-300"}`}
                        style={{
                          top: `calc(${(hourIn(f.at) / 24) * 100}% - 4px)`,
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink/65">
                <span className="flex gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-brand-400" />{" "}
                    Berangkat
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-brand-200 ring-1 ring-brand-300" />{" "}
                    Tiba Kairo
                  </span>
                </span>
                <span>jam WIB, 00-24</span>
              </div>
              <p className="mt-3 text-lg font-semibold">
                Total: {flights.length} penerbangan
              </p>
            </div>
          </>
        )}

        {panel === "agenda" && (
          <div className="space-y-4">
            {days.filter((d) => d.items.length).length === 0 && (
              <p className="rounded-3xl bg-white p-5 text-sm text-ink/70">
                Tidak ada jadwal 7 hari ke depan.
              </p>
            )}
            {days
              .filter((d) => d.items.length)
              .map((d) => (
                <div key={d.key}>
                  <p className="mb-2 text-sm font-semibold">
                    {d.name}, {d.date}
                    {d.key === todayKey && (
                      <span className="ml-2 font-normal text-brand-700">
                        hari ini
                      </span>
                    )}
                  </p>
                  <ul className="space-y-2">
                    {d.items.map((f) => (
                      <li key={f.key}>
                        <Link
                          href={f.href}
                          className="flex items-center gap-3 rounded-2xl bg-white p-3 hover:ring-2 hover:ring-brand-200"
                        >
                          <span
                            className={`h-9 w-1.5 shrink-0 rounded-full ${f.kind === "dep" ? "bg-brand-400" : "bg-brand-200"}`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">
                              {f.title}
                            </span>
                            <span className="block truncate text-xs text-ink/60">
                              {f.label}
                            </span>
                          </span>
                          <span className="text-sm font-medium tabular-nums">
                            {timeIn(f.at, f.tz)}
                            <span className="block text-right text-[11px] font-normal text-ink/55">
                              {f.tz === TZ_CAIRO ? "Kairo" : "WIB"}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}

        {panel === "aktivitas" && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold">Agen terbaik bulan ini</p>
                <Link
                  href="/admin/pantau?t=agen"
                  className="text-xs font-medium text-brand-700 hover:underline"
                >
                  Semua
                </Link>
              </div>
              {agents.length === 0 ? (
                <p className="mt-3 text-sm text-ink/65">
                  Belum ada komisi agen bulan ini.
                </p>
              ) : (
                <ol className="mt-3 space-y-2.5">
                  {agents.map((a) => (
                    <li key={a.id} className="flex items-center gap-3">
                      <Avatars names={[initials(a.name)]} />
                      <Link
                        href={`/admin/customer/${a.id}`}
                        className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                      >
                        {a.name}
                      </Link>
                      <span className="text-right text-xs">
                        <span className="block font-semibold tabular-nums">
                          {rpShort(a.idr)}
                        </span>
                        <span className="text-ink/60">{a.orders} order</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div className="rounded-3xl bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold">Aktivitas terbaru</p>
                <Link
                  href="/admin/audit"
                  className="text-xs font-medium text-brand-700 hover:underline"
                >
                  Audit log
                </Link>
              </div>
              <ul className="mt-3 space-y-3">
                {activity.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p className="truncate font-medium">
                      {a.href ? (
                        <Link href={a.href} className="hover:underline">
                          {a.what}
                        </Link>
                      ) : (
                        a.what
                      )}
                    </p>
                    <p className="truncate text-xs text-ink/60">
                      {a.action} · {a.who} · {fmtDateTime(a.at)}
                    </p>
                  </li>
                ))}
                {activity.length === 0 && (
                  <li className="text-sm text-ink/65">Belum ada aktivitas.</li>
                )}
              </ul>
            </div>
          </div>
        )}

        <PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </aside>
    </div>
  );
}
