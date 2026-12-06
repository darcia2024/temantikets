import Link from "next/link";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { BookingStatus } from "@/db/schema";
import { Flash } from "@/components/flash";
import { Badge, btn, Card, Empty, PageHeader } from "@/components/ui";
import { fmtMoney } from "@/lib/money";
import { bookingStatusMeta } from "@/lib/status";
import { fmtCountdown, fmtDepart } from "@/lib/time";

export const metadata = { title: "Tiket" };

const tabs: { key: string; label: string; statuses: BookingStatus[] }[] = [
  {
    key: "aktif",
    label: "Aktif",
    statuses: ["penawaran", "hold", "dibayar", "issued", "perubahan"],
  },
  { key: "berangkat", label: "Berangkat", statuses: ["berangkat", "selesai"] },
  { key: "batal", label: "Batal", statuses: ["batal"] },
];

export default async function BookingsPage({
  searchParams,
}: PageProps<"/admin/tiket">) {
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.tab) ?? tabs[0];
  const db = await getDb();
  const now = new Date();
  const rows = await db
    .select({ b: schema.bookings, customerName: schema.customers.name })
    .from(schema.bookings)
    .innerJoin(
      schema.customers,
      eq(schema.customers.id, schema.bookings.customerId),
    )
    .where(inArray(schema.bookings.status, tab.statuses))
    .orderBy(
      tab.key === "aktif"
        ? asc(schema.bookings.departAt)
        : desc(schema.bookings.departAt),
    )
    .limit(200);

  const order: BookingStatus[] = [
    "hold",
    "dibayar",
    "penawaran",
    "perubahan",
    "issued",
  ];
  if (tab.key === "aktif")
    rows.sort((a, b) => order.indexOf(a.b.status) - order.indexOf(b.b.status));

  return (
    <>
      <PageHeader
        title="Tiket"
        action={
          <Link href="/admin/tiket/baru" className={btn.primary}>
            + Baru
          </Link>
        }
      />
      <Flash sp={sp} />
      <div className="mb-4 flex gap-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/tiket?tab=${t.key}`}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${t.key === tab.key ? "bg-brand-200 text-brand-900" : "bg-white text-ink/70 hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <Empty>Tidak ada booking di sini.</Empty>
      ) : (
        <>
          {/* Desktop: dense table */}
          <div className="hidden overflow-hidden rounded-2xl bg-white ring-1 ring-ink/5 lg:block">
            <table className="w-full text-sm">
              <thead className="bg-brand-50/50">
                <tr className="border-b border-ink/5 text-left text-xs uppercase tracking-[0.06em] text-ink/60">
                  <th className="px-4 py-3 font-medium">Kode</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Rute</th>
                  <th className="px-4 py-3 font-medium">Maskapai</th>
                  <th className="px-4 py-3 font-medium">Berangkat</th>
                  <th className="px-4 py-3 font-medium">Time limit</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Harga jual
                  </th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ b, customerName }) => {
                  const meta = bookingStatusMeta[b.status];
                  const urgent =
                    b.status === "hold" &&
                    b.timeLimitAt &&
                    b.timeLimitAt.getTime() - now.getTime() < 6 * 3600000;
                  return (
                    <tr
                      key={b.id}
                      className={`group border-b border-ink/5 last:border-0 hover:bg-brand-50/40 ${urgent ? "bg-red-50/60" : ""}`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/tiket/${b.id}`}
                          className="whitespace-nowrap text-sm font-medium tabular-nums text-brand-700 group-hover:underline"
                        >
                          {b.code}
                        </Link>
                      </td>
                      <td className="max-w-48 truncate px-4 py-3 font-medium">
                        <Link href={`/admin/tiket/${b.id}`}>
                          {customerName}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink/80">
                        {b.route.replace("-", " → ")}
                        {b.tripType === "return" && (
                          <span className="ml-1 text-xs text-ink/60">PP</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink/80">
                        {b.airline ?? "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink/80">
                        {fmtDepart(b)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 ${urgent ? "font-semibold text-red-700" : "text-ink/75"}`}
                      >
                        {b.status === "hold" && b.timeLimitAt
                          ? fmtCountdown(b.timeLimitAt)
                          : "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium">
                        {fmtMoney(b.sellPrice, b.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="border-t border-ink/5 px-4 py-2.5 text-xs text-ink/60">
              {rows.length} booking
            </p>
          </div>

          {/* Phone: cards */}
          <div className="grid gap-2 lg:hidden">
            {rows.map(({ b, customerName }) => {
              const meta = bookingStatusMeta[b.status];
              const urgent =
                b.status === "hold" &&
                b.timeLimitAt &&
                b.timeLimitAt.getTime() - now.getTime() < 6 * 3600000;
              return (
                <Link
                  key={b.id}
                  href={`/admin/tiket/${b.id}`}
                  className="block"
                >
                  <Card className={urgent ? "ring-2 ring-red-400" : ""}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{customerName}</p>
                        <p className="text-sm text-gray-600">
                          {b.route} · {b.airline ?? "-"} · {fmtDepart(b)}
                        </p>
                        <p className="text-xs text-gray-400">
                          {b.code} · {fmtMoney(b.sellPrice, b.currency)}
                        </p>
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    {b.status === "hold" && b.timeLimitAt && (
                      <p
                        className={`mt-2 text-sm font-semibold ${urgent ? "text-red-700" : "text-amber-800"}`}
                      >
                        Time limit: {fmtCountdown(b.timeLimitAt)}
                      </p>
                    )}
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
