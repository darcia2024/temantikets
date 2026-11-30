"use client";

import { useEffect, useState } from "react";

const ZONES = [
  { label: "WIB", tz: "Asia/Jakarta" },
  { label: "CAI", tz: "Africa/Cairo" },
  { label: "UTC", tz: "UTC" },
];

const fmt = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

/** Ops-room clocks: Jakarta, Cairo and UTC, ticking every 15 seconds. */
export function WorldClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div
      className="flex items-center divide-x divide-ink/10 rounded-xl bg-white ring-1 ring-ink/10"
      aria-label="Jam dunia"
    >
      {ZONES.map((z) => (
        <div key={z.label} className="px-3 py-1.5 text-center leading-none">
          <span className="block text-[9px] font-semibold tracking-[0.15em] text-ink/40">
            {z.label}
          </span>
          <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums">
            {now ? fmt(now, z.tz) : "--:--"}
          </span>
        </div>
      ))}
    </div>
  );
}
