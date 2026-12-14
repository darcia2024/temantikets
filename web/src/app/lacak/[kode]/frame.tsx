import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { OWNER_WA } from "@/components/public-shell";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { waLink } from "@/lib/wa";

/** Order page frame: flat colour band with a very heavy headline, flat cards below it. */
export function LacakFrame({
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
  return (
    <div className="min-h-dvh bg-canvas text-base text-ink">
      <div className="p-2 sm:p-3">
        <header className="rounded-[28px] bg-ocean text-white">
          <SiteNav
            logo={<Logo tone="white" size={28} />}
            waHref={waLink(
              OWNER_WA(),
              "Assalamualaikum Temantiket, saya mau tanya.",
            )}
          />
          <div className="mx-auto max-w-6xl px-4 pb-7 pt-5 sm:px-6 sm:pb-12 sm:pt-12">
            <p className="text-sm font-semibold text-white/90 sm:text-base">
              {kicker}
            </p>
            <h1 className="mt-3 max-w-4xl text-balance text-[2.625rem] font-black leading-[0.96] tracking-[-0.035em] sm:text-6xl lg:text-7xl">
              {title}
            </h1>
            {extra}
          </div>
        </header>
      </div>
      <main className="mx-auto mt-1 max-w-6xl px-2 sm:mt-3 sm:px-6">
        {children}
      </main>
      <SiteFooter tabBar />
    </div>
  );
}

/** Flat white card: no shadow, no outline. The page background does the separating. */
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
    <section className={`rounded-3xl bg-white p-5 sm:p-7 ${className}`}>
      {title && (
        <h2 className="mb-5 text-2xl font-bold tracking-[-0.03em]">{title}</h2>
      )}
      {children}
    </section>
  );
}
