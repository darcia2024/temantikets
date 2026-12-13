import type { NextConfig } from "next";

// cacheComponents/partialPrefetching are intentionally off: this is an
// internal back-office where almost every page reads live data per request.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // Old links (already sent over WhatsApp) move to the new domain. /api is left out:
  // the landing page fetches it cross-origin and a redirect would break that request.
  async redirects() {
    const has = [{ type: "host" as const, value: "temantikets.vercel.app" }];
    return [
      { source: "/", has, destination: "https://temantiket.app", permanent: true },
      {
        source: "/:path((?!api/).*)",
        has,
        destination: "https://temantiket.app/:path",
        permanent: true,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
