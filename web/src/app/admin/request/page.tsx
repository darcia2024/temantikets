import { desc, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DateBlock } from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { PageHeader, WaButton } from "@/components/ui";
import { displayWa } from "@/lib/phone";
import { fmtDate, fmtDateTime } from "@/lib/time";
import { appUrl, waLink } from "@/lib/wa";
import { closeRequest, processRequest } from "./actions";

export const metadata = { title: "Request tiket" };

const priorityLabel: Record<string, string> = {
  termurah: "Harga termurah",
  bagasi: "Bagasi terbesar",
  tercepat: "Transit tersingkat",
  maskapai: "Maskapai tertentu",
};

export default async function RequestsPage({
  searchParams,
}: PageProps<"/admin/request">) {
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.ticketRequests)
    .where(inArray(schema.ticketRequests.status, ["baru", "diproses"]))
    .orderBy(desc(schema.ticketRequests.createdAt))
    .limit(100);
  const fresh = rows.filter((r) => r.status === "baru");
  const groups = [
    { title: "Belum dibalas", rows: fresh },
    { title: "Sedang diproses", rows: rows.filter((r) => r.status !== "baru") },
  ].filter((g) => g.rows.length);

  return (
    <>
      <PageHeader
        title="Request tiket"
        note={
          fresh.length
            ? `${fresh.length} orang menunggu balasan harga.`
            : "Semua request sudah dibalas."
        }
        stats={[
          { label: "Belum dibalas", value: String(fresh.length) },
          { label: "Sedang diproses", value: String(rows.length - fresh.length) },
          { label: "Penumpang", value: String(rows.reduce((n, r) => n + r.pax, 0)), note: "dari semua request terbuka" },
          { label: "Sekalian mau VOA", value: String(rows.filter((r) => r.wantsVoa).length) },
        ]}
      />
      <Flash sp={sp} />
      {rows.length === 0 && (
        <div className="max-w-xl">
          <h2 className="text-lg font-bold">Belum ada request masuk</h2>
          <p className="mt-1 text-ink/75">
            Request dari form di website muncul di sini. Bagikan linknya ke customer:
          </p>
          <a
            href="/request"
            target="_blank"
            className="mt-2 inline-block font-semibold text-brand-700 underline underline-offset-4"
          >
            {appUrl("/request")}
          </a>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.title} className="mb-8">
          <h2 className="flex items-baseline gap-2 text-lg font-bold">
            {g.title}
            <span className="text-sm font-medium tabular-nums text-ink/60">{g.rows.length}</span>
          </h2>
          <ul className="mt-1 divide-y divide-ink/10">
            {g.rows.map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-4 lg:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-center lg:gap-x-8"
              >
                <DateBlock
                  date={r.departDate ? new Date(`${r.departDate}T00:00:00Z`) : null}
                  tz="UTC"
                />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{r.name}</p>
                  <p className="text-sm tabular-nums text-ink/70">{displayWa(r.wa)}</p>
                  <p className="text-xs tabular-nums text-ink/60">
                    Masuk {fmtDateTime(r.createdAt)}
                  </p>
                </div>
                <div className="col-start-2 min-w-0 text-sm lg:col-start-auto">
                  <p>
                    <span className="font-semibold">{r.route.replace("-", " → ")}</span>, {r.pax} orang
                    {r.flexDays ? `, bisa geser ${r.flexDays} hari` : ""}
                  </p>
                  {r.returnDate && <p className="text-ink/75">Pulang {fmtDate(r.returnDate)}</p>}
                  <p className="text-ink/75">
                    {priorityLabel[r.priority] ?? r.priority}
                    {r.wantsVoa && ", sekalian VOA Mesir"}
                  </p>
                  {r.notes && (
                    <p className="mt-0.5 whitespace-pre-line wrap-anywhere text-ink/75">{r.notes}</p>
                  )}
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-1 lg:justify-end">
                  <WaButton
                    href={waLink(
                      r.wa,
                      `Assalamualaikum ${r.name}, terima kasih sudah request tiket ${r.route} (${r.code}). Kami cek harga dulu ya.`,
                    )}
                  >
                    Balas
                  </WaButton>
                  <form action={processRequest.bind(null, r.id)}>
                    <SubmitButton variant="secondary">Buat booking</SubmitButton>
                  </form>
                  <form action={closeRequest.bind(null, r.id)}>
                    <SubmitButton
                      variant="danger"
                      className="!px-3 !ring-0"
                      name="status"
                      value="batal"
                      confirm="Tutup request ini?"
                    >
                      Tutup
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
