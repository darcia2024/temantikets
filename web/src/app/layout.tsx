import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { SiteAnalytics } from "@/components/site-analytics";
import { siteDescription, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { siteSettings } from "@/lib/site-info";

// Contact details and prices come from the admin settings. Saving them refreshes every
// page at once; this is the fallback when a page was built without the database.
export const revalidate = 600;

// One family everywhere: Inter. Public headlines use weight 700;
// the back office uses it at small sizes, with even-width numbers.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
export async function generateMetadata(): Promise<Metadata> {
  const description = siteDescription(await siteSettings());
  return {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · Temantiket" },
  description,
  applicationName: SITE_NAME,
  keywords: [
    "tiket Jakarta Kairo",
    "tiket CGK CAI",
    "VOA Mesir",
    "visa on arrival Mesir",
    "OK to Board Mesir",
    "tiket pesawat ke Mesir",
    "Masisir",
    "mahasiswa Al-Azhar",
    "Temantiket",
  ],
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description,
    url: "/",
  },
  twitter: { card: "summary_large_image" },
  // Google Search Console "HTML tag" check: put the code in GOOGLE_SITE_VERIFICATION on Vercel.
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
  appleWebApp: {
    capable: true,
    title: "Temantiket",
    statusBarStyle: "default",
  },
  };
}

export const viewport: Viewport = {
  themeColor: "#eef7fe",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // use the full screen on notched phones; bars pad with safe-area insets
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
