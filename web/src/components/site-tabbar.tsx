"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TabPill } from "@/components/tab-pill";

const ICON = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  track:
    "M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-8.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  agent:
    "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8",
  user: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  plane:
    "M10.5 21v-2.5L13 17v-4l8 2.5V13l-8-5V3.5a1.5 1.5 0 0 0-3 0V8l-8 5v2.5l8-2.5v4l2.5 1.5V21l-2-.5Z",
};

function Svg({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

type Tab = {
  href: string;
  label: string;
  d: string;
  match: (p: string) => boolean;
} | null;

const TABS: Tab[] = [
  { href: "/", label: "Beranda", d: ICON.home, match: (p) => p === "/" },
  {
    href: "/lacak",
    label: "Lacak",
    d: ICON.track,
    match: (p) => p.startsWith("/lacak"),
  },
  null,
  {
    href: "/agen",
    label: "Agen",
    d: ICON.agent,
    match: (p) => p === "/agen" || p.startsWith("/agen/"),
  },
  {
    href: "/akun",
    label: "Akun",
    d: ICON.user,
    match: (p) => p.startsWith("/akun") || p.startsWith("/masuk"),
  },
];

/** Phone only: app-style bottom tab bar for the public site, with "Pesan tiket" as the centre button. */
export function SiteTabBar() {
  const path = usePathname();
  // Move the highlight on tap, before the next page has arrived.
  const [tapped, setTapped] = useState<{ from: string; i: number } | null>(null);
  const open = TABS.findIndex((t) => t?.match(path));
  const current = tapped?.from === path ? tapped.i : open;
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] text-ink shadow-[0_-6px_24px_rgba(11,74,120,0.1)] ring-1 ring-brand-100 sm:hidden"
    >
      <ul className="relative mx-auto grid h-[68px] max-w-md grid-cols-5 items-center px-2">
        <TabPill index={current} count={TABS.length} />
        {TABS.map((t, i) => {
          if (!t) {
            const onRequest = path.startsWith("/request");
            return (
              <li key="pesan" className="flex justify-center">
                <Link
                  href="/request"
                  aria-label="Pesan tiket"
                  aria-current={onRequest ? "page" : undefined}
                  className="-mt-7 grid h-14 w-14 place-items-center rounded-full bg-brand-300 text-brand-900 group ring-4 ring-white transition active:scale-90"
                >
                  <span className="tab-plane transition-transform duration-300 group-active:-translate-y-1.5">
                    <Svg d={ICON.plane} size={26} />
                  </span>
                </Link>
              </li>
            );
          }
          const active = i === current;
          return (
            <li key={t.href} className="relative">
              <Link
                href={t.href}
                onClick={() => setTapped({ from: path, i })}
                aria-current={i === open ? "page" : undefined}
                className={`flex w-full flex-col items-center gap-0.5 py-1 text-xs font-medium transition active:scale-95 ${
                  active ? "text-brand-900" : "text-ink/55"
                }`}
              >
                <span
                  className={`grid h-8 w-14 place-items-center ${active ? "tab-pop" : ""}`}
                >
                  <Svg d={t.d} />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
