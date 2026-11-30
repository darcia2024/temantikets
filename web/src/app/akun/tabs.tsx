"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Member area tabs on the gradient header; the open page is highlighted. */
export function AkunTabs({
  tabs,
}: {
  tabs: { href: string; label: string }[];
}) {
  const path = usePathname();
  return (
    <nav
      aria-label="Menu akun"
      className="mt-7 flex gap-1 overflow-x-auto rounded-full bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur [scrollbar-width:none] sm:w-fit"
    >
      {tabs.map((t) => {
        const active =
          t.href === "/akun" ? path === "/akun" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
              active
                ? "bg-white text-ink shadow-sm"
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
