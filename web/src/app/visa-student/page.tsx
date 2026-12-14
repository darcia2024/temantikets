import type { Metadata } from "next";
import Link from "next/link";
import {
  HelpCard,
  Panel,
  PublicShell,
  Steps,
} from "@/components/public-shell";
import { fmtMoney } from "@/lib/money";
import { studentVisaTime } from "@/lib/business";
import { siteSettings } from "@/lib/site-info";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { STUDENT_VISA_NAME } from "@/lib/student-visa";
import { waLink } from "@/lib/wa";

const describe = (time: string) =>
  `Jasa pengurusan Visa Entry Student Mesir di Jakarta: kirim berkas lewat WhatsApp, proses ${time}, paspor dikirim ke alamatmu.`;

export async function generateMetadata(): Promise<Metadata> {
  const description = describe(studentVisaTime((await siteSettings()).business));
  return {
  title: "Visa Entry Student Mesir",
  description,
  alternates: { canonical: "/visa-student" },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: SITE_NAME,
    title: "Visa Entry Student Mesir",
    description,
    url: "/visa-student",
    images: ["/opengraph-image"],
  },
  };
}
export const revalidate = 600; // the price follows the admin settings

const papers = [
  {
    title: "Foto paspor",
    body: "Halaman data, semua tulisan terbaca dan tidak terpotong.",
  },
  {
    title: "Tadaruj dirasi",
    body: "Yang sudah dilegalisir Wizarah Kharijiyah (Kementerian Luar Negeri Mesir).",
  },
  {
    title: "Pas foto",
    body: "File fotonya saja, tidak perlu dicetak.",
  },
];

const link =
  "font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4 hover:decoration-brand-700";

export default async function VisaStudentPage() {
  const { offers, business } = await siteSettings();
  const time = studentVisaTime(business);
  const price = fmtMoney(offers.studentVisaIdr, "IDR");
  const steps = [
    {
      title: "Kirim berkas lewat WhatsApp",
      body: "Paspor, tadaruj dirasi yang sudah dilegalisir, dan pas foto. Kami cek dulu satu per satu.",
    },
    {
      title: `Bayar ${price}`,
      body: "Setelah berkas lengkap. Sudah termasuk ongkos kirim paspor ke alamatmu.",
    },
    {
      title: "Berkas masuk hari Senin sampai Kamis",
      body: "Kamu dapat kode order untuk melihat prosesnya kapan saja.",
    },
    {
      title: `Visa jadi ${time}`,
      body: "Itu perkiraan kalau berkasnya aman. Kalau ada kendala, tim Temantiket langsung mengabari.",
    },
    {
      title: "Paspor dikirim ke alamatmu",
      body: "Nomor resinya kami kirim lewat WhatsApp dan muncul di halaman lacak.",
    },
  ];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${STUDENT_VISA_NAME} Mesir`,
    description: describe(time),
    url: `${SITE_URL}/visa-student`,
    areaServed: "Indonesia",
    provider: { "@type": "TravelAgency", name: SITE_NAME, url: SITE_URL },
    offers: {
      "@type": "Offer",
      price: offers.studentVisaIdr,
      priceCurrency: "IDR",
    },
  };
  return (
    <PublicShell
      top="Visa Entry Student Mesir."
      bottom="Diurus di Jakarta."
      lead="Cukup kirim file berkasnya. Setelah visa jadi, paspor kami kirim ke alamatmu."
      photo="skyline"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {/* DOM order is the phone order: price first, then papers and steps. */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
        <aside className="lg:col-start-2 lg:row-start-1">
          <div className="rounded-xl bg-brand-200 p-5 text-navy sm:p-7 lg:sticky lg:top-6">
            <p className="font-semibold">Biaya pengurusan</p>
            <p className="mt-1 text-3xl font-bold tracking-[-0.022em] sm:text-4xl">
              {price}
            </p>
            <p className="mt-2">
              Per orang, sudah termasuk ongkos kirim paspor ke alamatmu.
            </p>
            <a
              href={waLink(
                business.ownerWa,
                `Assalamualaikum Temantiket, saya mau urus ${STUDENT_VISA_NAME}.\nNama sesuai paspor: \nKampus: \nAlamat kirim paspor: `,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex min-h-12 items-center justify-center rounded-full bg-navy px-5 font-semibold text-white hover:bg-brand-900"
            >
              Kirim berkas lewat WhatsApp
            </a>
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Panel title="Berkas yang disiapkan">
            <ul className="divide-y divide-ink/15 border-y border-ink/15">
              {papers.map((p) => (
                <li
                  key={p.title}
                  className="py-3 sm:grid sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6 sm:py-4"
                >
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-ink/75">{p.body}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-ink/70">
              Kalau paspor asli atau berkas lain dibutuhkan, kami kabari lewat
              WhatsApp.
            </p>
          </Panel>
          <Panel title="Cara pengurusannya">
            <Steps items={steps} />
            <p className="mt-4">
              Sudah punya kode order?{" "}
              <Link href="/lacak" className={link}>
                Lacak prosesnya
              </Link>
            </p>
          </Panel>
          <Panel title="Sebelum membayar">
            <div className="max-w-prose space-y-3 leading-relaxed text-ink/85">
              <p>
                Visa ini diurus sebelum kamu berangkat. Kalau belum punya
                tadaruj dirasi yang dilegalisir, tanyakan dulu ke kami, mungkin{" "}
                <Link href="/#voa" className={link}>
                  Visa on Arrival
                </Link>{" "}
                lebih cocok untukmu.
              </p>
              <p>
                Keputusan visa ada di otoritas Mesir. Aturan pembayaran dan
                pembatalannya ada di{" "}
                <Link href="/syarat#refund" className={link}>
                  Syarat & Ketentuan
                </Link>
                .
              </p>
            </div>
          </Panel>
          <HelpCard
            title="Ragu berkasmu sudah benar?"
            body="Kirim fotonya dulu, kami bantu cek sebelum kamu membayar."
            waText={`Assalamualaikum Temantiket, saya mau tanya soal berkas ${STUDENT_VISA_NAME}.`}
          />
        </div>
      </div>
    </PublicShell>
  );
}
