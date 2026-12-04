"use client";

import { Analytics } from "@vercel/analytics/next";
import { scrubUrl } from "@/lib/analytics-url";

/**
 * Plain Vercel Web Analytics: visitors and page views.
 * Pay/login/receipt links are masked, owner and Mandub pages are not tracked.
 */
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = scrubUrl(event.url);
        return url ? { ...event, url } : null;
      }}
    />
  );
}
