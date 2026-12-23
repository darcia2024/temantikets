import Link from "next/link";
import { AgentNote } from "@/components/agent-note";
import { ArrivalGallery } from "./arrival-gallery";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { ItineraryCard } from "@/components/itinerary-card";
import { getDb, schema } from "@/db";
import { MANDUB_STATUS } from "@/db/schema";
import { PaymentsSection } from "@/components/payments-section";
import { DetailColumns, NextStep } from "@/components/admin-list";
import { OrderProgress, voaShortSteps } from "@/components/order-progress";
import { PhotoInput } from "@/components/photo-input";
import { ProofsSection } from "@/components/proofs-section";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  btn,
  Card,
  Empty,
  Field,
  Input,
  NoteBlock,
  PageHeader,
  Row,
  SectionTitle,
  Select,
} from "@/components/ui";
import { deleteFile } from "@/app/admin/tiket/actions";
import { idParam } from "@/lib/form";
import { fmtMoney } from "@/lib/money";
import { displayWa } from "@/lib/phone";
import { billNow } from "@/lib/invoice";
import { invoiceText } from "@/lib/invoice-access";
import { ensurePayToken, orderBalance } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import {
  canChangePayPlan,
  mandubStatusMeta,
  PAY_PLAN_LABEL,
  VOA_PUBLIC_STEPS,
  voaMeta,
  voaNext,
  voaTodoOf,
} from "@/lib/status";
import { addBusinessDays, fmtDate, fmtDateTime, fmtTime, TZ_CAIRO } from "@/lib/time";
import { isVisaSubmissionTimely, visaSubmissionRule } from "@/lib/visa-policy";
import { appUrl, fileLabel, helpMessages, passportWarning, templates, voaTemplates } from "@/lib/wa";
import { WaMessages } from "@/components/wa-messages";
import { lacakOrder, voaFlights } from "@/lib/lacak";
import { lacakShareText } from "@/lib/lacak-preview";
import {
  deleteVoa,
  setVoaDocs,
  setVoaMandub,
  setVoaPassengers,
  setVoaPayPlan,
  setVoaPickup, setVoaCost, setVoaPartner,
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
  const [customer, linked, allPax, fileRows, settings, agents, partners, charge] = await Promise.all([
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
    db
      .select({ id: schema.customers.id, name: schema.customers.name })
      .from(schema.customers)
      .where(eq(schema.customers.agentStatus, "aktif"))
      .orderBy(schema.customers.name),
    db
      .select({ id: schema.suppliers.id, name: schema.suppliers.name, currency: schema.suppliers.currency })
      .from(schema.suppliers)
      .where(eq(schema.suppliers.kind, "partner"))
      .orderBy(schema.suppliers.name),
    db.query.supplierLedger.findFirst({
      where: and(eq(schema.supplierLedger.voaId, id), eq(schema.supplierLedger.kind, "potong")),
    }),
  ]);
  const partner = partners.find((p) => p.id === v.partnerId);
  const pickupAgent = agents.find((a) => a.id === v.pickupAgentId);
  if (!customer) notFound();
  const balance = await orderBalance({ voaId: id }, settings);
  const bill = billNow({ ...v, kind: "voa" }, balance);
  const payToken = await ensurePayToken({ voaId: id });
  const invoiceUrl = invoiceText(
    appUrl(`/invoice/${payToken}`),
    settings.invoicePassword,
  );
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
  const meta = voaMeta(v);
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
    .map((f) => ({ label: fileLabel(f.filename), url: appUrl(`/f/${f.shareToken}`) }));
  const back = `/admin/voa/${id}`;

  // OK to Board takes a few working days from DP (Pengaturan). Warn when the flight is too close.
  const otbEta =
    v.status === "dp" && v.dpAt ? addBusinessDays(v.dpAt, settings.business.otbMaxDays) : null;
  const tooClose =
    v.arrivalAt &&
    ((otbEta && v.arrivalAt < otbEta) ||
      (["konfirmasi", "dokumen"].includes(v.status) &&
        !isVisaSubmissionTimely(v.arrivalAt, new Date(), settings.business.noticeDays)));
  // Ready messages, the one that fits this stage first.
  const invoiceRate = settings.invoiceRupiah ? settings.rates.USD : null;
  const wa = {
    konfirmasi: {
      label: "Konfirmasi + minta dokumen",
      text: voaTemplates.konfirmasi(customer.name, v, settings.business),
    },
    invoice: { label: "Invoice", text: voaTemplates.invoice(customer.name, v, bill, invoiceUrl, invoiceRate) },
    tagihanDp: {
      label: "Invoice DP",
      text: voaTemplates.tagihanDp(customer.name, v, bill, invoiceUrl, settings.business, invoiceRate),
    },
    diproses: { label: "Sedang diproses", text: voaTemplates.diproses(customer.name, v, settings.business) },
    otb: {
      label: bill.amount ? "OTB + invoice" : "Kirim OTB",
      text: voaTemplates.otb(customer.name, v, otbLinks, bill, invoiceUrl, invoiceRate),
    },
    hariH: { label: "Info keberangkatan", text: voaTemplates.hariH(customer.name, v, await voaFlights(v)) },
    selesai: { label: "Terima kasih", text: templates.selesai(customer.name, v.code) },
  };
  const asksDeposit = v.payPlan === "dp" && bill.kind === "dp";
  const forStage = {
    konfirmasi: [wa.konfirmasi, wa.invoice],
    dokumen: asksDeposit ? [wa.tagihanDp, wa.konfirmasi] : [wa.invoice, wa.konfirmasi],
    dp: [wa.diproses, wa.invoice, wa.konfirmasi],
    otb_terbit: [wa.otb, wa.hariH],
    lunas: [wa.hariH, wa.otb, wa.invoice],
    dijemput: [wa.hariH, wa.invoice],
    selesai: [wa.selesai],
    batal: [],
  }[v.status];
  const messages = [
    ...forStage,
    ...helpMessages(
      customer.name,
      { code: v.code, status: v.status, what: `Visa on Arrival Mesir, ${v.pax} orang` },
      balance.due,
      appUrl(`/bayar/${payToken}`),
    ),
  ];
  const otherPlan = v.payPlan === "dp" ? "akhir" : "dp";

  return (
    <>
      <PageHeader
        title={customer.name}
        back="/admin/voa"
        note={
          <>
            <span className="tabular-nums">{v.code}</span>,{" "}
            <Link href={`/admin/customer/${customer.id}`} className="tap underline underline-offset-4">
              {displayWa(customer.wa)}
            </Link>
            <AgentNote referredById={customer.referredById} />
          </>
        }
        stats={[
          {
            label: "Tiba di Kairo",
            value: v.arrivalAt ? fmtDate(v.arrivalAt, TZ_CAIRO) : "Belum diisi",
            note: v.arrivalAt ? `jam ${fmtTime(v.arrivalAt, TZ_CAIRO)}, ${v.flightNo ?? v.airline ?? ""}` : undefined,
          },
          {
            label: "Penumpang",
            value: `${v.pax} orang`,
            note: v.rateUsd != null ? `${fmtMoney(v.rateUsd, "USD")} per orang` : "tarif nego",
          },
          {
            label: "Total",
            value: fmtMoney(v.totalUsd, "USD"),
            note: `${fmtMoney(balance.paid, balance.currency)} sudah masuk`,
          },
          {
            label: "Sisa tagihan",
            value: balance.due === 0 ? "Lunas" : fmtMoney(balance.due, balance.currency),
          },
        ]}
        action={
          <a href={`/lacak/${v.code}`} target="_blank" rel="noopener noreferrer" className={btn.primary}>
            Halaman lacak
          </a>
        }
      >
        {v.status !== "batal" && (
          <OrderProgress
            steps={voaShortSteps(VOA_PUBLIC_STEPS, v.payPlan)}
            current={v.status}
            finished={finished}
            onDark
            className="mt-6"
          />
        )}
      </PageHeader>
      <Flash sp={sp} legacy={errors} />
      {tooClose && (
        <p className="mb-3 rounded-xl bg-brand-200 p-4 text-sm font-semibold text-navy">
          {visaSubmissionRule(settings.business.noticeDays)} Jadwal order ini terlalu dekat; cek progres pengurusannya.
        </p>
      )}

      <DetailColumns
        main={
          <>
      {(!closed || voaNext[v.status].length > 0) && (
        <NextStep
          title={closed ? "Order ini dibatalkan" : "Langkah berikutnya"}
          hint={closed ? "Bisa dibuka lagi" : voaTodoOf(v)}
        >
          <div className="flex flex-wrap items-center gap-2">
            <form action={setVoaStatus.bind(null, id)} className="contents">
              {voaNext[v.status]
                .filter((s) => s !== "batal")
                .map((s) => (
                  <SubmitButton key={s} name="to" value={s}>
                    Tandai {voaMeta({ ...v, status: s }).label}
                  </SubmitButton>
                ))}
            </form>
          </div>
          {!closed && (
            <form
              action={setVoaPayPlan.bind(null, id)}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
            >
              <span>
                Cara bayar:{" "}
                <span className="font-semibold">{PAY_PLAN_LABEL[v.payPlan]}</span>
              </span>
              {canChangePayPlan(v, otherPlan) && (
                <button
                  name="payPlan"
                  value={otherPlan}
                  className="min-h-11 cursor-pointer font-semibold underline underline-offset-4 lg:min-h-0"
                >
                  {otherPlan === "akhir" ? "Ganti jadi bayar belakangan" : "Ganti jadi DP dulu"}
                </button>
              )}
            </form>
          )}
          {voaNext[v.status].includes("batal") && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold underline underline-offset-4">
                Batalkan order
              </summary>
              <form action={setVoaStatus.bind(null, id)} className="mt-3 flex gap-2">
                <input type="hidden" name="to" value="batal" />
                <Input name="cancelReason" aria-label="Alasan batal" placeholder="Alasan batal" />
                <SubmitButton
                  variant="danger"
                  confirm={
                    v.dpAt && v.payPlan === "dp"
                      ? "DP akan dicatat sebagai cancellation fee. Batalkan?"
                      : "Batalkan order ini?"
                  }
                >
                  Batal
                </SubmitButton>
              </form>
            </details>
          )}
        </NextStep>
      )}
      <WaMessages
        messages={messages}
        recipients={[
          { label: "customer", wa: customer.wa },
          ...(customer.waParent ? [{ label: "ortu", wa: customer.waParent }] : []),
        ]}
        lacak={lacakShareText(await lacakOrder(v.code))}
      />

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
              className="text-brand-700 underline"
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
                <div key={p.id} className="border-t border-ink/15 py-4 first-of-type:border-t-0 first-of-type:pt-0">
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
          <ul className="divide-y divide-ink/15">
            {otherFiles.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-2 py-2 text-sm"
              >
                <a
                  href={`/f/${f.shareToken}`}
                  target="_blank"
                  className="truncate text-brand-700 underline max-lg:py-2.5"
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
          <div className="grid gap-2 sm:flex">
            <select
              name="kind"
              aria-label="Jenis file"
              className="min-h-12 rounded-xl px-3 ring-1 ring-ink/30"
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

      {booking && booking.segments.length > 0 && (
        <div className="mt-9 lg:mt-12">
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
      <details className="mt-6 border-t border-ink/15 py-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-600">
          Ubah detail order
        </summary>
        <form action={updateVoa.bind(null, id)} className="mt-4 space-y-4">
          <VoaFields v={v} tiers={settings.voaTiers} noticeDays={settings.business.noticeDays} />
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
        }
        side={
          <>
      <SectionTitle>Rincian</SectionTitle>
      {paymentMismatch && (
        <p className="mb-2 text-sm font-semibold text-brand-800">
          Status layanan sudah melewati tahap pelunasan. Catatan pembayaran masih menyisakan {fmtMoney(balance.due, balance.currency)}.
        </p>
      )}
        <dl className="divide-y divide-ink/10">
          <Row label="Status">
            <Badge tone={meta.tone}>{meta.label}</Badge>
          </Row>
          <Row label="Tiba di Kairo">{fmtDateTime(v.arrivalAt, TZ_CAIRO)}</Row>
          {!hasItinerary && <Row label="Penerbangan">
            {[v.airline, v.flightNo, v.terminal].filter(Boolean).join(" · ") ||
              "-"}
          </Row>}
          {v.dpAt && <Row label={v.payPlan === "akhir" ? "Mulai diproses" : "DP masuk"}>{fmtDateTime(v.dpAt)}</Row>}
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
          <Row label="Jemput">
            {v.pickupTeam == null
              ? "Belum dipilih"
              : v.pickupTeam
                ? `Pakai tim${pickupAgent ? ` (${pickupAgent.name})` : ""}, ${fmtMoney((v.pickupFeeIdr ?? 0) + (v.pickupTransportIdr ?? 0), "IDR")}`
                : "Tanpa tim"}
          </Row>
          {v.cancelReason && <Row label="Alasan batal">{v.cancelReason}</Row>}
        </dl>
        {v.status !== "batal" && (
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer py-2 font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4">
              Ubah status Mandub
            </summary>
            <form action={setVoaMandub.bind(null, id)} className="mt-2 space-y-3">
              <Field label="Status" hint="Order yang sudah lunas ikut pindah tahap.">
                <Select name="mandubStatus" defaultValue={v.mandubStatus}>
                  {MANDUB_STATUS.map((m) => (
                    <option key={m} value={m}>
                      {mandubStatusMeta[m].label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Catatan Mandub">
                <Input name="mandubNote" defaultValue={v.mandubNote ?? ""} maxLength={500} />
              </Field>
              <SubmitButton variant="secondary">Simpan</SubmitButton>
            </form>
          </details>
        )}
        {v.status !== "batal" && (
          <details className="text-sm" open={v.pickupTeam == null && ["lunas", "dijemput"].includes(v.status)}>
            <summary className="cursor-pointer py-2 font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4">
              Jemput pakai tim?
            </summary>
            <form action={setVoaPickup.bind(null, id)} className="mt-2 space-y-3">
              <Field
                label="Yang menjemput"
                hint={`Kalau agen, fee tim masuk saldo komisinya dan dapat ${settings.agentMissions.pickupPoints} poin.`}
              >
                <Select name="pickupAgentId" defaultValue={v.pickupAgentId ?? ""}>
                  <option value="">Bukan agen / belum dipilih</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fee tim (Rp)">
                  <Input
                    name="pickupFeeIdr"
                    inputMode="numeric"
                    defaultValue={v.pickupFeeIdr ?? settings.pickup.feeIdr ?? ""}
                  />
                </Field>
                <Field label="Ongkos PP (Rp)">
                  <Input
                    name="pickupTransportIdr"
                    inputMode="numeric"
                    defaultValue={v.pickupTransportIdr ?? settings.pickup.transportIdr ?? ""}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <SubmitButton variant={v.pickupTeam ? "primary" : "secondary"} name="to" value="tim">
                  Pakai tim
                </SubmitButton>
                <SubmitButton variant={v.pickupTeam === false ? "primary" : "secondary"} name="to" value="tanpa">
                  Tanpa tim
                </SubmitButton>
              </div>
              <p className="text-xs text-ink/65">
                Kalau pakai tim, fee dan ongkosnya masuk modal order ini di laporan laba. Hanya tampil di halaman owner.
              </p>
            </form>
          </details>
        )}
        {v.status !== "batal" && (
          <details className="text-sm">
            <summary className="cursor-pointer py-2 font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4">
              Modal order ini{v.costUsdPerPax != null ? `: ${fmtMoney(v.costUsdPerPax, "USD")}/orang` : ""}
            </summary>
            <form action={setVoaCost.bind(null, id)} className="mt-2 space-y-3">
              <Field
                label="Modal per orang (US$)"
                hint={`Kosongkan untuk pakai modal bawaan di Kas${settings.voaCostUsd != null ? ` (${fmtMoney(settings.voaCostUsd, "USD")})` : ""}.`}
              >
                <Input name="costUsdPerPax" inputMode="decimal" defaultValue={v.costUsdPerPax ?? ""} />
              </Field>
              <SubmitButton variant="secondary">Simpan modal</SubmitButton>
            </form>
          </details>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer py-2 font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4">
            Partner OK to Board{partner ? `: ${partner.name}` : ""}
            {charge && partner ? `, utang ${fmtMoney(Math.abs(charge.amount), partner.currency)}` : ""}
          </summary>
          {partners.length === 0 ? (
            <p className="mt-2 text-ink/70">
              Belum ada partner VOA. Tambahkan di{" "}
              <Link href="/admin/supplier" className="font-semibold underline underline-offset-4">
                Supplier
              </Link>{" "}
              dengan jenis Partner VOA, misalnya Hassan.
            </p>
          ) : (
            <form action={setVoaPartner.bind(null, id)} className="mt-2 space-y-3">
              <Field label="Yang mengurus OK to Board">
                <Select name="partnerId" defaultValue={v.partnerId ?? ""}>
                  <option value="">Belum dipilih</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <SubmitButton variant="secondary">Simpan partner</SubmitButton>
              <p className="text-xs text-ink/65">
                Begitu order mulai diproses (DP masuk), modal order ini tercatat sebagai utang ke partner. Kalau
                order batal sebelum OK to Board terbit, utangnya ikut hilang.
              </p>
              {partner && (
                <Link
                  href={`/admin/supplier/${partner.id}`}
                  className="inline-block font-semibold text-brand-700 underline underline-offset-4"
                >
                  Lihat utang ke {partner.name}
                </Link>
              )}
            </form>
          )}
        </details>
      <a
        className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 sm:hidden"
        href={`/lacak/${v.code}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Buka halaman lacak
      </a>
      {v.notes?.trim() && (
        <details className="mt-4 border-t border-ink/15 py-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Catatan internal</summary>
          <NoteBlock text={v.notes} />
        </details>
      )}

      <PaymentsSection
        target={{ voaId: id }}
        back={back}
        customer={customer}
        label={`VOA ${v.code}`}
        defaultCurrency="USD"
        defaultKind={bill.kind}
        suggested={bill.amount}
      />

      <ProofsSection
        target={{ voaId: id }}
        back={back}
        customer={customer}
        code={v.code}
        defaultKind={bill.kind}
        currentBalance={balance}
        bill={bill}
      />

      <AdminTrackingSection
        kind="voa"
        orderId={id}
        documentationHref={finished && arrivalPhotos.length > 0 ? "#dokumentasi" : undefined}
      />

          </>
        }
      />
    </>
  );
}
