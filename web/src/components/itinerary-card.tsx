import Link from "next/link";
import type { FlightSegment } from "@/db/schema";
import {
  AIRPORTS,
  airportCity,
  fmtDuration,
  fmtLocal,
  segmentInstant,
} from "@/lib/itinerary";
import { Card } from "@/components/ui";

/** Admin itinerary: every flight with times, airports, duration, plus PNR, e-tickets and baggage. */
export function ItineraryCard({
  code,
  href,
  segments,
  pnr,
  ticketNumbers,
  baggage,
  passengers,
}: {
  code: string;
  href?: string;
  segments: FlightSegment[];
  pnr: string | null;
  ticketNumbers: string | null;
  baggage: string | null;
  passengers: string[];
}) {
  if (segments.length === 0) return null;
  const tickets = (ticketNumbers ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const bookingRefs = (pnr ?? "").split("/").map((ref) => ref.trim()).filter(Boolean);
  return (
    <Card className="bg-brand-50 ring-brand-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-ink">Itinerary penerbangan</p>
        {href ? (
          <Link href={href} className="text-sm text-brand-700 underline">
            {code}
          </Link>
        ) : (
          <span className="text-sm text-ink/60">{code}</span>
        )}
      </div>

      <ol className="mt-4 space-y-3">
        {segments.map((s, i) => {
          const dep = fmtLocal(s.depart);
          const arr = fmtLocal(s.arrive);
          const dur = fmtDuration(
            segmentInstant(s.from, s.depart),
            segmentInstant(s.to, s.arrive),
          );
          const prev = segments[i - 1];
          const a = prev ? segmentInstant(prev.to, prev.arrive) : null;
          const b = segmentInstant(s.from, s.depart);
          const gapH = a && b ? (b.getTime() - a.getTime()) / 3_600_000 : 0;
          const gap =
            gapH >= 24
              ? `Di ${airportCity(s.from)} ${Math.round(gapH / 24)} hari`
              : gapH > 0
                ? `Transit di ${airportCity(s.from)} ${Math.floor(gapH)} jam`
                : null;
          return (
            <li key={i}>
              {gap && (
                <p className="mb-3 text-center text-xs font-medium text-brand-800">
                  {gap}
                </p>
              )}
              <div className="rounded-2xl bg-white p-4 ring-1 ring-ink/5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-ink">
                    {s.airline ? `${s.airline} · ` : ""}
                    {s.flightNo}
                  </span>
                  <span className="text-ink/60">{dur ?? ""}</span>
                </div>
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <div>
                    <p className="text-2xl font-semibold tracking-tight text-ink">
                      {dep.time}
                    </p>
                    <p className="text-xs text-ink/60">{dep.date}</p>
                    <p className="mt-1 text-sm font-medium text-ink">
                      {s.from} · {airportCity(s.from)}
                    </p>
                    <p className="text-xs text-ink/60">
                      {AIRPORTS[s.from]?.name ?? ""}
                    </p>
                  </div>
                  <span aria-hidden className="text-brand-500">
                    ✈
                  </span>
                  <div className="text-right">
                    <p className="text-2xl font-semibold tracking-tight text-ink">
                      {arr.time}
                    </p>
                    <p className="text-xs text-ink/60">{arr.date}</p>
                    <p className="mt-1 text-sm font-medium text-ink">
                      {s.to} · {airportCity(s.to)}
                    </p>
                    <p className="text-xs text-ink/60">
                      {AIRPORTS[s.to]?.name ?? ""}
                    </p>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {(bookingRefs.length > 0 || passengers.length > 0 || tickets.length > 0 || baggage) && (
        <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          {bookingRefs.length > 0 && (
            <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-ink/5">
              <dt className="text-xs font-semibold text-ink/70">Kode booking (PNR)</dt>
              <dd className="mt-2 flex flex-wrap gap-2">
                {bookingRefs.map((ref, index) => (
                  <span key={index} className="max-w-full rounded-lg bg-brand-50 px-2.5 py-1 font-mono font-semibold break-all text-brand-900">
                    {ref}
                  </span>
                ))}
              </dd>
            </div>
          )}
          {baggage && (
            <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-ink/5">
              <dt className="text-xs font-semibold text-ink/70">Bagasi</dt>
              <dd className="mt-2 font-medium wrap-break-word text-ink">{baggage}</dd>
            </div>
          )}
          {passengers.length > 0 && (
            <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-ink/5">
              <dt className="text-xs font-semibold text-ink/70">Penumpang ({passengers.length})</dt>
              <dd className="mt-1">
                <ul className="divide-y divide-ink/5">
                  {passengers.map((name, index) => (
                    <li key={index} className="py-2 font-medium wrap-break-word text-ink">{name}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {tickets.length > 0 && (
            <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-ink/5">
              <dt className="text-xs font-semibold text-ink/70">Nomor e-tiket ({tickets.length})</dt>
              <dd className="mt-1">
                <ul className="grid grid-cols-2 gap-x-3 gap-y-1 py-2">
                  {tickets.map((ticket, index) => (
                    <li key={index} className="font-mono text-xs font-medium wrap-anywhere text-ink">{ticket}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      )}
    </Card>
  );
}
