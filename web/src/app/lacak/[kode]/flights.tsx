import type { LacakResult } from "@/lib/lacak";
import {
  AIRPORTS,
  airportCity,
  fmtDuration,
  fmtLocal,
  segmentInstant,
} from "@/lib/itinerary";
import { TZ_CAIRO, utcToLocalInput } from "@/lib/time";

/** One airport stop: local time on the left, city, airport and date on the right. */
function Stop({
  local,
  code,
  label,
  strong = false,
}: {
  local: string;
  code: string;
  label: string;
  strong?: boolean;
}) {
  const t = fmtLocal(local);
  return (
    <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-4">
      <p className="text-xl font-bold leading-tight tracking-[-0.02em] sm:text-2xl">
        {t.time}
      </p>
      <div>
        <p className={`leading-snug ${strong ? "font-bold" : "font-semibold"} sm:text-lg`}>
          {label} {airportCity(code)} ({code})
        </p>
        <p className="text-sm text-ink/70">
          {[t.date, AIRPORTS[code]?.name].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
  );
}

const between =
  "ml-[4.75rem] border-l-2 border-ink/15 py-1 pl-3 text-sm text-ink/75 sm:ml-[6.5rem] sm:pl-4";

/** Flights from home to Cairo. Falls back to the arrival alone when the itinerary is not filled in. */
export function FlightsToCairo({ r }: { r: LacakResult }) {
  if (r.flights.length === 0) {
    if (r.kind !== "voa" || !r.arrivalAt) return null;
    const flight = [r.airline, r.flightNo, r.terminal && `Terminal ${r.terminal}`]
      .filter(Boolean)
      .join(" · ");
    return (
      <>
        <Stop
          local={utcToLocalInput(new Date(r.arrivalAt), TZ_CAIRO)}
          code="CAI"
          label="Tiba di"
          strong
        />
        {flight && (
          <p className="ml-[4.75rem] mt-1 text-sm text-ink/75 sm:ml-[6.5rem]">
            {flight}
          </p>
        )}
        <p className="mt-3 text-sm text-ink/65">Jam memakai waktu Kairo.</p>
      </>
    );
  }
  return (
    <>
      <ol>
        {r.flights.map((s, i) => {
          const next = r.flights[i + 1];
          const landed = segmentInstant(s.to, s.arrive);
          const dur = fmtDuration(segmentInstant(s.from, s.depart), landed);
          const wait =
            next && fmtDuration(landed, segmentInstant(next.from, next.depart));
          return (
            <li key={`${s.flightNo}-${s.depart}`}>
              <Stop
                local={s.depart}
                code={s.from}
                label="Berangkat dari"
              />
              <p className={`${between} my-1.5`}>
                {[s.airline || r.airline, s.flightNo, dur]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <Stop
                local={s.arrive}
                code={s.to}
                label="Tiba di"
                strong={!next}
              />
              {next && (
                <p className="my-3 border-y border-ink/10 py-2 text-sm font-medium text-ink/80 sm:my-4">
                  Transit di {airportCity(s.to)}
                  {wait ? `, ${wait}` : ""}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm text-ink/65 sm:mt-4">
        {r.terminal ? `Mendarat di Terminal ${r.terminal}. ` : ""}
        Jam memakai waktu setempat di tiap bandara.
      </p>
    </>
  );
}
