import { desc, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DateBlock } from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, PageHeader, Select, Textarea, WaButton } from "@/components/ui";
import { displayWa } from "@/lib/phone";
import { fmtDate, fmtDateTime } from "@/lib/time";
import { appUrl, waLink } from "@/lib/wa";
import { closeRequest, createRequest, processRequest, updateRequest } from "./actions";

export const metadata = { title: "Request tiket" };

const priorityLabel: Record<string, string> = {
  termurah: "Harga termurah",
  bagasi: "Bagasi terbesar",
  tercepat: "Transit tersingkat",
  maskapai: "Maskapai tertentu",
};

function RequestFields({ r }: { r?: typeof schema.ticketRequests.$inferSelect }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nama">
          <Input name="name" required defaultValue={r?.name} maxLength={120} />
        </Field>
        <Field label="Nomor WhatsApp">
          <Input name="wa" type="tel" required defaultValue={r?.wa} />
        </Field>
        <Field label="Rute">
          <Select name="route" defaultValue={r?.route ?? "CGK-CAI"}>
            <option>CGK-CAI</option>
            <option>CAI-CGK</option>
          </Select>
        </Field>
        <Field label="Jumlah orang">
          <Input name="pax" type="number" min={1} max={99} required defaultValue={r?.pax ?? 1} />
        </Field>
        <Field label="Tanggal berangkat">
          <Input name="departDate" type="date" required defaultValue={r?.departDate} />
        </Field>
        <Field label="Tanggal pulang (opsional)">
          <Input name="returnDate" type="date" defaultValue={r?.returnDate ?? ""} />
        </Field>
        <Field label="Bisa geser (hari)">
          <Input name="flexDays" type="number" min={0} max={14} defaultValue={r?.flexDays ?? 0} />
        </Field>
        <Field label="Yang paling penting">
          <Select name="priority" defaultValue={r?.priority ?? "termurah"}>
            {Object.entries(priorityLabel).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Catatan">
        <Textarea name="notes" rows={2} defaultValue={r?.notes ?? ""} maxLength={1000} />
      </Field>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Field label="Kode agen atau ajakan (opsional)">
          <Input name="referralCode" defaultValue={r?.referralCode ?? ""} className="uppercase" />
        </Field>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="wantsVoa" defaultChecked={r?.wantsVoa} className="h-4 w-4" />
          Sekalian mau VOA
        </label>
      </div>
    </>
  );
}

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
      <details className="mb-8 rounded-2xl bg-brand-50 p-4 lg:p-5">
        <summary className="cursor-pointer font-semibold">Catat request dari chat atau telepon</summary>
        <form action={createRequest} className="mt-4 space-y-3">
          <RequestFields />
          <SubmitButton>Simpan request</SubmitButton>
        </form>
      </details>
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
                <details className="col-span-full">
                  <summary className="inline-block cursor-pointer py-1 text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4">
                    Ubah data request
                  </summary>
                  <form action={updateRequest.bind(null, r.id)} className="mt-3 space-y-3 rounded-2xl bg-brand-50 p-4">
                    <RequestFields r={r} />
                    <SubmitButton>Simpan perubahan</SubmitButton>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
