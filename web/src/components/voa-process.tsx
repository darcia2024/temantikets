import Link from "next/link";
import { otbTime, type Business } from "@/lib/business";
import { guidePath } from "@/lib/guides";

/** The visa process, in order. One person acts per step, so nobody has to guess whose turn it is. */
const voaSteps = (b: Business) => [
  {
    ours: false,
    title: "Kirim dokumen lewat WhatsApp",
    when: `Paling lambat ${b.noticeDays} hari sebelum tiba di Mesir`,
    body: "Kami cek dokumennya, lalu kirim kode order untuk melacak prosesnya.",
  },
  {
    ours: false,
    title: "Bayar DP 50%",
    when: "Setelah dokumen lengkap",
    body: "Transfer dalam Rupiah. Nomor rekeningnya kami kirim di chat.",
  },
  {
    ours: true,
    title: "Kami urus OK to Board",
    when: `${otbTime(b)} setelah DP masuk`,
    body: "Ini surat persetujuan supaya kamu bisa naik pesawat ke Mesir. Kalau sudah terbit, filenya kami kirim ke WhatsApp-mu.",
  },
  {
    ours: false,
    title: "Lunasi sisa 50%",
    when: "Setelah OK to Board terbit, sebelum berangkat",
    body: "Simpan file OK to Board di HP dan tunjukkan saat check-in.",
  },
  {
    ours: true,
    title: "Kami jemput di bandara Kairo",
    when: "Begitu kamu turun dari pesawat",
    body: "Mandub, petugas kami di bandara, menunggu sebelum antrean imigrasi. Jangan antre dulu, temui dia. Kamu ditemani sampai keluar bandara. Tidak ada biaya visa yang perlu dibayar lagi di sana.",
  },
];

/** What the customer sends first. */
const DOCS = [
  { title: "Foto paspor", note: "Masih berlaku minimal 6 bulan" },
  { title: "Tiket pesawat ke Mesir" },
  { title: "Tiket keluar dari Mesir", note: "Pelajar di Mesir tidak wajib" },
];

const link =
  "font-semibold text-white underline decoration-brand-300 decoration-2 underline-offset-4";

/**
 * Sits directly on the blue visa band: the documents (the one light panel, so nobody misses them), then the steps.
 * `voidTicket`: shown when the void ticket service is on (price set in admin settings).
 */
export function VoaProcess({
  voidTicket,
  business,
}: {
  business: Business;
  voidTicket?: { price: string; href: string };
}) {
  const steps = voaSteps(business);
  return (
    <div className="mt-12 sm:mt-24">
      <h3 className="text-xl font-bold tracking-[-0.02em] sm:text-3xl">
        Cara urus visanya
      </h3>
      <p className="mt-1 text-white/90 sm:mt-3 sm:text-lg">
        Kamu cukup kirim dokumen dan bayar. Sisanya kami yang urus.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-8 sm:mt-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <div className="rounded-xl bg-brand-200 p-5 text-navy sm:p-7 lg:sticky lg:top-8 lg:self-start">
          <h4 className="text-xl font-bold tracking-[-0.02em] sm:text-2xl">
            Siapkan dokumen ini dulu
          </h4>
          <ul className="mt-2 divide-y divide-navy/15 sm:mt-3">
            {DOCS.map((d) => (
              <li key={d.title} className="flex gap-3 py-3">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="mt-0.5 h-6 w-6 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
                <div>
                  <p className="text-lg font-bold leading-snug">{d.title}</p>
                  {d.note && (
                    <p className="text-sm text-navy/80 sm:text-base">
                      {d.note}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {voidTicket && (
            <div className="border-t border-navy/15 pt-4">
              <p className="text-lg font-bold leading-snug">
                Belum punya tiket keluar?
              </p>
              <p className="mt-1 text-sm text-navy/85 sm:text-base">
                Kami buatkan tiket void seharga{" "}
                <b className="font-bold text-navy">{voidTicket.price}</b>. Tiket
                ini hanya untuk bukti, tidak bisa dipakai terbang.
              </p>
              <a
                href={voidTicket.href}
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-5 font-semibold text-white hover:bg-navy/90"
              >
                Pesan tiket void
              </a>
            </div>
          )}
        </div>

        <div>
          <h4 className="font-semibold sm:text-xl">Lalu ikuti 5 langkah ini</h4>
          <ol className="mt-3 sm:mt-5">
            {steps.map((s, i) => (
              <li
                key={s.title}
                className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0 sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:gap-x-5 sm:pb-9"
              >
                {i < steps.length - 1 && (
                  <span
                    aria-hidden
                    className="absolute bottom-0 left-4 top-8 w-px bg-white/35 sm:left-5 sm:top-10"
                  />
                )}
                {/* Filled = our job, outlined = the customer's turn. The label says the same in words. */}
                <span
                  className={`grid h-8 w-8 place-items-center rounded-full font-bold sm:h-10 sm:w-10 sm:text-lg ${
                    s.ours
                      ? "bg-brand-300 text-navy"
                      : "text-white ring-2 ring-inset ring-white"
                  }`}
                >
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold text-brand-200">
                    {s.ours ? "Kami yang kerjakan" : "Giliranmu"}
                  </p>
                  <p className="text-lg font-bold leading-snug sm:text-xl">
                    {s.title}
                  </p>
                  <p className="mt-0.5 text-sm font-medium sm:text-base">
                    {s.when}
                  </p>
                  <p className="mt-1 max-w-prose text-sm text-white/85 sm:text-base">
                    {s.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-white/25 pt-4 text-sm text-white/90 sm:mt-9 sm:pt-6 sm:text-base">
            Sudah punya kode order?{" "}
            <Link href="/lacak" className={link}>
              Cek sudah sampai langkah mana
            </Link>
          </p>
          <p className="mt-2 text-sm text-white/90 sm:text-base">
            Pelajar?{" "}
            <Link
              href={guidePath("visa-on-arrival-mesir-untuk-pelajar")}
              className={link}
            >
              Baca panduan lengkapnya
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
