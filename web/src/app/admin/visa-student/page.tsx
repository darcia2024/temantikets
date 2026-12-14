import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { StudentVisaStatus } from "@/db/schema";
import { Flash } from "@/components/flash";
import { Badge, btn, Empty, PageHeader, Tabs } from "@/components/ui";
import { displayWa } from "@/lib/phone";
import { STUDENT_VISA_STEPS, studentVisaStatusMeta } from "@/lib/status";
import { STUDENT_VISA_DOCS, visaEstimate } from "@/lib/student-visa";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Visa Student" };

const tabs: { key: string; label: string; statuses: StudentVisaStatus[] }[] = [
  {
    key: "aktif",
    label: "Aktif",
    statuses: STUDENT_VISA_STEPS.filter((s) => s !== "selesai"),
  },
  { key: "selesai", label: "Selesai", statuses: ["selesai"] },
  { key: "batal", label: "Batal", statuses: ["batal"] },
];

export default async function StudentVisaListPage({
  searchParams,
}: PageProps<"/admin/visa-student">) {
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.tab) ?? tabs[0];
  const db = await getDb();
  const rows = await db
    .select({
      s: schema.studentVisas,
      customer: schema.customers.name,
      wa: schema.customers.wa,
      student: schema.passengers.fullName,
    })
    .from(schema.studentVisas)
    .innerJoin(
      schema.customers,
      eq(schema.customers.id, schema.studentVisas.customerId),
    )
    .innerJoin(
      schema.passengers,
      eq(schema.passengers.id, schema.studentVisas.passengerId),
    )
    .where(inArray(schema.studentVisas.status, tab.statuses))
    .orderBy(desc(schema.studentVisas.createdAt))
    .limit(200);

  return (
    <>
      <PageHeader
        title="Visa Entry Student"
        action={
          <Link href="/admin/visa-student/baru" className={btn.primary}>
            + Baru
          </Link>
        }
      />
      <Flash sp={sp} />
      <Tabs
        label="Pilih status"
        items={tabs.map((t) => ({
          href: `/admin/visa-student?tab=${t.key}`,
          label: t.label,
          active: t.key === tab.key,
        }))}
      />
      {rows.length === 0 ? (
        <div className="pt-4 [&>.empty-note]:border-t-0">
          <Empty>Tidak ada order di sini.</Empty>
        </div>
      ) : (
        <ul className="divide-y divide-ink/15 border-b border-ink/15">
          {rows.map(({ s, customer, wa, student }) => {
            const missing = STUDENT_VISA_DOCS.filter((d) => !s[d.field]);
            const note =
              s.status === "konfirmasi"
                ? missing.length
                  ? `Belum ada: ${missing.map((d) => d.label.toLowerCase()).join(", ")}`
                  : "Berkas sudah dicek"
                : s.status === "diproses" && s.submittedAt
                  ? `Masuk ${fmtDate(s.submittedAt)}, perkiraan jadi ${fmtDate(visaEstimate(s.submittedAt))}`
                  : s.status === "dikirim"
                    ? `${s.courier}, resi ${s.trackingNo}`
                    : s.status === "visa_jadi"
                      ? s.shippingAddress
                        ? "Siap dikirim ke alamat customer"
                        : "Alamat pengiriman belum diisi"
                      : `Dibuat ${fmtDate(s.createdAt)}`;
            return (
              <li key={s.id}>
                <Link
                  href={`/admin/visa-student/${s.id}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] lg:items-center lg:gap-x-8"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold group-hover:text-brand-700">
                      {student}
                    </span>
                    <span className="block truncate text-sm tabular-nums text-ink/65">
                      {s.code}
                    </span>
                  </span>
                  <span className="row-span-1 lg:order-last lg:min-w-32 lg:text-right">
                    <Badge tone={studentVisaStatusMeta[s.status].tone}>
                      {studentVisaStatusMeta[s.status].label}
                    </Badge>
                  </span>
                  <span className="col-span-2 min-w-0 text-sm lg:col-span-1">
                    {s.issue ? (
                      <span className="block truncate font-semibold text-red-700">
                        Kendala: {s.issue}
                      </span>
                    ) : (
                      <span className="block truncate">{note}</span>
                    )}
                    <span className="block truncate text-ink/65">
                      {customer}, {displayWa(wa)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
