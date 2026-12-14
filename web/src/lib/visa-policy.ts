import { DEFAULT_BUSINESS } from "./business";
import { TZ_CAIRO, utcToLocalInput } from "./time";

// The number of days is a setting (business.noticeDays); callers pass it in.
const DEFAULT_DAYS = DEFAULT_BUSINESS.noticeDays;

export const visaSubmissionRule = (days: number) =>
  `Pengajuan paling lambat H-${days} sebelum kedatangan di Mesir (${days} hari kalender, waktu Kairo).`;

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function earliestVisaArrival(now = new Date(), days = DEFAULT_DAYS): string {
  return shiftDate(utcToLocalInput(now, TZ_CAIRO).slice(0, 10), days);
}

export function visaSubmissionDeadline(arrival: Date, days = DEFAULT_DAYS): string {
  return shiftDate(utcToLocalInput(arrival, TZ_CAIRO).slice(0, 10), -days);
}

export function isVisaSubmissionTimely(arrival: Date, submittedAt = new Date(), days = DEFAULT_DAYS): boolean {
  return utcToLocalInput(arrival, TZ_CAIRO).slice(0, 10) >= earliestVisaArrival(submittedAt, days);
}
