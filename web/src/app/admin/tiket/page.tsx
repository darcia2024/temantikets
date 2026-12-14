import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { BookingStatus } from "@/db/schema";
import {
  AirlineMark,
  DateBlock,
  groupByDate,
  ListWithRail,
  MiniSteps,
  moneyNote,
  OrderRow,
  RowGroup,
  StageRail,
} from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { btn, Empty, PageHeader, Tabs } from "@/components/ui";
import { isOwed, orderLines } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { BOOKING_STEPS, bookingStatusMeta, bookingTodo } from "@/lib/status";
import { fmtCountdown, routeTimeZone } from "@/lib/time";

export const metadata = { title: "Tiket" };

const ACTIVE: BookingStatus[] = ["penawaran", "hold", "dibayar", "issued", "perubahan"];
const tabs: { key: string; label: string; statuses: BookingStatus[] }[] = [
  { key: "aktif", label: "Aktif", statuses: ACTIVE },
  { key: "berangkat", label: "Berangkat", statuses: ["berangkat", "selesai"] },
  { key: "batal", label: "Batal", statuses: ["batal"] },
];

export default async function BookingsPage({
  searchParams,
}: PageProps<"/admin/tiket">) {
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.tab) ?? tabs[0];
  const stage = tab.key === "aktif" ? (ACTIVE.find((s) => s === sp.tahap) ?? null) : null;
  const db = await getDb();
  const now = new Date();
  const [all, settings] = await Promise.all([
    db
      .select({ b: schema.bookings, customerName: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(schema.customers, eq(schema.customers.id, schema.bookings.customerId))
      .orderBy(tab.key === "aktif" ? asc(schema.bookings.departAt) : desc(schema.bookings.departAt)),
    getSettings(),
  ]);
  const lines = (await orderLines(settings)).filter((l) => l.kind === "tiket");
  const money = new Map(lines.map((l) => [l.id, l]));

  type Row = (typeof all)[number];
  const open = all.filter((r) => ACTIVE.includes(r.b.status));
  const rows = all
    .filter((r) => tab.statuses.includes(r.b.status) && (!stage || r.b.status === stage))
    .slice(0, 200);
  // A HOLD has a deadline of its own, so it comes before anything sorted by flight date.
  const holds = rows
    .filter((r) => r.b.status === "hold")
    .sort((a, b) => (a.b.timeLimitAt?.getTime() ?? Infinity) - (b.b.timeLimitAt?.getTime() ?? Infinity));
  const groups = [
    ...(holds.length ? [{ title: "HOLD, menunggu pembayaran", rows: holds }] : []),
    ...groupByDate(
      rows.filter((r) => r.b.status !== "hold"),
      (r: Row) => r.b.departAt,
      { closed: tab.key !== "aktif", late: "Sudah lewat tanggal, belum ditutup", now },
    ),
  ];

  const upcoming = open
    .filter((r) => r.b.departAt && r.b.departAt > now && r.b.status !== "penawaran")
    .sort((a, b) => a.b.departAt!.getTime() - b.b.departAt!.getTime());
  const next = upcoming[0];
  const count = (s: BookingStatus) => open.filter((r) => r.b.status === s).length;
  const owed = lines.filter(isOwed);

  return (
    <>
      <PageHeader
        title="Tiket"
        note={
          next
            ? `Berangkat berikutnya ${next.customerName}, ${next.b.route.replace("-", " ke ")}, ${fmtCountdown(next.b.departAt, now)}.`
            : "Belum ada keberangkatan yang terjadwal."
        }
        stats={[
          { label: "Booking aktif", value: String(open.length), note: `${upcoming.length} akan berangkat` },
          { label: "HOLD", value: String(count("hold")), note: "ada batas waktu", href: "/admin/tiket?tahap=hold" },
          { label: "Siap di-issue", value: String(count("dibayar")), note: "sudah dibayar", href: "/admin/tiket?tahap=dibayar" },
          {
            label: "Belum dibayar",
            value: fmtMoney(owed.reduce((n, l) => n + l.dueIdr, 0), "IDR"),
            note: `${owed.length} booking`,
            href: "/admin/order?jenis=tiket&bayar=belum",
          },
        ]}
        action={
          <Link href="/admin/tiket/baru" className={btn.primary}>
            Tambah booking
          </Link>
        }
      />
      <Flash sp={sp} />
      <Tabs
        label="Pilih status"
        items={tabs.map((t) => ({
          href: `/admin/tiket?tab=${t.key}`,
          label: `${t.label} ${all.filter((r) => t.statuses.includes(r.b.status)).length}`,
          active: t.key === tab.key,
        }))}
      />
      <ListWithRail
        rail={
          tab.key === "aktif" ? (
            <StageRail
              title="Posisi booking"
              base="/admin/tiket"
              active={stage}
              stages={ACTIVE.map((s) => ({ key: s, label: bookingStatusMeta[s].label, count: count(s) }))}
            />
          ) : null
        }
      >
        {rows.length === 0 ? (
          <Empty>
            {stage
              ? `Tidak ada booking di tahap ${bookingStatusMeta[stage].label}.`
              : "Tidak ada booking di sini."}
          </Empty>
        ) : (
          groups.map((g) => (
            <RowGroup key={g.title} title={g.title} count={g.rows.length}>
              {g.rows.map(({ b, customerName }) => (
                <OrderRow
                  key={b.id}
                  href={`/admin/tiket/${b.id}`}
                  lead={<DateBlock date={b.departAt} tz={routeTimeZone(b.route)} />}
                  title={customerName}
                  sub={
                    <>
                      <span className="font-medium text-ink">{b.route.replace("-", " → ")}</span>
                      {b.tripType === "return" ? " PP" : ""}
                      {b.airline && <span className="lg:hidden">, {b.airline}</span>}
                      <span className="block text-xs tabular-nums text-ink/60 lg:truncate">{b.code}</span>
                    </>
                  }
                  alert={
                    b.status === "hold" && b.timeLimitAt
                      ? `Batas bayar ${fmtCountdown(b.timeLimitAt, now)}`
                      : undefined
                  }
                  progress={
                    <MiniSteps
                      steps={BOOKING_STEPS}
                      current={b.status}
                      label={bookingStatusMeta[b.status].label}
                      todo={b.status === "batal" ? (b.cancelReason ?? undefined) : bookingTodo[b.status]}
                    />
                  }
                  extra={<AirlineMark name={b.airline} />}
                  extraOnPhone={false}
                  money={fmtMoney(b.sellPrice, b.currency)}
                  note={b.status === "penawaran" ? "Penawaran" : moneyNote(money.get(b.id))}
                />
              ))}
            </RowGroup>
          ))
        )}
      </ListWithRail>
    </>
  );
}
