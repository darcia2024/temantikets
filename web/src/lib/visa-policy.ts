import { TZ_CAIRO, utcToLocalInput } from "./time";

export const VISA_NOTICE_DAYS = 5;
export const VISA_SUBMISSION_RULE = "Pengajuan paling lambat H-5 sebelum kedatangan di Mesir (5 hari kalender, waktu Kairo).";

/** The visa itself is paid by the traveller in Cairo; our rate covers OK to Board and the Mandub. Shown wherever our rate is. */
export const VISA_FEE_NOTE =
  "Belum termasuk biaya visa, yang kamu bayar sendiri di Bandara Kairo.";
/** Current government fee. Source: visasnews.com, checked 14 Dec 2026. Update here when it changes. */
export const VISA_FEE_DETAIL =
  "Per Desember 2026 biayanya US$30 per orang. Mulai 1 Januari 2027 direncanakan naik menjadi US$33, dan visa digital di Bandara Kairo totalnya US$39 dengan biaya layanan.";

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function earliestVisaArrival(now = new Date()): string {
  return shiftDate(utcToLocalInput(now, TZ_CAIRO).slice(0, 10), VISA_NOTICE_DAYS);
}

export function visaSubmissionDeadline(arrival: Date): string {
  return shiftDate(utcToLocalInput(arrival, TZ_CAIRO).slice(0, 10), -VISA_NOTICE_DAYS);
}

export function isVisaSubmissionTimely(arrival: Date, submittedAt = new Date()): boolean {
  return utcToLocalInput(arrival, TZ_CAIRO).slice(0, 10) >= earliestVisaArrival(submittedAt);
}
