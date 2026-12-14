"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { WorldClock } from "./world-clock";

type NavItem = { href: string; label: string; icon: string };

// Menu grouped like an airline ERP: operations first, then sales, money and system.
const groups: { title: string; items: NavItem[] }[] = [
  {
    title: "Operasi",
    items: [
      {
        href: "/admin",
        label: "Beranda",
        icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
      },
      {
        href: "/admin/order",
        label: "Buku order",
        icon: "M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5Zm0 14a2 2 0 0 1 2-2h13M8 7h7M8 11h7",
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
        href: "/admin/visa-student",
        label: "Visa student",
        icon: "M2 9l10-5 10 5-10 5L2 9Zm4 2.2V16c2 2 10 2 12 0v-4.8M22 9v6",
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
        label: "Supplier",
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
const iconOf = (href: string) => allItems.find((i) => i.href === href)!.icon;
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

/** The full menu, used by the phone drawer. */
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
          className={`flex min-h-11 items-center gap-3 px-3 ${
            active
              ? "font-bold text-ink"
              : "font-medium text-ink/75 hover:text-ink"
          }`}
        >
          <span className={active ? "text-brand-700" : "text-ink/50"}>
            <NavIcon d={it.icon} size={18} />
          </span>
          {it.label}
        </Link>
      </li>
    );
  };
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-white p-3 text-ink">
      <Link href="/admin" onClick={onNavigate} className="px-3 pb-1 pt-3">
        {logo}
      </Link>
      <p className="px-3 pb-3 text-xs text-ink/55">Back-office CGK ⇄ CAI</p>
      {groups.map((g) => (
        <div key={g.title} className="pb-2 pt-3">
          <p className="px-3 pb-1.5 text-xs font-medium text-ink/50">
            {g.title}
          </p>
          <ul className="space-y-0.5">{g.items.map(link)}</ul>
        </div>
      ))}
      <div className="mt-auto space-y-3 px-1 pt-4">
        <Link
          href="/admin/tiket/baru"
          onClick={onNavigate}
          className="flex h-11 items-center justify-center gap-2 rounded-full bg-brand-300 text-sm font-semibold text-navy transition hover:bg-brand-200 active:scale-[0.98]"
        >
          <NavIcon d="M12 5v14M5 12h14" size={16} />
          Booking baru
        </Link>
        <Link
          href="/"
          target="_blank"
          className="block px-2 text-xs text-ink/60 hover:text-ink"
        >
          Buka website ↗
        </Link>
      </div>
    </div>
  );
}

/** Desktop (lg+): ERP shell. Modules in a fixed sidebar, search and "Baru" in the top bar. */
export function DesktopBar({ logo }: { logo: ReactNode }) {
  const path = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAddOpen(false);
  }, [path]);
  const search = useRef<HTMLInputElement>(null);
  // "/" jumps to the search box from anywhere, Escape closes the "Baru" menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAddOpen(false);
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      if (e.key !== "/" || typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!search.current?.offsetParent) return; // phones have their own search page
      e.preventDefault();
      search.current.focus();
      search.current.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <aside className="on-ocean fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto bg-ocean text-white [scrollbar-color:rgb(255_255_255/0.4)_transparent] [scrollbar-width:thin] lg:flex">
        <Link href="/admin" className="px-6 pb-5 pt-5 [@media(max-height:50rem)]:pb-3 [@media(max-height:50rem)]:pt-4">
          {logo}
        </Link>
        <nav aria-label="Menu admin" className="flex-1 px-3 pb-4">
          {groups.map((g) => (
            <div key={g.title} className="pt-4 first:pt-0 [@media(max-height:50rem)]:pt-2">
              <p className="px-2.5 pb-1 text-xs font-medium text-white/80">{g.title}</p>
              <ul>
                {g.items.map((it) => {
                  const active = isActive(path, it.href);
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-10 items-center gap-3 rounded-xl [@media(max-height:50rem)]:min-h-8 px-2.5 text-sm transition-colors ${
                          active
                            ? "bg-white font-semibold text-navy [&>svg]:text-brand-700"
                            : "font-medium text-white hover:bg-white/15"
                        }`}
                      >
                        <NavIcon d={it.icon} size={17} />
                        {it.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <Link href="/" target="_blank" className="px-6 py-4 text-xs text-white/85 [@media(max-height:50rem)]:py-2 hover:text-white hover:underline hover:underline-offset-4">
          Buka website ↗
        </Link>
      </aside>

      <header className="on-ocean sticky top-0 z-20 hidden bg-ocean text-white lg:block">
        <div className="flex h-16 items-center gap-6 px-[var(--gut)]">
          <form
            action="/admin/cari"
            className="flex w-full max-w-md items-center gap-2 rounded-full bg-white px-4 text-ink focus-within:ring-[3px] focus-within:ring-brand-300"
          >
            <NavIcon d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" size={16} />
            <input
              ref={search}
              name="q"
              aria-keyshortcuts="/"
              placeholder="Cari nama, WA, kode order, PNR"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink/60"
              aria-label="Cari"
            />
            <kbd aria-hidden className="rounded-md bg-brand-100 px-2 py-0.5 font-sans text-xs font-semibold text-brand-800">
              /
            </kbd>
          </form>
          <div className="ml-auto font-medium">
            <WorldClock />
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAddOpen((v) => !v)}
              aria-expanded={addOpen}
              className="flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-navy hover:bg-brand-100"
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
                <div className="absolute right-0 top-12 z-10 w-52 animate-[pop_.14s_ease-out] rounded-xl bg-white p-1.5 text-ink shadow-lg shadow-ink/20 ring-1 ring-ink/10">
                  {[
                    { href: "/admin/tiket/baru", l: "Booking tiket" },
                    { href: "/admin/voa/baru", l: "Order VOA" },
                    { href: "/admin/visa-student/baru", l: "Visa student" },
                    { href: "/admin/customer/baru", l: "Customer baru" },
                  ].map((a) => (
                    <Link
                      key={a.href}
                      href={a.href}
                      className="block rounded-lg px-3.5 py-2.5 text-sm font-medium hover:bg-brand-100"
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
    </>
  );
}

/**
 * Phone/tablet: an app-style top bar (logo, search), a bottom tab bar with a
 * centre "new" button, and the full menu as a drawer from the left.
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

  return (
    <>
      <header className="sticky top-0 z-30 bg-ocean pt-[env(safe-area-inset-top)] text-white lg:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link href="/admin">{logo}</Link>
          <Link
            href="/admin/cari"
            aria-label="Cari"
            className="-mr-2.5 grid h-11 w-11 place-items-center rounded-full transition active:scale-90"
          >
            <NavIcon
              d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z"
              size={22}
            />
          </Link>
        </div>
      </header>

      {/* Bottom tab bar (phone) */}
      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/15 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
          {[
            { href: "/admin", label: "Beranda", d: iconOf("/admin") },
            { href: "/admin/tiket", label: "Tiket", d: iconOf("/admin/tiket") },
            null,
            { href: "/admin/voa", label: "VOA", d: iconOf("/admin/voa") },
            { href: "menu", label: "Menu", d: "M4 7h16M4 12h10M4 17h16" },
          ].map((t) => {
            if (!t)
              return (
                <li key="add" className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setAddOpen(true)}
                    aria-label="Buat baru"
                    aria-expanded={addOpen}
                    className="grid h-12 w-12 place-items-center rounded-full bg-brand-300 text-navy transition active:scale-90"
                  >
                    <NavIcon d="M12 5v14M5 12h14" size={24} />
                  </button>
                </li>
              );
            const isMenu = t.href === "menu";
            const active = isMenu
              ? open
              : isActive(path, t.href) && !addOpen && !open;
            const cls = `flex w-full flex-col items-center gap-0.5 py-1 text-xs font-medium transition active:scale-95 ${
              active ? "font-semibold text-brand-700" : "text-ink/70"
            }`;
            const icon = <NavIcon d={t.d} size={22} />;
            return (
              <li key={t.href}>
                {isMenu ? (
                  <button
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-expanded={open}
                    className={cls}
                  >
                    {icon}
                    {t.label}
                  </button>
                ) : (
                  <Link
                    href={t.href}
                    aria-current={active ? "page" : undefined}
                    className={cls}
                  >
                    {icon}
                    {t.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* "Buat baru" sheet */}
      <div
        className={`fixed inset-0 z-40 lg:hidden ${addOpen ? "" : "pointer-events-none"}`}
        inert={!addOpen}
      >
        <button
          type="button"
          aria-label="Tutup"
          tabIndex={addOpen ? 0 : -1}
          onClick={() => setAddOpen(false)}
          className={`absolute inset-0 bg-ink/40 transition-opacity duration-300 ${addOpen ? "opacity-100" : "opacity-0"}`}
        />
        <div
          className={`absolute inset-x-0 bottom-0 rounded-t-2xl bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
            addOpen ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <p className="pb-3 pt-2 text-lg font-bold text-ink">Buat baru</p>
          <ul className="divide-y divide-ink/15 border-t border-ink/15">
            {[
              {
                href: "/admin/tiket/baru",
                l: "Booking tiket",
                s: "Tiket pesawat CGK ⇄ CAI",
                d: iconOf("/admin/tiket"),
              },
              {
                href: "/admin/voa/baru",
                l: "Order VOA",
                s: "Visa on Arrival Mesir",
                d: iconOf("/admin/voa"),
              },
              {
                href: "/admin/visa-student/baru",
                l: "Visa student",
                s: "Visa Entry Student, diurus di Jakarta",
                d: iconOf("/admin/visa-student"),
              },
              {
                href: "/admin/customer/baru",
                l: "Customer baru",
                s: "Simpan data pelanggan",
                d: iconOf("/admin/customer"),
              },
            ].map((a) => (
              <li key={a.href}>
                <Link
                  href={a.href}
                  onClick={() => setAddOpen(false)}
                  className="flex items-center gap-4 py-3"
                >
                  <span className="text-brand-700">
                    <NavIcon d={a.d} size={22} />
                  </span>
                  <span>
                    <span className="block text-base font-semibold text-ink">
                      {a.l}
                    </span>
                    <span className="block text-sm text-ink/65">{a.s}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Drawer */}
      <div
        className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`}
        inert={!open}
      >
        <button
          type="button"
          aria-label="Tutup menu"
          tabIndex={open ? 0 : -1}
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-ink/40 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
        />
        <nav
          aria-label="Menu admin"
          className={`absolute inset-y-0 left-0 w-[82%] max-w-[300px] overflow-hidden bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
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
