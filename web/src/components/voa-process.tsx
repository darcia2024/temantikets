import Link from "next/link";

/** The visa process, in order. The tracking mockup on the landing page reuses titles and timing. */
export const VOA_STEPS = [
  {
    title: "Kirim dokumen",
    when: "Paling lambat H-5",
    you: "Chat WhatsApp, kirim foto paspor (berlaku min. 6 bulan) dan tiket masuk & keluar Mesir. Pelajar Mesir tidak wajib tiket keluar.",
    us: "Dokumen dicek, order dicatat, kamu dapat kode Lacak.",
  },
  {
    title: "Bayar DP 50%",
    when: "Sebelum OTB diurus",
    you: "Setelah dokumen lengkap, transfer DP 50% dalam Rupiah. Nomor rekening kami kirim lewat WhatsApp.",
    us: "Pengurusan OK to Board (OTB) dimulai setelah DP masuk.",
  },
  {
    title: "OK to Board terbit",
    when: "3-4 hari kerja",
    you: "Cukup tunggu. Cek status kapan saja di menu Lacak.",
    us: "File OK to Board dikirim ke WhatsApp-mu.",
  },
  {
    title: "Pelunasan",
    when: "Setelah OTB terbit",
    you: "Transfer sisa 50% dalam Rupiah sebelum berangkat. Simpan file OK to Board di HP, tunjukkan saat check-in.",
    us: "Kedatanganmu dijadwalkan dengan Mandub di Kairo.",
  },
  {
    title: "Dijemput di gate",
    when: "Tiba di Kairo",
    you: "Cari Mandub Temantiket setelah keluar pesawat, sebelum antrean imigrasi.",
    us: "Mandub mendampingi proses imigrasi sampai kamu keluar bandara.",
  },
];

/** `voidTicket`: shown when the void ticket service is on (price set in admin settings). */
export function VoaProcess({
  voidTicket,
}: {
  voidTicket?: { price: string; href: string };
}) {
  return (
    <div className="rounded-3xl bg-white p-5 text-ink sm:p-8">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <h3 className="text-xl font-bold tracking-[-0.015em]">
          Cara urus visanya, 5 langkah
        </h3>
        <p className="text-sm text-ink/65">
          Pengajuan paling lambat H-5 sebelum tiba di Mesir (waktu Kairo).
        </p>
      </div>
      {/* Phone/tablet: a vertical timeline. Desktop: five columns, read left to right. */}
      <ol className="mt-7 lg:grid lg:grid-cols-5 lg:gap-4">
        {VOA_STEPS.map((s, i) => (
          <li
            key={s.title}
            className="relative flex gap-4 pb-7 last:pb-0 lg:flex-col lg:gap-3 lg:pb-0"
          >
            {i < VOA_STEPS.length - 1 && (
              <span
                aria-hidden
                className="absolute bottom-1 left-[17px] top-10 w-0.5 bg-ink/10 lg:bottom-auto lg:left-11 lg:right-[-0.75rem] lg:top-[17px] lg:h-0.5 lg:w-auto"
              />
            )}
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy text-sm font-bold text-white">
              {i + 1}
            </span>
            <div className="min-w-0 lg:flex lg:flex-1 lg:flex-col">
              <p className="font-semibold leading-snug">{s.title}</p>
              <p className="mt-1.5 self-start">
                <span className="inline-block rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-medium text-brand-900">
                  {s.when}
                </span>
              </p>
              <dl className="mt-3 space-y-3 text-sm lg:flex lg:flex-1 lg:flex-col">
                <div className="lg:flex-1">
                  <dt className="text-xs font-semibold text-ink/55">Kamu</dt>
                  <dd className="text-ink/85">{s.you}</dd>
                </div>
                <div className="rounded-2xl bg-canvas p-3 lg:min-h-28">
                  <dt className="text-xs font-semibold text-brand-700">Temantiket</dt>
                  <dd className="text-ink/85">{s.us}</dd>
                </div>
              </dl>
            </div>
          </li>
        ))}
      </ol>
      {voidTicket && (
        <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          <div className="max-w-2xl">
            <p className="font-semibold">Belum punya tiket keluar Mesir?</p>
            <p className="mt-1 text-sm leading-relaxed text-ink/80">
              Bisa pakai tiket void, dan kami yang buatkan. Tiket diterbitkan
              atas namamu sebagai bukti tiket keluar, lalu dibatalkan, jadi
              tidak bisa dipakai terbang. Harganya {voidTicket.price}.
            </p>
          </div>
          <a
            href={voidTicket.href}
            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-navy px-6 text-center font-semibold text-white transition duration-200 hover:bg-brand-900 active:scale-[0.97]"
          >
            Pesan tiket void
          </a>
        </div>
      )}
      <p className="mt-6 text-sm text-ink/65">
        Sudah punya kode order?{" "}
        <Link href="/lacak" className="font-semibold text-brand-700 underline underline-offset-4">
          Lacak statusnya
        </Link>
      </p>
    </div>
  );
}
