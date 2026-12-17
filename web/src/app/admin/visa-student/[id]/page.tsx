import Link from "next/link";
import { AgentNote } from "@/components/agent-note";
import { notFound } from "next/navigation";
import { and, desc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { deleteFile } from "@/app/admin/tiket/actions";
import { AdminTrackingSection } from "@/components/admin-tracking-section";
import { CopyButton } from "@/components/copy-button";
import { Flash } from "@/components/flash";
import { PaymentsSection } from "@/components/payments-section";
import { DetailColumns, NextStep } from "@/components/admin-list";
import { OrderProgress, shortSteps } from "@/components/order-progress";
import { PhotoInput } from "@/components/photo-input";
import { ProofsSection } from "@/components/proofs-section";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  btn,
  Card,
  Field,
  Input,
  PageHeader,
  Row,
  SectionTitle,
  Textarea,
  WaButton,
} from "@/components/ui";
import { idParam } from "@/lib/form";
import { fmtMoney } from "@/lib/money";
import { ensurePayToken, orderBalance } from "@/lib/payments";
import { orderLines } from "@/lib/ledger";
import { displayWa } from "@/lib/phone";
import { studentVisaTime } from "@/lib/business";
import { getSettings } from "@/lib/settings";
import {
  STUDENT_VISA_STEPS,
  studentTodo,
  studentVisaNext,
  studentVisaStatusMeta,
} from "@/lib/status";
import {
  isSubmissionDay,
  nextSubmissionDay,
  STUDENT_VISA_DOCS,
  studentVisaTemplates,
  visaEstimate,
} from "@/lib/student-visa";
import { fmtDate, fmtDateTime, todayWib } from "@/lib/time";
import { appUrl, passportWarning, waLink } from "@/lib/wa";
import {
  deleteStudentVisa,
  setStudentDocs,
  setStudentIssue,
  setStudentVisaStatus,
  updateStudentApplicant,
  updateStudentOrder,
  updateStudentShipping,
  uploadStudentDocs,
} from "../actions";
import { ApplicantFields, ShippingFields } from "../fields";

export const metadata = { title: "Visa Student" };

const edit =
  "cursor-pointer py-2 text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4";

export default async function StudentVisaPage({
  params,
  searchParams,
}: PageProps<"/admin/visa-student/[id]">) {
  const id = idParam((await params).id);
  const sp = await searchParams;
  const db = await getDb();
  const s = await db.query.studentVisas.findFirst({
    where: eq(schema.studentVisas.id, id),
  });
  if (!s) notFound();
  const settings = await getSettings();
  const [customer, student, files, balance, payToken, [line]] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(schema.customers.id, s.customerId),
    }),
    db.query.passengers.findFirst({
      where: eq(schema.passengers.id, s.passengerId),
    }),
    db
      .select({
        id: schema.files.id,
        kind: schema.files.kind,
        filename: schema.files.filename,
        mime: schema.files.mime,
        shareToken: schema.files.shareToken,
        createdAt: schema.files.createdAt,
      })
      .from(schema.files)
      .where(
        or(
          eq(schema.files.studentVisaId, id),
          and(
            eq(schema.files.kind, "paspor"),
            eq(schema.files.passengerId, s.passengerId),
          ),
        ),
      )
      .orderBy(desc(schema.files.id)),
    orderBalance({ studentVisaId: id }, settings),
    ensurePayToken({ studentVisaId: id }),
    // Same figure as Laba, Laporan and the customer page.
    orderLines(settings, { studentVisaId: id }),
  ]);
  const gain = line?.marginIdr ?? null;
  if (!customer || !student) notFound();

  const meta = studentVisaStatusMeta[s.status];
  const back = `/admin/visa-student/${id}`;
  const closed = s.status === "selesai" || s.status === "batal";
  const next = studentVisaNext[s.status].find((x) => x !== "batal");
  const canCancel = studentVisaNext[s.status].includes("batal");
  const today = todayWib();
  const warn = passportWarning(student.passportExpiry, null);
  const paidEarly =
    (s.status === "konfirmasi" || s.status === "berkas") && balance.due === 0;
  const send = (text: string) => waLink(customer.wa, text);
  const setStatus = setStudentVisaStatus.bind(null, id);

  return (
    <>
      <PageHeader
        title={student.fullName}
        back="/admin/visa-student"
        note={
          <>
            <span className="tabular-nums">{s.code}</span>, pemesan{" "}
            <Link href={`/admin/customer/${customer.id}`} className="underline underline-offset-4">
              {customer.name}
            </Link>{" "}
            {displayWa(customer.wa)}
            <AgentNote referredById={customer.referredById} />
          </>
        }
        stats={[
          {
            label: "Berkas dicek",
            value: `${STUDENT_VISA_DOCS.filter((d) => s[d.field]).length} dari ${STUDENT_VISA_DOCS.length}`,
          },
          {
            label: "Perkiraan visa jadi",
            value: s.visaIssuedAt
              ? "Sudah jadi"
              : s.submittedAt
                ? fmtDate(visaEstimate(s.submittedAt, settings.business.studentDays))
                : "Belum masuk",
            note: s.submittedAt ? `berkas masuk ${fmtDate(s.submittedAt)}` : undefined,
          },
          {
            label: "Biaya",
            value: fmtMoney(s.priceIdr, "IDR"),
            note:
              s.costIdr == null
                ? "modal belum diisi"
                : s.status === "batal"
                  ? `modal ${fmtMoney(s.costIdr, "IDR")}, order batal`
                  : `modal ${fmtMoney(s.costIdr, "IDR")}, ${gain != null && gain < 0 ? "rugi" : "untung"} ${fmtMoney(Math.abs(gain ?? 0), "IDR")}${line?.discountIdr ? " setelah potongan poin" : ""}`,
          },
          {
            label: "Sisa tagihan",
            value: balance.due === 0 ? "Lunas" : fmtMoney(balance.due, "IDR"),
            note: `${fmtMoney(balance.paid, "IDR")} sudah masuk`,
          },
        ]}
        action={
          <a href={`/lacak/${s.code}`} target="_blank" rel="noopener noreferrer" className={btn.primary}>
            Halaman lacak
          </a>
        }
      >
        {s.status !== "batal" && (
          <OrderProgress
            steps={shortSteps(STUDENT_VISA_STEPS)}
            current={s.status}
            finished={s.status === "selesai"}
            onDark
            className="mt-6"
          />
        )}
      </PageHeader>
      <Flash sp={sp} />

      <DetailColumns
        main={
          <>
      {s.issue && (
        <div className="mb-5 rounded-2xl bg-brand-200 p-5 text-navy">
          <p className="font-bold">Ada kendala</p>
          <p className="mt-1 whitespace-pre-line wrap-anywhere">{s.issue}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <WaButton
              href={send(
                studentVisaTemplates.kendala(customer.name, s, s.issue),
              )}
            >
              Kabari customer
            </WaButton>
            <form action={setStudentIssue.bind(null, id)}>
              <SubmitButton variant="secondary">Sudah beres</SubmitButton>
            </form>
          </div>
        </div>
      )}

      {!closed && (
        <NextStep hint={studentTodo[s.status]}>
            {paidEarly && (
              <p className="text-sm font-semibold">
                Pembayaran sudah lunas.{" "}
                {s.status === "konfirmasi"
                  ? "Tinggal cek berkasnya."
                  : "Bisa langsung ditandai Sudah dibayar."}
              </p>
            )}
            {s.status === "konfirmasi" && (
              <p className="text-sm">
                Cek paspor, tadaruj dirasi, dan pas foto di bagian Berkas, lalu
                centang semuanya.
              </p>
            )}
            {next && s.status !== "konfirmasi" && (
              <form action={setStatus} className="space-y-3">
                {next === "dibayar" && (
                  <p className="text-sm">
                    Status pindah sendiri begitu kamu catat pembayaran lunas di
                    bawah.
                  </p>
                )}
                {next === "diproses" && (
                  <>
                    {!isSubmissionDay(today) && (
                      <p className="text-sm">
                        Berkas hanya bisa masuk Senin sampai Kamis. Paling cepat{" "}
                        {fmtDate(nextSubmissionDay(today))}.
                      </p>
                    )}
                    <div className="max-w-xs">
                      <Field label="Tanggal berkas masuk">
                        <Input
                          name="submittedOn"
                          type="date"
                          required
                          defaultValue={isSubmissionDay(today) ? today : ""}
                        />
                      </Field>
                    </div>
                  </>
                )}
                {next === "dikirim" && (
                  <>
                    {!s.shippingAddress && (
                      <p className="text-sm font-semibold text-red-700">
                        Alamat pengiriman belum diisi.
                      </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Kurir">
                        <Input name="courier" required placeholder="JNE, J&T" />
                      </Field>
                      <Field label="Nomor resi">
                        <Input name="trackingNo" required />
                      </Field>
                    </div>
                  </>
                )}
                <SubmitButton name="to" value={next}>
                  Tandai {studentVisaStatusMeta[next].label}
                </SubmitButton>
              </form>
            )}
            {!s.issue && (
              <details>
                <summary className={edit}>Catat kendala</summary>
                <form
                  action={setStudentIssue.bind(null, id)}
                  className="mt-2 space-y-3"
                >
                  <Field
                    label="Apa kendalanya?"
                    hint="Halaman lacak hanya menulis ada kendala. Isinya dikirim lewat WhatsApp."
                  >
                    <Textarea name="issue" required />
                  </Field>
                  <SubmitButton variant="secondary">
                    Simpan kendala
                  </SubmitButton>
                </form>
              </details>
            )}
            {canCancel && (
              <details>
                <summary className={edit}>Batalkan order</summary>
                <form action={setStatus} className="mt-2 flex gap-2">
                  <input type="hidden" name="to" value="batal" />
                  <Input
                    name="cancelReason"
                    required
                    aria-label="Alasan batal"
                    placeholder="Alasan batal"
                  />
                  <SubmitButton
                    variant="danger"
                    confirm="Batalkan order ini?"
                  >
                    Batalkan
                  </SubmitButton>
                </form>
              </details>
            )}
          <div className="flex flex-wrap gap-2 border-t border-navy/15 pt-4">
            {s.status === "konfirmasi" && (
              <WaButton href={send(studentVisaTemplates.berkas(customer.name, s))}>
                Konfirmasi dan minta berkas
              </WaButton>
            )}
            {s.status === "berkas" && (
              <WaButton
                href={send(
                  studentVisaTemplates.tagihan(
                    customer.name,
                    s,
                    appUrl(`/bayar/${payToken}`),
                    studentVisaTime(settings.business),
                  ),
                )}
              >
                Kirim tagihan
              </WaButton>
            )}
            {(s.status === "dibayar" || s.status === "diproses") && (
              <WaButton
                href={send(
                  s.status === "diproses"
                    ? studentVisaTemplates.diproses(customer.name, s, settings.business.studentDays)
                    : `Assalamualaikum ${customer.name}, pembayaran ${s.code} sudah kami terima. Berkasnya kami masukkan di hari kerja Senin sampai Kamis, nanti kami kabari.\n\nSalam,\nTemantiket`,
                )}
              >
                {s.status === "diproses"
                  ? "Kabari sedang diproses"
                  : "Kabari pembayaran diterima"}
              </WaButton>
            )}
            {s.status === "visa_jadi" && (
              <WaButton href={send(studentVisaTemplates.jadi(customer.name, s))}>
                Kabari visa jadi
              </WaButton>
            )}
            {s.status === "dikirim" && (
              <WaButton
                href={send(studentVisaTemplates.dikirim(customer.name, s))}
              >
                Kirim nomor resi
              </WaButton>
            )}
          </div>
        </NextStep>
      )}

      <SectionTitle>Berkas</SectionTitle>
      <div className="grid gap-x-8 gap-y-7 border-t border-ink/15 pt-4 sm:grid-cols-3">
        {STUDENT_VISA_DOCS.map((d) => {
          const mine = files.filter((f) => f.kind === d.kind);
          return (
            <section key={d.kind} aria-label={d.label}>
              <h3 className="font-semibold">{d.label}</h3>
              <p className="text-sm text-ink/65">{d.hint}</p>
              {mine.length === 0 && (
                <p className="mt-3 text-sm font-semibold">Belum ada file.</p>
              )}
              <ul className="mt-3 space-y-3">
                {mine.map((f) => (
                  <li key={f.id}>
                    <a
                      href={`/f/${f.shareToken}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm text-brand-700 underline underline-offset-4"
                    >
                      {/^image\/(jpeg|png|webp)$/.test(f.mime) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/f/${f.shareToken}`}
                          alt={`${d.label} ${student.fullName}`}
                          loading="lazy"
                          className="h-48 w-full rounded-lg bg-canvas object-contain object-left"
                        />
                      ) : (
                        <span className="wrap-anywhere">{f.filename}</span>
                      )}
                    </a>
                    <div className="mt-1 flex items-center justify-between gap-2 text-sm text-ink/65">
                      {fmtDate(f.createdAt)}
                      <form action={deleteFile.bind(null, f.id, back)}>
                        <SubmitButton
                          variant="danger"
                          className="!px-3 !py-1 text-xs"
                          confirm={`Hapus file ${d.label.toLowerCase()} ini?`}
                        >
                          Hapus
                        </SubmitButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              <form
                action={uploadStudentDocs.bind(null, id)}
                className="mt-3 space-y-2"
              >
                <input type="hidden" name="kind" value={d.kind} />
                <PhotoInput
                  name="files"
                  accept="application/pdf,image/*"
                  aria-label={`File ${d.label}`}
                  multiple={d.kind === "tadaruj"}
                  required
                />
                <SubmitButton variant="secondary">Upload</SubmitButton>
              </form>
            </section>
          );
        })}
      </div>
      <form
        action={setStudentDocs.bind(null, id)}
        className="mt-6 border-t border-ink/15 pt-4"
      >
        <fieldset>
          <legend className="sr-only">Berkas yang sudah dicek</legend>
          <p className="text-sm font-semibold">Sudah dicek dan aman</p>
          <div className="my-2 flex flex-wrap gap-x-6">
            {STUDENT_VISA_DOCS.map((d) => (
              <label
                key={d.field}
                className="flex min-h-11 items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  name={d.field}
                  defaultChecked={s[d.field]}
                  className="h-5 w-5 accent-brand-600"
                />
                {d.label}
              </label>
            ))}
          </div>
        </fieldset>
        <SubmitButton variant={s.status === "konfirmasi" ? "primary" : "secondary"}>
          Simpan checklist
        </SubmitButton>
      </form>

      <div className="grid lg:grid-cols-2 lg:gap-x-14">
        <div>
          <SectionTitle>Data pemohon</SectionTitle>
          <Card>
            <dl className="divide-y divide-ink/15">
              <Row label="Nama">{student.fullName}</Row>
              <Row label="No. paspor">{student.passportNo ?? "Belum diisi"}</Row>
              <Row label="Tanggal lahir">
                {student.birthDate ? fmtDate(student.birthDate) : "Belum diisi"}
              </Row>
              <Row label="Paspor berlaku s/d">
                {student.passportExpiry
                  ? fmtDate(student.passportExpiry)
                  : "Belum diisi"}
                {warn && (
                  <span className="block text-xs text-red-700">{warn}</span>
                )}
              </Row>
              <Row label="Kampus dan jurusan">{s.campus ?? "Belum diisi"}</Row>
            </dl>
            <details className="mt-2">
              <summary className={edit}>Ubah data pemohon</summary>
              <form
                action={updateStudentApplicant.bind(null, id)}
                className="mt-2 space-y-3"
              >
                <ApplicantFields p={student} campus={s.campus} />
                <SubmitButton>Simpan data pemohon</SubmitButton>
              </form>
            </details>
          </Card>
        </div>
        <div>
          <SectionTitle>Alamat pengiriman</SectionTitle>
          <Card>
            {s.shippingAddress ? (
              <>
                <p className="font-semibold">
                  {s.recipientName ?? student.fullName}
                </p>
                {s.recipientWa && (
                  <p className="text-sm text-ink/65">
                    {displayWa(s.recipientWa)}
                  </p>
                )}
                <p className="mb-3 mt-1 whitespace-pre-line wrap-anywhere">
                  {s.shippingAddress}
                </p>
                <CopyButton
                  text={[
                    s.recipientName ?? student.fullName,
                    displayWa(s.recipientWa ?? customer.wa),
                    s.shippingAddress,
                  ].join("\n")}
                />
              </>
            ) : (
              <p className="text-sm">
                Belum diisi. Wajib ada sebelum paspor dikirim.
              </p>
            )}
            <details className="mt-2">
              <summary className={edit}>
                {s.shippingAddress ? "Ubah alamat" : "Isi alamat"}
              </summary>
              <form
                action={updateStudentShipping.bind(null, id)}
                className="mt-2 space-y-3"
              >
                <ShippingFields s={s} />
                {s.trackingNo && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Kurir">
                      <Input
                        name="courier"
                        required
                        defaultValue={s.courier ?? ""}
                      />
                    </Field>
                    <Field label="Nomor resi">
                      <Input
                        name="trackingNo"
                        required
                        defaultValue={s.trackingNo}
                      />
                    </Field>
                  </div>
                )}
                <SubmitButton>Simpan alamat</SubmitButton>
              </form>
            </details>
          </Card>
        </div>
      </div>

      <details className="mt-6 border-t border-ink/15 py-4">
        <summary className={edit}>Ubah biaya, modal, tanggal, dan catatan</summary>
        <form
          action={updateStudentOrder.bind(null, id)}
          className="mt-3 space-y-3"
        >
          {s.submittedAt && (
            <Field label="Tanggal berkas masuk" hint="Senin sampai Kamis.">
              <Input
                name="submittedOn"
                type="date"
                required
                max={today}
                defaultValue={todayWib(s.submittedAt)}
              />
            </Field>
          )}
          {s.trackingNo && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kurir">
                <Input name="courier" required defaultValue={s.courier ?? ""} />
              </Field>
              <Field label="Nomor resi">
                <Input name="trackingNo" required defaultValue={s.trackingNo} />
              </Field>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Biaya (Rp)">
              <Input
                name="priceIdr"
                inputMode="numeric"
                required
                defaultValue={s.priceIdr}
              />
            </Field>
            <Field label="Modal (Rp)" hint="Hanya terlihat di admin.">
              <Input
                name="costIdr"
                inputMode="numeric"
                defaultValue={s.costIdr ?? ""}
                placeholder="Biaya kedutaan, ongkir"
              />
            </Field>
          </div>
          <Field label="Catatan internal">
            <Textarea name="notes" defaultValue={s.notes ?? ""} />
          </Field>
          <SubmitButton>Simpan</SubmitButton>
        </form>
        {(s.status === "konfirmasi" || s.status === "batal") && (
          <form
            action={deleteStudentVisa.bind(null, id)}
            className="mt-5 border-t border-ink/15 pt-4"
          >
            <SubmitButton
              variant="danger"
              confirm={`Hapus order ${s.code} permanen beserta tadaruj dan pas fotonya?`}
            >
              Hapus order
            </SubmitButton>
            <p className="mt-1 text-sm text-ink/65">
              Hanya untuk order yang tidak jadi, tanpa pembayaran.
            </p>
          </form>
        )}
      </details>
          </>
        }
        side={
          <>
      <SectionTitle>Rincian</SectionTitle>
      <dl className="divide-y divide-ink/10">
          <Row label="Status">
            <Badge tone={meta.tone}>{meta.label}</Badge>
          </Row>
          {s.submittedAt && (
            <Row label="Berkas masuk">{fmtDate(s.submittedAt)}</Row>
          )}
          {s.status === "diproses" && s.submittedAt && (
            <Row label="Perkiraan jadi">
              {fmtDate(visaEstimate(s.submittedAt, settings.business.studentDays))}
            </Row>
          )}
          {s.visaIssuedAt && (
            <Row label="Visa jadi">{fmtDateTime(s.visaIssuedAt)}</Row>
          )}
          {s.shippedAt && (
            <Row label="Paspor dikirim">
              {fmtDateTime(s.shippedAt)}
              <span className="block font-normal text-ink/65">
                {s.courier}, resi {s.trackingNo}
              </span>
            </Row>
          )}
          {s.cancelReason && <Row label="Alasan batal">{s.cancelReason}</Row>}
        </dl>
      {s.notes && (
        <p className="mt-3 text-sm whitespace-pre-line wrap-anywhere">
          <span className="font-semibold">Catatan internal:</span> {s.notes}
        </p>
      )}
      <ProofsSection
        target={{ studentVisaId: id }}
        back={back}
        customer={customer}
        code={s.code}
        defaultKind="penuh"
        currentBalance={balance}
      />
      <PaymentsSection
        target={{ studentVisaId: id }}
        back={back}
        customer={customer}
        label={`Visa Entry Student ${s.code}`}
        defaultCurrency="IDR"
        defaultKind="penuh"
        suggested={balance.due || null}
      />

      <AdminTrackingSection kind="student" orderId={id} />

          </>
        }
      />
    </>
  );
}
