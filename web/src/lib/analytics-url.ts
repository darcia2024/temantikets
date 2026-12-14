// What Vercel Web Analytics may see of a page address. Pay, login and receipt links carry
// secret tokens, and order pages carry codes or ids: those are replaced by a placeholder.
// Owner-only and Mandub pages are not tracked at all.

const SKIP = [
  /^\/admin(\/|$)/,
  /^\/mandub(\/|$)/,
  /^\/login(\/|$)/,
  /^\/api(\/|$)/,
  /^\/f\//,
];

const PLACEHOLDERS: [RegExp, string][] = [
  [/^\/bayar\/[^/]+/, "/bayar/[token]"],
  [/^\/masuk\/[^/]+/, "/masuk/[token]"],
  [/^\/kwitansi\/[^/]+/, "/kwitansi/[token]"],
  [/^\/invoice\/[^/]+/, "/invoice/[token]"],
  [/^\/lacak\/[^/]+/, "/lacak/[kode]"],
  [/^\/akun\/tiket\/[^/]+/, "/akun/tiket/[id]"],
  [/^\/akun\/agen\/order\/(tiket|voa)\/[^/]+/, "/akun/agen/order/$1/[id]"],
];

// Only these query parameters are kept: the agent/referral code and campaign tags.
const KEEP_PARAMS = new Set([
  "ref",
  "utm_source",
  "utm_medium",
  "utm_campaign",
]);

/** The cleaned path for analytics (no origin), or null when the page must not be tracked. */
export function scrubPath(pathname: string): string | null {
  if (SKIP.some((r) => r.test(pathname))) return null;
  for (const [r, to] of PLACEHOLDERS)
    if (r.test(pathname)) return pathname.replace(r, to);
  return pathname;
}

/** Full URL version of scrubPath, keeping only safe query parameters. */
export function scrubUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const path = scrubPath(u.pathname);
  if (path === null) return null;
  const params = new URLSearchParams();
  for (const [k, v] of u.searchParams) {
    if (!KEEP_PARAMS.has(k)) continue;
    // Referral codes are short upper-case codes; anything else is dropped.
    if (k === "ref" && !/^[A-Za-z0-9]{4,12}$/.test(v)) continue;
    params.set(k, k === "ref" ? v.toUpperCase() : v.slice(0, 60));
  }
  const q = params.toString();
  return `${u.origin}${path}${q ? `?${q}` : ""}`;
}
