import { TZ_CAIRO, utcToLocalInput } from "./time";

export const VISA_NOTICE_DAYS = 5;
export const VISA_SUBMISSION_RULE = "Pengajuan paling lambat H-5 sebelum kedatangan di Mesir (5 hari kalender, waktu Kairo).";

/** Our rate is all in: the visa fee, OK to Board and the Mandub. Shown wherever our rate is. */
export const VISA_ALL_IN_NOTE =
  "Harga all in, sudah termasuk biaya visa. Tidak ada bayar lagi di Bandara Kairo.";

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
