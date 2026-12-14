import Link from "next/link";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { VoaStatus } from "@/db/schema";
import { Flash } from "@/components/flash";
import { Badge, btn, Card, Empty, PageHeader } from "@/components/ui";
import { fmtMoney } from "@/lib/money";
import { passportPhotosByOrder } from "@/lib/passport-photos";
import { voaStatusMeta } from "@/lib/status";
import { fmtDateTime, TZ_CAIRO } from "@/lib/time";
import { PassportThumbs } from "./passport-thumbs";

export const metadata = { title: "VOA" };

const tabs: { key: string; label: string; statuses: VoaStatus[] }[] = [
  {
    key: "aktif",
    label: "Aktif",
    statuses: [
      "konfirmasi",
      "dokumen",
      "dp",
      "otb_terbit",
      "lunas",
      "dijemput",
    ],
  },
  { key: "selesai", label: "Selesai", statuses: ["selesai"] },
  { key: "batal", label: "Batal", statuses: ["batal"] },
];

export default async function VoaListPage({
  searchParams,
}: PageProps<"/admin/voa">) {
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.tab) ?? tabs[0];
  const db = await getDb();
  const rows = await db
    .select({ v: schema.voaOrders, customerName: schema.customers.name })
    .from(schema.voaOrders)
    .innerJoin(
      schema.customers,
      eq(schema.customers.id, schema.voaOrders.customerId),
    )
    .where(inArray(schema.voaOrders.status, tab.statuses))
    .orderBy(
      tab.key === "aktif"
        ? asc(schema.voaOrders.arrivalAt)
        : desc(schema.voaOrders.arrivalAt),
    )
    .limit(200);
  const passports = await passportPhotosByOrder(rows.map((r) => r.v));

  return (
    <>
      <PageHeader
        title="Visa on Arrival Mesir"
        action={
          <Link href="/admin/voa/baru" className={btn.primary}>
            + Baru
          </Link>
        }
      />
      <Flash sp={sp} />
      <div className="mb-4 flex gap-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/voa?tab=${t.key}`}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${t.key === tab.key ? "bg-brand-200 text-brand-900" : "bg-white text-ink/70 hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <Empty>Tidak ada order di sini.</Empty>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-2xl bg-white ring-1 ring-ink/5 lg:block">
            <table className="w-full text-sm">
              <thead className="bg-brand-50/50">
                <tr className="border-b border-ink/5 text-left text-xs uppercase tracking-[0.06em] text-ink/60">
                  <th className="px-3 py-3 font-medium">Kode</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Tiba (Kairo)</th>
                  <th className="px-3 py-3 font-medium">Dokumen</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ v, customerName }) => (
                  <tr
                    key={v.id}
                    className="group border-b border-ink/5 last:border-0 hover:bg-brand-50/40"
                  >
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/voa/${v.id}`}
                        className="whitespace-nowrap text-sm font-medium tabular-nums text-brand-700 group-hover:underline"
                      >
                        {v.code}
                      </Link>
                    </td>
                    <td className="max-w-44 truncate px-3 py-3 font-medium">
                      <Link href={`/admin/voa/${v.id}`}>{customerName}</Link>
                      <span className="block text-xs font-normal text-ink/60">
                        {v.pax} orang
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink/80">
                      {fmtDateTime(v.arrivalAt, TZ_CAIRO)}
                      <span className="block text-xs text-ink/60">
                        {v.flightNo ?? "Penerbangan belum diisi"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <PassportThumbs
                        photos={passports.get(v.id) ?? []}
                        pax={v.pax}
                        compact
                      />
                      <span className="mt-1.5 flex gap-1 text-xs">
                        <span
                          className={`rounded px-1.5 py-0.5 ${v.docsPassport ? "bg-emerald-50 text-emerald-700" : "bg-ink/[0.05] text-ink/60"}`}
                        >
                          Paspor
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 ${v.docsTicket ? "bg-emerald-50 text-emerald-700" : "bg-ink/[0.05] text-ink/60"}`}
                        >
                          Tiket
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium">
                      {fmtMoney(v.totalUsd, "USD")}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={voaStatusMeta[v.status].tone}>
                        {voaStatusMeta[v.status].label}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-ink/5 px-4 py-2.5 text-xs text-ink/60">
              {rows.length} order
            </p>
          </div>
          <div className="grid gap-2 lg:hidden">
            {rows.map(({ v, customerName }) => (
              // The name link covers the whole card; the photos sit above it.
              <Card key={v.id} className="relative">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      <Link
                        href={`/admin/voa/${v.id}`}
                        className="after:absolute after:inset-0 after:rounded-3xl"
                      >
                        {customerName}
                      </Link>
                    </p>
                    <p className="text-sm text-gray-600">
                      {v.pax} orang · {v.flightNo ?? "-"} · tiba{" "}
                      {fmtDateTime(v.arrivalAt, TZ_CAIRO)}
                    </p>
                    <p className="text-xs text-gray-400">
                      {v.code} · {fmtMoney(v.totalUsd, "USD")}
                    </p>
                  </div>
                  <Badge tone={voaStatusMeta[v.status].tone}>
                    {voaStatusMeta[v.status].label}
                  </Badge>
                </div>
                <div className="mt-3">
                  <PassportThumbs
                    photos={passports.get(v.id) ?? []}
                    pax={v.pax}
                  />
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  );
}
