/** Public address of the site, used for sitemap, robots and share previews. */
export const SITE_URL = (
  process.env.APP_URL ?? "https://temantiket.app"
).replace(/\/$/, "");

export const SITE_NAME = "Temantiket";
export const SITE_TITLE =
  "Temantiket · Tiket Jakarta–Kairo & Visa on Arrival Mesir";
export const SITE_DESCRIPTION =
  "Tiket pesawat Jakarta (CGK) ⇄ Kairo (CAI) dan Visa on Arrival Mesir dengan pendampingan Mandub. Tarif all in 2027: 1 orang US$280, mulai 2 orang US$230/orang, sudah termasuk biaya visa. Melayani sejak 2019, pesan lewat WhatsApp.";

/** Public pages Google may list. Account, admin, payment and token links stay out. */
export const PUBLIC_PATHS = ["/", "/request", "/lacak", "/agen", "/visa-student", "/panduan", "/syarat", "/privasi"];
export const PRIVATE_PATHS = [
  "/admin",
  "/akun",
  "/bayar",
  "/kwitansi",
  "/invoice",
  "/masuk",
  "/mandub",
  "/login",
  "/api",
  "/lacak/",
  "/request/terkirim",
];
