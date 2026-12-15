"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Tab = { href: string; label: string };

function useActiveHref(tabs: Tab[]) {
  const path = usePathname();
  // The most specific tab wins, so /akun/agen/order highlights "Tracking", not "Agen".
  const match = (href: string) =>
    href === "/akun"
      ? path === "/akun"
      : path === href || path.startsWith(`${href}/`);
  return tabs
    .filter((t) => match(t.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

const ICONS: Record<string, string> = {
  "/akun":
    "M2 9V6a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6Zm11-4v14",
  "/akun/penumpang":
    "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8",
  "/akun/poin":
    "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z",
  "/akun/main":
    "M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15.5a3 3 0 0 0 5.2 2.3L9 16h6l1.8 1.8a3 3 0 0 0 5.2-2.3l-.7-6.9a4 4 0 0 0-4-3.6Z",
  "/akun/agen": "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  "/akun/agen/order":
    "M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-8.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
};

/**
 * Phone only: floating app-style tab bar. The open tab widens into a light pill
 * with its name; the others keep just their icon. Width, pill and icon all spring.
 */
export function AkunBottomBar({ tabs: all }: { tabs: Tab[] }) {
  const path = usePathname();
  // Six labels do not fit a small phone; agents reach Penumpang from the Order page.
  const tabs =
    all.length > 5 ? all.filter((t) => t.href !== "/akun/penumpang") : all;
  const openHref = useActiveHref(tabs);
  // Move the highlight on tap, before the next page has arrived.
  const [tapped, setTapped] = useState<{ from: string; href: string } | null>(
    null,
  );
  const activeHref = tapped?.from === path ? tapped.href : openHref;
  // An open game gets the whole screen; it has its own way back.
  if (path.startsWith("/akun/main/")) return null;
  return (
    <nav
      aria-label="Navigasi akun"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 sm:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-md items-center gap-1 rounded-[1.75rem] bg-navy p-2 ring-1 ring-white/15 shadow-[0_12px_32px_-8px_rgba(10,31,68,0.55)]">
        {tabs.map((t) => {
          const active = t.href === activeHref;
          return (
            <li
              key={t.href}
              className="h-full min-w-0 transition-[flex-grow] duration-500 ease-[cubic-bezier(0.3,1.3,0.4,1)] motion-reduce:transition-none"
              style={{ flexGrow: active ? 2.3 : 1, flexBasis: 0 }}
            >
              <Link
                href={t.href}
                onClick={() => setTapped({ from: path, href: t.href })}
                aria-current={t.href === openHref ? "page" : undefined}
                aria-label={t.label}
                className={`group relative flex h-full items-center justify-center gap-2 overflow-hidden rounded-[1.25rem] px-2 text-sm font-semibold transition-colors duration-300 active:scale-95 ${
                  active ? "text-navy" : "text-white/70 hover:text-white"
                }`}
              >
                {/* The pill grows out from the middle of the tab. */}
                <span
                  aria-hidden
                  className={`absolute inset-0 rounded-[1.25rem] bg-brand-200 transition-[opacity,scale] duration-500 ease-[cubic-bezier(0.3,1.4,0.4,1)] motion-reduce:transition-none ${
                    active ? "scale-100 opacity-100" : "scale-50 opacity-0"
                  }`}
                />
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={active ? 2.1 : 1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                  className={`relative shrink-0 ${active ? "tab-pop" : ""}`}
                >
                  <path d={ICONS[t.href] ?? ICONS["/akun"]} />
                </svg>
                <span
                  aria-hidden
                  className={`relative truncate transition-[max-width,opacity,translate] duration-500 ease-[cubic-bezier(0.3,1.3,0.4,1)] motion-reduce:transition-none ${
                    active ? "max-w-28 translate-x-0 opacity-100" : "max-w-0 -translate-x-2 opacity-0"
                  }`}
                >
                  {t.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
/** Member area tabs on the blue header; the open page is highlighted. */
export function AkunTabs({ tabs }: { tabs: Tab[] }) {
  const activeHref = useActiveHref(tabs);
  return (
    <nav
      aria-label="Menu akun"
      className="hidden gap-1 overflow-x-auto rounded-full bg-navy/35 p-1 [scrollbar-width:none] sm:flex sm:w-fit"
    >
      {tabs.map((t) => {
        const active = t.href === activeHref;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
              active
                ? "bg-white text-navy"
                : "text-white/90 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
