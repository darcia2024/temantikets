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
import { photos } from "@/lib/photos";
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
    a: "Visa Munakhabat Mesir: transfer Rupiah. Tiket pesawat: transfer Rupiah, atau tunai Pound Mesir (EGP) kalau kamu di Kairo. Setiap pembayaran dapat kwitansi digital. Nomor rekening hanya dari WhatsApp resmi Temantiket atau link bayar di temantiket.app.",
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
    a: "Foto paspor (berlaku minimal 6 bulan) dan tiket masuk & keluar Mesir. Belum punya tiket keluar? Bisa pakai tiket void, dan kami menyediakan layanannya. Pelajar Mesir tidak wajib tiket keluar.",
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
      className="scroll-mt-8 text-balance text-[1.375rem] font-bold leading-[1.15] tracking-[-0.022em] sm:text-3xl lg:text-4xl"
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
      className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-center sm:min-h-12 sm:px-6 sm:py-3 text-base font-semibold transition duration-200 active:scale-[0.97] ${BUTTON[tone]}`}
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
          <div className="absolute inset-x-0 bottom-0 -z-10 h-[64%] [mask-image:linear-gradient(to_bottom,transparent,black_45%)] sm:left-auto sm:top-0 sm:h-auto sm:w-[64%] sm:[clip-path:inset(0_0_0_2px)] sm:[mask-composite:intersect] sm:[mask-image:linear-gradient(to_right,transparent_3%,black_55%),linear-gradient(to_bottom,transparent_8%,black_42%)]">
            <Image
              src={photos.pyramids.src}
              alt={photos.pyramids.alt}
              fill
              priority
              decoding="sync"
              sizes="(min-width:640px) 64vw, 130vw"
              className="settle object-cover object-[75%_60%] sm:object-[100%_60%]"
            />
          </div>
          <SiteNav logo={<Logo tone="white" size={32} />} waHref={waTiket} />
          <div className="mx-auto max-w-6xl px-4 pb-48 pt-3 sm:px-6 sm:pb-64 sm:pt-14">
            <h1 className="rise text-[1.75rem] font-bold leading-[1.12] tracking-[-0.025em] sm:text-5xl">
              Jakarta ⇄ Kairo.
              <br />
              Tanpa ribet.
            </h1>
            <p className="rise mt-2.5 max-w-md text-sm leading-relaxed sm:mt-4 text-white [--delay:90ms] sm:max-w-sm sm:text-lg">
              Tiket pesawat dan Visa Munakhabat Mesir untuk Masisir dan
              keluarga. Pesan, bayar, dan lacak lewat WhatsApp.
            </p>
          </div>
        </section>
        <div className="relative z-10 mx-auto -mt-24 max-w-6xl px-2 sm:-mt-28 sm:px-3">
          <div className="rise rounded-3xl shadow-xl shadow-navy/10 [--delay:180ms]">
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
        <section className="mx-auto max-w-6xl px-4 pt-7 sm:px-6 sm:pt-14">
          <h2 className="text-balance text-base font-semibold leading-snug sm:text-xl">
            Dipercaya Masisir sejak 2019, spesialis Jakarta ⇄ Kairo.
          </h2>
          <dl className="reveal mt-3 grid grid-cols-3 gap-3 border-t border-ink/15 pt-3 sm:mt-5 sm:gap-8 sm:pt-5">
            {[
              travelers >= 50
                ? {
                    v: `${travelers.toLocaleString("id-ID")}+`,
                    l: "penumpang dilayani",
                  }
                : { v: "2019", l: "mulai melayani" },
              { v: "CGK ⇄ CAI", l: "rute spesialis" },
              { v: "3-4 hari", l: "kerja sampai OK to Board terbit" },
            ].map((s) => (
              <div
                key={s.l}
                className="flex flex-col-reverse justify-end gap-0.5 sm:gap-1"
              >
                <dt className="text-xs leading-snug text-ink/70 sm:text-base">
                  {s.l}
                </dt>
                <dd className="whitespace-nowrap text-base font-bold tracking-[-0.02em] sm:text-2xl">
                  {s.v}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ===== Tiket: every step visible + photo ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-24">
          <div className="grid max-w-2xl gap-1.5 sm:gap-3">
            <Heading id="tiket">Tiket pesawat, diurus sampai terbang.</Heading>
            <p className="leading-relaxed text-ink/80">
              Sekali jalan atau pulang-pergi, sendiri atau rombongan. Harga
              tidak dipajang karena berubah tiap hari; penawaran yang kamu
              terima selalu harga terbaru.
            </p>
          </div>
          <div className="reveal mt-4 grid gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-2">
            <div className="flex flex-col rounded-3xl bg-white p-4 sm:p-8">
              <ol className="flex-1 divide-y divide-ink/10">
                {ticketSteps.map((s, i) => (
                  <li
                    key={s.title}
                    className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3 py-3 first:pt-0 sm:grid-cols-[2.25rem_minmax(0,1fr)] sm:py-5"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-sm sm:h-8 sm:w-8 font-bold text-navy">
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="text-base font-semibold leading-snug sm:text-lg">
                        {s.title}
                      </h3>
                      <p className="mt-0.5 text-sm text-ink/75 sm:mt-1.5 sm:text-base sm:leading-relaxed">
                        {s.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-1 grid grid-cols-2 gap-2 sm:mt-2 sm:flex sm:flex-wrap sm:gap-2.5">
                <PillButton href="/request">
                  Isi form<span className="hidden sm:inline">&nbsp;request</span>
                </PillButton>
                <PillButton href={waTiket} tone="outline">
                  Tanya<span className="hidden sm:inline">&nbsp;di</span>&nbsp;WhatsApp
                </PillButton>
              </div>
            </div>

            <div className="relative min-h-60 overflow-hidden sm:min-h-[420px] rounded-3xl bg-navy">
              <Image
                src={photos.cgk.src}
                alt={photos.cgk.alt}
                fill
                sizes="(min-width:1024px) 50vw, 100vw"
                className="object-cover"
              />
              {/* mini offer card */}
              <div className="absolute inset-x-2 bottom-2 rounded-2xl bg-white p-3.5 sm:inset-x-5 sm:p-5 sm:bottom-5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-ink/70">Contoh</span>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-100 px-3 py-1 font-semibold text-navy">
                    HOLD s/d 18:00 WIB
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-4 sm:mt-4">
                  <p className="text-xl font-bold tracking-tight">CGK</p>
                  <div className="flex flex-1 items-center gap-2 text-sm text-ink/70">
                    <span className="h-0.5 flex-1 bg-ink/15" />
                    1x transit
                    <span className="h-0.5 flex-1 bg-ink/15" />
                  </div>
                  <p className="text-xl font-bold tracking-tight">CAI</p>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-ink/10 pt-2 text-sm sm:mt-4 sm:pt-4">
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
        <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-24">
          <div className="grid max-w-2xl gap-1.5 sm:gap-3">
            <Heading>Mahasiswa, keluarga, dan rombongan.</Heading>
            <p className="leading-relaxed text-ink/80">
              Dari maba yang pertama kali berangkat sampai keluarga yang
              menjenguk di Kairo.
            </p>
          </div>
          <div className="reveal mt-4 grid gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-3">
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
                className={`grid grid-cols-[minmax(0,1fr)_6.5rem] gap-4 rounded-3xl p-4 sm:grid-cols-2 sm:gap-6 sm:p-6 lg:flex lg:flex-col ${c.card}`}
              >
                <div className="flex flex-1 flex-col items-start">
                  <h3 className="text-lg font-bold leading-snug tracking-[-0.015em] sm:text-xl">
                    {c.title}
                  </h3>
                  <p className="mb-3 mt-1 text-sm sm:mb-5 sm:mt-2 sm:text-base sm:leading-relaxed">
                    {c.body}
                  </p>
                  <div className="mt-auto">
                    <PillButton href={c.href} tone={c.tone}>
                      {c.cta}
                    </PillButton>
                  </div>
                </div>
                <div className="relative min-h-32 overflow-hidden rounded-2xl bg-brand-100 sm:aspect-[4/5]">
                  <Image
                    src={c.img.src}
                    alt={c.img.alt}
                    fill
                    sizes="(min-width:1024px) 340px, (min-width:640px) 45vw, 240px"
                    className="object-cover"
                  />
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ===== VOA: colour band ===== */}
        <div className="p-2 pt-10 sm:p-3 sm:pt-24">
          <section
            id="voa"
            className="scroll-mt-4 rounded-[28px] bg-ocean text-white"
          >
            <div className="mx-auto max-w-6xl px-2 pb-2 pt-7 sm:px-6 sm:py-20">
              <div className="grid max-w-2xl gap-1.5 px-2 sm:gap-3 sm:px-0">
                <Heading>Visa Munakhabat Mesir, sampai gate Kairo.</Heading>
                <p className="leading-relaxed text-white/90">
                  Kami urus OK to Board sebelum kamu terbang, lalu Mandub
                  menunggu di gate kedatangan, mendampingi proses imigrasi, dan
                  menemanimu sampai keluar.
                </p>
              </div>
              <div className="mt-4 sm:mt-10">
                <VoaProcess
                  voidTicket={
                    offers.voidTicketIdr > 0
                      ? {
                          price: rupiah(offers.voidTicketIdr),
                          href: waLink(
                            ownerWa,
                            `Assalamualaikum Temantiket, saya mau pesan tiket void (${rupiah(offers.voidTicketIdr)}) untuk tiket keluar Mesir.\nRute: \nTanggal: \nNama sesuai paspor: `,
                          ),
                        }
                      : undefined
                  }
                />
              </div>

              <div className="mt-2 flex flex-col gap-2.5 rounded-3xl bg-white p-4 text-ink sm:mt-4 sm:flex-row sm:items-center sm:gap-6 sm:px-7 sm:py-5">
                <p className="sm:w-52 sm:shrink-0">
                  <span className="block text-lg font-bold tracking-tight sm:text-xl">
                    Semua maskapai
                  </span>
                  <span className="block text-sm leading-snug text-ink/70 sm:mt-1">
                    Termasuk yang tidak ada di daftar ini.
                  </span>
                </p>
                <AirlineMarquee className="min-w-0 sm:flex-1" />
              </div>

              <div className="reveal mt-2 grid gap-2 sm:mt-4 sm:gap-4 lg:grid-cols-2">
                {/* Left: tariff */}
                <div className="flex flex-col rounded-3xl bg-brand-300 p-4 text-navy sm:p-8">
                  <h3 className="text-lg font-bold tracking-[-0.015em] sm:text-xl">
                    Tarif visa 2027
                  </h3>
                  <ul className="mt-2.5 flex-1 divide-y divide-navy/20 sm:mt-5 border-y border-navy/20">
                    {tiers.map((t) => (
                      <li
                        key={t.label}
                        className="flex items-center justify-between gap-4 py-2.5 sm:py-5"
                      >
                        <span>
                          <span className="block font-semibold leading-snug sm:text-lg">
                            {t.label}
                          </span>
                          <span className="text-sm">{paxLabel(t)}</span>
                        </span>
                        <span className="text-right">
                          <span className="block text-2xl font-bold leading-none tracking-[-0.025em] sm:text-4xl">
                            {t.rateUsd != null ? `$${t.rateUsd}` : "Nego"}
                          </span>
                          {t.rateUsd != null && (
                            <span className="text-sm">per orang</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-sm sm:mt-5 sm:text-base sm:leading-relaxed">
                    Termasuk pendampingan Mandub. Pengajuan paling lambat{" "}
                    <span className="whitespace-nowrap">H-5</span> sebelum kedatangan di
                    Mesir (5 hari kalender, waktu Kairo).
                  </p>
                  <div className="mt-3 grid sm:mt-6 sm:block">
                    <PillButton href={waVoa} tone="navy">
                      Pesan VOA via WhatsApp
                    </PillButton>
                  </div>
                </div>

                {/* Right: tracking example */}
                <div className="rounded-3xl bg-white p-4 text-ink sm:p-8">
                  <h3 className="text-lg font-bold tracking-[-0.015em] sm:text-xl">
                    Lacak sendiri kapan saja
                  </h3>
                  <p className="mt-1 text-sm text-ink/75 sm:mt-2 sm:text-base sm:leading-relaxed">
                    Masukkan kode dari WhatsApp, statusnya langsung kelihatan.
                    Contohnya seperti ini:
                  </p>
                  <p className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3 sm:mt-5 sm:border-y sm:py-3.5">
                    <span className="font-semibold">VOA-DES26-003</span>
                    <span className="text-sm text-ink/70">3 orang</span>
                  </p>
                  {/* Phone: progress bar like the real tracking page; the five steps are already listed above. */}
                  <div className="mt-2.5 sm:hidden">
                    <div className="flex gap-1" aria-hidden>
                      {VOA_STEPS.map((s, i) => (
                        <span
                          key={s.title}
                          className={`h-2 flex-1 rounded-full ${i < 3 ? "bg-navy" : i === 3 ? "bg-brand-300" : "bg-ink/10"}`}
                        />
                      ))}
                    </div>
                    <p className="mt-2 text-sm font-semibold">
                      Langkah 4 dari {VOA_STEPS.length}: {VOA_STEPS[3].title}
                    </p>
                  </div>
                  <ol className="mt-5 hidden sm:block">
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
        <section className="pt-8 sm:pt-24" aria-labelledby="galeri-voa">
          <div className="mx-auto grid max-w-6xl gap-1.5 px-4 sm:gap-3 sm:px-6">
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
          <ul className="mt-4 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] sm:gap-4 sm:scroll-px-6 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-5 lg:gap-x-4 lg:gap-y-8 sm:mt-10 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden">
            {voaPhotos.map((p) => (
              <li
                key={p.src}
                className="w-[40%] shrink-0 snap-start sm:w-[42%] lg:w-auto"
              >
                <figure>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-brand-100 sm:rounded-3xl">
                    <Image
                      src={p.src}
                      alt={p.alt}
                      fill
                      sizes="(min-width:1024px) 220px, (min-width:640px) 42vw, 40vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="mt-1.5 px-1 leading-snug sm:mt-3">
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
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-10 sm:px-6 sm:pt-24"
        >
          <div className="grid max-w-2xl gap-1.5 sm:gap-3">
            <Heading>Semua layanan, satu tim.</Heading>
            <p className="leading-relaxed text-ink/80">
              Pesan, bayar, dan pantau order di akun Temantiket. Masuk lewat
              link yang kami kirim ke WhatsApp, tanpa password.
            </p>
          </div>
          <div className="reveal mt-4 grid gap-2 sm:mt-10 sm:gap-4 md:grid-cols-3">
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
                  className={`group overflow-hidden rounded-3xl bg-white ${c.img ? "grid grid-cols-[6.5rem_minmax(0,1fr)] md:flex md:flex-col" : "flex flex-col md:col-span-full md:flex-row md:items-center"}`}
                >
                  {c.img && (
                    <div className="relative row-span-2 overflow-hidden bg-brand-100 md:aspect-[16/10]">
                      <Image
                        src={c.img.src}
                        alt={c.img.alt}
                        fill
                        sizes="(min-width:768px) 370px, 240px"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none"
                      />
                      {c.badge && (
                        <p className="absolute left-3 top-3 hidden rounded-full bg-white px-3 py-1 text-sm font-semibold text-navy md:block">
                          {c.badge}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex-1 px-4 pb-1 pt-3.5 md:p-6">
                    <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold leading-snug tracking-tight sm:gap-2.5 sm:text-lg">
                      {c.name}
                      {c.badge && (
                        <span
                          className={`rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-navy sm:px-3 sm:py-1 sm:text-sm ${c.img ? "md:hidden" : ""}`}
                        >
                          {c.badge}
                        </span>
                      )}
                    </h3>
                    <p className="mt-1 max-w-2xl text-sm text-ink/75 sm:mt-2 sm:text-base sm:leading-relaxed">
                      {c.body}
                    </p>
                  </div>
                  <span
                    className={`flex items-center gap-1.5 px-4 pb-3.5 text-sm font-semibold text-brand-700 group-hover:underline sm:text-base md:gap-2 md:px-6 md:pb-6 ${c.img ? "" : "md:pt-6"}`}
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
          <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-24">
            <Heading>Kata mereka yang sudah berangkat.</Heading>
            <div className="reveal mt-4 grid gap-2 sm:mt-10 sm:gap-4 md:grid-cols-3">
              {proof.testimonials.map((t) => (
                <figure
                  key={t.name + t.text}
                  className="flex flex-col rounded-3xl bg-white p-4 sm:p-7"
                >
                  <blockquote className="flex-1 leading-relaxed">
                    {t.text}
                  </blockquote>
                  <figcaption className="mt-3 sm:mt-6">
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
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-10 sm:px-6 sm:pt-24"
        >
          <Heading>Ajak teman, atau jadi agen.</Heading>
          <div className="reveal mt-4 grid gap-2 sm:mt-10 sm:gap-4 lg:grid-cols-2">
            <div className="flex flex-col items-start rounded-3xl bg-white p-4 sm:p-8">
              <h3 className="text-base font-bold tracking-tight sm:text-xl">Ajak teman</h3>
              <p className="mt-1.5 text-2xl font-bold leading-none tracking-[-0.025em] sm:mt-4 sm:text-4xl">
                {rupiah(referralIdr)}
              </p>
              <p className="mt-1 text-sm font-semibold sm:mt-2 sm:text-base">
                per teman yang order pertama kali
              </p>
              <p className="mb-3 mt-2 text-sm text-ink/80 sm:mb-7 sm:mt-5 sm:text-base sm:leading-relaxed">
                Bagikan kode ajakan dari akunmu. Begitu order pertama temanmu
                jadi, bonus masuk sebagai poin dan bisa dipakai memotong pesanan
                berikutnya. Kamu juga dapat poin dari setiap tiket dan VOA.
              </p>
              <div className="mt-auto">
                <PillButton href="/akun/poin">Lihat kode ajakan</PillButton>
              </div>
            </div>
            <div className="flex flex-col items-start rounded-3xl bg-navy p-4 text-white sm:p-8">
              <h3 className="text-base font-bold tracking-tight sm:text-xl">
                Jadi agen, sampai
              </h3>
              <p className="mt-1.5 text-2xl font-bold leading-none tracking-[-0.025em] text-brand-300 sm:mt-4 sm:text-4xl">
                {rupiah(maxAgentIdr)}
              </p>
              <p className="mt-1 text-sm font-semibold sm:mt-2 sm:text-base">
                per penumpang, untuk setiap order customermu
              </p>
              <dl className="mt-3 w-full divide-y divide-white/15 text-sm sm:mt-5 sm:text-base border-y border-white/15">
                {[
                  ["Tiket pulang-pergi", `${rupiah(agent.ticketReturnIdr)} / orang`],
                  ["Tiket sekali jalan", `${rupiah(agent.ticketOnewayIdr)} / orang`],
                  ["Visa Munakhabat", `$${agent.voaPerPaxUsd} / orang`],
                ].map(([l, v]) => (
                  <div key={l} className="flex justify-between gap-4 py-2 sm:py-3">
                    <dt className="text-white/85">{l}</dt>
                    <dd className="text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mb-3 mt-2.5 text-sm text-white/85 sm:mb-7 sm:mt-5 sm:text-base sm:leading-relaxed">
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
        <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-24">
          <div className="grid gap-4 sm:gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-14">
            <div>
              <Heading id="faq">Sering ditanya.</Heading>
              <p className="mt-1.5 text-ink/80 sm:mb-6 sm:mt-5 sm:max-w-xs sm:leading-relaxed">
                Yang biasanya ditanyakan Masisir dan orang tua sebelum pesan.
                <span className="hidden sm:inline"> Masih bingung?</span>
              </p>
              {/* Phones get the same button in the block right below the list. */}
              <div className="hidden sm:block">
                <PillButton href={waTiket} tone="outline">
                  Chat kami
                </PillButton>
              </div>
            </div>
            <div className="divide-y divide-ink/10 rounded-3xl bg-white px-4 sm:px-8">
              {faqs.map((f, i) => (
                <details
                  key={f.q}
                  name="faq"
                  open={i === 0}
                  className="group py-2.5 sm:py-5"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold leading-snug [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-100 text-navy sm:h-9 sm:w-9 transition-transform group-open:rotate-45">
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
                  <p className="mt-1.5 max-w-prose text-sm text-ink/80 sm:mt-3 sm:text-base sm:leading-relaxed">
                    {f.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ===== CTA ===== */}
        <section className="px-2 pt-10 sm:px-3 sm:pt-32">
          <div className="relative isolate overflow-hidden rounded-[28px] bg-navy text-white">
            <Image
              src={photos.felucca.src}
              alt=""
              fill
              sizes="100vw"
              className="-z-20 object-cover"
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy/90 via-navy/65 to-navy/20" />
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-24">
              <Heading>Rencana ke Kairo? Kirim tanggalnya.</Heading>
              <p className="mt-2 max-w-md text-white/95 sm:mt-4 sm:leading-relaxed">
                Kami carikan pilihan maskapai dan kirim penawarannya lewat
                WhatsApp, biasanya di hari yang sama.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 sm:mt-7 sm:gap-2.5">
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
