import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

/** "6281311506025" → "+62 813 1150 6025" */
function prettyWa(n: string) {
  const m = /^62(\d{3})(\d{4})(\d+)$/.exec(n);
  return m ? `+62 ${m[1]} ${m[2]} ${m[3]}` : `+${n}`;
}

const COLUMNS = [
  {
    h: "Layanan",
    l: [
      { href: "/#tiket", t: "Tiket pesawat" },
      { href: "/#voa", t: "Visa on Arrival" },
      { href: "/visa-student", t: "Visa Entry Student" },
      { href: "/#layanan", t: "Daftar layanan" },
      { href: "/request", t: "Request tiket" },
    ],
  },
  {
    h: "Pelanggan",
    l: [
      { href: "/lacak", t: "Lacak order" },
      { href: "/akun", t: "Akun saya" },
      { href: "/agen", t: "Jadi agen" },
      { href: "/panduan", t: "Panduan ke Mesir" },
      { href: "/#faq", t: "Sering ditanya" },
    ],
  },
];

const heading = "text-sm font-semibold text-white";
const link =
  "text-white/75 underline-offset-4 transition-colors hover:text-white hover:underline";

/** Footer for every public page: who we are, links, contact, then the legal line. */
export async function SiteFooter({
  maxWidth = "max-w-6xl",
  credits,
  tabBar = false,
}: {
  maxWidth?: string;
  credits?: ReactNode;
  /** Leave room on phones for the member area's bottom tab bar. */
  tabBar?: boolean;
}) {
  const { ownerWa: wa, instagram } = await siteInfo();
  const contacts = [
    {
      k: "WhatsApp",
      v: prettyWa(wa),
      href: waLink(wa, "Assalamualaikum Temantiket, saya mau tanya."),
    },
    ...(instagram
      ? [{ k: "Instagram", v: `@${instagram}`, href: `https://instagram.com/${instagram}` }]
      : []),
  ];
  return (
    <footer
      className={`bg-navy text-sm text-white ${tabBar ? "pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:pb-0" : "pb-[env(safe-area-inset-bottom)]"}`}
    >
      <div className={`mx-auto ${maxWidth} px-4 pt-9 sm:px-6 sm:pt-16`}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-[1.7fr_1fr_1fr_1.1fr] lg:gap-x-12">
          <div className="col-span-2 lg:col-span-1">
            <Logo tone="white" size={32} />
            <p className="mt-3 max-w-72 leading-relaxed text-white/75 sm:mt-4">
              Tiket pesawat Jakarta-Kairo dan Visa on Arrival Mesir untuk
              Masisir dan keluarga, sejak 2019.
            </p>
          </div>

          {/* Member pages have the tab bar and the menu, so phones skip the link lists there. */}
          {COLUMNS.map((c) => (
            <nav
              key={c.h}
              aria-label={c.h}
              className={tabBar ? "hidden sm:block" : ""}
            >
              <p className={heading}>{c.h}</p>
              <ul className="mt-1.5 sm:mt-3">
                {c.l.map((x) => (
                  <li key={x.href}>
                    <Link
                      href={x.href}
                      className={`inline-block py-1.5 ${link}`}
                    >
                      {x.t}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          {/* Phones: label left, value right, across both columns. Desktop: a fourth column. */}
          <div className="col-span-2 border-t border-white/15 pt-5 lg:col-span-1 lg:border-t-0 lg:pt-0">
            <p className={heading}>Kontak</p>
            <dl className="mt-1.5 sm:mt-3">
              {contacts.map((c) => (
                <div
                  key={c.k}
                  className="flex items-baseline justify-between gap-4 py-1.5 sm:justify-start lg:block lg:pb-3"
                >
                  <dt className="text-white/75 sm:w-24 lg:w-auto">{c.k}</dt>
                  <dd>
                    <a
                      href={c.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="whitespace-nowrap font-medium text-white underline-offset-4 hover:underline"
                    >
                      {c.v}
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-t border-white/15 py-4 text-xs text-white/70 sm:mt-12 sm:py-6">
          <p className="w-full py-1 sm:mr-auto sm:w-auto">
            © {new Date().getFullYear()} Temantiket
          </p>
          <Link href="/syarat" className={`py-1 ${link}`}>
            Syarat & Ketentuan
          </Link>
          <Link href="/privasi" className={`py-1 ${link}`}>
            Kebijakan Privasi
          </Link>
          {credits && (
            // Photo licences ask for credit; folded so the list of names does not fill the footer.
            <details className="open:w-full">
              <summary className="cursor-pointer list-none py-1 underline-offset-4 hover:text-white hover:underline [&::-webkit-details-marker]:hidden">
                Kredit foto
              </summary>
              <div className="max-w-3xl pb-1 leading-relaxed [&_a]:underline">
                {credits}
              </div>
            </details>
          )}
        </div>
      </div>
    </footer>
  );
}
