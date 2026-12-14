import Link from "next/link";
import { ArrivalGallery } from "./arrival-gallery";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ItineraryCard } from "@/components/itinerary-card";
import { getDb, schema } from "@/db";
import { PaymentsSection } from "@/components/payments-section";
import { PhotoInput } from "@/components/photo-input";
import { ProofsSection } from "@/components/proofs-section";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  Empty,
  Input,
  NoteBlock,
  PageHeader,
  Row,
  SectionTitle,
  WaButton,
} from "@/components/ui";
import { deleteFile } from "@/app/admin/tiket/actions";
import { idParam } from "@/lib/form";
import { fmtMoney } from "@/lib/money";
import { displayWa } from "@/lib/phone";
import { orderBalance } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { mandubStatusMeta, voaNext, voaStatusMeta } from "@/lib/status";
import { addBusinessDays, fmtDateTime, TZ_CAIRO } from "@/lib/time";
import { isVisaSubmissionTimely, VISA_SUBMISSION_RULE } from "@/lib/visa-policy";
import { appUrl, passportWarning, voaTemplates, waLink } from "@/lib/wa";
import {
  deleteVoa,
  setVoaDocs,
  setVoaPassengers,
  setVoaStatus,
  updateVoa,
  uploadVoaFiles,
} from "../actions";
import { AdminTrackingSection } from "@/components/admin-tracking-section";
import { Flash } from "@/components/flash";
import { VoaFields } from "../voa-form";

const errors: Record<string, string> = {
  alasan: "Isi alasan batal dulu.",
  dokumen: "Centang paspor dan tiket PP dulu sebelum lanjut.",
  nominal: "Nominal pembayaran tidak valid.",
};

const fileKindLabel: Record<string, string> = {
  otb: "OK to Board",
  boarding: "Foto hari H",
  bukti: "Bukti bayar",
  dokumen: "Dokumen dari customer",
  lainnya: "Lainnya",
};

export default async function VoaPage({
  params,
  searchParams,
}: PageProps<"/admin/voa/[id]">) {
  const id = idParam((await params).id);
  const sp = await searchParams;
  const db = await getDb();
  const v = await db.query.voaOrders.findFirst({
    where: eq(schema.voaOrders.id, id),
  });
  if (!v) notFound();
  const [customer, linked, allPax, fileRows, settings] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(schema.customers.id, v.customerId),
    }),
    db
      .select({ id: schema.voaPassengers.passengerId })
      .from(schema.voaPassengers)
      .where(eq(schema.voaPassengers.voaId, id)),
    db
      .select()
      .from(schema.passengers)
      .where(eq(schema.passengers.customerId, v.customerId)),
    db
      .select({
        id: schema.files.id,
        kind: schema.files.kind,
        filename: schema.files.filename,
        mime: schema.files.mime,
        shareToken: schema.files.shareToken,
      })
      .from(schema.files)
      .where(eq(schema.files.voaId, id)),
    getSettings(),
  ]);
  if (!customer) notFound();
  const balance = await orderBalance({ voaId: id }, settings);
  const passportPhotos = allPax.length
    ? await db
        .select({
          passengerId: schema.files.passengerId,
          filename: schema.files.filename,
          shareToken: schema.files.shareToken,
        })
        .from(schema.files)
        .where(
          and(
            eq(schema.files.kind, "paspor"),
            inArray(
              schema.files.passengerId,
              allPax.map((p) => p.id),
            ),
          ),
        )
    : [];
  const booking = v.bookingId
    ? await db.query.bookings.findFirst({
        where: eq(schema.bookings.id, v.bookingId),
      })
    : null;
  const bookingPax = booking
    ? await db
        .select({ name: schema.passengers.fullName })
        .from(schema.bookingPassengers)
        .innerJoin(
          schema.passengers,
          eq(schema.passengers.id, schema.bookingPassengers.passengerId),
        )
        .where(eq(schema.bookingPassengers.bookingId, booking.id))
    : [];
  const meta = voaStatusMeta[v.status];
  const finished = v.status === "selesai";
  const closed = finished || v.status === "batal";
  const hasItinerary = Boolean(booking?.segments.length);
  const paymentMismatch =
    (v.status === "lunas" || v.status === "dijemput" || finished) &&
    balance.due !== null && balance.due > 0;
  const linkedIds = new Set(linked.map((l) => l.id));
  const arrivalPhotos = fileRows.filter(
    (file) => file.kind === "boarding" && /^image\/(jpeg|png|webp)$/.test(file.mime),
  );
  const otherFiles = fileRows.filter((file) => !arrivalPhotos.includes(file));
  const otbLinks = fileRows
    .filter((f) => f.kind === "otb")
    .map((f) => appUrl(`/f/${f.shareToken}`));
  const back = `/admin/voa/${id}`;

  // OK to Board takes 3-4 working days from DP. Warn when the flight is too close.
  const otbEta =
    v.status === "dp" && v.dpAt ? addBusinessDays(v.dpAt, 4) : null;
  const tooClose =
    v.arrivalAt &&
    ((otbEta && v.arrivalAt < otbEta) ||
      (["konfirmasi", "dokumen"].includes(v.status) &&
        !isVisaSubmissionTimely(v.arrivalAt)));

  const half = v.totalUsd != null ? v.totalUsd / 2 : null;
  const suggestedKind = v.status === "otb_terbit" ? "pelunasan" : "dp";

  return (
    <>
      <PageHeader title={customer.name} back="/admin/voa" />
      <Flash sp={sp} legacy={errors} />
      {tooClose && (
        <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">
          {VISA_SUBMISSION_RULE} Jadwal order ini terlalu dekat; cek progres pengurusannya.
        </p>
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-ink">{v.code}</p>
            <Link href={`/admin/customer/${customer.id}`} className="text-sm text-brand-800 hover:underline">
              Detail pelanggan
            </Link>
            <p className="text-xs text-ink/65">{displayWa(customer.wa)}</p>
          </div>
          <Badge tone={meta.tone}>{meta.label}</Badge>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-brand-50 p-3">
            <dt className="text-xs text-ink/70">Penumpang</dt>
            <dd className="mt-1 text-sm font-semibold text-ink">{v.pax} orang</dd>
          </div>
          <div className="rounded-xl bg-brand-50 p-3">
            <dt className="text-xs text-ink/70">Tiba di Kairo</dt>
            <dd className="mt-1 text-sm font-semibold text-ink">{fmtDateTime(v.arrivalAt, TZ_CAIRO)}</dd>
          </div>
          <div className="col-span-2 rounded-xl bg-brand-50 p-3 sm:col-span-1">
            <dt className="text-xs text-ink/70">Pembayaran tercatat</dt>
            <dd className="mt-1 text-sm font-semibold text-ink">
              {fmtMoney(balance.paid, balance.currency)}
              {balance.total !== null && ` / ${fmtMoney(balance.total, balance.currency)}`}
            </dd>
          </div>
        </dl>
        {paymentMismatch && (
          <p className="mt-3 text-sm text-brand-900">
            Status layanan sudah melewati tahap pelunasan. Catatan pembayaran masih menyisakan {fmtMoney(balance.due, balance.currency)}.
          </p>
        )}
        <dl className="mt-3 divide-y divide-gray-100">
          <Row label="Tarif">
            {v.rateUsd != null ? `${fmtMoney(v.rateUsd, "USD")}/orang` : "Nego"}
          </Row>
          <Row label="Total">{fmtMoney(v.totalUsd, "USD")}</Row>
          {!hasItinerary && <Row label="Penerbangan">
            {[v.airline, v.flightNo, v.terminal].filter(Boolean).join(" · ") ||
              "-"}
          </Row>}
          {v.dpAt && <Row label="DP masuk">{fmtDateTime(v.dpAt)}</Row>}
          {otbEta && (
            <Row label="Estimasi OTB terbit">{fmtDateTime(otbEta)}</Row>
          )}
          {v.otbIssuedAt && (
            <Row label="OTB terbit">{fmtDateTime(v.otbIssuedAt)}</Row>
          )}
          <Row label="Mandub">
            <Badge tone={mandubStatusMeta[v.mandubStatus].tone}>
              {mandubStatusMeta[v.mandubStatus].label}
            </Badge>
          </Row>
          {v.mandubNote && <Row label="Catatan Mandub">{v.mandubNote}</Row>}
          {v.cancelReason && <Row label="Alasan batal">{v.cancelReason}</Row>}
        </dl>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {finished && arrivalPhotos.length > 0 && (
            <a href="#dokumentasi" className="inline-flex min-h-11 items-center rounded-xl bg-ink px-3.5 text-sm font-semibold text-white hover:bg-brand-900">
              Lihat dokumentasi
            </a>
          )}
          <a
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-50 px-3.5 text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            href={`/lacak/${v.code}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buka halaman lacak di tab baru"
          >
            Buka halaman lacak <span aria-hidden="true">↗</span>
          </a>
        </div>
      </Card>

      {arrivalPhotos.length > 0 && (
        <div id="dokumentasi" className="mt-4 scroll-mt-24">
          <Card>
            <ArrivalGallery
              key={arrivalPhotos.map((file) => file.id).join(",")}
              photos={arrivalPhotos.map((file) => ({
                id: file.id,
                src: `/f/${file.shareToken}`,
                removeAction: deleteFile.bind(null, file.id, back),
              }))}
            />
          </Card>
        </div>
      )}

      {voaNext[v.status].length > 0 && (
        <>
          <SectionTitle>Langkah berikutnya</SectionTitle>
          <Card>
            <form
              action={setVoaStatus.bind(null, id)}
              className="flex flex-wrap gap-2"
            >
              {voaNext[v.status]
                .filter((s) => s !== "batal")
                .map((s) => (
                  <SubmitButton key={s} name="to" value={s}>
                    → {voaStatusMeta[s].label}
                  </SubmitButton>
                ))}
            </form>
            {voaNext[v.status].includes("batal") && (
              <form
                action={setVoaStatus.bind(null, id)}
                className="mt-3 flex gap-2"
              >
                <input type="hidden" name="to" value="batal" />
                <Input name="cancelReason" placeholder="Alasan batal" />
                <SubmitButton
                  variant="danger"
                  confirm={
                    v.dpAt
                      ? "DP akan dicatat sebagai cancellation fee. Batalkan?"
                      : "Batalkan order ini?"
                  }
                >
                  Batal
                </SubmitButton>
              </form>
            )}
          </Card>
        </>
      )}

      {!closed && (
        <>
          <SectionTitle>Kirim lewat WhatsApp</SectionTitle>
          <Card className="flex flex-wrap gap-2">
            {["konfirmasi", "dokumen", "dp"].includes(v.status) && (
            <WaButton
              href={waLink(customer.wa, voaTemplates.konfirmasi(customer.name, v))}
            >
              Konfirmasi + minta dokumen
            </WaButton>
            )}
            {v.status === "dokumen" && (
              <WaButton
                href={waLink(customer.wa, voaTemplates.tagihanDp(customer.name, v))}
              >
                Tagihan DP 50%
              </WaButton>
            )}
            {v.status === "otb_terbit" && (
              <WaButton
                href={waLink(
                  customer.wa,
                  voaTemplates.otb(customer.name, v, otbLinks),
                )}
              >
                Kirim OTB + pelunasan
              </WaButton>
            )}
            {(v.status === "lunas" || v.status === "dijemput") && (
              <WaButton
                href={waLink(customer.wa, voaTemplates.hariH(customer.name, v))}
              >
                Instruksi hari H
              </WaButton>
            )}
          </Card>
        </>
      )}

      {booking && booking.segments.length > 0 && (
        <div className="mt-4">
          <ItineraryCard
            code={booking.code}
            href={`/admin/tiket/${booking.id}`}
            segments={booking.segments}
            pnr={booking.pnr}
            ticketNumbers={booking.ticketNumbers}
            baggage={booking.baggage}
            passengers={bookingPax.map((p) => p.name)}
          />
        </div>
      )}
      <AdminTrackingSection
        kind="voa"
        orderId={id}
        documentationHref={finished && arrivalPhotos.length > 0 ? "#dokumentasi" : undefined}
      />

      {v.notes?.trim() && (
        <details className="mt-4 rounded-2xl bg-white px-4 py-3 ring-1 ring-ink/5">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Catatan internal</summary>
          <NoteBlock text={v.notes} />
        </details>
      )}

      <SectionTitle>Checklist dokumen</SectionTitle>
      <Card>
        <form action={setVoaDocs.bind(null, id)} className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="docsPassport"
              defaultChecked={v.docsPassport}
              className="h-4 w-4"
            />
            Paspor semua pemohon (masa berlaku min. 6 bulan)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="docsTicket"
              defaultChecked={v.docsTicket}
              className="h-4 w-4"
            />
            Tiket masuk & keluar Mesir (pelajar Mesir tidak wajib tiket keluar)
          </label>
          <SubmitButton variant="secondary">Simpan checklist</SubmitButton>
        </form>
      </Card>

      <SectionTitle>Pemohon</SectionTitle>
      <Card>
        {allPax.length === 0 ? (
          <p className="text-sm text-gray-500">
            Belum ada data paspor.{" "}
            <Link
              href={`/admin/customer/${customer.id}`}
              className="text-brand-600 underline"
            >
              Tambah
            </Link>
          </p>
        ) : (
          <form action={setVoaPassengers.bind(null, id)} className="space-y-2">
            {allPax.map((p) => {
              const warn = passportWarning(p.passportExpiry, v.arrivalAt);
              const photos = passportPhotos.filter(
                (f) => f.passengerId === p.id,
              );
              return (
                <div key={p.id} className="rounded-2xl bg-brand-50 p-3.5">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="passengerIds"
                      value={p.id}
                      defaultChecked={linkedIds.has(p.id)}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>
                      <span className="font-semibold text-ink">
                        {p.fullName}
                      </span>{" "}
                      <span className="text-ink/60">{p.passportNo}</span>
                      {warn && (
                        <span className="block text-xs font-medium text-red-700">
                          {warn}
                        </span>
                      )}
                    </span>
                  </label>
                  {photos.length > 0 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto">
                      {photos.map((f) => (
                        <a
                          key={f.shareToken}
                          href={`/f/${f.shareToken}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/f/${f.shareToken}`}
                            alt={`Paspor ${p.fullName}`}
                            loading="lazy"
                            className="h-40 w-auto rounded-xl bg-white ring-1 ring-ink/10 sm:h-48"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                  <label className="mt-3 block">
                    <span className="mb-1.5 block text-xs font-medium text-ink/70">
                      {photos.length > 0 ? "Ganti foto paspor" : "Upload foto paspor"}
                    </span>
                    <PhotoInput
                      name={`paspor_${p.id}`}
                      accept="application/pdf,image/*"
                    />
                  </label>
                </div>
              );
            })}
            <SubmitButton variant="secondary">Simpan pemohon</SubmitButton>
          </form>
        )}
      </Card>

      <SectionTitle>File pendukung</SectionTitle>
      <Card className="space-y-3">
        {v.status === "otb_terbit" && otbLinks.length === 0 && (
          <Empty>
            Upload file OK to Board supaya bisa dikirim ke customer.
          </Empty>
        )}
        {fileRows.length === 0 ? (
          <p className="text-sm text-gray-500">Belum ada file.</p>
        ) : otherFiles.length > 0 && (
          <ul className="divide-y divide-gray-100">
            {otherFiles.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-2 py-2 text-sm"
              >
                <a
                  href={`/f/${f.shareToken}`}
                  target="_blank"
                  className="truncate text-brand-600 underline"
                >
                  {f.filename}
                </a>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge tone={f.kind === "otb" ? "green" : "gray"}>
                    {fileKindLabel[f.kind] ?? f.kind}
                  </Badge>
                  <form action={deleteFile.bind(null, f.id, back)}>
                    <SubmitButton
                      variant="danger"
                      className="!px-2 !py-1 text-xs"
                      confirm="Hapus file ini?"
                    >
                      Hapus
                    </SubmitButton>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form action={uploadVoaFiles.bind(null, id)} className="space-y-2">
          <div className="flex gap-2">
            <select
              name="kind"
              className="rounded-xl px-2 ring-1 ring-gray-300"
              defaultValue={v.status === "dp" ? "otb" : "boarding"}
            >
              <option value="otb">OK to Board</option>
              <option value="boarding">Foto hari H</option>
              <option value="bukti">Bukti bayar</option>
            </select>
            <PhotoInput
              name="files"
              accept="application/pdf,image/*"
              multiple
              required
            />
          </div>
          <SubmitButton variant="secondary">Upload</SubmitButton>
        </form>
      </Card>

      <ProofsSection
        target={{ voaId: id }}
        back={back}
        customer={customer}
        code={v.code}
        defaultKind={suggestedKind}
        currentBalance={balance}
      />

      <PaymentsSection
        target={{ voaId: id }}
        back={back}
        customer={customer}
        label={`VOA ${v.code}`}
        defaultCurrency="USD"
        defaultKind={suggestedKind}
        suggested={half}
      />

      <details className="mt-6 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <summary className="cursor-pointer text-sm font-semibold text-gray-600">
          Ubah detail order
        </summary>
        <form action={updateVoa.bind(null, id)} className="mt-4 space-y-4">
          <VoaFields v={v} tiers={settings.voaTiers} />
        </form>
        {(v.status === "konfirmasi" || v.status === "batal") && (
          <form
            action={deleteVoa.bind(null, id)}
            className="mt-4 border-t border-gray-100 pt-4"
          >
            <SubmitButton
              variant="danger"
              confirm={`Hapus order ${v.code} permanen?`}
            >
              Hapus order
            </SubmitButton>
            <p className="mt-1 text-xs text-gray-500">
              Hanya untuk order yang tidak jadi, tanpa pembayaran.
            </p>
          </form>
        )}
      </details>
    </>
  );
}
