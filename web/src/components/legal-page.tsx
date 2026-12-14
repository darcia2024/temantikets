import Link from "next/link";
import type { ReactNode } from "react";
import { PublicShell } from "@/components/public-shell";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Shared layout of /syarat and /privasi: contents on the left (desktop), plain numbered sections on the right. */
export function LegalPage({
  title,
  lead,
  updated,
  sections,
  other,
}: {
  title: string;
  lead: string;
  updated: string;
  sections: LegalSection[];
  other: { href: string; label: string };
}) {
  return (
    <PublicShell top={title} lead={lead} photo={null}>
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-20">
        <nav
          aria-label="Daftar isi"
          className="hidden lg:sticky lg:top-8 lg:block lg:self-start"
        >
          <ol className="text-sm">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="block py-1.5 text-ink/75 underline-offset-4 hover:text-ink hover:underline"
                >
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="max-w-prose">
          <p className="text-sm text-ink/70">Berlaku sejak {updated}</p>
          {sections.map((s, i) => (
            <section
              key={s.id}
              id={s.id}
              className="mt-5 scroll-mt-6 border-t border-ink/15 pt-5 sm:mt-8 sm:pt-8"
            >
              <h2 className="text-lg font-bold leading-tight tracking-[-0.022em] sm:text-2xl">
                {i + 1}. {s.title}
              </h2>
              <div className="mt-2 space-y-2.5 text-[0.9375rem] leading-relaxed text-ink/85 sm:mt-4 sm:space-y-3 sm:text-base [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}
          <p className="mt-8 border-t border-ink/15 pt-5 text-sm">
            Baca juga:{" "}
            <Link
              href={other.href}
              className="font-semibold text-brand-700 underline underline-offset-4"
            >
              {other.label}
            </Link>
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
