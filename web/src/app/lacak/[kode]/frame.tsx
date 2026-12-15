import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { getMember } from "@/lib/member";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

/** Order page frame: full-width colour band with the status, then plain content on white. */
export async function LacakFrame({
  kicker,
  title,
  extra,
  children,
}: {
  kicker: ReactNode;
  title: ReactNode;
  /** Shown under the headline (progress). */
  extra?: ReactNode;
  children: ReactNode;
}) {
  const [{ ownerWa }, member] = await Promise.all([siteInfo(), getMember()]);
  return (
    <div className="min-h-dvh bg-white text-base text-ink">
      <div>
        <header className="header-arc bg-ocean text-white">
          <SiteNav
            logo={<Logo tone="white" size={28} />}
            waHref={waLink(
              ownerWa,
              "Assalamualaikum Temantiket, saya mau tanya.",
            )}
          />
          <div className="mx-auto max-w-6xl px-4 pb-5 pt-2 sm:px-6 sm:pb-12 sm:pt-8">
            {/* A signed-in customer came here from their account; give them the way back. */}
            {member && (
              <Link
                href="/akun"
                className="group -ml-1 mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-navy/35 py-1.5 pl-2.5 pr-4 text-sm font-semibold text-white transition-[background-color,scale] hover:bg-navy/60 active:scale-95 sm:mb-6"
              >
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden className="transition-transform group-hover:-translate-x-0.5">
                  <path d="m12 5-5 5 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Kembali ke akun
              </Link>
            )}
            <p className="text-sm font-semibold text-white/90 sm:text-base">
              {kicker}
            </p>
            <h1 className="mt-1 max-w-4xl text-balance text-2xl sm:mt-3 font-bold leading-[1.15] tracking-[-0.022em] sm:text-4xl">
              {title}
            </h1>
            {extra}
          </div>
        </header>
      </div>
      <main className="mx-auto max-w-6xl px-4 pb-12 pt-5 sm:px-6 sm:pb-24 sm:pt-10">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

/** A block with a rule above it, no box. */
export function FlatCard({
  title,
  children,
  className = "",
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-t border-ink/15 pt-5 sm:pt-7 ${className}`}>
      {title && (
        <h2 className="mb-3 text-lg font-bold tracking-[-0.022em] sm:mb-5 sm:text-2xl sm:tracking-[-0.03em]">{title}</h2>
      )}
      {children}
    </section>
  );
}
