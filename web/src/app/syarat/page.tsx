import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/legal-page";
import { studentVisaTime, type Business } from "@/lib/business";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

export const metadata = {
  title: "Syarat & Ketentuan",
  description:
    "Syarat pemesanan tiket pesawat dan Visa on Arrival Mesir di Temantiket, termasuk pembayaran, perubahan jadwal, dan aturan refund.",
};

const sections = (wa: string, b: Business): LegalSection[] => [
  {
    id: "umum",
    title: "Tentang syarat ini",
    body: (
      <>
        <p>
          Syarat ini berlaku untuk semua pesanan di Temantiket, baik lewat
          temantiket.app maupun WhatsApp. &ldquo;Kami&rdquo; berarti Temantiket,
          dan &ldquo;kamu&rdquo; berarti orang yang memesan, membayar, atau
          namanya ada di pesanan.
        </p>
        <p>
          Dengan membayar pesanan, kamu menyetujui syarat ini. Kalau kamu
          memesan untuk orang lain, pastikan mereka juga sudah tahu dan setuju.
        </p>
      </>
    ),
  },
  {
    id: "layanan",
    title: "Layanan kami",
    body: (
      <>
        <ul>
          <li>
            <strong>Tiket pesawat.</strong> Kami membantu memesan dan
            menerbitkan tiket. Penerbangannya dijalankan oleh maskapai, dengan
            aturan maskapai masing-masing.
          </li>
          <li>
            <strong>Visa on Arrival Mesir.</strong> Kami mengurus OK to Board
            dan pendampingan Mandub saat kamu tiba di Kairo.
          </li>
          <li>
            <strong>Visa Entry Student.</strong> Kami memasukkan berkasmu di
            Jakarta, memantau prosesnya, lalu mengirim paspor ke alamat yang
            kamu berikan. Waktu {studentVisaTime(b)} adalah perkiraan.
          </li>
          <li>
            <strong>Tiket void.</strong> Tiket diterbitkan atas namamu lalu
            dibatalkan. Tiket ini hanya untuk kebutuhan dokumen dan tidak bisa
            dipakai terbang.
          </li>
        </ul>
        <p>
          Keputusan menerima penumpang naik pesawat ada di maskapai, dan
          keputusan visa serta izin masuk ada di otoritas Mesir. Kami tidak bisa
          menjamin keputusan mereka.
        </p>
      </>
    ),
  },
  {
    id: "data",
    title: "Data dan dokumen",
    body: (
      <>
        <p>
          Nama harus sama persis dengan paspor. Periksa lagi nama, nomor paspor,
          tanggal lahir, rute, dan jadwal sebelum membayar.
        </p>
        <ul>
          <li>Paspor harus berlaku minimal 6 bulan.</li>
          <li>
            Pengajuan Visa on Arrival paling lambat H-{b.noticeDays} sebelum tiba di
            Mesir (hari kalender, waktu Kairo), dengan dokumen lengkap.
          </li>
          <li>
            Biaya atau kerugian karena data yang kamu kirim salah, palsu, atau
            terlambat menjadi tanggunganmu.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "pembayaran",
    title: "Harga dan pembayaran",
    body: (
      <>
        <ul>
          <li>
            Harga tiket bisa berubah sewaktu-waktu sampai tiket diterbitkan.
            Kursi yang sudah di-HOLD hanya aman sampai batas bayar yang kami
            kirim. Lewat dari itu, kursi bisa lepas dan harganya bisa berubah.
          </li>
          <li>
            Visa on Arrival dibayar dalam Rupiah dengan DP 50%. Sisanya dilunasi setelah OK
            to Board terbit. Kalau sudah disepakati lewat WhatsApp, order bisa kami proses dulu
            dan dibayar sekaligus setelah OK to Board terbit.
          </li>
          <li>
            Tarif Visa on Arrival kami all in: sudah mencakup biaya visa, OK to Board, dan
            pendampingan Mandub. Semua pembayaran ke Temantiket, tidak ada
            biaya visa yang perlu kamu bayar lagi di Bandara Kairo.
          </li>
          <li>
            Visa Entry Student dibayar penuh setelah berkas lengkap dan sebelum
            berkas dimasukkan. Harganya sudah termasuk ongkos kirim paspor.
          </li>
          <li>
            Tiket pesawat dibayar dengan transfer Rupiah, atau tunai Pound Mesir
            di Kairo.
          </li>
          <li>
            Nomor rekening hanya dari WhatsApp resmi Temantiket atau halaman
            bayar di temantiket.app. Kami tidak bertanggung jawab atas transfer
            ke rekening lain.
          </li>
        </ul>
        <p>Setiap pembayaran yang kami terima mendapat kwitansi digital.</p>
      </>
    ),
  },
  {
    id: "refund",
    title: "Pembatalan dan refund",
    body: (
      <>
        <p>
          <strong className="text-ink">
            Pembayaran yang sudah masuk tidak bisa direfund.
          </strong>{" "}
          Ini berlaku untuk tiket pesawat, DP dan pelunasan visa, serta tiket
          void, termasuk kalau:
        </p>
        <ul>
          <li>kamu membatalkan pesanan atau berubah rencana;</li>
          <li>kamu terlambat atau tidak datang ke bandara;</li>
          <li>data atau dokumen yang kamu kirim salah atau tidak lengkap;</li>
          <li>
            kamu ditolak naik pesawat atau masuk Mesir karena keputusan maskapai
            atau otoritas.
          </li>
        </ul>
        <p>Pengecualiannya hanya dua:</p>
        <ul>
          <li>
            <strong>Maskapai membatalkan penerbangan.</strong> Pilihan jadwal
            pengganti atau pengembalian dana mengikuti keputusan maskapai. Dana
            yang dikembalikan maskapai kami teruskan ke kamu.
          </li>
          <li>
            <strong>Kami tidak bisa menjalankan pesanan karena kesalahan kami.</strong>{" "}
            Uang untuk layanan yang tidak kami kerjakan akan kami kembalikan.
          </li>
        </ul>
        <p>
          Aturan ini tidak mengurangi hak yang dijamin undang-undang untuk
          konsumen.
        </p>
      </>
    ),
  },
  {
    id: "perubahan",
    title: "Ganti jadwal dan ganti nama",
    body: (
      <p>
        Boleh atau tidaknya perubahan mengikuti aturan maskapai dan jenis
        tiketmu. Biaya maskapai, selisih harga, dan biaya layanan kami kabarkan
        dulu, dan perubahan baru diproses setelah kamu setuju dan membayar.
        Kalau jadwalmu berubah, segera kabari kami supaya OK to Board dan
        penjemputan bisa disesuaikan.
      </p>
    ),
  },
  {
    id: "akun",
    title: "Akun, poin, dan agen",
    body: (
      <ul>
        <li>
          Link masuk akun hanya untuk kamu. Jangan diteruskan ke orang lain.
        </li>
        <li>
          Poin dipakai untuk memotong pesanan berikutnya. Poin dari pesanan yang
          dibatalkan ditarik kembali.
        </li>
        <li>
          Komisi agen tercatat saat tiket terbit atau visa lunas. Komisi dari
          pesanan yang dibatalkan ditarik kembali.
        </li>
        <li>
          Poin atau komisi dari data palsu atau pesanan yang dibuat-buat bisa
          kami batalkan.
        </li>
      </ul>
    ),
  },
  {
    id: "tanggung-jawab",
    title: "Batas tanggung jawab",
    body: (
      <p>
        Kami bertanggung jawab atas pekerjaan kami sendiri. Keterlambatan,
        perubahan jadwal, bagasi, dan pelayanan selama penerbangan menjadi
        tanggung jawab maskapai. Untuk keadaan di luar kendali kami, seperti
        bencana, perang, penutupan bandara, atau perubahan aturan pemerintah,
        kami tetap membantu mencarikan jalan keluar sebisa kami.
      </p>
    ),
  },
  {
    id: "sengketa",
    title: "Keluhan dan hukum yang berlaku",
    body: (
      <>
        <p>
          Kalau ada masalah, <a href={wa}>chat WhatsApp kami</a> dengan kode
          ordermu supaya bisa dibicarakan dulu secara baik-baik.
        </p>
        <p>
          Syarat ini mengikuti hukum Indonesia. Kalau tidak ada titik temu,
          masalah bisa dibawa ke Badan Penyelesaian Sengketa Konsumen (BPSK)
          atau pengadilan yang berwenang.
        </p>
      </>
    ),
  },
  {
    id: "perubahan-syarat",
    title: "Perubahan syarat",
    body: (
      <p>
        Syarat ini bisa kami perbarui. Pesanan yang sudah dibayar tetap
        mengikuti syarat yang berlaku saat pembayaran. Cara kami memakai datamu
        dijelaskan di <Link href="/privasi">Kebijakan Privasi</Link>.
      </p>
    ),
  },
];

export default async function SyaratPage() {
  const b = await siteInfo();
  return (
    <LegalPage
      title="Syarat & Ketentuan"
      lead="Aturan pemesanan tiket dan visa di Temantiket. Baca dulu sebelum membayar, terutama bagian refund."
      updated="14 Desember 2026"
      sections={sections(
        waLink(b.ownerWa, "Assalamualaikum Temantiket, saya mau tanya."),
        b,
      )}
      other={{ href: "/privasi", label: "Kebijakan Privasi" }}
    />
  );
}
