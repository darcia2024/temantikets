/** Public address of the site, used for sitemap, robots and share previews. */
export const SITE_URL = (
  process.env.APP_URL ?? "https://temantikets.vercel.app"
).replace(/\/$/, "");

export const SITE_NAME = "Temantiket";
export const SITE_TITLE =
  "Temantiket · Tiket Jakarta–Kairo & VOA Mesir Express";
export const SITE_DESCRIPTION =
  "Tiket pesawat Jakarta (CGK) ⇄ Kairo (CAI) dan VOA Mesir Express untuk mahasiswa Al-Azhar (Masisir), keluarga, dan rombongan, sejak 2019. OK to Board, Mandub di gate Kairo, pesan lewat WhatsApp.";

/** Public pages Google may list. Account, admin, payment and token links stay out. */
export const PUBLIC_PATHS = ["/", "/request", "/lacak", "/agen"];
export const PRIVATE_PATHS = [
  "/admin",
  "/akun",
  "/bayar",
  "/kwitansi",
  "/masuk",
  "/mandub",
  "/login",
  "/api",
  "/lacak/",
  "/request/terkirim",
];
