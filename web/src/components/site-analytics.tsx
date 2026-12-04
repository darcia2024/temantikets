"use client";

import { Analytics } from "@vercel/analytics/next";
import { track } from "@vercel/analytics";
import { useEffect } from "react";
import { scrubPath, scrubUrl } from "@/lib/analytics-url";

/** Agent/referral code remembered from an agent's link (set by the search box), if any. */
export function currentRefCode(): string | null {
  try {
    const m = document.cookie.match(/(?:^|; )tt_ref=([A-Z0-9]{4,12})/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/** Count a click to WhatsApp. `from` names the button; no phone numbers or message text. */
export function trackWa(from: string) {
  const page = scrubPath(window.location.pathname);
  if (page === null) return;
  track("WA klik", { dari: from.slice(0, 80), agen: currentRefCode() });
}

/**
 * Vercel Web Analytics for the public site: page views (with private links hidden) plus
 * a "WA klik" event for every WhatsApp link, and "Link agen dibuka" when someone arrives via ?ref=.
 */
export function SiteAnalytics() {
  useEffect(() => {
    // One listener covers every wa.me link on the site, wherever it is.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a) return;
      const href = a.getAttribute("href") ?? "";
      if (!/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) return;
      const label =
        a.getAttribute("data-track") ??
        (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      const page = scrubPath(window.location.pathname) ?? "";
      trackWa(`${page} · ${label || "WhatsApp"}`);
    };
    document.addEventListener("click", onClick, { capture: true });

    // Wait a moment so the analytics script is ready; an event sent earlier gets lost.
    const timer = window.setTimeout(() => {
      try {
        const ref = new URLSearchParams(window.location.search).get("ref");
        if (ref && /^[A-Za-z0-9]{4,12}$/.test(ref)) {
          const key = `tt_ref_seen_${ref.toUpperCase()}`;
          // Once per browser session, so a reload doesn't count twice.
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            track("Link agen dibuka", { agen: ref.toUpperCase() });
          }
        }
      } catch {}
    }, 1500);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);

  return (
    <Analytics
      beforeSend={(event) => {
        const url = scrubUrl(event.url);
        return url ? { ...event, url } : null;
      }}
    />
  );
}
