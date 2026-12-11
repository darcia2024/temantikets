import Link from "next/link";
import {
  Check,
  HelpCard,
  Icon,
  Panel,
  PublicShell,
} from "@/components/public-shell";
import { lacakOrder, type LacakResult } from "@/lib/lacak";
import {
  addBusinessDays,
  fmtDate,
  fmtDateTime,
  fmtDepart,
  TZ_CAIRO,
} from "@/lib/time";
import { LacakPassengers } from "./passengers";

export const metadata = { title: "Lacak Order", robots: { index: false } };

type IconName = Parameters<typeof Icon>[0]["name"];
type StepInfo = { icon: IconName; now: string; todo?: string };

// What each step means for the customer, and what (if anything) they should do.
const STEP_INFO: Record<string, StepInfo> = {
  konfirmasi: {
    icon: "chat",
    now: "Order kamu sudah tercatat di Temantiket.",
    todo: "Kirim foto paspor (berlaku min. 6 bulan) dan tiket masuk & keluar Mesir lewat WhatsApp atau akunmu.",
  },
  dokumen: {
    icon: "doc",
    now: "Dokumen sudah lengkap dan kami cek.",
    todo: "Bayar DP 50% supaya pengurusan OK to Board bisa dimulai.",
  },
  dp: {
    icon: "wallet",
    now: "DP sudah diterima. Tim sedang mengurus OK to Board ke maskapai, biasanya 3-4 hari kerja.",
    todo: "Tidak perlu apa-apa dulu. Kami kabari lewat WhatsApp begitu terbit.",
  },
  otb_terbit: {
    icon: "shield",
    now: "OK to Board sudah terbit dan dikirim ke WhatsApp-mu.",
    todo: "Lunasi sisa 50% sebelum berangkat. Simpan file OTB di HP.",
  },
  lunas: {
    icon: "plane",
    now: "Semua beres, kamu siap berangkat.",
    todo: "Tunjukkan OK to Board saat check-in. Kirim foto boarding pass & rombongan di hari keberangkatan.",
  },
  dijemput: {
    icon: "gate",
    now: "Mandub menunggu di gate kedatangan Bandara Kairo dan mengurus VOA-mu.",
    todo: "Cari Mandub Temantiket setelah keluar pesawat, sebelum antrean imigrasi.",
  },
  selesai: {
    icon: "star",
    now: "Perjalanan selesai. Selamat datang dan terima kasih!",
  },
  issued: {
    icon: "doc",
    now: "Tiket sudah issued. E-ticket PDF dikirim ke WhatsApp dan ada di akunmu.",
    todo: "Cek nama di e-ticket sesuai paspor. Check-in online biasanya dibuka 24-48 jam sebelum berangkat.",
  },
  berangkat: {
    icon: "plane",
    now: "Selamat jalan! Penerbanganmu sedang berlangsung.",
    todo: "Simpan paspor dan e-ticket di tempat yang mudah dijangkau saat transit.",
  },
};

/** Expected date for a step that has not happened yet, when we can tell. */
function eta(r: LacakResult, key: string): string | null {
  if (r.kind !== "voa") return null;
  if (key === "otb_terbit" && r.dpAt) {
    const from = new Date(r.dpAt);
    return `Perkiraan ${fmtDate(addBusinessDays(from, 3))} - ${fmtDate(addBusinessDays(from, 4))}`;
  }
  if (key === "dijemput" && r.arrivalAt) {
    return `Jadwal tiba ${fmtDateTime(new Date(r.arrivalAt), TZ_CAIRO)}`;
  }
  return null;
}

export default async function LacakPage({
  params,
}: PageProps<"/lacak/[kode]">) {
  const { kode } = await params;
  const r = await lacakOrder(decodeURIComponent(kode));

  if (!r) {
    return (
      <PublicShell top="Lacak order." bottom="Kode tidak ditemukan." width="md">
        <Panel
          icon="search"
          title="Cek lagi kodenya"
          sub="Lacak berlaku untuk order VOA dan tiket yang sudah issued."
        >
          <p className="text-sm leading-relaxed text-ink/75">
            Kode ada di pesan WhatsApp dari Temantiket, contohnya{" "}
            <span className="tabular-nums font-medium">VOA-DES26-003</span> atau{" "}
            <span className="tabular-nums font-medium">TIKET-DES26-007</span>.
            Tiket yang belum issued belum bisa dilacak.
          </p>
          <Link
            href="/lacak"
            className="mt-5 inline-flex rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-800"
          >
            Coba kode lain
          </Link>
        </Panel>
      </PublicShell>
    );
  }

  const total = r.steps.length;
  const doneCount = r.steps.filter((s) => s.done).length;
  const currentIdx = r.steps.findIndex((s) => s.current);
  // Count the current step as half way through.
  const pct = r.cancelled
    ? 0
    : Math.round(((doneCount + (currentIdx >= 0 ? 0.5 : 0)) / total) * 100);
  // The last step ("selesai") is the current step once the order is done, so check the status too.
  const finished = doneCount === total || r.status === "selesai";

  const detail =
    r.kind === "tiket"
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
              ? `${fmtDateTime(new Date(r.arrivalAt), TZ_CAIRO)}`
              : "Belum diisi",
          },
          { l: "Penerbangan", v: r.flightNo ?? "-" },
          { l: "Penjemputan", v: r.mandub || "-" },
        ];

  return (
    <PublicShell
      top={r.kind === "tiket" ? "Tiket pesawat." : "Visa Munakhabat Mesir."}
      bottom={r.code}
      width="lg"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {/* Progress summary */}
          <Panel>
            {r.holder && (
              <details className="group mb-4 border-b border-ink/5 pb-4">
                <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-800">
                    <Icon name="user" size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-ink/60">Atas nama</span>
                    <span className="block truncate font-semibold">
                      {r.holder}
                      {r.pax > 1 && (
                        <span className="font-normal text-ink/60">
                          {" "}
                          · {r.pax} orang
                        </span>
                      )}
                    </span>
                  </span>
                  {r.people.length > 0 && (
                    <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 group-open:bg-brand-200">
                      <span className="group-open:hidden">Detail</span>
                      <span className="hidden group-open:inline">Tutup</span>
                    </span>
                  )}
                </summary>
                {r.people.length > 0 && (
                  <LacakPassengers code={r.code} names={r.people} />
                )}
              </details>
            )}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-ink/60">Status saat ini</p>
                <p className="mt-0.5 text-lg font-semibold leading-snug">
                  {r.statusLabel}
                </p>
                <p className="mt-1 text-sm text-ink/65">
                  {r.cancelled
                    ? "Hubungi kami kalau ada pertanyaan."
                    : finished
                      ? `Semua ${total} langkah selesai`
                      : `Langkah ${Math.min(doneCount + 1, total)} dari ${total}`}
                </p>
              </div>
              <p className="shrink-0 text-3xl font-semibold tracking-tight text-brand-700">
                {r.cancelled ? "—" : finished ? "100%" : `${pct}%`}
              </p>
            </div>
            {!r.cancelled && (
              <div className="mt-4 flex gap-1.5" aria-hidden>
                {r.steps.map((s) => (
                  <span
                    key={s.key}
                    className={`h-2 flex-1 rounded-full ${s.done || finished ? "bg-emerald-500" : s.current ? "animate-pulse bg-brand-500" : "bg-ink/[0.07]"}`}
                  />
                ))}
              </div>
            )}
          </Panel>

          {/* Tracking notes from Temantiket or the customer's agent */}
          {r.updates.length > 0 && (
            <Panel icon="chat" title="Kabar terbaru">
              <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5">
                {r.updates.map((u, i) => (
                  <li key={`${u.at}-${i}`} className="relative">
                    <span
                      aria-hidden
                      className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white ${i === 0 ? "bg-brand-600" : "bg-brand-200"}`}
                    />
                    <p className="text-xs text-ink/65">
                      <span className="font-medium text-ink/80">{u.by}</span>
                      {" · "}
                      {fmtDateTime(new Date(u.at))}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
                      {u.message}
                    </p>
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          {/* Timeline */}
          {!r.cancelled && (
            <Panel title="Perjalanan order">
              <ol>
                {r.steps.map((s, i) => {
                  const info = STEP_INFO[s.key] ?? {
                    icon: "star" as IconName,
                    now: "",
                  };
                  const next = eta(r, s.key);
                  const last = i === r.steps.length - 1;
                  return (
                    <li key={s.key} className="relative flex gap-4">
                      {!last && (
                        <span
                          className={`absolute left-[19px] top-11 h-[calc(100%-36px)] w-0.5 rounded-full ${s.done ? "bg-emerald-400" : "bg-ink/[0.08]"}`}
                          aria-hidden
                        />
                      )}
                      <span
                        className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                          s.done
                            ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/25"
                            : s.current
                              ? "bg-brand-600 text-white shadow-lg shadow-brand-600/30 ring-4 ring-brand-100"
                              : "bg-canvas text-ink/45 ring-1 ring-ink/5"
                        }`}
                      >
                        {s.done ? (
                          <Check size={14} />
                        ) : (
                          <Icon name={info.icon} size={18} />
                        )}
                      </span>
                      <div
                        className={`min-w-0 flex-1 ${last ? "pb-0" : "pb-6"}`}
                      >
                        {s.current ? (
                          <div className="rounded-2xl bg-brand-50/70 p-4 ring-1 ring-brand-100">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold">{s.label}</p>
                              <span className="rounded-full bg-brand-700 px-2 py-0.5 text-xs font-semibold text-white">
                                Sekarang
                              </span>
                            </div>
                            {info.now && (
                              <p className="mt-2 text-sm leading-relaxed text-ink/80">
                                {info.now}
                              </p>
                            )}
                            {info.todo && (
                              <p className="mt-3 flex gap-2 rounded-xl bg-white p-3 text-sm leading-relaxed ring-1 ring-ink/5">
                                <span className="mt-0.5 shrink-0 text-brand-700">
                                  <Icon name="star" size={16} />
                                </span>
                                <span>
                                  <span className="font-medium">
                                    Yang perlu kamu lakukan:{" "}
                                  </span>
                                  {info.todo}
                                </span>
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="pt-2">
                            <p
                              className={`text-[15px] ${s.done ? "font-medium" : "text-ink/60"}`}
                            >
                              {s.label}
                            </p>
                            {s.done && (
                              <p className="text-xs text-emerald-700">
                                Selesai
                              </p>
                            )}
                            {!s.done && next && (
                              <p className="mt-0.5 text-xs text-ink/60">
                                {next}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Panel>
          )}

          <Panel>
            <dl className="grid gap-3 sm:grid-cols-3">
              {detail.map((d) => (
                <div key={d.l} className="rounded-2xl bg-canvas p-3">
                  <dt className="text-xs text-ink/60">{d.l}</dt>
                  <dd className="mt-0.5 text-sm font-medium">{d.v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-ink/60">
              <Icon name="clock" size={14} />
              Terakhir diperbarui {fmtDateTime(new Date(r.updatedAt))}
            </p>
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel
            icon="user"
            title="Punya akun?"
            sub={
              r.kind === "tiket"
                ? "Lihat itinerary lengkap dan e-ticket."
                : "Lihat OK to Board dan tagihan."
            }
          >
            <Link
              href="/akun"
              className="inline-flex rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-800"
            >
              Buka Akun saya
            </Link>
          </Panel>
          <HelpCard
            title="Ada pertanyaan?"
            body="Sebutkan kode order supaya kami cepat cek."
            waText={`Assalamualaikum Temantiket, saya mau tanya order ${r.code}.`}
          />
        </aside>
      </div>
    </PublicShell>
  );
}
