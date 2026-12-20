import { DEFAULT_BUSINESS } from "./business";
import { fmtMoney } from "./money";
import { fmtDate, TZ_WIB } from "./time";
import { appUrl } from "./wa";

/** The owner's service: Visa Entry Student, processed in Jakarta. */
export const STUDENT_VISA_NAME = "Visa Entry Student";

/** Papers the customer sends over WhatsApp. `field` is the checklist column, `kind` the file kind. */
export const STUDENT_VISA_DOCS = [
  {
    field: "docsPassport",
    kind: "paspor",
    label: "Paspor",
    hint: "Halaman data, semua tulisan terbaca.",
  },
  {
    field: "docsTadaruj",
    kind: "tadaruj",
    label: "Tadaruj dirasi",
    hint: "Yang sudah dilegalisir Wizarah Kharijiyah.",
  },
  {
    field: "docsPhoto",
    kind: "pasfoto",
    label: "Pas foto",
    hint: "File fotonya, tidak perlu dicetak.",
  },
] as const;
export type StudentVisaDoc = (typeof STUDENT_VISA_DOCS)[number];

/** Papers go in Monday to Thursday. `day` is a calendar date, "YYYY-MM-DD". */
export function isSubmissionDay(day: string): boolean {
  const d = new Date(`${day}T00:00:00Z`).getUTCDay();
  return d >= 1 && d <= 4;
}

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** This day if papers can go in, else the next Monday. */
export function nextSubmissionDay(day: string): string {
  let d = day;
  while (!isSubmissionDay(d)) d = addDays(d, 1);
  return d;
}

/** Jakarta calendar date on which the visa is usually ready. `days` is business.studentDays: an estimate, never a promise. */
export function visaEstimate(submittedAt: Date, days = DEFAULT_BUSINESS.studentDays): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ_WIB }).format(
    submittedAt,
  );
  return addDays(day, days);
}

type Msg = {
  code: string;
  priceIdr: number;
  shippingAddress: string | null;
  submittedAt: Date | null;
  courier: string | null;
  trackingNo: string | null;
};
const sign = "\n\nSalam,\nTemantiket";
const track = (s: Msg) =>
  `Status order: ${appUrl(`/lacak/${s.code}`)}\n\n`;

export const studentVisaTemplates = {
  berkas: (name: string, s: Msg) =>
    `Assalamualaikum ${name}, order *${STUDENT_VISA_NAME}* kamu sudah kami catat.\n\n` +
    track(s) +
    `Kode order: ${s.code}\n\n*Mohon kirim filenya ke chat ini:*\n` +
    `1. Foto paspor\n2. Tadaruj dirasi yang sudah dilegalisir Wizarah Kharijiyah\n3. Pas foto` +
    (s.shippingAddress
      ? ""
      : `\n4. Alamat lengkap untuk pengiriman paspor, nama dan nomor HP penerima`) +
    sign,

  tagihan: (name: string, s: Msg, payUrl: string, time: string) =>
    `Assalamualaikum ${name}, berkas untuk ${s.code} sudah lengkap.\n\n` +
    `Biaya pengurusan: *${fmtMoney(s.priceIdr, "IDR")}*, sudah termasuk ongkos kirim paspor ke alamatmu.\n` +
    `Bayar dan kirim buktinya di sini: ${payUrl}\n\n` +
    `Pengurusan ${time}, berkas masuk hari Senin sampai Kamis.` +
    sign,

  diterima: (name: string, s: Msg) =>
    `Assalamualaikum ${name}, *pembayaran ${s.code} sudah kami terima*. Terima kasih!\n\n` +
    track(s) +
    `Berkasnya kami masukkan di hari kerja Senin sampai Kamis, nanti kami kabari.` +
    sign,

  diproses: (name: string, s: Msg, days: number) =>
    `Assalamualaikum ${name}, berkas ${s.code} sudah masuk dan visanya *sedang diproses* di Jakarta.\n\n` +
    track(s) +
    (s.submittedAt
      ? `Perkiraan selesai: sekitar ${fmtDate(visaEstimate(s.submittedAt, days))}. `
      : "") +
    `Kalau ada kendala, langsung kami kabari.` +
    sign,

  kendala: (name: string, s: Msg, issue: string) =>
    `Assalamualaikum ${name}, ada kendala di pengurusan visa ${s.code}:\n\n${issue}\n\n` +
    `Mohon dibantu ya supaya prosesnya bisa lanjut.` +
    sign,

  jadi: (name: string, s: Msg) =>
    `Assalamualaikum ${name}, alhamdulillah *visa ${s.code} sudah jadi*.\n\n` +
    track(s) +
    (s.shippingAddress
      ? `Paspor akan kami kirim ke:\n${s.shippingAddress}\n\nMohon cek lagi, alamatnya sudah benar?`
      : `Mohon kirim alamat lengkap untuk pengiriman paspor, beserta nama dan nomor HP penerima.`) +
    sign,

  dikirim: (name: string, s: Msg) =>
    `Assalamualaikum ${name}, *paspor ${s.code} sudah kami kirim*.\n\n` +
    track(s) +
    `Kurir: ${s.courier ?? "-"}\nNo. resi: *${s.trackingNo ?? "-"}*\n\n` +
    `Tolong kabari kalau paspornya sudah sampai ya.` +
    sign,
};
