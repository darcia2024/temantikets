import Link from "next/link";
import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  min,
  ne,
  sql,
} from "drizzle-orm";
import { Badge, Card, Empty, PageHeader, SectionTitle, Tabs } from "@/components/ui";
import { getDb, schema } from "@/db";
import { agentBalances, fmtCommission } from "@/lib/agents";
import { fmtMoney } from "@/lib/money";
import { displayWa } from "@/lib/phone";
import { mandubStatusMeta } from "@/lib/status";
import {
  fmtDate,
  fmtDateTime,
  TZ_CAIRO,
  wibMonthStart,
  wibYearMonth,
} from "@/lib/time";

export const metadata = { title: "Pantau" };

type Tab = "pekerja" | "agen" | "customer";
const TABS: { id: Tab; label: string }[] = [
  { id: "pekerja", label: "Pekerja" },
  { id: "agen", label: "Agen" },
  { id: "customer", label: "Customer" },
];

const DAY = 86_400_000;
/** "mandub:belum->menunggu_gate" in the words the owner sees elsewhere. */
const mandubMove = (action: string) => {
  const name = (k: string) =>
    (mandubStatusMeta as Record<string, { label: string }>)[k]?.label ?? k;
  const [from, to] = action.replace("mandub:", "").split("->");
  return to ? `${name(from)} → ${name(to)}` : name(from);
};
// Server component rendered per request; "now" is meant to change between renders.
const nowMs = () => Date.now();
const daysAgo = (d: Date | null | undefined) =>
  d ? Math.floor((Date.now() - d.getTime()) / DAY) : null;

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "red" | "amber";
}) {
  const color =
    tone === "red"
      ? "text-red-700"
      : tone === "amber"
        ? "text-amber-700"
        : "text-ink";
  return (
    <div className="border-t border-ink/15 pt-3">
      <p className="text-sm text-ink/70">{label}</p>
      <p className={`text-xl font-bold tabular-nums lg:text-2xl ${color}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

export default async function PantauPage({
  searchParams,
}: PageProps<"/admin/pantau">) {
  const sp = await searchParams;
  const tab: Tab = sp.t === "agen" || sp.t === "customer" ? sp.t : "pekerja";
  return (
    <>
      <PageHeader title="Pantau" note="Siapa yang bergerak, siapa yang perlu disapa." />
      <Tabs
        className="mb-6"
        label="Pilih yang dipantau"
        items={TABS.map((t) => ({
          href: `/admin/pantau?t=${t.id}`,
          label: t.label,
          active: tab === t.id,
        }))}
      />
      {tab === "pekerja" && <Workers />}
      {tab === "agen" && <Agents />}
      {tab === "customer" && <Customers />}
    </>
  );
}

/* ---------------- Pekerja: tim Mandub + pemegang kas tunai ---------------- */

async function Workers() {
  const db = await getDb();
  const now = new Date();
  const [arrivals, mandubLog, mandub7, mandub30, cash] = await Promise.all([
    db
      .select()
      .from(schema.voaOrders)
      .where(
        and(
          ne(schema.voaOrders.status, "batal"),
          gte(schema.voaOrders.arrivalAt, new Date(now.getTime() - 2 * DAY)),
          lte(schema.voaOrders.arrivalAt, new Date(now.getTime() + 7 * DAY)),
        ),
      )
      .orderBy(schema.voaOrders.arrivalAt),
    db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.actor, "mandub"))
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(10),
    db
      .select({ n: count() })
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.actor, "mandub"),
          gte(schema.auditLog.createdAt, new Date(now.getTime() - 7 * DAY)),
        ),
      ),
    db
      .select({ n: count() })
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.actor, "mandub"),
          gte(schema.auditLog.createdAt, new Date(now.getTime() - 30 * DAY)),
        ),
      ),
    db
      .select({
        holder: schema.payments.receivedBy,
        currency: schema.payments.currency,
        total: sql<string>`sum(case when ${schema.payments.kind} = 'refund' then -${schema.payments.amount} else ${schema.payments.amount} end)`,
        n: count(),
        oldest: min(schema.payments.receivedAt),
      })
      .from(schema.payments)
      .where(
        and(
          eq(schema.payments.method, "tunai"),
          isNull(schema.payments.depositedAt),
        ),
      )
      .groupBy(schema.payments.receivedBy, schema.payments.currency),
  ]);

  // Arrived more than 3 hours ago and the Mandub has not touched the order.
  const late = arrivals.filter(
    (v) =>
      v.arrivalAt &&
      v.arrivalAt.getTime() < now.getTime() - 3 * 3_600_000 &&
      v.mandubStatus === "belum",
  );
  const lastMandub = mandubLog[0]?.createdAt ?? null;
  const holders = new Map<string, typeof cash>();
  for (const c of cash)
    holders.set(c.holder, [...(holders.get(c.holder) ?? []), c]);

  return (
    <>
      <h2 className="mb-3 text-lg font-bold lg:text-xl">Tim Mandub (Kairo)</h2>
      <div className="grid grid-cols-3 gap-x-5 lg:gap-x-8">
        <Stat label="Update 7 hari" value={mandub7[0].n} />
        <Stat label="Update 30 hari" value={mandub30[0].n} />
        <Stat
          label="Terakhir aktif"
          value={lastMandub ? `${daysAgo(lastMandub)} hr` : "-"}
          sub={lastMandub ? fmtDateTime(lastMandub, TZ_CAIRO) : "Belum pernah"}
          tone={
            lastMandub && (daysAgo(lastMandub) ?? 0) > 14 ? "amber" : undefined
          }
        />
      </div>
      {late.length > 0 && (
        <Card className="mt-4 bg-brand-200 text-sm font-medium text-navy">
          {late.length} order sudah lewat jam tiba tapi belum ada update dari
          Mandub: {late.map((v) => v.code).join(", ")}
        </Card>
      )}

      <div className="grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-14">
        <div className="min-w-0">
      <SectionTitle>Kedatangan sekitar minggu ini</SectionTitle>
      {arrivals.length === 0 ? (
        <Empty>Tidak ada jadwal kedatangan VOA.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0 text-sm">
          {arrivals.map((v) => {
            const isLate = late.includes(v);
            const meta = mandubStatusMeta[v.mandubStatus];
            return (
              <Link
                key={v.id}
                href={`/admin/voa/${v.id}`}
                className="flex items-center justify-between gap-2 px-4 py-3 hover:text-brand-700"
              >
                <span>
                  <span className="font-medium">{v.code}</span> · {v.pax} orang
                  <span className="block text-xs text-gray-500">
                    Tiba {fmtDateTime(v.arrivalAt, TZ_CAIRO)}{" "}
                    {v.flightNo ? `· ${v.flightNo}` : ""}
                    {v.mandubNote ? ` · ${v.mandubNote}` : ""}
                  </span>
                </span>
                <Badge tone={isLate ? "red" : meta.tone}>
                  {isLate ? "Belum ada update" : meta.label}
                </Badge>
              </Link>
            );
          })}
        </Card>
      )}

      <SectionTitle>Aktivitas Mandub terakhir</SectionTitle>
      {mandubLog.length === 0 ? (
        <Empty>Belum ada aktivitas dari papan Mandub.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0 text-sm">
          {mandubLog.map((a) => (
            <div key={a.id} className="px-4 py-2.5">
              <p>
                {a.entityId ? (
                  <Link href={`/admin/voa/${a.entityId}`} className="tap underline">
                    VOA #{a.entityId}
                  </Link>
                ) : (
                  "VOA"
                )}{" "}
                {mandubMove(a.action)}
              </p>
              <p className="text-xs text-gray-500">
                {fmtDateTime(a.createdAt, TZ_CAIRO)} (waktu Kairo)
              </p>
            </div>
          ))}
        </Card>
      )}

        </div>
        <div className="min-w-0">
      <SectionTitle>Pemegang kas tunai</SectionTitle>
      {holders.size === 0 ? (
        <Empty>Semua uang tunai sudah disetor.</Empty>
      ) : (
        <div className="space-y-2">
          {[...holders.entries()].map(([holder, rows]) => {
            const oldest = rows.reduce<Date | null>(
              (m, r) => (r.oldest && (!m || r.oldest < m) ? r.oldest : m),
              null,
            );
            const age = daysAgo(oldest) ?? 0;
            return (
              <Card
                key={holder}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-medium">{holder}</p>
                  <p className="text-xs text-gray-500">
                    {rows.reduce((s, r) => s + r.n, 0)} penerimaan belum disetor
                    · tertua {age} hari
                  </p>
                </div>
                <div className="text-right">
                  {rows.map((r) => (
                    <p key={r.currency} className="font-semibold">
                      {fmtMoney(Number(r.total), r.currency)}
                    </p>
                  ))}
                  {age > 7 && <Badge tone="amber">Lebih dari 7 hari</Badge>}
                </div>
              </Card>
            );
          })}
          <Link
            href="/admin/kas"
            className="block text-sm text-brand-700 underline max-lg:py-3"
          >
            Tandai setoran di Kas
          </Link>
        </div>
      )}
        </div>
      </div>
    </>
  );
}

/* ---------------- Agen ---------------- */

async function Agents() {
  const db = await getDb();
  const ym = wibYearMonth();
  const monthStart = wibMonthStart(ym.y, ym.m);
  const [agents, referred, balances, ledger] = await Promise.all([
    db
      .select()
      .from(schema.customers)
      .where(isNotNull(schema.customers.agentStatus)),
    db
      .select({ id: schema.customers.referredById, n: count() })
      .from(schema.customers)
      .where(isNotNull(schema.customers.referredById))
      .groupBy(schema.customers.referredById),
    agentBalances(),
    db
      .select({
        agentId: schema.agentLedger.agentId,
        currency: schema.agentLedger.currency,
        month: sql<string>`sum(case when ${schema.agentLedger.kind} = 'komisi' and ${schema.agentLedger.createdAt} >= ${monthStart} then ${schema.agentLedger.amount} else 0 end)`,
        all: sql<string>`sum(case when ${schema.agentLedger.kind} = 'komisi' then ${schema.agentLedger.amount} else 0 end)`,
        ordersMonth: sql<string>`count(*) filter (where ${schema.agentLedger.kind} = 'komisi' and ${schema.agentLedger.createdAt} >= ${monthStart})`,
        orders: sql<string>`count(*) filter (where ${schema.agentLedger.kind} = 'komisi')`,
        last: sql<Date | null>`max(${schema.agentLedger.createdAt}) filter (where ${schema.agentLedger.kind} = 'komisi')`,
      })
      .from(schema.agentLedger)
      .groupBy(schema.agentLedger.agentId, schema.agentLedger.currency),
  ]);

  const refMap = new Map(referred.map((r) => [r.id, r.n]));
  type Row = {
    month: { IDR: number; USD: number };
    all: { IDR: number; USD: number };
    ordersMonth: number;
    orders: number;
    last: Date | null;
  };
  const stats = new Map<number, Row>();
  for (const l of ledger) {
    const s = stats.get(l.agentId) ?? {
      month: { IDR: 0, USD: 0 },
      all: { IDR: 0, USD: 0 },
      ordersMonth: 0,
      orders: 0,
      last: null,
    };
    const cur = l.currency as "IDR" | "USD";
    s.month[cur] += Number(l.month);
    s.all[cur] += Number(l.all);
    s.ordersMonth += Number(l.ordersMonth);
    s.orders += Number(l.orders);
    const last = l.last ? new Date(l.last) : null;
    if (last && (!s.last || last > s.last)) s.last = last;
    stats.set(l.agentId, s);
  }

  const active = agents.filter((a) => a.agentStatus === "aktif");
  const pending = agents.filter((a) => a.agentStatus === "menunggu").length;
  const owed = { IDR: 0, USD: 0 };
  for (const a of agents) {
    const b = balances.get(a.id);
    if (b) {
      owed.IDR += b.IDR;
      owed.USD += b.USD;
    }
  }
  const monthTotal = { IDR: 0, USD: 0 };
  for (const s of stats.values()) {
    monthTotal.IDR += s.month.IDR;
    monthTotal.USD += s.month.USD;
  }
  const ranked = [...active].sort(
    (a, b) =>
      (stats.get(b.id)?.ordersMonth ?? 0) - (stats.get(a.id)?.ordersMonth ?? 0),
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4 lg:gap-x-8">
        <Stat
          label="Agen aktif"
          value={active.length}
          sub={pending ? `${pending} menunggu persetujuan` : undefined}
          tone={pending ? "amber" : undefined}
        />
        <Stat
          label="Komisi bulan ini"
          value={fmtCommission(monthTotal.IDR, "IDR")}
          sub={
            monthTotal.USD
              ? `+ ${fmtCommission(monthTotal.USD, "USD")}`
              : undefined
          }
        />
        <Stat
          label="Belum dicairkan (utang ke agen)"
          value={fmtCommission(owed.IDR, "IDR")}
          sub={owed.USD ? `+ ${fmtCommission(owed.USD, "USD")}` : undefined}
          tone={owed.IDR > 0 || owed.USD > 0 ? "amber" : undefined}
        />
        <Stat
          label="Customer dari agen"
          value={active.reduce((s, a) => s + (refMap.get(a.id) ?? 0), 0)}
        />
      </div>
      {pending > 0 && (
        <Link
          href="/admin/agen"
          className="mt-2 block text-sm text-brand-700 underline"
        >
          Cek {pending} pendaftar agen
        </Link>
      )}

      <SectionTitle>Kinerja agen</SectionTitle>
      {ranked.length === 0 ? (
        <Empty>Belum ada agen aktif.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0 text-sm xl:grid xl:grid-cols-2 xl:gap-x-14 xl:divide-y-0 xl:border-t-0 xl:[&>*]:border-t xl:[&>*]:border-ink/15">
          {ranked.map((a) => {
            const s = stats.get(a.id);
            const b = balances.get(a.id) ?? { IDR: 0, USD: 0 };
            const idle = !s?.last || (daysAgo(s.last) ?? 0) > 60;
            return (
              <div key={a.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/admin/customer/${a.id}`}
                      className="font-medium underline"
                    >
                      {a.name}
                    </Link>
                    <p className="text-xs text-gray-500">
                      {a.referralCode ?? "-"} · {refMap.get(a.id) ?? 0} customer
                      · {s?.orders ?? 0} order total
                    </p>
                  </div>
                  {idle ? (
                    <Badge tone="gray">
                      {s?.last ? "Sepi > 60 hari" : "Belum ada order"}
                    </Badge>
                  ) : (
                    <Badge tone="green">
                      {s?.ordersMonth ?? 0} order bulan ini
                    </Badge>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                  <span>
                    <span className="block text-gray-500">Bulan ini</span>
                    {fmtCommission(s?.month.IDR ?? 0, "IDR")}
                    {s?.month.USD
                      ? ` + ${fmtCommission(s.month.USD, "USD")}`
                      : ""}
                  </span>
                  <span>
                    <span className="block text-gray-500">Total komisi</span>
                    {fmtCommission(s?.all.IDR ?? 0, "IDR")}
                    {s?.all.USD ? ` + ${fmtCommission(s.all.USD, "USD")}` : ""}
                  </span>
                  <span>
                    <span className="block text-gray-500">Saldo</span>
                    <span
                      className={
                        b.IDR > 0 || b.USD > 0
                          ? "font-semibold text-amber-700"
                          : ""
                      }
                    >
                      {fmtCommission(b.IDR, "IDR")}
                      {b.USD ? ` + ${fmtCommission(b.USD, "USD")}` : ""}
                    </span>
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  Komisi terakhir: {s?.last ? fmtDate(s.last) : "belum ada"}
                </p>
              </div>
            );
          })}
        </Card>
      )}
      <Link
        href="/admin/agen"
        className="mt-3 block text-sm text-brand-700 underline"
      >
        Kelola agen & catat pencairan
      </Link>
    </>
  );
}

/* ---------------- Customer ---------------- */

async function Customers() {
  const db = await getDb();
  const now = nowMs();
  const ym = wibYearMonth();
  const monthStart = wibMonthStart(ym.y, ym.m);
  const [[total], [fresh], bySource, bookingAgg, voaAgg, studentAgg, latest] =
    await Promise.all([
      db.select({ n: count() }).from(schema.customers),
      db
        .select({ n: count() })
        .from(schema.customers)
        .where(gte(schema.customers.createdAt, monthStart)),
      db
        .select({ source: schema.customers.source, n: count() })
        .from(schema.customers)
        .where(gte(schema.customers.createdAt, monthStart))
        .groupBy(schema.customers.source),
      db
        .select({
          id: schema.bookings.customerId,
          n: count(),
          last: max(schema.bookings.createdAt),
        })
        .from(schema.bookings)
        .where(ne(schema.bookings.status, "batal"))
        .groupBy(schema.bookings.customerId),
      db
        .select({
          id: schema.voaOrders.customerId,
          n: count(),
          last: max(schema.voaOrders.createdAt),
        })
        .from(schema.voaOrders)
        .where(ne(schema.voaOrders.status, "batal"))
        .groupBy(schema.voaOrders.customerId),
      db
        .select({
          id: schema.studentVisas.customerId,
          n: count(),
          last: max(schema.studentVisas.createdAt),
        })
        .from(schema.studentVisas)
        .where(ne(schema.studentVisas.status, "batal"))
        .groupBy(schema.studentVisas.customerId),
      db
        .select()
        .from(schema.customers)
        .orderBy(desc(schema.customers.createdAt))
        .limit(10),
    ]);

  const orders = new Map<
    number,
    { n: number; tiket: number; voa: number; student: number; last: Date | null }
  >();
  const add = (
    id: number,
    n: number,
    last: Date | null,
    kind: "tiket" | "voa" | "student",
  ) => {
    const o = orders.get(id) ?? {
      n: 0,
      tiket: 0,
      voa: 0,
      student: 0,
      last: null,
    };
    o.n += n;
    o[kind] += n;
    if (last && (!o.last || last > o.last)) o.last = last;
    orders.set(id, o);
  };
  for (const r of bookingAgg) add(r.id, r.n, r.last, "tiket");
  for (const r of voaAgg) add(r.id, r.n, r.last, "voa");
  for (const r of studentAgg) add(r.id, r.n, r.last, "student");

  const year = 365 * DAY;
  let active = 0;
  let passive = 0;
  for (const o of orders.values()) {
    if (o.last && now - o.last.getTime() <= year) active++;
    else passive++;
  }
  const never = total.n - orders.size;
  const topIds = [...orders.entries()]
    .sort(
      (a, b) =>
        b[1].n - a[1].n ||
        (b[1].last?.getTime() ?? 0) - (a[1].last?.getTime() ?? 0),
    )
    .slice(0, 10);
  const ids = [
    ...new Set([
      ...topIds.map(([id]) => id),
      ...latest.map((c) => c.referredById).filter((x): x is number => !!x),
    ]),
  ];
  const names = ids.length
    ? await db
        .select({
          id: schema.customers.id,
          name: schema.customers.name,
          agentStatus: schema.customers.agentStatus,
        })
        .from(schema.customers)
        .where(inArray(schema.customers.id, ids))
    : [];
  const nameOf = new Map(names.map((n) => [n.id, n]));
  const sourceLabel: Record<string, string> = {
    manual: "Manual",
    wa: "WhatsApp",
    web: "Website",
    agen: "Daftar agen",
    import: "Import",
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4 lg:gap-x-8">
        <Stat label="Total customer" value={total.n} />
        <Stat
          label="Baru bulan ini"
          value={fresh.n}
          sub={
            bySource
              .map((s) => `${sourceLabel[s.source] ?? s.source} ${s.n}`)
              .join(" · ") || undefined
          }
        />
        <Stat label="Aktif (order ≤ 12 bulan)" value={active} />
        <Stat
          label="Pasif > 12 bulan"
          value={passive}
          sub={`${never} belum pernah order`}
          tone={passive ? "amber" : undefined}
        />
      </div>
      <Link
        href="/admin/laporan"
        className="mt-2 block text-sm text-brand-700 underline"
      >
        Daftar customer pasif untuk disapa ada di Laporan
      </Link>

      <div className="grid xl:grid-cols-2 xl:gap-x-14">
        <div className="min-w-0">
      <SectionTitle>Customer paling sering order</SectionTitle>
      {topIds.length === 0 ? (
        <Empty>Belum ada order.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0 text-sm">
          {topIds.map(([id, o], i) => (
            <Link
              key={id}
              href={`/admin/customer/${id}`}
              className="flex items-center justify-between gap-2 px-4 py-2.5 hover:text-brand-700"
            >
              <span>
                <span className="mr-2 text-gray-400">{i + 1}.</span>
                <span className="font-medium">
                  {nameOf.get(id)?.name ?? `#${id}`}
                </span>
                <span className="block pl-5 text-xs text-gray-500">
                  {o.tiket} tiket · {o.voa} VOA
                  {o.student > 0 && ` · ${o.student} visa student`} · terakhir{" "}
                  {o.last ? fmtDate(o.last) : "-"}
                </span>
              </span>
              <span className="font-semibold">{o.n}</span>
            </Link>
          ))}
        </Card>
      )}

        </div>
        <div className="min-w-0">
      <SectionTitle>Customer terbaru</SectionTitle>
      <Card className="divide-y divide-ink/15 p-0 text-sm">
        {latest.map((c) => {
          const ref = c.referredById ? nameOf.get(c.referredById) : null;
          return (
            <Link
              key={c.id}
              href={`/admin/customer/${c.id}`}
              className="block px-4 py-2.5 hover:text-brand-700"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">{c.name}</span>
                <span className="text-xs text-gray-500">
                  {fmtDate(c.createdAt)}
                </span>
              </span>
              <span className="block text-xs text-gray-500">
                {displayWa(c.wa)} · {sourceLabel[c.source] ?? c.source}
                {ref
                  ? ` · diajak ${ref.name}${ref.agentStatus === "aktif" ? " (agen)" : ""}`
                  : ""}
                {orders.get(c.id)
                  ? ` · ${orders.get(c.id)!.n} order`
                  : " · belum order"}
              </span>
            </Link>
          );
        })}
      </Card>
        </div>
      </div>
    </>
  );
}
