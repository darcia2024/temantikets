import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { waLink } from "@/lib/wa";

const OWNER_WA = () => process.env.OWNER_WA || "6281311506025";

/** "6281311506025" → "+62 813-1150-6025" */
function prettyWa(n: string) {
  const m = /^62(\d{3})(\d{4})(\d+)$/.exec(n);
  return m ? `+62 ${m[1]}-${m[2]}-${m[3]}` : `+${n}`;
}

const COLUMNS = [
  {
    h: "Layanan",
    l: [
      { href: "/#tiket", t: "Tiket Jakarta ⇄ Kairo" },
      { href: "/#voa", t: "Visa Munakhabat Mesir" },
      { href: "/#layanan", t: "Paket hemat & tiket void" },
      { href: "/request", t: "Request tiket" },
    ],
  },
  {
    h: "Order kamu",
    l: [
      { href: "/lacak", t: "Lacak order" },
      { href: "/akun", t: "Akun saya" },
      { href: "/akun/poin", t: "Poin & ajak teman" },
      { href: "/agen", t: "Jadi agen" },
    ],
  },
  {
    h: "Bantuan",
    l: [
      { href: "/#faq", t: "Pertanyaan umum" },
      {
        href: "https://instagram.com/temantiket.co",
        t: "Instagram @temantiket.co",
      },
      { href: "https://voatemantiket.site", t: "voatemantiket.site" },
    ],
  },
];

/** Footer for every public page: a dark rounded block that mirrors the header. */
export function SiteFooter({
  maxWidth = "max-w-6xl",
  credits,
  tabBar = false,
}: {
  maxWidth?: string;
  credits?: ReactNode;
  /** Leave room on phones for the member area's bottom tab bar. */
  tabBar?: boolean;
}) {
  const wa = OWNER_WA();
  const waHref = waLink(wa, "Assalamualaikum Temantiket, saya mau tanya.");
  return (
    <div
      className={`p-2 pt-8 sm:p-3 sm:pt-16 ${tabBar ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))]" : "pb-[calc(0.5rem+env(safe-area-inset-bottom))]"}`}
    >
      <footer className="relative isolate overflow-hidden rounded-[28px] bg-navy text-white">
        <div className={`mx-auto ${maxWidth} px-4 pt-6 sm:px-8 sm:pt-14`}>
          <div className="grid gap-6 sm:gap-8 lg:grid-cols-[1.2fr_2fr] lg:gap-16">
            <div>
              <Logo tone="white" size={30} />
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/85 sm:mt-4">
                Tiket CGK ⇄ CAI dan Visa Munakhabat Mesir untuk Masisir dan
                keluarga, sejak 2019.
              </p>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex h-11 items-center sm:mt-5 sm:h-12 gap-2.5 rounded-full bg-white pl-4 pr-5 font-medium text-ink transition hover:bg-brand-50 active:scale-[0.98]"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden
                  className="text-brand-600"
                >
                  <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2Z" />
                </svg>
                <span className="tabular-nums">{prettyWa(wa)}</span>
              </a>
            </div>
            {/* Member pages have the tab bar and the menu, so phones skip the link list there. */}
            <div
              className={`${tabBar ? "hidden sm:grid" : "grid"} grid-cols-2 gap-x-4 gap-y-5 text-sm sm:grid-cols-3 sm:gap-x-6 sm:gap-y-7`}
            >
              {COLUMNS.map((c) => (
                <div key={c.h}>
                  <p className="text-sm font-medium text-white/60">{c.h}</p>
                  <ul className="mt-1.5 space-y-1 sm:mt-3 sm:space-y-2">
                    {c.l.map((x) => (
                      <li key={x.t}>
                        {x.href.startsWith("http") ? (
                          <a
                            href={x.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-white/90 transition hover:text-white"
                          >
                            {x.t}
                          </a>
                        ) : (
                          <Link
                            href={x.href}
                            className="text-white/90 transition hover:text-white"
                          >
                            {x.t}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2 py-4 text-xs sm:mt-10 sm:gap-3 sm:py-6 text-white/70 sm:flex-row sm:items-start sm:justify-between">
            <p className="shrink-0">
              © {new Date().getFullYear()} Temantiket · mudah, cepat, amanah
            </p>
            {credits && (
              <div className="max-w-2xl sm:text-right [&_a]:underline">
                {credits}
              </div>
            )}
          </div>
        </div>
        <p
          aria-hidden
          className="pointer-events-none -mb-[3vw] select-none whitespace-nowrap text-center text-[19vw] font-semibold leading-[0.85] tracking-tighter text-white/[0.07] lg:-mb-6 lg:text-[210px]"
        >
          temantiket
        </p>
      </footer>
    </div>
  );
}
