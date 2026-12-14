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
import { Tabs } from "@/components/ui";
import { delta, monthKpi, recentActivity, topAgents } from "@/lib/dashboard";
import { orderLines, totals } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { monthRange, shiftMonth } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import {
  bookingStatusMeta,
  STUDENT_VISA_STEPS,
  studentVisaStatusMeta,
  VOA_PUBLIC_STEPS,
  voaStatusMeta,
} from "@/lib/status";
import { visaEstimate } from "@/lib/student-visa";
import { supplierBalances } from "@/lib/suppliers";
import { fmtDate, fmtDateTime, TZ_CAIRO, routeTimeZone } from "@/lib/time";

export const metadata = { title: "Beranda" };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WIB = "Asia/Jakarta";

const rpShort = (n: number) =>
  Math.abs(n) >= 1e9
    ? `Rp ${(n / 1e9).toFixed(1).replace(".", ",")} M`
    : Math.abs(n) >= 1e6
      ? `Rp ${(n / 1e6).toFixed(1).replace(".", ",")} jt`
      : `Rp ${Math.round(n).toLocaleString("id-ID")}`;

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

function SectionHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="text-lg font-bold leading-tight lg:text-xl">{title}</h2>
      {right}
    </div>
  );
}

type ActionItem = {
  key: string;
  href: string;
  label: string;
  title: string;
  big: string;
  note: string;
  hot?: boolean;
};

const ROW = "flex items-center justify-between gap-4 py-3 hover:text-brand-700";

/** One thing to do: who and what on the left, how urgent or how much on the right. */
function ActionRow({ c }: { c: ActionItem }) {
  return (
    <li>
      <Link
        href={c.href}
        className={c.hot ? ROW.replace(" hover:text-brand-700", "") : ROW}
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold">{c.title}</span>
          <span
            className={`block truncate text-sm ${c.hot ? "" : "text-ink/65"}`}
          >
            {c.label}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-bold tabular-nums">{c.big}</span>
          <span
            className={`block text-sm tabular-nums ${c.hot ? "" : "text-ink/65"}`}
          >
            {c.note}
          </span>
        </span>
      </Link>
    </li>
  );
}

const textLink =
  "text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 hover:decoration-brand-700";

/* ---------- the page ---------- */

export default async function TodayPage({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const kerja = ["voa", "student", "request", "tiket"].includes(String(sp.kerja))
    ? (String(sp.kerja) as "voa" | "student" | "request" | "tiket")
    : null;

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
        studentCode: schema.studentVisas.code,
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
      .leftJoin(
        schema.studentVisas,
        eq(schema.studentVisas.id, schema.paymentProofs.studentVisaId),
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

  const students = await db
    .select({ s: schema.studentVisas, name: schema.passengers.fullName })
    .from(schema.studentVisas)
    .innerJoin(
      schema.passengers,
      eq(schema.passengers.id, schema.studentVisas.passengerId),
    )
    .where(notInArray(schema.studentVisas.status, ["selesai", "batal"]))
    .orderBy(asc(schema.studentVisas.createdAt));

  const lines = await orderLines(settings);
  const owed = totals(lines);
  const [kpi, kpiBefore, agents, activity] = await Promise.all([
    monthKpi(ym, settings.rates, lines),
    monthKpi(shiftMonth(ym, -1), settings.rates, lines),
    topAgents(ym, settings.rates, 4),
    recentActivity(6),
  ]);
  const lowSuppliers = suppliers.filter(
    (s) => s.lowBalance != null && (balances.get(s.id) ?? 0) < s.lowBalance,
  );

  // ---- Perlu tindakan: what can't wait, most urgent first.
  const actions: ActionItem[] = [
    ...holds.map(({ b, name }): ActionItem => {
      const left = b.timeLimitAt
        ? b.timeLimitAt.getTime() - now.getTime()
        : Infinity;
      return {
        key: `h${b.id}`,
        href: `/admin/tiket/${b.id}`,
        label: `HOLD · ${b.airline ?? b.route}`,
        title: name,
        big: Number.isFinite(left) ? shortLeft(left) : "—",
        note: b.timeLimitAt
          ? `batas ${timeIn(b.timeLimitAt, WIB)} WIB`
          : b.code,
        hot: left < 6 * HOUR,
      };
    }),
    ...proofs.map(({ p, bookingCode, voaCode, studentCode }): ActionItem => ({
      key: `p${p.id}`,
      href: p.bookingId
        ? `/admin/tiket/${p.bookingId}`
        : p.studentVisaId
          ? `/admin/visa-student/${p.studentVisaId}`
          : `/admin/voa/${p.voaId}`,
      label: "Bukti transfer masuk",
      title: bookingCode ?? voaCode ?? studentCode ?? "Order",
      big: fmtMoney(p.amount, p.currency),
      note: "Cek mutasi",
      hot: true,
    })),
    ...paidNotIssued.map(({ b, name }): ActionItem => ({
      key: `i${b.id}`,
      href: `/admin/tiket/${b.id}`,
      label: `Sudah bayar · ${b.airline ?? b.route}`,
      title: name,
      big: "Issue",
      note: b.code,
    })),
    ...students
      .filter(
        ({ s }) =>
          s.issue ||
          s.status === "dibayar" ||
          s.status === "visa_jadi" ||
          (s.status === "diproses" &&
            s.submittedAt &&
            visaEstimate(s.submittedAt) < todayKey),
      )
      .map(({ s, name }): ActionItem => ({
        key: `sv${s.id}`,
        href: `/admin/visa-student/${s.id}`,
        label: s.issue
          ? `Kendala visa student: ${s.issue}`
          : s.status === "diproses"
            ? "Visa student lewat dari perkiraan"
            : `Visa student, ${studentVisaStatusMeta[s.status].label.toLowerCase()}`,
        title: name,
        big: s.issue
          ? "Kendala"
          : s.status === "dibayar"
            ? "Masukkan"
            : s.status === "visa_jadi"
              ? "Kirim"
              : "Cek",
        note: s.code,
        hot: !!s.issue,
      })),
    ...openChanges.map(({ c, code, name }): ActionItem => ({
      key: `c${c.id}`,
      href: `/admin/tiket/${c.bookingId}`,
      label: c.kind === "refund" ? "Refund" : "Reschedule",
      title: name,
      big: c.status === "diajukan" ? "Baru" : "Proses",
      note: code,
    })),
    ...lowSuppliers.map((s): ActionItem => ({
      key: `s${s.id}`,
      href: `/admin/supplier/${s.id}`,
      label: "Deposit supplier menipis",
      title: s.name,
      big: fmtMoney(balances.get(s.id) ?? 0, s.currency),
      note: `batas ${fmtMoney(s.lowBalance, s.currency)}`,
      hot: true,
    })),
    ...requests.map((r): ActionItem => ({
      key: `r${r.id}`,
      href: "/admin/request",
      label: `Request · ${r.route.replace("-", "→")}`,
      title: r.name,
      big: `${r.pax} org`,
      note: r.code,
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
    })),
    ...weekArrivals.map(({ v, name }): Flight => ({
      key: `v${v.id}`,
      at: v.arrivalAt!,
      kind: "arr",
      href: `/admin/voa/${v.id}`,
      label: `${v.flightNo ?? v.airline ?? "VOA"} · tiba CAI`,
      title: v.pax > 1 ? `${name} +${v.pax - 1}` : name,
      tz: TZ_CAIRO,
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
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
  const studentAction: Record<string, string> = {
    konfirmasi: "Cek berkas",
    berkas: "Tagih pembayaran",
    dibayar: "Masukkan berkas",
    diproses: "Tunggu visa jadi",
    visa_jadi: "Kirim paspor",
    dikirim: "Pastikan paspor sampai",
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
    when: string;
    next: string;
  };
  const tabs: {
    id: "voa" | "student" | "request" | "tiket";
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
        when: v.arrivalAt ? fmtDate(v.arrivalAt, TZ_CAIRO) : "—",
        next: voaAction[v.status] ?? "",
      })),
    },
    {
      id: "student",
      label: "Visa student",
      rows: students.map(({ s, name }) => ({
        key: `sv${s.id}`,
        href: `/admin/visa-student/${s.id}`,
        path: `${s.code}, ${studentVisaStatusMeta[s.status].label.toLowerCase()}`,
        title: name,
        step: `${STUDENT_VISA_STEPS.indexOf(s.status) + 1}/${STUDENT_VISA_STEPS.length}`,
        when: fmtDate(s.submittedAt ?? s.createdAt),
        next: studentAction[s.status] ?? "",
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

  const hot = actions.filter((c) => c.hot).slice(0, 5);
  const rest = actions.filter((c) => !c.hot).slice(0, 5);
  const hidden = actions.length - hot.length - rest.length;
  const figures = [
    {
      href: "/admin/laporan",
      label: "Uang masuk bulan ini",
      value: rpShort(kpi.cashIn),
      note:
        cashIn == null
          ? "semua mata uang"
          : cashIn === 0
            ? "sama dengan bulan lalu"
            : `${cashIn > 0 ? "naik" : "turun"} ${Math.abs(cashIn)}% dari bulan lalu`,
    },
    {
      href: `/admin/order?bulan=${ym}`,
      label: "Penjualan bulan ini",
      value: rpShort(kpi.salesIdr),
      note: `${kpi.tickets} tiket, ${kpi.voaPax} orang VOA`,
    },
    {
      href: `/admin/order?bulan=${ym}&jenis=tiket`,
      label: "Margin tiket bulan ini",
      value: rpShort(kpi.marginIdr),
      note: "sudah dipotong komisi dan poin",
    },
    {
      href: "/admin/order?bayar=belum",
      label: "Belum dibayar",
      value: rpShort(owed.owedIdr),
      note: `${owed.owedOrders} order`,
    },
  ];

  return (
    <>
      <header className="page-band mb-7 pb-8 pt-2 text-white lg:mb-12 lg:pb-14 lg:pt-9">
        <h1 className="text-2xl font-bold leading-[1.15] lg:text-4xl">
          {greeting}, Owner.
        </h1>
        <p className="mt-1 text-white/90 lg:mt-2">
          {todayLong}.{" "}
          {actions.length
            ? `${actions.length} hal perlu tindakan.`
            : "Tidak ada yang mendesak."}
        </p>
        <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 lg:mt-8 lg:grid-cols-4 lg:gap-x-8">
          {figures.map((k) => (
            <li key={k.label} className="border-t border-white/30 pt-2.5">
              <Link href={k.href} className="block">
                <span className="block text-sm text-white/90">{k.label}</span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums lg:text-2xl">
                  {k.value}
                </span>
                <span className="block text-xs text-white/85">{k.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </header>

      <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-12">
        <section>
          <SectionHead
            title="Perlu tindakan"
            right={
              cash.length > 0 && (
                <Link href="/admin/kas" className={textLink}>
                  {cash.length} tunai belum disetor
                </Link>
              )
            }
          />
          {hot.length > 0 && (
            <ul className="divide-y divide-navy/15 rounded-xl bg-brand-200 px-4 py-1 text-navy">
              {hot.map((c) => (
                <ActionRow key={c.key} c={c} />
              ))}
            </ul>
          )}
          {rest.length > 0 && (
            <ul
              className={`divide-y divide-ink/15 ${hot.length ? "mt-1" : "border-t border-ink/15"}`}
            >
              {rest.map((c) => (
                <ActionRow key={c.key} c={c} />
              ))}
            </ul>
          )}
          {actions.length === 0 && (
            <p className="border-t border-ink/15 pt-4 text-ink/70">
              Tidak ada yang mendesak. Alhamdulillah.
            </p>
          )}
          {hidden > 0 && (
            <p className="border-t border-ink/15 pt-3 text-sm text-ink/65">
              {hidden} lagi ada di daftar kerja di bawah.
            </p>
          )}
        </section>

        {/* Beside the lists on desktop; right after the urgent items on phones. */}
        <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <SectionHead title="Jadwal 7 hari" />
          <ol className="grid grid-cols-7 border-y border-ink/15 py-2 text-center">
            {days.map((d) => (
              <li key={d.key} className="relative pb-2.5">
                <span className="block text-xs text-ink/65">{d.name}</span>
                <span
                  className={`mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full font-semibold tabular-nums ${d.key === todayKey ? "bg-brand-300 text-navy" : ""}`}
                >
                  {d.date}
                </span>
                {d.items.length > 0 && (
                  <span
                    aria-label={`${d.items.length} penerbangan`}
                    className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-brand-600"
                  />
                )}
              </li>
            ))}
          </ol>
          {flights.length === 0 ? (
            <p className="pt-3 text-sm text-ink/65">
              Tidak ada keberangkatan atau kedatangan 7 hari ke depan.
            </p>
          ) : (
            <ul className="divide-y divide-ink/15">
              {flights.slice(0, 8).map((f) => (
                <li key={f.key}>
                  <Link href={f.href} className={ROW}>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {f.title}
                      </span>
                      <span className="block truncate text-sm text-ink/65">
                        {f.kind === "dep" ? "Berangkat" : "Tiba"} {f.label}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-sm tabular-nums">
                      <span className="block font-semibold">
                        {weekday(f.at, f.tz)} {timeIn(f.at, f.tz)}
                      </span>
                      <span className="block text-ink/65">
                        {f.tz === TZ_CAIRO ? "Kairo" : "WIB"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6">
            <PushToggle
              vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
            />
          </div>
        </aside>

        <section className="min-w-0">
          <SectionHead title="Daftar kerja" />
          <Tabs
            label="Daftar kerja"
            items={tabs.map((t) => ({
              href: `/admin?kerja=${t.id}`,
              label: `${t.label} (${t.rows.length})`,
              active: t.id === tab.id,
            }))}
          />
          {tab.rows.length === 0 ? (
            <p className="pt-4 text-ink/70">Kosong. Semua beres.</p>
          ) : (
            <ul className="divide-y divide-ink/15">
              {tab.rows.slice(0, 8).map((r) => (
                <li key={r.key}>
                  <Link href={r.href} className={ROW}>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {r.title}
                      </span>
                      <span className="block truncate text-sm text-ink/65">
                        {r.path}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <span className="block font-semibold">{r.next}</span>
                      <span className="block tabular-nums text-ink/65">
                        {r.when}
                        {r.step ? `, tahap ${r.step}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {tab.rows.length > 8 && (
            <p className="border-t border-ink/15 pt-3">
              <Link
                href={
                  tab.id === "request"
                    ? "/admin/request"
                    : tab.id === "voa"
                      ? "/admin/voa"
                      : tab.id === "student"
                        ? "/admin/visa-student"
                        : "/admin/tiket"
                }
                className={textLink}
              >
                Lihat semua {tab.rows.length}
              </Link>
            </p>
          )}
        </section>
      </div>

      <div className="mt-10 grid gap-9 lg:mt-16 lg:grid-cols-2 lg:gap-14">
        <section>
          <SectionHead
            title="Agen terbaik bulan ini"
            right={
              <Link href="/admin/pantau?t=agen" className={textLink}>
                Semua
              </Link>
            }
          />
          {agents.length === 0 ? (
            <p className="border-t border-ink/15 pt-4 text-sm text-ink/65">
              Belum ada komisi agen bulan ini.
            </p>
          ) : (
            <ol className="divide-y divide-ink/15 border-t border-ink/15">
              {agents.map((a) => (
                <li key={a.id}>
                  <Link href={`/admin/customer/${a.id}`} className={ROW}>
                    <span className="min-w-0 truncate font-semibold">
                      {a.name}
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <span className="block font-semibold tabular-nums">
                        {rpShort(a.idr)}
                      </span>
                      <span className="block text-ink/65">
                        {a.orders} order
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section>
          <SectionHead
            title="Aktivitas terbaru"
            right={
              <Link href="/admin/audit" className={textLink}>
                Audit log
              </Link>
            }
          />
          <ul className="divide-y divide-ink/15 border-t border-ink/15">
            {activity.map((a) => (
              <li key={a.id} className="py-3 text-sm">
                <p className="truncate font-semibold">
                  {a.href ? (
                    <Link href={a.href} className="hover:text-brand-700">
                      {a.what}
                    </Link>
                  ) : (
                    a.what
                  )}
                </p>
                <p className="truncate text-ink/65">
                  {a.action}, {a.who}, {fmtDateTime(a.at)}
                </p>
              </li>
            ))}
            {activity.length === 0 && (
              <li className="py-4 text-sm text-ink/65">Belum ada aktivitas.</li>
            )}
          </ul>
        </section>
      </div>
    </>
  );
}
