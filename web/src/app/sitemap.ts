import type { MetadataRoute } from "next";
import { guidePath, GUIDES } from "@/lib/guides";
import { PUBLIC_PATHS, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PUBLIC_PATHS.map((p) => ({
      url: `${SITE_URL}${p === "/" ? "" : p}`,
      changeFrequency: p === "/" ? ("weekly" as const) : ("monthly" as const),
      priority: p === "/" ? 1 : 0.7,
    })),
    ...GUIDES.map((g) => ({
      url: `${SITE_URL}${guidePath(g.slug)}`,
      lastModified: g.updated,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
