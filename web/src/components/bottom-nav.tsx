"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  {
    href: "/admin",
    label: "Hari ini",
    icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  },
  {
    href: "/admin/tiket",
    label: "Tiket",
    icon: "M2 9V6a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6Zm11-4v14",
  },
  {
    href: "/admin/voa",
    label: "VOA",
    icon: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5",
  },
  {
    href: "/admin/customer",
    label: "Customer",
    icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8",
  },
  { href: "/admin/lainnya", label: "Lainnya", icon: "M4 6h16M4 12h16M4 18h16" },
];

// Extra links shown only in the desktop sidebar; on phones they live under "Lainnya".
const more = [
  {
    href: "/admin/pantau",
    label: "Pantau",
    icon: "M3 3v18h18M7 15l4-4 3 3 5-6",
  },
  {
    href: "/admin/agen",
    label: "Agen",
    icon: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  },
  {
    href: "/admin/kas",
    label: "Kas",
    icon: "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7Zm0 0V6a2 2 0 0 1 2-2h10M16 13.5h.01",
  },
  {
    href: "/admin/laporan",
    label: "Laporan",
    icon: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6m-6 4h4",
  },
  {
    href: "/admin/request",
    label: "Request",
    icon: "M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  },
  {
    href: "/admin/supplier",
    label: "Supplier",
    icon: "M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6",
  },
];

function NavIcon({ d }: { d: string }) {
  return (
    <svg
      width="20"
      height="20"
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

/** Desktop-only sidebar, styled like the landing page header. */
export function SideNav({ logo }: { logo: React.ReactNode }) {
  const path = usePathname();
  const link = (it: { href: string; label: string; icon: string }) => {
    const active =
      it.href === "/admin" ? path === "/admin" : path.startsWith(it.href);
    return (
      <li key={it.href}>
        <Link
          href={it.href}
          aria-current={active ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
            active
              ? "bg-white text-ink shadow-sm"
              : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
        >
          <NavIcon d={it.icon} />
          {it.label}
        </Link>
      </li>
    );
  };
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 p-3 lg:block">
      <div className="flex h-full flex-col overflow-y-auto rounded-[24px] bg-[linear-gradient(180deg,#0b2240_0%,#0b3f66_60%,#2a83b4_100%)] p-4 text-white">
        <Link href="/admin" className="px-2 pb-6 pt-2">
          {logo}
        </Link>
        <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.15em] text-white/40">
          Utama
        </p>
        <ul className="space-y-1">{items.map(link)}</ul>
        <p className="px-3 pb-2 pt-6 text-[11px] font-medium uppercase tracking-[0.15em] text-white/40">
          Kelola
        </p>
        <ul className="space-y-1">{more.map(link)}</ul>
        <div className="mt-auto pt-6">
          <Link
            href="/"
            target="_blank"
            className="block rounded-xl px-3 py-2 text-xs text-white/50 hover:text-white"
          >
            Buka website ↗
          </Link>
        </div>
      </div>
    </aside>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-2xl grid-cols-5">
        {items.map((it) => {
          const active =
            it.href === "/admin" ? path === "/admin" : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-brand-600" : "text-gray-500"}`}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={it.icon} />
                </svg>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
