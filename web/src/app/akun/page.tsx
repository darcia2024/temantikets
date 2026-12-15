import Link from "next/link";
import { desc, eq, inArray, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PublicFlash } from "@/components/public-flash";
import { Check, SectionHeading } from "@/components/public-shell";
import { PhotoInput } from "@/components/photo-input";
import { SubmitButton } from "@/components/submit-button";
import { Badge, btn, Empty, Tabs } from "@/components/ui";
import type { Currency } from "@/db/schema";
import { ALBUM, checkInPoints, streakOf } from "@/lib/game-data";
import { checkInDays } from "@/lib/games";
import { isOwed, orderLines, type OrderLine } from "@/lib/ledger";
import { requireMember } from "@/lib/member";
import { fmtMoney } from "@/lib/money";
import { ensurePayToken } from "@/lib/payments";
import { pointBalance } from "@/lib/points";
import { getSettings } from "@/lib/settings";
import {
  bookingStatusMeta,
  STUDENT_VISA_STEPS,
  studentVisaStatusMeta,
  VOA_PUBLIC_STEPS,
  voaMeta,
} from "@/lib/status";
import { STUDENT_VISA_DOCS } from "@/lib/student-visa";
import { fmtDate, fmtDateTime, fmtDepart, todayWib, TZ_CAIRO } from "@/lib/time";
import { orderUpdates, type OrderUpdateView } from "@/lib/tracking";
import { appUrl, waLink } from "@/lib/wa";
import { OrderProgress, shortSteps, voaShortSteps } from "@/components/order-progress";
import { OrderTimeline } from "@/components/order-timeline";
import type { ReactNode } from "react";
import { uploadVoaDocs } from "./actions";
import { MemberCard } from "./member-card";
import { memberCard } from "@/lib/card";
import { CARD_SLOTS, shortPrize } from "@/lib/member-card";

export const metadata = { title: "Akun saya" };

const DONE_BOOKING = ["selesai", "batal"];
const DONE_VOA = ["selesai", "batal"];
const DONE_STUDENT = ["selesai", "batal"];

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
    <>
      <Link href={`/bayar/${token}`} className={btn.primary}>
        Bayar / kirim bukti
      </Link>
      <a href={share} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
        Kirim link ke orang tua
      </a>
    </>
  );
}

const TABS = [
  { id: "berjalan", label: "Berjalan" },
  { id: "pembayaran", label: "Pembayaran" },
  { id: "riwayat", label: "Riwayat" },
] as const;

const methodLabel: Record<string, string> = {
  transfer: "Transfer",
  tunai: "Tunai",
  gateway: "Pembayaran online",
  poin: "Poin member",
};

const lineKey = (l: Pick<OrderLine, "kind" | "id">) => `${l.kind}:${l.id}`;
const lineTarget = (l: OrderLine) =>
  l.kind === "tiket" ? { bookingId: l.id } : l.kind === "voa" ? { voaId: l.id } : { studentVisaId: l.id };
const lineName = (l: OrderLine) =>
  l.kind === "tiket" ? l.detail : l.kind === "voa" ? `VOA · ${l.detail}` : `Visa Entry Student, ${l.detail}`;

/** "Rp2.000.000 + US$370": debts stay in the currency they are billed in. */
function sumByCurrency(lines: OrderLine[]) {
  const m = new Map<Currency, number>();
  for (const l of lines) m.set(l.currency, (m.get(l.currency) ?? 0) + (l.due ?? 0));
  return m.size ? [...m].map(([cur, v]) => fmtMoney(v, cur)).join(" + ") : fmtMoney(0, "IDR");
}

/** Latest 3 public tracking notes on an order card. */
function News({ items }: { items: OrderUpdateView[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3 sm:mt-4">
      <p className="mb-2 text-sm font-medium text-ink/65 sm:mb-3">Kabar terbaru</p>
      <OrderTimeline updates={items.slice(0, 3)} />
    </div>
  );
}

const TICKET_PROGRESS = shortSteps(["hold", "dibayar", "issued", "berangkat", "selesai"]);
const STUDENT_PROGRESS = shortSteps(STUDENT_VISA_STEPS);

function OrderBlock({ id, kind, title, meta, badge, children }: { id: string; kind: string; title: ReactNode; meta: ReactNode; badge: ReactNode; children: ReactNode }) {
  return (
    <article id={id} className="scroll-mt-24 py-6 first:pt-5 sm:py-8">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-brand-700">{kind}</p>
          <h3 className="text-xl font-bold leading-tight tracking-[-0.022em] sm:text-2xl">{title}</h3>
          <p className="mt-0.5 text-sm text-ink/70">{meta}</p>
        </div>
        <div className="shrink-0">{badge}</div>
      </div>
      {children}
    </article>
  );
}

/** Billed, paid and what is left, from the same figures as the owner's order book. */
function Money({ line, extra }: { line: OrderLine; extra?: { label: string; value: string } }) {
  const items = [
    ...(extra ? [extra] : []),
    ...(line.total == null
      ? []
      : [
          { label: "Total", value: fmtMoney(line.total, line.currency) },
          { label: "Sudah dibayar", value: fmtMoney(line.paid, line.currency) },
          { label: "Sisa", value: line.due ? fmtMoney(line.due, line.currency) : "Lunas" },
        ]),
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {items.map((x) => (
        <div key={x.label}>
          <dt className="text-xs text-ink/65">{x.label}</dt>
          <dd className="font-semibold tabular-nums">{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const ACTIONS = "mt-4 grid gap-2 sm:flex sm:flex-wrap";

const KIND_ICON = {
  tiket: "M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z",
  voa: "M2 20h20M4.5 20 10 9l5.5 11M13 14.5 16 9l5 11M10 9l1.5-3",
  student: "M22 10 12 5 2 10l10 5 10-5ZM6 12v5c3 2 9 2 12 0v-5",
} as const;

function KindIcon({ kind }: { kind: keyof typeof KIND_ICON }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={KIND_ICON[kind]} />
    </svg>
  );
}

export default async function AkunPage({ searchParams }: PageProps<"/akun">) {
  const me = await requireMember();
  const sp = await searchParams;
  const db = await getDb();
  const settings = await getSettings();
  const tab = TABS.find((t) => t.id === sp.tab)?.id ?? "berjalan";
  const [bookings, voas, points, lines] = await Promise.all([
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
    // Same figures as the owner's order book.
    orderLines(settings, { customerId: me.id }),
  ]);
  const students = await db
    .select({ s: schema.studentVisas, name: schema.passengers.fullName })
    .from(schema.studentVisas)
    .innerJoin(
      schema.passengers,
      eq(schema.passengers.id, schema.studentVisas.passengerId),
    )
    .where(eq(schema.studentVisas.customerId, me.id))
    .orderBy(desc(schema.studentVisas.createdAt));

  const days = settings.games.enabled ? await checkInDays(me.id) : [];
  const today = todayWib();
  const checkedIn = days.includes(today);
  const streak = streakOf(days, today);
  const nextPhoto = ALBUM.find((a) => a.days > days.length);

  const lineOf = new Map(lines.map((l) => [lineKey(l), l]));
  const owed = lines.filter(isOwed);
  // A VOA still at "konfirmasi" has no agreed price yet, so no pay link for it.
  const payable = owed.filter((l) => !(l.kind === "voa" && l.status === "konfirmasi"));
  // Pay links are created on first view of an unpaid order.
  const tokenOf = new Map(
    await Promise.all(payable.map(async (l) => [lineKey(l), await ensurePayToken(lineTarget(l))] as const)),
  );

  const activeStudents = await Promise.all(
    students
      .filter(({ s }) => !DONE_STUDENT.includes(s.status))
      .map(async ({ s, name }) => ({ s, name, news: await orderUpdates("student", s.id, { publicOnly: true }) })),
  );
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
        href: `/akun/tiket/${b.id}`,
      })),
    ...voas
      .filter((v) => DONE_VOA.includes(v.status))
      .map((v) => ({
        key: `v${v.id}`,
        code: v.code,
        title: `VOA · ${v.pax} orang`,
        label: voaMeta(v).label,
        href: `/lacak/${v.code}`,
      })),
    ...students
      .filter(({ s }) => DONE_STUDENT.includes(s.status))
      .map(({ s, name }) => ({
        key: `s${s.id}`,
        code: s.code,
        title: `Visa Entry Student, ${name}`,
        label: studentVisaStatusMeta[s.status].label,
        href: `/lacak/${s.code}`,
      })),
  ];

  const payments =
    tab === "pembayaran" && lines.length
      ? await db
          .select()
          .from(schema.payments)
          .where(
            or(
              inArray(schema.payments.bookingId, [0, ...bookingIds]),
              inArray(schema.payments.voaId, [0, ...voaIds]),
              inArray(schema.payments.studentVisaId, [0, ...students.map(({ s }) => s.id)]),
            ),
          )
          .orderBy(desc(schema.payments.receivedAt))
      : [];
  const codeOfPayment = (p: (typeof payments)[number]) =>
    lineOf.get(p.bookingId ? `tiket:${p.bookingId}` : p.voaId ? `voa:${p.voaId}` : `student:${p.studentVisaId}`)?.code ?? "";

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
  const active = activeBookings.length + activeVoas.length + activeStudents.length;

  // What is being ordered right now, one badge each, leading to the order below.
  const focus = [
    ...activeBookings.map((b) => ({
      id: `order-tiket-${b.id}`,
      kind: "tiket" as const,
      title: `Tiket ${b.route.replace("-", " → ")}`,
      label: bookingStatusMeta[b.status].label,
      steps: TICKET_PROGRESS,
      current: b.status === "perubahan" ? "issued" : b.status,
    })),
    ...activeVoas.map((v) => ({
      id: `order-voa-${v.id}`,
      kind: "voa" as const,
      title: `VOA ${v.pax} orang`,
      label: voaMeta(v).public,
      steps: voaShortSteps(VOA_PUBLIC_STEPS, v.payPlan),
      current: v.status as string,
    })),
    ...activeStudents.map(({ s, name }) => ({
      id: `order-student-${s.id}`,
      kind: "student" as const,
      title: `Visa student ${name.split(/\s+/)[0]}`,
      label: studentVisaStatusMeta[s.status].public,
      steps: STUDENT_PROGRESS,
      current: s.status as string,
    })),
  ];

  const memberNo = `TT-${String(me.id).padStart(5, "0")}`;
  const card = await memberCard(me.id, settings.cardRewards);
  // The card in use, plus any prize from an earlier card not handed over yet.
  const prizes = card.prizes.filter((p) => p.card === card.card || (p.reached && !p.claim));

  return (
    <>
      <PublicFlash sp={sp} />
      {/* Phone: what is being ordered, the bill, then the orders. Desktop: those on the left, bill and card on the right. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-x-14 lg:gap-y-10">
      {focus.length > 0 && (
        <section aria-labelledby="sedang-dipesan" className="lg:col-start-1 lg:row-start-1">
          <h2 id="sedang-dipesan" className="text-sm font-semibold text-ink/75">
            Sedang dipesan
          </h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {focus.map((o) => {
              const at = Math.max(0, o.steps.findIndex((s) => s.key === o.current));
              return (
                <li key={o.id}>
                  <a
                    href={`#${o.id}`}
                    className="group flex items-center gap-3 rounded-2xl bg-brand-100 p-3 transition-[background-color,scale] duration-200 hover:bg-brand-200 active:scale-[0.98]"
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-navy">
                      <KindIcon kind={o.kind} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold leading-tight">{o.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink/75">{o.label}</span>
                      <span className="mt-2 flex gap-1" aria-label={`Langkah ${at + 1} dari ${o.steps.length}`}>
                        {o.steps.map((s, i) => (
                          <span
                            key={s.key}
                            className={`h-1 flex-1 rounded-full ${i < at ? "bg-ocean" : i === at ? "bg-brand-400" : "bg-navy/10"}`}
                          />
                        ))}
                      </span>
                    </span>
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0 text-brand-700 transition-transform group-hover:translate-y-0.5">
                      <path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-6">
          <section className="rounded-xl bg-brand-200 p-4 text-navy sm:p-6">
            <h2 className="text-sm font-semibold">{owed.length ? "Belum dibayar" : "Tagihan"}</h2>
            <p className="text-2xl font-bold tracking-[-0.022em] tabular-nums sm:text-3xl">
              {owed.length ? sumByCurrency(owed) : "Semua lunas"}
            </p>
            {owed.length > 0 && (
              <ul className="mt-3 divide-y divide-navy/20 border-t border-navy/20">
                {owed.map((l) => {
                  const token = tokenOf.get(lineKey(l));
                  return (
                    <li key={lineKey(l)} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{lineName(l)}</p>
                        <p className="truncate text-xs">{l.code}</p>
                        {!token && <p className="text-xs font-medium">Menunggu konfirmasi</p>}
                      </div>
                      <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums">{fmtMoney(l.due, l.currency)}</span>
                      {token && (
                        <Link
                          href={`/bayar/${token}`}
                          className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-navy px-5 text-sm font-semibold text-white hover:bg-brand-900"
                        >
                          Bayar
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {settings.games.enabled && (
            <Link
              href="/akun/main"
              className="group mt-3 flex items-center justify-between gap-4 rounded-xl bg-ocean p-4 text-white lg:mt-0 lg:p-6"
            >
              <span>
                <span className="block font-bold leading-tight sm:text-lg">
                  {checkedIn ? (streak > 1 ? `Absen ${streak} hari berturut-turut` : "Sudah absen hari ini") : "Absen dan main hari ini"}
                </span>
                <span className="mt-0.5 block text-sm text-white/95">
                  {checkedIn
                    ? nextPhoto
                      ? `${nextPhoto.days - days.length} kali absen lagi, foto baru terbuka.`
                      : "Lanjut main, kejar papan skor minggu ini."
                    : settings.games.dailyMax > 0
                      ? `Absen dapat ${checkInPoints(streak + 1)} poin, main dapat lagi.`
                      : "Enam permainan seru soal Mesir."}
                </span>
              </span>
              <svg viewBox="0 0 64 64" aria-hidden className="w-11 shrink-0 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1 motion-reduce:transition-none">
                <path d="M4 34 58 12 40 56 30 40Z" fill="#7ccbfb" />
              </svg>
            </Link>
          )}

          {me.agentStatus === "aktif" && settings.games.enabled && (
            <Link href="/akun/penumpang" className="mt-2 block py-3 text-sm font-semibold text-brand-700 sm:hidden">
              Data penumpang
            </Link>
          )}

          <div className="hidden divide-y divide-ink/15 border-y border-ink/15 lg:block">
            <Link href="/akun/poin" className="flex items-baseline justify-between gap-3 py-3">
              <span className="text-sm text-ink/70">Poin kamu</span>
              <span className="text-right">
                <span className="block text-lg font-bold tabular-nums">{points.toLocaleString("id-ID")}</span>
                <span className="block text-xs text-ink/65">setara {fmtMoney(points * settings.points.pointValueIdr, "IDR")}</span>
              </span>
            </Link>
            <Link href="/request" className="block py-3 text-sm font-semibold text-brand-700">
              Pesan tiket baru
            </Link>
            <a
              href={waLink(settings.business.ownerWa, "Assalamualaikum Temantiket, saya mau tanya soal order saya.")}
              target="_blank"
              rel="noopener noreferrer"
              className="block py-3 text-sm font-semibold text-brand-700"
            >
              Tanya lewat WhatsApp
            </a>
            <Link href="/akun/pin" className="block py-3 text-sm font-semibold text-brand-700">
              Ganti PIN
            </Link>
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-2">
          <Tabs
            label="Bagian order"
            items={TABS.map((t) => ({
              href: t.id === "berjalan" ? "/akun" : `/akun?tab=${t.id}`,
              label: t.id === "berjalan" ? `${t.label} (${active})` : t.id === "riwayat" ? `${t.label} (${history.length})` : t.label,
              active: t.id === tab,
            }))}
          />

          {tab === "berjalan" && (
            <div className="divide-y divide-ink/15">
              {active === 0 && (
                <div className="py-6">
                  <p className="text-ink/75">Belum ada order berjalan.</p>
                  <Link href="/request" className={`${btn.primary} mt-3`}>
                    Pesan tiket
                  </Link>
                </div>
              )}

              {activeBookings.map((b) => {
                const line = lineOf.get(`tiket:${b.id}`)!;
                const token = tokenOf.get(`tiket:${b.id}`);
                const tickets = bookingFiles.filter((f) => f.bookingId === b.id && f.kind === "tiket");
                return (
                  <OrderBlock
                    key={b.id}
                    id={`order-tiket-${b.id}`}
                    kind="Tiket pesawat"
                    title={b.route.replace("-", " → ")}
                    meta={`${b.airline ?? "Maskapai menyusul"} · ${fmtDepart(b)} · ${b.code}`}
                    badge={<Badge tone={bookingStatusMeta[b.status].tone}>{bookingStatusMeta[b.status].label}</Badge>}
                  >
                    <OrderProgress steps={TICKET_PROGRESS} current={b.status === "perubahan" ? "issued" : b.status} />
                    {b.status === "hold" && b.timeLimitAt && (
                      <p className="mt-3 text-sm font-semibold text-amber-800">Bayar sebelum {fmtDateTime(b.timeLimitAt)}</p>
                    )}
                    <Money line={line} extra={b.pnr ? { label: "Kode booking (PNR)", value: b.pnr } : undefined} />
                    <Files files={tickets} label="E-ticket" />
                    <News items={bookingNews[activeBookings.indexOf(b)]} />
                    <div className={ACTIONS}>
                      {token && <PayLinks token={token} due={line.due} currency={line.currency} parentWa={me.waParent} />}
                      <Link href={`/akun/tiket/${b.id}`} className={btn.secondary}>
                        Lihat itinerary
                      </Link>
                    </div>
                  </OrderBlock>
                );
              })}

              {activeVoas.map((v, i) => {
                const line = lineOf.get(`voa:${v.id}`)!;
                const token = tokenOf.get(`voa:${v.id}`);
                const mine = voaFiles.filter((f) => f.voaId === v.id);
                const otb = mine.filter((f) => f.kind === "otb");
                const sent = mine.filter((f) => f.kind === "dokumen" || f.kind === "boarding");
                return (
                  <OrderBlock
                    key={v.id}
                    id={`order-voa-${v.id}`}
                    kind="Visa on Arrival Mesir"
                    title={`${v.pax} orang`}
                    meta={`${v.arrivalAt ? `Tiba ${fmtDateTime(v.arrivalAt, TZ_CAIRO)} · ` : ""}${v.code}`}
                    badge={<Badge tone={voaMeta(v).tone}>{voaMeta(v).public}</Badge>}
                  >
                    <OrderProgress steps={voaShortSteps(VOA_PUBLIC_STEPS, v.payPlan)} current={v.status} />
                    <Money line={line} />
                    <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
                      {[
                        { ok: v.docsPassport, t: "Paspor" },
                        { ok: v.docsTicket, t: "Tiket masuk & keluar Mesir" },
                      ].map((d) => (
                        <li key={d.t} className={`flex items-center gap-2 ${d.ok ? "" : "text-ink/65"}`}>
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${d.ok ? "bg-emerald-500 text-white" : "ring-1 ring-ink/20"}`}>
                            {d.ok && <Check size={10} />}
                          </span>
                          {d.t} {d.ok ? "diterima" : "belum"}
                        </li>
                      ))}
                    </ul>
                    <Files files={otb} label="OK to Board" />
                    <Files files={sent} label="File yang sudah kamu kirim" />
                    <News items={voaNews[i]} />
                    <div className={ACTIONS}>
                      {token && <PayLinks token={token} due={line.due} currency={line.currency} parentWa={me.waParent} />}
                      <Link href={`/lacak/${v.code}`} className={btn.secondary}>
                        Status lengkap
                      </Link>
                    </div>
                    <details className="mt-3">
                      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-700">
                        Kirim dokumen / foto hari H
                      </summary>
                      <form action={uploadVoaDocs.bind(null, v.id)} className="mt-2 max-w-md space-y-2">
                        <select
                          name="kind"
                          defaultValue={["lunas", "dijemput"].includes(v.status) ? "boarding" : "dokumen"}
                          className="field block w-full bg-white px-4 ring-1"
                        >
                          <option value="dokumen">Paspor / tiket pesawat</option>
                          <option value="boarding">Foto hari H (boarding pass, rombongan, koper)</option>
                        </select>
                        <PhotoInput name="files" accept="application/pdf,image/*" multiple required />
                        <SubmitButton variant="secondary" className="w-full">
                          Kirim
                        </SubmitButton>
                        <p className="text-xs text-ink/65">Maksimal 5 file. Foto dikecilkan otomatis, PDF maksimal 4 MB.</p>
                      </form>
                    </details>
                  </OrderBlock>
                );
              })}

              {activeStudents.map(({ s, name, news }) => {
                const line = lineOf.get(`student:${s.id}`)!;
                const token = tokenOf.get(`student:${s.id}`);
                return (
                  <OrderBlock
                    key={s.id}
                    id={`order-student-${s.id}`}
                    kind="Visa Entry Student"
                    title={name}
                    meta={s.code}
                    badge={<Badge tone={studentVisaStatusMeta[s.status].tone}>{studentVisaStatusMeta[s.status].public}</Badge>}
                  >
                    <OrderProgress steps={STUDENT_PROGRESS} current={s.status} />
                    {s.issue && (
                      <p className="mt-3 text-sm font-semibold text-red-700">Ada kendala. Cek pesan WhatsApp dari tim Temantiket.</p>
                    )}
                    <Money line={line} />
                    <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
                      {STUDENT_VISA_DOCS.map((d) => (
                        <li key={d.field} className={`flex items-center gap-2 ${s[d.field] ? "" : "text-ink/65"}`}>
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${s[d.field] ? "bg-emerald-500 text-white" : "ring-1 ring-ink/20"}`}>
                            {s[d.field] && <Check size={10} />}
                          </span>
                          {d.label} {s[d.field] ? "diterima" : "belum"}
                        </li>
                      ))}
                    </ul>
                    {s.trackingNo && (
                      <p className="mt-3 text-sm">
                        Paspor dikirim lewat {s.courier}, resi <span className="font-semibold">{s.trackingNo}</span>
                      </p>
                    )}
                    <News items={news} />
                    <div className={ACTIONS}>
                      {token && <PayLinks token={token} due={line.due} currency={line.currency} parentWa={me.waParent} />}
                      <Link href={`/lacak/${s.code}`} className={btn.secondary}>
                        Status lengkap
                      </Link>
                    </div>
                  </OrderBlock>
                );
              })}
            </div>
          )}

          {tab === "pembayaran" && (
            <>
              <SectionHeading>Riwayat pembayaran</SectionHeading>
              {payments.length === 0 ? (
                <Empty>Belum ada pembayaran tercatat.</Empty>
              ) : (
                <ul className="divide-y divide-ink/15 border-y border-ink/15">
                  {payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold tabular-nums">
                          {p.kind === "refund" ? "Refund " : ""}
                          {fmtMoney(p.amount, p.currency)}
                        </p>
                        <p className="text-xs text-ink/65">
                          {codeOfPayment(p)} · {methodLabel[p.method] ?? p.method} · {fmtDate(p.receivedAt)}
                        </p>
                      </div>
                      <Link href={`/kwitansi/${p.receiptToken}`} className="shrink-0 py-2 font-semibold text-brand-700 underline">
                        Kwitansi
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === "riwayat" &&
            (history.length === 0 ? (
              <div className="mt-4">
                <Empty>Belum ada order yang selesai.</Empty>
              </div>
            ) : (
              <ul className="divide-y divide-ink/15 border-b border-ink/15">
                {history.map((h) => (
                  <li key={h.key}>
                    <Link href={h.href} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-ink/[0.02] sm:py-4">
                      <span>
                        <span className="block font-medium">{h.title}</span>
                        <span className="block text-xs text-ink/65">{h.code}</span>
                      </span>
                      <span className="text-xs text-ink/75">{h.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
        </div>
        {/* Phone: under the orders, so what is being ordered comes first. */}
        <div className="lg:col-start-2 lg:row-start-3">
          <MemberCard
            name={me.name}
            number={memberNo}
            since={new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(me.createdAt)}
            stamps={card.stamps}
            prizes={card.prizes
              .filter((p) => p.card === card.card)
              .flatMap((p) => {
                const text = shortPrize(p.prize);
                return text ? [{ at: p.stamps, text }] : [];
              })}
          />
          {prizes.length > 0 && (
            <section aria-labelledby="hadiah-kartu" className="mx-auto mt-5 max-w-xs lg:max-w-none">
              <h2 id="hadiah-kartu" className="font-bold">
                Hadiah kartu member{card.card > 1 ? `, kartu ke-${card.card}` : ""}
              </h2>
              <ul className="mt-1 divide-y divide-ink/15">
                {prizes.map((r) => (
                  <li key={`${r.card}-${r.stamps}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{r.prize}</span>
                      <span className="block text-xs text-ink/70">
                        {r.card !== card.card
                          ? `Kartu ke-${r.card}, ${r.stamps} cap`
                          : r.stamps === CARD_SLOTS
                            ? "Kartu penuh, 16 cap"
                            : `${r.stamps} cap`}
                      </span>
                    </span>
                    {r.claim ? (
                      <span className="shrink-0 text-right text-sm">
                        <span className="block font-semibold text-brand-700">Sudah diterima</span>
                        <span className="block text-xs text-ink/70">{fmtDate(r.claim.givenOn)}</span>
                      </span>
                    ) : r.reached ? (
                      <a
                        href={waLink(
                          settings.business.ownerWa,
                          `Assalamualaikum Temantiket, saya mau klaim hadiah kartu member: ${r.prize} (${r.stamps} cap, kartu ke-${r.card}). No. member ${memberNo}, atas nama ${me.name}.`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white hover:bg-brand-900"
                      >
                        Klaim
                      </a>
                    ) : (
                      <span className="shrink-0 text-sm text-ink/70">{r.left} cap lagi</span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink/65">
                Satu cap untuk tiap tiket yang sudah issued dan tiap visa yang selesai. Klaim lewat WhatsApp, tim Temantiket cek kartumu dulu.
              </p>
            </section>
          )}
          {/* Phone: what the desktop sidebar holds, at the end of the page. */}
          <nav aria-label="Lainnya" className="mt-8 lg:hidden">
            <ul className="divide-y divide-ink/10 overflow-hidden rounded-2xl bg-brand-50">
              {[
                { href: "/request", label: "Pesan tiket baru", ext: false },
                {
                  href: waLink(settings.business.ownerWa, "Assalamualaikum Temantiket, saya mau tanya soal order saya."),
                  label: "Tanya lewat WhatsApp",
                  ext: true,
                },
                { href: "/akun/pin", label: "Ganti PIN", ext: false },
              ].map((x) => (
                <li key={x.label}>
                  <a
                    href={x.href}
                    {...(x.ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="flex min-h-13 items-center justify-between px-4 py-3.5 font-semibold text-navy transition-colors active:bg-brand-100"
                  >
                    {x.label}
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden className="text-brand-700">
                      <path d="m8 5 5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-center text-xs text-ink/60">No. member {memberNo}</p>
          </nav>
        </div>
      </div>
    </>
  );
}
