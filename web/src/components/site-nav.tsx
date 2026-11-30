"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const LINKS = [
  { href: "/#tiket", label: "Tiket pesawat" },
  { href: "/#voa", label: "VOA Express" },
  { href: "/lacak", label: "Lacak" },
  { href: "/agen", label: "Jadi agen" },
  { href: "/#faq", label: "FAQ" },
];

function Svg({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

/**
 * Site navigation on the dark header of every public page.
 * Desktop: links, "Akun saya" and a "Pesan tiket" button. Phone: logo, account icon and a menu sheet.
 */
export function SiteNav({
  logo,
  waHref,
  maxWidth = "max-w-6xl",
}: {
  logo: ReactNode;
  waHref: string;
  maxWidth?: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
  }, [path]);

  const active = (href: string) => !href.includes("#") && path.startsWith(href);

  return (
    <header
      className={`relative z-30 mx-auto flex ${maxWidth} items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5`}
    >
      <Link href="/" aria-label="Temantiket, beranda" className="shrink-0">
        {logo}
      </Link>

      <nav
        aria-label="Menu utama"
        className="hidden items-center gap-0.5 rounded-full bg-white/[0.06] p-1 ring-1 ring-white/10 backdrop-blur lg:flex"
      >
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active(l.href) ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm transition ${active(l.href) ? "bg-white text-ink" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
          >
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-2">
        <Link
          href="/akun"
          aria-label="Akun saya"
          className="flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-white ring-1 ring-white/25 transition hover:bg-white/10 sm:px-4"
        >
          <Svg d="M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
          <span className="hidden sm:inline">Akun saya</span>
        </Link>
        <Link
          href="/request"
          className="hidden h-10 items-center gap-2 rounded-full bg-white pl-4 pr-1.5 text-sm font-medium text-ink transition hover:bg-brand-50 sm:flex"
        >
          Pesan tiket
          <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-white">
            <Svg d="M5 12h14m-5-5 5 5-5 5" size={14} />
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Tutup menu" : "Buka menu"}
          className="grid h-10 w-10 place-items-center rounded-full text-white ring-1 ring-white/25 transition hover:bg-white/10 lg:hidden"
        >
          <Svg d={open ? "m6 6 12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
        </button>
      </div>

      {open &&
        // Portal to <body> so the sheet floats above everything, whatever the header's stacking.
        createPortal(
          <>
            <button
              type="button"
              aria-label="Tutup menu"
              className="fixed inset-0 z-40 cursor-default bg-ink/30 backdrop-blur-[2px] lg:hidden"
              onClick={() => setOpen(false)}
            />
            <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+76px)] z-50 max-h-[calc(100dvh-96px)] overflow-y-auto origin-top animate-[pop_.16s_ease-out] rounded-3xl bg-white p-2 text-ink shadow-2xl shadow-ink/30 ring-1 ring-ink/5 lg:hidden">
              <ul>
                {LINKS.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between rounded-2xl px-4 py-3.5 text-[15px] font-medium hover:bg-ink/[0.03]"
                    >
                      {l.label}
                      <span className="text-ink/25">
                        <Svg d="m9 6 6 6-6 6" size={16} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-1 grid grid-cols-2 gap-2 border-t border-ink/5 p-2">
                <Link
                  href="/request"
                  onClick={() => setOpen(false)}
                  className="rounded-2xl bg-ink px-4 py-3 text-center text-sm font-medium text-white"
                >
                  Pesan tiket
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-2xl bg-brand-600 px-4 py-3 text-center text-sm font-medium text-white"
                >
                  Chat WhatsApp
                </a>
              </div>
            </div>
          </>,
          document.body,
        )}
    </header>
  );
}
