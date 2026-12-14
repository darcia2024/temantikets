import type { FlightSegment } from "@/db/schema";
import { UserError } from "./action";
import { localToUtc } from "./time";

/** Airports on the usual Jakarta ⇄ Cairo routes: city name and time zone for durations. */
export const AIRPORTS: Record<
  string,
  { city: string; name: string; tz: string }
> = {
  CGK: { city: "Jakarta", name: "Soekarno-Hatta", tz: "Asia/Jakarta" },
  CAI: { city: "Kairo", name: "Cairo International", tz: "Africa/Cairo" },
  HBE: { city: "Alexandria", name: "Borg El Arab", tz: "Africa/Cairo" },
  JED: { city: "Jeddah", name: "King Abdulaziz", tz: "Asia/Riyadh" },
  RUH: { city: "Riyadh", name: "King Khalid", tz: "Asia/Riyadh" },
  MED: { city: "Madinah", name: "Prince Mohammad", tz: "Asia/Riyadh" },
  DMM: { city: "Dammam", name: "King Fahd", tz: "Asia/Riyadh" },
  DXB: { city: "Dubai", name: "Dubai International", tz: "Asia/Dubai" },
  AUH: { city: "Abu Dhabi", name: "Zayed International", tz: "Asia/Dubai" },
  SHJ: { city: "Sharjah", name: "Sharjah", tz: "Asia/Dubai" },
  DOH: { city: "Doha", name: "Hamad International", tz: "Asia/Qatar" },
  MCT: { city: "Muscat", name: "Muscat International", tz: "Asia/Muscat" },
  BAH: { city: "Bahrain", name: "Bahrain International", tz: "Asia/Bahrain" },
  KWI: { city: "Kuwait", name: "Kuwait International", tz: "Asia/Kuwait" },
  AMM: { city: "Amman", name: "Queen Alia", tz: "Asia/Amman" },
  IST: { city: "Istanbul", name: "Istanbul", tz: "Europe/Istanbul" },
  SAW: { city: "Istanbul", name: "Sabiha Gökçen", tz: "Europe/Istanbul" },
  KUL: { city: "Kuala Lumpur", name: "KLIA", tz: "Asia/Kuala_Lumpur" },
  SIN: { city: "Singapura", name: "Changi", tz: "Asia/Singapore" },
  BKK: { city: "Bangkok", name: "Suvarnabhumi", tz: "Asia/Bangkok" },
  SUB: { city: "Surabaya", name: "Juanda", tz: "Asia/Jakarta" },
  KNO: { city: "Medan", name: "Kualanamu", tz: "Asia/Jakarta" },
  BTH: { city: "Batam", name: "Hang Nadim", tz: "Asia/Jakarta" },
  UPG: { city: "Makassar", name: "Sultan Hasanuddin", tz: "Asia/Makassar" },
  BDJ: { city: "Banjarmasin", name: "Syamsudin Noor", tz: "Asia/Makassar" },
};

export const airportCity = (code: string) => AIRPORTS[code]?.city ?? code;

/** UTC instant of a segment time, when we know the airport's time zone. */
export function segmentInstant(code: string, local: string): Date | null {
  const tz = AIRPORTS[code]?.tz;
  return tz ? localToUtc(local, tz) : null;
}

/** "7j 25m" between two instants, or null when unknown. */
export function fmtDuration(from: Date | null, to: Date | null): string | null {
  if (!from || !to) return null;
  const min = Math.round((to.getTime() - from.getTime()) / 60000);
  if (min <= 0 || min > 48 * 60) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}j${m ? ` ${m}m` : ""}` : `${m}m`;
}

/** "Rab, 15 Jan · 10.20" from a local "YYYY-MM-DDTHH:mm" string, without time zone shifting. */
export function fmtLocal(local: string): { date: string; time: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return { date: local, time: "" };
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  const date = new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  return { date, time: `${m[4]}.${m[5]}` };
}

/**
 * Only the flights that bring the traveller to Cairo, transits included: the first arrival in
 * CAI and the connections right before it. Return flights and earlier trips are left out.
 */
export function flightsToCairo(segments: FlightSegment[]): FlightSegment[] {
  const end = segments.findIndex((s) => s.to === "CAI");
  if (end < 0) return [];
  let start = end;
  while (start > 0) {
    const prev = segments[start - 1];
    const next = segments[start];
    const landed = segmentInstant(prev.to, prev.arrive);
    const leaves = segmentInstant(next.from, next.depart);
    const stay = landed && leaves ? leaves.getTime() - landed.getTime() : 0;
    // A stay of a day or more is a destination, not a transit.
    if (prev.to !== next.from || stay >= 24 * 3_600_000) break;
    start--;
  }
  return segments.slice(start, end + 1);
}

export const MAX_SEGMENTS = 4;
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const IATA = /^[A-Z]{3}$/;

/** Read seg0_* … seg3_* fields from the booking form. Empty rows are skipped. */
export function parseSegments(fd: FormData): FlightSegment[] {
  const out: FlightSegment[] = [];
  for (let i = 0; i < MAX_SEGMENTS; i++) {
    const get = (k: string) => String(fd.get(`seg${i}_${k}`) ?? "").trim();
    const flightNo = get("flightNo").toUpperCase().replace(/\s+/g, " ");
    const from = get("from").toUpperCase();
    const to = get("to").toUpperCase();
    const depart = get("depart");
    const arrive = get("arrive");
    if (!flightNo && !from && !to && !depart && !arrive) continue;
    const n = i + 1;
    if (!flightNo)
      throw new UserError(`Penerbangan ${n}: isi nomor penerbangan.`);
    if (!IATA.test(from) || !IATA.test(to))
      throw new UserError(
        `Penerbangan ${n}: kode bandara harus 3 huruf, misal CGK, JED, CAI.`,
      );
    if (!LOCAL.test(depart) || !LOCAL.test(arrive))
      throw new UserError(`Penerbangan ${n}: isi jam berangkat dan tiba.`);
    const a = segmentInstant(from, depart);
    const b = segmentInstant(to, arrive);
    if (a && b && b <= a)
      throw new UserError(
        `Penerbangan ${n}: jam tiba harus setelah jam berangkat.`,
      );
    out.push({
      flightNo: flightNo.slice(0, 12),
      airline: get("airline").slice(0, 40) || null,
      from,
      to,
      depart,
      arrive,
    });
  }
  return out;
}
