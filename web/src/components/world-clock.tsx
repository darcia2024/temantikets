"use client";

import { useEffect, useState } from "react";

const ZONES = [
  { label: "WIB", tz: "Asia/Jakarta" },
  { label: "CAI", tz: "Africa/Cairo" },
];

const fmt = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

/** Jakarta and Cairo clocks as two small chips, ticking every 15 seconds. */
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
      className="flex items-center gap-1.5"
      aria-label="Jam Jakarta dan Kairo"
    >
      {ZONES.map((z) => (
        <span
          key={z.label}
          className="rounded-full bg-white px-3 py-1.5 text-xs font-medium tabular-nums text-brand-800 ring-1 ring-brand-100"
        >
          {z.label} {now ? fmt(now, z.tz) : "--:--"}
        </span>
      ))}
    </div>
  );
}
