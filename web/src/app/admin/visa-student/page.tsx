import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { StudentVisaStatus } from "@/db/schema";
import {
  ListWithRail,
  MiniSteps,
  moneyNote,
  Monogram,
  OrderRow,
  RowGroup,
  StageRail,
} from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { btn, Empty, PageHeader, Tabs } from "@/components/ui";
import { isOwed, orderLines } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { STUDENT_VISA_STEPS, studentTodo, studentVisaStatusMeta } from "@/lib/status";
import { STUDENT_VISA_DOCS, visaEstimate } from "@/lib/student-visa";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Visa Student" };

const ACTIVE: StudentVisaStatus[] = STUDENT_VISA_STEPS.filter((s) => s !== "selesai");
const tabs: { key: string; label: string; statuses: StudentVisaStatus[] }[] = [
  { key: "aktif", label: "Aktif", statuses: ACTIVE },
  { key: "selesai", label: "Selesai", statuses: ["selesai"] },
  { key: "batal", label: "Batal", statuses: ["batal"] },
];

export default async function StudentVisaListPage({
  searchParams,
}: PageProps<"/admin/visa-student">) {
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.tab) ?? tabs[0];
  const stage = tab.key === "aktif" ? (ACTIVE.find((s) => s === sp.tahap) ?? null) : null;
  const db = await getDb();
  const [all, settings] = await Promise.all([
    db
      .select({
        s: schema.studentVisas,
        customer: schema.customers.name,
        student: schema.passengers.fullName,
      })
      .from(schema.studentVisas)
      .innerJoin(schema.customers, eq(schema.customers.id, schema.studentVisas.customerId))
      .innerJoin(schema.passengers, eq(schema.passengers.id, schema.studentVisas.passengerId))
      .orderBy(desc(schema.studentVisas.createdAt)),
    getSettings(),
  ]);
  const lines = (await orderLines(settings)).filter((l) => l.kind === "student");
  const money = new Map(lines.map((l) => [l.id, l]));
  const open = all.filter((r) => ACTIVE.includes(r.s.status));
  const rows = all
    .filter((r) => tab.statuses.includes(r.s.status) && (!stage || r.s.status === stage))
    .slice(0, 200);
  const groups = [
    { title: "Ada kendala", rows: rows.filter((r) => r.s.issue) },
    { title: tab.key === "aktif" ? "Berjalan" : tab.label, rows: rows.filter((r) => !r.s.issue) },
  ].filter((g) => g.rows.length);
  const stuck = open.filter((r) => r.s.issue).length;
  const count = (s: StudentVisaStatus) => open.filter((r) => r.s.status === s).length;
  const owed = lines.filter(isOwed);

  const todo = (s: (typeof all)[number]["s"]) => {
    if (s.status === "batal") return s.cancelReason ?? undefined;
    if (s.status === "konfirmasi") {
      const missing = STUDENT_VISA_DOCS.filter((d) => !s[d.field]);
      return missing.length
        ? `Belum ada ${missing.map((d) => d.label.toLowerCase()).join(", ")}`
        : "Berkas sudah dicek";
    }
    if (s.status === "diproses" && s.submittedAt)
      return `Perkiraan jadi ${fmtDate(visaEstimate(s.submittedAt, settings.business.studentDays))}`;
    if (s.status === "dikirim") return `${s.courier}, resi ${s.trackingNo}`;
    if (s.status === "visa_jadi" && !s.shippingAddress) return "Alamat pengiriman belum diisi";
    return studentTodo[s.status];
  };

  return (
    <>
      <PageHeader
        title="Visa Entry Student"
        note={
          stuck
            ? `${stuck} order ada kendala.`
            : count("diproses")
              ? `${count("diproses")} visa sedang diproses di Jakarta.`
              : open.length
                ? `${open.length} order berjalan, belum ada yang masuk proses.`
              : "Belum ada order yang berjalan."
        }
        stats={[
          { label: "Order aktif", value: String(open.length), note: `${all.length} total` },
          { label: "Cek berkas", value: String(count("konfirmasi")), note: "menunggu lengkap" },
          { label: "Siap dimasukkan", value: String(count("dibayar")), note: "Senin sampai Kamis" },
          {
            label: "Belum dibayar",
            value: fmtMoney(owed.reduce((n, l) => n + l.dueIdr, 0), "IDR"),
            note: `${owed.length} order`,
            href: "/admin/order?jenis=student&bayar=belum",
          },
        ]}
        action={
          <Link href="/admin/visa-student/baru" className={btn.primary}>
            Tambah visa student
          </Link>
        }
      />
      <Flash sp={sp} />
      <Tabs
        label="Pilih status"
        items={tabs.map((t) => ({
          href: `/admin/visa-student?tab=${t.key}`,
          label: `${t.label} ${all.filter((r) => t.statuses.includes(r.s.status)).length}`,
          active: t.key === tab.key,
        }))}
      />
      <ListWithRail
        rail={
          tab.key === "aktif" ? (
            <StageRail
              title="Posisi order"
              base="/admin/visa-student"
              active={stage}
              stages={ACTIVE.map((s) => ({
                key: s,
                label: studentVisaStatusMeta[s].label,
                count: count(s),
              }))}
            />
          ) : null
        }
      >
        {rows.length === 0 ? (
          stage || tab.key !== "aktif" ? (
            <Empty>Tidak ada order di sini.</Empty>
          ) : (
            <div className="max-w-xl">
              <h2 className="text-lg font-bold">Belum ada order visa student</h2>
              <p className="mt-1 text-ink/75">
                Minta tiga berkas ini dari customer, lalu catat ordernya. Biayanya{" "}
                {fmtMoney(settings.offers.studentVisaIdr, "IDR")}, sudah termasuk ongkir.
              </p>
              <ul className="my-4 divide-y divide-ink/10">
                {STUDENT_VISA_DOCS.map((d) => (
                  <li key={d.kind} className="py-2.5">
                    <span className="font-semibold">{d.label}</span>
                    <span className="block text-sm text-ink/70">{d.hint}</span>
                  </li>
                ))}
              </ul>
              <Link href="/admin/visa-student/baru" className={btn.secondary}>
                Catat order
              </Link>
            </div>
          )
        ) : (
          groups.map((g) => (
            <RowGroup key={g.title} title={g.title} count={g.rows.length}>
              {g.rows.map(({ s, customer, student }) => (
                <OrderRow
                  key={s.id}
                  href={`/admin/visa-student/${s.id}`}
                  lead={<Monogram name={student} />}
                  title={student}
                  sub={
                    <>
                      {s.campus ?? `Pemesan ${customer}`}
                      <span className="block text-xs tabular-nums text-ink/60 lg:truncate">{s.code}</span>
                    </>
                  }
                  alert={s.issue ? `Kendala: ${s.issue}` : undefined}
                  progress={
                    <MiniSteps
                      steps={STUDENT_VISA_STEPS}
                      current={s.status}
                      label={studentVisaStatusMeta[s.status].label}
                      todo={todo(s)}
                    />
                  }
                  money={fmtMoney(s.priceIdr, "IDR")}
                  note={moneyNote(money.get(s.id))}
                />
              ))}
            </RowGroup>
          ))
        )}
      </ListWithRail>
    </>
  );
}
