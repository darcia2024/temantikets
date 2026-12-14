import Link from "next/link";
import type { ReactNode } from "react";
import { PublicShell } from "@/components/public-shell";
import { getGuide, guidePath, GUIDES, type GuideSlug } from "@/lib/guides";
import type { PhotoName } from "@/lib/photos";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

export type GuideSection = { id: string; title: string; body: ReactNode };

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(iso));

/** One article: the short answer first, then sections, then a WhatsApp link. Contents on the left on desktop. */
export async function GuidePage({
  slug,
  photo,
  answer,
  offer,
  sections,
  cta,
}: {
  slug: GuideSlug;
  photo: PhotoName;
  /** The question answered in a few sentences, before any detail. */
  answer: ReactNode;
  /** One or two sentences on what Temantiket takes over, next to the first WhatsApp button. */
  offer: ReactNode;
  sections: GuideSection[];
  cta: { title: string; body: string; label: string; waText: string };
}) {
  const g = getGuide(slug);
  const { ownerWa } = await siteInfo();
  const url = `${SITE_URL}${guidePath(slug)}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: g.title,
      description: g.description,
      dateModified: g.updated,
      inLanguage: "id",
      mainEntityOfPage: url,
      image: `${SITE_URL}/opengraph-image`,
      author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: "Panduan", item: `${SITE_URL}/panduan` },
        { name: g.title, item: url },
      ].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x })),
    },
  ];
  return (
    <PublicShell
      top={g.title}
      photo={photo}
      eyebrow={
        <>
          <Link href="/panduan" className="underline underline-offset-4">
            Panduan
          </Link>
          , diperbarui {longDate(g.updated)}
        </>
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-20">
        <nav
          aria-label="Daftar isi"
          className="hidden lg:sticky lg:top-8 lg:block lg:self-start"
        >
          <p className="text-sm font-semibold">Isi panduan</p>
          <ol className="mt-1 text-sm">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="block py-1.5 text-ink/75 underline-offset-4 hover:text-ink hover:underline"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="max-w-prose">
          <div className="space-y-3 text-lg leading-relaxed sm:text-xl sm:leading-relaxed">
            {answer}
          </div>
          <div className="mt-5 border-l-4 border-brand-300 pl-4 sm:mt-7 sm:pl-5">
            <p className="leading-relaxed">{offer}</p>
            <a
              href={waLink(ownerWa, cta.waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center rounded-full bg-brand-300 px-5 font-semibold text-navy hover:bg-brand-200"
            >
              {cta.label}
            </a>
          </div>
          {sections.map((s) => (
            <section
              key={s.id}
              id={s.id}
              className="mt-7 scroll-mt-6 border-t border-ink/15 pt-6 sm:mt-10 sm:pt-9"
            >
              <h2 className="text-balance text-xl font-bold leading-tight tracking-[-0.022em] sm:text-2xl">
                {s.title}
              </h2>
              <div className="mt-2.5 space-y-3 leading-relaxed text-ink/85 sm:mt-4 [&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-3 [&_ol]:pl-5 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}

          <aside className="mt-8 rounded-xl bg-brand-200 p-5 text-navy sm:mt-12 sm:p-7">
            <p className="text-xl font-bold leading-tight tracking-[-0.02em] sm:text-2xl">
              {cta.title}
            </p>
            <p className="mt-1.5 sm:mt-2">{cta.body}</p>
            <a
              href={waLink(ownerWa, cta.waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-5 font-semibold text-white hover:bg-navy/90"
            >
              {cta.label}
            </a>
          </aside>

          <p className="mt-8 font-semibold">Baca juga</p>
          <ul className="mt-1">
            {GUIDES.filter((x) => x.slug !== slug).map((x) => (
              <li key={x.slug}>
                <Link
                  href={guidePath(x.slug)}
                  className="inline-block py-1.5 font-medium text-brand-700 underline underline-offset-4"
                >
                  {x.title}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/#faq"
                className="inline-block py-1.5 font-medium text-brand-700 underline underline-offset-4"
              >
                Pertanyaan yang sering ditanya
              </Link>
            </li>
          </ul>
        </article>
      </div>
    </PublicShell>
  );
}
