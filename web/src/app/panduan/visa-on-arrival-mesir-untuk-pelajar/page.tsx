import Image from "next/image";
import Link from "next/link";
import { GuidePage, type GuideSection } from "@/components/guide-page";
import { guideMetadata, guidePath } from "@/lib/guides";
import { DEFAULT_SETTINGS, getSettings, type Settings } from "@/lib/settings";
import {
  VISA_FEE_DETAIL,
  VISA_FEE_NOTE,
  VISA_NOTICE_DAYS,
} from "@/lib/visa-policy";

const SLUG = "visa-on-arrival-mesir-untuk-pelajar";

export const metadata = guideMetadata(SLUG);
export const revalidate = 600; // prices follow the admin settings, like the homepage

const sections = ({ voaTiers, offers }: Settings): GuideSection[] => [
  {
    id: "siapa",
    title: "Apakah semua WNI bisa memakai Visa on Arrival?",
    body: (
      <>
        <p>
          Jangan menganggapnya pasti. Aturannya bisa berubah, keputusannya ada
          di otoritas Mesir, dan informasi di internet sering tidak sama satu
          dengan yang lain.
        </p>
        <p>
          Cara paling aman adalah dicek dulu sebelum mengeluarkan uang. Kirim
          foto paspor dan rencana tanggalmu ke kami. Kami cek kebutuhannya
          sebelum kamu membayar DP.
        </p>
      </>
    ),
  },
  {
    id: "kenapa-temantiket",
    title: "Yang kamu dapat kalau lewat Temantiket",
    body: (
      <>
        <ul>
          <li>
            <strong>Ditemani di bandara.</strong> Petugas kami menunggu sebelum
            imigrasi. Cocok untuk yang baru pertama ke Mesir atau belum lancar
            bahasa Arab.
          </li>
          <li>
            <strong>Bayar bertahap.</strong> DP 50% dulu, sisanya baru dibayar
            setelah OK to Board terbit.
          </li>
          <li>
            <strong>Prosesnya bisa dipantau.</strong> Kamu dan orang tua di
            rumah bisa melihat statusnya kapan saja dengan kode order.
          </li>
          <li>
            <strong>Tiket dan visa di satu tempat.</strong> Kalau jadwal
            berubah, kamu cukup mengabari satu tim.
          </li>
          <li>
            <strong>Berpengalaman sejak 2019.</strong> Kami melayani rute
            Jakarta-Kairo untuk Masisir dan keluarganya. Foto customer di
            Bandara Kairo bisa kamu lihat di{" "}
            <Link href="/#galeri-voa">galeri kami</Link>.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "dokumen",
    title: "Dokumen yang disiapkan",
    body: (
      <>
        <ul>
          <li>
            <strong>Foto paspor.</strong> Masih berlaku minimal 6 bulan. Foto
            halaman datanya sampai semua tulisan terbaca, tanpa pantulan cahaya.
          </li>
          <li>
            <strong>Tiket pesawat ke Mesir.</strong> Nama di tiket harus sama
            persis dengan paspor.
          </li>
          <li>
            <strong>Tiket keluar dari Mesir.</strong> Pelajar di Mesir tidak
            wajib. Kalau kamu baru mau mulai kuliah, tanyakan dulu ke kami.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "langkah",
    title: "Urutannya dari awal sampai tiba",
    body: (
      <ol>
        <li>
          <strong>Kirim dokumen lewat WhatsApp.</strong> Kami cek, lalu kamu
          dapat kode order untuk <Link href="/lacak">melacak prosesnya</Link>.
        </li>
        <li>
          <strong>Bayar DP 50%.</strong> Transfer dalam Rupiah setelah dokumen
          lengkap. Nomor rekening hanya dari WhatsApp resmi Temantiket atau
          halaman bayar di temantiket.app.
        </li>
        <li>
          <strong>Kami urus OK to Board.</strong> Biasanya 3-4 hari kerja
          setelah DP masuk. Surat ini yang kamu tunjukkan saat check-in.{" "}
          <Link href={guidePath("apa-itu-ok-to-board")}>
            Baca penjelasan OK to Board
          </Link>
          .
        </li>
        <li>
          <strong>Lunasi sisa 50%.</strong> Setelah OK to Board terbit, sebelum
          berangkat.
        </li>
        <li>
          <strong>Dijemput di Bandara Kairo.</strong> Petugas kami (Mandub)
          menunggu sebelum antrean imigrasi. Temui dia dulu, jangan langsung
          antre. Kamu ditemani sampai keluar bandara.
        </li>
      </ol>
    ),
  },
  {
    id: "waktu",
    title: "Kapan harus mulai mengurus?",
    body: (
      <>
        <p>
          Paling lambat H-{VISA_NOTICE_DAYS} sebelum tiba di Mesir, dihitung
          hari kalender dengan waktu Kairo. Contohnya, kalau kamu tiba tanggal
          20, dokumen lengkap harus sudah masuk paling lambat tanggal{" "}
          {20 - VISA_NOTICE_DAYS}.
        </p>
        <p>
          Itu batas akhir, bukan waktu yang disarankan. Proses OK to Board
          dihitung hari kerja, jadi libur panjang bisa membuatnya lebih lama.
          Lebih aman kirim dokumen begitu tiketmu sudah pasti.
        </p>
      </>
    ),
  },
  {
    id: "biaya",
    title: "Berapa biayanya?",
    body: (
      <>
        <p>
          Ada dua biaya yang terpisah.{" "}
          <strong>Pertama, jasa Temantiket:</strong> OK to Board dan
          pendampingan Mandub, dengan tarif 2027:
        </p>
        <dl className="divide-y divide-ink/15 border-y border-ink/15">
          {voaTiers.map((t) => (
            <div
              key={t.label}
              className="flex items-baseline justify-between gap-4 py-3"
            >
              <dt>{t.label}</dt>
              <dd className="whitespace-nowrap font-semibold text-ink">
                {t.rateUsd != null ? `US$${t.rateUsd} / orang` : "Tanya kami"}
              </dd>
            </div>
          ))}
        </dl>
        <p>
          <strong>Kedua, biaya visanya sendiri.</strong> Ini tidak termasuk
          tarif kami dan kamu bayar sendiri di Bandara Kairo. {VISA_FEE_DETAIL}{" "}
          Nominalnya bisa berubah, jadi siapkan uang tunai dolar yang cukup.
        </p>
        <p>
          Jasa kami dibayar dalam Rupiah.
          {offers.bundleVoaDiscountUsd > 0 &&
            ` Kalau tiket pesawatnya juga dibeli di Temantiket, tarif jasanya dipotong US$${offers.bundleVoaDiscountUsd} per orang.`}{" "}
          Pembayaran yang sudah masuk tidak bisa direfund kalau kamu batal, jadi
          baca dulu <Link href="/syarat#refund">aturan refund</Link>.
        </p>
      </>
    ),
  },
  {
    id: "tiba",
    title: "Di Bandara Kairo",
    body: (
      <>
        <ul>
          <li>Nyalakan HP dan buka WhatsApp begitu turun dari pesawat.</li>
          <li>
            Siapkan paspor dan OK to Board di tas yang mudah dijangkau, bukan di
            bagasi.
          </li>
          <li>Siapkan uang tunai dolar untuk membayar visa.</li>
          <li>Temui Mandub sebelum masuk antrean imigrasi.</li>
          <li>Periksa lagi paspormu sebelum meninggalkan area imigrasi.</li>
        </ul>
        <figure>
          <Image
            src="/photos/voa/mahasiswa-indonesia.jpg"
            alt="Tiga mahasiswa Indonesia dengan koper di depan papan jadwal Bandara Kairo"
            width={960}
            height={1200}
            sizes="(min-width:640px) 24rem, 100vw"
            className="w-full max-w-sm rounded-lg"
          />
          <figcaption className="mt-2 text-sm text-ink/70">
            Mahasiswa dari Indonesia, customer Temantiket di Bandara Kairo.
          </figcaption>
        </figure>
      </>
    ),
  },
  {
    id: "izin-tinggal",
    title: "Setelah sampai: izin tinggal pelajar",
    body: (
      <p>
        Visa on Arrival dipakai untuk masuk Mesir, bukan izin tinggal untuk
        kuliah. Izin tinggal pelajar diurus terpisah di Mesir. Tanyakan syarat
        dan batas waktunya ke kampus, KBRI Kairo, atau organisasi pelajar
        Indonesia begitu kamu tiba, supaya tidak melewati masa berlaku visa.
      </p>
    ),
  },
];

export default async function VoaStudentGuide() {
  const settings = await getSettings().catch(() => DEFAULT_SETTINGS);
  const rates = settings.voaTiers.flatMap((t) => t.rateUsd ?? []);
  const cheapest = rates.length > 0 ? Math.min(...rates) : null;
  return (
    <GuidePage
      slug={SLUG}
      photo="arrivals"
      answer={
        <p>
          Siapkan foto paspor dan tiket pesawat, lalu kirim paling lambat{" "}
          {VISA_NOTICE_DAYS} hari sebelum tiba di Mesir. Sebelum terbang, kamu
          perlu OK to Board dulu. Visanya diurus saat kamu mendarat di Kairo.
        </p>
      }
      offer={
        <>
          <strong>Tidak mau repot?</strong> Temantiket mengurus OK to Board dan
          menjemputmu di Bandara Kairo
          {cheapest != null && <>, mulai US${cheapest} per orang</>}.{" "}
          {VISA_FEE_NOTE}
        </>
      }
      sections={sections(settings)}
      cta={{
        title: "Berangkat ke Kairo tanpa bingung urus visa",
        body: "Kirim foto paspor dan rencana tanggalmu. Kami cek dokumennya dulu, baru kamu putuskan mau lanjut atau tidak.",
        label: "Urus visa lewat WhatsApp",
        waText:
          "Assalamualaikum Temantiket, saya pelajar dan mau tanya Visa on Arrival Mesir.\nRencana tiba di Kairo: \nJumlah orang: ",
      }}
    />
  );
}
