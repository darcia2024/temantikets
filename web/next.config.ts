import type { NextConfig } from "next";

// cacheComponents/partialPrefetching are intentionally off: this is an
// internal back-office where almost every page reads live data per request.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // The invoice PDF reads its fonts and logo from disk.
  outputFileTracingIncludes: {
    "/invoice/**": ["./src/assets/fonts/*.ttf", "./public/brand/logo-white.png", "./public/brand/stamp.png", "./public/brand/lunas.png", "./public/bank/*.png"],
    // The tracking link's preview picture is drawn per request.
    "/lacak/**": ["./src/assets/fonts/*.woff", "./src/assets/og/*.jpg", "./public/brand/logo-white.png"],
  },
  // Default is 1 MB, too small for photos and PDFs. Vercel itself stops at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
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
