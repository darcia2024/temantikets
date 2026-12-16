import { agentBalances } from "@/lib/agents";
import Image from "next/image";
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
import {
  DateBlock,
  MiniSteps,
  moneyNote,
  OrderRow,
} from "@/components/admin-list";
import { PushToggle } from "@/components/push-toggle";
import { btn, Tabs } from "@/components/ui";
import { delta, monthKpi, recentActivity, topAgents } from "@/lib/dashboard";
import { debtLines, dueText } from "@/lib/debts";
import { orderLines, totals } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { monthRange, shiftMonth } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import {
  BOOKING_STEPS,
  bookingStatusMeta,
  bookingTodo,
  STUDENT_VISA_STEPS,
  studentTodo,
  studentVisaStatusMeta,
  voaTodoOf,
  VOA_PUBLIC_STEPS,
  voaMeta,
} from "@/lib/status";
import { visaEstimate } from "@/lib/student-visa";
import { supplierBalances } from "@/lib/suppliers";
import { fmtDateTime, TZ_CAIRO, routeTimeZone } from "@/lib/time";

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
            className={`block text-sm lg:truncate ${c.hot ? "" : "text-ink/65"}`}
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
  "shrink-0 text-sm font-semibold text-brand-700 underline max-lg:-my-3 max-lg:py-3 decoration-brand-300 decoration-2 underline-offset-4 hover:decoration-brand-700";

/* ---------- the page ---------- */

export default async function TodayPage({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const kerja = ["voa", "student", "request", "tiket"].includes(
    String(sp.kerja),
  )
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

  const debts = await debtLines();
  const lines = await orderLines(settings);
  const owed = totals(lines);
  const [kpi, kpiBefore, agents, activity, activeAgents, agentOwed] = await Promise.all([
    monthKpi(ym, settings.rates, lines),
    monthKpi(shiftMonth(ym, -1), settings.rates, lines),
    topAgents(ym, settings.rates, 4),
    recentActivity(6),
    db
      .select({ id: schema.customers.id, name: schema.customers.name })
      .from(schema.customers)
      .where(eq(schema.customers.agentStatus, "aktif")),
    agentBalances(),
  ]);
  // Commission the owner still has to transfer, and orders whose margin can't be counted yet.
  const unpaidAgents = activeAgents
    .map((a) => ({ ...a, bal: agentOwed.get(a.id) ?? { IDR: 0, USD: 0 } }))
    .filter((a) => a.bal.IDR >= 100_000 || a.bal.USD > 0);
  const noCost = lines.filter((l) => l.sale && l.costIdr == null && l.kind !== "student");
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
            visaEstimate(s.submittedAt, settings.business.studentDays) < todayKey),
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
    // Loans that fall due within three days, or should have been paid already.
    ...debts
      .filter((d) => d.late != null && d.late >= -3)
      .map((d): ActionItem => ({
        key: `d${d.id}`,
        href: `/admin/hutang/${d.id}`,
        label: d.direction === "piutang" ? "Hutang ke gue" : "Gue harus bayar hutang",
        title: d.person,
        big: fmtMoney(d.left, d.currency),
        note: dueText(d.late)!,
        hot: d.late! >= 0,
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
    ...unpaidAgents.map((a): ActionItem => ({
      key: `ag${a.id}`,
      href: "/admin/agen",
      label: "Komisi agen belum dicairkan",
      title: a.name,
      big: a.bal.IDR ? fmtMoney(a.bal.IDR, "IDR") : fmtMoney(a.bal.USD, "USD"),
      note: a.bal.IDR && a.bal.USD ? `+ ${fmtMoney(a.bal.USD, "USD")}` : "Catat pencairan",
    })),
    ...(noCost.length
      ? [
          {
            key: "nocost",
            href: "/admin/order",
            label: "Modal belum diisi",
            title: noCost.slice(0, 2).map((l) => l.code).join(", ") + (noCost.length > 2 ? ", …" : ""),
            big: `${noCost.length} order`,
            note: "Margin belum terhitung",
          } satisfies ActionItem,
        ]
      : []),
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

  // The first trip after this week, so an empty week still says what comes next.
  const later = [
    ...activeTickets.map(({ b, name }) => ({
      at: b.departAt,
      tz: routeTimeZone(b.route),
      href: `/admin/tiket/${b.id}`,
      name,
      what: `berangkat ${b.route.replace("-", " ke ")}`,
    })),
    ...voas.map(({ v, name }) => ({
      at: v.arrivalAt,
      tz: TZ_CAIRO,
      href: `/admin/voa/${v.id}`,
      name,
      what: "tiba di Kairo",
    })),
  ]
    .filter((t) => t.at && t.at >= weekEnd)
    .sort((a, b) => a.at!.getTime() - b.at!.getTime())[0];

  // ---- Work list tabs.
  const lineOf = new Map(lines.map((l) => [`${l.kind}${l.id}`, l]));
  type Row = {
    key: string;
    href: string;
    sub: string;
    title: string;
    at: Date | null;
    tz?: string;
    steps?: readonly string[];
    status: string;
    label: string;
    next?: string;
    money: string;
    note?: string;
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
        sub: `${v.pax} orang, ${v.flightNo ?? v.airline ?? "penerbangan belum diisi"}`,
        title: name,
        at: v.arrivalAt,
        tz: TZ_CAIRO,
        steps: VOA_PUBLIC_STEPS,
        status: v.status,
        label: voaMeta(v).label,
        next: voaTodoOf(v),
        money: fmtMoney(v.totalUsd, "USD"),
        note: moneyNote(lineOf.get(`voa${v.id}`)),
      })),
    },
    {
      id: "student",
      label: "Visa student",
      rows: students.map(({ s, name }) => ({
        key: `sv${s.id}`,
        href: `/admin/visa-student/${s.id}`,
        sub: s.code,
        title: name,
        at: s.submittedAt ?? s.createdAt,
        steps: STUDENT_VISA_STEPS,
        status: s.status,
        label: studentVisaStatusMeta[s.status].label,
        next: studentTodo[s.status],
        money: fmtMoney(s.priceIdr, "IDR"),
        note: moneyNote(lineOf.get(`student${s.id}`)),
      })),
    },
    {
      id: "request",
      label: "Request",
      rows: requests.map((r) => ({
        key: `r${r.id}`,
        href: "/admin/request",
        sub: `${r.route.replace("-", " ke ")}, ${r.returnDate ? "pulang pergi" : "sekali jalan"}`,
        title: r.name,
        at: r.departDate ? new Date(r.departDate) : null,
        status: "",
        label: r.wantsVoa ? "Kirim penawaran + VOA" : "Kirim penawaran",
        next: r.code,
        money: `${r.pax} orang`,
      })),
    },
    {
      id: "tiket",
      label: "Tiket berjalan",
      rows: activeTickets.map(({ b, name }) => ({
        key: `b${b.id}`,
        href: `/admin/tiket/${b.id}`,
        sub: `${b.route.replace("-", " ke ")}, ${b.airline ?? "maskapai belum diisi"}`,
        title: name,
        at: b.departAt,
        tz: routeTimeZone(b.route),
        steps: BOOKING_STEPS,
        status: b.status,
        label: bookingStatusMeta[b.status].label,
        next: bookingTodo[b.status],
        money: fmtMoney(b.sellPrice, b.currency),
        note: moneyNote(lineOf.get(`tiket${b.id}`)),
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
      href: `/admin/order?bulan=${ym}`,
      label: "Margin bulan ini",
      value: rpShort(kpi.marginIdr),
      note: "setelah komisi dan poin",
    },
    {
      href: "/admin/order?bayar=belum",
      label: "Belum dibayar",
      value: rpShort(owed.owedIdr),
      note: `${owed.owedOrders} order`,
    },
  ];

  // Beside the schedule on desktop, under the work list on phones.
  const agentBlock = (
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
                <span className="min-w-0 truncate font-semibold">{a.name}</span>
                <span className="shrink-0 text-right text-sm">
                  <span className="block font-semibold tabular-nums">
                    {rpShort(a.idr)}
                  </span>
                  <span className="block text-ink/65">{a.orders} order</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  return (
    <>
      <header className="page-band mb-6 pb-6 pt-1 lg:mb-7 lg:pb-8 lg:pt-2 text-white">
        {/* Desktop only: hidden images are never downloaded on phones. */}
        <div className="absolute -top-px bottom-[var(--sheet-corner)] right-[calc(var(--gut)*-1)] hidden w-[42%] [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent_3%,black_65%),linear-gradient(to_bottom,transparent,black_35%)] lg:block">
          <Image
            src="/photos/all-gizah-pyramids.jpg"
            alt=""
            fill
            sizes="(min-width: 64rem) 45vw, 1px"
            className="object-cover object-[75%_60%]"
          />
        </div>
        <div className="relative lg:w-[62%] lg:py-2">
          <h1 className="text-2xl font-bold leading-[1.15] lg:text-4xl">
            {greeting}, Owner.
          </h1>
          <p className="mt-1 text-white/90 lg:mt-2 lg:text-base">
            {todayLong}.{" "}
            {actions.length
              ? `${actions.length} hal perlu tindakan.`
              : "Tidak ada yang mendesak."}
          </p>
          <div className="mt-6 hidden flex-wrap gap-2 lg:flex">
            <Link href="/admin/tiket/baru" className={btn.primary}>
              Booking tiket
            </Link>
            <Link href="/admin/voa/baru" className={btn.secondary}>
              Order VOA
            </Link>
            <Link href="/admin/visa-student/baru" className={btn.secondary}>
              Visa student
            </Link>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 lg:mt-9 lg:gap-y-4 xl:grid-cols-4">
            {figures.map((k) => (
              <li
                key={k.label}
                className="border-t border-white/25 pt-2 lg:border-0 lg:pt-0"
              >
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
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-9 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10 xl:grid-cols-[minmax(0,1fr)_23rem]">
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
            <ul className="divide-y divide-navy/15 rounded-xl bg-brand-200 px-4 py-1 text-navy lg:rounded-3xl lg:bg-brand-100 lg:px-6 lg:py-2">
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
            <p className="border-t border-ink/15 pt-4 text-ink/70 lg:rounded-3xl lg:border-0 lg:bg-brand-50 lg:px-6 lg:py-5">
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
        <aside className="min-w-0 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <div className="schedule lg:rounded-3xl lg:bg-ocean lg:p-6 lg:text-white">
            <SectionHead title="Jadwal 7 hari" />
            <ol className="grid grid-cols-7 border-y border-ink/15 py-2 text-center lg:border-0 lg:py-0">
              {days.map((d) => (
                <li key={d.key} className="relative pb-2.5">
                  <span className="block text-xs opacity-75">{d.name}</span>
                  <span
                    className={`mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full font-semibold tabular-nums ${d.key === todayKey ? "bg-brand-300 text-navy" : ""}`}
                  >
                    {d.date}
                  </span>
                  {d.items.length > 0 && (
                    <span
                      aria-label={`${d.items.length} penerbangan`}
                      className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-brand-600 lg:bg-brand-300"
                    />
                  )}
                </li>
              ))}
            </ol>
            {flights.length === 0 ? (
              <p className="pt-3 text-sm opacity-85">
                Minggu ini tidak ada yang terbang.
              </p>
            ) : (
              <ul className="divide-y divide-ink/15 lg:mt-3 lg:divide-white/20">
                {flights.slice(0, 8).map((f) => (
                  <li key={f.key}>
                    <Link
                      href={f.href}
                      className={`${ROW} lg:hover:text-brand-200`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {f.title}
                        </span>
                        <span className="block truncate text-sm opacity-75">
                          {f.kind === "dep" ? "Berangkat" : "Tiba"} {f.label}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums">
                        <span className="block font-semibold">
                          {weekday(f.at, f.tz)} {timeIn(f.at, f.tz)}
                        </span>
                        <span className="block opacity-75">
                          {f.tz === TZ_CAIRO ? "Kairo" : "WIB"}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {later && (
              <Link
                href={later.href}
                className="mt-4 flex items-center gap-4 rounded-2xl bg-brand-50 p-4 lg:bg-white lg:text-ink"
              >
                <span className="w-10 shrink-0">
                  <DateBlock date={later.at} tz={later.tz} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm text-ink/70">
                    Setelah minggu ini
                  </span>
                  <span className="block truncate font-semibold">
                    {later.name}
                  </span>
                  <span className="block truncate text-sm text-ink/70">
                    {later.what}
                  </span>
                </span>
              </Link>
            )}
          </div>
          <div className="mt-6 lg:px-6">
            <PushToggle
              vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
            />
          </div>
          <div className="mt-6 hidden lg:block lg:px-6">{agentBlock}</div>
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
            <ul className="mt-2 divide-y divide-ink/15">
              {tab.rows.slice(0, 8).map((r) => (
                <OrderRow
                  key={r.key}
                  href={r.href}
                  lead={<DateBlock date={r.at} tz={r.tz} />}
                  title={r.title}
                  sub={r.sub}
                  progress={
                    <MiniSteps
                      steps={r.steps ?? []}
                      current={r.status}
                      label={r.label}
                      todo={r.next}
                    />
                  }
                  money={r.money}
                  note={r.note}
                />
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

        <div className="lg:hidden">{agentBlock}</div>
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
