import { otbTime, type Business } from "./business";
import type { FlightSegment } from "@/db/schema";
import type { Bill } from "./invoice";
import { airportCity, fmtLocal } from "./itinerary";
import { fmtMoney } from "./money";
import { fmtDate, fmtDateTime, fmtDepart, TZ_CAIRO } from "./time";

export { waLink } from "./wa-link";

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return base + path;
}

type BookingMsg = {
  code: string;
  route: string;
  airline: string | null;
  departAt: Date | null;
  sellPrice: number | null;
  currency: string;
  timeLimitAt: Date | null;
  pnr: string | null;
};

const sign = "\n\nSalam,\nTemantiket";
/** WhatsApp shows the picture of the first link only, so this one comes before files and invoices. */
const track = (code: string) => `Status order: ${appUrl(`/lacak/${code}`)}\n\n`;

export const templates = {
  penawaran: (name: string, b: BookingMsg) =>
    `Assalamualaikum ${name}, berikut penawaran tiket dari Temantiket.\n\n` +
    `*${b.route}, ${b.airline ?? "-"}*\nBerangkat: ${fmtDepart(b)}\nHarga: *${fmtMoney(b.sellPrice, b.currency)}*\nKode: ${b.code}\n\n` +
    `Balas OK kalau mau diproses ya.\n\n${appUrl()}` +
    sign,

  tagihan: (name: string, b: BookingMsg, invoice: string) =>
    `Assalamualaikum ${name}, tiket ${b.code} (${b.route}, ${b.airline ?? "-"}) sudah kami *HOLD*.\n\n` +
    `Total: *${fmtMoney(b.sellPrice, b.currency)}*\nBatas bayar: *${fmtDateTime(b.timeLimitAt)}*\nInvoice: ${invoice}\n\n` +
    `Setelah lewat batas ini, kursi bisa lepas dan harga bisa berubah. Setelah transfer, kirim buktinya lewat link itu atau ke chat ini ya.` +
    sign,

  dibayar: (name: string, b: BookingMsg, invoice: string) =>
    `Assalamualaikum ${name}, *pembayaran tiket ${b.code} sudah kami terima*. Terima kasih!\n\n` +
    `Invoice: ${invoice}\n\n` +
    `*${b.route}, ${b.airline ?? "-"}*\nBerangkat: ${fmtDepart(b)}\n\n` +
    `Tiketnya sedang kami proses. Begitu issued, e-ticket langsung kami kirim ke chat ini.` +
    sign,
  tiket: (name: string, b: BookingMsg, files: FileLink[]) =>
    `Assalamualaikum ${name}, alhamdulillah *tiketnya sudah issued*.\n\n` +
    track(b.code) +
    `*${b.route}, ${b.airline ?? "-"}*\nBerangkat: ${fmtDepart(b)}\nKode booking (PNR): *${b.pnr ?? "-"}*\n\n` +
    (files.length ? `*E-ticket (PDF)*\n${fileLines(files)}\n\n` : "") +
    `Mohon cek nama di tiket sudah sesuai paspor. Semoga perjalanannya lancar!` +
    sign,

  reminder: (name: string, b: BookingMsg) =>
    `Assalamualaikum ${name}, sebentar lagi berangkat ya.\n\n` +
    track(b.code) +
    `*${b.route}, ${b.airline ?? "-"}*\nBerangkat: *${fmtDepart(b)}*\nKode booking (PNR): *${b.pnr ?? "-"}*\n\n` +
    `Datang ke bandara minimal 3 jam sebelum berangkat. Bawa paspor dan cek kembali jatah bagasi.` +
    sign,

  selesai: (name: string, code: string) =>
    `Assalamualaikum ${name}, terima kasih sudah mempercayakan urusannya ke Temantiket.\n\n` +
    track(code) +
    `Kalau nanti butuh tiket atau visa lagi, langsung chat ke sini ya.` +
    sign,

  kwitansi: (name: string, label: string, amount: number, currency: string, link: string) =>
    `Assalamualaikum ${name}, pembayaran ${label} sebesar *${fmtMoney(amount, currency)}* sudah kami terima. Terima kasih!\n\n` +
    `Kwitansi: ${link}` +
    sign,

  invoice: (name: string, code: string, bill: Bill, currency: string, link: string) =>
    `Assalamualaikum ${name}, berikut invoice ${code} dari Temantiket.\n\n` +
    (bill.amount ? `${bill.label}: *${fmtMoney(bill.amount, currency)}*\n` : `Status: ${bill.label}\n`) +
    (bill.note ? `${bill.note}\n` : "") +
    `\nInvoice: ${link}\n` +
    (bill.amount ? `\nSetelah transfer, kirim buktinya lewat link itu ya.` : "") +
    sign,
};

/**
 * An offer of help for a customer who has not finished paying, for the owner to send by hand.
 * Empty when nothing is left to pay, the order is cancelled or it has no price yet.
 */
export function helpMessages(
  name: string,
  order: { code: string; status: string; what: string },
  due: number | null,
  payUrl: string,
): { label: string; text: string }[] {
  if (!due || due <= 0 || order.status === "batal") return [];
  return [
    {
      label: "Tawarkan bantuan",
      text:
        `Assalamualaikum ${name}, kami dari Temantiket mau menanyakan order *${order.code}* (${order.what}).\n\n` +
        `Apakah ada kendala di pembayarannya? Kalau ada yang bisa kami bantu, langsung cerita di chat ini ya.\n\n` +
        `Cara bayar dan kirim bukti transfer ada di sini:\n${payUrl}\n\n` +
        `Kalau sudah transfer, cukup kirim buktinya. Terima kasih!` +
        sign,
    },
  ];
}

export type FileLink = { label: string; url: string };

/** "OK to Board - Desi Oktavia.pdf" reads as "Desi Oktavia" under a heading that says what it is. */
export const fileLabel = (filename: string) =>
  filename
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/^(ok to board|otb|e-?ticket|tiket)\s*[-:_]\s*/i, "")
    .trim();

const fileLines = (files: FileLink[]) => files.map((f) => `${f.label}:\n${f.url}`).join("\n");

type VoaMsg = {
  code: string;
  pax: number;
  totalUsd: number | null;
  arrivalAt: Date | null;
  flightNo: string | null;
};

/** "US$460 (Rp8.441.000, kurs hari ini)". The rate is null when invoices do not show Rupiah. */
const usd = (n: number | null, rate: number | null) =>
  `*${fmtMoney(n, "USD")}*` + (n && rate ? ` (${fmtMoney(Math.round(n * rate), "IDR")}, kurs hari ini)` : "");

export const voaTemplates = {
  konfirmasi: (name: string, v: VoaMsg, b: Business) =>
    `Assalamualaikum ${name}, order *Visa on Arrival Mesir* Anda sudah kami catat.\n\n` +
    track(v.code) +
    `Kode order: ${v.code}\nJumlah: ${v.pax} orang\nEstimasi biaya: *${fmtMoney(v.totalUsd, "USD")}*\n` +
    `Biaya ini all in: sudah termasuk biaya visa, OK to Board, dan pendampingan Mandub. Tidak ada bayar lagi di Bandara Kairo.\n\n` +
    `*Mohon kirim ke chat ini:*\n1. Foto paspor (masa berlaku min. 6 bulan)\n2. Tiket masuk & keluar Mesir\n\n` +
    `Pengajuan paling lambat H-${b.noticeDays} sebelum kedatangan di Mesir (${b.noticeDays} hari kalender, waktu Kairo). Semua maskapai dapat diproses.` +
    sign,

  invoice: (name: string, v: VoaMsg, bill: Bill, invoice: string, rate: number | null) =>
    `Assalamualaikum ${name}, berikut invoice Visa on Arrival Mesir untuk ${v.code} (${v.pax} orang).\n\n` +
    `Invoice: ${invoice}\n\n` +
    (v.totalUsd != null && bill.amount !== v.totalUsd ? `Harga total: ${fmtMoney(v.totalUsd, "USD")}\n` : "") +
    (bill.amount ? `${bill.label}: ${usd(bill.amount, rate)}\n` : `Status: ${bill.label}\n`) +
    (bill.note ? `${bill.note}\n` : "") +
    `Biaya all in, tidak ada bayar lagi di Bandara Kairo.\n\n` +
    (bill.amount ? `Setelah transfer, kirim buktinya lewat link itu ya. ` : "") +
    `Progres order bisa dilacak dari tombol Lacak di invoice.` +
    sign,

  tagihanDp: (name: string, v: VoaMsg, bill: Bill, invoice: string, b: Business, rate: number | null) =>
    `Assalamualaikum ${name}, dokumen untuk ${v.code} sudah lengkap.\n\n` +
    `Invoice: ${invoice}\n\n` +
    (v.totalUsd != null ? `Harga total: ${fmtMoney(v.totalUsd, "USD")}\n` : "") +
    `Silakan bayar ${bill.label}: ${usd(bill.amount, rate)}\n\n` +
    `Proses OK to Board dimulai setelah DP masuk (${otbTime(b)}). Setelah transfer, kirim buktinya lewat link itu ya.` +
    sign,

  diproses: (name: string, v: VoaMsg, b: Business) =>
    `Assalamualaikum ${name}, OK to Board untuk ${v.code} *sedang diproses*.\n\n` +
    track(v.code) +
    `Prosesnya ${otbTime(b)}. Begitu terbit, langsung kami kirim ke chat ini.` +
    sign,

  otb: (name: string, v: VoaMsg, files: FileLink[], bill: Bill, invoice: string, rate: number | null) =>
    `Assalamualaikum ${name}, alhamdulillah *OK to Board sudah terbit* untuk ${v.pax} orang.\n\n` +
    track(v.code) +
    (files.length ? `*File OK to Board*\n${fileLines(files)}\n\n` : "") +
    (bill.amount
      ? `*Tagihan*\n${usd(bill.amount, rate)}\nMohon dilunasi sebelum berangkat. Setelah transfer, kirim buktinya lewat invoice ini:\n${invoice}\n\n`
      : "") +
    `*Yang perlu disiapkan*\n` +
    `1. Cek nama dan nomor paspor di OK to Board, pastikan sama dengan paspor\n` +
    `2. Simpan filenya di HP, lebih aman kalau dicetak juga\n` +
    `3. Tunjukkan saat check-in kalau ditanya soal visa Mesir` +
    sign,

  hariH: (name: string, v: VoaMsg, flights: FlightSegment[]) =>
    `Assalamualaikum ${name}, berikut info keberangkatannya ya.\n\n` +
    track(v.code) +
    (flights.length
      ? `*Penerbangan (jam setempat)*\n${flights.map(flightLine).join("\n")}\n\n`
      : `Tiba di Kairo: *${fmtDateTime(v.arrivalAt, TZ_CAIRO)}*${v.flightNo ? ` (${v.flightNo})` : ""}\n\n`) +
    `Bawa paspor, tiket, dan OK to Board.\n\n` +
    `*Setelah dapat boarding pass, kirim ke chat ini:*\n` +
    `1. Foto boarding pass\n2. Foto rombongan\n3. Foto koper\n\n` +
    `Mandub kami akan menjemput di gate kedatangan Kairo. Begitu mendarat, langsung kabari ke sini ya. Selamat jalan!` +
    sign,
};

function flightLine(s: FlightSegment): string {
  const go = fmtLocal(s.depart);
  const land = fmtLocal(s.arrive);
  return (
    `${s.flightNo} ${airportCity(s.from)} ke ${airportCity(s.to)}\n` +
    `${go.date} jam ${go.time}, tiba ${land.date === go.date ? "" : `${land.date} `}jam ${land.time}`
  );
}
export function passportWarning(expiry: string | null, travelDate: Date | null): string | null {
  if (!expiry) return null;
  const exp = new Date(expiry + "T00:00:00Z");
  const ref = travelDate ?? new Date();
  const sixMonths = new Date(ref);
  sixMonths.setUTCMonth(sixMonths.getUTCMonth() + 6);
  if (exp < sixMonths) return `Paspor habis ${fmtDate(expiry)}, kurang dari 6 bulan dari tanggal perjalanan`;
  return null;
}
