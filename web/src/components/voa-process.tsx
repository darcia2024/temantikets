import Link from "next/link";

/** The visa process, in order. */
const VOA_STEPS = [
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

/**
 * Sits directly on the blue visa band: numbers and rules, no cards.
 * `voidTicket`: shown when the void ticket service is on (price set in admin settings).
 */
export function VoaProcess({
  voidTicket,
}: {
  voidTicket?: { price: string; href: string };
}) {
  return (
    <div className="mt-10 sm:mt-20">
      <h3 className="font-semibold sm:text-xl">Cara urus visanya</h3>
      {/* Phone: ruled list. Desktop: five columns, read left to right. */}
      <ol className="mt-2 divide-y divide-white/25 border-t border-white/25 sm:mt-4 lg:grid lg:grid-cols-5 lg:gap-6 lg:divide-y-0 lg:border-t-0">
        {VOA_STEPS.map((s, i) => (
          <li
            key={s.title}
            className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 py-3.5 sm:grid-cols-[3rem_minmax(0,1fr)] sm:py-5 lg:block lg:border-t lg:border-white/40"
          >
            <span className="font-bold text-brand-300 lg:text-3xl lg:tracking-[-0.03em]">
              {i + 1}
            </span>
            <div className="lg:mt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 lg:block">
                <p className="font-semibold leading-snug lg:text-lg">
                  {s.title}
                </p>
                <p className="text-sm text-brand-200">{s.when}</p>
              </div>
              <p className="mt-1 text-sm text-white/90 lg:mt-3">{s.you}</p>
              <p className="mt-1 text-sm text-white/75 lg:mt-3">
                <span className="font-semibold text-white">Temantiket:</span>{" "}
                {s.us}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div className="grid gap-4 border-t border-white/25 pt-4 text-sm sm:pt-6 sm:text-base lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
        {voidTicket && (
          <p className="max-w-2xl text-white/90">
            <span className="font-semibold text-white">
              Belum punya tiket keluar Mesir?
            </span>{" "}
            Bisa pakai tiket void, kami yang buatkan seharga {voidTicket.price}.
            Tiketnya terbit atas namamu sebagai bukti tiket keluar, lalu
            dibatalkan, jadi tidak bisa dipakai terbang.{" "}
            <a
              href={voidTicket.href}
              className="font-semibold text-white underline decoration-brand-300 decoration-2 underline-offset-4"
            >
              Pesan tiket void
            </a>
          </p>
        )}
        <p className="text-white/90">
          Sudah punya kode order?{" "}
          <Link
            href="/lacak"
            className="font-semibold text-white underline decoration-brand-300 decoration-2 underline-offset-4"
          >
            Lacak statusnya
          </Link>
        </p>
      </div>
    </div>
  );
}
