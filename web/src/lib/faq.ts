import { guidePath } from "./guides";

export type Faq = { q: string; a: string; more?: { href: string; label: string } };

/** Starting list for the landing page. The owner edits it in Pengaturan. Tokens: see fillRules. */
export const DEFAULT_FAQS: Faq[] = [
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
    a: "Visa on Arrival dengan pendampingan Mandub bisa diproses untuk semua maskapai. Pengajuan paling lambat {batas} sebelum kedatangan di Mesir (dihitung hari kalender, waktu Kairo).",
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
    q: "Apa bedanya Visa Entry Student dengan Visa on Arrival?",
    a: "Visa Entry Student diurus di Jakarta sebelum kamu berangkat dan butuh tadaruj dirasi yang sudah dilegalisir. Visa on Arrival diurus saat kamu tiba di Bandara Kairo. Belum yakin butuh yang mana? Tanya kami dulu.",
    more: {
      href: "/visa-student",
      label: "Lihat syarat Visa Entry Student",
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
    q: "Gimana cara jadi agen?",
    a: "Daftar di halaman Jadi agen. Setelah kami setujui, kamu dapat link dan kode agen. Setiap customer yang pesan lewat link/kodemu memberimu komisi per penumpang, bisa dicek di akun dan dicairkan ke rekeningmu.",
  },
  {
    q: "Apa itu akun Temantiket?",
    a: "Tempat melihat e-ticket, OK to Board, sisa tagihan, data paspor, dan poin. Masuk lewat link yang kami kirim ke WA, tanpa password.",
  },
];
