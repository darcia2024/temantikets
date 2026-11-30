import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { DEFAULT_SETTINGS, getSettings, type VoaTier } from "@/lib/settings";
import { waLink } from "@/lib/wa";

// Tariffs come from settings; refresh the cached page every 10 minutes.
export const revalidate = 600;

async function lacak(formData: FormData) {
  "use server";
  const code = String(formData.get("kode") ?? "")
    .trim()
    .toUpperCase();
  redirect(`/lacak/${encodeURIComponent(code || "-")}`);
}

async function loadTiers(): Promise<VoaTier[]> {
  try {
    return (await getSettings()).voaTiers;
  } catch {
    return DEFAULT_SETTINGS.voaTiers;
  }
}

function paxLabel(t: VoaTier) {
  if (t.maxPax == null) return `${t.minPax}+ orang`;
  if (t.minPax === t.maxPax) return `${t.minPax} orang`;
  return `${t.minPax}-${t.maxPax} orang`;
}

/* ---------- content ---------- */

const photos = {
  pyramids: {
    src: "/photos/all-gizah-pyramids.jpg",
    alt: "Tiga piramida Giza di bawah langit biru",
  },
  azhar: {
    src: "/photos/the-courtyard-of-al-azhar-mosque-cairo.jpg",
    alt: "Halaman Masjid Al-Azhar, Kairo",
  },
  nile: {
    src: "/photos/cairo-skyline-nile-river-egypt.jpg",
    alt: "Gedung-gedung Kairo di tepi Sungai Nil",
  },
  cgk: {
    src: "/photos/soekarno-hatta-airport-aerial-view.jpg",
    alt: "Bandara Soekarno-Hatta dilihat dari udara",
  },
  felucca: {
    src: "/photos/felucca-nile-trip-2.jpg",
    alt: "Perahu felucca berlayar di Sungai Nil",
  },
  arrivals: {
    src: "/photos/cairo-international-airport-arrivals.jpg",
    alt: "Terminal kedatangan Bandara Internasional Kairo",
  },
  wing: {
    src: "/photos/sunset-on-plane-unsplash.jpg",
    alt: "Sayap pesawat saat matahari terbenam",
  },
};

const ticketIncluded = [
  "Pilihan beberapa maskapai, dibandingkan untukmu",
  "Kursi ditahan (HOLD) sampai batas bayar",
  "E-ticket PDF dikirim ke WhatsApp",
  "Kwitansi digital tiap pembayaran",
  "Bantuan reschedule & refund",
  "Pengingat sebelum berangkat",
];

const ticketSteps = [
  {
    when: "Langkah 1",
    title: "Kirim request",
    body: "Isi form atau chat WA: rute, tanggal (boleh fleksibel), jumlah penumpang, prioritas harga atau bagasi.",
  },
  {
    when: "Langkah 2",
    title: "Terima penawaran",
    body: "Kami kirim pilihan maskapai lengkap dengan jam terbang, transit, bagasi, dan harga.",
  },
  {
    when: "Langkah 3",
    title: "Booking & HOLD",
    body: "Kursi kami tahan sampai time limit maskapai. Kamu dapat link bayar yang bisa diteruskan ke orang tua.",
  },
  {
    when: "Langkah 4",
    title: "Bayar",
    body: "Transfer Rupiah atau tunai Pound Mesir di Kairo. Upload bukti di link bayar, kami konfirmasi.",
  },
  {
    when: "Langkah 5",
    title: "Issued, tiket di WA",
    body: "E-ticket PDF dikirim ke WhatsApp dan tersimpan di akunmu. Pengingat dikirim menjelang berangkat.",
  },
];

const voaIncluded = [
  "Pengurusan OK to Board",
  "Mandub menunggu di gate kedatangan",
  "Pendampingan VOA sampai keluar bandara",
  "Status order bisa dilacak online",
  "Upload dokumen & bukti bayar dari akun",
  "Tarif rombongan makin murah",
];

const voaSteps = [
  {
    when: "Setelah tiket ada",
    title: "Kirim dokumen",
    body: "Foto paspor (berlaku minimal 6 bulan) dan tiket masuk & keluar Mesir. Pelajar Mesir tidak wajib tiket keluar.",
  },
  {
    when: "Hari yang sama",
    title: "DP 50%",
    body: "Order langsung diproses setelah DP masuk.",
  },
  {
    when: "3-4 hari kerja",
    title: "OK to Board terbit",
    body: "Dikirim ke WhatsApp dan muncul di akunmu. Tunjukkan saat check-in kalau ditanya visa Mesir.",
  },
  {
    when: "Sebelum berangkat",
    title: "Pelunasan",
    body: "Lunasi sisa 50%. Kirim foto boarding pass, rombongan, dan koper di hari keberangkatan.",
  },
  {
    when: "Tiba di Kairo",
    title: "Dijemput Mandub",
    body: "Mandub menunggu di gate, mengurus VOA, dan menemanimu sampai keluar bandara.",
  },
];

const faqs = [
  {
    q: "Maskapai apa saja yang tersedia?",
    a: "Kami bandingkan beberapa maskapai untuk Jakarta (CGK) ⇄ Kairo (CAI), langsung maupun transit. Pilihan dan harga tergantung tanggal; kirim tanggal rencanamu.",
  },
  {
    q: "Kenapa harga tiket tidak ditampilkan?",
    a: "Harga maskapai berubah tiap hari dan tiap tanggal. Penawaran yang kami kirim lewat WA selalu harga terbaru untuk tanggalmu.",
  },
  {
    q: "Bisa bayar pakai apa?",
    a: "Transfer Rupiah, atau tunai Pound Mesir (EGP) kalau kamu di Kairo. Setiap pembayaran dapat kwitansi digital.",
  },
  {
    q: "Apa itu OK to Board?",
    a: "Persetujuan yang diminta maskapai sebelum penumpang VOA boleh terbang ke Mesir. Tanpa itu kamu bisa ditolak saat check-in.",
  },
  {
    q: "Kalau mau ganti jadwal atau batal?",
    a: "Chat kami. Reschedule dan refund mengikuti aturan maskapai; biayanya kami kabarkan sebelum diproses.",
  },
  {
    q: "Apa itu akun Temantiket?",
    a: "Tempat melihat e-ticket, OK to Board, sisa tagihan, data paspor, dan poin. Masuk lewat link yang kami kirim ke WA, tanpa password.",
  },
];

const navLinks = [
  { href: "#tiket", label: "Tiket pesawat" },
  { href: "#voa", label: "VOA Express" },
  { href: "#lacak", label: "Lacak order" },
  { href: "#faq", label: "FAQ" },
];

/* ---------- small pieces ---------- */

function Icon({
  name,
}: {
  name:
    | "route"
    | "plane"
    | "doc"
    | "wallet"
    | "clock"
    | "users"
    | "gate"
    | "shield"
    | "check";
}) {
  const p = {
    route:
      "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15V9a4 4 0 0 1 4-4h2m6 4v6a4 4 0 0 1-4 4h-2",
    plane:
      "M10.5 21v-2.5L13 17v-4l8 2.5V13l-8-5V3.5a1.5 1.5 0 0 0-3 0V8l-8 5v2.5l8-2.5v4l2.5 1.5V21l-2-.5Z",
    doc: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6m-6 4h4",
    wallet:
      "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7Zm0 0V6a2 2 0 0 1 2-2h10M16 13.5h.01",
    clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    users:
      "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m17 0v-1a4 4 0 0 0-3-3.9M15 4.1a4 4 0 0 1 0 7.8M13.5 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    gate: "M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M4 21h16M9 21v-6h6v6M9 8h6",
    shield:
      "M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4",
    check: "m5 12 4.5 4.5L19 7",
  }[name];
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={p} />
    </svg>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-brand-100">
        <Icon name={icon} />
      </span>
      <div>
        <p className="text-xs text-ink/55">{label}</p>
        <p className="font-medium">{value}</p>
      </div>
    </div>
  );
}

function Included({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-3 rounded-2xl bg-white p-5 ring-1 ring-brand-100 sm:grid-cols-2">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3 text-[15px]">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              aria-hidden
            >
              <path d="m5 12 4.5 4.5L19 7" />
            </svg>
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Itinerary-style timeline: each step opens and closes; the first is open. */
function Timeline({
  steps,
}: {
  steps: { when: string; title: string; body: string }[];
}) {
  return (
    <ol className="relative ml-2 border-l-2 border-brand-100">
      {steps.map((s, i) => (
        <li key={s.title} className="relative pb-2 pl-7 last:pb-0">
          <span
            className="absolute -left-[9px] top-5 h-4 w-4 rounded-full border-[3px] border-brand-500 bg-white"
            aria-hidden
          />
          <details open={i === 0} className="group rounded-xl px-1 py-3">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4">
              <span>
                <span className="block text-xs font-medium text-brand-600">
                  {s.when}
                </span>
                <span className="block text-lg font-semibold leading-snug">
                  {s.title}
                </span>
              </span>
              <svg
                className="mt-3 shrink-0 text-ink/40 transition group-open:rotate-180"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-ink/70">
              {s.body}
            </p>
          </details>
        </li>
      ))}
    </ol>
  );
}

function H2({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="scroll-mt-24 text-2xl font-bold tracking-tight text-ink sm:text-3xl"
    >
      {children}
    </h2>
  );
}

function Photo({
  p,
  className = "",
  sizes,
  priority,
}: {
  p: { src: string; alt: string };
  className?: string;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-brand-100 ${className}`}
    >
      <Image
        src={p.src}
        alt={p.alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover transition duration-700 hover:scale-[1.03]"
      />
    </div>
  );
}

/* ---------- page ---------- */

export default async function Home() {
  const tiers = await loadTiers();
  const ownerWa = process.env.OWNER_WA;
  const waTiket = ownerWa
    ? waLink(
        ownerWa,
        "Assalamualaikum Temantiket, saya mau tanya tiket CGK - CAI.",
      )
    : "/request";
  const waVoa = ownerWa
    ? waLink(
        ownerWa,
        "Assalamualaikum Temantiket, saya mau pesan VOA Mesir Express.",
      )
    : "/request";
  const featured =
    tiers.find(
      (t) => t.minPax <= 2 && (t.maxPax ?? 99) >= 2 && t.rateUsd != null,
    ) ?? tiers.find((t) => t.rateUsd != null);
  const solo = tiers.find((t) => t.minPax === 1 && t.rateUsd != null);
  const cheapest = tiers
    .filter((t) => t.rateUsd != null)
    .sort((a, b) => a.rateUsd! - b.rateUsd!)[0];
  const card = (
    <BookingCard
      featured={featured}
      solo={solo}
      cheapest={cheapest}
      waVoa={waVoa}
    />
  );

  return (
    <div className="bg-white text-[15px] text-ink sm:text-base">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-ink/5 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Temantiket, beranda" className="shrink-0">
            <Logo size={36} />
          </Link>

          <nav
            aria-label="Menu utama"
            className="hidden items-center rounded-full bg-ink/[0.03] p-1 ring-1 ring-ink/5 lg:flex"
          >
            {navLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="rounded-full px-4 py-2 text-sm text-ink/70 transition hover:bg-white hover:text-ink hover:shadow-sm"
              >
                {l.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/akun"
              className="hidden items-center gap-2 text-sm text-ink/70 transition hover:text-ink sm:flex"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" strokeLinecap="round" />
              </svg>
              Akun saya
            </Link>
            <Link
              href="/request"
              className="group inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700 active:scale-[0.98] sm:pl-5 sm:pr-4"
            >
              Pesan tiket
              <svg
                className="hidden transition group-hover:translate-x-0.5 sm:block"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path
                  d="M5 12h14m-5-5 5 5-5 5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>

            {/* Phone menu */}
            <details className="group relative lg:hidden">
              <summary
                aria-label="Buka menu"
                className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full text-ink ring-1 ring-ink/10 transition hover:bg-ink/[0.03] [&::-webkit-details-marker]:hidden"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden
                >
                  <path
                    className="group-open:hidden"
                    d="M4 7h16M4 12h16M4 17h16"
                    strokeLinecap="round"
                  />
                  <path
                    className="hidden group-open:block"
                    d="m6 6 12 12M18 6 6 18"
                    strokeLinecap="round"
                  />
                </svg>
              </summary>
              <div className="absolute right-0 top-12 w-56 rounded-2xl bg-white p-2 shadow-xl shadow-ink/10 ring-1 ring-ink/5">
                {[...navLinks, { href: "/akun", label: "Akun saya" }].map(
                  (l) => (
                    <a
                      key={l.href}
                      href={l.href}
                      className="block rounded-xl px-4 py-2.5 text-sm text-ink/80 hover:bg-ink/[0.04] hover:text-ink"
                    >
                      {l.label}
                    </a>
                  ),
                )}
              </div>
            </details>
          </div>
        </div>
      </header>

      <main>
        {/* Hero: one full-width photo with the title on it */}
        <section className="relative isolate flex min-h-[560px] items-end overflow-hidden bg-ink sm:min-h-[620px] lg:h-[calc(100svh-72px)] lg:max-h-[760px]">
          <Image
            src={photos.pyramids.src}
            alt={photos.pyramids.alt}
            fill
            priority
            sizes="100vw"
            className="-z-10 object-cover object-[60%_center]"
          />
          {/* Scrim so the white text stays readable on the bright sky and sand */}
          <div
            className="absolute inset-0 -z-10 bg-gradient-to-t from-ink/85 via-ink/35 to-ink/5"
            aria-hidden
          />
          <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-32 sm:px-6 sm:pb-14 lg:pb-20">
            <p className="text-sm font-medium text-white/80">
              Spesialis CGK ⇄ CAI · melayani Masisir sejak 2019
            </p>
            <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-6xl">
              Jakarta ⇄ Kairo, tanpa ribet.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
              Tiket pesawat dari berbagai maskapai, plus VOA Mesir Express: OK
              to Board sebelum berangkat dan Mandub yang menjemput di gate
              Bandara Kairo.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/request"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-ink transition hover:bg-brand-50 active:scale-[0.98]"
              >
                Pesan tiket
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden
                >
                  <path
                    d="M5 12h14m-5-5 5 5-5 5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
              <a
                href={waVoa}
                className="rounded-full px-6 py-3 text-sm font-semibold text-white ring-1 ring-white/60 transition hover:bg-white/10 active:scale-[0.98]"
              >
                Pesan VOA Mesir Express
              </a>
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-24 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
          {/* Left column */}
          <div className="min-w-0">
            <p className="max-w-2xl leading-relaxed text-ink/75">
              Semua tetap lewat WhatsApp seperti biasa. Bedanya, sekarang tiket,
              OK to Board, tagihan, dan status ordermu juga tersimpan rapi di
              akun Temantiket.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-5 rounded-2xl bg-white p-5 ring-1 ring-brand-100 sm:grid-cols-4">
              <Stat icon="route" label="Rute" value="CGK ⇄ CAI" />
              <Stat icon="plane" label="Maskapai" value="Multi-maskapai" />
              <Stat icon="doc" label="Tiket" value="PDF via WA" />
              <Stat icon="wallet" label="Bayar" value="IDR / EGP" />
            </div>

            <div className="mt-10 lg:hidden">{card}</div>

            {/* Tiket */}
            <section className="mt-16">
              <H2 id="tiket">Tiket pesawat CGK ⇄ CAI</H2>
              <div className="mt-6 grid gap-6 md:grid-cols-[1.1fr_1fr]">
                <div className="space-y-3 leading-relaxed text-ink/80">
                  <p>
                    Pulang kampung, balik ke Kairo, atau berangkat kuliah
                    pertama kali. Sekali jalan atau pulang-pergi, sendiri atau
                    rombongan. Kami bandingkan maskapai yang terbang di rute ini
                    dan kirim pilihan terbaik untuk tanggalmu.
                  </p>
                  <p>
                    Harga tidak dipajang karena berubah tiap hari. Penawaran
                    yang kamu terima selalu harga terbaru.
                  </p>
                </div>
                <Photo
                  p={photos.cgk}
                  sizes="(min-width:768px) 40vw, 100vw"
                  className="aspect-[4/3]"
                />
              </div>

              <h3 className="mt-10 text-xl font-semibold sm:text-2xl">
                Yang sudah termasuk
              </h3>
              <div className="mt-4">
                <Included items={ticketIncluded} />
              </div>

              <h3 className="mt-10 text-xl font-semibold sm:text-2xl">
                Alur pemesanan
              </h3>
              <div className="mt-4">
                <Timeline steps={ticketSteps} />
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/request"
                  className="rounded-full bg-ink px-6 py-3 text-sm font-medium text-white transition hover:bg-brand-700"
                >
                  Isi form request tiket
                </Link>
                <a
                  href={waTiket}
                  className="rounded-full bg-white px-6 py-3 text-sm font-medium ring-2 ring-ink transition hover:bg-brand-50"
                >
                  Tanya dulu di WhatsApp
                </a>
              </div>
            </section>

            {/* VOA */}
            <section className="mt-20">
              <H2 id="voa">VOA Mesir Express</H2>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <Photo
                  p={photos.arrivals}
                  sizes="(min-width:1024px) 30vw, 50vw"
                  className="aspect-[4/3]"
                />
                <Photo
                  p={photos.wing}
                  sizes="(min-width:1024px) 30vw, 50vw"
                  className="aspect-[4/3]"
                />
              </div>
              <p className="mt-6 max-w-2xl leading-relaxed text-ink/80">
                Untuk yang masuk Mesir dengan Visa on Arrival. Kami urus OK to
                Board sebelum kamu terbang, lalu Mandub kami menunggu di gate
                kedatangan Bandara Kairo, mengurus VOA, dan menemanimu sampai
                keluar.
              </p>

              <div className="mt-8 grid grid-cols-2 gap-5 rounded-2xl bg-white p-5 ring-1 ring-brand-100 sm:grid-cols-4">
                <Stat icon="clock" label="OK to Board" value="3-4 hari kerja" />
                <Stat icon="wallet" label="Pembayaran" value="DP 50%" />
                <Stat icon="gate" label="Penjemputan" value="Di gate CAI" />
                <Stat icon="users" label="Rombongan" value="Lebih murah" />
              </div>

              <h3 className="mt-10 text-xl font-semibold sm:text-2xl">
                Tarif per orang
              </h3>
              <div className="mt-4 overflow-hidden rounded-2xl bg-white ring-1 ring-brand-100">
                <table className="w-full text-left">
                  <thead className="bg-brand-50 text-sm text-ink/60">
                    <tr>
                      <th className="px-5 py-3 font-medium">Paket</th>
                      <th className="px-5 py-3 font-medium">Jumlah</th>
                      <th className="px-5 py-3 text-right font-medium">
                        Harga / orang
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tiers.map((t) => (
                      <tr key={t.label} className="border-t border-brand-100">
                        <td className="px-5 py-4 font-semibold">{t.label}</td>
                        <td className="px-5 py-4 text-ink/70">{paxLabel(t)}</td>
                        <td className="px-5 py-4 text-right text-xl font-bold text-brand-700">
                          {t.rateUsd != null ? `$${t.rateUsd}` : "Nego"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="mt-10 text-xl font-semibold sm:text-2xl">
                Yang sudah termasuk
              </h3>
              <div className="mt-4">
                <Included items={voaIncluded} />
              </div>

              <h3 className="mt-10 text-xl font-semibold sm:text-2xl">
                Perjalananmu
              </h3>
              <div className="mt-4">
                <Timeline steps={voaSteps} />
              </div>
            </section>

            {/* Lacak */}
            <section className="mt-20 rounded-3xl bg-brand-700 p-6 text-white sm:p-10">
              <h2
                id="lacak"
                className="scroll-mt-24 text-2xl font-bold sm:text-3xl"
              >
                Lacak order VOA
              </h2>
              <p className="mt-3 max-w-xl text-white/85">
                Masukkan kode order dari pesan WhatsApp Temantiket untuk melihat
                status OK to Board dan penjemputan.
              </p>
              <form
                action={lacak}
                className="mt-6 flex max-w-lg flex-col gap-3 sm:flex-row"
              >
                <label htmlFor="kode" className="sr-only">
                  Kode order
                </label>
                <input
                  id="kode"
                  name="kode"
                  required
                  placeholder="VOA-2611-AB3K"
                  autoCapitalize="characters"
                  className="min-w-0 flex-1 rounded-full bg-white px-5 py-3 uppercase text-ink outline-none focus:ring-4 focus:ring-sky-brand"
                />
                <button
                  type="submit"
                  className="rounded-full bg-ink px-6 py-3 font-medium transition hover:bg-black active:scale-[0.98]"
                >
                  Lacak
                </button>
              </form>
              <p className="mt-4 text-sm text-white/80">
                Punya akun?{" "}
                <Link href="/akun" className="font-medium underline">
                  Lihat semua order di Akun saya
                </Link>
              </p>
            </section>

            {/* Bayar */}
            <section className="mt-20">
              <H2 id="bayar">Cara bayar</H2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-white p-6 ring-1 ring-brand-100">
                  <p className="text-2xl font-bold text-brand-700">IDR</p>
                  <p className="mt-2 text-ink/75">
                    Transfer bank. Upload bukti di link bayar yang kami kirim,
                    bisa juga dari HP orang tua.
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-6 ring-1 ring-brand-100">
                  <p className="text-2xl font-bold text-brand-700">EGP</p>
                  <p className="mt-2 text-ink/75">
                    Tunai di Kairo. Setiap pembayaran dapat kwitansi digital.
                  </p>
                </div>
              </div>
              <p className="mt-4 flex items-start gap-2 text-sm text-ink/70">
                <span className="mt-0.5 text-brand-600">
                  <Icon name="shield" />
                </span>
                Nomor rekening hanya dari WhatsApp resmi Temantiket atau link
                bayar di temantikets.vercel.app.
              </p>
            </section>

            {/* FAQ */}
            <section className="mt-20">
              <H2 id="faq">Sering ditanya</H2>
              <div className="mt-6 divide-y divide-brand-100 rounded-2xl bg-white px-5 ring-1 ring-brand-100">
                {faqs.map((f) => (
                  <details key={f.q} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                      {f.q}
                      <svg
                        className="shrink-0 text-ink/40 transition group-open:rotate-180"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </summary>
                    <p className="mt-2 max-w-prose leading-relaxed text-ink/70">
                      {f.a}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          </div>

          {/* Booking card (desktop: sticky beside the content; phone: shown after the intro) */}
          <aside
            className="hidden lg:sticky lg:top-24 lg:block lg:self-start"
            aria-label="Pesan VOA Mesir Express"
          >
            {card}
          </aside>
        </div>

        {/* Other services */}
        <OtherServices cheapest={cheapest} />
      </main>
      <Footer waTiket={waTiket} />
    </div>
  );
}

function BookingCard({
  featured,
  solo,
  cheapest,
  waVoa,
}: {
  featured?: VoaTier;
  solo?: VoaTier;
  cheapest?: VoaTier;
  waVoa: string;
}) {
  return (
    <div className="relative rounded-3xl bg-white p-6 pt-10 shadow-xl shadow-brand-700/10 ring-1 ring-brand-100">
      <span className="absolute -top-3 left-6 rounded-md bg-ink px-3 py-1.5 text-center text-xs font-bold leading-tight text-white">
        PALING DICARI
      </span>
      <p className="text-[1.7rem] font-bold leading-tight">VOA Mesir Express</p>
      <p className="mt-1 text-ink/65">OK to Board + dijemput di gate Kairo</p>
      {featured && (
        <p className="mt-5 flex items-end gap-2">
          <span className="text-[2.75rem] font-bold leading-none tracking-tight text-ink">
            ${featured.rateUsd}
          </span>
          <span className="pb-1 text-sm text-ink/55">
            / orang · {featured.label.toLowerCase()} ({paxLabel(featured)})
            {solo && solo !== featured && (
              <>
                <br />
                sendiri ${solo.rateUsd}
                {cheapest &&
                  cheapest !== featured &&
                  `, rombongan mulai $${cheapest.rateUsd}`}
              </>
            )}
          </span>
        </p>
      )}
      <ul className="mt-5 space-y-2 text-[15px]">
        <li className="flex items-center gap-2">
          <span className="text-brand-600">
            <Icon name="clock" />
          </span>
          OK to Board 3-4 hari kerja
        </li>
        <li className="flex items-center gap-2">
          <span className="text-brand-600">
            <Icon name="wallet" />
          </span>
          DP 50%, sisanya setelah OTB terbit
        </li>
      </ul>
      <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-brand-50 p-3 text-center">
        <div>
          <span className="mx-auto block w-fit text-brand-700">
            <Icon name="doc" />
          </span>
          <p className="mt-1 text-sm font-medium">OTB</p>
          <p className="text-xs text-ink/55">Diurus</p>
        </div>
        <div>
          <span className="mx-auto block w-fit text-brand-700">
            <Icon name="gate" />
          </span>
          <p className="mt-1 text-sm font-medium">Mandub</p>
          <p className="text-xs text-ink/55">Di gate</p>
        </div>
        <div>
          <span className="mx-auto block w-fit text-brand-700">
            <Icon name="route" />
          </span>
          <p className="mt-1 text-sm font-medium">Lacak</p>
          <p className="text-xs text-ink/55">Online</p>
        </div>
      </div>
      <a
        href={waVoa}
        className="mt-5 block rounded-full bg-ink py-3.5 text-center font-medium text-white transition hover:bg-brand-700 active:scale-[0.98]"
      >
        Pesan VOA via WhatsApp
      </a>
      <Link
        href="/request"
        className="mt-3 block rounded-full py-3 text-center font-medium text-brand-700 ring-2 ring-brand-500 transition hover:bg-brand-50"
      >
        Request tiket pesawat
      </Link>
    </div>
  );
}

function OtherServices({ cheapest }: { cheapest?: VoaTier }) {
  return (
    <section className="border-t border-brand-100 bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <H2>Mau ke mana?</H2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            {
              p: photos.cgk,
              title: "Jakarta → Kairo",
              sub: "Berangkat kuliah, balik ke Kairo",
              price: "Harga sesuai tanggal",
              href: "/request",
              cta: "Request tiket",
            },
            {
              p: photos.nile,
              title: "Kairo → Jakarta",
              sub: "Pulang kampung, liburan musim panas",
              price: "Harga sesuai tanggal",
              href: "/request",
              cta: "Request tiket",
            },
            {
              p: photos.arrivals,
              title: "VOA Mesir Express",
              sub: "OK to Board + Mandub di gate",
              price: cheapest
                ? `Mulai $${cheapest.rateUsd} / orang`
                : "Tarif per orang",
              href: "#voa",
              cta: "Lihat detail",
            },
          ].map((c) => (
            <article
              key={c.title}
              className="group overflow-hidden rounded-3xl bg-white ring-1 ring-brand-100"
            >
              <Photo
                p={c.p}
                sizes="(min-width:768px) 33vw, 100vw"
                className="aspect-[16/10] !rounded-none"
              />
              <div className="p-5">
                <h3 className="text-lg font-semibold">{c.title}</h3>
                <p className="text-sm text-ink/60">{c.sub}</p>
                <p className="mt-3 font-bold text-brand-700">{c.price}</p>
                <Link
                  href={c.href}
                  className="mt-4 block rounded-full bg-ink py-2.5 text-center text-sm font-medium text-white transition hover:bg-brand-700"
                >
                  {c.cta}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer({ waTiket }: { waTiket: string }) {
  return (
    <footer className="overflow-hidden bg-ink text-white">
      <div className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="flex flex-col gap-4 rounded-2xl bg-white/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Ada rencana ke Kairo atau pulang?</p>
            <p className="text-sm text-white/65">
              Kirim tanggalnya, kami carikan pilihan maskapai.
            </p>
          </div>
          <a
            href={waTiket}
            className="rounded-full bg-white px-6 py-3 text-center text-sm font-medium text-ink transition hover:bg-brand-100"
          >
            Chat WhatsApp
          </a>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-8 text-sm sm:grid-cols-4">
          <div>
            <p className="font-medium">Layanan</p>
            <ul className="mt-3 space-y-2 text-white/70">
              <li>
                <a href="#tiket" className="hover:text-white">
                  Tiket CGK ⇄ CAI
                </a>
              </li>
              <li>
                <a href="#voa" className="hover:text-white">
                  VOA Mesir Express
                </a>
              </li>
              <li>
                <Link href="/request" className="hover:text-white">
                  Request tiket
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-medium">Order kamu</p>
            <ul className="mt-3 space-y-2 text-white/70">
              <li>
                <Link href="/akun" className="hover:text-white">
                  Akun saya
                </Link>
              </li>
              <li>
                <a href="#lacak" className="hover:text-white">
                  Lacak order VOA
                </a>
              </li>
              <li>
                <a href="#bayar" className="hover:text-white">
                  Cara bayar
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-medium">Bantuan</p>
            <ul className="mt-3 space-y-2 text-white/70">
              <li>
                <a href="#faq" className="hover:text-white">
                  FAQ
                </a>
              </li>
              <li>
                <a href={waTiket} className="hover:text-white">
                  WhatsApp
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-medium">Ikuti</p>
            <ul className="mt-3 space-y-2 text-white/70">
              <li>
                <a
                  href="https://instagram.com/temantiket.co"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  Instagram @temantiket.co
                </a>
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-12 text-xs leading-relaxed text-white/55">
          Foto:{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:All_Gizah_Pyramids.jpg"
          >
            All Gizah Pyramids
          </a>{" "}
          oleh Ricardo Liberato (CC BY-SA 2.0);{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:The_Courtyard_of_Al-Azhar_Mosque,_Cairo,_Egypt.jpg"
          >
            The Courtyard of Al-Azhar Mosque
          </a>{" "}
          dan{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:Cairo_skyline,_Nile_River,_Egypt.jpg"
          >
            Cairo skyline, Nile River
          </a>{" "}
          oleh Vyacheslav Argenberg (CC BY 4.0);{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:Soekarno-Hatta_Airport_aerial_view.jpg"
          >
            Soekarno-Hatta Airport aerial view
          </a>{" "}
          oleh Gunawan Kartapranata (CC BY-SA 4.0);{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:FELUCCA_NILE_TRIP_(2).jpg"
          >
            Felucca Nile Trip
          </a>{" "}
          oleh Myousry6666 (CC BY-SA 4.0);{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:Cairo_International_Airport_Arrivals.JPG"
          >
            Cairo International Airport Arrivals
          </a>{" "}
          oleh Ad Meskens (CC BY-SA 3.0);{" "}
          <a
            className="underline"
            href="https://commons.wikimedia.org/wiki/File:Sunset_on_plane_(Unsplash).jpg"
          >
            Sunset on plane
          </a>{" "}
          oleh Jacky Lo (CC0). Semua via Wikimedia Commons.
        </p>
        <p className="mt-4 text-xs text-white/55">
          © {new Date().getFullYear()} Temantiket
        </p>
      </div>
      <p
        aria-hidden
        className="mt-6 select-none whitespace-nowrap text-center font-display text-[20vw] font-extrabold uppercase leading-[0.75] tracking-tight text-white/10"
      >
        Temantiket
      </p>
    </footer>
  );
}
