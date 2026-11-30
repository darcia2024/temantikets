"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { WorldClock } from "./world-clock";

type NavItem = { href: string; label: string; icon: string };

// Menu grouped like an airline ERP: operations first, then sales, money and system.
const groups: { title: string; items: NavItem[] }[] = [
  {
    title: "Operasi",
    items: [
      {
        href: "/admin",
        label: "Ops Center",
        icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
      },
      {
        href: "/admin/tiket",
        label: "Tiket & PNR",
        icon: "M2 9V6a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6Zm11-4v14",
      },
      {
        href: "/admin/voa",
        label: "VOA & Arrival",
        icon: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5",
      },
      {
        href: "/admin/pantau",
        label: "Pantau",
        icon: "M3 3v18h18M7 15l4-4 3 3 5-6",
      },
    ],
  },
  {
    title: "Komersial",
    items: [
      {
        href: "/admin/customer",
        label: "Customer",
        icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8",
      },
      {
        href: "/admin/request",
        label: "Request",
        icon: "M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
      },
      {
        href: "/admin/agen",
        label: "Agen",
        icon: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
      },
    ],
  },
  {
    title: "Keuangan",
    items: [
      {
        href: "/admin/kas",
        label: "Kas",
        icon: "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7Zm0 0V6a2 2 0 0 1 2-2h10M16 13.5h.01",
      },
      {
        href: "/admin/supplier",
        label: "Supplier & deposit",
        icon: "M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6",
      },
      {
        href: "/admin/laporan",
        label: "Laporan",
        icon: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6m-6 4h4",
      },
    ],
  },
  {
    title: "Sistem",
    items: [
      {
        href: "/admin/lainnya",
        label: "Pengaturan",
        icon: "M4 6h16M4 12h16M4 18h16",
      },
    ],
  },
];
const allItems = groups.flatMap((g) => g.items);
function NavIcon({ d, size = 20 }: { d: string; size?: number }) {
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

const isActive = (path: string, href: string) =>
  href === "/admin" ? path === "/admin" : path.startsWith(href);

/** The menu itself: used by the desktop sidebar and the phone drawer. */
function NavPanel({
  logo,
  path,
  onNavigate,
}: {
  logo: ReactNode;
  path: string;
  onNavigate?: () => void;
}) {
  const link = (it: NavItem) => {
    const active = isActive(path, it.href);
    return (
      <li key={it.href}>
        <Link
          href={it.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition active:scale-[0.98] ${
            active
              ? "bg-white/[0.08] text-white"
              : "text-white/60 hover:bg-white/[0.05] hover:text-white"
          }`}
        >
          {active && (
            <span
              className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-sky-brand"
              aria-hidden
            />
          )}
          <span className={active ? "text-sky-brand" : ""}>
            <NavIcon d={it.icon} size={18} />
          </span>
          {it.label}
        </Link>
      </li>
    );
  };
  return (
    <div className="flex h-full flex-col overflow-y-auto rounded-[20px] bg-[#0a1628] p-3 text-white ring-1 ring-white/5">
      <Link href="/admin" onClick={onNavigate} className="px-3 pb-1 pt-3">
        {logo}
      </Link>
      <p className="px-3 pb-4 font-mono text-[10px] tracking-[0.2em] text-white/35">
        OPS CONSOLE · CGK⇄CAI
      </p>
      {groups.map((g) => (
        <div key={g.title} className="border-t border-white/[0.06] pb-3 pt-3">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">
            {g.title}
          </p>
          <ul className="space-y-0.5">{g.items.map(link)}</ul>
        </div>
      ))}
      <div className="mt-auto space-y-2 border-t border-white/[0.06] px-3 pt-3">
        <p className="flex items-center gap-2 text-[11px] text-white/50">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          Sistem online
        </p>
        <Link
          href="/"
          target="_blank"
          className="block text-[11px] text-white/40 hover:text-white"
        >
          Buka website ↗
        </Link>
      </div>
    </div>
  );
}

const TITLES: { prefix: string; title: string; parent?: string }[] = [
  { prefix: "/admin/tiket/baru", title: "Booking baru", parent: "Tiket" },
  { prefix: "/admin/tiket/", title: "Detail tiket", parent: "Tiket" },
  { prefix: "/admin/voa/baru", title: "Order VOA baru", parent: "VOA" },
  { prefix: "/admin/voa/", title: "Detail VOA", parent: "VOA" },
  {
    prefix: "/admin/customer/baru",
    title: "Customer baru",
    parent: "Customer",
  },
  { prefix: "/admin/customer/", title: "Detail customer", parent: "Customer" },
  { prefix: "/admin/supplier/", title: "Detail supplier", parent: "Supplier" },
  { prefix: "/admin/cari", title: "Pencarian" },
];

/** Desktop (lg+): ERP-style top bar with breadcrumb, global search and quick create. */
export function DesktopBar({ today }: { today: string }) {
  const path = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAddOpen(false);
  }, [path]);
  const sub = TITLES.find((t) => path.startsWith(t.prefix));
  const section = allItems.find((it) => isActive(path, it.href));
  const crumbs = sub
    ? [sub.parent ?? section?.label, sub.title].filter(Boolean)
    : [section?.label ?? "Admin"];
  return (
    <header className="sticky top-0 z-20 hidden border-b border-ink/[0.06] bg-[#f3f6f9]/85 backdrop-blur-xl lg:block">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-8">
        <nav
          aria-label="Lokasi"
          className="flex min-w-0 items-center gap-2 text-sm"
        >
          <span className="font-mono text-xs tracking-[0.15em] text-ink/40">
            TMT-OPS
          </span>
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-2">
              <span className="text-ink/25">/</span>
              <span
                className={
                  i === crumbs.length - 1
                    ? "font-semibold text-ink"
                    : "text-ink/50"
                }
              >
                {c}
              </span>
            </span>
          ))}
        </nav>
        <form
          action="/admin/cari"
          className="ml-auto flex w-full max-w-xs items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-ink/10 focus-within:ring-2 focus-within:ring-brand-500"
        >
          <NavIcon
            d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z"
            size={16}
          />
          <input
            name="q"
            placeholder="Cari customer, WA, kode order, PNR…"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink/35"
            aria-label="Cari"
          />
          <kbd className="hidden rounded bg-ink/[0.05] px-1.5 text-[10px] text-ink/40 xl:block">
            Enter
          </kbd>
        </form>
        <span className="sr-only">{today}</span>
        <WorldClock />
        <div className="relative">
          <button
            type="button"
            onClick={() => setAddOpen((v) => !v)}
            aria-expanded={addOpen}
            className="flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-brand-800"
          >
            <NavIcon d="M12 5v14M5 12h14" size={16} />
            Baru
          </button>
          {addOpen && (
            <>
              <button
                type="button"
                aria-label="Tutup"
                className="fixed inset-0 z-0 cursor-default"
                onClick={() => setAddOpen(false)}
              />
              <div className="absolute right-0 top-12 z-10 w-52 animate-[pop_.14s_ease-out] rounded-2xl bg-white p-1.5 shadow-2xl shadow-ink/15 ring-1 ring-ink/5">
                {[
                  { href: "/admin/tiket/baru", l: "Booking tiket" },
                  { href: "/admin/voa/baru", l: "Order VOA" },
                  { href: "/admin/customer/baru", l: "Customer baru" },
                ].map((a) => (
                  <Link
                    key={a.href}
                    href={a.href}
                    className="block rounded-xl px-3.5 py-2.5 text-sm font-medium hover:bg-ink/[0.04]"
                  >
                    {a.l}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 border-l border-ink/10 pl-4">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[linear-gradient(140deg,#0b3f66,#2a83b4)] text-xs font-semibold text-white">
            TT
          </span>
          <span className="hidden text-sm xl:block">
            <span className="block font-medium leading-tight">Owner</span>
            <span className="block text-xs text-ink/45">Temantiket</span>
          </span>
        </div>
      </div>
    </header>
  );
}

/** Desktop (lg+): fixed sidebar. */
export function SideNav({ logo }: { logo: ReactNode }) {
  const path = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 p-3 lg:block">
      <NavPanel logo={logo} path={path} />
    </aside>
  );
}

/**
 * Phone/tablet: an app-style top bar (menu, logo, quick add) and a drawer
 * that slides in from the left. No bottom navigation bar.
 */
export function MobileBar({
  logo,
  drawerLogo,
}: {
  logo: ReactNode;
  drawerLogo: ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  // Close menus when the page changes; lock page scroll while the drawer is open.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
    setAddOpen(false);
  }, [path]);
  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  const current = allItems.find((it) => isActive(path, it.href));

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-ink/[0.06] bg-[#f3f6f9]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Buka menu"
            aria-expanded={open}
            className="grid h-11 w-11 place-items-center rounded-full text-ink transition active:scale-90 active:bg-ink/[0.06]"
          >
            <NavIcon d="M4 7h16M4 12h10M4 17h16" size={22} />
          </button>
          <Link href="/admin" className="flex min-w-0 items-center gap-2">
            {logo}
            {current && current.href !== "/admin" && (
              <span className="truncate text-sm font-medium text-ink/50">
                · {current.label}
              </span>
            )}
          </Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAddOpen((v) => !v)}
              aria-label="Tambah"
              aria-expanded={addOpen}
              className="grid h-11 w-11 place-items-center rounded-full bg-ink text-white shadow-md shadow-ink/20 transition active:scale-90"
            >
              <NavIcon d="M12 5v14M5 12h14" size={20} />
            </button>
            {addOpen && (
              <>
                <button
                  type="button"
                  aria-label="Tutup"
                  className="fixed inset-0 z-0 cursor-default"
                  onClick={() => setAddOpen(false)}
                />
                <div className="absolute right-0 top-12 z-10 w-52 origin-top-right animate-[pop_.14s_ease-out] overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl shadow-ink/20 ring-1 ring-ink/5">
                  {[
                    { href: "/admin/tiket/baru", l: "Booking tiket" },
                    { href: "/admin/voa/baru", l: "Order VOA" },
                    { href: "/admin/customer/baru", l: "Customer baru" },
                  ].map((a) => (
                    <Link
                      key={a.href}
                      href={a.href}
                      className="block rounded-xl px-3.5 py-3 text-sm font-medium active:bg-ink/[0.05]"
                    >
                      {a.l}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Drawer */}
      <div
        className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
      >
        <button
          type="button"
          aria-label="Tutup menu"
          tabIndex={open ? 0 : -1}
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
        />
        <nav
          aria-label="Menu admin"
          className={`absolute inset-y-0 left-0 w-[82%] max-w-[300px] p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <NavPanel
            logo={drawerLogo}
            path={path}
            onNavigate={() => setOpen(false)}
          />
        </nav>
      </div>
    </>
  );
}
