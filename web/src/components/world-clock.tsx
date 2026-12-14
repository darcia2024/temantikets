"use client";

import { useEffect, useState } from "react";

const ZONES = [
  { label: "WIB", tz: "Asia/Jakarta" },
  { label: "Kairo", tz: "Africa/Cairo" },
];

const fmt = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

/** Jakarta and Cairo clocks as plain text, ticking every 15 seconds. */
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
      className="flex shrink-0 items-center gap-4"
      aria-label="Jam Jakarta dan Kairo"
    >
      {ZONES.map((z) => (
        <span
          key={z.label}
          className="text-sm tabular-nums text-white/90"
        >
          {z.label} {now ? fmt(now, z.tz) : "--:--"}
        </span>
      ))}
    </div>
  );
}
