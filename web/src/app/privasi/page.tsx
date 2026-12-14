import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/legal-page";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

export const metadata = {
  title: "Kebijakan Privasi",
  description:
    "Data apa yang disimpan Temantiket, untuk apa dipakai, siapa yang bisa melihatnya, dan cara meminta datamu diubah atau dihapus.",
};

const sections = (wa: string): LegalSection[] => [
  {
    id: "data",
    title: "Data yang kami simpan",
    body: (
      <ul>
        <li>
          <strong>Kontak:</strong> nama dan nomor WhatsApp, termasuk nomor orang
          tua kalau kamu memberikannya.
        </li>
        <li>
          <strong>Data penumpang:</strong> nama sesuai paspor, nomor paspor dan
          masa berlakunya, tanggal lahir, status pelajar, serta foto paspor.
        </li>
        <li>
          <strong>Perjalanan:</strong> rute, tanggal, maskapai, kode booking,
          e-ticket, OK to Board, dan dokumen lain yang kamu kirim.
        </li>
        <li>
          <strong>Visa Entry Student:</strong> tadaruj dirasi, pas foto, kampus,
          serta nama, nomor HP, dan alamat penerima paspor.
        </li>
        <li>
          <strong>Pembayaran:</strong> jumlah, nama pengirim, dan bukti
          transfer. Kami tidak meminta PIN, OTP, atau nomor kartu.
        </li>
        <li>
          <strong>Agen:</strong> domisili atau kampus dan rekening untuk
          pencairan komisi.
        </li>
      </ul>
    ),
  },
  {
    id: "kegunaan",
    title: "Untuk apa data dipakai",
    body: (
      <>
        <ul>
          <li>memesan dan menerbitkan tiket;</li>
          <li>mengurus OK to Board, visa, dan penjemputan di Kairo;</li>
          <li>mencatat pembayaran, poin, dan komisi;</li>
          <li>mengabari perkembangan pesanan lewat WhatsApp;</li>
          <li>mencegah penipuan dan memenuhi kewajiban hukum.</li>
        </ul>
        <p>
          Data ini kami perlukan untuk menjalankan pesananmu. Tanpa data paspor,
          tiket dan visa tidak bisa diproses. Kami tidak menjual datamu.
        </p>
      </>
    ),
  },
  {
    id: "dibagikan",
    title: "Siapa yang menerima datamu",
    body: (
      <>
        <p>Hanya pihak yang diperlukan untuk pesananmu:</p>
        <ul>
          <li>maskapai dan mitra penjual tiket, untuk menerbitkan tiket;</li>
          <li>
            maskapai, mitra visa, dan otoritas Mesir, untuk OK to Board dan
            visa;
          </li>
          <li>
            jasa kurir, untuk mengirim paspor: nama, nomor HP, dan alamat
            penerima;
          </li>
          <li>
            Mandub, untuk penjemputan: nama, nomor WhatsApp, jadwal, dan
            dokumen OK to Board;
          </li>
          <li>
            agen yang mengajakmu: nama, kode order, jadwal, dan status
            pesananmu, tanpa data paspor;
          </li>
          <li>
            penyedia server, database, dan WhatsApp yang kami pakai untuk
            menjalankan layanan;
          </li>
          <li>pihak berwenang, kalau diwajibkan hukum.</li>
        </ul>
        <p>
          Server kami ada di Singapura, dan sebagian data dikirim ke Mesir untuk
          mengurus visa. Artinya, datamu diproses juga di luar Indonesia.
        </p>
      </>
    ),
  },
  {
    id: "lacak",
    title: "Halaman Lacak dan link bayar",
    body: (
      <>
        <p>
          Siapa pun yang punya kode ordermu bisa melihat status, jadwal, dan
          nama di halaman Lacak, termasuk kurir dan nomor resi kalau paspormu
          dikirim. Nomor WhatsApp dan alamat tidak ditampilkan. Data paspor
          baru terbuka setelah nomor paspor dan tanggal lahir diisi dengan
          benar.
        </p>
        <p>
          Link bayar dan kwitansi bisa dibuka siapa pun yang menerimanya. Jadi,
          kirim kode order dan link itu hanya ke orang yang kamu percaya.
        </p>
      </>
    ),
  },
  {
    id: "cookie",
    title: "Cookie dan statistik",
    body: (
      <ul>
        <li>
          <strong>Cookie masuk akun</strong> menjaga kamu tetap masuk sampai 90
          hari.
        </li>
        <li>
          <strong>Kode ajakan atau agen</strong> dari link yang kamu buka
          diingat sampai 60 hari di cookie, dan tersimpan juga di browsermu.
        </li>
        <li>
          <strong>Statistik kunjungan</strong> memakai Vercel Web Analytics
          untuk menghitung kunjungan halaman. Kode order dan link rahasia
          disamarkan dulu. Kami tidak memasang iklan atau pelacak iklan.
        </li>
      </ul>
    ),
  },
  {
    id: "penyimpanan",
    title: "Berapa lama dan bagaimana disimpan",
    body: (
      <>
        <p>
          Data disimpan selama diperlukan untuk pesananmu, untuk pesanan
          berikutnya, dan untuk catatan keuangan. Kalau tidak mau data paspormu
          tersimpan setelah perjalanan selesai, minta kami menghapusnya.
        </p>
        <p>
          Akses ke web dikirim lewat koneksi terenkripsi, dan akunmu hanya bisa
          dibuka lewat link masuk yang kami kirim ke WhatsApp. Tidak ada sistem
          yang sepenuhnya aman. Kalau terjadi kebocoran yang menyangkut datamu,
          kami akan memberi tahu kamu sesuai batas waktu undang-undang.
        </p>
      </>
    ),
  },
  {
    id: "hak",
    title: "Hak kamu atas datamu",
    body: (
      <>
        <p>
          Sesuai Undang-Undang Pelindungan Data Pribadi (UU No. 27 Tahun 2022),
          kamu bisa meminta kami untuk:
        </p>
        <ul>
          <li>menunjukkan data yang kami simpan tentang kamu;</li>
          <li>memperbaiki data yang salah;</li>
          <li>menghapus data atau berhenti memakainya.</li>
        </ul>
        <p>
          Caranya, <a href={wa}>chat WhatsApp kami</a> dari nomor yang terdaftar
          supaya kami bisa memastikan itu benar kamu. Catatan transaksi yang
          wajib disimpan menurut hukum tidak bisa langsung dihapus.
        </p>
      </>
    ),
  },
  {
    id: "orang-lain",
    title: "Data orang lain dan anak",
    body: (
      <p>
        Kalau kamu mengirim data teman atau keluarga, pastikan mereka sudah
        mengizinkan. Data anak di bawah umur harus dikirim oleh, atau dengan
        izin, orang tua atau walinya.
      </p>
    ),
  },
  {
    id: "perubahan",
    title: "Perubahan kebijakan",
    body: (
      <p>
        Kebijakan ini bisa kami perbarui, dan tanggal di atas akan ikut berubah.
        Aturan pemesanan, pembayaran, dan refund ada di{" "}
        <Link href="/syarat">Syarat & Ketentuan</Link>.
      </p>
    ),
  },
];

export default async function PrivasiPage() {
  return (
    <LegalPage
      title="Kebijakan Privasi"
      lead="Data apa yang kami simpan, untuk apa, dan siapa yang bisa melihatnya."
      updated="14 Desember 2026"
      sections={sections(
        waLink(
          (await siteInfo()).ownerWa,
          "Assalamualaikum Temantiket, saya mau tanya soal data pribadi saya.",
        ),
      )}
      other={{ href: "/syarat", label: "Syarat & Ketentuan" }}
    />
  );
}
