import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { VoaStatus } from "@/db/schema";
import {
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
import { passportPhotosByOrder } from "@/lib/passport-photos";
import { getSettings } from "@/lib/settings";
import { VOA_PUBLIC_STEPS, voaMeta, voaStatusMeta, voaTodoOf } from "@/lib/status";
import { fmtCountdown, fmtDateTime, TZ_CAIRO } from "@/lib/time";
import { PassportThumbs } from "./passport-thumbs";

export const metadata = { title: "VOA" };

/** Both payment plans share one stage in the list, so it gets a name that fits both. */
const stageLabel = (s: VoaStatus) => (s === "dp" ? "OTB diproses" : voaStatusMeta[s].label);
const ACTIVE: VoaStatus[] = VOA_PUBLIC_STEPS.filter((s) => s !== "selesai");
const tabs: { key: string; label: string; statuses: VoaStatus[] }[] = [
  { key: "aktif", label: "Aktif", statuses: ACTIVE },
  { key: "selesai", label: "Selesai", statuses: ["selesai"] },
  { key: "batal", label: "Batal", statuses: ["batal"] },
];

const timeCairo = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ_CAIRO,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default async function VoaListPage({
  searchParams,
}: PageProps<"/admin/voa">) {
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.tab) ?? tabs[0];
  const stage = tab.key === "aktif" ? (ACTIVE.find((s) => s === sp.tahap) ?? null) : null;
  const db = await getDb();
  const [all, settings] = await Promise.all([
    db
      .select({ v: schema.voaOrders, customerName: schema.customers.name })
      .from(schema.voaOrders)
      .innerJoin(schema.customers, eq(schema.customers.id, schema.voaOrders.customerId))
      .orderBy(tab.key === "aktif" ? asc(schema.voaOrders.arrivalAt) : desc(schema.voaOrders.arrivalAt)),
    getSettings(),
  ]);
  const lines = (await orderLines(settings)).filter((l) => l.kind === "voa");
  const money = new Map(lines.map((l) => [l.id, l]));

  const now = new Date();
  const open = all.filter((r) => ACTIVE.includes(r.v.status));
  const rows = all
    .filter((r) => tab.statuses.includes(r.v.status) && (!stage || r.v.status === stage))
    .slice(0, 200);
  const passports = await passportPhotosByOrder(rows.map((r) => r.v));

  const upcoming = open
    .filter((r) => r.v.arrivalAt && r.v.arrivalAt > now)
    .sort((a, b) => a.v.arrivalAt!.getTime() - b.v.arrivalAt!.getTime());
  const next = upcoming[0];
  const week = upcoming.filter((r) => r.v.arrivalAt!.getTime() - now.getTime() < 7 * 86_400_000);
  const noDocs = open.filter((r) => !r.v.docsPassport || !r.v.docsTicket);
  const owed = lines.filter(isOwed);
  const people = (list: typeof open) => list.reduce((n, r) => n + r.v.pax, 0);

  return (
    <>
      <PageHeader
        title="Visa on Arrival Mesir"
        note={
          next
            ? `Kedatangan berikutnya ${next.customerName}, ${fmtCountdown(next.v.arrivalAt, now)}.`
            : "Belum ada kedatangan yang terjadwal."
        }
        stats={[
          { label: "Order aktif", value: String(open.length), note: `${people(open)} orang` },
          { label: "Tiba 7 hari ke depan", value: String(week.length), note: `${people(week)} orang` },
          { label: "Dokumen kurang", value: String(noDocs.length), note: "paspor atau tiket PP" },
          {
            label: "Belum dibayar",
            value: fmtMoney(owed.reduce((n, l) => n + (l.due ?? 0), 0), "USD"),
            note: `${owed.length} order`,
            href: "/admin/order?jenis=voa&bayar=belum",
          },
        ]}
        action={
          <Link href="/admin/voa/baru" className={btn.primary}>
            Tambah order VOA
          </Link>
        }
      />
      <Flash sp={sp} />
      <Tabs
        label="Pilih status"
        items={tabs.map((t) => ({
          href: `/admin/voa?tab=${t.key}`,
          label: `${t.label} ${all.filter((r) => t.statuses.includes(r.v.status)).length}`,
          active: t.key === tab.key,
        }))}
      />
      <ListWithRail
        rail={
          tab.key === "aktif" ? (
            <StageRail
              title="Posisi order"
              base="/admin/voa"
              active={stage}
              stages={ACTIVE.map((s) => ({
                key: s,
                label: stageLabel(s),
                count: open.filter((r) => r.v.status === s).length,
              }))}
            />
          ) : null
        }
      >
        {rows.length === 0 ? (
          <Empty>
            {stage
              ? `Tidak ada order di tahap ${stageLabel(stage)}.`
              : "Tidak ada order di sini."}
          </Empty>
        ) : (
          groupByDate(rows, (r) => r.v.arrivalAt, {
            closed: tab.key !== "aktif",
            late: "Sudah lewat jadwal, belum ditutup",
            now,
          }).map((g) => (
            <RowGroup key={g.title} title={g.title} count={g.rows.length}>
              {g.rows.map(({ v, customerName }) => (
                <OrderRow
                  key={v.id}
                  href={`/admin/voa/${v.id}`}
                  lead={<DateBlock date={v.arrivalAt} tz={TZ_CAIRO} />}
                  title={customerName}
                  sub={
                    <>
                      {v.pax} orang, {v.flightNo ?? v.airline ?? "penerbangan belum diisi"}
                      {v.arrivalAt && (
                        <span title={fmtDateTime(v.arrivalAt, TZ_CAIRO)}>
                          , tiba {timeCairo.format(v.arrivalAt)}
                        </span>
                      )}
                      <span className="block text-xs tabular-nums text-ink/60 lg:truncate">{v.code}</span>
                    </>
                  }
                  progress={
                    <MiniSteps
                      steps={VOA_PUBLIC_STEPS}
                      current={v.status}
                      label={voaMeta(v).label}
                      todo={v.status === "batal" ? (v.cancelReason ?? undefined) : voaTodoOf(v)}
                    />
                  }
                  extra={
                    <PassportThumbs photos={passports.get(v.id) ?? []} pax={v.pax} compact />
                  }
                  extraOnPhone={passports.has(v.id)}
                  money={fmtMoney(v.totalUsd, "USD")}
                  note={moneyNote(money.get(v.id))}
                />
              ))}
            </RowGroup>
          ))
        )}
      </ListWithRail>
    </>
  );
}
