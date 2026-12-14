import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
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
  const { ownerWa } = await siteInfo();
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
          <div className="mx-auto max-w-6xl px-4 pb-5 pt-2 sm:px-6 sm:pb-12 sm:pt-12">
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
