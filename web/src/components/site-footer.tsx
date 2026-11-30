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
      { href: "/#voa", t: "VOA Mesir Express" },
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
      { href: "/#faq", t: "Cara bayar" },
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
}: {
  maxWidth?: string;
  credits?: ReactNode;
}) {
  const wa = OWNER_WA();
  const waHref = waLink(wa, "Assalamualaikum Temantiket, saya mau tanya.");
  return (
    <div className="p-2 pt-10 sm:p-3 sm:pt-16">
      <footer className="relative isolate overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#0b2240_0%,#0b3f66_100%)] text-white">
        <div className={`mx-auto ${maxWidth} px-5 pt-12 sm:px-8 sm:pt-14`}>
          <div className="grid gap-10 lg:grid-cols-[1.2fr_2fr] lg:gap-16">
            <div>
              <Logo tone="white" size={30} />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
                Tiket CGK ⇄ CAI dan VOA Mesir Express untuk Masisir dan
                keluarga, sejak 2019. Mudah, cepat, amanah.
              </p>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 flex w-fit items-center gap-3 rounded-2xl bg-white/[0.07] p-3 pr-5 ring-1 ring-white/10 transition hover:bg-white/[0.12]"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden
                  >
                    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2Z" />
                  </svg>
                </span>
                <span>
                  <span className="block text-xs text-white/50">
                    Chat WhatsApp
                  </span>
                  <span className="block font-medium tabular-nums">
                    {prettyWa(wa)}
                  </span>
                </span>
              </a>
            </div>
            <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3">
              {COLUMNS.map((c) => (
                <div key={c.h}>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-brand">
                    {c.h}
                  </p>
                  <ul className="mt-4 space-y-2.5">
                    {c.l.map((x) => (
                      <li key={x.t}>
                        {x.href.startsWith("http") ? (
                          <a
                            href={x.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-white/70 transition hover:text-white"
                          >
                            {x.t}
                          </a>
                        ) : (
                          <Link
                            href={x.href}
                            className="text-white/70 transition hover:text-white"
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

          <div className="mt-12 flex flex-col gap-3 border-t border-white/10 py-6 text-xs text-white/45 sm:flex-row sm:items-start sm:justify-between">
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
          className="pointer-events-none -mb-[3vw] select-none whitespace-nowrap text-center text-[19vw] font-semibold leading-[0.85] tracking-tighter text-white/[0.04] lg:-mb-6 lg:text-[210px]"
        >
          temantiket
        </p>
      </footer>
    </div>
  );
}
