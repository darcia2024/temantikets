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
import { VoaProcess } from "@/components/voa-process";
import { count, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  DEFAULT_SETTINGS,
  getSettings,
  type Settings,
  type VoaTier,
} from "@/lib/settings";
import { guidePath } from "@/lib/guides";
import { VISA_ALL_IN_NOTE } from "@/lib/visa-policy";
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

const faqs: { q: string; a: string; more?: { href: string; label: string } }[] = [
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
    a: "Visa on Arrival Mesir: transfer Rupiah. Tiket pesawat: transfer Rupiah, atau tunai Pound Mesir (EGP) kalau kamu di Kairo. Setiap pembayaran dapat kwitansi digital. Nomor rekening hanya dari WhatsApp resmi Temantiket atau link bayar di temantiket.app.",
  },
  {
    q: "Apa itu OK to Board?",
    a: "Dokumen persetujuan keberangkatan untuk proses Visa on Arrival. Tim akan mengonfirmasi kebutuhan dan dokumennya sesuai perjalananmu.",
    more: {
      href: guidePath("apa-itu-ok-to-board"),
      label: "Baca panduan OK to Board",
    },
  },
  {
    q: "Maskapai apa saja yang bisa pakai Visa on Arrival Mesir?",
    a: "Visa on Arrival dengan pendampingan Mandub bisa diproses untuk semua maskapai. Pengajuan paling lambat H-5 sebelum kedatangan di Mesir (5 hari kalender, waktu Kairo).",
  },
  {
    q: "Apakah tarif VOA sudah termasuk biaya visa?",
    a: "Sudah. Tarif kami all in: biaya visa, OK to Board, dan pendampingan Mandub di Bandara Kairo. Semua pembayaran ke Temantiket, jadi kamu tidak perlu bayar lagi di bandara.",
  },
  {
    q: "Dokumen apa yang dibutuhkan untuk VOA?",
    a: "Foto paspor (berlaku minimal 6 bulan) dan tiket masuk & keluar Mesir. Belum punya tiket keluar? Bisa pakai tiket void, dan kami menyediakan layanannya. Pelajar Mesir tidak wajib tiket keluar.",
    more: {
      href: guidePath("visa-on-arrival-mesir-untuk-pelajar"),
      label: "Baca panduan visa untuk pelajar",
    },
  },
  {
    q: "Kalau mau ganti jadwal atau batal, bisa refund?",
    a: "Pembayaran yang sudah masuk tidak bisa direfund kalau kamu batal. Ganti jadwal mengikuti aturan maskapai; biayanya kami kabarkan sebelum diproses. Lengkapnya ada di Syarat & Ketentuan di bagian bawah halaman.",
  },
  {
    q: "Apa itu tiket void?",
    a: "Bukti tiket untuk kebutuhan dokumen, misalnya syarat tiket pulang atau keluar. Tiket diterbitkan atas namamu lalu di-void (dibatalkan). Chat kami dengan rute, tanggal, nama sesuai paspor, dan keperluannya.",
  },
  {
    q: "Apa itu Paket Hemat Tiket + VOA?",
    a: "Kalau tiketmu dibeli di Temantiket dan kamu pesan Visa on Arrival Mesir juga, tarif VOA-nya dapat potongan per orang. Bilang saja 'paket hemat' saat chat.",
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

/** Secondary action: plain underlined text, so each block has at most one filled button. */
function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="inline-block py-1 font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 transition-colors hover:decoration-brand-700"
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
        "Assalamualaikum Temantiket, saya mau pesan Visa on Arrival Mesir.",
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
    <div className="bg-white text-[15px] text-ink sm:text-base">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {/* ===== Hero: the destination, with the search box over its lower edge ===== */}
      <div>
        <section className="header-arc relative isolate overflow-hidden bg-ocean text-white">
          {/* Brand blue stays the header colour; the photo fades into it (below the text on phones, to the right on desktop). */}
          <div className="absolute inset-x-0 bottom-0 -z-10 h-[60%] [mask-image:linear-gradient(to_bottom,transparent,black_45%)] sm:left-auto sm:top-0 sm:h-auto sm:w-[64%] sm:[clip-path:inset(0_0_0_2px)] sm:[mask-composite:intersect] sm:[mask-image:linear-gradient(to_right,transparent_3%,black_55%),linear-gradient(to_bottom,transparent_8%,black_42%)]">
            <Image
              src={photos.pyramids.src}
              alt={photos.pyramids.alt}
              fill
              priority
              decoding="sync"
              sizes="(min-width:640px) 64vw, 130vw"
              className="settle object-cover object-[75%_32%] sm:object-[100%_60%]"
            />
          </div>
          <SiteNav logo={<Logo tone="white" size={32} />} waHref={waTiket} />
          <div className="mx-auto max-w-6xl px-4 pb-36 pt-3 sm:px-6 sm:pb-64 sm:pt-14">
            <h1 className="rise text-[1.75rem] font-bold leading-[1.12] tracking-[-0.025em] sm:text-5xl">
              Jakarta ⇄ Kairo.
              <br />
              Tanpa ribet.
            </h1>
            <p className="rise mt-2.5 max-w-md text-sm leading-relaxed sm:mt-4 text-white [--delay:90ms] sm:max-w-sm sm:text-lg">
              Tiket pesawat dan Visa on Arrival Mesir untuk Masisir dan
              keluarga. Pesan, bayar, dan lacak lewat WhatsApp.
            </p>
          </div>
        </section>
        <div className="relative z-10 mx-auto -mt-12 max-w-6xl px-2 sm:-mt-28 sm:px-6">
          <div className="rise rounded-2xl shadow-xl shadow-navy/10 [--delay:180ms]">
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
        {/* ===== Trust: one line, no stat tiles ===== */}
        <p className="mx-auto max-w-6xl px-4 pt-8 text-ink/75 sm:px-6 sm:pt-12 sm:text-lg">
          <strong className="font-semibold text-ink">
            Dipercaya Masisir sejak 2019
            {travelers >= 50 &&
              `, ${travelers.toLocaleString("id-ID")}+ penumpang dilayani`}
            .
          </strong>{" "}
          Spesialis Jakarta ⇄ Kairo.
        </p>

        {/* ===== Tiket: heading and photo left, the four steps as a ruled list right ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-24">
          <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
            <div>
              <Heading id="tiket">
                Tiket pesawat, diurus sampai terbang.
              </Heading>
              <p className="mt-2 max-w-md text-ink/80 sm:mt-4 sm:leading-relaxed">
                Harga tidak dipajang karena berubah tiap hari. Penawaran yang
                kamu terima selalu harga terbaru.
              </p>
              <div className="relative mt-8 hidden aspect-[4/3] overflow-hidden rounded-lg lg:block">
                <Image
                  src={photos.cgk.src}
                  alt={photos.cgk.alt}
                  fill
                  sizes="(min-width:1024px) 500px, 1px"
                  className="object-cover"
                />
              </div>
            </div>
            <div>
              <ol className="divide-y divide-ink/15 border-y border-ink/15">
                {ticketSteps.map((s, i) => (
                  <li
                    key={s.title}
                    className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 py-3.5 sm:grid-cols-[3rem_minmax(0,1fr)] sm:py-6"
                  >
                    <span className="font-bold text-brand-700 sm:text-xl">
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="font-semibold leading-snug sm:text-xl">
                        {s.title}
                      </h3>
                      <p className="mt-0.5 text-sm text-ink/75 sm:mt-1.5 sm:text-base">
                        {s.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 sm:mt-7">
                <PillButton href="/request">Isi form request</PillButton>
                <TextLink href={waTiket}>Tanya di WhatsApp</TextLink>
              </div>
            </div>
          </div>
        </section>

        {/* ===== Untuk siapa: real customer photos with a caption, no cards ===== */}
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-28">
          <Heading>Mahasiswa, keluarga, dan rombongan.</Heading>
          <div className="reveal mt-5 grid gap-6 sm:mt-10 sm:grid-cols-3 sm:gap-6 lg:gap-8">
            {[
              {
                title: "Mahasiswa & maba",
                body: "Berangkat kuliah pertama kali atau balik ke Kairo setelah liburan. Sekalian VOA dan dijemput Mandub di gate.",
                href: "/request",
                cta: "Request tiket",
                img: byFile("mahasiswa-saudi-3"),
              },
              {
                title: "Orang tua & keluarga",
                body: "Menjenguk anak di Kairo atau ikut wisuda. Orang tua bisa bayar sendiri lewat link bayar yang kami kirim.",
                href: waTiket,
                cta: "Tanya di WhatsApp",
                img: byFile("keluarga-wisuda"),
              },
              {
                title: "Rombongan & kekeluargaan",
                body: "Berangkat bareng satu angkatan atau kekeluargaan daerah. Mulai 2 orang, tarif visa US$230 per orang, all in.",
                href: "#voa",
                cta: "Lihat tarif VOA",
                img: byFile("rombongan-1"),
              },
            ].map((c) => (
              <article
                key={c.title}
                className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 sm:block"
              >
                <div className="relative aspect-[4/5] self-start overflow-hidden rounded-lg bg-brand-100">
                  <Image
                    src={c.img.src}
                    alt={c.img.alt}
                    fill
                    sizes="(min-width:640px) 33vw, 240px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <h3 className="font-bold leading-snug sm:mt-4 sm:text-xl">
                    {c.title}
                  </h3>
                  <p className="mb-1.5 mt-0.5 text-sm text-ink/75 sm:mb-3 sm:mt-1.5 sm:text-base">
                    {c.body}
                  </p>
                  <TextLink href={c.href}>{c.cta}</TextLink>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ===== VOA: one full-width blue field; steps and prices sit straight on it ===== */}
        <section
          id="voa"
          className="mt-12 bg-ocean py-12 text-white sm:mt-28 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Heading>Visa on Arrival Mesir, sampai gate Kairo.</Heading>
            <p className="mt-2 max-w-xl text-white/90 sm:mt-4 sm:text-lg">
              Kami urus izinnya sebelum kamu terbang. Begitu mendarat, petugas
              kami (Mandub) menunggu di gate dan menemanimu sampai keluar bandara.
            </p>

            <div className="mt-7 sm:mt-12 lg:grid lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-20">
              <div>
                <h3 className="font-semibold sm:text-xl">
                  Tarif visa 2027, all in
                </h3>
                <ul className="mt-2 divide-y divide-white/25 border-y border-white/25 sm:mt-4">
                  {tiers.map((t) => (
                    <li
                      key={t.label}
                      className="flex items-baseline justify-between gap-4 py-3 sm:py-5"
                    >
                      <span>
                        <span className="font-semibold sm:text-xl">
                          {t.label}
                        </span>
                        <span className="block text-sm text-white/80 sm:ml-2 sm:inline sm:text-base">
                          {paxLabel(t)}
                        </span>
                      </span>
                      <span className="whitespace-nowrap">
                        <span className="text-3xl font-bold tracking-[-0.03em] sm:text-5xl">
                          {t.rateUsd != null ? `$${t.rateUsd}` : "Nego"}
                        </span>
                        {t.rateUsd != null && (
                          <span className="ml-1.5 text-sm text-white/80 sm:text-base">
                            / orang
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4 lg:mt-0">
                <p className="text-sm text-white/90 sm:text-base">
                  Sudah termasuk OK to Board dan pendampingan Mandub. Bisa untuk semua maskapai,
                  pengajuan paling lambat{" "}
                  <span className="whitespace-nowrap">H-5</span> sebelum tiba di
                  Mesir (5 hari kalender, waktu Kairo).
                </p>
                <p className="mt-2 text-sm font-semibold sm:text-base">
                  {VISA_ALL_IN_NOTE}
                </p>
                <div className="mt-4 sm:mt-6">
                  <PillButton href={waVoa}>Pesan VOA via WhatsApp</PillButton>
                </div>
              </div>
            </div>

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
        </section>
        <AirlineMarquee className="border-b border-ink/10 py-5 sm:py-8" />

        {/* ===== Galeri: real VOA customers at Cairo airport ===== */}
        <section className="pt-12 sm:pt-24" aria-labelledby="galeri-voa">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Heading id="galeri-voa">
              Sudah sampai di Kairo, bersama Temantiket.
            </Heading>
            <p className="mt-2 text-ink/80 sm:mt-4">
              Foto asli customer VOA kami di Bandara Internasional Kairo.
              <span className="lg:hidden"> Geser untuk lihat semua.</span>
            </p>
          </div>
          {/* Phone/tablet: swipeable strip. Desktop: a 5-column grid (no sideways scrolling with a mouse). */}
          <ul className="mt-5 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] sm:mt-10 sm:gap-4 sm:scroll-px-6 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-5 lg:gap-x-4 lg:gap-y-8 lg:overflow-visible [&::-webkit-scrollbar]:hidden">
            {voaPhotos.map((p) => (
              <li
                key={p.src}
                className="w-[44%] shrink-0 snap-start sm:w-[30%] lg:w-auto"
              >
                <figure>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-brand-100">
                    <Image
                      src={p.src}
                      alt={p.alt}
                      fill
                      sizes="(min-width:1024px) 220px, (min-width:640px) 30vw, 44vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="mt-1.5 text-sm leading-snug sm:mt-2.5">
                    <span className="font-semibold">{p.tag}</span>
                    <span className="block text-ink/70">{p.trip}</span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>

        {/* ===== Layanan: a price list, not a card grid ===== */}
        <section
          id="layanan"
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-12 sm:px-6 sm:pt-28"
        >
          <Heading>Daftar layanan.</Heading>
          <ul className="mt-4 divide-y divide-ink/15 border-y border-ink/15 sm:mt-8">
            {[
              {
                name: "Tiket pesawat",
                price: "Sesuai tanggal",
                body: "Banyak pilihan maskapai, e-ticket dikirim ke WhatsApp.",
                href: "/request",
              },
              {
                name: "Visa on Arrival Mesir",
                price: cheapest ? `Mulai $${cheapest.rateUsd}/orang` : "Nego",
                body: "All in: biaya visa, OK to Board, dan dijemput di bandara.",
                href: "#voa",
              },
              ...(offers.bundleVoaDiscountUsd > 0
                ? [
                    {
                      name: "Paket hemat Tiket + VOA",
                      price: `Hemat $${offers.bundleVoaDiscountUsd}/orang`,
                      body: "Beli tiket sekalian visanya, tarif visanya dipotong.",
                      href: waLink(
                        ownerWa,
                        `Assalamualaikum Temantiket, saya mau Paket Hemat Tiket + VOA (potongan VOA $${offers.bundleVoaDiscountUsd}/orang).\nBerangkat: \nJumlah orang: `,
                      ),
                    },
                  ]
                : []),
              ...(offers.voidTicketIdr > 0
                ? [
                    {
                      name: "Tiket void",
                      price: rupiah(offers.voidTicketIdr),
                      body: "Bukti tiket keluar untuk dokumen, tidak untuk terbang.",
                      href: waLink(
                        ownerWa,
                        `Assalamualaikum Temantiket, saya mau pesan tiket void (${rupiah(offers.voidTicketIdr)}).\nRute: \nTanggal: \nNama sesuai paspor: \nUntuk keperluan: `,
                      ),
                    },
                  ]
                : []),
            ].map((c) => (
              <li key={c.name}>
                <a
                  href={c.href}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-3.5 md:grid-cols-[17rem_minmax(0,1fr)_12rem] md:items-baseline md:gap-x-8 md:py-6"
                >
                  <h3 className="font-semibold leading-snug underline-offset-4 group-hover:underline sm:text-xl">
                    {c.name}
                  </h3>
                  <span className="whitespace-nowrap text-right font-semibold text-brand-700 sm:text-lg md:order-last">
                    {c.price}
                  </span>
                  <p className="col-span-2 text-sm text-ink/75 sm:text-base md:col-span-1">
                    {c.body}
                  </p>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ===== Testimonials (only real ones, entered by the owner) ===== */}
        {proof.testimonials.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-28">
            <Heading>Kata mereka yang sudah berangkat.</Heading>
            <div className="mt-5 grid gap-6 sm:mt-10 sm:gap-10 md:grid-cols-3">
              {proof.testimonials.map((t) => (
                <figure key={t.name + t.text}>
                  <blockquote className="sm:text-lg">{t.text}</blockquote>
                  <figcaption className="mt-2 text-sm text-ink/70">
                    <span className="font-semibold text-ink">{t.name}</span>
                    {t.info && <span>, {t.info}</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* ===== Ajak teman & jadi agen: two columns of text with a rule between ===== */}
        <section
          id="agen"
          className="mx-auto max-w-6xl scroll-mt-8 px-4 pt-12 sm:px-6 sm:pt-28"
        >
          <Heading>Ajak teman, atau jadi agen.</Heading>
          <div className="mt-4 grid divide-y divide-ink/15 sm:mt-10 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="pb-6 lg:pb-0 lg:pr-14">
              <h3 className="font-semibold sm:text-xl">
                Ajak teman, dapat {rupiah(referralIdr)}
              </h3>
              <p className="mb-2 mt-1 text-sm text-ink/75 sm:mb-4 sm:mt-3 sm:text-base">
                Bagikan kode ajakan dari akunmu. Begitu order pertama temanmu
                jadi, bonus masuk sebagai poin untuk memotong pesanan
                berikutnya.
              </p>
              <TextLink href="/akun/poin">Lihat kode ajakan</TextLink>
            </div>
            <div className="pt-6 lg:pl-14 lg:pt-0">
              <h3 className="font-semibold sm:text-xl">
                Jadi agen, sampai {rupiah(maxAgentIdr)} per penumpang
              </h3>
              <p className="mt-1 text-sm text-ink/75 sm:mt-3 sm:text-base">
                Harga customer tetap normal. Kamu cukup bagikan link, kami yang
                urus semuanya.
              </p>
              <dl className="mb-3 mt-2 text-sm sm:mb-5 sm:mt-4 sm:text-base">
                {[
                  ["Tiket pulang-pergi", rupiah(agent.ticketReturnIdr)],
                  ["Tiket sekali jalan", rupiah(agent.ticketOnewayIdr)],
                  ["Visa on Arrival", `$${agent.voaPerPaxUsd}`],
                ].map(([l, v]) => (
                  <div key={l} className="flex justify-between gap-4 py-1">
                    <dt>{l}</dt>
                    <dd className="font-semibold tabular-nums">{v} / orang</dd>
                  </div>
                ))}
              </dl>
              <TextLink href="/agen">Daftar jadi agen</TextLink>
            </div>
          </div>
        </section>

        {/* ===== FAQ ===== */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 sm:pb-28 sm:pt-28">
          <div className="grid gap-4 sm:gap-10 lg:grid-cols-[1fr_1.8fr] lg:gap-20">
            <div>
              <Heading id="faq">Sering ditanya.</Heading>
              <p className="mt-2 hidden text-ink/80 sm:mt-4 sm:block">
                Masih bingung? <TextLink href={waTiket}>Chat kami</TextLink>
              </p>
            </div>
            <div className="divide-y divide-ink/15 border-y border-ink/15">
              {faqs.map((f) => (
                <details key={f.q} name="faq" className="group py-3 sm:py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold leading-snug sm:text-lg [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden
                      className="shrink-0 text-brand-700 transition-transform group-open:rotate-45 motion-reduce:transition-none"
                    >
                      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                    </svg>
                  </summary>
                  <p className="mt-1.5 max-w-prose text-sm text-ink/80 sm:mt-3 sm:text-base sm:leading-relaxed">
                    {f.a}
                  </p>
                  {f.more && (
                    <p className="mt-1 text-sm sm:text-base">
                      <TextLink href={f.more.href}>{f.more.label}</TextLink>
                    </p>
                  )}
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ===== CTA: full-width photo that runs straight into the footer ===== */}
        <section className="relative isolate overflow-hidden bg-navy text-white">
          <Image
            src={photos.felucca.src}
            alt=""
            fill
            sizes="100vw"
            className="-z-20 object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy/90 via-navy/65 to-navy/20" />
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-28">
            <Heading>Rencana ke Kairo? Kirim tanggalnya.</Heading>
            <p className="mt-2 max-w-md text-white/95 sm:mt-4 sm:text-lg">
              Kami carikan pilihan maskapai dan kirim penawarannya lewat
              WhatsApp, biasanya di hari yang sama.
            </p>
            <div className="mt-5 sm:mt-8">
              <PillButton href="/request">Request tiket</PillButton>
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
