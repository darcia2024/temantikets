import type { Metadata } from "next";
import Image from "next/image";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AirlineMarquee } from "@/components/airline-marquee";
import { Logo } from "@/components/logo";
import { SearchBox } from "@/components/search-box";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { VOA_STEPS, VoaProcess } from "@/components/voa-process";
import { count, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  DEFAULT_SETTINGS,
  getSettings,
  type Settings,
  type VoaTier,
} from "@/lib/settings";
import { waLink } from "@/lib/wa";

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
  skyline: {
    src: "/photos/cairo-skyline-nile-river-egypt.jpg",
    alt: "Kota Kairo dan Sungai Nil",
    title: "Cairo skyline, Nile River, Egypt",
    by: "Vyacheslav Argenberg (CC BY 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:Cairo_skyline,_Nile_River,_Egypt.jpg",
  },
  felucca: {
    src: "/photos/felucca-nile-trip-2.jpg",
    alt: "Perahu felucca di Sungai Nil",
    title: "FELUCCA NILE TRIP (2)",
    by: "Myousry6666 (CC BY-SA 4.0)",
    url: "https://commons.wikimedia.org/wiki/File:FELUCCA_NILE_TRIP_(2).jpg",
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
    a: "Transfer Rupiah, atau tunai Pound Mesir (EGP) kalau kamu di Kairo. Setiap pembayaran dapat kwitansi digital. Nomor rekening hanya dari WhatsApp resmi Temantiket atau link bayar di temantiket.app.",
  },
  {
    q: "Apa itu OK to Board?",
    a: "Dokumen persetujuan keberangkatan untuk proses visa Munakhabat. Tim akan mengonfirmasi kebutuhan dan dokumennya sesuai perjalananmu.",
  },
  {
    q: "Maskapai apa saja yang bisa pakai Visa Munakhabat Mesir?",
    a: "Visa Munakhabat dengan pendampingan Mandub bisa diproses untuk semua maskapai. Pengajuan paling lambat H-5 sebelum kedatangan di Mesir (5 hari kalender, waktu Kairo).",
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
    a: "Kalau tiketmu dibeli di Temantiket dan kamu pesan Visa Munakhabat Mesir juga, tarif VOA-nya dapat potongan per orang. Bilang saja 'paket hemat' saat chat.",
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

/** Section headline: bold but calm, so the photos lead. */
function Heading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="scroll-mt-8 text-balance text-[1.625rem] font-bold leading-[1.15] tracking-[-0.022em] sm:text-3xl lg:text-4xl"
    >
      {children}
    </h2>
  );
}

const BUTTON = {
  sky: "bg-brand-300 text-navy hover:bg-brand-200",
  navy: "bg-navy text-white hover:bg-brand-900",
  outline: "text-navy ring-1 ring-inset ring-navy hover:bg-white",
  outlineLight: "bg-white/10 text-white ring-1 ring-inset ring-white/70 hover:bg-white/20",
};

/** Flat pill button. One `sky` (or `navy` on sky) per block, the rest outline. */
function PillButton({
  href,
  children,
  tone = "sky",
}: {
  href: string;
  children: ReactNode;
  tone?: keyof typeof BUTTON;
}) {
  return (
    <a
      href={href}
      className={`inline-flex min-h-12 items-center justify-center rounded-full px-6 py-3 text-center text-base font-semibold transition-colors ${BUTTON[tone]}`}
    >
      {children}
    </a>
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
        "Assalamualaikum Temantiket, saya mau pesan Visa Munakhabat Mesir.",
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
      knowsAbout: ["Tiket pesawat Jakarta–Kairo", "Visa Munakhabat Mesir"],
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
      {/* ===== Hero: the destination, with the search box over its lower edge ===== */}
      <div className="p-2 sm:p-3">
        <section className="relative isolate overflow-hidden rounded-[28px] bg-ocean text-white">
          {/* Brand blue stays the header colour; the photo fades into it (below the text on phones, to the right on desktop). */}
          <div className="absolute inset-x-0 bottom-0 -z-10 h-[64%] [mask-image:linear-gradient(to_bottom,transparent,black_45%)] sm:left-auto sm:top-0 sm:h-auto sm:w-[64%] sm:[mask-composite:intersect] sm:[mask-image:linear-gradient(to_right,transparent_3%,black_55%),linear-gradient(to_bottom,transparent_8%,black_42%)]">
            <Image
              src={photos.pyramids.src}
              alt={photos.pyramids.alt}
              fill
              priority
              decoding="sync"
              sizes="(min-width:640px) 64vw, 130vw"
              className="object-cover object-[75%_60%] sm:object-[100%_60%]"
            />
          </div>
          <SiteNav logo={<Logo tone="white" size={32} />} waHref={waTiket} />
          <div className="mx-auto max-w-6xl px-4 pb-60 pt-6 sm:px-6 sm:pb-64 sm:pt-14">
            <h1 className="text-[2rem] font-bold leading-[1.12] tracking-[-0.025em] sm:text-5xl">
              Jakarta ⇄ Kairo.
              <br />
              Tanpa ribet.
            </h1>
            <p className="mt-4 max-w-md leading-relaxed text-white sm:max-w-sm sm:text-lg">
              Tiket pesawat dan Visa Munakhabat Mesir untuk Masisir dan
              keluarga. Pesan, bayar, dan lacak lewat WhatsApp.
            </p>
          </div>
        </section>
        <div className="relative z-10 mx-auto -mt-24 max-w-6xl px-2 sm:-mt-28 sm:px-3">
          <div className="rounded-3xl shadow-xl shadow-navy/10">
            <SearchBox
              tiers={tiers}
              ownerWa={ownerWa}
              lacak={lacak}
              bundleDiscountUsd={offers.bundleVoaDiscountUsd}
            />
          </div>
        </div>
      </div>

      <main>
        {/* ===== Trust ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
          <h2 className="text-lg font-semibold sm:text-xl">
            Dipercaya Masisir sejak 2019, spesialis Jakarta ⇄ Kairo.
          </h2>
          <dl className="mt-5 grid gap-4 border-t border-ink/15 pt-5 sm:grid-cols-3 sm:gap-8">
            {[
              travelers >= 50
                ? {
                    v: `${travelers.toLocaleString("id-ID")}+`,
                    l: "penumpang dilayani",
                  }
                : { v: "2019", l: "melayani sejak" },
              { v: "CGK ⇄ CAI", l: "rute spesialis" },
              { v: "3-4 hari", l: "kerja sampai OK to Board terbit" },
            ].map((s) => (
              <div
                key={s.l}
                className="flex flex-row-reverse items-baseline justify-between gap-4 sm:flex-col-reverse sm:justify-end sm:gap-1"
              >
                <dt className="text-right text-sm text-ink/70 sm:text-left sm:text-base">
                  {s.l}
                </dt>
                <dd className="whitespace-nowrap text-xl font-bold tracking-[-0.02em] sm:text-2xl">
                  {s.v}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ===== Tiket: every step visible + photo ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
          <div className="grid max-w-2xl gap-3">
            <Heading id="tiket">Tiket pesawat, diurus sampai terbang.</Heading>
            <p className="leading-relaxed text-ink/80">
              Sekali jalan atau pulang-pergi, sendiri atau rombongan. Harga
              tidak dipajang karena berubah tiap hari; penawaran yang kamu
              terima selalu harga terbaru.
            </p>
          </div>
          <div className="mt-7 grid gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-2">
            <div className="flex flex-col rounded-3xl bg-white p-5 sm:p-8">
              <ol className="flex-1 divide-y divide-ink/10">
                {ticketSteps.map((s, i) => (
                  <li
                    key={s.title}
                    className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3 py-5 first:pt-0"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-sm font-bold text-navy">
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold leading-snug sm:text-lg">
                        {s.title}
                      </h3>
                      <p className="mt-1.5 leading-relaxed text-ink/75">
                        {s.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-2 flex flex-wrap gap-2.5">
                <PillButton href="/request">Isi form request</PillButton>
                <PillButton href={waTiket} tone="outline">
                  Tanya di WhatsApp
                </PillButton>
              </div>
            </div>

            <div className="relative min-h-[420px] overflow-hidden rounded-3xl bg-navy">
              <Image
                src={photos.cgk.src}
                alt={photos.cgk.alt}
                fill
                sizes="(min-width:1024px) 50vw, 100vw"
                className="object-cover"
              />
              {/* mini offer card */}
              <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white p-5 sm:inset-x-5 sm:bottom-5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-ink/70">Contoh</span>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-100 px-3 py-1 font-semibold text-navy">
                    HOLD s/d 18:00 WIB
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-4">
                  <p className="text-xl font-bold tracking-tight">CGK</p>
                  <div className="flex flex-1 items-center gap-2 text-sm text-ink/70">
                    <span className="h-0.5 flex-1 bg-ink/15" />
                    1x transit
                    <span className="h-0.5 flex-1 bg-ink/15" />
                  </div>
                  <p className="text-xl font-bold tracking-tight">CAI</p>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-ink/10 pt-4 text-sm">
                  {[
                    ["Bagasi", "30 kg"],
                    ["E-ticket", "PDF di WA"],
                    ["Bayar", "IDR / EGP"],
                  ].map(([l, v]) => (
                    <div key={l}>
                      <dt className="text-ink/70">{l}</dt>
                      <dd className="font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* ===== Untuk siapa: three colour blocks with real customer photos ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
          <div className="grid max-w-2xl gap-3">
            <Heading>Mahasiswa, keluarga, dan rombongan.</Heading>
            <p className="leading-relaxed text-ink/80">
              Dari maba yang pertama kali berangkat sampai keluarga yang
              menjenguk di Kairo.
            </p>
          </div>
          <div className="mt-7 grid gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-3">
            {[
              {
                title: "Mahasiswa & maba",
                body: "Berangkat kuliah pertama kali atau balik ke Kairo setelah liburan. Sekalian VOA dan dijemput Mandub di gate.",
                href: "/request",
                cta: "Request tiket",
                img: byFile("mahasiswa-saudi-3"),
                card: "bg-brand-300 text-navy",
                tone: "navy" as const,
              },
              {
                title: "Orang tua & keluarga",
                body: "Menjenguk anak di Kairo atau ikut wisuda. Orang tua bisa bayar sendiri lewat link bayar yang kami kirim.",
                href: waTiket,
                cta: "Tanya di WhatsApp",
                img: byFile("keluarga-wisuda"),
                card: "bg-white text-ink",
                tone: "sky" as const,
              },
              {
                title: "Rombongan & kekeluargaan",
                body: "Berangkat bareng satu angkatan atau kekeluargaan daerah. Mulai 2 orang, tarif visa Munakhabat US$230 per orang tanpa minimum rombongan tambahan.",
                href: "#voa",
                cta: "Lihat tarif VOA",
                img: byFile("rombongan-1"),
                card: "bg-navy text-white",
                tone: "sky" as const,
              },
            ].map((c) => (
              <article
                key={c.title}
                className={`flex flex-col gap-6 rounded-3xl p-5 sm:grid sm:grid-cols-2 sm:p-6 lg:flex ${c.card}`}
              >
                <div className="flex flex-1 flex-col items-start">
                  <h3 className="text-xl font-bold leading-snug tracking-[-0.015em]">
                    {c.title}
                  </h3>
                  <p className="mb-5 mt-2 leading-relaxed">{c.body}</p>
                  <div className="mt-auto">
                    <PillButton href={c.href} tone={c.tone}>
                      {c.cta}
                    </PillButton>
                  </div>
                </div>
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-brand-100">
                  <Image
                    src={c.img.src}
                    alt={c.img.alt}
                    fill
                    sizes="(min-width:1024px) 340px, (min-width:640px) 45vw, 92vw"
                    className="object-cover"
                  />
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ===== VOA: colour band ===== */}
        <div className="p-2 pt-16 sm:p-3 sm:pt-24">
          <section
            id="voa"
            className="scroll-mt-4 rounded-[28px] bg-ocean text-white"
          >
            <div className="mx-auto max-w-6xl px-2 py-12 sm:px-6 sm:py-20">
              <div className="grid max-w-2xl gap-3 px-2 sm:px-0">
                <Heading>Visa Munakhabat Mesir, sampai gate Kairo.</Heading>
                <p className="leading-relaxed text-white/90">
                  Kami urus OK to Board sebelum kamu terbang, lalu Mandub
                  menunggu di gate kedatangan, mendampingi proses imigrasi, dan
                  menemanimu sampai keluar.
                </p>
              </div>
              <div className="mt-10 sm:mt-10">
                <VoaProcess />
              </div>

              <div className="mt-2 flex flex-col gap-4 rounded-3xl bg-white p-5 text-ink sm:mt-4 sm:flex-row sm:items-center sm:gap-6 sm:px-7">
                <p className="sm:w-52 sm:shrink-0">
                  <span className="block text-xl font-bold tracking-tight">
                    Semua maskapai
                  </span>
                  <span className="mt-1 block text-sm leading-snug text-ink/70">
                    Termasuk yang tidak ada di daftar ini.
                  </span>
                </p>
                <AirlineMarquee className="min-w-0 sm:flex-1" />
              </div>

              <div className="mt-2 grid gap-2 sm:mt-4 sm:gap-4 lg:grid-cols-2">
                {/* Left: tariff */}
                <div className="flex flex-col rounded-3xl bg-brand-300 p-5 text-navy sm:p-8">
                  <h3 className="text-xl font-bold tracking-[-0.015em]">
                    Tarif visa 2027
                  </h3>
                  <ul className="mt-5 flex-1 divide-y divide-navy/20 border-y border-navy/20">
                    {tiers.map((t) => (
                      <li
                        key={t.label}
                        className="flex items-center justify-between gap-4 py-5"
                      >
                        <span>
                          <span className="block text-lg font-semibold leading-snug">
                            {t.label}
                          </span>
                          <span className="text-sm">{paxLabel(t)}</span>
                        </span>
                        <span className="text-right">
                          <span className="block text-3xl font-bold leading-none tracking-[-0.025em] sm:text-4xl">
                            {t.rateUsd != null ? `$${t.rateUsd}` : "Nego"}
                          </span>
                          {t.rateUsd != null && (
                            <span className="text-sm">per orang</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 leading-relaxed">
                    Termasuk pendampingan Mandub. Pengajuan paling lambat{" "}
                    <span className="whitespace-nowrap">H-5</span> sebelum kedatangan di
                    Mesir (5 hari kalender, waktu Kairo).
                  </p>
                  <div className="mt-6 grid sm:block">
                    <PillButton href={waVoa} tone="navy">
                      Pesan VOA via WhatsApp
                    </PillButton>
                  </div>
                </div>

                {/* Right: tracking example */}
                <div className="rounded-3xl bg-white p-5 text-ink sm:p-8">
                  <h3 className="text-xl font-bold tracking-[-0.015em]">
                    Lacak sendiri kapan saja
                  </h3>
                  <p className="mt-2 leading-relaxed text-ink/75">
                    Masukkan kode dari WhatsApp, statusnya langsung kelihatan.
                    Contohnya seperti ini:
                  </p>
                  <p className="mt-5 flex flex-wrap items-center justify-between gap-2 border-y border-ink/10 py-3.5">
                    <span className="font-semibold">VOA-DES26-003</span>
                    <span className="text-sm text-ink/70">3 orang</span>
                  </p>
                  <ol className="mt-5">
                    {VOA_STEPS.map((s, i) => {
                      const done = i < 3;
                      const current = i === 3;
                      return (
                        <li
                          key={s.title}
                          className="relative flex gap-4 pb-5 last:pb-0"
                        >
                          {i < VOA_STEPS.length - 1 && (
                            <span
                              className={`absolute bottom-0 left-[15px] top-8 w-0.5 ${done ? "bg-navy" : "bg-ink/10"}`}
                            />
                          )}
                          <span
                            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                              done
                                ? "bg-navy text-white"
                                : current
                                  ? "bg-brand-300 text-navy"
                                  : "bg-canvas text-ink/70"
                            }`}
                          >
                            {done ? <Check /> : i + 1}
                          </span>
                          <span className="pt-1">
                            <span
                              className={`block leading-snug ${current ? "font-bold" : "font-medium"}`}
                            >
                              {s.title}
                            </span>
                            <span className="text-sm text-ink/70">
                              {s.when}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* ===== Galeri: real VOA customers at Cairo airport ===== */}
        <section className="pt-16 sm:pt-24" aria-labelledby="galeri-voa">
          <div className="mx-auto grid max-w-6xl gap-3 px-4 sm:px-6">
            <Heading id="galeri-voa">
              Sudah sampai di Kairo, bersama Temantiket.
            </Heading>
            <p className="leading-relaxed text-ink/80">
              Foto asli customer VOA kami di Bandara Internasional Kairo:
              mahasiswa, keluarga, sampai rombongan.
              <span className="lg:hidden"> Geser untuk lihat semua.</span>
            </p>
          </div>
          {/* Phone/tablet: swipeable strip. Desktop: a 5-column grid (no sideways scrolling with a mouse). */}
          <ul className="mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-4 [scrollbar-width:none] sm:gap-4 sm:scroll-px-6 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-5 lg:gap-x-4 lg:gap-y-8 sm:mt-10 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden">
            {voaPhotos.map((p) => (
              <li
                key={p.src}
                className="w-[68%] shrink-0 snap-start sm:w-[42%] lg:w-auto"
              >
                <figure>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-brand-100">
                    <Image
                      src={p.src}
                      alt={p.alt}
                      fill
                      sizes="(min-width:1024px) 220px, (min-width:640px) 42vw, 68vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="mt-3 px-1 leading-snug">
                    <span className="block font-bold">{p.tag}</span>
                    <span className="text-sm text-ink/70">{p.trip}</span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>

        {/* ===== Layanan ===== */}
        <section
          id="layanan"
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-16 sm:px-6 sm:pt-24"
        >
          <div className="grid max-w-2xl gap-3">
            <Heading>Semua layanan, satu tim.</Heading>
            <p className="leading-relaxed text-ink/80">
              Pesan, bayar, dan pantau order di akun Temantiket. Masuk lewat
              link yang kami kirim ke WhatsApp, tanpa password.
            </p>
          </div>
          <div className="mt-7 grid gap-2 sm:mt-10 sm:gap-4 md:grid-cols-3">
            {[
              {
                name: "Tiket pesawat",
                img: photos.wing,
                body: "Multi-maskapai CGK ⇄ CAI. Kursi di-HOLD sampai batas bayar, e-ticket PDF dikirim ke WhatsApp.",
                href: "/request",
                cta: "Pesan tiket",
              },
              {
                name: "Visa Munakhabat Mesir",
                img: photos.arrivals,
                badge: cheapest ? `Mulai $${cheapest.rateUsd}/orang` : undefined,
                body: "OK to Board, DP 50%, dan Mandub di gate Kairo.",
                href: "#voa",
                cta: "Lihat tarif",
              },
              ...(offers.bundleVoaDiscountUsd > 0
                ? [
                    {
                      name: "Paket hemat Tiket + VOA",
                      img: photos.skyline,
                      badge: `Hemat $${offers.bundleVoaDiscountUsd}/orang`,
                      body: `Beli tiket di Temantiket sekalian Visa Munakhabat Mesir, VOA-nya lebih murah $${offers.bundleVoaDiscountUsd} per orang. Satu tim urus dari Jakarta sampai gate Kairo.`,
                      href: waLink(
                        ownerWa,
                        `Assalamualaikum Temantiket, saya mau Paket Hemat Tiket + VOA (potongan VOA $${offers.bundleVoaDiscountUsd}/orang).\nBerangkat: \nJumlah orang: `,
                      ),
                      cta: "Pesan paket",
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
                    },
                  ]
                : []),
            ].map(
              (c: {
                name: string;
                body: string;
                href: string;
                cta: string;
                badge?: string;
                img?: { src: string; alt: string };
              }) => (
                <a
                  key={c.name}
                  href={c.href}
                  className={`group flex flex-col overflow-hidden rounded-3xl bg-white ${c.img ? "" : "md:col-span-full md:flex-row md:items-center"}`}
                >
                  {c.img && (
                    <div className="relative aspect-[16/10] overflow-hidden bg-brand-100">
                      <Image
                        src={c.img.src}
                        alt={c.img.alt}
                        fill
                        sizes="(min-width:768px) 370px, 92vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none"
                      />
                      {c.badge && (
                        <p className="absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-sm font-semibold text-navy">
                          {c.badge}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex-1 p-5 sm:p-6">
                    <h3 className="flex flex-wrap items-center gap-2.5 text-lg font-bold leading-snug tracking-tight">
                      {c.name}
                      {!c.img && c.badge && (
                        <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-semibold text-navy">
                          {c.badge}
                        </span>
                      )}
                    </h3>
                    <p className="mt-2 max-w-2xl leading-relaxed text-ink/75">
                      {c.body}
                    </p>
                  </div>
                  <span
                    className={`flex items-center gap-2 px-5 pb-5 font-semibold text-brand-700 group-hover:underline sm:px-6 sm:pb-6 ${c.img ? "" : "md:pt-6"}`}
                  >
                    {c.cta}
                    <Arrow size={18} />
                  </span>
                </a>
              ),
            )}
          </div>
        </section>

        {/* ===== Testimonials (only real ones, entered by the owner) ===== */}
        {proof.testimonials.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
            <Heading>Kata mereka yang sudah berangkat.</Heading>
            <div className="mt-7 grid gap-2 sm:mt-10 sm:gap-4 md:grid-cols-3">
              {proof.testimonials.map((t) => (
                <figure
                  key={t.name + t.text}
                  className="flex flex-col rounded-3xl bg-white p-5 sm:p-7"
                >
                  <blockquote className="flex-1 leading-relaxed">
                    {t.text}
                  </blockquote>
                  <figcaption className="mt-6">
                    <p className="font-semibold">{t.name}</p>
                    {t.info && <p className="text-sm text-ink/70">{t.info}</p>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* ===== Ajak teman & jadi agen ===== */}
        <section
          id="agen"
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-16 sm:px-6 sm:pt-24"
        >
          <Heading>Ajak teman, atau jadi agen.</Heading>
          <div className="mt-7 grid gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-2">
            <div className="flex flex-col items-start rounded-3xl bg-white p-5 sm:p-8">
              <h3 className="text-xl font-bold tracking-tight">Ajak teman</h3>
              <p className="mt-4 text-3xl font-bold leading-none tracking-[-0.025em] sm:text-4xl">
                {rupiah(referralIdr)}
              </p>
              <p className="mt-2 font-semibold">
                per teman yang order pertama kali
              </p>
              <p className="mb-7 mt-5 leading-relaxed text-ink/80">
                Bagikan kode ajakan dari akunmu. Begitu order pertama temanmu
                jadi, bonus masuk sebagai poin dan bisa dipakai memotong pesanan
                berikutnya. Kamu juga dapat poin dari setiap tiket dan VOA.
              </p>
              <div className="mt-auto">
                <PillButton href="/akun/poin">Lihat kode ajakan</PillButton>
              </div>
            </div>
            <div className="flex flex-col items-start rounded-3xl bg-navy p-5 text-white sm:p-8">
              <h3 className="text-xl font-bold tracking-tight">
                Jadi agen, sampai
              </h3>
              <p className="mt-4 text-3xl font-bold leading-none tracking-[-0.025em] text-brand-300 sm:text-4xl">
                {rupiah(maxAgentIdr)}
              </p>
              <p className="mt-2 font-semibold">
                per penumpang, untuk setiap order customermu
              </p>
              <dl className="mt-5 w-full divide-y divide-white/15 border-y border-white/15">
                {[
                  ["Tiket pulang-pergi", `${rupiah(agent.ticketReturnIdr)} / orang`],
                  ["Tiket sekali jalan", `${rupiah(agent.ticketOnewayIdr)} / orang`],
                  ["Visa Munakhabat", `$${agent.voaPerPaxUsd} / orang`],
                ].map(([l, v]) => (
                  <div key={l} className="flex justify-between gap-4 py-3">
                    <dt className="text-white/85">{l}</dt>
                    <dd className="text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mb-7 mt-5 leading-relaxed text-white/85">
                Harga customer tetap normal. Kamu cukup bagikan link, kami yang
                urus semuanya.
              </p>
              <div className="mt-auto">
                <PillButton href="/agen">Daftar jadi agen</PillButton>
              </div>
            </div>
          </div>
        </section>

        {/* ===== FAQ ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-14">
            <div>
              <Heading id="faq">Sering ditanya.</Heading>
              <p className="mb-6 mt-5 max-w-xs leading-relaxed text-ink/80">
                Yang biasanya ditanyakan Masisir dan orang tua sebelum pesan.
                Masih bingung?
              </p>
              <PillButton href={waTiket} tone="outline">
                Chat kami
              </PillButton>
            </div>
            <div className="divide-y divide-ink/10 rounded-3xl bg-white px-5 sm:px-8">
              {faqs.map((f, i) => (
                <details
                  key={f.q}
                  name="faq"
                  open={i === 0}
                  className="group py-5"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold leading-snug [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-navy transition-transform group-open:rotate-45">
                      <svg
                        width="14"
                        height="14"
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
                  <p className="mt-3 max-w-prose leading-relaxed text-ink/80">
                    {f.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ===== CTA ===== */}
        <section className="px-2 pt-24 sm:px-3 sm:pt-32">
          <div className="relative isolate overflow-hidden rounded-[28px] bg-navy text-white">
            <Image
              src={photos.felucca.src}
              alt=""
              fill
              sizes="100vw"
              className="-z-20 object-cover"
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy/90 via-navy/65 to-navy/20" />
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
              <Heading>Rencana ke Kairo? Kirim tanggalnya.</Heading>
              <p className="mt-4 max-w-md leading-relaxed text-white/95">
                Kami carikan pilihan maskapai dan kirim penawarannya lewat
                WhatsApp, biasanya di hari yang sama.
              </p>
              <div className="mt-7 flex flex-wrap gap-2.5">
                <PillButton href="/request">Request tiket</PillButton>
                <PillButton href={waTiket} tone="outlineLight">
                  Chat WhatsApp
                </PillButton>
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
