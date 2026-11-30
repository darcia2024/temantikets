import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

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
  title: { default: "Temantiket", template: "%s · Temantiket" },
  description:
    "Tiket CGK - CAI dan VOA Mesir Express untuk Masisir dan keluarga, sejak 2019. Mudah, cepat, amanah.",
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
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
