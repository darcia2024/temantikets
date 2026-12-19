import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { OrderProgress, shortSteps, voaShortSteps } from "@/components/order-progress";
import { Check, Icon } from "@/components/public-shell";
import { fillRules, type Business } from "@/lib/business";
import { siteInfo } from "@/lib/site-info";
import { lacakOrder, type LacakResult } from "@/lib/lacak";
import { lacakPreview } from "@/lib/lacak-preview";
import {
  addBusinessDays,
  fmtDate,
  fmtDateTime,
  fmtDepart,
  TZ_CAIRO,
} from "@/lib/time";
import { STUDENT_VISA_NAME, visaEstimate } from "@/lib/student-visa";
import { waLink } from "@/lib/wa";
import { FlightsToCairo } from "./flights";
import { FlatCard, LacakFrame } from "./frame";
import { LacakPassengers } from "./passengers";
import { LacakSearch } from "../search";

/** One lookup per request, shared by the page and its link preview. */
const findOrder = cache((kode: string) => lacakOrder(decodeURIComponent(kode)));

export async function generateMetadata({ params }: PageProps<"/lacak/[kode]">): Promise<Metadata> {
  const p = lacakPreview(await findOrder((await params).kode));
  const title = p.progress ? `${p.title} · Lacak order Temantiket` : "Lacak order Temantiket";
  const description = `${p.kicker ? `${p.kicker}. ` : ""}${p.note ?? p.title}. Buka untuk melihat status terbarunya.`;
  return {
    title: "Lacak Order",
    description,
    robots: { index: false },
    openGraph: { type: "website", locale: "id_ID", siteName: "Temantiket", title, description },
  };
}

type StepInfo = {
  /** Headline of the action card: whose turn is it? */
  turn: string;
  now: string;
  todo?: string;
  /** WhatsApp button; `ask` is added to the order code in the message. */
  cta?: { label: string; ask: string };
};

// What each step means for the customer, and what (if anything) they should do.
const STEP_INFO: Record<string, StepInfo> = {
  konfirmasi: {
    turn: "Kirim dokumenmu.",
    now: "Order kamu sudah tercatat. Kami mulai proses begitu dokumennya lengkap.",
    cta: { label: "Kirim lewat WhatsApp", ask: "saya mau kirim dokumen untuk" },
  },
  dokumen: {
    turn: "Saatnya bayar DP.",
    now: "Dokumen sudah lengkap dan kami cek.",
    todo: "Bayar DP 50% supaya pengurusan OK to Board bisa dimulai.",
    cta: { label: "Bayar lewat WhatsApp", ask: "saya mau bayar DP untuk" },
  },
  dp: {
    turn: "Giliran kami bekerja.",
    now: "DP sudah diterima. Tim sedang mengurus OK to Board ke maskapai, biasanya {otb}.",
    todo: "Tidak perlu apa-apa dulu. Kami kabari lewat WhatsApp begitu terbit.",
  },
  otb_terbit: {
    turn: "Tinggal pelunasan.",
    now: "OK to Board sudah terbit dan dikirim ke WhatsApp-mu.",
    todo: "Lunasi sisa 50% sebelum berangkat. Simpan file OTB di HP.",
    cta: { label: "Lunasi lewat WhatsApp", ask: "saya mau pelunasan" },
  },
  lunas: {
    turn: "Siapkan keberangkatan.",
    now: "Semua beres, kamu siap berangkat.",
    todo: "Tunjukkan OK to Board saat check-in. Kirim foto boarding pass & rombongan di hari keberangkatan.",
    cta: {
      label: "Kirim foto boarding pass",
      ask: "saya mau kirim foto boarding pass untuk",
    },
  },
  dijemput: {
    turn: "Mandub menunggumu.",
    now: "Mandub ada di gate kedatangan Bandara Kairo dan mengurus VOA-mu.",
    todo: "Cari Mandub Temantiket setelah keluar pesawat, sebelum antrean imigrasi.",
    cta: { label: "Hubungi kami", ask: "saya sudah mendarat, order" },
  },
  selesai: {
    turn: "Terima kasih!",
    now: "Perjalanan selesai. Senang bisa menemanimu.",
  },
  issued: {
    turn: "Cek e-ticketmu.",
    now: "Tiket sudah issued. E-ticket PDF dikirim ke WhatsApp dan ada di akunmu.",
    todo: "Cek nama di e-ticket sesuai paspor. Check-in online biasanya dibuka 24-48 jam sebelum berangkat.",
  },
  berangkat: {
    turn: "Selamat jalan!",
    now: "Penerbanganmu sedang berlangsung.",
    todo: "Simpan paspor dan e-ticket di tempat yang mudah dijangkau saat transit.",
  },
  perubahan: {
    turn: "Giliran kami bekerja.",
    now: "Perubahan pesananmu sedang kami proses. Hasilnya kami kabari lewat WhatsApp.",
  },
  batal: {
    turn: "Ada yang mau ditanyakan?",
    now: "Order ini sudah dibatalkan. Chat kami kalau ada pertanyaan atau mau pesan lagi.",
    cta: { label: "Chat WhatsApp", ask: "saya mau tanya order" },
  },
};

// VOA orders that are processed first and paid in one go after the OK to Board.
const PAY_LATER_INFO: Record<string, StepInfo> = {
  dokumen: {
    turn: "Giliran kami bekerja.",
    now: "Dokumen sudah lengkap dan kami cek. OK to Board segera kami urus.",
    todo: "Pembayarannya sekaligus nanti, setelah OK to Board terbit.",
  },
  dp: {
    turn: "Giliran kami bekerja.",
    now: "Tim sedang mengurus OK to Board ke maskapai, biasanya {otb}.",
    todo: "Tidak perlu apa-apa dulu. Pembayarannya sekaligus setelah OK to Board terbit.",
  },
  otb_terbit: {
    turn: "Saatnya bayar.",
    now: "OK to Board sudah terbit dan dikirim ke WhatsApp-mu.",
    todo: "Lunasi tagihannya sebelum berangkat. Simpan file OTB di HP.",
    cta: { label: "Bayar lewat WhatsApp", ask: "saya mau bayar order" },
  },
};

// Visa Entry Student shares some status names with the other services, so it has its own texts.
const STUDENT_INFO: Record<string, StepInfo> = {
  konfirmasi: {
    turn: "Kirim berkasmu.",
    now: "Order kamu sudah tercatat. Cukup kirim filenya lewat WhatsApp, nanti kami cek.",
    cta: { label: "Kirim lewat WhatsApp", ask: "saya mau kirim berkas untuk" },
  },
  berkas: {
    turn: "Saatnya bayar.",
    now: "Berkas sudah lengkap dan kami cek.",
    todo: "Selesaikan pembayaran supaya berkasnya bisa kami masukkan.",
    cta: { label: "Bayar lewat WhatsApp", ask: "saya mau bayar order" },
  },
  dibayar: {
    turn: "Giliran kami bekerja.",
    now: "Pembayaran sudah diterima. Berkas kami masukkan di hari Senin sampai Kamis.",
    todo: "Tidak perlu apa-apa dulu. Kami kabari lewat WhatsApp begitu berkasnya masuk.",
  },
  diproses: {
    turn: "Visamu sedang diproses.",
    now: "Berkas sudah masuk di Jakarta. Kalau berkasnya aman, biasanya jadi dalam {visa}.",
    todo: "Tidak perlu apa-apa dulu. Kalau ada kendala, kami langsung kabari.",
  },
  visa_jadi: {
    turn: "Paspormu siap dikirim.",
    now: "Alhamdulillah, visamu sudah jadi.",
    todo: "Pastikan alamat pengirimannya sudah benar.",
    cta: { label: "Konfirmasi alamat", ask: "saya mau konfirmasi alamat untuk" },
  },
  dikirim: {
    turn: "Paspor dalam perjalanan.",
    now: "Paspor dan visamu sudah kami serahkan ke kurir.",
    todo: "Cek posisi paketnya dengan nomor resi, lalu kabari kami kalau sudah sampai.",
    cta: { label: "Paspor sudah sampai", ask: "paspor saya sudah sampai, order" },
  },
  selesai: {
    turn: "Terima kasih!",
    now: "Paspor dan visamu sudah sampai. Semoga lancar kuliahnya.",
  },
  batal: STEP_INFO.batal,
};
const ISSUE_INFO: StepInfo = {
  turn: "Ada yang perlu dibereskan.",
  now: "Ada kendala di pengurusan visamu. Detailnya kami kirim lewat WhatsApp.",
  todo: "Balas pesan dari tim Temantiket supaya prosesnya bisa lanjut.",
  cta: { label: "Chat tim Temantiket", ask: "saya mau tanya kendala order" },
};

/** Expected date for a step that has not happened yet, when we can tell. */
function eta(r: LacakResult, key: string, b: Business): string | null {
  if (r.student)
    return key === "visa_jadi" && r.student.submittedAt
      ? `Perkiraan sekitar ${fmtDate(visaEstimate(new Date(r.student.submittedAt), b.studentDays))}`
      : null;
  if (r.kind !== "voa") return null;
  if (key === "otb_terbit" && r.dpAt) {
    const from = new Date(r.dpAt);
    return `Perkiraan ${fmtDate(addBusinessDays(from, b.otbMinDays))} - ${fmtDate(addBusinessDays(from, b.otbMaxDays))}`;
  }
  if (key === "dijemput" && r.arrivalAt) {
    return `Jadwal tiba ${fmtDateTime(new Date(r.arrivalAt), TZ_CAIRO)}`;
  }
  return null;
}

const button =
  "inline-flex min-h-11 items-center justify-center rounded-full px-6 py-2.5 sm:min-h-12 sm:py-3 text-center text-base font-semibold transition-colors";

export default async function LacakPage({
  params,
}: PageProps<"/lacak/[kode]">) {
  const { kode } = await params;
  const [r, b] = await Promise.all([findOrder(kode), siteInfo()]);

  if (!r) {
    return (
      <LacakFrame kicker="Lacak order" title="Kode tidak ditemukan.">
        <FlatCard title="Cek lagi kodenya" className="max-w-2xl">
          <p className="leading-relaxed text-ink/75">
            Kode ada di pesan WhatsApp dari Temantiket, contohnya{" "}
            <b className="font-semibold text-ink">VOA-DES26-003-R4XA</b>,{" "}
            <b className="font-semibold text-ink">STUDENT-DES26-001-M4QT</b>,
            atau{" "}
            <b className="font-semibold text-ink">TIKET-DES26-007-K7PM</b>. Tiket
            yang belum issued belum bisa dilacak.
          </p>
          <LacakSearch className="mt-5" />
        </FlatCard>
      </LacakFrame>
    );
  }

  const total = r.steps.length;
  const doneCount = r.steps.filter((s) => s.done).length;
  // The last step ("selesai") is the current step once the order is done, so check the status too.
  const finished = doneCount === total || r.status === "selesai";
  const info = r.student
    ? r.student.issue
      ? ISSUE_INFO
      : STUDENT_INFO[r.status]
    : ((r.payPlan === "akhir" && PAY_LATER_INFO[r.status]) || STEP_INFO[r.status]);
  const docs =
    r.status === "konfirmasi" && r.docs
      ? [
          { label: "Foto paspor, berlaku min. 6 bulan", ok: r.docs.passport },
          { label: "Tiket masuk & keluar Mesir", ok: r.docs.ticket },
        ]
      : r.status === "konfirmasi" && r.student && !r.student.issue
        ? r.student.papers
        : null;
  const wa = (ask: string) =>
    waLink(b.ownerWa, `Assalamualaikum Temantiket, ${ask} ${r.code}.`);

  const detail = r.student
    ? [
        ...(r.student.submittedAt
          ? [{ l: "Berkas masuk", v: fmtDate(new Date(r.student.submittedAt)) }]
          : []),
        ...(r.status === "diproses" && r.student.submittedAt
          ? [
              {
                l: "Perkiraan jadi",
                v: `Sekitar ${fmtDate(visaEstimate(new Date(r.student.submittedAt), b.studentDays))}`,
              },
            ]
          : []),
        ...(r.student.trackingNo
          ? [
              { l: "Kurir", v: r.student.courier ?? "-" },
              { l: "Nomor resi", v: r.student.trackingNo },
            ]
          : []),
      ]
    : r.kind === "tiket"
      ? [
          { l: "Rute", v: r.route?.replace("-", " → ") ?? "-" },
          { l: "Maskapai", v: r.airline ?? "-" },
          {
            l: "Berangkat",
            v:
              r.departAt && r.route
                ? fmtDepart({ departAt: new Date(r.departAt), route: r.route })
                : "-",
          },
        ]
      : [
          {
            l: "Jadwal tiba",
            v: r.arrivalAt
              ? fmtDateTime(new Date(r.arrivalAt), TZ_CAIRO)
              : "Belum diisi",
          },
          { l: "Penerbangan", v: r.flights.map((f) => f.flightNo).join(", ") || r.flightNo || "-" },
          { l: "Penjemputan", v: r.mandub || "-" },
        ];
  const summary = [
    ...(r.holder ? [{ l: "Atas nama", v: r.holder }] : []),
    ...(r.student
      ? r.people.map((v) => ({ l: "Pemohon", v }))
      : r.pax > 0
        ? [{ l: "Penumpang", v: `${r.pax} orang` }]
        : []),
    ...detail,
  ];

  return (
    <LacakFrame
      kicker={
        <>
          {r.kind === "tiket"
            ? "Tiket pesawat"
            : r.student
              ? STUDENT_VISA_NAME
              : "Visa on Arrival Mesir"}
          <span className="mx-2 hidden text-white/60 sm:inline" aria-hidden>
            /
          </span>
          <span className="block whitespace-nowrap sm:inline">{r.code}</span>
        </>
      }
      title={r.statusLabel}
      extra={
        !r.cancelled && (
          <OrderProgress
            steps={
              r.payPlan
                ? voaShortSteps(r.steps.map((s) => s.key), r.payPlan)
                : shortSteps(r.steps.map((s) => s.key))
            }
            current={r.status === "perubahan" ? "issued" : r.status}
            finished={finished}
            onDark
            className="mt-4 sm:mt-10"
          />
        )
      }
    >
      {/* DOM order is the phone order: what to do, order facts, details, then the whole journey. */}
      <div className="grid grid-cols-1 gap-7 sm:gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-x-16">
        <div className="min-w-0 space-y-7 sm:space-y-10">
          {info && (
            <section className="rounded-xl bg-brand-200 p-4 text-navy sm:p-8">
              <h2 className="text-balance text-xl font-bold leading-tight tracking-[-0.02em] sm:text-[1.75rem]">
                {info.turn}
              </h2>
              <p className="mt-1.5 max-w-xl text-base sm:mt-4 sm:text-lg sm:leading-relaxed">
                {fillRules(info.now, b)}
              </p>
              {info.todo && (
                <p className="mt-1.5 max-w-xl text-base font-semibold sm:mt-2 sm:text-lg sm:leading-relaxed">
                  {info.todo}
                </p>
              )}
              {docs && (
                <ul className="mt-3 space-y-1.5 sm:mt-5 sm:space-y-2">
                  {docs.map((d) => (
                    <li
                      key={d.label}
                      className="flex items-center gap-3 border-t border-navy/20 pt-2"
                    >
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${d.ok ? "bg-navy text-white" : "ring-2 ring-inset ring-navy/50"}`}
                      >
                        {d.ok && <Check size={12} />}
                      </span>
                      <span className="min-w-0 flex-1 font-semibold leading-snug">
                        {d.label}
                      </span>
                      <span className="shrink-0 text-sm">
                        {d.ok ? "Diterima" : "Belum"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {info.cta && (
                <a
                  href={wa(info.cta.ask)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${button} mt-4 w-full bg-navy text-white hover:bg-brand-900 sm:mt-6 sm:w-auto`}
                >
                  {info.cta.label}
                </a>
              )}
            </section>
          )}

          <section>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-ink/15 py-4 sm:grid-cols-3 sm:py-6">
              {summary.map((d, i) => (
                <div key={`${d.l}-${i}`} className="min-w-0">
                  <dt className="text-xs text-ink/65 sm:text-sm">{d.l}</dt>
                  <dd className="break-words font-semibold leading-snug">{d.v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
              <Link
                href="/akun"
                className={`${button} bg-brand-300 text-navy hover:bg-brand-200`}
              >
                {r.kind === "tiket"
                  ? "Lihat e-ticket"
                  : r.student
                    ? "Lihat di akun saya"
                    : "Lihat tagihan & OTB"}
              </Link>
              <a
                href={wa("saya mau tanya order")}
                target="_blank"
                rel="noopener noreferrer"
                className={`${button} ring-1 ring-inset ring-ink/20 hover:bg-ink/5`}
              >
                Tanya lewat WhatsApp
              </a>
            </div>
            <p className="mt-3 text-xs text-ink/65 sm:text-sm">
              Diperbarui {fmtDateTime(new Date(r.updatedAt))}
            </p>
          </section>

          {/* Tracking notes from Temantiket or the customer's agent */}
          {r.updates.length > 0 && (
            <FlatCard title="Kabar terbaru">
              <ol className="divide-y divide-ink/10">
                {r.updates.map((u, i) => (
                  <li key={`${u.at}-${i}`} className="py-2.5 first:pt-0 last:pb-0 sm:py-4">
                    <p className="whitespace-pre-line sm:leading-relaxed">
                      {u.message}
                    </p>
                    <p className="mt-1 text-sm text-ink/65">
                      {u.by}, {fmtDateTime(new Date(u.at))}
                    </p>
                  </li>
                ))}
              </ol>
            </FlatCard>
          )}

          {!r.cancelled &&
            (r.flights.length > 0 || (r.kind === "voa" && r.arrivalAt)) && (
              <FlatCard title="Penerbangan ke Kairo">
                <FlightsToCairo r={r} />
              </FlatCard>
            )}

          {r.people.length > 0 && (
            <details className="group border-y border-ink/15 py-4 sm:py-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block text-lg font-bold tracking-[-0.022em] sm:text-2xl sm:tracking-[-0.03em]">
                    {r.student ? "Data pemohon" : "Penumpang & penerbangan"}
                  </span>
                  {r.people.map((name, i) => (
                    <span
                      key={`${name}-${i}`}
                      className="mt-1 block text-ink/80"
                    >
                      {r.student ? name : `${i + 1}. ${name}`}
                    </span>
                  ))}
                </span>
                <span className="shrink-0 text-brand-700 transition-transform group-open:rotate-180">
                  <Icon name="chevron" />
                </span>
              </summary>
              <LacakPassengers code={r.code} flights={!r.student} />
            </details>
          )}
        </div>

        <aside className="lg:sticky lg:top-4">
          {!r.cancelled && (
            <FlatCard title="Perjalanan order">
              <ol>
                {r.steps.map((s, i) => {
                  const done = s.done || finished;
                  const current = s.current && !finished;
                  const last = i === total - 1;
                  const note = done
                    ? "Selesai"
                    : current
                      ? "Sedang berjalan"
                      : eta(r, s.key, b);
                  return (
                    <li
                      key={s.key}
                      aria-current={current ? "step" : undefined}
                      className={`relative flex gap-3 sm:gap-4 ${last ? "" : "pb-3 sm:pb-6"}`}
                    >
                      {!last && (
                        <span
                          className={`absolute bottom-0 left-[13px] top-7 w-0.5 sm:left-[15px] sm:top-8 ${done ? "bg-navy" : "bg-ink/10"}`}
                          aria-hidden
                        />
                      )}
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold sm:h-8 sm:w-8 ${
                          done
                            ? "bg-navy text-white"
                            : current
                              ? "bg-brand-300 text-navy"
                              : "bg-canvas text-ink/65"
                        }`}
                      >
                        {done ? <Check size={14} /> : i + 1}
                      </span>
                      <div className="min-w-0 pt-1">
                        <p
                          className={`leading-snug ${current ? "text-base font-bold tracking-tight sm:text-lg" : done ? "font-semibold" : "text-ink/70"}`}
                        >
                          {s.label}
                        </p>
                        {note && (
                          <p className="mt-0.5 text-sm text-ink/65">{note}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </FlatCard>
          )}
        </aside>
      </div>
    </LacakFrame>
  );
}
