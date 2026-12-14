import type { Metadata } from "next";
import { SITE_NAME } from "./site";

/**
 * Articles under /panduan. Adding one: a row here plus src/app/panduan/<slug>/page.tsx.
 * The list page, the sitemap and "Baca juga" follow this list.
 */
export const GUIDES = [
  {
    slug: "visa-on-arrival-mesir-untuk-pelajar",
    title: "Cara urus Visa on Arrival Mesir untuk pelajar",
    description:
      "Dokumen, urutan, waktu, dan biaya Visa on Arrival Mesir untuk pelajar Indonesia, dari kirim paspor sampai keluar Bandara Kairo.",
    updated: "2026-12-14",
  },
  {
    slug: "apa-itu-ok-to-board",
    title: "Apa itu OK to Board?",
    description:
      "Arti OK to Board untuk penerbangan ke Mesir, bedanya dengan visa, berapa lama prosesnya, dan apa yang ditunjukkan saat check-in.",
    updated: "2026-12-14",
  },
] as const;

export type Guide = (typeof GUIDES)[number];
export type GuideSlug = Guide["slug"];

export const guidePath = (slug: GuideSlug) => `/panduan/${slug}`;

export const getGuide = (slug: GuideSlug): Guide =>
  GUIDES.find((g) => g.slug === slug)!;

/** Own title, description and share text, so Google and WhatsApp show the article, not the homepage. */
export function guideMetadata(slug: GuideSlug): Metadata {
  const g = getGuide(slug);
  return {
    title: g.title,
    description: g.description,
    alternates: { canonical: guidePath(slug) },
    openGraph: {
      type: "article",
      locale: "id_ID",
      siteName: SITE_NAME,
      title: g.title,
      description: g.description,
      url: guidePath(slug),
      modifiedTime: g.updated,
      images: ["/opengraph-image"],
    },
  };
}
