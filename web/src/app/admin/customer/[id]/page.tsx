import Link from "next/link";
import { AgentNote } from "@/components/agent-note";
import { notFound } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  Badge,
  btn,
  Card,
  Empty,
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Textarea,
  WaButton,
} from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { idParam } from "@/lib/form";
import { displayWa } from "@/lib/phone";
import { fmtDate } from "@/lib/time";
import {
  DateBlock,
  DetailColumns,
  MiniSteps,
  moneyNote,
  OrderRow,
  RowGroup,
} from "@/components/admin-list";
import { KIND_LABEL, statusMeta } from "@/components/order-table";
import { orderHref, orderLines, totals } from "@/lib/ledger";
import { BOOKING_STEPS, STUDENT_VISA_STEPS, VOA_PUBLIC_STEPS } from "@/lib/status";
import { fmtMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { passportWarning, waLink } from "@/lib/wa";
import { ensureReferralCode } from "@/lib/member";
import { pointBalance, pointHistory, pointKindLabel, pointNote } from "@/lib/points";
import { memberCard } from "@/lib/card";
import { CARD_SLOTS } from "@/lib/member-card";
import {
  addPassenger,
  adjustPoints,
  deleteCustomer,
  deletePassenger,
  giveCardPrize,
  revokeLogins,
  undoCardPrize,
  sendLoginLink,
  setReferrer,
  updateCustomer,
  updatePassenger,
} from "../actions";
import { Flash } from "@/components/flash";
import { PassengerFields } from "../passenger-fields";

const idrSigned = (n: number) => (n < 0 ? `−${fmtMoney(-n, "IDR")}` : fmtMoney(n, "IDR"));

export default async function CustomerPage({
  params,
  searchParams,
}: PageProps<"/admin/customer/[id]">) {
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = idParam(raw);
  const db = await getDb();
  const c = await db.query.customers.findFirst({
    where: eq(schema.customers.id, id),
  });
  if (!c) notFound();
  const settings = await getSettings();
  const lines = await orderLines(settings, { customerId: id });
  const sum = totals(lines);
  const paidIdr = lines.filter((l) => l.status !== "batal").reduce((n, l) => n + l.paidIdr, 0);
  const [pax, points, pointRows, referrer, referred, refCode, card] =
    await Promise.all([
      db
        .select()
        .from(schema.passengers)
        .where(eq(schema.passengers.customerId, id)),
      pointBalance(id),
      pointHistory(id, 5),
      c.referredById
        ? db.query.customers.findFirst({
            where: eq(schema.customers.id, c.referredById),
          })
        : null,
      db
        .select({ id: schema.customers.id, name: schema.customers.name })
        .from(schema.customers)
        .where(eq(schema.customers.referredById, id)),
      ensureReferralCode(c),
      memberCard(id, settings.cardRewards),
    ]);
  const passportFiles = pax.length
    ? await db
        .select({
          passengerId: schema.files.passengerId,
          shareToken: schema.files.shareToken,
          filename: schema.files.filename,
        })
        .from(schema.files)
        .where(
          inArray(
            schema.files.passengerId,
            pax.map((p) => p.id),
          ),
        )
    : [];

  const STEPS = { tiket: BOOKING_STEPS, voa: VOA_PUBLIC_STEPS, student: STUDENT_VISA_STEPS };

  return (
    <>
      <PageHeader
        title={c.name}
        back="/admin/customer"
        note={
          <>
            <span className="tabular-nums">{displayWa(c.wa)}</span>
            {c.waParent && `, orang tua ${displayWa(c.waParent)}`}
            {c.agentStatus === "aktif" && ", agen aktif"}
            <AgentNote referredById={c.referredById} />
          </>
        }
        stats={[
          { label: "Total order", value: fmtMoney(sum.salesIdr, "IDR"), note: `${sum.orders} order` },
          { label: "Sudah dibayar", value: fmtMoney(paidIdr, "IDR") },
          { label: "Belum dibayar", value: fmtMoney(sum.owedIdr, "IDR"), note: `${sum.owedOrders} order` },
          {
            label: "Keuntungan",
            value: idrSigned(sum.marginIdr),
            note: sum.missingCost
              ? `${sum.missingCost} order belum ada modal`
              : `dari ${lines.filter((l) => l.marginIdr != null).length} order`,
          },
          { label: "Poin", value: points.toLocaleString("id-ID"), note: `setara ${fmtMoney(points * settings.points.pointValueIdr, "IDR")}` },
        ]}
      />
      <Flash sp={sp} />
      <DetailColumns
        main={
          <>
      <div className="mb-8 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <WaButton href={waLink(c.wa, `Assalamualaikum ${c.name}, `)}>
            Chat
          </WaButton>
          <Link
            href={`/admin/tiket/baru?customer=${c.id}`}
            className={btn.secondary}
          >
            + Booking tiket
          </Link>
          <Link
            href={`/admin/voa/baru?customer=${c.id}`}
            className={btn.secondary}
          >
            + Order VOA
          </Link>
          <Link
            href={`/admin/visa-student/baru?customer=${c.id}`}
            className={btn.secondary}
          >
            + Visa student
          </Link>
      </div>
      {lines.length === 0 ? (
        <>
          <h2 className="text-lg font-bold">Order</h2>
          <Empty>Belum pernah order. Catat order pertamanya dari tombol di atas.</Empty>
        </>
      ) : (
        <RowGroup title="Order" count={lines.length}>
          {lines.map((l) => (
            <OrderRow
              key={`${l.kind}${l.id}`}
              href={orderHref(l)}
              lead={<DateBlock date={l.createdAt} />}
              title={`${KIND_LABEL[l.kind]}, ${l.detail}`}
              sub={
                <span className="tabular-nums">
                  <span className="block">{l.code}</span>
                  {l.marginIdr != null ? (
                    <span className="block font-semibold text-ink">
                      {l.marginIdr < 0 ? "Rugi" : "Untung"} {fmtMoney(Math.abs(l.marginIdr), "IDR")}
                    </span>
                  ) : (
                    l.sale && <span className="block">Modal belum diisi</span>
                  )}
                </span>
              }
              progress={
                <MiniSteps steps={STEPS[l.kind]} current={l.status} label={statusMeta(l).label} />
              }
              money={fmtMoney(l.total, l.currency)}
              note={moneyNote(l)}
            />
          ))}
        </RowGroup>
      )}
      <SectionTitle>Penumpang tersimpan</SectionTitle>
      {pax.length === 0 ? (
        <Empty>
          Belum ada data paspor. Tambahkan di bawah supaya tidak perlu ketik
          ulang.
        </Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0">
          {pax.map((p) => {
            const warn = passportWarning(p.passportExpiry, null);
            return (
              <details key={p.id} className="group px-4 py-3">
                <summary className="cursor-pointer list-none">
                  <p className="flex items-center justify-between font-medium">
                    <span>
                      {p.fullName}{" "}
                      {p.isStudent && <Badge tone="blue">Pelajar</Badge>}
                    </span>
                    <span className="text-xs font-semibold text-brand-700 group-open:hidden">
                      Ubah
                    </span>
                  </p>
                  <p className="text-sm text-gray-500">
                    Paspor {p.passportNo ?? "-"} · berlaku s/d{" "}
                    {fmtDate(p.passportExpiry)}
                  </p>
                  {warn && (
                    <p className="mt-1 text-xs font-medium text-red-700">
                      {warn}
                    </p>
                  )}
                  {passportFiles
                    .filter((f) => f.passengerId === p.id)
                    .map((f) => (
                      <a
                        key={f.shareToken}
                        href={`/f/${f.shareToken}`}
                        target="_blank"
                        className="mr-2 text-xs text-brand-700 underline"
                      >
                        Foto paspor: {f.filename}
                      </a>
                    ))}
                </summary>
                <form
                  action={updatePassenger.bind(null, p.id)}
                  className="mt-3 space-y-3"
                >
                  <PassengerFields p={p} />
                  <div className="flex gap-2">
                    <SubmitButton>Simpan</SubmitButton>
                    <SubmitButton
                      variant="danger"
                      formAction={deletePassenger.bind(null, p.id)}
                      confirm={`Hapus ${p.fullName}?`}
                    >
                      Hapus
                    </SubmitButton>
                  </div>
                </form>
              </details>
            );
          })}
        </Card>
      )}
      <details className="mt-3 border-t border-ink/15 py-4">
        <summary className="cursor-pointer text-sm font-semibold text-brand-600">
          + Tambah penumpang
        </summary>
        <form action={addPassenger.bind(null, c.id)} className="mt-4 space-y-3">
          <PassengerFields />
          <SubmitButton>Simpan penumpang</SubmitButton>
        </form>
      </details>

      <details className="mt-6 border-t border-ink/15 py-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-600">
          Ubah data customer
        </summary>
        <form
          action={updateCustomer.bind(null, c.id)}
          className="mt-4 space-y-3"
        >
          <Field label="Nama">
            <Input name="name" defaultValue={c.name} required />
          </Field>
          <Field label="Nomor WhatsApp">
            <Input name="wa" defaultValue={c.wa} type="tel" required />
          </Field>
          <Field label="WA orang tua">
            <Input name="waParent" defaultValue={c.waParent ?? ""} type="tel" />
          </Field>
          <Field label="Rekening pencairan komisi" hint="Kalau customer ini agen. Bank, nomor rekening, atas nama.">
            <Input name="agentBank" defaultValue={c.agentBank ?? ""} maxLength={200} />
          </Field>
          <Field label="Catatan">
            <Textarea name="notes" defaultValue={c.notes ?? ""} />
          </Field>
          <div className="flex gap-2">
            <SubmitButton>Simpan perubahan</SubmitButton>
            <SubmitButton
              variant="danger"
              formAction={deleteCustomer.bind(null, c.id)}
              confirm={`Hapus ${c.name} beserta data paspornya? Hanya bisa kalau belum punya order.`}
            >
              Hapus customer
            </SubmitButton>
          </div>
        </form>
      </details>
          </>
        }
        side={
          <>
      {c.notes && (
        <div className="mb-8">
          <h2 className="text-lg font-bold lg:text-xl">Catatan</h2>
          <p className="mt-2 whitespace-pre-line wrap-anywhere text-sm text-ink/80">{c.notes}</p>
        </div>
      )}
      <SectionTitle>Poin & ajak teman</SectionTitle>
      <Card className="space-y-3 text-sm">
        <div className="flex items-baseline justify-between">
          <span className="text-gray-600">Saldo poin</span>
          <span className="text-xl font-bold text-brand-700">
            {points.toLocaleString("id-ID")}
          </span>
        </div>
        {pointRows.length > 0 && (
          <ul className="divide-y divide-ink/15 text-xs">
            {pointRows.map((r) => (
              <li key={r.id} className="flex justify-between py-1.5">
                <span>
                  {pointKindLabel[r.kind] ?? r.kind}{" "}
                  {r.note && <span className="text-gray-500">· {pointNote(r.note)}</span>}
                </span>
                <span
                  className={r.points > 0 ? "text-emerald-700" : "text-red-700"}
                >
                  {r.points > 0 ? "+" : ""}
                  {r.points}
                </span>
              </li>
            ))}
          </ul>
        )}
        <form
          action={adjustPoints.bind(null, c.id)}
          className="grid grid-cols-2 items-end gap-2"
        >
          <select
            name="kind"
            className="rounded-xl px-2 py-2.5 ring-1 ring-ink/30"
            defaultValue="tukar"
          >
            <option value="tukar">Tukar</option>
            <option value="koreksi">Koreksi ±</option>
          </select>
          <Input name="points" aria-label="Jumlah poin" inputMode="numeric" placeholder="50" required />
          <Input name="note" aria-label="Catatan" placeholder="Catatan, mis. potongan TT-..." className="col-span-2" />
          {lines.some((l) => l.dueIdr) && (
            <label className="col-span-2 block text-xs text-ink/65">
              Saat tukar, potong tagihan order
              <select name="order" className="mt-1 block w-full rounded-xl bg-white px-3 py-2.5 text-sm text-ink ring-1 ring-ink/30" defaultValue="">
                <option value="">Tidak memotong order (hadiah di luar tagihan)</option>
                {lines.filter((l) => l.dueIdr).map((l) => (
                  <option key={`${l.kind}:${l.id}`} value={`${l.kind}:${l.id}`}>
                    {l.code}, sisa {fmtMoney(l.due, l.currency)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SubmitButton variant="secondary" className="max-lg:col-span-full lg:justify-self-start">Catat poin</SubmitButton>
        </form>
        <div className="border-t border-gray-100 pt-3">
          <p>
            Kode ajakan:{" "}
            <span className="font-mono font-semibold">{refCode}</span>
            {referred.length > 0 && (
              <span className="text-gray-500">
                {" "}
                · mengajak {referred.map((r) => r.name).join(", ")}
              </span>
            )}
          </p>
          <form
            action={setReferrer.bind(null, c.id)}
            className="mt-2 flex gap-2"
          >
            <Input
              name="code"
              defaultValue={referrer?.referralCode ?? ""}
              placeholder="Kode pengajak"
              className="uppercase"
            />
            <SubmitButton variant="secondary">Simpan</SubmitButton>
          </form>
          <p className="mt-1 text-xs text-gray-500">
            {referrer
              ? `Diajak oleh ${referrer.name}${referrer.agentStatus === "aktif" ? " (agen)" : ""}.`
              : "Belum ada pengajak."}{" "}
            {referrer?.agentStatus === "aktif"
              ? "Agen dapat komisi dari setiap order customer ini (tiket saat Issued, VOA saat Lunas)."
              : "Pengajak dapat bonus poin saat order pertama customer ini jadi. Kalau pengajaknya agen aktif, yang masuk komisi tiap order."}
          </p>
        </div>
      </Card>

      <SectionTitle>Kartu member</SectionTitle>
      <Card className="space-y-3 text-sm">
        <p>
          <span className="font-semibold">
            Kartu ke-{card.card}, {card.inCard} dari {CARD_SLOTS} cap
          </span>
          {card.card > 1 && <span className="text-ink/70"> · {card.total} cap sejak awal</span>}
        </p>
        {card.prizes.length === 0 ? (
          <p className="text-ink/70">Belum ada hadiah. Atur di Pengaturan, Rekening.</p>
        ) : (
          <ul className="divide-y divide-ink/15">
            {card.prizes.map((p) => (
              <li key={`${p.card}-${p.stamps}`} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block font-medium">{p.prize}</span>
                  <span className="block text-xs text-ink/70">
                    Kartu ke-{p.card}, {p.stamps} cap
                    {p.claim && `, dikasih ${fmtDate(p.claim.givenOn)}`}
                  </span>
                </span>
                {p.claim ? (
                  <form action={undoCardPrize.bind(null, c.id, p.claim.id)} className="shrink-0">
                    <SubmitButton variant="danger" confirm={`Batalkan catatan ${p.prize} untuk ${c.name}?`}>
                      Batalkan
                    </SubmitButton>
                  </form>
                ) : p.reached ? (
                  <form action={giveCardPrize.bind(null, c.id, p.card, p.stamps)} className="shrink-0">
                    <SubmitButton variant="secondary">Sudah dikasih</SubmitButton>
                  </form>
                ) : (
                  <span className="shrink-0 text-ink/70">{p.left} cap lagi</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-ink/65">
          Tekan &ldquo;Sudah dikasih&rdquo; setelah voucher diserahkan. Customer melihatnya sebagai &ldquo;Sudah diterima&rdquo;.
        </p>
      </Card>

      <SectionTitle>Akun member</SectionTitle>
      <Card className="space-y-3 text-sm">
        <p className="text-gray-600">
          Pertama kali, customer masuk lewat link sekali pakai dari WA (berlaku 7 hari) dan membuat PIN 6 angka.
          Berikutnya masuk pakai nomor WA <span className="font-semibold text-ink">+{c.wa}</span> dan PIN itu.
        </p>
        <p className="font-semibold">
          {c.pinHash
            ? c.pinLockedUntil && c.pinLockedUntil > new Date()
              ? "PIN dikunci sementara karena salah 5 kali."
              : "PIN sudah dibuat."
            : "Belum membuat PIN."}
        </p>
        <div className="flex flex-wrap gap-2">
          <form action={sendLoginLink.bind(null, c.id)}>
            <SubmitButton variant="wa">Kirim link login via WA</SubmitButton>
          </form>
          <form action={revokeLogins.bind(null, c.id)}>
            <SubmitButton
              variant="danger"
              confirm="Keluarkan customer ini dari semua HP dan hapus PIN-nya?"
            >
              Cabut akses
            </SubmitButton>
          </form>
        </div>
      </Card>

          </>
        }
      />
    </>
  );
}
