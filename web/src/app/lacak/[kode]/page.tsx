import Link from "next/link";
import {
  Check,
  HelpCard,
  Icon,
  Panel,
  PublicShell,
} from "@/components/public-shell";
import { lacakOrder } from "@/lib/lacak";
import { fmtDateTime, fmtDepart, TZ_CAIRO } from "@/lib/time";

export const metadata = { title: "Lacak Order", robots: { index: false } };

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
          <p className="text-sm leading-relaxed text-ink/65">
            Kode ada di pesan WhatsApp dari Temantiket, contohnya{" "}
            <span className="font-mono font-medium">VOA-DES26-003</span> atau{" "}
            <span className="font-mono font-medium">TIKET-DES26-007</span>. Tiket
            yang belum issued belum bisa dilacak.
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
              ? `${fmtDateTime(new Date(r.arrivalAt), TZ_CAIRO)} (Kairo)`
              : "Belum diisi",
          },
          { l: "Penerbangan", v: r.flightNo ?? "-" },
          { l: "Penjemputan", v: r.mandub || "-" },
        ];

  return (
    <PublicShell
      eyebrow={<span className="font-mono">{r.code}</span>}
      top={r.kind === "tiket" ? "Tiket pesawat." : "VOA Mesir Express."}
      bottom={r.statusLabel}
      width="lg"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-ink/45">Status saat ini</p>
              <p className="text-lg font-semibold">{r.statusLabel}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                r.cancelled
                  ? "bg-red-50 text-red-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {r.cancelled ? "Dibatalkan" : "Aktif"}
            </span>
          </div>

          {!r.cancelled && (
            <ol className="mt-6">
              {r.steps.map((s, i) => (
                <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < r.steps.length - 1 && (
                    <span
                      className={`absolute left-[15px] top-9 h-[calc(100%-28px)] w-0.5 ${s.done ? "bg-emerald-400" : "bg-ink/10"}`}
                    />
                  )}
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                      s.done
                        ? "bg-emerald-500 text-white"
                        : s.current
                          ? "bg-white ring-[3px] ring-brand-500"
                          : "bg-ink/[0.05]"
                    }`}
                  >
                    {s.done && <Check />}
                    {s.current && (
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-500" />
                    )}
                  </span>
                  <span className="pt-1">
                    <span
                      className={`block text-[15px] ${s.current ? "font-semibold" : s.done ? "font-medium" : "text-ink/40"}`}
                    >
                      {s.label}
                    </span>
                    {s.current && (
                      <span className="text-xs font-medium text-brand-700">
                        Sedang berlangsung
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}

          <dl className="mt-6 grid gap-3 border-t border-ink/5 pt-5 sm:grid-cols-3">
            {detail.map((d) => (
              <div key={d.l} className="rounded-2xl bg-[#f3f6f9] p-3">
                <dt className="text-xs text-ink/45">{d.l}</dt>
                <dd className="mt-0.5 text-sm font-medium">{d.v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-ink/40">
            <Icon name="clock" size={14} />
            Terakhir diperbarui {fmtDateTime(new Date(r.updatedAt))} WIB
          </p>
        </Panel>

        <aside className="space-y-5">
          <Panel
            icon="user"
            title="Punya akun?"
            sub="Lihat e-ticket, OK to Board, dan tagihan."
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
