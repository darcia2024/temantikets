import Link from "next/link";
import { AgentNote } from "@/components/agent-note";
import { notFound } from "next/navigation";
import { asc, desc, eq, ne } from "drizzle-orm";
import { AdminTrackingSection } from "@/components/admin-tracking-section";
import { ItineraryCard } from "@/components/itinerary-card";
import { Flash } from "@/components/flash";
import { ChangesSection } from "./changes-section";
import { getDb, schema } from "@/db";
import { PaymentsSection } from "@/components/payments-section";
import { ProofsSection } from "@/components/proofs-section";
import { DetailColumns, NextStep } from "@/components/admin-list";
import { OrderProgress, shortSteps } from "@/components/order-progress";
import { PhotoInput } from "@/components/photo-input";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  btn,
  Card,
  Empty,
  Input,
  NoteBlock,
  PageHeader,
  Row,
  SectionTitle,
} from "@/components/ui";
import { idParam } from "@/lib/form";
import { fmtMoney } from "@/lib/money";
import { lacakOrder, ticketTrackable } from "@/lib/lacak";
import { displayWa } from "@/lib/phone";
import { ensurePayToken, orderBalance } from "@/lib/payments";
import { orderLines } from "@/lib/ledger";
import { getSettings } from "@/lib/settings";
import {
  BOOKING_STEPS,
  bookingNext,
  bookingStatusMeta,
  bookingTodo,
} from "@/lib/status";
import { fmtCountdown, fmtDate, fmtDateTime, fmtTime, routeTimeZone } from "@/lib/time";
import { appUrl, fileLabel, helpMessages, passportWarning, templates } from "@/lib/wa";
import { WaMessages } from "@/components/wa-messages";
import { invoiceText } from "@/lib/invoice-access";
import { lacakShareText } from "@/lib/lacak-preview";
import {
  deleteBooking,
  deleteFile,
  setBookingPassengers,
  setBookingStatus,
  updateBooking,
  uploadBookingFiles,
} from "../actions";
import { BookingFields } from "../booking-form";

const errors: Record<string, string> = {
  alasan: "Isi alasan batal dulu (untuk laporan).",
  hold: "Isi PNR dan time limit dulu sebelum HOLD.",
  nominal: "Nominal pembayaran tidak valid.",
};

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<"/admin/tiket/[id]">) {
  const id = idParam((await params).id);
  const sp = await searchParams;
  const db = await getDb();
  const b = await db.query.bookings.findFirst({
    where: eq(schema.bookings.id, id),
  });
  if (!b) notFound();
  const [customer, linked, allPax, fileRows, changes, suppliers] =
    await Promise.all([
      db.query.customers.findFirst({
        where: eq(schema.customers.id, b.customerId),
      }),
      db
        .select({ p: schema.passengers })
        .from(schema.bookingPassengers)
        .innerJoin(
          schema.passengers,
          eq(schema.passengers.id, schema.bookingPassengers.passengerId),
        )
        .where(eq(schema.bookingPassengers.bookingId, id)),
      db
        .select()
        .from(schema.passengers)
        .where(eq(schema.passengers.customerId, b.customerId)),
      db
        .select({
          id: schema.files.id,
          kind: schema.files.kind,
          filename: schema.files.filename,
          shareToken: schema.files.shareToken,
          size: schema.files.size,
        })
        .from(schema.files)
        .where(eq(schema.files.bookingId, id)),
      db
        .select()
        .from(schema.bookingChanges)
        .where(eq(schema.bookingChanges.bookingId, id))
        .orderBy(desc(schema.bookingChanges.createdAt)),
      db
        .select({ id: schema.suppliers.id, name: schema.suppliers.name })
        .from(schema.suppliers)
        .where(ne(schema.suppliers.kind, "partner"))
        .orderBy(asc(schema.suppliers.name)),
    ]);
  if (!customer) notFound();
  const meta = bookingStatusMeta[b.status];
  const linkedIds = new Set(linked.map((l) => l.p.id));
  const ticketLinks = fileRows
    .filter((f) => f.kind === "tiket")
    .map((f) => ({ label: fileLabel(f.filename), url: appUrl(`/f/${f.shareToken}`) }));
  const back = `/admin/tiket/${id}`;
  const tz = routeTimeZone(b.route);
  const settings = await getSettings();
  const balance = await orderBalance({ bookingId: id }, settings);
  // Same figure as Laba, Laporan and the customer page.
  const [line] = await orderLines(settings, { bookingId: id });
  const margin = line?.marginIdr ?? null;
  const marginNote = line
    ? [
        line.commissionIdr ? `komisi agen ${fmtMoney(line.commissionIdr, "IDR")}` : null,
        line.discountIdr && b.status !== "batal" ? `potongan poin ${fmtMoney(line.discountIdr, "IDR")}` : null,
      ].filter(Boolean)
    : [];
  const payToken = await ensurePayToken({ bookingId: id });
  const invoiceUrl = invoiceText(
    appUrl(`/invoice/${payToken}`),
    settings.invoicePassword,
  );
  // Ready messages, the one that fits this stage first.
  const wa = {
    penawaran: { label: "Penawaran", text: templates.penawaran(customer.name, b) },
    tagihan: { label: "Tagihan", text: templates.tagihan(customer.name, b, invoiceUrl) },
    dibayar: { label: "Pembayaran diterima", text: templates.dibayar(customer.name, b, invoiceUrl) },
    tiket: { label: "E-ticket", text: templates.tiket(customer.name, b, ticketLinks) },
    reminder: { label: "Reminder H-1", text: templates.reminder(customer.name, b) },
    selesai: { label: "Terima kasih", text: templates.selesai(customer.name, b.code) },
  };
  const forStage = {
    penawaran: [wa.penawaran],
    hold: [wa.tagihan, wa.penawaran],
    dibayar: [wa.dibayar],
    issued: [wa.tiket, wa.reminder],
    perubahan: [wa.tiket],
    berangkat: [wa.reminder],
    selesai: [wa.selesai],
    batal: [],
  }[b.status];
  const messages = [
    ...forStage,
    ...helpMessages(
      customer.name,
      { code: b.code, status: b.status, what: `tiket ${b.route}` },
      balance.due,
      appUrl(`/bayar/${payToken}`),
    ),
  ];
  const recipients = [
    { label: "customer", wa: customer.wa },
    ...(customer.waParent ? [{ label: "ortu", wa: customer.waParent }] : []),
  ];

  return (
    <>
      <PageHeader
        title={customer.name}
        back="/admin/tiket"
        note={
          <>
            <span className="tabular-nums">{b.code}</span>,{" "}
            <Link href={`/admin/customer/${customer.id}`} className="tap underline underline-offset-4">
              {displayWa(customer.wa)}
            </Link>
            <AgentNote referredById={customer.referredById} />
          </>
        }
        stats={[
          {
            label: "Rute",
            value: b.route.replace("-", " → "),
            note: [b.airline, b.tripType === "return" ? "pulang pergi" : "sekali jalan"].filter(Boolean).join(", "),
          },
          {
            label: "Berangkat",
            value: b.departAt ? fmtDate(b.departAt, tz) : "Belum diisi",
            note: b.departAt ? `jam ${fmtTime(b.departAt, tz)}, PNR ${b.pnr ?? "belum ada"}` : undefined,
          },
          {
            label: "Harga jual",
            value: fmtMoney(b.sellPrice, b.currency),
            note: `${fmtMoney(balance.paid, balance.currency)} sudah masuk`,
          },
          {
            label: "Sisa tagihan",
            value: balance.due === 0 ? "Lunas" : fmtMoney(balance.due, balance.currency),
          },
        ]}
        action={
          <a href={`/lacak/${b.code}`} target="_blank" rel="noopener noreferrer" className={btn.primary}>
            Halaman lacak
          </a>
        }
      >
        {b.status !== "batal" && b.status !== "penawaran" && (
          <OrderProgress
            steps={shortSteps(BOOKING_STEPS.slice(1))}
            current={b.status === "perubahan" ? "issued" : b.status}
            finished={b.status === "selesai"}
            onDark
            className="mt-6"
          />
        )}
      </PageHeader>
      <Flash sp={sp} legacy={errors} />
      <DetailColumns
        main={
          <>
      {bookingNext[b.status].length > 0 && (
        <NextStep
          title={b.status === "batal" ? "Booking ini dibatalkan" : "Langkah berikutnya"}
          hint={b.status === "batal" ? "Bisa dibuka lagi" : bookingTodo[b.status]}
        >
          {b.status === "hold" && b.timeLimitAt && (
            <p className="font-semibold">
              Batas bayar {fmtDateTime(b.timeLimitAt)}, {fmtCountdown(b.timeLimitAt)}.
            </p>
          )}
          <form action={setBookingStatus.bind(null, id)} className="flex flex-wrap gap-2 empty:hidden">
            {bookingNext[b.status]
              .filter((s) => s !== "batal")
              .map((s, i) => (
                <SubmitButton
                  key={s}
                  name="to"
                  value={s}
                  variant={i ? "secondary" : "primary"}
                >
                  Tandai {bookingStatusMeta[s].label}
                </SubmitButton>
              ))}
          </form>
          {bookingNext[b.status].includes("batal") && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold underline underline-offset-4">
                Batalkan booking
              </summary>
              <form action={setBookingStatus.bind(null, id)} className="mt-3 flex gap-2">
                <input type="hidden" name="to" value="batal" />
                <Input name="cancelReason" aria-label="Alasan batal" placeholder="Alasan batal" />
                <SubmitButton variant="danger" confirm="Batalkan booking ini?">
                  Batal
                </SubmitButton>
              </form>
            </details>
          )}
        </NextStep>
      )}
      <WaMessages messages={messages} recipients={recipients} lacak={lacakShareText(await lacakOrder(b.code))} />

      {b.segments.length > 0 && (
        <div className="mt-9 lg:mt-12">
          <ItineraryCard
            code={b.code}
            segments={b.segments}
            pnr={b.pnr}
            ticketNumbers={b.ticketNumbers}
            baggage={b.baggage}
            passengers={linked.map((l) => l.p.fullName)}
          />
        </div>
      )}

      <SectionTitle>Penumpang</SectionTitle>
      <Card>
        {allPax.length === 0 ? (
          <p className="text-sm text-gray-500">
            Belum ada penumpang tersimpan untuk customer ini.{" "}
            <Link
              href={`/admin/customer/${customer.id}`}
              className="text-brand-700 underline"
            >
              Tambah
            </Link>
          </p>
        ) : (
          <form
            action={setBookingPassengers.bind(null, id)}
            className="space-y-2"
          >
            {allPax.map((p) => {
              const warn = passportWarning(p.passportExpiry, b.departAt);
              return (
                <label key={p.id} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="passengerIds"
                    value={p.id}
                    defaultChecked={linkedIds.has(p.id)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>
                    {p.fullName}{" "}
                    <span className="text-gray-400">{p.passportNo}</span>
                    {warn && (
                      <span className="block text-xs font-medium text-red-700">
                        {warn}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
            <SubmitButton variant="secondary">Simpan penumpang</SubmitButton>
          </form>
        )}
      </Card>

      <SectionTitle>File tiket & bukti</SectionTitle>
      <Card className="space-y-3">
        {ticketLinks.length === 0 &&
          (b.status === "issued" || b.status === "dibayar") && (
            <Empty>Upload PDF e-ticket supaya bisa dikirim ke customer.</Empty>
          )}
        {fileRows.length === 0 ? (
          <p className="text-sm text-gray-500">Belum ada file.</p>
        ) : (
          <ul className="divide-y divide-ink/15">
            {fileRows.map((f) => (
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
                  <Badge tone={f.kind === "tiket" ? "green" : "gray"}>
                    {f.kind}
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
        <form action={uploadBookingFiles.bind(null, id)} className="space-y-2">
          <div className="grid gap-2 sm:flex">
            <select
              name="kind"
              aria-label="Jenis file"
              className="min-h-12 rounded-xl px-3 ring-1 ring-ink/30"
            >
              <option value="tiket">E-ticket</option>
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

      <ChangesSection
        booking={b}
        changes={changes}
        hasSupplier={!!b.supplierId}
      />

      <details className="mt-6 border-t border-ink/15 py-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-600">
          Ubah detail booking
        </summary>
        <form action={updateBooking.bind(null, id)} className="mt-4 space-y-4">
          <BookingFields b={b} suppliers={suppliers} />
        </form>
        {(b.status === "penawaran" || b.status === "batal") && (
          <form
            action={deleteBooking.bind(null, id)}
            className="mt-4 border-t border-gray-100 pt-4"
          >
            <SubmitButton
              variant="danger"
              confirm={`Hapus booking ${b.code} permanen?`}
            >
              Hapus booking
            </SubmitButton>
            <p className="mt-1 text-xs text-gray-500">
              Hanya untuk penawaran yang tidak jadi, tanpa pembayaran.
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
          <Row label="Supplier">
            {b.supplierId ? (
              <Link
                href={`/admin/supplier/${b.supplierId}`}
                className="underline underline-offset-2"
              >
                {b.supplier}
              </Link>
            ) : (
              (b.supplier ?? "-")
            )}
          </Row>
          <Row label="Harga modal">{fmtMoney(b.costPrice, b.currency)}</Row>
          <Row label={b.status === "batal" ? "Sisa untung (batal)" : "Margin"}>
            {margin != null ? (
              <>
                {margin < 0 ? "Rugi " : ""}
                {fmtMoney(Math.abs(margin), "IDR")}
                {marginNote.length > 0 && (
                  <span className="block text-xs font-normal text-ink/65">sudah dikurangi {marginNote.join(" dan ")}</span>
                )}
              </>
            ) : (
              "-"
            )}
          </Row>
          {b.ticketNumbers && <Row label="No. tiket">{b.ticketNumbers}</Row>}
          {b.cancelReason && <Row label="Alasan batal">{b.cancelReason}</Row>}
        </dl>
      {ticketTrackable(b.status) && (
        <a
          href={`/lacak/${b.code}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block py-3 text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 lg:hidden"
        >
          Buka halaman lacak
        </a>
      )}
      {b.notes && <NoteBlock text={b.notes} />}
      {b.status !== "penawaran" && (
        <ProofsSection
          target={{ bookingId: id }}
          back={back}
          customer={customer}
          code={b.code}
          defaultKind="penuh"
        />
      )}

      <PaymentsSection
        target={{ bookingId: id }}
        back={back}
        customer={customer}
        label={`tiket ${b.code}`}
        defaultCurrency={b.currency}
        defaultKind="penuh"
        suggested={b.sellPrice}
      />

      <AdminTrackingSection kind="tiket" orderId={id} />

          </>
        }
      />
    </>
  );
}
