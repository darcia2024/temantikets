import Link from "next/link";
import { GuidePage, type GuideSection } from "@/components/guide-page";
import { guideMetadata, guidePath } from "@/lib/guides";
import { otbTime, type Business } from "@/lib/business";
import { siteInfo } from "@/lib/site-info";

const SLUG = "apa-itu-ok-to-board";

export const metadata = guideMetadata(SLUG);

const sections = (b: Business): GuideSection[] => [
  {
    id: "kenapa",
    title: "Kenapa perlu OK to Board?",
    body: (
      <>
        <p>
          Dengan Visa on Arrival, visamu baru diurus setelah mendarat di Kairo.
          Artinya, saat check-in kamu belum punya visa yang bisa ditunjukkan.
        </p>
        <p>
          Maskapai memeriksa dokumen setiap penumpang sebelum berangkat, dan
          penumpang yang dokumennya dianggap kurang bisa ditolak naik pesawat.
          OK to Board memberi tahu maskapai bahwa kedatanganmu sudah diurus.
        </p>
      </>
    ),
  },
  {
    id: "beda-visa",
    title: "Apa bedanya dengan visa?",
    body: (
      <>
        <ul>
          <li>
            <strong>OK to Board</strong> dipakai sebelum terbang, di meja
            check-in maskapai.
          </li>
          <li>
            <strong>Visa on Arrival</strong> diurus setelah mendarat, di Bandara
            Kairo.
          </li>
        </ul>
        <p>
          Jadi OK to Board bukan visa, dan bukan jaminan masuk Mesir. Keputusan
          naik pesawat tetap ada di maskapai, sedangkan keputusan visa dan izin
          masuk ada di otoritas Mesir.
        </p>
      </>
    ),
  },
  {
    id: "siapa",
    title: "Siapa yang perlu mengurusnya?",
    body: (
      <>
        <p>
          Penumpang yang berangkat ke Mesir dengan rencana memakai Visa on
          Arrival. Kalau kamu sudah punya visa Mesir dari kedutaan atau izin
          tinggal Mesir yang masih berlaku, kebutuhannya bisa berbeda. Tanyakan
          dulu ke maskapaimu atau ke kami sebelum membayar apa pun.
        </p>
      </>
    ),
  },
  {
    id: "lewat-temantiket",
    title: "Mengurusnya lewat Temantiket",
    body: (
      <>
        <p>
          Kamu kirim dokumen lewat WhatsApp, sisanya kami yang kerjakan. Bisa
          untuk semua maskapai.
        </p>
        <ul>
          <li>
            <strong>Dokumen dicek dulu</strong> sebelum kamu membayar DP.
          </li>
          <li>
            <strong>Sisa 50% dibayar setelah OK to Board terbit,</strong> jadi
            kamu melunasi setelah melihat hasilnya.
          </li>
          <li>
            <strong>Harga all in.</strong> Biaya visa dan penjemputan sudah
            termasuk. Petugas kami menunggu di Bandara Kairo sebelum imigrasi
            dan menemanimu sampai keluar.
          </li>
          <li>
            <strong>Statusnya bisa dilihat kapan saja</strong> di halaman{" "}
            <Link href="/lacak">Lacak</Link> dengan kode order.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "proses",
    title: "Berapa lama prosesnya?",
    body: (
      <>
        <p>
          Di Temantiket, OK to Board biasanya terbit {otbTime(b)} setelah
          dokumen lengkap dan DP masuk. Batas pengajuannya H-{b.noticeDays}{" "}
          sebelum tiba di Mesir, dihitung hari kalender dengan waktu Kairo.
        </p>
        <p>
          Hari kerja tidak menghitung hari libur, jadi jangan menunggu sampai
          batas akhir. Yang perlu kamu kirim:
        </p>
        <ul>
          <li>foto paspor yang masih berlaku minimal 6 bulan;</li>
          <li>tiket pesawat ke Mesir;</li>
          <li>tiket keluar dari Mesir. Pelajar di Mesir tidak wajib.</li>
        </ul>
        <p>
          Belum punya tiket ke Mesir?{" "}
          <Link href="/request">Kirim tanggalmu</Link>, kami carikan sekalian.
        </p>
      </>
    ),
  },
  {
    id: "check-in",
    title: "Apa yang ditunjukkan saat check-in?",
    body: (
      <>
        <p>
          File OK to Board kami kirim ke WhatsApp. Simpan di HP supaya tetap
          bisa dibuka tanpa internet, lalu tunjukkan bersama paspor dan tiket.
        </p>
        <p>
          Periksa nama dan nomor penerbangannya begitu file kamu terima. Kalau
          ada yang beda dengan paspor atau tiket, kabari kami sebelum hari
          keberangkatan.
        </p>
      </>
    ),
  },
  {
    id: "ganti-jadwal",
    title: "Kalau jadwal penerbangan berubah?",
    body: (
      <p>
        Segera kabari kami. OK to Board dan penjemputan di Kairo mengikuti
        penerbanganmu, jadi keduanya perlu disesuaikan sebelum berangkat. Urutan
        lengkapnya ada di{" "}
        <Link href={guidePath("visa-on-arrival-mesir-untuk-pelajar")}>
          cara urus Visa on Arrival Mesir untuk pelajar
        </Link>
        .
      </p>
    ),
  },
];

export default async function OkToBoardGuide() {
  const b = await siteInfo();
  return (
    <GuidePage
      slug={SLUG}
      photo="cgk"
      answer={
        <p>
          OK to Board adalah surat persetujuan supaya maskapai menerima kamu
          naik pesawat ke Mesir, walaupun visanya baru diurus saat tiba. Surat
          ini harus sudah ada sebelum kamu check-in.
        </p>
      }
      offer={
        <>
          <strong>Kami bisa mengurusnya untukmu.</strong> OK to Board biasanya
          terbit {otbTime(b)}, dan kamu dijemput petugas kami di Bandara
          Kairo.
        </>
      }
      sections={sections(b)}
      cta={{
        title: "Sudah punya tanggal berangkat?",
        body: "Kirim foto paspor dan tiketmu. Kami cek dulu dokumennya, baru kamu putuskan mau lanjut atau tidak.",
        label: "Urus OK to Board",
        waText:
          "Assalamualaikum Temantiket, saya mau urus OK to Board ke Mesir.\nTanggal tiba di Kairo: \nMaskapai: \nJumlah orang: ",
      }}
    />
  );
}
