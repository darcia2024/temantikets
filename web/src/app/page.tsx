import type { Metadata } from "next";
import Image from "next/image";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SearchBox } from "@/components/search-box";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { TabCard } from "@/components/tab-card";
import { count, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  DEFAULT_SETTINGS,
  getSettings,
  type Settings,
  type VoaTier,
} from "@/lib/settings";
import { waLink } from "@/lib/wa";
import { airlineLogo, VOA_AIRLINES, VOA_AIRLINES_TEXT } from "@/lib/status";

// Tariffs come from settings; refresh the cached page every 10 minutes.
export const revalidate = 600;

export const metadata: Metadata = { alternates: { canonical: "/" } };

async function lacak(formData: FormData) {
  "use server";
  const code = String(formData.get("kode") ?? "")
    .trim()
    .toUpperCase();
  redirect(`/lacak/${encodeURIComponent(code || "-")}`);
}

async function loadSettings(): Promise<Settings> {
  try {
    return await getSettings();
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Passengers who actually flew or were served: issued tickets + paid VOA orders. */
async function countTravelers(): Promise<number> {
  try {
    const db = await getDb();
    const [t] = await db
      .select({ n: count() })
      .from(schema.bookingPassengers)
      .innerJoin(
        schema.bookings,
        eq(schema.bookings.id, schema.bookingPassengers.bookingId),
      )
      .where(
        inArray(schema.bookings.status, [
          "issued",
          "berangkat",
          "selesai",
          "perubahan",
        ]),
      );
    const [v] = await db
      .select({ n: sql<string | null>`sum(${schema.voaOrders.pax})` })
      .from(schema.voaOrders)
      .where(
        inArray(schema.voaOrders.status, ["lunas", "dijemput", "selesai"]),
      );
    return Number(t?.n ?? 0) + Number(v?.n ?? 0);
  } catch {
    return 0;
  }
}

const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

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
    title: "All Gizah Pyramids",
    by: "Ricardo Liberato (CC BY-SA 2.0)",
    url: "https://commons.wikimedia.org/wiki/File:All_Gizah_Pyramids.jpg",
  },
  cgk: {
    src: "/photos/soekarno-hatta-airport-aerial-view.jpg",
    alt: "Bandara Soekarno-Hatta dilihat dari udara",
    title: "Soekarno-Hatta Airport aerial view",
    by: "Gunawan Kartapranata (CC BY-SA 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:Soekarno-Hatta_Airport_aerial_view.jpg",
  },
  arrivals: {
    src: "/photos/cairo-international-airport-arrivals.jpg",
    alt: "Terminal kedatangan Bandara Internasional Kairo",
    title: "Cairo International Airport Arrivals",
    by: "Ad Meskens (CC BY-SA 3.0)",
    url: "https://commons.wikimedia.org/wiki/File:Cairo_International_Airport_Arrivals.JPG",
  },
  wing: {
    src: "/photos/sunset-on-plane-unsplash.jpg",
    alt: "Sayap pesawat saat matahari terbenam",
    title: "Sunset on plane",
    by: "Jacky Lo (CC0)",
    url: "https://commons.wikimedia.org/wiki/File:Sunset_on_plane_(Unsplash).jpg",
  },
};

/** Real VOA customers at Cairo airport (Temantiket's own photos). Captions name the trip, never the person. */
const voa = (file: string, tag: string, trip: string) => ({
  src: `/photos/voa/${file}.jpg`,
  alt: `Customer VOA Temantiket di Bandara Kairo: ${tag.toLowerCase()}, ${trip.toLowerCase()}`,
  tag,
  trip,
});
const voaPhotos = [
  voa("keluarga-umrah-mesir", "Keluarga", "Umrah + Mesir"),
  voa("mahasiswa-indonesia", "Mahasiswa", "Dari Indonesia"),
  voa("rombongan-1", "Rombongan", "Satu rombongan"),
  voa("keluarga-wisuda", "Keluarga", "Menghadiri wisuda"),
  voa("solo-jenguk-anak", "Solo", "Menjenguk anak"),
  voa("mahasiswa-saudi-1", "Mahasiswa", "Dari Saudi"),
  voa("suami-istri-1", "Keluarga", "Trip suami istri"),
  voa("keluarga-business-trip", "Keluarga", "Business trip"),
  voa("rombongan-2", "Rombongan", "Satu rombongan"),
  voa("solo-umrah", "Solo", "Pulang umrah"),
  voa("mahasiswa-saudi-2", "Mahasiswa", "Dari Saudi"),
  voa("suami-istri-2", "Keluarga", "Trip suami istri"),
  voa("mahasiswa-saudi-3", "Mahasiswa", "Dari Saudi"),
  voa("suami-istri-3", "Keluarga", "Trip suami istri"),
  voa("tim-voa", "Tim", "Temantiket VOA Team"),
];
const byFile = (f: string) => voaPhotos.find((p) => p.src.includes(`/${f}.`))!;

const ticketSteps = [
  {
    title: "Kirim request",
    body: "Isi kotak pencarian atau chat WA: rute, tanggal (boleh fleksibel), jumlah penumpang, prioritas harga atau bagasi.",
  },
  {
    title: "Terima penawaran",
    body: "Kami bandingkan beberapa maskapai dan kirim pilihan lengkap: jam terbang, transit, bagasi, dan harga terbaru.",
  },
  {
    title: "Booking & HOLD",
    body: "Kursi ditahan sampai time limit maskapai. Kamu dapat link bayar yang bisa diteruskan ke orang tua.",
  },
  {
    title: "Bayar, lalu tiket terbit",
    body: "Transfer Rupiah atau tunai Pound Mesir di Kairo. E-ticket PDF dikirim ke WhatsApp dan tersimpan di akunmu.",
  },
];

const voaSteps = [
  { when: "Hari 0", title: "Kirim dokumen & DP 50%" },
  { when: "3-4 hari kerja", title: "OK to Board terbit" },
  { when: "Sebelum berangkat", title: "Pelunasan" },
  { when: "Tiba di Kairo", title: "Dijemput Mandub di gate" },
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
    a: "Transfer Rupiah, atau tunai Pound Mesir (EGP) kalau kamu di Kairo. Setiap pembayaran dapat kwitansi digital. Nomor rekening hanya dari WhatsApp resmi Temantiket atau link bayar di temantikets.vercel.app.",
  },
  {
    q: "Apa itu OK to Board?",
    a: "Persetujuan yang diminta maskapai sebelum penumpang VOA boleh terbang ke Mesir. Tanpa itu kamu bisa ditolak saat check-in.",
  },
  {
    q: "Maskapai apa saja yang bisa pakai VOA Mesir Express?",
    a: `Hanya penerbangan ${VOA_AIRLINES_TEXT}. Untuk maskapai lain kami belum bisa mengurus OK to Board dan VOA-nya. Kalau tiketmu belum dibeli, kami bisa carikan tiket dengan salah satu maskapai ini sekalian (paket hemat).`,
  },
  {
    q: "Dokumen apa yang dibutuhkan untuk VOA?",
    a: "Foto paspor (berlaku minimal 6 bulan) dan tiket masuk & keluar Mesir. Pelajar Mesir tidak wajib tiket keluar.",
  },
  {
    q: "Kalau mau ganti jadwal atau batal?",
    a: "Chat kami. Reschedule dan refund mengikuti aturan maskapai; biayanya kami kabarkan sebelum diproses.",
  },
  {
    q: "Apa itu tiket void?",
    a: "Bukti tiket untuk kebutuhan dokumen, misalnya syarat tiket pulang atau keluar. Tiket diterbitkan atas namamu lalu di-void (dibatalkan). Chat kami dengan rute, tanggal, nama sesuai paspor, dan keperluannya.",
  },
  {
    q: "Apa itu Paket Hemat Tiket + VOA?",
    a: "Kalau tiketmu dibeli di Temantiket dan kamu pesan VOA Mesir Express juga, tarif VOA-nya dapat potongan per orang. Bilang saja 'paket hemat' saat chat.",
  },
  {
    q: "Gimana cara jadi agen?",
    a: "Daftar di halaman Jadi agen. Setelah kami setujui, kamu dapat link dan kode agen. Setiap customer yang pesan lewat link/kodemu memberimu komisi per penumpang, bisa dicek di akun dan dicairkan ke rekeningmu.",
  },
  {
    q: "Apa itu akun Temantiket?",
    a: "Tempat melihat e-ticket, OK to Board, sisa tagihan, data paspor, dan poin. Masuk lewat link yang kami kirim ke WA, tanpa password.",
  },
];

/* ---------- small pieces ---------- */

function Arrow({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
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
  );
}

function Check({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden
    >
      <path d="m5 12 4.5 4.5L19 7" strokeLinecap="round" />
    </svg>
  );
}

/** Two-tone heading: dark first line, muted second line. */
function Heading({
  id,
  top,
  bottom,
  light,
  center,
}: {
  id?: string;
  top: ReactNode;
  bottom: ReactNode;
  light?: boolean;
  center?: boolean;
}) {
  return (
    <h2
      id={id}
      className={`scroll-mt-8 text-3xl font-semibold leading-[1.1] tracking-tight sm:text-[2.6rem] ${
        center ? "text-center" : ""
      } ${light ? "text-white" : "text-ink"}`}
    >
      {top}
      <br />
      <span className={light ? "text-white/80" : "text-ink/60"}>{bottom}</span>
    </h2>
  );
}

/** Pill button with a round arrow badge, like the reference. */
function PillButton({
  href,
  children,
  dark,
}: {
  href: string;
  children: ReactNode;
  dark?: boolean;
}) {
  return (
    <a
      href={href}
      className={`group inline-flex items-center gap-3 rounded-full py-1.5 pl-5 pr-1.5 text-sm font-medium transition active:scale-[0.98] ${
        dark
          ? "bg-ink text-white hover:bg-brand-800"
          : "bg-white text-ink hover:bg-brand-50"
      }`}
    >
      {children}
      <span
        className={`grid h-8 w-8 place-items-center rounded-full transition group-hover:translate-x-0.5 ${
          dark ? "bg-white text-ink" : "bg-ink text-white"
        }`}
      >
        <Arrow />
      </span>
    </a>
  );
}

function GlassButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className="inline-flex items-center rounded-full bg-white/10 px-5 py-3 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/20"
    >
      {children}
    </a>
  );
}

/** Small floating status chip around the hero mockup. */
function Chip({
  className = "",
  title,
  sub,
}: {
  className?: string;
  title: string;
  sub: string;
}) {
  return (
    <div
      className={`absolute z-20 hidden items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-2.5 text-left text-ink shadow-xl shadow-ink/20 ring-1 ring-ink/5 backdrop-blur xl:flex ${className}`}
    >
      <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-500 text-white">
        <Check />
      </span>
      <span>
        <span className="block text-[13px] font-semibold leading-tight">
          {title}
        </span>
        <span className="block text-xs text-ink/65">{sub}</span>
      </span>
    </div>
  );
}

/* ---------- page ---------- */

export default async function Home() {
  const [settings, dbTravelers] = await Promise.all([
    loadSettings(),
    countTravelers(),
  ]);
  const tiers = settings.voaTiers;
  const { offers, proof, agent } = settings;
  const travelers = proof.travelersBefore + dbTravelers;
  const referralIdr =
    settings.points.referralBonus * settings.points.pointValueIdr;
  const maxAgentIdr = Math.max(agent.ticketReturnIdr, agent.ticketOnewayIdr);
  // Owner's WhatsApp (0813-1150-6025) unless OWNER_WA says otherwise.
  const ownerWa = process.env.OWNER_WA || "6281311506025";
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
    : "/request?voa=1";
  const priced = tiers.filter((t) => t.rateUsd != null);
  const cheapest = [...priced].sort((a, b) => a.rateUsd! - b.rateUsd!)[0];

  // Structured data so Google understands the business and can show the FAQ.
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "TravelAgency",
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      logo: `${SITE_URL}/icon.png`,
      image: `${SITE_URL}/opengraph-image`,
      telephone: `+${ownerWa}`,
      foundingDate: "2019",
      areaServed: ["Indonesia", "Egypt"],
      knowsAbout: ["Tiket pesawat Jakarta–Kairo", "Visa on Arrival Mesir"],
      priceRange: cheapest?.rateUsd ? `$${cheapest.rateUsd}+` : undefined,
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];

  return (
    <div className="bg-canvas text-[15px] text-ink sm:text-base">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {/* ===== Hero frame ===== */}
      <div className="p-2 sm:p-3">
        <section className="relative isolate overflow-hidden rounded-[28px] bg-ocean text-white">
          <Image
            src={photos.pyramids.src}
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-10 object-cover object-[60%_30%] opacity-[0.14] mix-blend-soft-light"
          />

          <SiteNav logo={<Logo tone="white" size={32} />} waHref={waTiket} />

          <div className="mx-auto max-w-6xl px-4 pb-6 pt-10 text-center sm:px-6 sm:pt-14">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-xs ring-1 ring-white/20 backdrop-blur">
              <span className="rounded-full bg-sky-brand px-2 py-0.5 font-semibold text-ink">
                Baru
              </span>
              Akun member, link bayar & poin ajak teman
            </p>
            <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
              Jakarta ⇄ Kairo.
              <br />
              <span className="text-white/95">Tanpa ribet.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl leading-relaxed text-white/90">
              Tiket pesawat dari berbagai maskapai dan VOA Mesir Express untuk
              Masisir dan keluarga. Pesan, bayar, dan lacak semuanya di satu
              tempat, tetap lewat WhatsApp.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <PillButton href="/request">Pesan tiket</PillButton>
              <GlassButton href="#tiket">Lihat cara kerjanya</GlassButton>
            </div>
          </div>

          {/* Mockup: the search box in a glass frame, with floating status chips */}
          <div className="relative mx-auto max-w-5xl px-3 pb-10 pt-8 sm:px-6 sm:pb-14">
            <Chip
              className="-left-10 top-16"
              title="E-ticket terkirim"
              sub="PDF masuk ke WhatsApp"
            />
            <Chip
              className="-right-12 top-6"
              title="OK to Board terbit"
              sub="VOA-DES26-003 · 3 hari kerja"
            />
            <Chip
              className="-right-6 bottom-6"
              title="Mandub siap di gate"
              sub="Terminal 2 · Bandara Kairo"
            />
            <div className="rounded-[26px] bg-white/15 p-1.5 ring-1 ring-white/25 backdrop-blur sm:p-2.5">
              <SearchBox
                tiers={tiers}
                ownerWa={ownerWa}
                lacak={lacak}
                bundleDiscountUsd={offers.bundleVoaDiscountUsd}
              />
            </div>
          </div>
        </section>
      </div>

      <main>
        {/* ===== Trust row ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <h2 className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
              Dipercaya Masisir sejak 2019
              <br />
              <span className="text-ink/60">
                untuk pulang dan kembali ke Kairo
              </span>
            </h2>
            <dl className="grid grid-cols-3 gap-6 sm:gap-12">
              {[
                travelers >= 50
                  ? {
                      v: `${travelers.toLocaleString("id-ID")}+`,
                      l: "penumpang dilayani",
                    }
                  : { v: "2019", l: "melayani sejak" },
                { v: "CGK ⇄ CAI", l: "rute spesialis" },
                { v: "3-4 hari", l: "OK to Board terbit" },
              ].map((s) => (
                <div key={s.l}>
                  <dt className="whitespace-nowrap text-lg font-semibold tracking-tight sm:text-2xl">
                    {s.v}
                  </dt>
                  <dd className="mt-1 text-xs text-ink/65">{s.l}</dd>
                </div>
              ))}
            </dl>
          </div>
          {/* Phone: tidy wrapping chips. Desktop: one spread-out row with dots. */}
          <div className="mt-10 border-y border-ink/[0.07] py-5">
            <p className="mb-3 text-center text-xs font-medium uppercase tracking-[0.14em] text-ink/60 sm:hidden">
              Cocok untuk
            </p>
            <div className="flex flex-wrap justify-center gap-2 text-[13px] text-ink/75 sm:justify-between sm:gap-x-8 sm:gap-y-3 sm:text-sm">
              {[
                "Mahasiswa Al-Azhar",
                "Maba",
                "Keluarga",
                "Rombongan",
                "Pulang kampung",
                "Kembali ke Kairo",
              ].map((t) => (
                <span
                  key={t}
                  className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-ink/[0.07] sm:bg-transparent sm:p-0 sm:ring-0"
                >
                  <span className="hidden h-1.5 w-1.5 rounded-full bg-brand-500/60 sm:block" />
                  {t}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ===== Tiket: steps list + photo card ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-24 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
            <div>
              <Heading
                id="tiket"
                top="Tiket pesawat,"
                bottom="diurus sampai terbang"
              />
              <p className="mt-5 max-w-md leading-relaxed text-ink/75">
                Sekali jalan atau pulang-pergi, sendiri atau rombongan. Harga
                tidak dipajang karena berubah tiap hari; penawaran yang kamu
                terima selalu harga terbaru.
              </p>
              <ol className="mt-8 space-y-2">
                {ticketSteps.map((s, i) => (
                  <li key={s.title}>
                    <details
                      name="tiket-steps"
                      open={i === 0}
                      className="group rounded-2xl p-4 transition open:bg-white open:shadow-lg open:shadow-ink/5 open:ring-1 open:ring-ink/5"
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-4 [&::-webkit-details-marker]:hidden">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink/[0.04] text-sm font-semibold text-ink/75 group-open:bg-ink group-open:text-white">
                          {i + 1}
                        </span>
                        <span className="font-medium">{s.title}</span>
                      </summary>
                      <p className="mt-2 pl-[52px] text-sm leading-relaxed text-ink/75">
                        {s.body}
                      </p>
                    </details>
                  </li>
                ))}
              </ol>
              <div className="mt-8 flex flex-wrap gap-3">
                <PillButton href="/request" dark>
                  Isi form request
                </PillButton>
                <a
                  href={waTiket}
                  className="inline-flex items-center rounded-full px-5 py-3 text-sm font-medium ring-1 ring-ink/15 transition hover:bg-white"
                >
                  Tanya di WhatsApp
                </a>
              </div>
            </div>

            <div className="relative min-h-[420px] overflow-hidden rounded-[28px] bg-ink">
              <Image
                src={photos.cgk.src}
                alt={photos.cgk.alt}
                fill
                sizes="(min-width:1024px) 50vw, 100vw"
                className="object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
              {/* mini offer card */}
              <div className="absolute inset-x-5 bottom-5 rounded-2xl bg-white/95 p-4 shadow-2xl backdrop-blur sm:inset-x-8 sm:bottom-8">
                <div className="flex items-center justify-between text-xs text-ink/65">
                  <span>Penawaran via WhatsApp</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                    HOLD s/d 18:00 WIB
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold">CGK</p>
                    <p className="text-xs text-ink/65">Jakarta</p>
                  </div>
                  <div className="flex flex-1 items-center gap-2 text-ink/45">
                    <span className="h-px flex-1 bg-current" />
                    <span className="text-xs text-ink/65">1x transit</span>
                    <span className="h-px flex-1 bg-current" />
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold">CAI</p>
                    <p className="text-xs text-ink/65">Kairo</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-ink/5 pt-3 text-xs">
                  <span>
                    <span className="block text-ink/60">Bagasi</span>
                    <span className="font-medium">30 kg</span>
                  </span>
                  <span>
                    <span className="block text-ink/60">E-ticket</span>
                    <span className="font-medium">PDF di WA</span>
                  </span>
                  <span>
                    <span className="block text-ink/60">Bayar</span>
                    <span className="font-medium">IDR / EGP</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== Untuk siapa ===== */}
        <section className="mx-auto max-w-6xl overflow-x-clip px-4 pt-28 sm:px-6">
          <Heading
            center
            top="Mahasiswa, keluarga, rombongan."
            bottom="Satu tim untuk perjalananmu."
          />
          <p className="mx-auto mt-5 max-w-lg text-center text-ink/75">
            Dari maba yang pertama kali berangkat sampai keluarga yang menjenguk
            di Kairo.
          </p>
          <div
            className="relative mx-auto mt-14 flex h-56 max-w-md justify-center sm:h-64"
            aria-hidden
          >
            {[
              byFile("mahasiswa-indonesia"),
              byFile("keluarga-umrah-mesir"),
              byFile("rombongan-1"),
            ].map((p, i) => (
              <div
                key={p.src}
                className={`absolute top-0 h-48 w-40 overflow-hidden rounded-3xl bg-brand-100 shadow-xl ring-4 ring-white sm:h-56 sm:w-48 ${
                  [
                    "-translate-x-[70%] -rotate-[9deg]",
                    "z-10 -translate-y-2",
                    "translate-x-[70%] rotate-[9deg]",
                  ][i]
                }`}
              >
                <Image
                  src={p.src}
                  alt=""
                  fill
                  sizes="200px"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
          <div className="relative z-20 mx-auto -mt-6 max-w-xl">
            <p className="mb-3 text-center text-xs font-medium uppercase tracking-[0.2em] text-ink/60">
              Kami melayani
            </p>
            <TabCard
              items={[
                {
                  label: "Mahasiswa",
                  title: "Mahasiswa & maba",
                  body: "Berangkat kuliah pertama kali atau balik ke Kairo setelah liburan. Sekalian VOA dan dijemput Mandub di gate.",
                  href: "/request",
                  cta: "Request tiket",
                  img: byFile("mahasiswa-saudi-3"),
                },
                {
                  label: "Keluarga",
                  title: "Orang tua & keluarga",
                  body: "Menjenguk anak di Kairo atau ikut wisuda. Orang tua bisa bayar sendiri lewat link bayar yang kami kirim.",
                  href: waTiket,
                  cta: "Tanya di WhatsApp",
                  img: byFile("keluarga-wisuda"),
                },
                {
                  label: "Rombongan",
                  title: "Rombongan & kekeluargaan",
                  body: "Berangkat bareng satu angkatan atau kekeluargaan daerah. Tarif VOA makin murah untuk rombongan.",
                  href: "#voa",
                  cta: "Lihat tarif VOA",
                  img: byFile("rombongan-2"),
                },
              ]}
            />
          </div>
        </section>

        {/* ===== VOA: dark section ===== */}
        <div className="p-2 pt-28 sm:p-3 sm:pt-32">
          <section
            id="voa"
            className="scroll-mt-4 overflow-hidden rounded-[28px] bg-ocean text-white"
          >
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
              <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-end">
                <Heading
                  light
                  top="VOA Mesir Express."
                  bottom="Dari OK to Board sampai gate."
                />
                <p className="text-sm leading-relaxed text-white/85">
                  Untuk yang masuk Mesir dengan Visa on Arrival. Kami urus OK to
                  Board sebelum kamu terbang, lalu Mandub menunggu di gate
                  kedatangan, mengurus VOA, dan menemanimu sampai keluar.
                </p>
              </div>
              <div className="mt-8 flex flex-wrap gap-2">
                {[
                  "OK to Board",
                  "DP 50%",
                  "Mandub di gate",
                  "Lacak online",
                ].map((t, i) => (
                  <span
                    key={t}
                    className={`rounded-full px-4 py-2 text-sm ${i === 0 ? "bg-white font-medium text-ink" : "bg-white/10 text-white/90 ring-1 ring-white/15"}`}
                  >
                    {t}
                  </span>
                ))}
              </div>

              {/* Owner's rule: VOA only for these airlines. */}
              <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-white p-4 text-ink sm:flex-row sm:items-center sm:gap-5 sm:px-5">
                <p className="text-sm font-semibold sm:shrink-0">
                  Khusus penerbangan:
                </p>
                <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  {VOA_AIRLINES.map((a) => (
                    <li
                      key={a}
                      className="grid h-14 place-items-center rounded-xl bg-white px-3 ring-1 ring-ink/10 sm:w-32"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- external logo service */}
                      <img
                        src={airlineLogo(a)}
                        alt={a}
                        width={240}
                        height={80}
                        loading="lazy"
                        className="h-10 w-auto max-w-full object-contain"
                      />
                    </li>
                  ))}
                </ul>
                <p className="text-xs leading-relaxed text-ink/65 sm:ml-auto sm:max-w-56 sm:text-right">
                  Maskapai lain belum bisa kami urus VOA-nya.
                </p>
              </div>

              <div className="mt-8 grid gap-4 rounded-[24px] bg-white/[0.07] p-3 ring-1 ring-white/10 lg:grid-cols-2 lg:p-4">
                {/* Left: tariff */}
                <div className="flex flex-col justify-between rounded-2xl bg-white/[0.06] p-6">
                  <div>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/90">
                      Tarif per orang
                    </span>
                    <ul className="mt-6 divide-y divide-white/10">
                      {tiers.map((t) => (
                        <li
                          key={t.label}
                          className="flex items-center justify-between py-3"
                        >
                          <span>
                            <span className="block font-medium">{t.label}</span>
                            <span className="text-xs text-white/80">
                              {paxLabel(t)}
                            </span>
                          </span>
                          <span className="text-xl font-semibold">
                            {t.rateUsd != null ? `$${t.rateUsd}` : "Nego"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-6">
                    <PillButton href={waVoa}>Pesan VOA via WhatsApp</PillButton>
                  </div>
                </div>

                {/* Right: tracking mockup */}
                <div className="rounded-2xl bg-white p-5 text-ink sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-ink/60">Lacak order</p>
                      <p className="font-semibold">VOA-DES26-003</p>
                      <p className="text-xs text-ink/65">3 orang</p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                      OTB terbit
                    </span>
                  </div>
                  <ol className="mt-6 space-y-0">
                    {voaSteps.map((s, i) => {
                      const done = i < 2;
                      const current = i === 2;
                      return (
                        <li
                          key={s.title}
                          className="relative flex gap-4 pb-5 last:pb-0"
                        >
                          {i < voaSteps.length - 1 && (
                            <span
                              className={`absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5 ${done ? "bg-emerald-400" : "bg-ink/10"}`}
                            />
                          )}
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                              done
                                ? "bg-emerald-500 text-white"
                                : current
                                  ? "bg-white ring-2 ring-brand-500"
                                  : "bg-ink/[0.05]"
                            }`}
                          >
                            {done && <Check />}
                          </span>
                          <span>
                            <span className="block text-sm font-medium">
                              {s.title}
                            </span>
                            <span className="text-xs text-ink/60">
                              {s.when}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="mt-6 rounded-xl bg-ink/[0.03] p-3 text-xs leading-relaxed text-ink/65">
                    Contoh tampilan. Customer melacak order sendiri dengan kode
                    dari WhatsApp, lewat tab Lacak di atas.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ===== Galeri: real VOA customers at Cairo airport ===== */}
        <section className="pt-24" aria-labelledby="galeri-voa">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-[1fr_360px] lg:items-end">
            <Heading
              id="galeri-voa"
              top="Sudah sampai di Kairo."
              bottom="Bersama Temantiket VOA."
            />
            <p className="text-sm leading-relaxed text-ink/75">
              Foto asli customer VOA kami di Bandara Internasional Kairo:
              mahasiswa, keluarga, sampai rombongan.
              <span className="lg:hidden"> Geser untuk lihat semua.</span>
            </p>
          </div>
          {/* Phone/tablet: swipeable strip. Desktop: a 5-column grid (no sideways scrolling with a mouse). */}
          <ul className="mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-4 [scrollbar-width:none] sm:gap-4 sm:scroll-px-6 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-5 lg:gap-x-4 lg:gap-y-8 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden">
            {voaPhotos.map((p) => (
              <li
                key={p.src}
                className="w-[68%] shrink-0 snap-start sm:w-[42%] lg:w-auto"
              >
                <figure>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-brand-100 shadow-lg shadow-ink/10 ring-1 ring-ink/5">
                    <Image
                      src={p.src}
                      alt={p.alt}
                      fill
                      sizes="(min-width:1024px) 220px, (min-width:640px) 42vw, 68vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[13px] leading-snug">
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-ink/[0.07]">
                      {p.tag}
                    </span>
                    <span className="text-ink/75">{p.trip}</span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>

        {/* ===== Layanan ===== */}
        <section
          id="layanan"
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-24 sm:px-6"
        >
          <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-end">
            <Heading top="Semua layanan." bottom="Satu tim Temantiket." />
            <p className="text-sm leading-relaxed text-ink/75">
              Pesan, bayar, dan pantau order di akun Temantiket. Masuk lewat
              link yang kami kirim ke WhatsApp, tanpa password.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                name: "Tiket pesawat",
                body: "Multi-maskapai CGK ⇄ CAI. Kursi di-HOLD sampai batas bayar, e-ticket PDF dikirim ke WhatsApp.",
                href: "/request",
                art: (
                  <div className="flex items-center justify-center gap-3">
                    {["CGK", "CAI"].map((c, i) => (
                      <div key={c} className="flex items-center gap-3">
                        <span className="rounded-xl bg-white px-3 py-2 text-sm font-semibold shadow-sm ring-1 ring-ink/5">
                          {c}
                        </span>
                        {i === 0 && (
                          <span className="text-brand-600">
                            <Arrow size={18} />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ),
              },
              {
                name: "VOA Mesir Express",
                body: cheapest
                  ? `OK to Board, DP 50%, dan Mandub di gate Kairo. Mulai $${cheapest.rateUsd} per orang.`
                  : "OK to Board, DP 50%, dan Mandub di gate Kairo.",
                href: "#voa",
                art: (
                  <div className="flex items-center justify-center gap-2">
                    {["Dokumen", "OTB", "Gate"].map((c, i) => (
                      <span
                        key={c}
                        className={`rounded-xl px-3 py-2 text-xs font-medium shadow-sm ring-1 ring-ink/5 ${i === 2 ? "bg-sky-brand text-ink" : "bg-white"}`}
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                ),
              },
              ...(offers.bundleVoaDiscountUsd > 0
                ? [
                    {
                      name: "Paket hemat Tiket + VOA",
                      badge: `Hemat $${offers.bundleVoaDiscountUsd}/orang`,
                      body: `Beli tiket di Temantiket sekalian VOA Mesir Express, VOA-nya lebih murah $${offers.bundleVoaDiscountUsd} per orang. Satu tim urus dari Jakarta sampai gate Kairo.`,
                      href: waLink(
                        ownerWa,
                        `Assalamualaikum Temantiket, saya mau Paket Hemat Tiket + VOA (potongan VOA $${offers.bundleVoaDiscountUsd}/orang).\nBerangkat: \nJumlah orang: `,
                      ),
                      cta: "Pesan paket",
                      art: (
                        <div className="flex items-center justify-center gap-2">
                          <span className="rounded-xl bg-white px-3 py-2 text-xs font-medium shadow-sm ring-1 ring-ink/5">
                            Tiket
                          </span>
                          <span className="text-lg font-semibold text-ink/45">
                            +
                          </span>
                          <span className="rounded-xl bg-sky-brand px-3 py-2 text-xs font-medium shadow-sm ring-1 ring-ink/5">
                            VOA −${offers.bundleVoaDiscountUsd}
                          </span>
                        </div>
                      ),
                    },
                  ]
                : []),
              ...(offers.voidTicketIdr > 0
                ? [
                    {
                      name: "Tiket void",
                      badge: rupiah(offers.voidTicketIdr),
                      body: "Bukti tiket untuk kebutuhan dokumen (misalnya syarat tiket pulang/keluar). Tiket diterbitkan lalu di-void. Cepat, dikirim lewat WhatsApp.",
                      href: waLink(
                        ownerWa,
                        `Assalamualaikum Temantiket, saya mau pesan tiket void (${rupiah(offers.voidTicketIdr)}).\nRute: \nTanggal: \nNama sesuai paspor: \nUntuk keperluan: `,
                      ),
                      cta: "Pesan tiket void",
                      art: (
                        <div className="mx-auto w-44 rounded-xl bg-white p-3 shadow-sm ring-1 ring-ink/5">
                          <div className="flex items-center justify-between text-[10px] text-ink/60">
                            <span>E-ticket</span>
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
                              VOID
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-semibold">
                            CAI → CGK
                          </p>
                          <p className="text-[10px] text-ink/60">
                            Untuk kebutuhan dokumen
                          </p>
                        </div>
                      ),
                    },
                  ]
                : []),
            ].map(
              (c: {
                name: string;
                body: string;
                href: string;
                art: ReactNode;
                badge?: string;
                cta?: string;
              }) => (
                <article
                  key={c.name}
                  className="flex flex-col rounded-3xl bg-white p-2 ring-1 ring-ink/5"
                >
                  <div className="relative grid h-40 place-items-center rounded-2xl bg-canvas">
                    {c.badge && (
                      <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold text-white">
                        {c.badge}
                      </span>
                    )}
                    {c.art}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="font-semibold">{c.name}</h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-ink/75">
                      {c.body}
                    </p>
                    <a
                      href={c.href}
                      className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
                    >
                      {c.cta ?? "Selengkapnya"} <Arrow size={13} />
                    </a>
                  </div>
                </article>
              ),
            )}
          </div>
        </section>

        {/* ===== Testimonials (only real ones, entered by the owner) ===== */}
        {proof.testimonials.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
            <Heading
              top="Kata mereka."
              bottom="Yang sudah berangkat bareng kami."
            />
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {proof.testimonials.map((t) => (
                <figure
                  key={t.name + t.text}
                  className="flex flex-col rounded-3xl bg-white p-6 ring-1 ring-ink/5"
                >
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="text-brand-500/40"
                    aria-hidden
                  >
                    <path d="M9.5 6C6.5 7 4.5 9.6 4.5 13v5h6v-6H7.6c.3-2 1.5-3.4 3.2-4.1L9.5 6Zm10 0c-3 1-5 3.6-5 7v5h6v-6h-2.9c.3-2 1.5-3.4 3.2-4.1L19.5 6Z" />
                  </svg>
                  <blockquote className="mt-3 flex-1 leading-relaxed text-ink/80">
                    {t.text}
                  </blockquote>
                  <figcaption className="mt-5 border-t border-ink/5 pt-4">
                    <p className="font-semibold">{t.name}</p>
                    {t.info && <p className="text-xs text-ink/65">{t.info}</p>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* ===== Ajak teman & jadi agen ===== */}
        <section
          id="agen"
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-28 sm:px-6"
        >
          <Heading
            top="Ajak teman, dapat bonus."
            bottom="Atau jadi agen, dapat komisi."
          />
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col rounded-3xl bg-white p-6 ring-1 ring-ink/5 sm:p-8">
              <span className="w-fit rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
                Untuk customer
              </span>
              <p className="mt-5 text-3xl font-semibold tracking-tight">
                {rupiah(referralIdr)}
              </p>
              <p className="text-sm text-ink/65">
                per teman yang order pertama kali
              </p>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-ink/75">
                Bagikan kode ajakan dari akunmu. Begitu order pertama temanmu
                jadi, bonus masuk sebagai poin dan bisa dipakai memotong pesanan
                berikutnya. Kamu juga dapat poin dari setiap tiket dan VOA.
              </p>
              <div className="mt-6">
                <PillButton href="/akun/poin" dark>
                  Lihat kode ajakan
                </PillButton>
              </div>
            </div>
            <div className="relative isolate flex flex-col overflow-hidden rounded-3xl bg-ocean-card p-6 text-white sm:p-8">
              <span className="w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/20">
                Program agen
              </span>
              <p className="mt-5 text-3xl font-semibold tracking-tight">
                Sampai {rupiah(maxAgentIdr)}
              </p>
              <p className="text-sm text-white/85">
                per penumpang, untuk setiap order customermu
              </p>
              <ul className="mt-4 flex-1 space-y-1.5 text-sm text-white/90">
                <li>
                  • Tiket pulang-pergi: {rupiah(agent.ticketReturnIdr)} /
                  penumpang
                </li>
                <li>
                  • Tiket sekali jalan: {rupiah(agent.ticketOnewayIdr)} /
                  penumpang
                </li>
                <li>• VOA Mesir Express: ${agent.voaPerPaxUsd} / orang</li>
                <li className="pt-1 text-white/85">
                  Harga customer tetap normal. Kamu cukup bagikan link, kami
                  yang urus semuanya.
                </li>
              </ul>
              <div className="mt-6">
                <PillButton href="/agen">Daftar jadi agen</PillButton>
              </div>
            </div>
          </div>
        </section>

        {/* ===== FAQ ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
            <div>
              <Heading id="faq" top="Sering" bottom="ditanya." />
              <p className="mt-5 max-w-xs text-sm leading-relaxed text-ink/75">
                Yang biasanya ditanyakan Masisir dan orang tua sebelum pesan.
              </p>
              <p className="mt-10 text-sm font-medium">
                Masih ada yang bingung?
              </p>
              <div className="mt-3">
                <PillButton href={waTiket} dark>
                  Chat kami
                </PillButton>
              </div>
            </div>
            <div className="space-y-2.5">
              {faqs.map((f, i) => (
                <details
                  key={f.q}
                  name="faq"
                  open={i === 0}
                  className="group rounded-2xl bg-white px-5 py-4 ring-1 ring-ink/5"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink/[0.04] text-ink/75 transition group-open:rotate-45 group-open:bg-ink group-open:text-white">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        aria-hidden
                      >
                        <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                      </svg>
                    </span>
                  </summary>
                  <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink/75">
                    {f.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ===== CTA banner ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
          <div className="relative isolate overflow-hidden rounded-[28px] bg-ocean-card px-6 py-12 text-white sm:px-12 sm:py-14">
            <Image
              src={photos.wing.src}
              alt=""
              fill
              sizes="100vw"
              className="-z-10 object-cover opacity-20 mix-blend-luminosity"
            />
            <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <Heading
                  light
                  top="Rencana ke Kairo?"
                  bottom="Kirim tanggalnya sekarang."
                />
                <p className="mt-4 max-w-md text-sm leading-relaxed text-white/85">
                  Kami carikan pilihan maskapai dan kirim penawarannya lewat
                  WhatsApp, biasanya di hari yang sama.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <PillButton href="/request">Request tiket</PillButton>
                <GlassButton href={waTiket}>Chat WhatsApp</GlassButton>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter
        credits={
          <>
            Foto via Wikimedia Commons:{" "}
            {Object.values(photos).map((p, i, all) => (
              <span key={p.src}>
                <a href={p.url} target="_blank" rel="noopener noreferrer">
                  {p.title}
                </a>{" "}
                oleh {p.by}
                {i < all.length - 1 ? "; " : "."}
              </span>
            ))}
          </>
        }
      />
    </div>
  );
}
