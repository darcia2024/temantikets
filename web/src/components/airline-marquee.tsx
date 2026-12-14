/** Decorative logo strip. All airlines are accepted, so this is not an allowlist. */
const AIRLINE_LOGOS: [name: string, iata: string][] = [
  ["Etihad", "EY"],
  ["Emirates", "EK"],
  ["EgyptAir", "MS"],
  ["flyadeal", "F3"],
  ["Saudia", "SV"],
  ["Qatar Airways", "QR"],
  ["Turkish Airlines", "TK"],
  ["Oman Air", "WY"],
  ["Garuda Indonesia", "GA"],
  ["flynas", "XY"],
  ["Kuwait Airways", "KU"],
  ["Gulf Air", "GF"],
  ["Malaysia Airlines", "MH"],
  ["Singapore Airlines", "SQ"],
  ["SriLankan Airlines", "UL"],
  ["Royal Jordanian", "RJ"],
  ["flydubai", "FZ"],
  ["Air Arabia", "G9"],
  ["Jazeera Airways", "J9"],
  ["Thai Airways", "TG"],
  ["Air Cairo", "SM"],
];

const half = Math.ceil(AIRLINE_LOGOS.length / 2);
const ROWS = [AIRLINE_LOGOS.slice(0, half), AIRLINE_LOGOS.slice(half)];

export function AirlineMarquee({ className = "" }: { className?: string }) {
  return (
    <div className={`space-y-2 py-0.5 ${className}`}>
      {ROWS.map((row, i) => (
        <div key={i} className={`marquee ${i % 2 ? "marquee-reverse" : ""}`}>
          <div className="marquee-track">
            {/* Two identical lists make the loop seamless. */}
            {[0, 1].map((copy) => (
              <ul
                key={copy}
                aria-hidden={copy === 1 || undefined}
                className="flex gap-2 pr-2"
              >
                {row.map(([name, iata]) => (
                  <li
                    key={iata}
                    className="grid h-11 w-24 shrink-0 sm:h-14 sm:w-32 place-items-center rounded-xl bg-white px-2 sm:px-3 ring-1 ring-inset ring-ink/10"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- external logo service */}
                    <img
                      src={`https://pics.avs.io/240/80/${iata}.png`}
                      alt={copy === 0 ? name : ""}
                      width={240}
                      height={80}
                      // Not lazy: tiles sliding in from outside the strip showed up blank.
                      className="h-7 w-auto sm:h-10 max-w-full object-contain"
                    />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
