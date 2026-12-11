import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SiteAnalytics } from "@/components/site-analytics";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

// Public pages: Plus Jakarta Sans (matches voatemantiket.site).
// Back-office app: Inter, made for screens; clear at small sizes, even-width numbers.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · Temantiket" },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "tiket Jakarta Kairo",
    "tiket CGK CAI",
    "VOA Mesir",
    "visa Munakhabat Mesir",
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
    description: SITE_DESCRIPTION,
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
      className={`${jakarta.variable} ${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
