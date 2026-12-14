import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PublicFlash } from "@/components/public-flash";
import { Check, Panel, SectionHeading } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { Badge, btn, Empty, Input } from "@/components/ui";
import { requireMember } from "@/lib/member";
import { fmtMoney } from "@/lib/money";
import { ensurePayToken, orderBalance } from "@/lib/payments";
import { pointBalance } from "@/lib/points";
import { getSettings } from "@/lib/settings";
import { bookingStatusMeta, voaStatusMeta } from "@/lib/status";
import { fmtDateTime, fmtDepart, TZ_CAIRO } from "@/lib/time";
import { orderUpdates, type OrderUpdateView } from "@/lib/tracking";
import { appUrl } from "@/lib/wa";
import { OrderTimeline } from "@/components/order-timeline";
import { uploadVoaDocs } from "./actions";

export const metadata = { title: "Akun saya" };

const DONE_BOOKING = ["selesai", "batal"];
const DONE_VOA = ["selesai", "batal"];

type FileRow = {
  kind: string;
  filename: string;
  shareToken: string;
  bookingId: number | null;
  voaId: number | null;
};

function Files({ files, label }: { files: FileRow[]; label: string }) {
  if (files.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-sm font-medium text-ink/65">{label}</p>
      <ul className="mt-1 space-y-1">
        {files.map((f) => (
          <li key={f.shareToken}>
            <a
              href={`/f/${f.shareToken}`}
              target="_blank"
              className="text-sm font-medium text-brand-600 underline"
            >
              {f.filename}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PayLinks({
  token,
  due,
  currency,
  parentWa,
}: {
  token: string;
  due: number | null;
  currency: "IDR" | "USD" | "EGP";
  parentWa: string | null;
}) {
  const url = appUrl(`/bayar/${token}`);
  const msg = `Assalamualaikum, ini link pembayaran Temantiket (sisa ${fmtMoney(due, currency)}): ${url}`;
  // wa.me without a number lets the customer pick a contact (e.g. a parent).
  const share = `https://wa.me/${parentWa ?? ""}?text=${encodeURIComponent(msg)}`;
  return (
    <div className="mt-2 grid gap-2 sm:mt-3 sm:flex sm:flex-wrap">
      <Link href={`/bayar/${token}`} className={`${btn.primary}`}>
        Bayar / kirim bukti
      </Link>
      <a
        href={share}
        target="_blank"
        rel="noopener noreferrer"
        className={`${btn.secondary}`}
      >
        Kirim link ke orang tua
      </a>
    </div>
  );
}

/** Latest 3 public tracking notes on an order card. */
function News({ items }: { items: OrderUpdateView[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3 rounded-2xl bg-canvas p-3 sm:mt-4 sm:p-4">
      <p className="mb-2 text-sm font-medium text-ink/65 sm:mb-3">Kabar terbaru</p>
      <OrderTimeline updates={items.slice(0, 3)} />
    </div>
  );
}

export default async function AkunPage({ searchParams }: PageProps<"/akun">) {
  const me = await requireMember();
  const sp = await searchParams;
  const db = await getDb();
  const settings = await getSettings();
  const [bookings, voas, points] = await Promise.all([
    db
      .select()
      .from(schema.bookings)
      .where(eq(schema.bookings.customerId, me.id))
      .orderBy(desc(schema.bookings.createdAt)),
    db
      .select()
      .from(schema.voaOrders)
      .where(eq(schema.voaOrders.customerId, me.id))
      .orderBy(desc(schema.voaOrders.createdAt)),
    pointBalance(me.id),
  ]);
  const bookingIds = bookings.map((b) => b.id);
  const voaIds = voas.map((v) => v.id);
  const fileCols = {
    kind: schema.files.kind,
    filename: schema.files.filename,
    shareToken: schema.files.shareToken,
    bookingId: schema.files.bookingId,
    voaId: schema.files.voaId,
  };
  const [bookingFiles, voaFiles] = await Promise.all([
    bookingIds.length
      ? db
          .select(fileCols)
          .from(schema.files)
          .where(inArray(schema.files.bookingId, bookingIds))
      : [],
    voaIds.length
      ? db
          .select(fileCols)
          .from(schema.files)
          .where(inArray(schema.files.voaId, voaIds))
      : [],
  ]);

  const activeBookings = bookings.filter(
    (b) => !DONE_BOOKING.includes(b.status) && b.status !== "penawaran",
  );
  const activeVoas = voas.filter((v) => !DONE_VOA.includes(v.status));
  const history = [
    ...bookings
      .filter((b) => DONE_BOOKING.includes(b.status))
      .map((b) => ({
        key: `b${b.id}`,
        code: b.code,
        title: `${b.route} · ${b.airline ?? "-"}`,
        label: bookingStatusMeta[b.status].label,
      })),
    ...voas
      .filter((v) => DONE_VOA.includes(v.status))
      .map((v) => ({
        key: `v${v.id}`,
        code: v.code,
        title: `VOA · ${v.pax} orang`,
        label: voaStatusMeta[v.status].label,
      })),
  ];

  // Pay links are created on first view of an unpaid order.
  const bookingPay = await Promise.all(
    activeBookings.map(async (b) => {
      const bal = await orderBalance({ bookingId: b.id }, settings);
      const unpaid =
        ["hold", "dibayar"].includes(b.status) &&
        bal.due != null &&
        bal.due > 0;
      return {
        bal,
        token: unpaid ? await ensurePayToken({ bookingId: b.id }) : null,
      };
    }),
  );
  const voaPay = await Promise.all(
    activeVoas.map(async (v) => {
      const bal = await orderBalance({ voaId: v.id }, settings);
      const unpaid =
        ["dokumen", "dp", "otb_terbit"].includes(v.status) &&
        bal.due != null &&
        bal.due > 0;
      return {
        bal,
        token: unpaid ? await ensurePayToken({ voaId: v.id }) : null,
      };
    }),
  );

  // Latest tracking notes from Temantiket or the customer's agent (public ones only).
  const [bookingNews, voaNews] = await Promise.all([
    Promise.all(
      activeBookings.map((b) =>
        orderUpdates("tiket", b.id, { publicOnly: true }),
      ),
    ),
    Promise.all(
      activeVoas.map((v) => orderUpdates("voa", v.id, { publicOnly: true })),
    ),
  ]);
  return (
    <>
      <PublicFlash sp={sp} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { l: "Tiket aktif", v: activeBookings.length, href: "#tiket" },
          { l: "VOA aktif", v: activeVoas.length, href: "#voa" },
          { l: "Poin", v: points.toLocaleString("id-ID"), href: "/akun/poin" },
        ].map((s) => (
          <Link
            key={s.l}
            href={s.href}
            className="rounded-2xl bg-white px-3.5 py-2.5 transition-colors hover:bg-brand-100 sm:rounded-3xl sm:p-5"
          >
            <p className="text-xs text-ink/65">{s.l}</p>
            <p className="text-xl font-bold tracking-[-0.022em] sm:mt-1 sm:text-3xl">
              {s.v}
            </p>
          </Link>
        ))}
      </div>

      <div id="tiket" className="scroll-mt-4" />
      <SectionHeading>Tiket pesawat</SectionHeading>
      {activeBookings.length === 0 ? (
        <Empty>
          Belum ada tiket aktif.{" "}
          <Link
            href="/request"
            className="font-semibold text-brand-600 underline"
          >
            Request tiket
          </Link>
        </Empty>
      ) : (
        <div className="space-y-2 sm:space-y-3">
          {activeBookings.map((b, i) => {
            const { bal, token } = bookingPay[i];
            const tickets = bookingFiles.filter(
              (f) => f.bookingId === b.id && f.kind === "tiket",
            );
            return (
              <Panel key={b.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold leading-tight sm:text-lg">
                      {b.route.replace("-", " → ")} · {b.airline ?? "-"}
                    </p>
                    <p className="text-sm text-ink/75">
                      {b.code} · {fmtDepart(b)}
                    </p>
                  </div>
                  <Badge tone={bookingStatusMeta[b.status].tone}>
                    {bookingStatusMeta[b.status].label}
                  </Badge>
                </div>
                {b.pnr && (
                  <p className="mt-2 text-sm">
                    Kode booking (PNR):{" "}
                    <span className="tabular-nums font-semibold">{b.pnr}</span>
                  </p>
                )}
                {b.status === "hold" && b.timeLimitAt && (
                  <p className="mt-1 text-sm font-medium text-amber-800">
                    Bayar sebelum {fmtDateTime(b.timeLimitAt)}
                  </p>
                )}
                {bal.total != null && (
                  <p className="mt-1 text-sm text-ink/80">
                    Total {fmtMoney(bal.total, bal.currency)} ·{" "}
                    {bal.due === 0
                      ? "Lunas"
                      : `sisa ${fmtMoney(bal.due, bal.currency)}`}
                  </p>
                )}
                <Files files={tickets} label="E-ticket" />
                <News items={bookingNews[i]} />
                <Link
                  href={`/akun/tiket/${b.id}`}
                  className={`${btn.secondary} mt-3 w-full sm:mt-4 sm:w-auto`}
                >
                  Lihat itinerary lengkap →
                </Link>
                {token && (
                  <PayLinks
                    token={token}
                    due={bal.due}
                    currency={bal.currency}
                    parentWa={me.waParent}
                  />
                )}
              </Panel>
            );
          })}
        </div>
      )}

      <div id="voa" className="scroll-mt-4" />
      <SectionHeading>Visa Munakhabat Mesir</SectionHeading>
      {activeVoas.length === 0 ? (
        <Empty>Belum ada order VOA aktif.</Empty>
      ) : (
        <div className="space-y-2 sm:space-y-3">
          {activeVoas.map((v, i) => {
            const { bal, token } = voaPay[i];
            const mine = voaFiles.filter((f) => f.voaId === v.id);
            const otb = mine.filter((f) => f.kind === "otb");
            const sent = mine.filter(
              (f) => f.kind === "dokumen" || f.kind === "boarding",
            );
            return (
              <Panel key={v.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold leading-tight sm:text-lg">{v.code}</p>
                    <p className="text-sm text-ink/75">
                      {v.pax} orang
                      {v.arrivalAt
                        ? ` · tiba ${fmtDateTime(v.arrivalAt, TZ_CAIRO)} (Kairo)`
                        : ""}
                    </p>
                  </div>
                  <Badge tone={voaStatusMeta[v.status].tone}>
                    {voaStatusMeta[v.status].public}
                  </Badge>
                </div>
                <ul className="mt-3 grid gap-1.5 text-sm sm:mt-4 sm:grid-cols-2 sm:gap-2">
                  {[
                    { ok: v.docsPassport, t: "Paspor diterima" },
                    {
                      ok: v.docsTicket,
                      t: "Tiket masuk & keluar Mesir diterima",
                    },
                  ].map((d) => (
                    <li
                      key={d.t}
                      className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 sm:p-2.5 ${d.ok ? "bg-emerald-50 text-emerald-800" : "bg-canvas text-ink/65"}`}
                    >
                      <span
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${d.ok ? "bg-emerald-500 text-white" : "ring-1 ring-ink/20"}`}
                      >
                        {d.ok && <Check size={10} />}
                      </span>
                      {d.t}
                    </li>
                  ))}
                </ul>
                {bal.total != null && (
                  <p className="mt-2 text-sm text-ink/80">
                    Total {fmtMoney(bal.total, "USD")} ·{" "}
                    {bal.due === 0
                      ? "Lunas"
                      : `sisa ${fmtMoney(bal.due, "USD")}`}
                  </p>
                )}
                <Files files={otb} label="OK to Board" />
                <Files files={sent} label="File yang sudah kamu kirim" />
                <News items={voaNews[i]} />
                {token && (
                  <PayLinks
                    token={token}
                    due={bal.due}
                    currency="USD"
                    parentWa={me.waParent}
                  />
                )}

                <details className="mt-3 rounded-2xl bg-brand-100 p-3 sm:mt-4 sm:p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                    Kirim dokumen / foto hari H
                  </summary>
                  <form
                    action={uploadVoaDocs.bind(null, v.id)}
                    className="mt-3 space-y-2"
                  >
                    <select
                      name="kind"
                      defaultValue={
                        ["lunas", "dijemput"].includes(v.status)
                          ? "boarding"
                          : "dokumen"
                      }
                      className="field block w-full bg-white px-4 ring-1"
                    >
                      <option value="dokumen">Paspor / tiket pesawat</option>
                      <option value="boarding">
                        Foto hari H (boarding pass, rombongan, koper)
                      </option>
                    </select>
                    <Input
                      type="file"
                      name="files"
                      accept="application/pdf,image/*"
                      multiple
                      required
                    />
                    <SubmitButton variant="secondary" className="w-full">
                      Kirim
                    </SubmitButton>
                    <p className="text-xs text-ink/65">
                      Maksimal 5 file, masing-masing 10 MB.
                    </p>
                  </form>
                </details>
                <Link
                  href={`/lacak/${v.code}`}
                  className="mt-3 inline-block text-sm font-semibold text-brand-600 underline"
                >
                  Lihat status lengkap
                </Link>
              </Panel>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <>
          <SectionHeading>Riwayat</SectionHeading>
          <Panel className="divide-y divide-ink/10 p-0">
            {history.map((h) => (
              <div
                key={h.key}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-7 sm:py-4"
              >
                <div>
                  <p className="font-medium">{h.title}</p>
                  <p className="text-xs text-ink/65">{h.code}</p>
                </div>
                <span className="text-xs text-ink/75">{h.label}</span>
              </div>
            ))}
          </Panel>
        </>
      )}
    </>
  );
}
